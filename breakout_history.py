"""Breakout repos history: the data the Breakout Repos Index Actor serves.

Each scan (scanner.py, every ~5 hours) adds one snapshot of every repo it found to
docs/api/breakout-history.json, published on GitHub Pages. The index Actor reads that file,
so it can answer "what is breaking out now" and "how fast has it grown" instantly.

Standard library only. Seeded from the git history of scan_data.json by
tools/breakout-history/seed_from_git.py.
"""
from __future__ import annotations

import datetime
import json
from pathlib import Path
from typing import Any

SCHEMA = "https://pele360.github.io/opportunity-radar/api/breakout-history.json#v1"
PATH = Path(__file__).with_name("docs") / "api" / "breakout-history.json"
KEEP_DAYS = 180          # drop repos not seen for this long
MAX_POINTS = 240         # per repo, newest kept (about 50 days at one scan every 5 hours)
MAX_SCANS = 1000

DESCRIPTION = ("Snapshots of fast-rising GitHub repositories, one per scan (about every 5 hours). "
               "repos[name].points are [scannedAt, stars, score]. Scores: momentum (stars per day) + "
               "ecosystem angle + commercial gap, 0-100.")


def empty() -> dict:
    return {"schema": SCHEMA, "description": DESCRIPTION, "updated": None, "scans": [], "repos": {}}


def load(path: Path = PATH) -> dict:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("repos"), dict):
            return data
    except (OSError, ValueError):
        pass
    return empty()


def save(history: dict, path: Path = PATH) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(history, ensure_ascii=False, separators=(",", ":"), sort_keys=True) + "\n",
                    encoding="utf-8")


def _parse(ts: str) -> datetime.datetime:
    return datetime.datetime.fromisoformat(ts.replace("Z", "+00:00"))


def add_scan(history: dict, scanned_at: str, items: list[dict]) -> dict:
    """Add one scan. Each item needs name, stars, score; optional url, description, reasons,
    velocity, createdAt, language, topics, hasHomepage, foundVia. A scan time already present is skipped."""
    if scanned_at in history["scans"]:
        return history
    repos = history["repos"]
    for it in items:
        name = it.get("name")
        if not name or not isinstance(it.get("stars"), (int, float)):
            continue
        r = repos.setdefault(name, {"firstSeen": scanned_at, "points": []})
        for src, dst in (("url", "url"), ("description", "description"), ("reasons", "reasons"),
                         ("velocity", "starsPerDayAtScan"), ("createdAt", "createdAt"), ("language", "language"),
                         ("topics", "topics"), ("hasHomepage", "hasHomepage"), ("foundVia", "foundVia"),
                         ("found_via", "foundVia")):
            if it.get(src) is not None:
                r[dst] = it[src]
        r["lastSeen"] = max(r.get("lastSeen") or scanned_at, scanned_at)
        r["firstSeen"] = min(r.get("firstSeen") or scanned_at, scanned_at)
        r["points"].append([scanned_at, int(it["stars"]), int(it.get("score") or 0)])
        r["points"].sort(key=lambda p: p[0])
        r["points"] = r["points"][-MAX_POINTS:]
    history["scans"] = sorted(history["scans"] + [scanned_at])[-MAX_SCANS:]
    history["updated"] = history["scans"][-1]
    return prune(history)


def prune(history: dict) -> dict:
    if not history["scans"]:
        return history
    cutoff = _parse(history["scans"][-1]) - datetime.timedelta(days=KEEP_DAYS)
    history["repos"] = {n: r for n, r in history["repos"].items() if _parse(r["lastSeen"]) >= cutoff}
    return history


def items_from_scan(results: list[tuple[Any, ...]]) -> list[dict]:
    """scanner.py's (score, velocity, repo, reasons, label) tuples -> history items."""
    out = []
    for s, vel, repo, reasons, label in results:
        out.append({
            "name": repo["full_name"], "stars": repo["stargazers_count"], "score": s,
            "velocity": round(vel, 1), "url": repo["html_url"],
            "description": (repo.get("description") or "")[:300], "reasons": reasons,
            "createdAt": repo.get("created_at"), "language": repo.get("language"),
            "topics": repo.get("topics") or [], "hasHomepage": bool(repo.get("homepage")), "foundVia": label,
        })
    return out
