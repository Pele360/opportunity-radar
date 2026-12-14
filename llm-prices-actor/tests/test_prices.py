"""Offline tests for the LLM API Prices Actor logic (no Apify, no network).

Run:  python3 llm-prices-actor/tests/test_prices.py      (plain Python, no extra packages)
 or:  python3 -m pytest llm-prices-actor/tests
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from src.prices import (  # noqa: E402
    DEFAULTS, PriceDataError, build_rows, load_bundled, normalize_input, validate,
)

REPO = ROOT.parent
DATA = load_bundled()


def rows(raw=None):
    return build_rows(DATA, normalize_input(raw), source="bundled", fetched_at="2026-01-01T00:00:00+00:00")


def test_bundled_matches_published_api():
    published = json.loads((REPO / "docs/api/llm-prices.json").read_text(encoding="utf-8"))
    assert DATA == published, "run: node tools/api/build-api.mjs"


def test_all_actor_json_files_parse():
    for p in list((ROOT / ".actor").glob("*.json")) + [ROOT / "src/llm-prices.json"]:
        json.loads(p.read_text(encoding="utf-8"))


def test_input_schema_defaults_match_code():
    schema = json.loads((ROOT / ".actor/input_schema.json").read_text(encoding="utf-8"))
    for name, prop in schema["properties"].items():
        assert name in DEFAULTS, f"{name} not handled in code"
        assert prop.get("description"), f"{name} has no description"
        if "default" in prop:
            assert prop["default"] == DEFAULTS[name], name
    for p in schema["properties"].values():
        assert not p.get("isSecret"), "nothing here is a secret"


def test_empty_input_returns_every_model_cheapest_first():
    r = rows({})
    assert len(r) == len(DATA["models"])
    costs = [x["estimatedMonthlyCostUsd"] for x in r]
    assert costs == sorted(costs)
    assert [x["rank"] for x in r] == list(range(1, len(r) + 1))
    assert all(x["source"] == "bundled" and x["pricesCheckedOn"] == DATA["checked"] for x in r)


def test_prefilled_input_runs():
    schema = json.loads((ROOT / ".actor/input_schema.json").read_text(encoding="utf-8"))
    prefill = {k: v["prefill"] for k, v in schema["properties"].items() if "prefill" in v}
    r = rows(prefill)
    assert 0 < len(r) <= 50


def test_monthly_cost_math():
    r = rows({"modelContains": "sonnet", "inputTokensPerRequest": 2000, "outputTokensPerRequest": 1000,
              "requestsPerMonth": 1000})
    assert r, "expected a Sonnet model in the price list"
    m = r[0]
    expected_req = (2000 * m["inputUsdPer1M"] + 1000 * m["outputUsdPer1M"]) / 1e6
    assert abs(m["costPerRequestUsd"] - expected_req) < 1e-9
    assert abs(m["estimatedMonthlyCostUsd"] - expected_req * 1000) < 1e-3
    assert m["workload"] == {"inputTokensPerRequest": 2000, "outputTokensPerRequest": 1000, "requestsPerMonth": 1000}


def test_no_workload_gives_prices_only():
    r = rows({"requestsPerMonth": 0})
    assert all(x["estimatedMonthlyCostUsd"] is None and x["workload"] is None for x in r)
    sums = [x["inputUsdPer1M"] + x["outputUsdPer1M"] for x in r]
    assert sums == sorted(sums)


def test_filters():
    providers = {m["provider"] for m in DATA["models"]}
    for prov in providers:
        r = rows({"provider": prov.lower()})
        assert r and all(x["provider"] == prov for x in r)
    two = sorted(providers)[:2]
    r = rows({"provider": ", ".join(two)})
    assert {x["provider"] for x in r} == set(two)
    assert rows({"provider": "nobody"}) == []
    r = rows({"maxInputPricePer1M": 1})
    assert r and all(x["inputUsdPer1M"] <= 1 for x in r)
    r = rows({"maxOutputPricePer1M": 5})
    assert r and all(x["outputUsdPer1M"] <= 5 for x in r)
    r = rows({"sizeClass": "fast"})
    assert r and all(x["sizeClass"] == "fast" for x in r)
    r = rows({"modelContains": "GPT"})
    assert r and all("gpt" in (x["model"] + x["id"]).lower() for x in r)


def test_sort_and_max_results():
    r = rows({"sortBy": "outputPrice", "maxResults": 3})
    assert len(r) == 3
    all_out = sorted(m["output_usd_per_1m"] for m in DATA["models"])
    assert [x["outputUsdPer1M"] for x in r] == all_out[:3]
    r = rows({"sortBy": "inputPrice"})
    ins = [x["inputUsdPer1M"] for x in r]
    assert ins == sorted(ins)


def test_bad_input_is_rejected():
    for bad in ({"sizeClass": "huge"}, {"sortBy": "name"}, {"maxResults": 0},
                {"requestsPerMonth": -1}, {"maxInputPricePer1M": "cheap"}):
        try:
            normalize_input(bad)
        except ValueError:
            continue
        raise AssertionError(f"accepted bad input {bad}")


def test_validate_rejects_broken_lists():
    for bad in (None, [], {}, {"models": []}, {"models": [{"id": "x", "provider": "P", "model": "M",
                                                           "input_usd_per_1m": -1, "output_usd_per_1m": 1}]}):
        try:
            validate(bad)
        except PriceDataError:
            continue
        raise AssertionError(f"accepted {bad!r}")


if __name__ == "__main__":
    tests = [(n, f) for n, f in sorted(globals().items()) if n.startswith("test_") and callable(f)]
    for name, fn in tests:
        fn()
        print("ok", name)
    print(f"{len(tests)} tests passed")
