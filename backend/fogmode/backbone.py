"""Read-only loader and query helpers for the preprocessed Indian Railways backbone."""

from __future__ import annotations

import gzip
import json
from datetime import date, datetime, time, timedelta
from functools import lru_cache
from pathlib import Path
from typing import Any

from fogmode.models import IST, StationInfo, TrainSummary

BACKBONE_PATH = Path(__file__).resolve().parent / "data" / "railway_backbone.json.gz"

# Bidirectional station code aliases for renamed Indian Railways junctions
_CODE_EQUIVALENTS: dict[str, str] = {
    "CSMT": "CSTM",
    "CSTM": "CSTM",
    "PRYJ": "ALD",
    "ALD": "ALD",
}


@lru_cache(maxsize=1)
def load_backbone() -> dict[str, Any]:
    """Load and cache the compressed railway backbone JSON in memory."""
    with gzip.open(BACKBONE_PATH, "rt", encoding="utf-8") as f:
        return json.load(f)


def resolve_route_code(code: str) -> str:
    """Resolve modern junction codes to the code stored in train route stops."""
    upper = code.strip().upper()
    return _CODE_EQUIVALENTS.get(upper, upper)


def get_station(code: str) -> StationInfo | None:
    """Fetch enriched station metadata by station code (case-insensitive)."""
    upper = code.strip().upper()
    data = load_backbone()
    raw = data["stations"].get(upper)
    if not raw:
        mapped = resolve_route_code(upper)
        raw = data["stations"].get(mapped)
    if not raw:
        return None
    return StationInfo(
        code=raw["code"],
        name=raw["name"],
        state=raw.get("state", ""),
        zone=raw.get("zone", ""),
        lat=raw.get("lat"),
        lon=raw.get("lon"),
        platforms=int(raw.get("platforms", 3)),
        nsg1=bool(raw.get("nsg1", False)),
        crowd_penalty=int(raw.get("crowd_penalty", 0)),
        redevelopment=bool(raw.get("redevelopment", False)),
    )


def search_stations(query: str, limit: int = 10) -> list[StationInfo]:
    """Search stations by code or name, prioritizing exact code and prefix matches."""
    q = query.strip().upper()
    if not q:
        return []
    data = load_backbone()
    stations = data["stations"]

    scored: list[tuple[int, str, dict[str, Any]]] = []
    for code, raw in stations.items():
        name_upper = raw["name"].upper()
        if code == q:
            rank = 0
        elif code.startswith(q):
            rank = 1
        elif name_upper.startswith(q):
            rank = 2
        elif q in name_upper or q in code:
            rank = 3
        else:
            continue
        scored.append((rank, code, raw))

    scored.sort(key=lambda item: (item[0], -int(item[2].get("nsg1", False)), item[1]))
    results: list[StationInfo] = []
    for _, _, raw in scored[: max(1, min(limit, 50))]:
        results.append(
            StationInfo(
                code=raw["code"],
                name=raw["name"],
                state=raw.get("state", ""),
                zone=raw.get("zone", ""),
                lat=raw.get("lat"),
                lon=raw.get("lon"),
                platforms=int(raw.get("platforms", 3)),
                nsg1=bool(raw.get("nsg1", False)),
                crowd_penalty=int(raw.get("crowd_penalty", 0)),
                redevelopment=bool(raw.get("redevelopment", False)),
            )
        )
    return results


def parse_hhmm(hhmm: str) -> time:
    hour_s, min_s = hhmm.split(":")
    return time(int(hour_s), int(min_s))


def compute_leg_datetimes(
    board_date: date,
    dep_hhmm: str,
    dep_day: int,
    arr_hhmm: str,
    arr_day: int,
) -> tuple[datetime, datetime]:
    """Compute IST departure and arrival datetimes, guarding midnight edge cases."""
    dep_t = parse_hhmm(dep_hhmm)
    arr_t = parse_hhmm(arr_hhmm)
    dep_dt = datetime.combine(board_date, dep_t, tzinfo=IST)
    day_diff = max(0, arr_day - dep_day)
    if day_diff == 0 and arr_t <= dep_t:
        day_diff = 1
    arr_dt = datetime.combine(board_date + timedelta(days=day_diff), arr_t, tzinfo=IST)
    return dep_dt, arr_dt


