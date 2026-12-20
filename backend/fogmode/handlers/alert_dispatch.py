"""Step Functions final alert dispatch Lambda: anti-spam, dedup lock, optional Bedrock Nova Lite, SNS + In-App."""

from __future__ import annotations

import json
import os
import uuid
from datetime import datetime
from typing import Any, Callable

import boto3
from aws_lambda_powertools import Logger
from aws_lambda_powertools.utilities.typing import LambdaContext
from botocore.config import Config

from fogmode.db import FogModeRepository
from fogmode.models import (
    IST,
    SEAT_AVAILABILITY_DISCLAIMER,
    LegStatus,
    NotificationChannel,
    RiskClassification,
)

logger = Logger(service="fogmode-alert-dispatch")

RISK_SEVERITY: dict[RiskClassification, int] = {
    RiskClassification.SAFE: 0,
    RiskClassification.AT_RISK: 1,
    RiskClassification.HIGH_RISK: 2,
    RiskClassification.MISSED: 3,
}

DELAY_JUMP_COOLDOWN_SECONDS = 30 * 60
RECOVERY_HYSTERESIS_NET_MINUTES = 22


def should_send_alert(
    previous_risk: RiskClassification,
    new_risk: RiskClassification,
    previous_delay_minutes: int,
    new_delay_minutes: int,
    net_buffer_minutes: int,
    leg1_status: LegStatus,
    last_alert_epoch: int | None,
    now_epoch: int,
) -> tuple[bool, str]:
    """Evaluate Fog Mode anti-spam rules before acquiring lock or publishing."""
    # Cancellation / diversion / short-termination bypasses cooldown
    if leg1_status in (LegStatus.CANCELLED, LegStatus.SHORT_TERMINATED, LegStatus.DIVERTED):
        return True, "operational_bypass"

    # Recovery alert requires >= +22m net buffer (7m hysteresis above +15m SAFE threshold)
    if new_risk == RiskClassification.SAFE:
        if previous_risk != RiskClassification.SAFE and net_buffer_minutes >= RECOVERY_HYSTERESIS_NET_MINUTES:
            return True, "recovery_confirmed"
        return False, "recovery_hysteresis_not_met"

    # Upward risk escalation
    if RISK_SEVERITY[new_risk] > RISK_SEVERITY[previous_risk]:
        return True, "risk_escalated"

    # >= 20m delay jump subject to 30m cooldown
    if (new_delay_minutes - previous_delay_minutes) >= 20:
        if last_alert_epoch is None or (now_epoch - last_alert_epoch) >= DELAY_JUMP_COOLDOWN_SECONDS:
            return True, "delay_jump_20m"
        return False, "delay_jump_cooldown_active"

    return False, "no_material_worsening"


def _deterministic_briefing(payload: dict[str, Any]) -> str:
    junc = payload.get("junction_code", "")
    new_risk = payload.get("new_risk", "")
    net = int(payload.get("net_buffer_minutes", 0))
    delay = int(payload.get("delay_1_minutes", 0))
    linked = bool(payload.get("linked_pnr", False))
    alts = payload.get("alternatives") or []

    refund_note = (
        "Because your PNRs are linked, file an IRCTC TDR within 3 hours of Leg 1 arrival if missed."
        if linked
        else "Because your PNRs are unlinked, cancel Leg 2 at least 4 hours before scheduled departure to avoid 100% fare forfeiture."
    )
    alt_note = (
        f"Top schedule-verified alternative: Train {alts[0]['train_no']} ({alts[0]['train_name']}). {SEAT_AVAILABILITY_DISCLAIMER}"
        if alts
        else f"Check onward alternatives at {junc}. {SEAT_AVAILABILITY_DISCLAIMER}"
    )
    return (
        f"Connection status at {junc} is {new_risk} (Leg 1 delay +{delay}m, net transfer buffer {net:+d}m). "
        f"{refund_note} {alt_note}"
    )


def _optional_bedrock_briefing(
    payload: dict[str, Any],
    bedrock_client: Any | None,
    enable_bedrock: bool,
) -> tuple[str, str]:
    fallback = _deterministic_briefing(payload)
    if not enable_bedrock or bedrock_client is None:
        return fallback, "deterministic_template"

    prompt = (
        "Summarize this Indian Railways connection alert in exactly 3 concise sentences. "
        "State only provided facts, never claim confirmed seats on alternatives, and never claim fog caused the delay.\n"
        f"Data: {json.dumps({'junction': payload.get('junction_code'), 'risk': payload.get('new_risk'), 'delay_m': payload.get('delay_1_minutes'), 'net_buffer_m': payload.get('net_buffer_minutes'), 'linked_pnr': payload.get('linked_pnr'), 'alternatives_count': len(payload.get('alternatives') or [])})}"
    )
    try:
        resp = bedrock_client.converse(
            modelId="amazon.nova-lite-v1:0",
            messages=[{"role": "user", "content": [{"text": prompt}]}],
            inferenceConfig={"maxTokens": 180, "temperature": 0.2},
        )
        text = resp["output"]["message"]["content"][0]["text"].strip()
        if text:
            return text, "amazon.nova-lite-v1:0"
    except Exception as exc:
        logger.warning("Bedrock Nova Lite unavailable, using deterministic template", extra={"error": str(exc)})
    return fallback, "deterministic_template"


def _normalize_step_inputs(event: dict[str, Any]) -> dict[str, Any]:
    """Merge Step Functions Parallel branch output with original journey metadata."""
    if "branches" in event and isinstance(event["branches"], list):
        merged = dict(event)
        for branch in event["branches"]:
            if isinstance(branch, dict):
                if "alternatives" in branch:
                    merged["alternatives"] = branch.get("alternatives", [])
                if "isolation_notice" in branch or "weather_code" in branch:
                    merged["weather"] = branch
        return merged
    return event


