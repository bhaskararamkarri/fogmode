"""Deterministic IST connection-risk engine for Fog Mode."""

from __future__ import annotations

from datetime import datetime, timedelta

from fogmode.models import (
    IST,
    FreshnessTier,
    LegStatus,
    RiskBreakdown,
    RiskClassification,
    RiskInput,
)


def normalize_ist(dt: datetime) -> datetime:
    """Normalize a naive or timezone-aware datetime into Asia/Kolkata."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=IST)
    return dt.astimezone(IST)


def to_ist_epoch_minutes(dt: datetime) -> int:
    """Convert a datetime to integer IST epoch minutes."""
    return int(normalize_ist(dt).timestamp() // 60)


def compute_base_mtt(platforms: int) -> int:
    """Base Minimum Transfer Time based on junction platform count."""
    if platforms <= 5:
        return 10
    if platforms <= 12:
        return 15
    return 20


def compute_freshness(data_age_minutes: int) -> tuple[FreshnessTier, int]:
    """Return (FreshnessTier, freshness_penalty_minutes) from telemetry age."""
    age = max(0, data_age_minutes)
    if age <= 10:
        return FreshnessTier.FRESH, 0
    if age <= 20:
        return FreshnessTier.AGING, 5
    if age <= 35:
        return FreshnessTier.DEGRADED, 10
    return FreshnessTier.STALE, 15


def evaluate_connection_risk(inp: RiskInput) -> RiskBreakdown:
    """Evaluate Leg 1 -> Junction -> Leg 2 connection feasibility deterministically."""
    sched_arr_1 = normalize_ist(inp.sched_arr_1)
    effective_delay_1 = max(0, inp.delay_1_minutes)
    eta_1 = sched_arr_1 + timedelta(minutes=effective_delay_1)

    effective_dep_2 = normalize_ist(inp.rescheduled_dep_2 or inp.sched_dep_2)

    raw_transfer = to_ist_epoch_minutes(effective_dep_2) - to_ist_epoch_minutes(eta_1)

    base_mtt = (
        inp.base_mtt_override
        if inp.base_mtt_override is not None
        else compute_base_mtt(inp.junction_platforms)
    )
    platform_penalty = 0 if inp.same_platform_confirmed else 5
    crowd_penalty = (
        inp.crowd_penalty_override if inp.crowd_penalty_override is not None else 0
    )
    effective_mtt = base_mtt + platform_penalty + crowd_penalty

    freshness_tier, freshness_penalty = compute_freshness(inp.data_age_minutes)
    net_buffer = raw_transfer - effective_mtt - freshness_penalty

    if inp.leg1_status in (LegStatus.CANCELLED, LegStatus.SHORT_TERMINATED):
        risk_status = RiskClassification.MISSED
        reason = f"Leg 1 status is {inp.leg1_status.value} prior to {inp.junction_code}."
    elif raw_transfer <= 0 or net_buffer < -5:
        risk_status = RiskClassification.MISSED
        reason = (
            f"Raw transfer {raw_transfer:+d}m / net buffer {net_buffer:+d}m "
            f"falls below feasible threshold at {inp.junction_code}."
        )
    elif -5 <= net_buffer <= -1:
        risk_status = RiskClassification.HIGH_RISK
        reason = (
            f"Net buffer {net_buffer:+d}m is in critical deficit (-5m to -1m) "
            f"after {effective_mtt}m MTT and {freshness_penalty}m {freshness_tier.value} penalty."
        )
    elif 0 <= net_buffer <= 14:
        risk_status = RiskClassification.AT_RISK
        reason = (
            f"Tight net buffer of {net_buffer:+d}m (0m to +14m) at {inp.junction_code}; "
            "any further delay threatens connection."
        )
    else:
        risk_status = RiskClassification.SAFE
        reason = (
            f"Healthy net buffer of {net_buffer:+d}m (>= +15m) at {inp.junction_code}."
        )

    return RiskBreakdown(
        junction_code=inp.junction_code.upper(),
        eta_1=eta_1,
        effective_dep_2=effective_dep_2,
        raw_transfer_minutes=raw_transfer,
        base_mtt_minutes=base_mtt,
        platform_penalty_minutes=platform_penalty,
        crowd_penalty_minutes=crowd_penalty,
        effective_mtt_minutes=effective_mtt,
        freshness_tier=freshness_tier,
        freshness_penalty_minutes=freshness_penalty,
        net_buffer_minutes=net_buffer,
        risk_status=risk_status,
        reason=reason,
    )
