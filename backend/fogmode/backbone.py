"""Read-only loader and query helpers for the preprocessed Indian Railways backbone."""

from __future__ import annotations

import gzip
import json
from datetime import date, datetime, time, timedelta
from functools import lru_cache
from pathlib import Path
from typing import Any

from fogmode.models import IST, StationInfo, TrainSummary, ZoneInfo

BACKBONE_PATH = Path(__file__).resolve().parent / "data" / "railway_backbone.json.gz"

# Bidirectional station code aliases for renamed Indian Railways junctions
_CODE_EQUIVALENTS: dict[str, str] = {
    "CSMT": "CSTM",
    "CSTM": "CSTM",
    "PRYJ": "ALD",
    "ALD": "ALD",
}

# Popular city / metro search aliases -> station codes
_CITY_ALIASES: dict[str, tuple[str, ...]] = {
    "HYDERABAD": ("SC", "HYB", "KCG", "CHZ", "LPI"),
    "SECUNDERABAD": ("SC", "HYB", "KCG"),
    "MUMBAI": ("CSMT", "CSTM", "LTT", "MMCT", "BCT", "BDTS", "DR", "KYN", "TNA"),
    "BOMBAY": ("CSMT", "CSTM", "LTT", "MMCT", "BCT", "BDTS", "DR"),
    "DELHI": ("NDLS", "NZM", "ANVT", "DLI", "DEE"),
    "NEW DELHI": ("NDLS", "NZM", "ANVT"),
    "BENGALURU": ("SBC", "YPR", "SMVB", "KJM", "BNC"),
    "BANGALORE": ("SBC", "YPR", "SMVB", "KJM", "BNC"),
    "CHENNAI": ("MAS", "MS", "TBM"),
    "MADRAS": ("MAS", "MS", "TBM"),
    "KOLKATA": ("HWH", "SDAH", "KOAA", "SHM", "SRC"),
    "CALCUTTA": ("HWH", "SDAH", "KOAA", "SHM"),
    "VIJAYAWADA": ("BZA", "GNT"),
    "GUNTUR": ("GNT", "BZA"),
    "PRAYAGRAJ": ("PRYJ", "ALD"),
    "ALLAHABAD": ("PRYJ", "ALD"),
    "PUNE": ("PUNE",),
    "AHMEDABAD": ("ADI",),
    "PATNA": ("PNBE", "DNR", "PPTA"),
    "KANPUR": ("CNB",),
    "AMRITSAR": ("ASR",),
}

_DEFAULT_POPULAR_CODES: tuple[str, ...] = (
    "GNT",
    "BZA",
    "SC",
    "NDLS",
    "CSMT",
    "HWH",
    "MAS",
    "SBC",
    "CNB",
    "PNBE",
    "PRYJ",
    "ADI",
)


@lru_cache(maxsize=1)
def _code_to_city_aliases() -> dict[str, tuple[str, ...]]:
    """Reverse index from station code to matching city alias keywords."""
    mapping: dict[str, list[str]] = {}
    for city, codes in _CITY_ALIASES.items():
        for code in codes:
            mapping.setdefault(code, []).append(city)
    return {code: tuple(words) for code, words in mapping.items()}


@lru_cache(maxsize=64)
def _connected_route_counts(
    from_route: str,
    to_route: str,
    date_iso: str,
) -> dict[str, int]:
    """Count direct trains reaching stops after from_route (or before to_route)."""
    data = load_backbone()
    travel_date = date.fromisoformat(date_iso) if date_iso else None
    counts: dict[str, int] = {}

    for train in data["trains"].values():
        stops = train["stops"]
        if from_route:
            anchor_idx: int | None = None
            for idx, stop in enumerate(stops):
                if stop[0] == from_route:
                    anchor_idx = idx
                    break
            if anchor_idx is None:
                continue
            if travel_date is not None and not runs_on_board_date(
                train["days"], travel_date, int(stops[anchor_idx][3])
            ):
                continue
            seen_after: set[str] = set()
            for stop in stops[anchor_idx + 1 :]:
                st_code = stop[0]
                if st_code != from_route and st_code not in seen_after:
                    seen_after.add(st_code)
                    counts[st_code] = counts.get(st_code, 0) + 1
        elif to_route:
            target_idx: int | None = None
            for idx, stop in enumerate(stops):
                if stop[0] == to_route:
                    target_idx = idx
                    break
            if target_idx is None or target_idx == 0:
                continue
            seen_before: set[str] = set()
            for stop in stops[:target_idx]:
                st_code = stop[0]
                if st_code != to_route and st_code not in seen_before:
                    seen_before.add(st_code)
                    if travel_date is None or runs_on_board_date(
                        train["days"], travel_date, int(stop[3])
                    ):
                        counts[st_code] = counts.get(st_code, 0) + 1
    return counts


