"""Autonomous EventBridge Scheduler polling worker (5-min rate, GSI1 sparse query)."""

from __future__ import annotations

import json
import os
from datetime import datetime
from typing import Any, Callable

import boto3
from aws_lambda_powertools import Logger
from aws_lambda_powertools.utilities.typing import LambdaContext

from fogmode.adapters.telemetry import (
    LiveRailAdapter,
    SimulatedFogAdapter,
    SimulationOverrides,
    TelemetrySnapshot,
)
from fogmode.db import FogModeRepository
from fogmode.models import IST, LegStatus, RiskClassification, RiskInput
from fogmode.risk_engine import evaluate_connection_risk

logger = Logger(service="fogmode-monitor-worker")

RISK_SEVERITY: dict[RiskClassification, int] = {
    RiskClassification.SAFE: 0,
    RiskClassification.AT_RISK: 1,
    RiskClassification.HIGH_RISK: 2,
    RiskClassification.MISSED: 3,
}

RECOVERY_HYSTERESIS_MINUTES = 22


def should_trigger_recovery(
    previous_risk: RiskClassification,
    new_risk: RiskClassification,
    previous_delay_minutes: int,
    new_delay_minutes: int,
    net_buffer_minutes: int,
    leg1_status: LegStatus,
    was_previously_alerted: bool,
) -> bool:
    """Trigger Step Functions ONLY on escalation, >=20m jump while at-risk/high-risk, cancellation, or >=+22m recovery."""
    if leg1_status in (LegStatus.CANCELLED, LegStatus.SHORT_TERMINATED, LegStatus.DIVERTED):
        if previous_risk != RiskClassification.MISSED:
            return True

    if RISK_SEVERITY[new_risk] > RISK_SEVERITY[previous_risk]:
        return True

    if (
        new_risk in (RiskClassification.AT_RISK, RiskClassification.HIGH_RISK)
        and (new_delay_minutes - previous_delay_minutes) >= 20
    ):
        return True

    if (
        was_previously_alerted
        and previous_risk != RiskClassification.SAFE
        and new_risk == RiskClassification.SAFE
        and net_buffer_minutes >= RECOVERY_HYSTERESIS_MINUTES
    ):
        return True

    return False


def build_execution_name(journey_id: str, new_risk: RiskClassification, now_ist: datetime) -> str:
    """Deterministic execution name {journey_id}-{new_risk}-{hour_bucket} for 90-day SFN idempotency."""
    hour_bucket = now_ist.astimezone(IST).strftime("%Y%m%d%H")
    return f"{journey_id}-{new_risk.value}-{hour_bucket}"[:80]


