"""Deterministic, provenance-tracked Indian Railways zone enrichment module."""

from __future__ import annotations

import collections
import json
from pathlib import Path
from typing import Any

# Canonical Wikidata zone / operator label -> Fog Mode zone code
WIKIDATA_LABEL_TO_ZONE: dict[str, str] = {
    "central railway zone": "CR",
    "central railway": "CR",
    "eastern railway zone": "ER",
    "eastern railway": "ER",
    "east central railway zone": "ECR",
    "east central railway": "ECR",
    "east coast railway zone": "ECoR",
    "east coast railway": "ECoR",
    "northern railway zone": "NR",
    "northern railway": "NR",
    "north central railway zone": "NCR",
    "north central railway": "NCR",
    "north eastern railway zone": "NER",
    "north eastern railway": "NER",
    "northeast frontier railway zone": "NFR",
    "northeast frontier railway": "NFR",
    "north western railway zone": "NWR",
    "north western railway": "NWR",
    "southern railway zone": "SR",
    "southern railway": "SR",
    "south central railway zone": "SCR",
    "south central railway": "SCR",
    "south coast railway zone": "SCoR",
    "south coast railway": "SCoR",
    "south eastern railway zone": "SER",
    "south eastern railway": "SER",
    "south east central railway zone": "SECR",
    "south east central railway": "SECR",
    "south western railway zone": "SWR",
    "south western railway": "SWR",
    "western railway zone": "WR",
    "western railway": "WR",
    "west central railway zone": "WCR",
    "west central railway": "WCR",
    "konkan railway corporation": "KR",
    "konkan railway": "KR",
    "kolkata metro": "MTP",
    "metro railway, kolkata": "MTP",
    "rail network of kolkata": "MTP",
    # Division-level fallbacks when Wikidata omits parent zone
    "hyderabad railway division": "SCR",
    "secunderabad railway division": "SCR",
    "nanded railway division": "SCR",
    "vijayawada railway division": "SCoR",
    "guntur railway division": "SCoR",
    "guntakal railway division": "SCoR",
    "waltair railway division": "SCoR",
    "visakhapatnam railway division": "SCoR",
    "rayagada railway division": "ECoR",
    "khurda road railway division": "ECoR",
    "sambalpur railway division": "ECoR",
}

TECHNICAL_PREFIXES = ("XX-", "YY-")


def is_technical_code(code: str) -> bool:
    return code.upper().startswith(TECHNICAL_PREFIXES)


def normalize_upstream_zone(raw_zone: str | None, valid_zones: set[str]) -> str:
    z = (raw_zone or "").strip()
    if not z or z == "?":
        return ""
    # Preserve canonical casing if present (e.g., ECoR, SCoR)
    for vz in valid_zones:
        if vz.upper() == z.upper():
            return vz
    return ""


def load_wikidata_zones(wikidata_path: Path) -> dict[str, str]:
    """Load station_code -> zone_code mapping from a Wikidata SPARQL JSON dump."""
    if not wikidata_path.exists():
        return {}
    rows = json.loads(wikidata_path.read_text(encoding="utf-8"))
    candidates: dict[str, list[str]] = collections.defaultdict(list)

    for row in rows:
        code = (row.get("code", {}).get("value") or "").strip().upper()
        if not code:
            continue
        op_label = (row.get("operatorLabel", {}).get("value") or "").strip().lower()
        zn_label = (row.get("zoneLabel", {}).get("value") or "").strip().lower()

        # Check operator/division first for reorganized divisions (e.g. Vijayawada/Guntur/Rayagada)
        resolved = WIKIDATA_LABEL_TO_ZONE.get(op_label) or WIKIDATA_LABEL_TO_ZONE.get(zn_label)
        if resolved:
            candidates[code].append(resolved)

    mapping: dict[str, str] = {}
    for code, votes in candidates.items():
        if "SCoR" in votes:
            # Prefer current June 2026 official South Coast Railway assignment on dual-tagged rows
            mapping[code] = "SCoR"
        else:
            mapping[code] = collections.Counter(votes).most_common(1)[0][0]
    return mapping