@lru_cache(maxsize=1)
def load_backbone() -> dict[str, Any]:
    """Load and cache the compressed railway backbone JSON in memory."""
    with gzip.open(BACKBONE_PATH, "rt", encoding="utf-8") as f:
        return json.load(f)


def resolve_route_code(code: str) -> str:
    """Resolve modern junction codes to the code stored in train route stops."""
    upper = code.strip().upper()
    return _CODE_EQUIVALENTS.get(upper, upper)


def _zone_name(zone_code: str, data: dict[str, Any]) -> str:
    if not zone_code:
        return ""
    z_info = data.get("zones", {}).get(zone_code)
    if z_info:
        return str(z_info.get("name", ""))
    if zone_code == "UNVERIFIED":
        return "Unverified Zone"
    if zone_code == "TECHNICAL":
        return "Technical Waypoint"
    return zone_code


def _resolve_zone_code(zone_code: str, data: dict[str, Any]) -> str | None:
    needle = zone_code.strip().upper()
    if not needle:
        return None
    for code in data.get("zones", {}):
        if code.upper() == needle:
            return code
    if needle in {"UNVERIFIED", "TECHNICAL"}:
        return needle
    return None


def list_zones() -> list[ZoneInfo]:
    """Return all Indian Railways zones in catalog order with live station counts."""
    data = load_backbone()
    zones_map = data.get("zones", {})
    counts: dict[str, int] = {}
    for st in data["stations"].values():
        zc = st.get("zone", "")
        if zc:
            counts[zc] = counts.get(zc, 0) + 1
    result: list[ZoneInfo] = []
    for code, z in zones_map.items():
        result.append(
            ZoneInfo(
                code=code,
                name=str(z.get("name", code)),
                headquarters=str(z.get("headquarters", "")),
                category=str(z.get("category", "zonal")),
                station_count=int(counts.get(code, 0)),
                note=str(z.get("note", "")),
            )
        )
    return result


def get_zone_stations(
    zone_code: str,
    query: str = "",
    limit: int = 100,
    offset: int = 0,
) -> tuple[ZoneInfo | None, int, list[StationInfo]]:
    """Return zone metadata and paginated stations inside that zone."""
    data = load_backbone()
    canonical = _resolve_zone_code(zone_code, data)
    if canonical is None:
        return None, 0, []

    zones_map = data.get("zones", {})
    q = query.strip().upper()
    matched: list[dict[str, Any]] = []
    for raw in data["stations"].values():
        if raw.get("zone") != canonical:
            continue
        if q:
            code_u = raw["code"].upper()
            name_u = raw["name"].upper()
            state_u = raw.get("state", "").upper()
            if q not in code_u and q not in name_u and q not in state_u:
                continue
        matched.append(raw)

    matched.sort(
        key=lambda r: (
            -int(r.get("nsg1", False)),
            -int(r.get("platforms", 3)),
            r.get("name", "").upper(),
            r.get("code", ""),
        )
    )
    total = len(matched)
    page_limit = max(1, min(limit, 500))
    page_offset = max(0, offset)
    page_items = [_station_from_raw(r) for r in matched[page_offset : page_offset + page_limit]]

    if canonical in zones_map:
        z_raw = zones_map[canonical]
        zone_info = ZoneInfo(
            code=canonical,
            name=str(z_raw.get("name", canonical)),
            headquarters=str(z_raw.get("headquarters", "")),
            category=str(z_raw.get("category", "zonal")),
            station_count=sum(1 for r in data["stations"].values() if r.get("zone") == canonical),
            note=str(z_raw.get("note", "")),
        )
    else:
        zone_info = ZoneInfo(
            code=canonical,
            name=_zone_name(canonical, data),
            headquarters="—",
            category="other",
            station_count=sum(1 for r in data["stations"].values() if r.get("zone") == canonical),
            note="Non-zonal entries preserved transparently for data honesty.",
        )
    return zone_info, total, page_items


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
    return _station_from_raw(raw)


