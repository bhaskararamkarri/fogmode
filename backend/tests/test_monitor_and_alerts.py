"""TDD tests for Phase 3: Open-Meteo weather context, monitor worker, Step Functions idempotency, and anti-spam alert dispatch."""

import json
from datetime import datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

import boto3
import httpx
from moto import mock_aws

from fogmode.adapters.telemetry import SimulatedFogAdapter, SimulationOverrides
from fogmode.db import FogModeRepository, ensure_table_schema
from fogmode.handlers.journey_api import create_app_handler
from fogmode.models import LegStatus, RiskClassification

IST = ZoneInfo("Asia/Kolkata")


def _http_event(method: str, path: str, query=None, body=None):
    return {
        "version": "2.0",
        "routeKey": f"{method} {path}",
        "rawPath": path,
        "rawQueryString": "",
        "headers": {"content-type": "application/json"},
        "queryStringParameters": query or {},
        "requestContext": {
            "stage": "$default",
            "http": {"method": method, "path": path, "protocol": "HTTP/1.1", "sourceIp": "127.0.0.1"},
        },
        "body": json.dumps(body) if body is not None else None,
        "isBase64Encoded": False,
    }


@mock_aws
class TestWeatherContext:
    def test_open_meteo_caches_15_minutes_and_classifies_wmo_fog(self) -> None:
        from fogmode.handlers.weather_context import evaluate_weather_context

        dynamodb = boto3.resource("dynamodb", region_name="ap-south-1")
        repo = FogModeRepository(ensure_table_schema(dynamodb, "FogModeCore"))
        now = datetime(2026, 12, 17, 6, 30, tzinfo=IST)
        calls = 0

        def handler(request: httpx.Request) -> httpx.Response:
            nonlocal calls
            calls += 1
            return httpx.Response(
                200,
                json={
                    "hourly": {
                        "time": ["2026-12-17T06:00", "2026-12-17T07:00"],
                        "visibility": [180.0, 240.0],
                        "weather_code": [45, 48],
                    }
                },
            )

        client = httpx.Client(transport=httpx.MockTransport(handler))
        res1 = evaluate_weather_context(
            station_code="BZA",
            repo=repo,
            http_client=client,
            now_fn=lambda: now,
        )
        res2 = evaluate_weather_context(
            station_code="BZA",
            repo=repo,
            http_client=client,
            now_fn=lambda: now + timedelta(minutes=5),
        )

        assert calls == 1
        assert res1["weather_code"] == 45
        assert res1["fog_detected"] is True
        assert res1["visibility_meters"] == 180
        assert "meteorological observation only" in res1["isolation_notice"].lower()
        assert res2["cached"] is True

    def test_open_meteo_timeout_degrades_gracefully(self) -> None:
        from fogmode.handlers.weather_context import evaluate_weather_context

        dynamodb = boto3.resource("dynamodb", region_name="ap-south-1")
        repo = FogModeRepository(ensure_table_schema(dynamodb, "FogModeCore"))

        def timeout_handler(request: httpx.Request) -> httpx.Response:
            raise httpx.ReadTimeout("open-meteo timed out")

        res = evaluate_weather_context(
            station_code="NDLS",
            repo=repo,
            http_client=httpx.Client(transport=httpx.MockTransport(timeout_handler)),
        )
        assert res["status"] == "UNAVAILABLE"
        assert res["fog_detected"] is False


@mock_aws
class TestMonitorWorkerAndSfnIdempotency:
    def test_worker_dedups_train_lookups_and_triggers_sfn_with_deterministic_name(self) -> None:
        from fogmode.handlers.monitor_worker import run_monitor_sweep

        dynamodb = boto3.resource("dynamodb", region_name="ap-south-1")
        table = ensure_table_schema(dynamodb, "FogModeCore")
        repo = FogModeRepository(table)
        ssm = boto3.client("ssm", region_name="ap-south-1")
        api = create_app_handler(repo=repo, ssm_client=ssm)

        # Create 2 active journeys sharing train 17256 on 2026-12-17
        for uid in ("u1", "u2"):
            resp = api(
                _http_event(
                    "POST",
                    "/v1/journeys",
                    body={
                        "user_id": uid,
                        "mode": "LIVE",
                        "travel_date": "2026-12-17",
                        "leg1_train_no": "17256",
                        "from_station": "GNT",
                        "junction_station": "BZA",
                        "leg2_train_no": "11020",
                        "to_station": "SC",
                        "monitoring_active": True,
                    },
                ),
                {},
            )
            assert resp["statusCode"] == 201

        lookup_calls: list[tuple[str, str]] = []

        class CountingLiveAdapter:
            def get_train_telemetry(self, train_no: str, travel_date: str, **kwargs):
                lookup_calls.append((train_no, travel_date))
                return SimulatedFogAdapter().get_train_telemetry(
                    train_no,
                    travel_date,
                    overrides=SimulationOverrides(
                        delay_1_minutes=35,
                        data_age_minutes=25,
                        leg1_status=LegStatus.DELAYED,
                    ),
                )

        started_executions: list[dict[str, str]] = []

        class FakeSfnClient:
            class exceptions:
                class ExecutionAlreadyExists(Exception):
                    pass

            def start_execution(self, stateMachineArn: str, name: str, input: str):
                if any(e["name"] == name for e in started_executions):
                    raise FakeSfnClient.exceptions.ExecutionAlreadyExists("duplicate")
                started_executions.append(
                    {"arn": stateMachineArn, "name": name, "input": input}
                )
                return {"executionArn": f"arn:aws:states:ap-south-1:123:exec:{name}"}

        now = datetime(2026, 12, 17, 4, 15, tzinfo=IST)
        summary = run_monitor_sweep(
            repo=repo,
            live_adapter=CountingLiveAdapter(),
            sfn_client=FakeSfnClient(),
            state_machine_arn="arn:aws:states:ap-south-1:123:stateMachine:FogModeRecoveryStateMachine",
            now_fn=lambda: now,
        )

        # In-memory deduplication: 2 journeys on same (17256, 2026-12-17) => 1 upstream lookup!
        assert len(lookup_calls) == 1
        assert summary["active_journeys"] == 2
        assert summary["recovery_triggered"] == 2
        assert all(
            e["name"].endswith("-MISSED-2026121704") for e in started_executions
        )

        # Re-running in the same hour without worsening does NOT trigger duplicate executions
        summary2 = run_monitor_sweep(
            repo=repo,
            live_adapter=CountingLiveAdapter(),
            sfn_client=FakeSfnClient(),
            state_machine_arn="arn:aws:states:ap-south-1:123:stateMachine:FogModeRecoveryStateMachine",
            now_fn=lambda: now + timedelta(minutes=5),
        )
        assert summary2["recovery_triggered"] == 0


