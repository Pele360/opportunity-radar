"""Offline tests for the A/B Test Significance & Sample Size Calculator logic (no Apify, no network).

Run:  python3 -m pytest ab-test-actor/tests   or   python3 ab-test-actor/tests/test_abtest.py
"""
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from src.abtest import (  # noqa: E402
    DEFAULTS, ROW_FIELDS, build_rows, chi2_sf, normalize_input, prob_beat, sample_size, srm_p_value, z_test,
)


def run(**kw):
    return build_rows(normalize_input(kw))


def close(a, b, tol=1e-3):
    return a is not None and abs(a - b) <= tol


def test_schemas_parse_and_match_code():
    for p in (ROOT / ".actor").glob("*.json"):
        json.loads(p.read_text(encoding="utf-8"))
    schema = json.loads((ROOT / ".actor/input_schema.json").read_text(encoding="utf-8"))
    for name, prop in schema["properties"].items():
        assert name in DEFAULTS, name
        assert prop.get("description"), name
        if "default" in prop:
            assert prop["default"] == DEFAULTS[name], name
        if "enum" in prop:
            assert DEFAULTS[name] in prop["enum"], name
    rows = run(tests=schema["properties"]["tests"]["prefill"])
    assert rows and all(r["status"] == "ok" for r in rows)
    ds = json.loads((ROOT / ".actor/dataset_schema.json").read_text(encoding="utf-8"))
    assert set(ds["fields"]["properties"]) == set(ROW_FIELDS)
    for r in rows:
        assert set(r) == set(ROW_FIELDS)


def test_z_test_hand_computed():
    # 10% vs 13% on 1,000 visitors each: pooled p = 0.115, SE = 0.014267, z = 2.1027, p = 0.0355.
    z, p = z_test(1000, 100, 1000, 130)
    assert close(z, 2.1027) and close(p, 0.0355, 1e-4)
    assert z_test(100, 0, 100, 0) == (0.0, 1.0)


def test_simple_ab_result_row():
    [r] = run(variants=[{"visitors": 1000, "conversions": 100}, {"visitors": 1000, "conversions": 130}])
    assert r["rowType"] == "comparison" and r["status"] == "ok"
    assert r["controlName"] == "Control" and r["variantName"] == "Variant B"
    assert r["controlRatePercent"] == 10 and r["variantRatePercent"] == 13
    assert r["absoluteDifferencePp"] == 3 and r["relativeLiftPercent"] == 30
    assert r["significant"] is True and r["winner"] == "variant"
    assert r["differenceCiLowPp"] < 3 < r["differenceCiHighPp"] and r["differenceCiLowPp"] > 0
    assert 97 < r["probabilityToBeatControlPercent"] < 99
    assert r["srmWarning"] is False and r["significanceLevel"] == 0.05


def test_not_significant_and_stricter_level():
    [r] = run(variants=[{"visitors": 1000, "conversions": 100}, {"visitors": 1000, "conversions": 110}])
    assert r["significant"] is False and r["winner"] == "none yet"
    [r] = run(variants=[{"visitors": 1000, "conversions": 100}, {"visitors": 1000, "conversions": 130}],
              confidenceLevel=99)
    assert r["significant"] is False  # p = 0.035 passes at 95% but not at 99%


def test_bonferroni_with_three_variants():
    variants = [{"visitors": 1000, "conversions": 100}, {"visitors": 1000, "conversions": 130},
                {"visitors": 1000, "conversions": 105}]
    rows = run(variants=variants)
    assert len(rows) == 2 and all(close(r["significanceLevel"], 0.025, 1e-9) for r in rows)
    assert rows[0]["significant"] is False and "Bonferroni" in rows[0]["note"]  # p = 0.035 > 0.025
    rows = run(variants=variants, correction="none")
    assert rows[0]["significant"] is True and rows[0]["significanceLevel"] == 0.05


def test_sample_ratio_mismatch():
    [r] = run(variants=[{"visitors": 10000, "conversions": 500}, {"visitors": 10600, "conversions": 540}])
    assert r["srmWarning"] is True and "Sample-ratio mismatch" in r["note"]
    [r] = run(tests=[{"variants": [{"visitors": 9000, "conversions": 450}, {"visitors": 1000, "conversions": 55}],
                      "expectedSplit": [90, 10]}])
    assert r["srmWarning"] is False and r["srmPValue"] > 0.5


