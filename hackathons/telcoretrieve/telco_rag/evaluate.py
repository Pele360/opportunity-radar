"""Offline retrieval evaluation: does the right spec/release/chunk come back, and at what token cost.

questions JSONL rows: {"question": str, "gold_ids": [chunk ids]} and/or
{"gold_spec": "TS 23.501", "gold_release": 18}. Extra fields are ignored.
"""
from __future__ import annotations

import json
from pathlib import Path

from .pack import approx_tokens, pack
from .retrieve import Retriever
from .specref import normalise_spec, parse_release


def load_questions(path: str | Path) -> list[dict]:
    with open(path, encoding="utf-8") as fh:
        return [json.loads(line) for line in fh if line.strip()]


def evaluate(retriever: Retriever, questions: list[dict], k: int = 5, budget: int = 600, strict: bool = False) -> dict:
    n = len(questions)
    hit_id = hit_spec = hit_rel = top1_spec = 0
    tokens = 0
    with_ids = with_spec = with_rel = 0
    per_q = []
    for q in questions:
        hits = retriever.search(q["question"], k=k, strict=strict)
        ctx, _ = pack(hits, q["question"], budget=budget)
        tokens += approx_tokens(ctx)
        row = {"question": q["question"], "top": [h.chunk.id for h in hits]}
        if q.get("gold_ids"):
            with_ids += 1
            ok = any(h.chunk.id in set(map(str, q["gold_ids"])) for h in hits)
            hit_id += ok
            row["id_hit"] = ok
        gs = normalise_spec(q["gold_spec"]) if q.get("gold_spec") else None
        if gs:
            with_spec += 1
            ok = any(h.chunk.spec == gs for h in hits)
            hit_spec += ok
            top1_spec += bool(hits) and hits[0].chunk.spec == gs
            row["spec_hit"] = ok
        gr = parse_release(q.get("gold_release"))
        if gr is not None:
            with_rel += 1
            ok = any(h.chunk.release == gr and (gs is None or h.chunk.spec == gs) for h in hits)
            hit_rel += ok
            row["release_hit"] = ok
        per_q.append(row)

    def ratio(a, b):
        return round(a / b, 4) if b else None

    return {
        "questions": n,
        f"chunk_recall@{k}": ratio(hit_id, with_ids),
        f"spec_recall@{k}": ratio(hit_spec, with_spec),
        "spec_top1": ratio(top1_spec, with_spec),
        f"spec_release_recall@{k}": ratio(hit_rel, with_rel),
        "avg_context_tokens": round(tokens / n, 1) if n else 0,
        "per_question": per_q,
    }
