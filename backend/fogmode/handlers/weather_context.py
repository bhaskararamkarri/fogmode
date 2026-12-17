"""Open-Meteo weather & fog observation Lambda (3s timeout, 15m DynamoDB WEATHER_CACHE)."""

from __future__ import annotations

import os
from datetime import datetime
from typing import Any, Callable

import boto3
import httpx
from aws_lambda_powertools import Logger
from aws_lambda_powertools.utilities.typing import LambdaContext

from fogmode.backbone import get_station
from fogmode.db import FogModeRepository
from fogmode.models import IST

logger = Logger(service="fogmode-weather-context")

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
ISOLATION_NOTICE = (
    "Meteorological observation only (Open-Meteo); does not assert the operational cause of train delay."
)

WMO_FOG_CODES = {45: "Fog", 48: "Depositing rime fog"}

_DEFAULT_REPO: FogModeRepository | None = None


def _get_repo() -> FogModeRepository:
    global _DEFAULT_REPO
    if _DEFAULT_REPO is None:
        table_name = os.getenv("TABLE_NAME", "FogModeCore")
        _DEFAULT_REPO = FogModeRepository(boto3.resource("dynamodb").Table(table_name))
    return _DEFAULT_REPO


def evaluate_weather_context(
    station_code: str,
    repo: FogModeRepository,
    http_client: httpx.Client | None = None,
    now_fn: Callable[[], datetime] | None = None,
    simulated_visibility_meters: int | None = None,
) -> dict[str, Any]:
    """Fetch or return cached Open-Meteo fog/visibility observations for station_code."""
    now = (now_fn or (lambda: datetime.now(IST)))().astimezone(IST)
    now_epoch = int(now.timestamp())
    code = station_code.strip().upper()

    if simulated_visibility_meters is not None:
        fog_detected = simulated_visibility_meters <= 500
        return {
            "station_code": code,
            "status": "SIMULATED",
            "visibility_meters": simulated_visibility_meters,
            "weather_code": 45 if fog_detected else 0,
            "weather_label": "Simulated Fog" if fog_detected else "Simulated Clear",
            "fog_detected": fog_detected,
            "observed_at_ist": now.isoformat(),
            "cached": False,
            "isolation_notice": ISOLATION_NOTICE,
        }

    cached = repo.get_weather_cache(code)
    if cached and now_epoch <= int(cached.get("fresh_until_epoch", 0)):
        payload = dict(cached.get("payload") or {})
        payload["cached"] = True
        return payload

    station = get_station(code)
    if not station or station.lat is None or station.lon is None:
        return {
            "station_code": code,
            "status": "UNAVAILABLE",
            "visibility_meters": None,
            "weather_code": None,
            "weather_label": "Coordinates unavailable",
            "fog_detected": False,
            "observed_at_ist": now.isoformat(),
            "cached": False,
            "isolation_notice": ISOLATION_NOTICE,
        }

    client = http_client or httpx.Client(timeout=3.0)
    try:
        resp = client.get(
            OPEN_METEO_URL,
            params={
                "latitude": station.lat,
                "longitude": station.lon,
                "hourly": "visibility,weather_code",
                "timezone": "Asia/Kolkata",
                "forecast_days": 1,
            },
            timeout=3.0,
        )
        if resp.status_code >= 400:
            raise httpx.HTTPError(f"HTTP {resp.status_code}")

        data = resp.json()
        hourly = data.get("hourly") or {}
        times = hourly.get("time") or []
        vis_list = hourly.get("visibility") or []
        wmo_list = hourly.get("weather_code") or []

        target_hour = now.strftime("%Y-%m-%dT%H:00")
        idx = times.index(target_hour) if target_hour in times else 0

        vis = int(round(float(vis_list[idx]))) if idx < len(vis_list) and vis_list[idx] is not None else None
        wmo = int(wmo_list[idx]) if idx < len(wmo_list) and wmo_list[idx] is not None else None
        fog_detected = (wmo in WMO_FOG_CODES) or (vis is not None and vis <= 500)
        label = WMO_FOG_CODES.get(wmo, "Clear / Non-fog" if wmo is not None else "Unknown")

        payload = {
            "station_code": code,
            "status": "OK",
            "visibility_meters": vis,
            "weather_code": wmo,
            "weather_label": label,
            "fog_detected": fog_detected,
            "observed_at_ist": now.isoformat(),
            "cached": False,
            "isolation_notice": ISOLATION_NOTICE,
        }
        repo.put_weather_cache(
            station_code=code,
            payload=payload,
            fresh_until_epoch=now_epoch + 900,
            expires_at_epoch=now_epoch + 7200,
        )
        return payload
    except (httpx.HTTPError, ValueError, TypeError) as exc:
        logger.warning("Open-Meteo lookup failed", extra={"station_code": code, "error": str(exc)})
        return {
            "station_code": code,
            "status": "UNAVAILABLE",
            "visibility_meters": None,
            "weather_code": None,
            "weather_label": "Weather observation unavailable",
            "fog_detected": False,
            "observed_at_ist": now.isoformat(),
            "cached": False,
            "isolation_notice": ISOLATION_NOTICE,
        }


@logger.inject_lambda_context(log_event=False)
def lambda_handler(event: dict[str, Any], context: LambdaContext) -> dict[str, Any]:
    """Step Functions weather context branch handler."""
    station_code = str(event.get("junction_code", "BZA"))
    sim_vis = event.get("simulated_visibility_meters")
    return evaluate_weather_context(
        station_code=station_code,
        repo=_get_repo(),
        simulated_visibility_meters=int(sim_vis) if sim_vis is not None else None,
    )