def dispatch_alert(
    payload: dict[str, Any],
    repo: FogModeRepository,
    sns_client: Any,
    sns_topic_arn: str | None,
    bedrock_client: Any | None = None,
    enable_bedrock: bool = False,
    now_fn: Callable[[], datetime] | None = None,
) -> dict[str, Any]:
    """Apply anti-spam + DynamoDB dedup lock, build briefing, and publish SNS + In-App alert."""
    data = _normalize_step_inputs(payload)
    now = (now_fn or (lambda: datetime.now(IST)))().astimezone(IST)
    now_epoch = int(now.timestamp())

    prev_risk = RiskClassification(data["previous_risk"])
    new_risk = RiskClassification(data["new_risk"])
    prev_delay = int(data.get("previous_delay_minutes", 0))
    new_delay = int(data.get("delay_1_minutes", 0))
    net_buffer = int(data.get("net_buffer_minutes", 0))
    leg1_status = LegStatus(data.get("leg1_status", LegStatus.ON_TIME.value))
    last_alert_epoch = data.get("last_alert_epoch")

    allowed, trigger_reason = should_send_alert(
        previous_risk=prev_risk,
        new_risk=new_risk,
        previous_delay_minutes=prev_delay,
        new_delay_minutes=new_delay,
        net_buffer_minutes=net_buffer,
        leg1_status=leg1_status,
        last_alert_epoch=int(last_alert_epoch) if last_alert_epoch is not None else None,
        now_epoch=now_epoch,
    )
    if not allowed:
        return {"dispatched": False, "reason": trigger_reason}

    dedup_key = str(
        data.get("dedup_key")
        or f"{data['journey_id']}-{new_risk.value}-{now.strftime('%Y%m%d%H')}"
    )
    if not repo.acquire_dedup_lock(dedup_key, expires_at_epoch=now_epoch + 86400):
        return {"dispatched": False, "reason": "dedup_lock_held", "dedup_key": dedup_key}

    briefing, briefing_source = _optional_bedrock_briefing(
        data, bedrock_client=bedrock_client, enable_bedrock=enable_bedrock
    )

    prefs = data.get("preferences") or {}
    channels = prefs.get("channels") or [NotificationChannel.EMAIL.value, NotificationChannel.IN_APP.value]
    sns_message_id: str | None = None

    if NotificationChannel.EMAIL.value in channels and sns_topic_arn:
        subject = f"[Fog Mode] {new_risk.value} at {data.get('junction_code')} ({data.get('leg1_train_no')} -> {data.get('leg2_train_no')})"[:100]
        sns_resp = sns_client.publish(
            TopicArn=sns_topic_arn,
            Subject=subject,
            Message=briefing,
        )
        sns_message_id = sns_resp.get("MessageId")

    alert_id = uuid.uuid4().hex[:12]
    alert_record = {
        "alert_id": alert_id,
        "journey_id": data["journey_id"],
        "user_id": data["user_id"],
        "junction_code": data.get("junction_code"),
        "previous_risk": prev_risk.value,
        "new_risk": new_risk.value,
        "net_buffer_minutes": net_buffer,
        "delay_1_minutes": new_delay,
        "trigger_reason": trigger_reason,
        "dedup_key": dedup_key,
        "channels": channels,
        "briefing": briefing,
        "briefing_source": briefing_source,
        "sns_message_id": sns_message_id,
        "created_at": now.isoformat(),
        "expires_at": now_epoch + 14 * 86400,
    }
    if NotificationChannel.IN_APP.value in channels:
        repo.put_alert_record(data["user_id"], alert_record)

    journey = repo.get_journey(data["journey_id"])
    if journey:
        journey["last_alert_epoch"] = now_epoch
        journey["last_alerted_risk"] = new_risk.value
        journey["last_alerted_delay"] = new_delay
        journey["updated_at"] = now.isoformat()
        repo.put_journey(journey)

    return {
        "dispatched": True,
        "alert_id": alert_id,
        "dedup_key": dedup_key,
        "trigger_reason": trigger_reason,
        "briefing_source": briefing_source,
        "sns_message_id": sns_message_id,
    }


_BOTO_TIMEOUT_CONFIG = Config(
    connect_timeout=3,
    read_timeout=5,
    retries={"max_attempts": 2},
)
_BEDROCK_TIMEOUT_CONFIG = Config(
    connect_timeout=3,
    read_timeout=8,
    retries={"max_attempts": 2},
)


@logger.inject_lambda_context(log_event=False)
def lambda_handler(event: dict[str, Any], context: LambdaContext) -> dict[str, Any]:
    """AWS Lambda entrypoint for Step Functions final alert dispatch state."""
    table_name = os.getenv("TABLE_NAME", "FogModeCore")
    repo = FogModeRepository(
        boto3.resource("dynamodb", config=_BOTO_TIMEOUT_CONFIG).Table(table_name)
    )
    sns = boto3.client("sns", config=_BOTO_TIMEOUT_CONFIG)
    enable_bedrock = os.getenv("ENABLE_BEDROCK_BRIEFING", "false").lower() == "true"
    bedrock = (
        boto3.client("bedrock-runtime", config=_BEDROCK_TIMEOUT_CONFIG)
        if enable_bedrock
        else None
    )
    return dispatch_alert(
        payload=event,
        repo=repo,
        sns_client=sns,
        sns_topic_arn=os.getenv("ALERT_SNS_TOPIC_ARN"),
        bedrock_client=bedrock,
        enable_bedrock=enable_bedrock,
    )
