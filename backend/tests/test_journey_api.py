"""End-to-end Lambda handler tests for Journey API (/v1) using moto DynamoDB."""

import json
from typing import Any

import boto3
from moto import mock_aws

from fogmode.db import FogModeRepository, ensure_table_schema
from fogmode.handlers.journey_api import create_app_handler
from fogmode.models import SEAT_AVAILABILITY_DISCLAIMER


def _http_event(
    method: str,
    path: str,
    query: dict[str, str] | None = None,
    body: dict[str, Any] | None = None,
) -> dict[str, Any]:
    return {
        "version": "2.0",
        "routeKey": f"{method} {path}",
        "rawPath": path,
        "rawQueryString": "",
        "headers": {"content-type": "application/json"},
        "queryStringParameters": query or {},
        "requestContext": {
            "stage": "$default",
            "http": {
                "method": method,
                "path": path,
                "protocol": "HTTP/1.1",
                "sourceIp": "127.0.0.1",
            },
        },
        "body": json.dumps(body) if body is not None else None,
        "isBase64Encoded": False,
    }


def _parse_resp(resp: dict[str, Any]) -> tuple[int, dict[str, Any]]:
    return resp["statusCode"], json.loads(resp["body"])


@mock_aws
class TestJourneyApiEndpoints:
    def _build_handler(self):
        dynamodb = boto3.resource("dynamodb", region_name="ap-south-1")
        table = ensure_table_schema(dynamodb, "FogModeCore")
        ssm = boto3.client("ssm", region_name="ap-south-1")
        repo = FogModeRepository(table)
        return create_app_handler(repo=repo, ssm_client=ssm), table

    def test_health_station_search_and_trains_between(self) -> None:
        handler, _ = self._build_handler()

        code, health = _parse_resp(handler(_http_event("GET", "/v1/health"), {}))
        assert code == 200
        assert health["status"] == "ok"
        assert health["station_count"] >= 8990

        code, st = _parse_resp(
            handler(_http_event("GET", "/v1/stations/search", {"q": "BZA", "limit": "5"}), {})
        )
        assert code == 200
        assert st["stations"][0]["code"] == "BZA"
        assert st["stations"][0]["platforms"] == 10

        # Empty query with connected origin surfaces reachable junctions ranked by direct trains
        code, conn = _parse_resp(
            handler(
                _http_event(
                    "GET",
                    "/v1/stations/search",
                    {"q": "", "from": "GNT", "date": "2026-12-17", "limit": "8"},
                ),
                {},
            )
        )
        assert code == 200
        assert len(conn["stations"]) >= 1
        assert any(s["code"] == "BZA" and (s["direct_trains"] or 0) > 0 for s in conn["stations"])

        # City alias query ("Hydera") prioritizes Secunderabad (SC) & Hyderabad (HYB) with direct trains from BZA
        code, hyb = _parse_resp(
            handler(
                _http_event(
                    "GET",
                    "/v1/stations/search",
                    {"q": "Hydera", "from": "BZA", "limit": "8"},
                ),
                {},
            )
        )
        assert code == 200
        codes = [s["code"] for s in hyb["stations"]]
        assert "SC" in codes and "HYB" in codes

        code, tr = _parse_resp(
            handler(
                _http_event(
                    "GET",
                    "/v1/trains/between",
                    {"from": "GNT", "to": "BZA", "date": "2026-12-17"},
                ),
                {},
            )
        )
        assert code == 200
        assert any(t["train_no"] == "17239" for t in tr["trains"])

    def test_demo_journey_lifecycle_refresh_alternatives_preferences_and_delete(self) -> None:
        handler, table = self._build_handler()

        # 1. Create GNT -> BZA -> SC demo journey (17256 arr BZA 04:25 -> 11020 dep BZA 05:20, raw 55m)
        code, created = _parse_resp(
            handler(
                _http_event(
                    "POST",
                    "/v1/journeys",
                    body={
                        "user_id": "demo-user",
                        "mode": "DEMO",
                        "linked_pnr": False,
                        "travel_date": "2026-12-17",
                        "leg1_train_no": "17256",
                        "from_station": "GNT",
                        "junction_station": "BZA",
                        "leg2_train_no": "11020",
                        "to_station": "SC",
                        "monitoring_active": True,
                        "preferences": {
                            "email": "traveler@example.com",
                            "channels": ["EMAIL", "IN_APP"],
                        },
                    },
                ),
                {},
            )
        )
        assert code == 201
        jid = created["journey_id"]
        assert created["telemetry"]["provenance"] == "SIMULATED TELEMETRY · DEMO MODE"
        assert created["risk"]["risk_status"] == "SAFE"

        # Verify sparse GSI1 is populated while monitoring_active == True
        active_items = table.query(
            IndexName="ActivePollingIndex",
            KeyConditionExpression="GSI1PK = :pk",
            ExpressionAttributeValues={":pk": "ACTIVE#POLL"},
        )["Items"]
        assert any(item["journey_id"] == jid for item in active_items)

        # 2. List & Get
        code, listed = _parse_resp(
            handler(_http_event("GET", "/v1/journeys", {"user_id": "demo-user"}), {})
        )
        assert code == 200
        assert len(listed["journeys"]) == 1

        code, fetched = _parse_resp(
            handler(_http_event("GET", f"/v1/journeys/{jid}"), {})
        )
        assert code == 200
        assert fetched["journey_id"] == jid

        # 3. Demo Simulator: inject +25m delay & +25m lag -> HIGH_RISK
        # raw = 55 - 25 = 30; BZA MTT = 15 + 5 + 3 = 23; age 25 = +10 -> net = 30 - 23 - 10 = -3 -> HIGH_RISK
        code, refreshed = _parse_resp(
            handler(
                _http_event(
                    "POST",
                    f"/v1/journeys/{jid}/refresh",
                    body={
                        "delay_1_minutes": 25,
                        "data_age_minutes": 25,
                    },
                ),
                {},
            )
        )
        assert code == 200
        assert refreshed["risk"]["net_buffer_minutes"] == -3
        assert refreshed["risk"]["risk_status"] == "HIGH_RISK"

        # 4. Demo Simulator: inject +35m delay -> MISSED (raw 20, MTT 23, age 25 -> net -13)
        code, refreshed_missed = _parse_resp(
            handler(
                _http_event(
                    "POST",
                    f"/v1/journeys/{jid}/refresh",
                    body={
                        "delay_1_minutes": 35,
                        "data_age_minutes": 25,
                    },
                ),
                {},
            )
        )
        assert code == 200
        assert refreshed_missed["risk"]["risk_status"] == "MISSED"

        # 5. Alternatives
        code, alts = _parse_resp(
            handler(_http_event("GET", f"/v1/journeys/{jid}/alternatives"), {})
        )
        assert code == 200
        assert alts["seat_disclaimer"] == SEAT_AVAILABILITY_DISCLAIMER
        assert len(alts["alternatives"]) > 0

        # 5b. Alerts Center & Monitor Status reflect demo transitions
        code, alerts_resp = _parse_resp(
            handler(_http_event("GET", "/v1/alerts", {"user_id": "demo-user"}), {})
        )
        assert code == 200
        assert len(alerts_resp["alerts"]) >= 2

        code, mon_resp = _parse_resp(
            handler(_http_event("GET", "/v1/monitor/status", {"user_id": "demo-user"}), {})
        )
        assert code == 200
        assert mon_resp["active_polling_count"] >= 1

        # 6. Patch preferences -> disable monitoring_active and confirm GSI1 becomes sparse (removed)
        code, patched = _parse_resp(
            handler(
                _http_event(
                    "PATCH",
                    f"/v1/journeys/{jid}/preferences",
                    body={"monitoring_active": False, "linked_pnr": True},
                ),
                {},
            )
        )
        assert code == 200
        assert patched["monitoring_active"] is False
        assert patched["linked_pnr"] is True

        active_after = table.query(
            IndexName="ActivePollingIndex",
            KeyConditionExpression="GSI1PK = :pk",
            ExpressionAttributeValues={":pk": "ACTIVE#POLL"},
        )["Items"]
        assert not any(item["journey_id"] == jid for item in active_after)

        # 7. Delete journey
        code, deleted = _parse_resp(
            handler(_http_event("DELETE", f"/v1/journeys/{jid}"), {})
        )
        assert code == 200
        assert deleted["deleted"] is True

    def test_live_mode_rejects_simulation_overrides_and_enforces_60s_cooldown(self) -> None:
        handler, _ = self._build_handler()
        code, created = _parse_resp(
            handler(
                _http_event(
                    "POST",
                    "/v1/journeys",
                    body={
                        "user_id": "live-user",
                        "mode": "LIVE",
                        "travel_date": "2026-12-17",
                        "leg1_train_no": "17256",
                        "from_station": "GNT",
                        "junction_station": "BZA",
                        "leg2_train_no": "11020",
                        "to_station": "SC",
                    },
                ),
                {},
            )
        )
        assert code == 201
        jid = created["journey_id"]
        assert created["telemetry"]["provenance"] == "LIVE TELEMETRY"

        # Simulation override in LIVE mode must be rejected with 400
        code, err = _parse_resp(
            handler(
                _http_event(
                    "POST",
                    f"/v1/journeys/{jid}/refresh",
                    body={"delay_1_minutes": 40},
                ),
                {},
            )
        )
        assert code == 400

        # Rapid repeat refresh without waiting 60s must return 429
        code, first_ref = _parse_resp(
            handler(_http_event("POST", f"/v1/journeys/{jid}/refresh"), {})
        )
        assert code == 200

        code, second_ref = _parse_resp(
            handler(_http_event("POST", f"/v1/journeys/{jid}/refresh"), {})
        )
        assert code == 429

    def test_zones_endpoints_and_search_zone_filter(self) -> None:
        handler, _ = self._build_handler()

        code, health = _parse_resp(handler(_http_event("GET", "/v1/health"), {}))
        assert code == 200
        assert health["zone_count"] == 19

        code, zones_resp = _parse_resp(handler(_http_event("GET", "/v1/zones"), {}))
        assert code == 200
        assert zones_resp["zone_count"] == 19
        assert zones_resp["verified_station_count"] >= 8500
        assert zones_resp["technical_station_count"] == 23
        by_code = {z["code"]: z for z in zones_resp["zones"]}
        assert by_code["SCoR"]["headquarters"] == "Visakhapatnam"
        assert by_code["MTP"]["category"] == "metro"

        code, scor = _parse_resp(
            handler(_http_event("GET", "/v1/zones/scor", {"q": "BZA", "limit": "10"}), {})
        )
        assert code == 200
        assert scor["zone"]["code"] == "SCoR"
        assert scor["total_stations"] >= 1
        assert any(s["code"] == "BZA" for s in scor["stations"])

        code, missing = _parse_resp(handler(_http_event("GET", "/v1/zones/NOPE"), {}))
        assert code == 404

        code, filtered = _parse_resp(
            handler(_http_event("GET", "/v1/stations/search", {"q": "Delhi", "zone": "NR"}), {})
        )
        assert code == 200
        assert filtered["zone"] == "NR"
        assert len(filtered["stations"]) >= 1
        assert all(s["zone"] == "NR" for s in filtered["stations"])
