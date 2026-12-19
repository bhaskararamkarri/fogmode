"""Tests for Indian Railways zone catalog, enrichment, and zone APIs."""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT_DIR / "scripts"))

from fogmode.backbone import get_station, get_zone_stations, list_zones, search_stations

ZONES_CATALOG_PATH = ROOT_DIR / "data" / "zones_catalog.json"
ZONE_OVERRIDES_PATH = ROOT_DIR / "data" / "zone_overrides.json"

EXPECTED_ZONE_CODES = {
    "CR",
    "ER",
    "ECR",
    "ECoR",
    "NR",
    "NCR",
    "NER",
    "NFR",
    "NWR",
    "SR",
    "SCR",
    "SCoR",
    "SER",
    "SECR",
    "SWR",
    "WR",
    "WCR",
    "MTP",
    "KR",
}


def test_zones_catalog_has_all_19_zones():
    catalog = json.loads(ZONES_CATALOG_PATH.read_text(encoding="utf-8"))
    codes = {z["code"] for z in catalog}
    assert codes == EXPECTED_ZONE_CODES
    for z in catalog:
        assert z["name"].strip()
        assert z["headquarters"].strip()
        assert z["category"] in {"zonal", "metro", "psu"}


def test_zone_overrides_reference_valid_zones():
    catalog = json.loads(ZONES_CATALOG_PATH.read_text(encoding="utf-8"))
    valid_codes = {z["code"] for z in catalog}
    overrides = json.loads(ZONE_OVERRIDES_PATH.read_text(encoding="utf-8"))
    for st_code, z_code in overrides.items():
        assert st_code == st_code.upper()
        assert z_code in valid_codes, f"Invalid zone {z_code} for {st_code}"


def test_enrich_zones_priority_and_honesty():
    from enrich_zones import enrich_station_zones

    valid = EXPECTED_ZONE_CODES
    stations = {
        "NDLS": {"code": "NDLS", "name": "NEW DELHI", "zone": ""},
        "HWH": {"code": "HWH", "name": "HOWRAH JN", "zone": "SER"},  # override must win
        "VLKN": {"code": "VLKN", "name": "Velankanni", "zone": "?"},  # '?' treated as missing
        "BZA": {"code": "BZA", "name": "VIJAYAWADA JN", "zone": "SCR"},
        "GNT": {"code": "GNT", "name": "GUNTUR JN", "zone": ""},
        "MID": {"code": "MID", "name": "MIDDLE STOP", "zone": ""},
        "BDR": {"code": "BDR", "name": "BORDER STOP", "zone": ""},
        "CSTM": {"code": "CSTM", "name": "MUMBAI CST", "zone": ""},
        "CSMT": {"code": "CSMT", "name": "MUMBAI CSMT", "zone": "", "alias_of": "CSTM"},
        "XX-BECE": {"code": "XX-BECE", "name": "XX-BECE", "zone": ""},
        "ISO": {"code": "ISO", "name": "ISOLATED HALT", "zone": ""},
    }
    trains = {
        "10001": {
            "stops": [["A", "01:00", "01:05", 1, 0], ["MID", "01:20", "01:22", 1, 20], ["B", "01:40", "01:45", 1, 40]]
        },
        "10002": {
            "stops": [["A", "02:00", "02:05", 1, 0], ["BDR", "02:20", "02:22", 1, 20], ["C", "02:40", "02:45", 1, 40]]
        },
    }
    stations["A"] = {"code": "A", "name": "A", "zone": "NR"}
    stations["B"] = {"code": "B", "name": "B", "zone": "NR"}
    stations["C"] = {"code": "C", "name": "C", "zone": "NCR"}

    stats = enrich_station_zones(
        stations=stations,
        trains=trains,
        valid_zones=valid,
        overrides={"NDLS": "NR", "HWH": "ER", "BZA": "SCoR"},
        wikidata_zones={"GNT": "SCoR", "VLKN": "SR", "CSTM": "CR"},
    )
    assert stations["NDLS"]["zone"] == "NR"
    assert stations["NDLS"]["zone_source"] == "verified_override"
    assert stations["HWH"]["zone"] == "ER"
    assert stations["HWH"]["zone_source"] == "verified_override"
    assert stations["VLKN"]["zone"] == "SR"
    assert stations["VLKN"]["zone_source"] == "wikidata"
    assert stations["BZA"]["zone"] == "SCoR"
    assert stations["GNT"]["zone"] == "SCoR"
    assert stations["GNT"]["zone_source"] == "wikidata"
    assert stations["MID"]["zone"] == "NR"
    assert stations["MID"]["zone_source"] == "route_inferred"
    assert stations["BDR"]["zone"] == "UNVERIFIED"
    assert stations["BDR"]["zone_source"] == "unverified"
    assert stations["CSMT"]["zone"] == "CR"
    assert stations["XX-BECE"]["zone"] == "TECHNICAL"
    assert stations["XX-BECE"]["zone_source"] == "technical"
    assert stations["ISO"]["zone"] == "UNVERIFIED"
    assert stats["by_source"]["verified_override"] == 3


def test_backbone_major_hubs_and_zones_populated():
    zones = list_zones()
    assert {z.code for z in zones} == EXPECTED_ZONE_CODES

    expected_hubs = {
        "NDLS": "NR",
        "HWH": "ER",
        "SDAH": "ER",
        "MAS": "SR",
        "BZA": "SCoR",
        "GNT": "SCoR",
        "VSKP": "SCoR",
        "SC": "SCR",
        "HYB": "SCR",
        "KCG": "SCR",
        "CHZ": "SCR",
        "ADI": "WR",
        "BRC": "WR",
        "KGP": "SER",
        "CNB": "NCR",
        "PRYJ": "NCR",
        "ALD": "NCR",
        "PNBE": "ECR",
        "GKP": "NER",
        "CSMT": "CR",
        "KYN": "CR",
        "ET": "WCR",
        "SBC": "SWR",
    }
    for code, expected_zone in expected_hubs.items():
        st = get_station(code)
        assert st is not None, f"Missing hub {code}"
        assert st.zone == expected_zone, f"{code}: expected {expected_zone}, got {st.zone}"
        assert st.zone_name, f"{code}: missing zone_name"

    scor_info, scor_total, scor_stations = get_zone_stations("scor", limit=50)
    assert scor_info is not None and scor_info.code == "SCoR"
    assert scor_total >= 400
    assert any(s.code == "BZA" for s in scor_stations)

    nr_delhi = search_stations("Delhi", limit=10, zone="nr")
    assert len(nr_delhi) >= 1
    assert all(s.zone == "NR" for s in nr_delhi)
