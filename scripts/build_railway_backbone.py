"""Build compact, enriched read-only railway backbone artifact for Fog Mode Lambdas.

Reads raw stations.json (8,990+ stations) and trains.json (5,208+ trains)
downloaded from prasenjit-27/Indian-Railway-Data into data/raw/ and emits a
compressed JSON artifact at backend/fogmode/data/railway_backbone.json.gz.
"""

from __future__ import annotations

import argparse
import csv
import gzip
import json
import sys
from pathlib import Path
from typing import Any

SCRIPTS_DIR = Path(__file__).resolve().parent
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from enrich_zones import enrich_station_zones, load_wikidata_zones

ROOT_DIR = SCRIPTS_DIR.parent
RAW_STATIONS_PATH = ROOT_DIR / "data" / "raw" / "stations.json"
RAW_TRAINS_PATH = ROOT_DIR / "data" / "raw" / "trains.json"
WIKIDATA_PATH = ROOT_DIR / "data" / "raw" / "wikidata_stations_divisions.json"
ZONES_CATALOG_PATH = ROOT_DIR / "data" / "zones_catalog.json"
ZONE_OVERRIDES_PATH = ROOT_DIR / "data" / "zone_overrides.json"
OUTPUT_PATH = ROOT_DIR / "backend" / "fogmode" / "data" / "railway_backbone.json.gz"

# Major junction platform counts & NSG-1 complexity enrichment (per GEMINI.md)
PLATFORM_COUNTS: dict[str, int] = {
    "HWH": 23,
    "SDAH": 21,
    "CSMT": 18,
    "CSTM": 18,
    "MAS": 17,
    "NDLS": 16,
    "ADI": 12,
    "KGP": 12,
    "BZA": 10,
    "SC": 10,
    "CNB": 10,
    "PRYJ": 10,
    "ALD": 10,
    "PNBE": 10,
    "KYN": 8,
    "ET": 8,
    "BRC": 7,
}

NSG1_HUBS: set[str] = {
    "HWH",
    "SDAH",
    "CSMT",
    "CSTM",
    "MAS",
    "NDLS",
    "ADI",
    "KGP",
    "BZA",
    "SC",
    "CNB",
    "PRYJ",
    "ALD",
    "PNBE",
    "KYN",
    "ET",
    "BRC",
}

# Stations under active redevelopment or peak surge (+5m crowd penalty default)
REDEVELOPMENT_HUBS: set[str] = {"SC"}

# Legacy -> modern code aliases so lookups work with either code
LEGACY_TO_MODERN_ALIAS: dict[str, tuple[str, str]] = {
    "CSTM": ("CSMT", "MUMBAI CSMT"),
    "ALD": ("PRYJ", "PRAYAGRAJ JN"),
}

DAY_KEYS = ("MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN")


def _hhmm(time_str: str | None) -> str | None:
    if not time_str:
        return None
    parts = str(time_str).strip().split(":")
    if len(parts) < 2:
        return None
    return f"{int(parts[0]):02d}:{int(parts[1]):02d}"


def _crowd_penalty(code: str) -> int:
    if code in REDEVELOPMENT_HUBS:
        return 5
    if code in NSG1_HUBS:
        return 3
    return 0


