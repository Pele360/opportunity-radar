"""The breakout repos index: an in-memory copy of the published scan history, refreshed in the
background, with the queries the server and normal runs answer. Standard library only.

History format: see breakout_history.py at the repo root (docs/api/breakout-history.json).
"""
from __future__ import annotations

import datetime
import math
import threading
from typing import Any

LIVE_URL = "https://pele360.github.io/opportunity-radar/api/breakout-history.json"

SORT_KEYS = ("score", "recentStarsPerDay", "stars", "firstSeen")
DEFAULTS: dict[str, Any] = {
    "topic": "",
    "language": "",
    "minScore": 0,
    "minStars": 0,
    "seenWithinDays": 3,
    "newWithinDays": None,
    "sortBy": "score",
    "maxResults": 25,
}
QUERY_KEYS = tuple(DEFAULTS)
RECENT_WINDOW_DAYS = 7


class HistoryError(ValueError):
    """The history file does not have the expected shape."""


def utc_now() -> str:
    return datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()


def parse_ts(ts: str) -> datetime.datetime:
    return datetime.datetime.fromisoformat(str(ts).replace("Z", "+00:00"))


def validate(data: Any) -> dict:
    if not isinstance(data, dict):
        raise HistoryError("history is not a JSON object")
    repos, scans = data.get("repos"), data.get("scans")
    if not isinstance(repos, dict) or not isinstance(scans, list) or not scans:
        raise HistoryError("history has no repos or scans")
    for name, r in repos.items():
        pts = r.get("points") if isinstance(r, dict) else None
        if not isinstance(pts, list) or not pts:
            raise HistoryError(f"repo {name} has no points")
        for p in pts:
            if not (isinstance(p, list) and len(p) == 3 and isinstance(p[1], (int, float))):
                raise HistoryError(f"repo {name} has a bad point")
    return data


def _num(value: Any, name: str, *, minimum: float = 0, integer: bool = False, allow_none: bool = False):
    if value is None or value == "":
        if allow_none:
            return None
        raise ValueError(f"{name} is required")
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
    raw = raw or {}
    unknown = sorted(set(raw) - set(DEFAULTS))
    if unknown:
        raise ValueError("unknown field(s): " + ", ".join(unknown) + ". Allowed: " + ", ".join(QUERY_KEYS))
    inp = {**DEFAULTS, **{k: v for k, v in raw.items() if v is not None}}
    sort_by = str(inp["sortBy"] or "score")
    if sort_by not in SORT_KEYS:
        raise ValueError("sortBy must be one of: " + ", ".join(SORT_KEYS))
    return {
        "topic": str(inp["topic"] or "").strip().lower(),
        "language": str(inp["language"] or "").strip().lower(),
        "minScore": _num(inp["minScore"], "minScore", integer=True),
        "minStars": _num(inp["minStars"], "minStars", integer=True),
        "seenWithinDays": _num(inp["seenWithinDays"], "seenWithinDays", allow_none=True),
        "newWithinDays": _num(inp["newWithinDays"], "newWithinDays", allow_none=True),
        "sortBy": sort_by,
        "maxResults": min(_num(inp["maxResults"], "maxResults", minimum=1, integer=True), 200),
    }


def parse_query(params: dict[str, list[str]]) -> dict:
    raw: dict[str, Any] = {}
    for key, values in params.items():
        if len(values) != 1:
            raise ValueError(f"give {key} once")
        raw[key] = values[0]
    return normalize_input(raw)


def summarize(name: str, r: dict, *, latest_scan: datetime.datetime) -> dict:
    """One repo's current numbers from its points."""
    pts = r["points"]
    last_ts, stars, score = pts[-1]
    last = parse_ts(last_ts)
    stars_per_day = r.get("starsPerDayAtScan")
    if r.get("createdAt"):
        age = max((last - parse_ts(r["createdAt"])).total_seconds() / 86400, 1)
        stars_per_day = round(stars / age, 1)
    recent = None
    if len(pts) >= 2:
        start = last - datetime.timedelta(days=RECENT_WINDOW_DAYS)
        base = next((p for p in reversed(pts[:-1]) if parse_ts(p[0]) <= start), pts[0])
        days = (last - parse_ts(base[0])).total_seconds() / 86400
        if days >= 0.5:
            recent = round((stars - base[1]) / days, 1)
    return {
        "repo": name,
        "url": r.get("url") or f"https://github.com/{name}",
        "description": r.get("description"),
        "language": r.get("language"),
        "topics": r.get("topics") or [],
        "hasHomepage": r.get("hasHomepage"),
        "createdAt": r.get("createdAt"),
        "score": score,
        "stars": stars,
        "starsPerDay": stars_per_day,
        "recentStarsPerDay": recent,
        "whyItScored": r.get("reasons") or [],
        "firstSeen": r.get("firstSeen") or pts[0][0],
        "lastSeen": last_ts,
        "scansSeen": len(pts),
        "inLatestScan": last == latest_scan,
    }


