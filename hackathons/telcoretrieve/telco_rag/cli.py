"""Command line.

  python -m telco_rag.cli search --chunks chunks.jsonl --q "What does the AMF do in TS 23.501 Rel-18?"
  python -m telco_rag.cli eval   --chunks chunks.jsonl --questions questions.jsonl [--strict]
  python -m telco_rag.cli prompt --chunks chunks.jsonl --q "..."      # prints the LLM prompt

--fields '{"text": "content", "spec": "doc"}' maps the official chunk schema once it is known.
"""
from __future__ import annotations

import argparse
import json
import sys

from .corpus import load_jsonl
from .evaluate import evaluate, load_questions
from .pack import build_prompt, pack
from .retrieve import Retriever


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="telco_rag")
    p.add_argument("cmd", choices=["search", "eval", "prompt"])
    p.add_argument("--chunks", required=True)
    p.add_argument("--q")
    p.add_argument("--questions")
    p.add_argument("--k", type=int, default=5)
    p.add_argument("--budget", type=int, default=600)
    p.add_argument("--strict", action="store_true")
    p.add_argument("--fields", default="{}")
    p.add_argument("--details", action="store_true")
    a = p.parse_args(argv)

    chunks = load_jsonl(a.chunks, json.loads(a.fields))
    r = Retriever(chunks)
    if a.cmd in ("search", "prompt"):
        if not a.q:
            p.error("--q is required")
        hits = r.search(a.q, k=a.k, strict=a.strict)
        if a.cmd == "search":
            for h in hits:
                print(f"{h.score:.4f}  [{h.why}]  {h.chunk.id}  {h.chunk.citation()}")
        else:
            ctx, _ = pack(hits, a.q, budget=a.budget)
            print(build_prompt(a.q, ctx))
        return 0
    if not a.questions:
        p.error("--questions is required for eval")
    report = evaluate(r, load_questions(a.questions), k=a.k, budget=a.budget, strict=a.strict)
    if not a.details:
        report.pop("per_question")
    json.dump(report, sys.stdout, indent=2, ensure_ascii=False)
    print()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
