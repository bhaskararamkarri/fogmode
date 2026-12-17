"""Train telemetry adapters: LiveRailAdapter (SSM + 5s timeout + 300s cache) and SimulatedFogAdapter."""

from __future__ import annotations

import os
from abc import ABC, abstractmethod
from datetime import datetime, timedelta
from typing import Any, Callable

import httpx
from botocore.exceptions import ClientError
from pydantic import BaseModel, Field

from fogmode.db import FogModeRepository
from fogmode.models import IST, LegStatus, TelemetryProvenance


class SimulationOverrides(BaseModel):
    delay_1_minutes: int = Field(default=0, ge=0, le=1440)
    data_age_minutes: int = Field(default=4, ge=0, le=1440)
    leg1_status: LegStatus = LegStatus.ON_TIME
    same_platform_confirmed: bool | None = None
    visibility_meters: int | None = Field(default=None, ge=0, le=50000)


class TelemetrySnapshot(BaseModel):
    provenance: TelemetryProvenance
    delay_1_minutes: int
    data_age_minutes: int
    leg1_status: LegStatus
    observed_at_ist: datetime
    last_upstream_ok_at_ist: datetime | None = None
    platform: str | None = None
    upstream_degraded: bool = False
    source_note: str = ""


class TrainDataAdapter(ABC):
    """Abstract train telemetry provider."""

    @abstractmethod
    def get_train_telemetry(
        self,
        train_no: str,
        travel_date: str,
        overrides: SimulationOverrides | None = None,
        fallback_previous: dict[str, Any] | None = None,
    ) -> TelemetrySnapshot:
        raise NotImplementedError


class SimulatedFogAdapter(TrainDataAdapter):
    """Transparent Demo Simulation adapter accepting interactive fog & lag overrides."""

    def __init__(self, now_fn: Callable[[], datetime] | None = None) -> None:
        self._now_fn = now_fn or (lambda: datetime.now(IST))

    def get_train_telemetry(
        self,
        train_no: str,
        travel_date: str,
        overrides: SimulationOverrides | None = None,
        fallback_previous: dict[str, Any] | None = None,
    ) -> TelemetrySnapshot:
        now = self._now_fn().astimezone(IST)
        ov = overrides or SimulationOverrides()
        status = ov.leg1_status
        if status == LegStatus.ON_TIME and ov.delay_1_minutes > 0:
            status = LegStatus.DELAYED
        return TelemetrySnapshot(
            provenance=TelemetryProvenance.SIMULATED,
            delay_1_minutes=ov.delay_1_minutes,
            data_age_minutes=ov.data_age_minutes,
            leg1_status=status,
            observed_at_ist=now - timedelta(minutes=ov.data_age_minutes),
            last_upstream_ok_at_ist=now - timedelta(minutes=ov.data_age_minutes),
            platform=None,
            upstream_degraded=False,
            source_note="Demo simulation parameters applied explicitly.",
        )