def matches(row: dict, opts: dict, *, latest_scan: datetime.datetime) -> bool:
    if row["score"] < opts["minScore"] or row["stars"] < opts["minStars"]:
        return False
    if opts["topic"]:
        hay = " ".join([row["repo"], row.get("description") or "", " ".join(row["topics"])]).lower()
        if opts["topic"] not in hay:
            return False
    if opts["language"] and (row.get("language") or "").lower() != opts["language"]:
        return False
    if opts["seenWithinDays"] is not None:
        if parse_ts(row["lastSeen"]) < latest_scan - datetime.timedelta(days=opts["seenWithinDays"]):
            return False
    if opts["newWithinDays"] is not None:
        if parse_ts(row["firstSeen"]) < latest_scan - datetime.timedelta(days=opts["newWithinDays"]):
            return False
    return True


def sort_key(opts: dict):
    def key(row: dict) -> tuple:
        if opts["sortBy"] == "recentStarsPerDay":
            primary = -(row["recentStarsPerDay"] if row["recentStarsPerDay"] is not None else -1)
        elif opts["sortBy"] == "stars":
            primary = -row["stars"]
        elif opts["sortBy"] == "firstSeen":
            primary = -parse_ts(row["firstSeen"]).timestamp()
        else:
            primary = -row["score"]
        return (primary, -(row["starsPerDay"] or 0), row["repo"])
    return key


class BreakoutIndex:
    """Thread-safe holder of the current history."""

    def __init__(self, data: dict | None, *, source: str):
        self._lock = threading.Lock()
        self._data = validate(data) if data is not None else None
        self._source = source
        self._refreshed_at = utc_now() if data is not None else None
        self.last_error: str | None = None

    def update(self, data: dict, *, source: str) -> bool:
        """Swap in a newer history. Returns False (and keeps the current one) if it is older."""
        data = validate(data)
        with self._lock:
            if self._data is not None and str(data["scans"][-1]) < str(self._data["scans"][-1]):
                return False
            self._data, self._source, self._refreshed_at = data, source, utc_now()
            self.last_error = None
            return True

    def mark_refresh_failed(self, error: str) -> None:
        with self._lock:
            self.last_error = error

    @property
    def ready(self) -> bool:
        with self._lock:
            return self._data is not None

    def _snapshot(self) -> tuple[dict, str, str]:
        with self._lock:
            if self._data is None:
                raise LookupError("the index is still loading; try again in a few seconds")
            return self._data, self._source, self._refreshed_at

    def meta(self) -> dict:
        data, source, refreshed_at = self._snapshot()
        return {"latestScan": data["scans"][-1], "firstScan": data["scans"][0], "scans": len(data["scans"]),
                "reposTracked": len(data["repos"]), "source": source, "refreshedAt": refreshed_at}

    def breakouts(self, opts: dict) -> dict:
        data, _, _ = self._snapshot()
        latest = parse_ts(data["scans"][-1])
        rows = [summarize(n, r, latest_scan=latest) for n, r in data["repos"].items()]
        rows = [r for r in rows if matches(r, opts, latest_scan=latest)]
        rows.sort(key=sort_key(opts))
        rows = rows[: opts["maxResults"]]
        for i, r in enumerate(rows, 1):
            r["rank"] = i
        return {**self.meta(), "count": len(rows), "results": rows}

    def repo(self, name: str) -> dict | None:
        data, _, _ = self._snapshot()
        key = name.strip().lower().removeprefix("https://github.com/").strip("/")
        for n, r in data["repos"].items():
            if n.lower() == key:
                row = summarize(n, r, latest_scan=parse_ts(data["scans"][-1]))
                row["history"] = [{"scannedAt": p[0], "stars": p[1], "score": p[2]} for p in r["points"]]
                return {**self.meta(), "result": row}
        return None

    def health(self) -> dict:
        if not self.ready:
            return {"status": "loading", "lastRefreshError": self.last_error}
        return {**self.meta(), "status": "ok", "lastRefreshError": self.last_error}
