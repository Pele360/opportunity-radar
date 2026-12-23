"""Pure logic for the LLM API Prices Actor: load, validate, filter, estimate and sort.

No Apify imports here, so it can be tested on its own (see tests/test_prices.py).
"""
from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

LIVE_URL = "https://pele360.github.io/opportunity-radar/api/llm-prices.json"
BUNDLED_PATH = Path(__file__).with_name("llm-prices.json")
CALCULATOR_URL = "https://pele360.github.io/opportunity-radar/llm-cost-calculator/"

SIZE_CLASSES = ("flagship", "balanced", "fast")
SORT_KEYS = ("monthlyCost", "inputPrice", "outputPrice")

DEFAULTS: dict[str, Any] = {
    "provider": "",
    "modelContains": "",
    "sizeClass": "any",
    "maxInputPricePer1M": None,
    "maxOutputPricePer1M": None,
    "inputTokensPerRequest": 1000,
    "outputTokensPerRequest": 500,
    "requestsPerMonth": 10000,
    "sortBy": "monthlyCost",
    "maxResults": 50,
}


class PriceDataError(ValueError):
    """The price list does not have the expected shape."""


def validate(data: Any) -> dict:
    """Return data if it looks like a v1 price list, else raise PriceDataError."""
    if not isinstance(data, dict):
        raise PriceDataError("price list is not a JSON object")
    models = data.get("models")
    if not isinstance(models, list) or not models:
        raise PriceDataError("price list has no models")
    for m in models:
        if not isinstance(m, dict):
            raise PriceDataError("model entry is not an object")
        for key in ("id", "provider", "model"):
            if not isinstance(m.get(key), str) or not m[key]:
                raise PriceDataError(f"model entry missing {key}")
        for key in ("input_usd_per_1m", "output_usd_per_1m"):
            v = m.get(key)
            if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or v < 0:
                raise PriceDataError(f"bad {key} for {m['id']}")
    return data


def load_bundled(path: Path = BUNDLED_PATH) -> dict:
    with open(path, encoding="utf-8") as f:
        return validate(json.load(f))


def _num(value: Any, name: str, *, minimum: float = 0, integer: bool = False) -> float | int | None:
    if value is None or value == "":
        return None
    if isinstance(value, bool):
        raise ValueError(f"{name} must be a number")
    try:
        n = float(value)
    except (TypeError, ValueError) as e:
        raise ValueError(f"{name} must be a number") from e
    if not math.isfinite(n) or n < minimum:
        raise ValueError(f"{name} must be {minimum} or more")
    return int(n) if integer else n


def normalize_input(raw: dict | None) -> dict:
    """Merge user input with defaults and check types. Raises ValueError with a readable message."""
    raw = raw or {}
    inp = {**DEFAULTS, **{k: v for k, v in raw.items() if v is not None}}
    out: dict[str, Any] = {}
    out["providers"] = [p.strip().lower() for p in str(inp["provider"] or "").split(",") if p.strip()]
    out["modelContains"] = str(inp["modelContains"] or "").strip().lower()
    size = str(inp["sizeClass"] or "any").strip().lower()
    if size not in ("any",) + SIZE_CLASSES:
        raise ValueError("sizeClass must be one of: any, " + ", ".join(SIZE_CLASSES))
    out["sizeClass"] = size
    out["maxInputPricePer1M"] = _num(inp["maxInputPricePer1M"], "maxInputPricePer1M")
    out["maxOutputPricePer1M"] = _num(inp["maxOutputPricePer1M"], "maxOutputPricePer1M")
    out["inputTokensPerRequest"] = _num(inp["inputTokensPerRequest"], "inputTokensPerRequest", integer=True) or 0
    out["outputTokensPerRequest"] = _num(inp["outputTokensPerRequest"], "outputTokensPerRequest", integer=True) or 0
    out["requestsPerMonth"] = _num(inp["requestsPerMonth"], "requestsPerMonth", integer=True) or 0
    sort_by = str(inp["sortBy"] or "monthlyCost")
    if sort_by not in SORT_KEYS:
        raise ValueError("sortBy must be one of: " + ", ".join(SORT_KEYS))
    out["sortBy"] = sort_by
    max_results = _num(inp["maxResults"], "maxResults", minimum=1, integer=True) or DEFAULTS["maxResults"]
    out["maxResults"] = min(max_results, 1000)
    return out


def has_workload(opts: dict) -> bool:
    return opts["requestsPerMonth"] > 0 and (opts["inputTokensPerRequest"] > 0 or opts["outputTokensPerRequest"] > 0)


def matches(model: dict, opts: dict) -> bool:
    if opts["providers"] and model["provider"].lower() not in opts["providers"]:
        return False
    if opts["modelContains"]:
        hay = f"{model['model']} {model['id']}".lower()
        if opts["modelContains"] not in hay:
            return False
    if opts["sizeClass"] != "any" and (model.get("size") or "").lower() != opts["sizeClass"]:
        return False
    if opts["maxInputPricePer1M"] is not None and model["input_usd_per_1m"] > opts["maxInputPricePer1M"]:
        return False
    if opts["maxOutputPricePer1M"] is not None and model["output_usd_per_1m"] > opts["maxOutputPricePer1M"]:
        return False
    return True


def build_rows(data: dict, opts: dict, *, source: str, fetched_at: str) -> list[dict]:
    """Filter, estimate, sort (cheapest first) and cut to maxResults. One dict per model."""
    sources = data.get("sources") or {}
    workload = has_workload(opts)
    rows = []
    for m in data["models"]:
        if not matches(m, opts):
            continue
        pin, pout = float(m["input_usd_per_1m"]), float(m["output_usd_per_1m"])
        row: dict[str, Any] = {
            "rank": 0,
            "id": m["id"],
            "provider": m["provider"],
            "model": m["model"],
            "sizeClass": m.get("size"),
            "note": m.get("note"),
            "inputUsdPer1M": pin,
            "outputUsdPer1M": pout,
            "currency": data.get("currency", "USD"),
            "costPerRequestUsd": None,
            "estimatedMonthlyCostUsd": None,
            "workload": None,
            "officialPricingUrl": sources.get(m["provider"]),
            "pricesCheckedOn": data.get("checked"),
            "source": source,
            "fetchedAt": fetched_at,
        }
        if workload:
            per_req = (opts["inputTokensPerRequest"] * pin + opts["outputTokensPerRequest"] * pout) / 1_000_000
            row["costPerRequestUsd"] = round(per_req, 8)
            row["estimatedMonthlyCostUsd"] = round(per_req * opts["requestsPerMonth"], 4)
            row["workload"] = {
                "inputTokensPerRequest": opts["inputTokensPerRequest"],
                "outputTokensPerRequest": opts["outputTokensPerRequest"],
                "requestsPerMonth": opts["requestsPerMonth"],
            }
        rows.append(row)

    def key(r: dict) -> tuple:
        if opts["sortBy"] == "inputPrice":
            primary = r["inputUsdPer1M"]
        elif opts["sortBy"] == "outputPrice":
            primary = r["outputUsdPer1M"]
        elif r["estimatedMonthlyCostUsd"] is not None:
            primary = r["estimatedMonthlyCostUsd"]
        else:
            # No workload given: rank by a plain input + output price sum.
            primary = r["inputUsdPer1M"] + r["outputUsdPer1M"]
        return (primary, r["inputUsdPer1M"], r["outputUsdPer1M"], r["id"])

    rows.sort(key=key)
    rows = rows[: opts["maxResults"]]
    for i, r in enumerate(rows, 1):
        r["rank"] = i
    return rows