def _station_from_raw(raw: dict[str, Any], direct_trains: int | None = None) -> StationInfo:
    data = load_backbone()
    zone_code = raw.get("zone", "")
    return StationInfo(
        code=raw["code"],
        name=raw["name"],
        state=raw.get("state", ""),
        zone=zone_code,
        zone_name=_zone_name(zone_code, data),
        zone_source=raw.get("zone_source", ""),
        lat=raw.get("lat"),
        lon=raw.get("lon"),
        platforms=int(raw.get("platforms", 3)),
        nsg1=bool(raw.get("nsg1", False)),
        crowd_penalty=int(raw.get("crowd_penalty", 0)),
        redevelopment=bool(raw.get("redevelopment", False)),
        direct_trains=direct_trains,
    )


def search_stations(
    query: str = "",
    limit: int = 10,
    connected_from: str | None = None,
    connected_to: str | None = None,
    travel_date: date | None = None,
    zone: str | None = None,
) -> list[StationInfo]:
    """Search stations by code, name, or city alias, prioritizing connected stations."""
    q = query.strip().upper()
    from_route = resolve_route_code(connected_from) if connected_from else ""
    to_route = resolve_route_code(connected_to) if connected_to else ""
    date_iso = travel_date.isoformat() if travel_date else ""

    data = load_backbone()
    stations = data["stations"]
    max_items = max(1, min(limit, 50))
    canonical_zone = _resolve_zone_code(zone, data) if zone else None
    if zone and canonical_zone is None:
        return []

    counts: dict[str, int] = {}
    has_connection_context = bool(from_route or to_route)
    if has_connection_context:
        counts = _connected_route_counts(from_route, to_route, date_iso)

    def _direct_count(code: str) -> int | None:
        if not has_connection_context:
            return None
        return counts.get(resolve_route_code(code), 0)

    # Empty query -> instant contextual defaults (connected stations or major hubs)
    if not q:
        if has_connection_context:
            ranked_connected: list[tuple[int, int, str, dict[str, Any]]] = []
            for code, raw in stations.items():
                if canonical_zone and raw.get("zone") != canonical_zone:
                    continue
                dt = counts.get(resolve_route_code(code), 0)
                if dt > 0:
                    ranked_connected.append((-dt, -int(raw.get("nsg1", False)), code, raw))
            ranked_connected.sort(key=lambda item: (item[0], item[1], item[2]))
            return [
                _station_from_raw(raw, direct_trains=counts.get(resolve_route_code(raw["code"]), 0))
                for _, _, _, raw in ranked_connected[:max_items]
            ]

        if canonical_zone:
            _, _, zoned = get_zone_stations(canonical_zone, limit=max_items, offset=0)
            return zoned

        defaults: list[StationInfo] = []
        for code in _DEFAULT_POPULAR_CODES:
            raw = stations.get(code)
            if raw:
                defaults.append(_station_from_raw(raw, direct_trains=None))
            if len(defaults) >= max_items:
                break
        return defaults

    alias_index = _code_to_city_aliases()
    scored: list[tuple[int, int, int, int, str, dict[str, Any], int | None]] = []

    for code, raw in stations.items():
        if canonical_zone and raw.get("zone") != canonical_zone:
            continue
        name_upper = raw["name"].upper()
        words = name_upper.split()
        aliases = alias_index.get(code, ())

        if code == q:
            rank = 0
        elif code.startswith(q):
            rank = 1
        elif name_upper.startswith(q) or any(w.startswith(q) for w in words):
            rank = 2
        elif any(a.startswith(q) or q in a for a in aliases):
            rank = 3
        elif q in name_upper or q in code:
            rank = 4
        else:
            continue

        direct_cnt = _direct_count(code)
        conn_bucket = 0 if (direct_cnt is not None and direct_cnt > 0) else 1
        scored.append(
            (
                conn_bucket if has_connection_context else 0,
                rank,
                -(direct_cnt or 0),
                -int(raw.get("nsg1", False)),
                code,
                raw,
                direct_cnt,
            )
        )

    scored.sort(key=lambda item: (item[0], item[1], item[2], item[3], item[4]))
    return [_station_from_raw(item[5], direct_trains=item[6]) for item in scored[:max_items]]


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
