"""Pydantic v2 domain models for Fog Mode."""

from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from typing import Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel, Field

IST = ZoneInfo("Asia/Kolkata")

SEAT_AVAILABILITY_DISCLAIMER = (
    "Schedule-verified alternative. Seat availability is not confirmed — verify on IRCTC before booking."
)


class RiskClassification(StrEnum):
    SAFE = "SAFE"
    AT_RISK = "AT_RISK"
    HIGH_RISK = "HIGH_RISK"
    MISSED = "MISSED"


class FreshnessTier(StrEnum):
    FRESH = "FRESH"
    AGING = "AGING"
    DEGRADED = "DEGRADED"
    STALE = "STALE"


class LegStatus(StrEnum):
    ON_TIME = "ON_TIME"
    DELAYED = "DELAYED"
    CANCELLED = "CANCELLED"
    SHORT_TERMINATED = "SHORT_TERMINATED"
    DIVERTED = "DIVERTED"


class TelemetryProvenance(StrEnum):
    LIVE = "LIVE TELEMETRY"
    SIMULATED = "SIMULATED TELEMETRY · DEMO MODE"


class NotificationChannel(StrEnum):
    EMAIL = "EMAIL"
    IN_APP = "IN_APP"
    SMS_DLT_READY = "SMS_DLT_READY"


class ZoneInfo(BaseModel):
    code: str
    name: str
    headquarters: str
    category: str = "zonal"
    station_count: int = 0
    note: str = ""


class StationInfo(BaseModel):
    code: str
    name: str
    state: str = ""
    zone: str = ""
    zone_name: str = ""
    zone_source: str = ""
    lat: float | None = None
    lon: float | None = None
    platforms: int = 3
    nsg1: bool = False
    crowd_penalty: int = 0
    redevelopment: bool = False
    direct_trains: int | None = None


class TrainSummary(BaseModel):
    train_no: str
    train_name: str
    train_type: str = ""
    from_station: str
    to_station: str
    departure_time: str
    arrival_time: str
    day_offset: int = 0
    distance_km: int | float = 0
    running_days: str = "1111111"


class RiskInput(BaseModel):
    junction_code: str
    sched_arr_1: datetime
    delay_1_minutes: int = 0
    sched_dep_2: datetime
    rescheduled_dep_2: datetime | None = None
    junction_platforms: int = Field(default=3, ge=1)
    base_mtt_override: int | None = Field(default=None, ge=0)
    same_platform_confirmed: bool = False
    crowd_penalty_override: int | None = Field(default=None, ge=0)
    data_age_minutes: int = Field(default=0, ge=0)
    leg1_status: LegStatus = LegStatus.ON_TIME


class RiskBreakdown(BaseModel):
    junction_code: str
    eta_1: datetime
    effective_dep_2: datetime
    raw_transfer_minutes: int
    base_mtt_minutes: int
    platform_penalty_minutes: int
    crowd_penalty_minutes: int
    effective_mtt_minutes: int
    freshness_tier: FreshnessTier
    freshness_penalty_minutes: int
    net_buffer_minutes: int
    risk_status: RiskClassification
    reason: str


class AlternativeTrain(BaseModel):
    train_no: str
    train_name: str
    train_type: str = ""
    board_station: str
    alight_station: str
    departure_ist: datetime
    arrival_ist: datetime
    transfer_margin_minutes: int
    net_buffer_minutes: int
    travel_duration_minutes: int
    extra_duration_vs_original_minutes: int | None = None
    rationale: str
    seat_disclaimer: Literal[
        "Schedule-verified alternative. Seat availability is not confirmed — verify on IRCTC before booking."
    ] = SEAT_AVAILABILITY_DISCLAIMER


class AlternativeSearchResult(BaseModel):
    junction_code: str
    target_station: str
    cluster_stations: list[str]
    eta_1_ist: datetime
    alternatives: list[AlternativeTrain]
    seat_disclaimer: str = SEAT_AVAILABILITY_DISCLAIMER