def test_chi_square_tail_matches_tables():
    # 5% critical values: df1 3.841, df2 5.991, df3 7.815, df5 11.070, df10 18.307
    for x, k in ((3.841, 1), (5.991, 2), (7.815, 3), (11.070, 5), (18.307, 10)):
        assert close(chi2_sf(x, k), 0.05, 2e-4), (x, k)
    assert chi2_sf(0, 3) == 1.0 and close(srm_p_value([500, 500]), 1.0, 1e-12)


def test_prob_beat_symmetry():
    assert close(prob_beat(1000, 100, 1000, 100), 0.5, 1e-12)
    assert close(prob_beat(1000, 100, 1000, 130) + prob_beat(1000, 130, 1000, 100), 1.0, 1e-12)


def test_sample_size_formula():
    # 10% -> 11%, alpha 0.05 two-sided, power 80%: 14,751 per variant (standard two-proportion formula).
    assert sample_size(0.10, 0.11, 0.05, 0.80) == 14751
    rows = run(mode="sampleSize", baselineRatePercent=10, minimumDetectableEffects=[10, 20], dailyVisitors=2000)
    assert [r["visitorsPerVariant"] for r in rows][0] == 14751
    assert rows[0]["totalVisitors"] == 29502 and rows[0]["daysNeeded"] == math.ceil(29502 / 2000)
    assert rows[1]["visitorsPerVariant"] < rows[0]["visitorsPerVariant"]
    assert rows[0]["rowType"] == "sampleSize" and rows[0]["targetRatePercent"] == 11
    [r3] = run(mode="sampleSize", baselineRatePercent=10, minimumDetectableEffects=[10], variantCount=3)
    assert r3["visitorsPerVariant"] > 14751 and r3["totalVisitors"] == 3 * r3["visitorsPerVariant"]


def test_sample_size_bad_lifts_are_error_rows():
    rows = run(mode="sampleSize", baselineRatePercent=60, minimumDetectableEffects=[10, 0, "x", 100])
    assert [r["status"] for r in rows] == ["ok", "error", "error", "error"]
    assert all(set(r) == set(ROW_FIELDS) for r in rows)


def test_bad_tests_become_error_rows():
    rows = run(tests=[
        {"name": "one variant", "variants": [{"visitors": 10, "conversions": 1}]},
        {"name": "too many conversions", "variants": [{"visitors": 10, "conversions": 11},
                                                      {"visitors": 10, "conversions": 1}]},
        {"name": "text", "variants": [{"visitors": "many", "conversions": 1}, {"visitors": 10, "conversions": 1}]},
        {"name": "bad split", "variants": [{"visitors": 10, "conversions": 1}, {"visitors": 10, "conversions": 2}],
         "expectedSplit": [1]},
        "nope",
        {"name": "fine", "variants": [{"visitors": "1,000", "conversions": 10}, {"visitors": 1000.0, "conversions": 12}]},
    ])
    assert [r["status"] for r in rows] == ["error"] * 5 + ["ok"]
    assert rows[0]["testName"] == "one variant" and rows[4]["testName"] == "Test 5"
    assert "small" not in (rows[5]["note"] or "")


def test_max_results_counts_rows():
    v = [{"visitors": 100, "conversions": 10}] * 4
    assert len(run(variants=v, maxResults=2)) == 2


def test_bad_whole_input():
    for bad in ({}, {"tests": []}, {"tests": "x"}, {"foo": 1}, {"mode": "bayes", "variants": [1, 2]},
                {"variants": [{"visitors": 1, "conversions": 0}] * 2, "confidenceLevel": 100},
                {"variants": [{"visitors": 1, "conversions": 0}] * 2, "correction": "holm"},
                {"mode": "sampleSize"}, {"mode": "sampleSize", "baselineRatePercent": 0},
                {"mode": "sampleSize", "baselineRatePercent": 5, "variantCount": 1},
                {"mode": "sampleSize", "baselineRatePercent": 5, "minimumDetectableEffects": []},
                {"variants": [{"visitors": 1, "conversions": 0}] * 2, "maxResults": 0}):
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