class LiveRailAdapter(TrainDataAdapter):
    """Live RailCore API adapter with SSM SecureString key, 5s timeout, and 300s DynamoDB cache."""

    def __init__(
        self,
        repo: FogModeRepository,
        ssm_client: Any,
        ssm_param_name: str = "/fogmode/railcore_api_key",
        base_url: str = "https://ir.railcore.tech/v1",
        http_client: httpx.Client | None = None,
        now_fn: Callable[[], datetime] | None = None,
    ) -> None:
        self._repo = repo
        self._ssm_client = ssm_client
        self._ssm_param_name = ssm_param_name
        self._base_url = base_url.rstrip("/")
        self._http = http_client or httpx.Client(timeout=5.0)
        self._now_fn = now_fn or (lambda: datetime.now(IST))
        self._cached_api_key: str | None = None
        self._ssm_checked: bool = False

    def _get_api_key(self) -> str | None:
        if self._ssm_checked:
            return self._cached_api_key
        self._ssm_checked = True
        try:
            resp = self._ssm_client.get_parameter(
                Name=self._ssm_param_name,
                WithDecryption=True,
            )
            val = (resp.get("Parameter") or {}).get("Value", "").strip()
            self._cached_api_key = val or None
        except ClientError:
            # Local development fallback via process env var (never hardcoded in repo)
            env_val = os.getenv("RAILCORE_API_KEY", "").strip()
            self._cached_api_key = env_val or None
        return self._cached_api_key

    @staticmethod
    def _parse_status(raw_status: Any, delay_minutes: int) -> LegStatus:
        s = str(raw_status or "").strip().upper()
        if "CANCEL" in s:
            return LegStatus.CANCELLED
        if "SHORT" in s:
            return LegStatus.SHORT_TERMINATED
        if "DIVERT" in s:
            return LegStatus.DIVERTED
        if delay_minutes > 0 or "DELAY" in s:
            return LegStatus.DELAYED
        return LegStatus.ON_TIME

    @classmethod
    def _extract_railcore_fields(cls, raw_json: dict[str, Any]) -> tuple[int, LegStatus, int, str | None]:
        """Parse both nested RailCore v1 (/trains/{no}/live) and flat telemetry payloads."""
        data = raw_json.get("data") if isinstance(raw_json.get("data"), dict) else raw_json

        # Delay minutes (top-level or inferred from current/last station entry)
        delay_raw = (
            data.get("delay_minutes")
            or data.get("delayMinutes")
            or data.get("DelayMinutes")
            or data.get("delay")
        )
        if delay_raw is None and isinstance(data.get("current_station"), dict):
            delay_raw = data["current_station"].get("delay_minutes")
        if delay_raw is None and isinstance(data.get("stations"), list):
            for st in reversed(data["stations"]):
                if isinstance(st, dict) and st.get("delay_minutes") is not None:
                    delay_raw = st["delay_minutes"]
                    break
        delay = max(0, int(delay_raw or 0))

        # Freshness age in minutes
        freshness = data.get("freshness") if isinstance(data.get("freshness"), dict) else {}
        if "age_seconds" in freshness and freshness["age_seconds"] is not None:
            data_age = max(0, int(float(freshness["age_seconds"]) // 60))
        else:
            data_age = max(0, int(data.get("DataAgeMinutes", data.get("data_age_minutes", 2)) or 0))

        notice = data.get("official_notice")
        notice_text = (
            notice.get("type") or notice.get("message")
            if isinstance(notice, dict)
            else notice
        )
        raw_status = notice_text or data.get("Status") or data.get("status")
        status = cls._parse_status(raw_status, delay)

        platform = data.get("Platform") or data.get("platform") or data.get("platform_number")
        return delay, status, data_age, str(platform) if platform is not None else None

    def _stale_fallback(
        self,
        now: datetime,
        cached: dict[str, Any] | None,
        fallback_previous: dict[str, Any] | None,
        reason: str,
    ) -> TelemetrySnapshot:
        source = cached or fallback_previous
        if source:
            last_ok_raw = source.get("last_upstream_ok_at_ist") or source.get("observed_at_ist")
            last_ok = (
                datetime.fromisoformat(last_ok_raw).astimezone(IST)
                if last_ok_raw
                else now - timedelta(minutes=15)
            )
            base_age = int(source.get("data_age_minutes", 0))
            elapsed = max(1, int((now - last_ok).total_seconds() // 60))
            age = max(base_age + elapsed, elapsed)
            delay = int(source.get("delay_1_minutes", 0))
            raw_st = source.get("leg1_status", LegStatus.ON_TIME.value)
            status = LegStatus(raw_st) if raw_st in LegStatus._value2member_map_ else LegStatus.ON_TIME
            return TelemetrySnapshot(
                provenance=TelemetryProvenance.LIVE,
                delay_1_minutes=delay,
                data_age_minutes=age,
                leg1_status=status,
                observed_at_ist=last_ok,
                last_upstream_ok_at_ist=last_ok,
                platform=source.get("platform"),
                upstream_degraded=True,
                source_note=f"Preserved last known telemetry ({reason}); data age incremented.",
            )

        return TelemetrySnapshot(
            provenance=TelemetryProvenance.LIVE,
            delay_1_minutes=0,
            data_age_minutes=36,
            leg1_status=LegStatus.ON_TIME,
            observed_at_ist=now - timedelta(minutes=36),
            last_upstream_ok_at_ist=None,
            platform=None,
            upstream_degraded=True,
            source_note=f"Upstream telemetry unavailable ({reason}); marked STALE.",
        )

    def get_train_telemetry(
        self,
        train_no: str,
        travel_date: str,
        overrides: SimulationOverrides | None = None,
        fallback_previous: dict[str, Any] | None = None,
    ) -> TelemetrySnapshot:
        now = self._now_fn().astimezone(IST)
        now_epoch = int(now.timestamp())

        cached = self._repo.get_live_cache(train_no, travel_date)
        if cached and now_epoch <= int(cached.get("fresh_until_epoch", 0)):
            obs_str = cached.get("observed_at_ist")
            obs_dt = datetime.fromisoformat(obs_str).astimezone(IST) if obs_str else now
            elapsed = max(0, int((now - obs_dt).total_seconds() // 60))
            age = max(int(cached.get("data_age_minutes", 0)), elapsed)
            return TelemetrySnapshot(
                provenance=TelemetryProvenance.LIVE,
                delay_1_minutes=int(cached.get("delay_1_minutes", 0)),
                data_age_minutes=age,
                leg1_status=LegStatus(cached.get("leg1_status", LegStatus.ON_TIME.value)),
                observed_at_ist=obs_dt,
                last_upstream_ok_at_ist=obs_dt,
                platform=cached.get("platform"),
                upstream_degraded=False,
                source_note="Served from 300s LIVE_CACHE.",
            )

        api_key = self._get_api_key()
        if not api_key:
            return self._stale_fallback(now, cached, fallback_previous, "SSM API key not configured")

        try:
            url = f"{self._base_url}/trains/{train_no}/live"
            resp = self._http.get(
                url,
                params={"date": travel_date},
                headers={"X-RailCore-Key": api_key},
                timeout=5.0,
            )
            if resp.status_code >= 400:
                return self._stale_fallback(
                    now, cached, fallback_previous, f"RailCore HTTP {resp.status_code}"
                )
            payload = resp.json()
            delay, status, data_age, platform = self._extract_railcore_fields(payload)

            self._repo.put_live_cache(
                train_no=train_no,
                travel_date=travel_date,
                delay_1_minutes=delay,
                leg1_status=status,
                data_age_minutes=data_age,
                observed_at_ist=now,
                last_upstream_ok_at_ist=now,
                fresh_until_epoch=now_epoch + 300,
                expires_at_epoch=now_epoch + 86400,
                platform=platform,
            )
            return TelemetrySnapshot(
                provenance=TelemetryProvenance.LIVE,
                delay_1_minutes=delay,
                data_age_minutes=data_age,
                leg1_status=status,
                observed_at_ist=now,
                last_upstream_ok_at_ist=now,
                platform=platform,
                upstream_degraded=False,
                source_note="Fetched live telemetry from RailCore API.",
            )
        except (httpx.HTTPError, ValueError, TypeError) as exc:
            return self._stale_fallback(now, cached, fallback_previous, str(exc))