def runs_on_board_date(days_mask: str, board_date: date, stop_journey_day: int) -> bool:
    """Return True if a train with days_mask runs at a stop on board_date."""
    if len(days_mask) != 7:
        return True
    origin_date = board_date - timedelta(days=max(0, stop_journey_day - 1))
    return days_mask[origin_date.weekday()] == "1"


def find_trains_between(
    from_code: str,
    to_code: str,
    travel_date: date | None = None,
) -> list[TrainSummary]:
    """Find trains calling at from_code before to_code, optionally filtered by date."""
    from_route = resolve_route_code(from_code)
    to_route = resolve_route_code(to_code)
    if from_route == to_route:
        return []

    data = load_backbone()
    matches: list[TrainSummary] = []

    for train in data["trains"].values():
        stops = train["stops"]
        from_idx: int | None = None
        to_idx: int | None = None
        for idx, stop in enumerate(stops):
            st_code = stop[0]
            if st_code == from_route and from_idx is None:
                from_idx = idx
            elif st_code == to_route and from_idx is not None:
                to_idx = idx
                break

        if from_idx is None or to_idx is None:
            continue

        dep_stop = stops[from_idx]
        arr_stop = stops[to_idx]
        dep_hhmm = dep_stop[2] or dep_stop[1]
        arr_hhmm = arr_stop[1] or arr_stop[2]
        if not dep_hhmm or not arr_hhmm:
            continue

        dep_day = int(dep_stop[3])
        arr_day = int(arr_stop[3])
        if travel_date is not None and not runs_on_board_date(
            train["days"], travel_date, dep_day
        ):
            continue

        day_offset = max(0, arr_day - dep_day)
        if day_offset == 0 and parse_hhmm(arr_hhmm) <= parse_hhmm(dep_hhmm):
            day_offset = 1

        dist_km = round(float(arr_stop[4]) - float(dep_stop[4]), 1)
        matches.append(
            TrainSummary(
                train_no=train["no"],
                train_name=train["name"],
                train_type=train.get("type", ""),
                from_station=from_code.strip().upper(),
                to_station=to_code.strip().upper(),
                departure_time=dep_hhmm,
                arrival_time=arr_hhmm,
                day_offset=day_offset,
                distance_km=max(0.0, dist_km),
                running_days=train["days"],
            )
        )

    matches.sort(key=lambda t: (t.departure_time, t.train_no))
    return matches


def get_train_leg_schedule(
    train_no: str,
    from_code: str,
    to_code: str,
    board_date: date,
) -> tuple[TrainSummary, datetime, datetime] | None:
    """Resolve exact IST departure/arrival datetimes for a specific train leg."""
    data = load_backbone()
    train = data["trains"].get(train_no.strip())
    if not train:
        return None
    from_route = resolve_route_code(from_code)
    to_route = resolve_route_code(to_code)
    stops = train["stops"]

    from_idx: int | None = None
    to_idx: int | None = None
    for idx, stop in enumerate(stops):
        if stop[0] == from_route and from_idx is None:
            from_idx = idx
        elif stop[0] == to_route and from_idx is not None:
            to_idx = idx
            break
    if from_idx is None or to_idx is None:
        return None

    dep_stop = stops[from_idx]
    arr_stop = stops[to_idx]
    dep_hhmm = dep_stop[2] or dep_stop[1]
    arr_hhmm = arr_stop[1] or arr_stop[2]
    if not dep_hhmm or not arr_hhmm:
        return None

    dep_dt, arr_dt = compute_leg_datetimes(
        board_date=board_date,
        dep_hhmm=dep_hhmm,
        dep_day=int(dep_stop[3]),
        arr_hhmm=arr_hhmm,
        arr_day=int(arr_stop[3]),
    )
    summary = TrainSummary(
        train_no=train["no"],
        train_name=train["name"],
        train_type=train.get("type", ""),
        from_station=from_code.strip().upper(),
        to_station=to_code.strip().upper(),
        departure_time=dep_hhmm,
        arrival_time=arr_hhmm,
        day_offset=(arr_dt.date() - dep_dt.date()).days,
        distance_km=max(0.0, round(float(arr_stop[4]) - float(dep_stop[4]), 1)),
        running_days=train["days"],
    )
    return summary, dep_dt, arr_dt