def build_backbone(
    raw_stations_path: Path = RAW_STATIONS_PATH,
    raw_trains_path: Path = RAW_TRAINS_PATH,
    output_path: Path = OUTPUT_PATH,
) -> dict[str, Any]:
    with raw_stations_path.open("r", encoding="utf-8") as f:
        raw_stations = json.load(f)
    with raw_trains_path.open("r", encoding="utf-8") as f:
        raw_trains = json.load(f)

    stations: dict[str, dict[str, Any]] = {}
    aliases: dict[str, str] = {}

    for row in raw_stations:
        code = str(row.get("code", "")).strip().upper()
        if not code:
            continue
        coords = row.get("coordinates") or {}
        platforms = PLATFORM_COUNTS.get(code, 3)
        entry = {
            "code": code,
            "name": str(row.get("name", "")).strip(),
            "state": str(row.get("state", "")).strip(),
            "zone": str(row.get("zone", "")).strip(),
            "lat": coords.get("latitude"),
            "lon": coords.get("longitude"),
            "platforms": platforms,
            "nsg1": code in NSG1_HUBS,
            "crowd_penalty": _crowd_penalty(code),
            "redevelopment": code in REDEVELOPMENT_HUBS,
        }
        stations[code] = entry

        if code in LEGACY_TO_MODERN_ALIAS:
            modern_code, modern_name = LEGACY_TO_MODERN_ALIAS[code]
            aliases[modern_code] = code
            if modern_code not in stations:
                stations[modern_code] = {
                    **entry,
                    "code": modern_code,
                    "name": modern_name,
                    "platforms": PLATFORM_COUNTS.get(modern_code, platforms),
                    "nsg1": True,
                    "crowd_penalty": _crowd_penalty(modern_code),
                    "alias_of": code,
                }

    trains: dict[str, dict[str, Any]] = {}
    for row in raw_trains:
        no = str(row.get("trainNumber", "")).strip()
        if not no:
            continue
        rd = row.get("runningDays") or {}
        days_mask = "".join("1" if rd.get(d, False) else "0" for d in DAY_KEYS)
        stops: list[list[Any]] = []
        for stop in row.get("completeOrderedRoute") or []:
            st_code = str(stop.get("stationCode", "")).strip().upper()
            if not st_code:
                continue
            arr = _hhmm(stop.get("arrivalTime"))
            dep = _hhmm(stop.get("departureTime"))
            day = int(stop.get("journeyDay") or 1)
            dist = stop.get("distance") or 0
            stops.append([st_code, arr, dep, day, dist])

        if len(stops) < 2:
            continue

        trains[no] = {
            "no": no,
            "name": str(row.get("trainName", "")).strip(),
            "type": str(row.get("type", "")).strip(),
            "days": days_mask,
            "stops": stops,
        }

    zones_catalog = json.loads(ZONES_CATALOG_PATH.read_text(encoding="utf-8"))
    valid_zones = {z["code"] for z in zones_catalog}
    overrides = (
        json.loads(ZONE_OVERRIDES_PATH.read_text(encoding="utf-8"))
        if ZONE_OVERRIDES_PATH.exists()
        else {}
    )
    wikidata_zones = load_wikidata_zones(WIKIDATA_PATH)

    zone_stats = enrich_station_zones(
        stations=stations,
        trains=trains,
        valid_zones=valid_zones,
        overrides=overrides,
        wikidata_zones=wikidata_zones,
    )

    zones_map: dict[str, dict[str, Any]] = {}
    for z in zones_catalog:
        code = z["code"]
        zones_map[code] = {
            **z,
            "station_count": zone_stats["by_zone"].get(code, 0),
        }

    payload = {
        "meta": {
            "source": "prasenjit-27/Indian-Railway-Data + Wikidata P5696 + audited overrides",
            "station_count": len(stations),
            "train_count": len(trains),
            "zone_count": len(zones_catalog),
            "verified_zone_count": zone_stats["verified_zone_count"],
            "zone_sources": zone_stats["by_source"],
            "aliases": aliases,
        },
        "zones": zones_map,
        "stations": stations,
        "trains": trains,
    }

    output_path.parent.mkdir(parents=True, exist_ok=True)
    raw_bytes = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    with gzip.open(output_path, "wb", compresslevel=9) as gz:
        gz.write(raw_bytes)

    return {
        "station_count": len(stations),
        "train_count": len(trains),
        "zone_count": len(zones_catalog),
        "verified_zone_count": zone_stats["verified_zone_count"],
        "zone_sources": zone_stats["by_source"],
        "by_zone": zone_stats["by_zone"],
        "raw_bytes": len(raw_bytes),
        "gz_bytes": output_path.stat().st_size,
        "output_path": str(output_path),
    }


def export_stations_csv(output_csv: Path, backbone_path: Path = OUTPUT_PATH) -> dict[str, Any]:
    """Export all stations sorted by zone into a UTF-8 CSV (Excel friendly)."""
    with gzip.open(backbone_path, "rt", encoding="utf-8") as f:
        data = json.load(f)
    zones_map = data.get("zones", {})
    stations = list(data["stations"].values())

    def _sort_key(s: dict[str, Any]) -> tuple[int, str, str, str]:
        z = s.get("zone") or ""
        rank = 0 if z in zones_map else (1 if z == "UNVERIFIED" else 2)
        return (rank, z, (s.get("name") or "").upper(), s.get("code") or "")

    stations.sort(key=_sort_key)
    output_csv.parent.mkdir(parents=True, exist_ok=True)
    with output_csv.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(["code", "name", "zone", "zone_name", "zone_source", "state", "platforms"])
        for s in stations:
            z = s.get("zone") or ""
            z_name = zones_map.get(z, {}).get("name", z)
            w.writerow(
                [
                    s.get("code", ""),
                    s.get("name", ""),
                    z,
                    z_name,
                    s.get("zone_source", ""),
                    s.get("state", ""),
                    s.get("platforms", ""),
                ]
            )
    return {"csv_path": str(output_csv), "rows": len(stations), "bytes": output_csv.stat().st_size}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--export-csv", type=Path, default=None)
    args = parser.parse_args()

    stats = build_backbone()
    if args.export_csv:
        stats["csv"] = export_stations_csv(args.export_csv)
    print(json.dumps(stats, indent=2))
