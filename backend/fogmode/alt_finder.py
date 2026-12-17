"""Schedule-verified onward alternative finder with city-cluster expansion."""

from __future__ import annotations

from datetime import datetime, timedelta

from fogmode.backbone import (
    compute_leg_datetimes,
    load_backbone,
    resolve_route_code,
    runs_on_board_date,
)
from fogmode.models import (
    SEAT_AVAILABILITY_DISCLAIMER,
    AlternativeSearchResult,
    AlternativeTrain,
)
from fogmode.risk_engine import normalize_ist, to_ist_epoch_minutes

# Indian Railways metro / terminal city clusters
CITY_CLUSTERS: tuple[tuple[str, ...], ...] = (
    ("SC", "HYB", "KCG", "CHZ", "LPI"),
    ("CSMT", "CSTM", "DR", "LTT", "MMCT", "BCT", "BDTS", "KYN", "TNA", "PNVL"),
    ("NDLS", "DLI", "NZM", "ANVT", "DEE", "DSJ"),
    ("HWH", "SDAH", "KOAA", "SHM", "SRC"),
    ("MAS", "MS", "TBM"),
    ("SBC", "YPR", "SMVB", "KJM", "BNC"),
    ("BZA", "GNT", "RYP"),
)


def get_city_cluster(station_code: str) -> list[str]:
    """Return city-cluster station codes starting with the primary station."""
    upper = station_code.strip().upper()
    for cluster in CITY_CLUSTERS:
        if upper in cluster:
            ordered = [upper] + [c for c in cluster if c != upper]
            return ordered
    return [upper]


def find_alternatives(
    junction_code: str,
    target_station: str,
    eta_1: datetime,
    effective_mtt_minutes: int,
    original_leg2_train_no: str | None = None,
    original_leg2_duration_minutes: int | None = None,
    search_window_hours: int = 18,
    max_results: int = 10,
) -> AlternativeSearchResult:
    """Find feasible onward trains from junction_code to target_station city cluster."""
    eta_ist = normalize_ist(eta_1)
    eta_min = to_ist_epoch_minutes(eta_ist)
    window_end = eta_ist + timedelta(hours=search_window_hours)

    junction_upper = junction_code.strip().upper()
    target_upper = target_station.strip().upper()
    cluster = get_city_cluster(target_upper)

    board_candidates = [junction_upper]
    target_route_map = {resolve_route_code(c): c for c in cluster}
    board_route_map = {resolve_route_code(b): b for b in board_candidates}

    data = load_backbone()
    candidate_dates = sorted({eta_ist.date(), window_end.date()})
    seen_keys: set[tuple[str, str, str, datetime]] = set()
    alternatives: list[AlternativeTrain] = []

    for train in data["trains"].values():
        stops = train["stops"]
        board_matches: list[tuple[int, str]] = []
        for idx, stop in enumerate(stops):
            if stop[0] in board_route_map:
                board_matches.append((idx, board_route_map[stop[0]]))
        if not board_matches:
            continue

        b_idx, b_station = board_matches[0]
        b_stop = stops[b_idx]
        dep_hhmm = b_stop[2] or b_stop[1]
        if not dep_hhmm:
            continue
        b_day = int(b_stop[3])

        # Prefer primary target_station over other cluster terminals on the same train
        best_alight: tuple[int, str, list] | None = None
        for a_idx in range(b_idx + 1, len(stops)):
            st_code = stops[a_idx][0]
            if st_code in target_route_map:
                cand_station = target_route_map[st_code]
                if best_alight is None or cand_station == target_upper:
                    best_alight = (a_idx, cand_station, stops[a_idx])
                    if cand_station == target_upper:
                        break

        if best_alight is None:
            continue
        _, alight_station, a_stop = best_alight
        arr_hhmm = a_stop[1] or a_stop[2]
        if not arr_hhmm:
            continue
        a_day = int(a_stop[3])

        for b_date in candidate_dates:
            if not runs_on_board_date(train["days"], b_date, b_day):
                continue
            dep_dt, arr_dt = compute_leg_datetimes(
                board_date=b_date,
                dep_hhmm=dep_hhmm,
                dep_day=b_day,
                arr_hhmm=arr_hhmm,
                arr_day=a_day,
            )
            if dep_dt <= eta_ist or dep_dt > window_end:
                continue

            transfer_margin = to_ist_epoch_minutes(dep_dt) - eta_min
            net_buffer = transfer_margin - effective_mtt_minutes
            if net_buffer < 0:
                continue

            if (
                original_leg2_train_no
                and train["no"] == original_leg2_train_no
                and transfer_margin < 120
            ):
                continue

            dedup_key = (train["no"], b_station, alight_station, dep_dt)
            if dedup_key in seen_keys:
                continue
            seen_keys.add(dedup_key)

            duration_min = to_ist_epoch_minutes(arr_dt) - to_ist_epoch_minutes(dep_dt)
            extra_duration = (
                duration_min - original_leg2_duration_minutes
                if original_leg2_duration_minutes is not None
                else None
            )
            margin_label = "SAFE margin" if net_buffer >= 15 else "tight feasible margin"
            cluster_note = (
                f" via {alight_station} (city cluster)"
                if alight_station != target_upper
                else ""
            )
            rationale = (
                f"Departs {b_station} at {dep_dt.strftime('%H:%M')} IST "
                f"({transfer_margin:+d}m raw / {net_buffer:+d}m net buffer after "
                f"{effective_mtt_minutes}m MTT — {margin_label}), arriving "
                f"{alight_station} at {arr_dt.strftime('%H:%M')} IST{cluster_note}."
            )

            alternatives.append(
                AlternativeTrain(
                    train_no=train["no"],
                    train_name=train["name"],
                    train_type=train.get("type", ""),
                    board_station=b_station,
                    alight_station=alight_station,
                    departure_ist=dep_dt,
                    arrival_ist=arr_dt,
                    transfer_margin_minutes=transfer_margin,
                    net_buffer_minutes=net_buffer,
                    travel_duration_minutes=duration_min,
                    extra_duration_vs_original_minutes=extra_duration,
                    rationale=rationale,
                    seat_disclaimer=SEAT_AVAILABILITY_DISCLAIMER,
                )
            )

    alternatives.sort(
        key=lambda a: (
            0 if a.net_buffer_minutes >= 15 else 1,
            a.arrival_ist,
            a.transfer_margin_minutes,
        )
    )

    return AlternativeSearchResult(
        junction_code=junction_upper,
        target_station=target_upper,
        cluster_stations=cluster,
        eta_1_ist=eta_ist,
        alternatives=alternatives[:max_results],
        seat_disclaimer=SEAT_AVAILABILITY_DISCLAIMER,
    )