def run_monitor_sweep(
    repo: FogModeRepository,
    live_adapter: Any,
    sfn_client: Any,
    state_machine_arn: str | None,
    sim_adapter: SimulatedFogAdapter | None = None,
    now_fn: Callable[[], datetime] | None = None,
) -> dict[str, Any]:
    """Query sparse ActivePollingIndex, deduplicate upstream lookups in memory, and trigger recovery SFN."""
    now = (now_fn or (lambda: datetime.now(IST)))().astimezone(IST)
    active_journeys = repo.list_active_polling_journeys()
    sim = sim_adapter or SimulatedFogAdapter(now_fn=lambda: now)

    in_memory_cache: dict[tuple[str, str], TelemetrySnapshot] = {}
    recovery_triggered = 0
    evaluated = 0

    for journey in active_journeys:
        evaluated += 1
        jid = journey["journey_id"]
        leg1 = journey["leg1"]
        leg2 = journey["leg2"]
        train_no = leg1["train_no"]
        travel_date = journey["travel_date"]

        prev_risk = RiskClassification(journey["risk"]["risk_status"])
        prev_delay = int(journey["telemetry"].get("delay_1_minutes", 0))

        if journey.get("mode") == "DEMO":
            ov = SimulationOverrides.model_validate(journey.get("demo_overrides") or {})
            snap = sim.get_train_telemetry(train_no, travel_date, overrides=ov)
        else:
            cache_key = (train_no, travel_date)
            if cache_key not in in_memory_cache:
                in_memory_cache[cache_key] = live_adapter.get_train_telemetry(
                    train_no,
                    travel_date,
                    fallback_previous=journey.get("telemetry"),
                )
            snap = in_memory_cache[cache_key]

        breakdown = evaluate_connection_risk(
            RiskInput(
                junction_code=journey["junction_code"],
                sched_arr_1=datetime.fromisoformat(leg1["sched_arr_ist"]),
                delay_1_minutes=snap.delay_1_minutes,
                sched_dep_2=datetime.fromisoformat(leg2["sched_dep_ist"]),
                junction_platforms=int(journey.get("junction_platforms", 3)),
                same_platform_confirmed=bool(journey.get("same_platform_confirmed", False)),
                crowd_penalty_override=int(journey.get("crowd_penalty", 0)),
                data_age_minutes=snap.data_age_minutes,
                leg1_status=snap.leg1_status,
            )
        )

        new_risk = breakdown.risk_status
        was_alerted = journey.get("last_alerted_risk") is not None

        journey["telemetry"] = snap.model_dump(mode="json")
        journey["risk"] = breakdown.model_dump(mode="json")
        journey["updated_at"] = now.isoformat()
        repo.put_journey(journey)

        if state_machine_arn and should_trigger_recovery(
            previous_risk=prev_risk,
            new_risk=new_risk,
            previous_delay_minutes=prev_delay,
            new_delay_minutes=snap.delay_1_minutes,
            net_buffer_minutes=breakdown.net_buffer_minutes,
            leg1_status=snap.leg1_status,
            was_previously_alerted=was_alerted,
        ):
            exec_name = build_execution_name(jid, new_risk, now)
            sfn_input = {
                "journey_id": jid,
                "user_id": journey["user_id"],
                "junction_code": journey["junction_code"],
                "to_station": leg2["to_station"],
                "leg1_train_no": train_no,
                "leg2_train_no": leg2["train_no"],
                "leg2_duration_minutes": leg2.get("duration_minutes"),
                "eta_1_ist": breakdown.eta_1.isoformat(),
                "effective_mtt_minutes": breakdown.effective_mtt_minutes,
                "previous_risk": prev_risk.value,
                "new_risk": new_risk.value,
                "previous_delay_minutes": prev_delay,
                "delay_1_minutes": snap.delay_1_minutes,
                "net_buffer_minutes": breakdown.net_buffer_minutes,
                "leg1_status": snap.leg1_status.value,
                "linked_pnr": bool(journey.get("linked_pnr", False)),
                "last_alert_epoch": journey.get("last_alert_epoch"),
                "preferences": journey.get("preferences") or {},
                "dedup_key": exec_name,
                "simulated_visibility_meters": (journey.get("demo_overrides") or {}).get(
                    "visibility_meters"
                ),
            }
            try:
                sfn_client.start_execution(
                    stateMachineArn=state_machine_arn,
                    name=exec_name,
                    input=json.dumps(sfn_input),
                )
                recovery_triggered += 1
            except sfn_client.exceptions.ExecutionAlreadyExists:
                logger.info("Idempotent SFN skip", extra={"execution_name": exec_name})

    summary = {
        "last_sweep_at_ist": now.isoformat(),
        "active_journeys": len(active_journeys),
        "evaluated": evaluated,
        "unique_live_lookups": len(in_memory_cache),
        "recovery_triggered": recovery_triggered,
    }
    repo.set_last_sweep(summary)
    return summary


@logger.inject_lambda_context(log_event=False)
def lambda_handler(event: dict[str, Any], context: LambdaContext) -> dict[str, Any]:
    """AWS Lambda entrypoint triggered by EventBridge Scheduler (rate 5m)."""
    table_name = os.getenv("TABLE_NAME", "FogModeCore")
    dynamodb = boto3.resource("dynamodb")
    repo = FogModeRepository(dynamodb.Table(table_name))
    ssm = boto3.client("ssm")
    sfn = boto3.client("stepfunctions")
    live_adapter = LiveRailAdapter(
        repo=repo,
        ssm_client=ssm,
        ssm_param_name=os.getenv("RAILCORE_SSM_PARAM", "/fogmode/railcore_api_key"),
        base_url=os.getenv("RAILCORE_BASE_URL", "https://ir.railcore.tech/v1"),
    )
    return run_monitor_sweep(
        repo=repo,
        live_adapter=live_adapter,
        sfn_client=sfn,
        state_machine_arn=os.getenv("RECOVERY_STATE_MACHINE_ARN"),
    )
