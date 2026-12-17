"""Local development HTTP server wrapping the Fog Mode Journey API Lambda + moto DynamoDB."""

from __future__ import annotations

import json
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

# Ensure backend/ is on sys.path when invoked from repo root or backend/
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import boto3
from moto import mock_aws

from fogmode.db import FogModeRepository, ensure_table_schema
from fogmode.handlers.journey_api import create_app_handler

PORT = int(os.getenv("FOGMODE_LOCAL_PORT", "8000"))

_mock = mock_aws()
_mock.start()

_dynamodb = boto3.resource("dynamodb", region_name="ap-south-1")
_table = ensure_table_schema(_dynamodb, "FogModeCore")
_ssm = boto3.client("ssm", region_name="ap-south-1")
_repo = FogModeRepository(_table)
_lambda_handler = create_app_handler(repo=_repo, ssm_client=_ssm)


class LocalApiHandler(BaseHTTPRequestHandler):
    def _send_cors_headers(self) -> None:
        origin = self.headers.get("Origin", "")
        allowed = (
            origin
            if origin in ("http://localhost:3000", "http://127.0.0.1:3000")
            else "http://localhost:3000"
        )
        self.send_header("Access-Control-Allow-Origin", allowed)
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-User-Id")

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._send_cors_headers()
        self.end_headers()

    def _dispatch(self, method: str) -> None:
        parsed = urlparse(self.path)
        query_raw = parse_qs(parsed.query, keep_blank_values=True)
        query = {k: v[-1] for k, v in query_raw.items()}

        length = int(self.headers.get("Content-Length", "0") or "0")
        body_bytes = self.rfile.read(length) if length > 0 else b""
        body_str = body_bytes.decode("utf-8") if body_bytes else None

        event = {
            "version": "2.0",
            "routeKey": f"{method} {parsed.path}",
            "rawPath": parsed.path,
            "rawQueryString": parsed.query,
            "headers": {k.lower(): v for k, v in self.headers.items()},
            "queryStringParameters": query,
            "requestContext": {
                "stage": "$default",
                "http": {
                    "method": method,
                    "path": parsed.path,
                    "protocol": "HTTP/1.1",
                    "sourceIp": "127.0.0.1",
                },
            },
            "body": body_str,
            "isBase64Encoded": False,
        }
        resp = _lambda_handler(event, {})
        status = int(resp.get("statusCode", 200))
        resp_body = resp.get("body", "")
        if not isinstance(resp_body, str):
            resp_body = json.dumps(resp_body)

        self.send_response(status)
        self._send_cors_headers()
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(resp_body.encode("utf-8"))

    def do_GET(self) -> None:
        self._dispatch("GET")

    def do_POST(self) -> None:
        self._dispatch("POST")

    def do_PATCH(self) -> None:
        self._dispatch("PATCH")

    def do_DELETE(self) -> None:
        self._dispatch("DELETE")

    def log_message(self, format: str, *args) -> None:
        sys.stderr.write(f"[fogmode-local-api] {format % args}\n")


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", PORT), LocalApiHandler)
    print(f"Fog Mode local API listening on http://127.0.0.1:{PORT}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        _mock.stop()