@mock_aws
class TestAlertDispatchAndAntiSpam:
    def _setup(self):
        dynamodb = boto3.resource("dynamodb", region_name="ap-south-1")
        table = ensure_table_schema(dynamodb, "FogModeCore")
        repo = FogModeRepository(table)
        sns = boto3.client("sns", region_name="ap-south-1")
        topic_arn = sns.create_topic(Name="fogmode-alerts")["TopicArn"]
        return repo, sns, topic_arn

    def test_dedup_lock_prevents_duplicate_sns_publish(self) -> None:
        from fogmode.handlers.alert_dispatch import dispatch_alert

        repo, sns, topic_arn = self._setup()
        payload = {
            "journey_id": "j-101",
            "user_id": "u-1",
            "previous_risk": "SAFE",
            "new_risk": "HIGH_RISK",
            "previous_delay_minutes": 0,
            "delay_1_minutes": 25,
            "net_buffer_minutes": -3,
            "leg1_status": "DELAYED",
            "junction_code": "BZA",
            "leg1_train_no": "17256",
            "leg2_train_no": "11020",
            "linked_pnr": False,
            "preferences": {"email": "test@example.com", "channels": ["EMAIL", "IN_APP"]},
            "dedup_key": "j-101-HIGH_RISK-2026121704",
            "alternatives": [],
            "weather": {"status": "OK", "visibility_meters": 200, "fog_detected": True},
        }

        r1 = dispatch_alert(payload=payload, repo=repo, sns_client=sns, sns_topic_arn=topic_arn)
        r2 = dispatch_alert(payload=payload, repo=repo, sns_client=sns, sns_topic_arn=topic_arn)

        assert r1["dispatched"] is True
        assert r2["dispatched"] is False
        assert r2["reason"] == "dedup_lock_held"
        alerts = repo.list_user_alerts("u-1")
        assert len(alerts) == 1

    def test_recovery_alert_requires_22m_hysteresis_and_30m_delay_jump_cooldown(self) -> None:
        from fogmode.handlers.alert_dispatch import should_send_alert

        now_epoch = 1_700_000_000
        # Recovery at +18m (< +22m hysteresis) must be suppressed
        send_18, reason_18 = should_send_alert(
            previous_risk=RiskClassification.HIGH_RISK,
            new_risk=RiskClassification.SAFE,
            previous_delay_minutes=30,
            new_delay_minutes=5,
            net_buffer_minutes=18,
            leg1_status=LegStatus.DELAYED,
            last_alert_epoch=now_epoch - 600,
            now_epoch=now_epoch,
        )
        assert send_18 is False
        assert "hysteresis" in reason_18

        # Recovery at +22m passes hysteresis
        send_22, _ = should_send_alert(
            previous_risk=RiskClassification.HIGH_RISK,
            new_risk=RiskClassification.SAFE,
            previous_delay_minutes=30,
            new_delay_minutes=0,
            net_buffer_minutes=22,
            leg1_status=LegStatus.ON_TIME,
            last_alert_epoch=now_epoch - 600,
            now_epoch=now_epoch,
        )
        assert send_22 is True

        # >= 20m delay jump while already AT_RISK within 30m cooldown is suppressed
        send_cd, _ = should_send_alert(
            previous_risk=RiskClassification.AT_RISK,
            new_risk=RiskClassification.AT_RISK,
            previous_delay_minutes=5,
            new_delay_minutes=25,
            net_buffer_minutes=2,
            leg1_status=LegStatus.DELAYED,
            last_alert_epoch=now_epoch - 900,
            now_epoch=now_epoch,
        )
        assert send_cd is False

        # Cancellation bypasses cooldown
        send_cancel, _ = should_send_alert(
            previous_risk=RiskClassification.MISSED,
            new_risk=RiskClassification.MISSED,
            previous_delay_minutes=40,
            new_delay_minutes=40,
            net_buffer_minutes=-20,
            leg1_status=LegStatus.CANCELLED,
            last_alert_epoch=now_epoch - 60,
            now_epoch=now_epoch,
        )
        assert send_cancel is True
