"""Mandatory unit tests for Fog Mode deterministic connection-risk engine."""

from datetime import datetime
from zoneinfo import ZoneInfo

import pytest

from fogmode.models import (
    FreshnessTier,
    LegStatus,
    RiskClassification,
    RiskInput,
)
from fogmode.risk_engine import evaluate_connection_risk

IST = ZoneInfo("Asia/Kolkata")


def _ist(day: int, hour: int, minute: int) -> datetime:
    return datetime(2026, 12, day, hour, minute, tzinfo=IST)


class TestMandatoryPromptScenarios:
    def test_core_prompt_bza_missed(self) -> None:
        """Arr 10:00, Delay +35m -> ETA 10:35, Dep 10:40, MTT 15m, Age 4m -> Raw +5m, Net -10m -> MISSED."""
        result = evaluate_connection_risk(
            RiskInput(
                junction_code="BZA",
                sched_arr_1=_ist(17, 10, 0),
                delay_1_minutes=35,
                sched_dep_2=_ist(17, 10, 40),
                junction_platforms=10,
                same_platform_confirmed=True,
                crowd_penalty_override=0,
                data_age_minutes=4,
            )
        )
        assert result.eta_1 == _ist(17, 10, 35)
        assert result.raw_transfer_minutes == 5
        assert result.effective_mtt_minutes == 15
        assert result.freshness_penalty_minutes == 0
        assert result.freshness_tier == FreshnessTier.FRESH
        assert result.net_buffer_minutes == -10
        assert result.risk_status == RiskClassification.MISSED

    def test_healthy_bza_safe(self) -> None:
        """Arr 10:00, Delay +5m, Dep 10:40, MTT 18m (15+3), Age 5m -> Raw +35m, Net +17m -> SAFE."""
        result = evaluate_connection_risk(
            RiskInput(
                junction_code="BZA",
                sched_arr_1=_ist(17, 10, 0),
                delay_1_minutes=5,
                sched_dep_2=_ist(17, 10, 40),
                junction_platforms=10,
                same_platform_confirmed=True,
                crowd_penalty_override=3,
                data_age_minutes=5,
            )
        )
        assert result.raw_transfer_minutes == 35
        assert result.effective_mtt_minutes == 18
        assert result.freshness_penalty_minutes == 0
        assert result.net_buffer_minutes == 17
        assert result.risk_status == RiskClassification.SAFE

    def test_patchy_ntes_bza_high_risk(self) -> None:
        """Arr 10:00, Delay +12m, Dep 10:40, MTT 20m (15+5), Age 25m (DEGRADED, +10m) -> Raw +28m, Net -2m -> HIGH_RISK."""
        result = evaluate_connection_risk(
            RiskInput(
                junction_code="BZA",
                sched_arr_1=_ist(17, 10, 0),
                delay_1_minutes=12,
                sched_dep_2=_ist(17, 10, 40),
                junction_platforms=10,
                same_platform_confirmed=False,
                crowd_penalty_override=0,
                data_age_minutes=25,
            )
        )
        assert result.raw_transfer_minutes == 28
        assert result.effective_mtt_minutes == 20
        assert result.freshness_tier == FreshnessTier.DEGRADED
        assert result.freshness_penalty_minutes == 10
        assert result.net_buffer_minutes == -2
        assert result.risk_status == RiskClassification.HIGH_RISK

    def test_mega_hub_ndls_high_risk(self) -> None:
        """Arr 08:00, Delay +45m, Dep 09:05, MTT 23m (15+5+3), Age 6m -> Raw +20m, Net -3m -> HIGH_RISK."""
        result = evaluate_connection_risk(
            RiskInput(
                junction_code="NDLS",
                sched_arr_1=_ist(17, 8, 0),
                delay_1_minutes=45,
                sched_dep_2=_ist(17, 9, 5),
                base_mtt_override=15,
                same_platform_confirmed=False,
                crowd_penalty_override=3,
                data_age_minutes=6,
            )
        )
        assert result.raw_transfer_minutes == 20
        assert result.effective_mtt_minutes == 23
        assert result.freshness_penalty_minutes == 0
        assert result.net_buffer_minutes == -3
        assert result.risk_status == RiskClassification.HIGH_RISK

    def test_dense_fog_ndls_missed(self) -> None:
        """Arr 06:00, Delay +240m, Dep 09:30, MTT 25m, Age 8m -> Raw -30m, Net -55m -> MISSED."""
        result = evaluate_connection_risk(
            RiskInput(
                junction_code="NDLS",
                sched_arr_1=_ist(17, 6, 0),
                delay_1_minutes=240,
                sched_dep_2=_ist(17, 9, 30),
                junction_platforms=16,
                same_platform_confirmed=False,
                crowd_penalty_override=0,
                data_age_minutes=8,
            )
        )
        assert result.raw_transfer_minutes == -30
        assert result.effective_mtt_minutes == 25
        assert result.net_buffer_minutes == -55
        assert result.risk_status == RiskClassification.MISSED


