"""Tests for railway backbone loader and alternative onward train finder."""

from datetime import date, datetime
from zoneinfo import ZoneInfo

from fogmode.alt_finder import find_alternatives, get_city_cluster
from fogmode.backbone import find_trains_between, get_station, search_stations
from fogmode.models import SEAT_AVAILABILITY_DISCLAIMER

IST = ZoneInfo("Asia/Kolkata")


class TestBackboneLookup:
    def test_search_stations_returns_vijayawada_and_guntur(self) -> None:
        bza_hits = search_stations("BZA", limit=5)
        assert any(s.code == "BZA" and "VIJAYAWADA" in s.name.upper() for s in bza_hits)
        gnt_hits = search_stations("Guntur", limit=5)
        assert any(s.code == "GNT" for s in gnt_hits)

    def test_major_junction_enrichment_and_aliases(self) -> None:
        bza = get_station("BZA")
        assert bza is not None
        assert bza.platforms == 10
        assert bza.nsg1 is True
        assert bza.crowd_penalty == 3

        sc = get_station("SC")
        assert sc is not None
        assert sc.platforms == 10
        assert sc.crowd_penalty == 5

        csmt = get_station("CSMT")
        assert csmt is not None
        assert csmt.platforms == 18

        pryj = get_station("PRYJ")
        assert pryj is not None
        assert pryj.platforms == 10

    def test_find_trains_between_gnt_and_bza(self) -> None:
        trains = find_trains_between("GNT", "BZA", travel_date=date(2026, 12, 17))
        assert len(trains) >= 10
        assert any(t.train_no == "17239" for t in trains)


class TestAlternativeFinder:
    def test_city_cluster_for_secunderabad_includes_hyb_kcg_chz(self) -> None:
        cluster = get_city_cluster("SC")
        assert {"SC", "HYB", "KCG", "CHZ"}.issubset(set(cluster))

    def test_bza_to_sc_finds_feasible_onward_alternatives_with_disclaimer(self) -> None:
        # Leg 1 ETA at BZA = 09:40 IST (e.g., 17239 Simhadri Exp +35m delay)
        eta_1 = datetime(2026, 12, 17, 9, 40, tzinfo=IST)
        result = find_alternatives(
            junction_code="BZA",
            target_station="SC",
            eta_1=eta_1,
            effective_mtt_minutes=23,
            original_leg2_train_no="17204",
            original_leg2_duration_minutes=390,
        )
        assert result.seat_disclaimer == SEAT_AVAILABILITY_DISCLAIMER
        assert len(result.alternatives) > 0
        assert {"SC", "HYB", "KCG", "CHZ"}.issubset(set(result.cluster_stations))

        for alt in result.alternatives:
            assert alt.transfer_margin_minutes >= 23
            assert alt.net_buffer_minutes >= 0
            assert alt.departure_ist > eta_1
            assert alt.arrival_ist > alt.departure_ist
            assert alt.alight_station in result.cluster_stations
            assert alt.seat_disclaimer == SEAT_AVAILABILITY_DISCLAIMER
            assert alt.rationale

    def test_alternatives_sorted_by_safe_margin_then_earliest_arrival(self) -> None:
        eta_1 = datetime(2026, 12, 17, 9, 40, tzinfo=IST)
        result = find_alternatives(
            junction_code="BZA",
            target_station="SC",
            eta_1=eta_1,
            effective_mtt_minutes=23,
        )
        assert len(result.alternatives) >= 2
        safe_group = [a for a in result.alternatives if a.net_buffer_minutes >= 15]
        tight_group = [a for a in result.alternatives if a.net_buffer_minutes < 15]
        # All safe alternatives come before tight ones, each sorted by earliest arrival
        assert result.alternatives == (
            sorted(safe_group, key=lambda a: (a.arrival_ist, a.transfer_margin_minutes))
            + sorted(tight_group, key=lambda a: (a.arrival_ist, a.transfer_margin_minutes))
        )

    def test_overnight_alternative_search_spans_midnight(self) -> None:
        # Late-night ETA at BZA = 23:15 IST -> finds early-morning next-day BZA->SC trains
        eta_1 = datetime(2026, 12, 17, 23, 15, tzinfo=IST)
        result = find_alternatives(
            junction_code="BZA",
            target_station="SC",
            eta_1=eta_1,
            effective_mtt_minutes=23,
        )
        assert len(result.alternatives) > 0
        assert any(alt.departure_ist.date() == date(2026, 12, 18) for alt in result.alternatives)
