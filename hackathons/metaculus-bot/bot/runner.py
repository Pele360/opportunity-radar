"""Forecast every open question in a Metaculus tournament.

Usage:
  python -m bot.runner --tournament <slug-or-id> [--live] [--runs 5] [--max 50] [--refresh]
Default is DRY RUN (nothing is posted). --live posts forecasts + a private reasoning comment
(FutureEval requires a reasoning comment with each forecast).
"""
from __future__ import annotations

import argparse
import json
import os
import sys

from . import forecast_math as fm
from . import prompts
from .metaculus import MetaculusClient, already_forecasted


def _summary(texts: list[str], payload: dict, limit: int = 3500) -> str:
    head = f"Automated forecast (median/average of {len(texts)} model runs). Final: {json.dumps(payload)[:400]}\n\n"
    body = "\n\n---\n\n".join(t.strip() for t in texts[:2])
    return (head + "Reasoning (first runs):\n" + body)[:limit]


def forecast_question(q: dict, complete, runs: int = 5) -> tuple[dict, str]:
    """Return (payload_without_question_id, comment). Raises ValueError if the model gave nothing usable."""
    qtype = q.get("type")
    research = complete(prompts.research_prompt(q), temperature=0.2, max_tokens=600)
    texts: list[str] = []
    if qtype == "binary":
        ps = []
        for _ in range(runs):
            t = complete(prompts.binary_prompt(q, research))
            texts.append(t)
            ps.append(fm.parse_binary(t))
        payload = {"probability_yes": round(fm.aggregate_binary(ps), 4)}
    elif qtype == "multiple_choice":
        opts = q.get("options") or []
        ds = []
        for _ in range(runs):
            t = complete(prompts.mc_prompt(q, research))
            texts.append(t)
            ds.append(fm.parse_multiple_choice(t, opts))
        payload = {"probability_yes_per_category": fm.aggregate_mc(ds, opts)}
    elif qtype in ("numeric", "discrete", "date"):
        if qtype == "date":
            raise ValueError("date questions not supported yet (skip)")
        pcts = []
        for _ in range(runs):
            t = complete(prompts.numeric_prompt(q, research))
            texts.append(t)
            pcts.append(fm.parse_percentiles(t))
        agg = fm.aggregate_percentiles(pcts)
        cdf = fm.build_cdf(agg, q["scaling"], fm.cdf_length(q))
        errs = fm.validate_cdf(cdf, q["scaling"])
        if errs:
            raise ValueError("invalid cdf: " + "; ".join(errs))
        payload = {"continuous_cdf": cdf}
    else:
        raise ValueError(f"unsupported question type {qtype!r}")
    shown = {"percentiles": agg} if "continuous_cdf" in payload else payload
    return payload, _summary(texts, shown)


def run(tournament: str, live: bool, runs: int, max_q: int, refresh: bool, complete=None, client=None) -> dict:
    if complete is None:
        from .llm import complete as _c
        complete = _c
    client = client or MetaculusClient(os.environ.get("METACULUS_TOKEN"), dry_run=not live)
    stats = {"seen": 0, "forecast": 0, "skipped": 0, "errors": []}
    for q in client.open_questions(tournament)[:max_q]:
        stats["seen"] += 1
        if already_forecasted(q) and not refresh:
            stats["skipped"] += 1
            continue
        try:
            payload, comment = forecast_question(q, complete, runs)
        except Exception as e:  # keep going on one bad question
            stats["errors"].append(f"q{q.get('id')}: {e}")
            continue
        client.submit_forecast(q["id"], payload)
        client.post_comment(q["post_id"], comment)
        stats["forecast"] += 1
    return stats


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--tournament", required=True, help="tournament slug or id (see OWNER_STEPS)")
    ap.add_argument("--live", action="store_true", help="really post (default: dry run)")
    ap.add_argument("--runs", type=int, default=5)
    ap.add_argument("--max", type=int, default=60)
    ap.add_argument("--refresh", action="store_true", help="re-forecast questions already forecast")
    a = ap.parse_args(argv)
    stats = run(a.tournament, a.live, a.runs, a.max, a.refresh)
    print(json.dumps(stats, indent=2))
    return 0 if not stats["errors"] or stats["forecast"] else 1


if __name__ == "__main__":
    sys.exit(main())