class TestBoundariesAndEdgeCases:
    @pytest.mark.parametrize(
        "net_target,expected_status",
        [
            (-6, RiskClassification.MISSED),
            (-5, RiskClassification.HIGH_RISK),
            (-1, RiskClassification.HIGH_RISK),
            (0, RiskClassification.AT_RISK),
            (14, RiskClassification.AT_RISK),
            (15, RiskClassification.SAFE),
        ],
    )
    def test_classification_boundaries(
        self, net_target: int, expected_status: RiskClassification
    ) -> None:
        # Base MTT 10 (<=5 platforms), same platform (0), no crowd (0), fresh age 0 (0) => effective_mtt=10
        # raw_transfer = 10 + net_target
        dep_minute = 10 + net_target
        # sched_arr_1 = 10:00, delay = 0 -> sched_dep_2 = 10:00 + (10 + net_target) minutes
        hour = 10 + (dep_minute // 60)
        minute = dep_minute % 60
        result = evaluate_connection_risk(
            RiskInput(
                junction_code="GNT",
                sched_arr_1=_ist(17, 10, 0),
                delay_1_minutes=0,
                sched_dep_2=_ist(17, hour, minute),
                junction_platforms=4,
                same_platform_confirmed=True,
                crowd_penalty_override=0,
                data_age_minutes=0,
            )
        )
        assert result.net_buffer_minutes == net_target
        assert result.risk_status == expected_status

    def test_raw_transfer_zero_is_missed_even_if_mtt_zeroed(self) -> None:
        result = evaluate_connection_risk(
            RiskInput(
                junction_code="GNT",
                sched_arr_1=_ist(17, 10, 0),
                delay_1_minutes=15,
                sched_dep_2=_ist(17, 10, 15),
                junction_platforms=3,
                same_platform_confirmed=True,
                crowd_penalty_override=0,
                data_age_minutes=0,
            )
        )
        assert result.raw_transfer_minutes == 0
        assert result.risk_status == RiskClassification.MISSED

    def test_overnight_midnight_wrap_around(self) -> None:
        """Leg 1 arr 23:45 IST, delay 0 -> Leg 2 dep 00:30 next day -> raw +45m."""
        result = evaluate_connection_risk(
            RiskInput(
                junction_code="BZA",
                sched_arr_1=_ist(17, 23, 45),
                delay_1_minutes=0,
                sched_dep_2=_ist(18, 0, 30),
                junction_platforms=10,
                same_platform_confirmed=False,
                crowd_penalty_override=3,
                data_age_minutes=5,
            )
        )
        assert result.raw_transfer_minutes == 45
        assert result.effective_mtt_minutes == 23
        assert result.net_buffer_minutes == 22
        assert result.risk_status == RiskClassification.SAFE

    @pytest.mark.parametrize(
        "status",
        [LegStatus.CANCELLED, LegStatus.SHORT_TERMINATED],
    )
    def test_cancellation_or_short_termination_forces_missed(
        self, status: LegStatus
    ) -> None:
        result = evaluate_connection_risk(
            RiskInput(
                junction_code="BZA",
                sched_arr_1=_ist(17, 10, 0),
                delay_1_minutes=0,
                sched_dep_2=_ist(17, 14, 0),
                junction_platforms=10,
                same_platform_confirmed=True,
                crowd_penalty_override=0,
                data_age_minutes=1,
                leg1_status=status,
            )
        )
        assert result.risk_status == RiskClassification.MISSED

    def test_negative_delay_clamped_to_zero_early_arrival_does_not_inflate(self) -> None:
        """ETA_1 = sched_arr_1 + max(0, delay_1)."""
        result = evaluate_connection_risk(
            RiskInput(
                junction_code="BZA",
                sched_arr_1=_ist(17, 10, 0),
                delay_1_minutes=-10,
                sched_dep_2=_ist(17, 10, 40),
                junction_platforms=10,
                same_platform_confirmed=True,
                crowd_penalty_override=0,
                data_age_minutes=0,
            )
        )
        assert result.eta_1 == _ist(17, 10, 0)
        assert result.raw_transfer_minutes == 40
        assert result.net_buffer_minutes == 25

    def test_rescheduled_leg2_departure_used_when_present(self) -> None:
        result = evaluate_connection_risk(
            RiskInput(
                junction_code="BZA",
                sched_arr_1=_ist(17, 10, 0),
                delay_1_minutes=35,
                sched_dep_2=_ist(17, 10, 40),
                rescheduled_dep_2=_ist(17, 11, 15),
                junction_platforms=10,
                same_platform_confirmed=True,
                crowd_penalty_override=0,
                data_age_minutes=4,
            )
        )
        assert result.raw_transfer_minutes == 40
        assert result.net_buffer_minutes == 25
        assert result.risk_status == RiskClassification.SAFE

    @pytest.mark.parametrize(
        "age,expected_tier,expected_penalty",
        [
            (0, FreshnessTier.FRESH, 0),
            (10, FreshnessTier.FRESH, 0),
            (11, FreshnessTier.AGING, 5),
            (20, FreshnessTier.AGING, 5),
            (21, FreshnessTier.DEGRADED, 10),
            (35, FreshnessTier.DEGRADED, 10),
            (36, FreshnessTier.STALE, 15),
        ],
    )
    def test_freshness_tiers(
        self, age: int, expected_tier: FreshnessTier, expected_penalty: int
    ) -> None:
        result = evaluate_connection_risk(
            RiskInput(
                junction_code="BZA",
                sched_arr_1=_ist(17, 10, 0),
                delay_1_minutes=0,
                sched_dep_2=_ist(17, 11, 0),
                junction_platforms=10,
                same_platform_confirmed=True,
                crowd_penalty_override=0,
                data_age_minutes=age,
            )
        )
        assert result.freshness_tier == expected_tier
        assert result.freshness_penalty_minutes == expected_penalty
