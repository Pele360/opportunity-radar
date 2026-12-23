"""The cached price index: one in-memory copy of the price list, refreshed in the background.

Pure standard library (no Apify, no network), so it can be tested on its own.
prices.py is a byte-for-byte copy of llm-prices-actor/src/prices.py (a test checks this), so the
index answers exactly like the LLM API Prices Actor.
"""
from __future__ import annotations

import copy
import datetime
import threading
from typing import Any

from .prices import DEFAULTS, build_rows, normalize_input, validate

# Query parameters the /prices and /cheapest endpoints accept: the LLM API Prices input fields.
QUERY_KEYS = tuple(DEFAULTS)

MAX_OBSERVED_CHANGES = 500


def utc_now() -> str:
    return datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()


def diff_models(old: dict, new: dict, *, seen_at: str) -> list[dict]:
    """Price changes between two price lists: models added, removed, or re-priced."""
    before = {m["id"]: m for m in old.get("models", [])}
    after = {m["id"]: m for m in new.get("models", [])}
    changes: list[dict] = []
    for mid, m in after.items():
        if mid not in before:
            changes.append({"type": "added", "id": mid, "provider": m["provider"], "model": m["model"],
                            "inputUsdPer1M": m["input_usd_per_1m"], "outputUsdPer1M": m["output_usd_per_1m"]})
            continue
        b = before[mid]
        for key, label in (("input_usd_per_1m", "input"), ("output_usd_per_1m", "output")):
            if float(b[key]) != float(m[key]):
                changes.append({"type": f"{label}-price", "id": mid, "provider": m["provider"], "model": m["model"],
                                "oldUsdPer1M": b[key], "newUsdPer1M": m[key]})
    for mid, b in before.items():
        if mid not in after:
            changes.append({"type": "removed", "id": mid, "provider": b["provider"], "model": b["model"]})
    for c in changes:
        c["pricesCheckedOn"] = new.get("checked")
        c["seenAt"] = seen_at
    return changes


def _change_key(c: dict) -> tuple:
    return (c.get("type"), c.get("id"), c.get("pricesCheckedOn"), c.get("oldUsdPer1M"), c.get("newUsdPer1M"))


def merge_history(stored: list[dict], new: list[dict]) -> list[dict]:
    """Add new changes to a stored log, dropping ones another server run already recorded."""
    seen = {_change_key(c) for c in stored}
    out = list(stored)
    for c in new:
        if _change_key(c) not in seen:
            seen.add(_change_key(c))
            out.append(c)
    return out[-MAX_OBSERVED_CHANGES:]


def is_newer_or_same(candidate: dict, current: dict) -> bool:
    """Guard against a stale cached copy of the price list replacing a newer one."""
    return str(candidate.get("checked") or "") >= str(current.get("checked") or "")


def announced_changes(data: dict) -> list[dict]:
    """Price changes the providers have announced, with the date they start."""
    out = []
    for m in data.get("models", []):
        sc = m.get("scheduled_change")
        if isinstance(sc, dict):
            out.append({"id": m["id"], "provider": m["provider"], "model": m["model"],
                        "currentInputUsdPer1M": m["input_usd_per_1m"],
                        "currentOutputUsdPer1M": m["output_usd_per_1m"],
                        "effective": sc.get("effective"),
                        "newInputUsdPer1M": sc.get("input_usd_per_1m"),
                        "newOutputUsdPer1M": sc.get("output_usd_per_1m")})
    out.sort(key=lambda c: (str(c.get("effective") or ""), c["id"]))
    return out


def parse_query(params: dict[str, list[str]]) -> dict:
    """Turn URL query parameters into normalized LLM API Prices options. Raises ValueError."""
    unknown = sorted(set(params) - set(QUERY_KEYS))
    if unknown:
        raise ValueError("unknown parameter(s): " + ", ".join(unknown) + ". Allowed: " + ", ".join(QUERY_KEYS))
    raw: dict[str, Any] = {}
    for key, values in params.items():
        if len(values) != 1:
            raise ValueError(f"give {key} once (use a comma inside provider for several)")
        raw[key] = values[0]
    return normalize_input(raw)


class PriceIndex:
    """Thread-safe holder of the current price list and the changes seen while it was served."""

    def __init__(self, data: dict, *, source: str, history: list[dict] | None = None):
        self._lock = threading.Lock()
        self._data = validate(data)
        self._source = source
        self._refreshed_at = utc_now()
        self._history = list(history or [])[-MAX_OBSERVED_CHANGES:]
        self.last_error: str | None = None

    # --- refresh -------------------------------------------------------------------------
    def update(self, data: dict, *, source: str) -> list[dict]:
        """Swap in a new price list. Returns the price changes it brought (also kept in history)."""
        data = validate(data)
        now = utc_now()
        with self._lock:
            changes = diff_models(self._data, data, seen_at=now)
            self._data = data
            self._source = source
            self._refreshed_at = now
            self.last_error = None
            if changes:
                self._history = merge_history(self._history, changes)
        return changes

    def history(self) -> list[dict]:
        with self._lock:
            return list(self._history)

    def replace_history(self, history: list[dict]) -> None:
        with self._lock:
            self._history = list(history)[-MAX_OBSERVED_CHANGES:]

    def mark_refresh_failed(self, error: str) -> None:
        with self._lock:
            self.last_error = error

    # --- reads ---------------------------------------------------------------------------
    def snapshot(self) -> tuple[dict, str, str]:
        with self._lock:
            return self._data, self._source, self._refreshed_at

    def meta(self) -> dict:
        data, source, refreshed_at = self.snapshot()
        return {"pricesCheckedOn": data.get("checked"), "source": source, "refreshedAt": refreshed_at,
                "currency": data.get("currency", "USD"), "unit": data.get("unit", "per 1M tokens")}

    def prices(self, opts: dict) -> dict:
        data, source, refreshed_at = self.snapshot()
        rows = build_rows(data, opts, source=source, fetched_at=refreshed_at)
        return {**self.meta(), "count": len(rows), "results": rows}

    def cheapest(self, opts: dict) -> dict:
        opts = {**opts, "maxResults": 1}
        out = self.prices(opts)
        return {**self.meta(), "result": out["results"][0] if out["results"] else None}

    def model(self, model_id: str) -> dict | None:
        model_id = model_id.strip().lower()
        if not model_id:
            return None
        opts = normalize_input({"maxResults": 1000})
        data, source, refreshed_at = self.snapshot()
        for row in build_rows(data, opts, source=source, fetched_at=refreshed_at):
            if row["id"].lower() == model_id:
                row = dict(row)
                row.pop("rank", None)
                return {**self.meta(), "result": row}
        return None

    def model_ids(self) -> list[str]:
        data, _, _ = self.snapshot()
        return [m["id"] for m in data["models"]]

    def changes(self, limit: int = 100) -> dict:
        data, _, _ = self.snapshot()
        with self._lock:
            observed = copy.deepcopy(self._history[-limit:])
        observed.reverse()  # newest first
        return {**self.meta(), "announced": announced_changes(data), "observed": observed}

    def health(self) -> dict:
        data, _, _ = self.snapshot()
        return {**self.meta(), "status": "ok", "models": len(data["models"]), "lastRefreshError": self.last_error}
