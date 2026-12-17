"""TDD tests for LiveRailAdapter and SimulatedFogAdapter (moto DynamoDB + SSM)."""

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import boto3
import httpx
import pytest
from moto import mock_aws

from fogmode.adapters.telemetry import (
    LiveRailAdapter,
    SimulatedFogAdapter,
    SimulationOverrides,
)
from fogmode.db import FogModeRepository, ensure_table_schema
from fogmode.models import LegStatus, TelemetryProvenance

IST = ZoneInfo("Asia/Kolkata")


def _create_repo():
    dynamodb = boto3.resource("dynamodb", region_name="ap-south-1")
    table = ensure_table_schema(dynamodb, "FogModeCore")
    return FogModeRepository(table)


class TestSimulatedFogAdapter:
    def test_returns_simulated_provenance_and_overrides(self) -> None:
        adapter = SimulatedFogAdapter()
        snap = adapter.get_train_telemetry(
            train_no="17239",
            travel_date="2026-12-17",
            overrides=SimulationOverrides(
                delay_1_minutes=35,
                data_age_minutes=25,
                leg1_status=LegStatus.DELAYED,
            ),
        )
        assert snap.provenance == TelemetryProvenance.SIMULATED
        assert snap.delay_1_minutes == 35
        assert snap.data_age_minutes == 25
        assert snap.leg1_status == LegStatus.DELAYED


@mock_aws
class TestLiveRailAdapter:
    def test_fetches_ssm_key_caches_300s_and_avoids_repeat_upstream_calls(self) -> None:
        ssm = boto3.client("ssm", region_name="ap-south-1")
        ssm.put_parameter(
            Name="/fogmode/railcore_api_key",
            Value="test-railcore-key",
            Type="SecureString",
        )
        repo = _create_repo()

        calls = 0

        def handler(request: httpx.Request) -> httpx.Response:
            nonlocal calls
            calls += 1
            return httpx.Response(
                200,
                json={
                    "ResponseCode": "200",
                    "DelayMinutes": 14,
                    "Status": "DELAYED",
                    "Platform": "4",
                },
            )

        client = httpx.Client(transport=httpx.MockTransport(handler))
        adapter = LiveRailAdapter(
            repo=repo,
            ssm_client=ssm,
            ssm_param_name="/fogmode/railcore_api_key",
            base_url="https://mock.railcore.local/v2",
            http_client=client,
        )

        first = adapter.get_train_telemetry("17239", "2026-12-17")
        second = adapter.get_train_telemetry("17239", "2026-12-17")

        assert calls == 1
        assert first.provenance == TelemetryProvenance.LIVE
        assert first.delay_1_minutes == 14
        assert second.delay_1_minutes == 14

    def test_upstream_5xx_preserves_last_known_delay_and_increments_age(self) -> None:
        ssm = boto3.client("ssm", region_name="ap-south-1")
        ssm.put_parameter(
            Name="/fogmode/railcore_api_key",
            Value="test-railcore-key",
            Type="SecureString",
        )
        repo = _create_repo()

        # Seed a stale cache entry from 22 minutes ago with delay 18m
        now = datetime(2026, 12, 17, 10, 22, tzinfo=IST)
        last_ok = now - timedelta(minutes=22)
        repo.put_live_cache(
            train_no="17239",
            travel_date="2026-12-17",
            delay_1_minutes=18,
            leg1_status=LegStatus.DELAYED,
            data_age_minutes=2,
            observed_at_ist=last_ok,
            last_upstream_ok_at_ist=last_ok,
            fresh_until_epoch=int((now - timedelta(minutes=17)).timestamp()),
            expires_at_epoch=int((now + timedelta(hours=12)).timestamp()),
        )

        def fail_handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(503, json={"error": "upstream unavailable"})

        adapter = LiveRailAdapter(
            repo=repo,
            ssm_client=ssm,
            ssm_param_name="/fogmode/railcore_api_key",
            base_url="https://mock.railcore.local/v2",
            http_client=httpx.Client(transport=httpx.MockTransport(fail_handler)),
            now_fn=lambda: now,
        )

        snap = adapter.get_train_telemetry("17239", "2026-12-17")
        assert snap.provenance == TelemetryProvenance.LIVE
        assert snap.delay_1_minutes == 18
        assert snap.leg1_status == LegStatus.DELAYED
        assert snap.data_age_minutes >= 24
        assert snap.upstream_degraded is True

    def test_upstream_timeout_preserves_last_known_delay(self) -> None:
        ssm = boto3.client("ssm", region_name="ap-south-1")
        ssm.put_parameter(
            Name="/fogmode/railcore_api_key",
            Value="test-railcore-key",
            Type="SecureString",
        )
        repo = _create_repo()

        now = datetime(2026, 12, 17, 10, 30, tzinfo=IST)
        last_ok = now - timedelta(minutes=15)
        repo.put_live_cache(
            train_no="17239",
            travel_date="2026-12-17",
            delay_1_minutes=27,
            leg1_status=LegStatus.DELAYED,
            data_age_minutes=3,
            observed_at_ist=last_ok,
            last_upstream_ok_at_ist=last_ok,
            fresh_until_epoch=int((now - timedelta(minutes=10)).timestamp()),
            expires_at_epoch=int((now + timedelta(hours=12)).timestamp()),
        )

        def timeout_handler(request: httpx.Request) -> httpx.Response:
            raise httpx.ReadTimeout("timed out")

        adapter = LiveRailAdapter(
            repo=repo,
            ssm_client=ssm,
            ssm_param_name="/fogmode/railcore_api_key",
            base_url="https://mock.railcore.local/v2",
            http_client=httpx.Client(transport=httpx.MockTransport(timeout_handler)),
            now_fn=lambda: now,
        )

        snap = adapter.get_train_telemetry("17239", "2026-12-17")
        assert snap.delay_1_minutes == 27
        assert snap.data_age_minutes >= 18
        assert snap.upstream_degraded is True

    def test_parses_nested_railcore_v1_payload_and_sends_x_railcore_key_header(self) -> None:
        ssm = boto3.client("ssm", region_name="ap-south-1")
        ssm.put_parameter(
            Name="/fogmode/railcore_api_key",
            Value="rk_test_header_check",
            Type="SecureString",
        )
        repo = _create_repo()
        captured = {}

        def handler(request: httpx.Request) -> httpx.Response:
            captured["url"] = str(request.url)
            captured["header"] = request.headers.get("X-RailCore-Key")
            return httpx.Response(
                200,
                json={
                    "success": True,
                    "data": {
                        "freshness": {"age_seconds": 360, "state": "fresh"},
                        "stations": [
                            {"station_code": "GNT", "delay_minutes": 10},
                            {"station_code": "BZA", "delay_minutes": 21},
                        ],
                    },
                },
            )

        adapter = LiveRailAdapter(
            repo=repo,
            ssm_client=ssm,
            base_url="https://ir.railcore.tech/v1",
            http_client=httpx.Client(transport=httpx.MockTransport(handler)),
        )
        snap = adapter.get_train_telemetry("17256", "2026-12-17")
        assert captured["url"] == "https://ir.railcore.tech/v1/trains/17256/live?date=2026-12-17"
        assert captured["header"] == "rk_test_header_check"
        assert snap.delay_1_minutes == 21
        assert snap.data_age_minutes == 6
        assert snap.leg1_status == LegStatus.DELAYED