def enrich_station_zones(
    stations: dict[str, dict[str, Any]],
    trains: dict[str, dict[str, Any]],
    valid_zones: set[str],
    overrides: dict[str, str] | None = None,
    wikidata_zones: dict[str, str] | None = None,
) -> dict[str, Any]:
    """Assign zones to every station in place with transparent zone_source provenance."""
    overrides = {k.upper(): v for k, v in (overrides or {}).items()}
    wikidata_zones = {k.upper(): v for k, v in (wikidata_zones or {}).items()}

    by_source: collections.Counter[str] = collections.Counter()

    # Pass 1: overrides -> wikidata -> upstream (skipping aliases for propagation pass)
    unresolved: list[str] = []
    for code, entry in stations.items():
        if entry.get("alias_of"):
            continue
        if code in overrides and overrides[code] in valid_zones:
            entry["zone"] = overrides[code]
            entry["zone_source"] = "verified_override"
            by_source["verified_override"] += 1
        elif code in wikidata_zones and wikidata_zones[code] in valid_zones:
            entry["zone"] = wikidata_zones[code]
            entry["zone_source"] = "wikidata"
            by_source["wikidata"] += 1
        else:
            norm = normalize_upstream_zone(entry.get("zone"), valid_zones)
            if norm:
                entry["zone"] = norm
                entry["zone_source"] = "upstream"
                by_source["upstream"] += 1
            elif is_technical_code(code):
                entry["zone"] = "TECHNICAL"
                entry["zone_source"] = "technical"
                by_source["technical"] += 1
            else:
                unresolved.append(code)

    # Pass 2: strict unanimous route-neighbor consensus (both nearest left & right known stops agree)
    known = {
        c: stations[c]["zone"]
        for c in stations
        if stations[c].get("zone") in valid_zones and not stations[c].get("alias_of")
    }
    left_votes: dict[str, set[str]] = collections.defaultdict(set)
    right_votes: dict[str, set[str]] = collections.defaultdict(set)

    for train in trains.values():
        stops = [sp[0] for sp in train.get("stops", [])]
        last_z: str | None = None
        for sc in stops:
            if sc in known:
                last_z = known[sc]
            elif last_z and sc in unresolved:
                left_votes[sc].add(last_z)
        next_z: str | None = None
        for sc in reversed(stops):
            if sc in known:
                next_z = known[sc]
            elif next_z and sc in unresolved:
                right_votes[sc].add(next_z)

    for code in unresolved:
        lv = left_votes.get(code, set())
        rv = right_votes.get(code, set())
        if len(lv) == 1 and len(rv) == 1 and lv == rv:
            inferred = next(iter(lv))
            stations[code]["zone"] = inferred
            stations[code]["zone_source"] = "route_inferred"
            by_source["route_inferred"] += 1
        else:
            stations[code]["zone"] = "UNVERIFIED"
            stations[code]["zone_source"] = "unverified"
            by_source["unverified"] += 1

    # Pass 3: propagate canonical zone to modern aliases (unless explicitly overridden)
    for code, entry in stations.items():
        alias_of = entry.get("alias_of")
        if not alias_of:
            continue
        if code in overrides and overrides[code] in valid_zones:
            entry["zone"] = overrides[code]
            entry["zone_source"] = "verified_override"
            by_source["verified_override"] += 1
        else:
            base = stations.get(alias_of, {})
            entry["zone"] = base.get("zone") or "UNVERIFIED"
            entry["zone_source"] = base.get("zone_source") or "unverified"
            by_source[entry["zone_source"]] += 1

    by_zone: collections.Counter[str] = collections.Counter(
        s.get("zone") or "UNVERIFIED" for s in stations.values()
    )
    return {
        "total_stations": len(stations),
        "by_source": dict(by_source),
        "by_zone": dict(by_zone),
        "verified_zone_count": sum(c for z, c in by_zone.items() if z in valid_zones),
    }
