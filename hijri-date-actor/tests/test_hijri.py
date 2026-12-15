"""Offline tests for the Hijri Date Converter logic (no Apify, no network).

Run:  python3 hijri-date-actor/tests/test_hijri.py      (needs: pip install hijridate)
"""
import datetime
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from src.hijri import DEFAULTS, build_rows, normalize_input  # noqa: E402


def run(dates, **kw):
    return build_rows(normalize_input({"dates": dates, **kw}))


def test_schemas_parse_and_match_code():
    for p in (ROOT / ".actor").glob("*.json"):
        json.loads(p.read_text(encoding="utf-8"))
    schema = json.loads((ROOT / ".actor/input_schema.json").read_text(encoding="utf-8"))
    for name, prop in schema["properties"].items():
        assert name in DEFAULTS, name
        assert prop.get("description"), name
        if "default" in prop:
            assert prop["default"] == DEFAULTS[name], name
    for d in schema["properties"]["dates"]["prefill"]:
        [r] = run([d])
        assert r["error"] is None, (d, r["error"])


def test_gregorian_to_hijri():
    [r] = run(["2026-12-15"])
    assert r["hijri"] == "1448-07-06" and r["hijriMonthNameEn"] == "Rajab"
    assert r["weekdayEn"] == "Tuesday" and r["weekdayAr"] == "الثلاثاء"
    assert r["hijriFormattedAr"] == "6 رجب 1448 هـ"
    assert r["gregorianFormattedEn"] == "Tuesday 15 December 2026"
    assert r["inputCalendar"] == "gregorian" and r["isRamadan"] is False


def test_hijri_to_gregorian_and_ramadan():
    [r] = run(["1447-09-01"])
    assert r["gregorian"] == "2026-02-18" and r["isRamadan"] is True and r["inputCalendar"] == "hijri"


def test_round_trip_every_day_of_a_year():
    d = datetime.date(2025, 1, 1)
    while d.year == 2025:
        [a] = run([d.isoformat()])
        [b] = run([a["hijri"]])
        assert b["gregorian"] == d.isoformat()
        d += datetime.timedelta(days=1)


def test_formats_markers_and_arabic_digits():
    assert run(["15/12/2026"])[0]["hijri"] == "1448-07-06"
    assert run(["٢٠٢٦-١٢-١٥"])[0]["hijri"] == "1448-07-06"
    assert run(["06/07/1448 هـ"])[0]["gregorian"] == "2026-12-15"
    assert run(["1448/7/6 AH"])[0]["gregorian"] == "2026-12-15"


def test_errors_are_rows_not_crashes():
    rows = run(["2026-02-30", "2090-01-01", "hello", "1448-13-01", "500-01-01"])
    assert all(r["error"] for r in rows), rows
    assert "1924-08-01" in rows[1]["error"]


def test_direction_forced_and_conflict():
    assert run(["1448-07-06"], direction="toGregorian")[0]["gregorian"] == "2026-12-15"
    assert run(["2026-12-15 AH"], direction="toHijri")[0]["error"]


def test_empty_means_today_in_makkah():
    now = datetime.datetime(2026, 12, 15, 22, 30, tzinfo=datetime.timezone.utc)  # 01:30 on the 16th in Makkah
    [r] = build_rows(normalize_input({}), now=now)
    assert r["gregorian"] == "2026-12-16" and r["error"] is None


def test_limit_and_bad_input():
    assert len(run(["2026-01-01"] * 5, maxResults=2)) == 2
    for bad in ({"dates": [1]}, {"direction": "up"}, {"maxResults": 0}, {"foo": 1}):
        try:
            normalize_input(bad)
        except ValueError:
            continue
        raise AssertionError(f"accepted {bad}")


if __name__ == "__main__":
    fns = [v for k, v in dict(globals()).items() if k.startswith("test_")]
    for f in fns:
        f()
    print(f"{len(fns)} passed")
