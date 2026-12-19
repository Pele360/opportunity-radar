"""Hybrid, spec-aware retrieval.

score pipeline:
  1. BM25 over telecom-aware tokens (always on, no model needed)
  2. optional dense similarity (pre-vectorised chunks + a query embedder you pass in)
  3. reciprocal rank fusion of the two lists
  4. spec / release prior: chunks from the spec and release named in the question
     are boosted; with strict=True the others are dropped when any match exists
  5. near-duplicate removal (same spec + section, overlapping text)
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Callable, Sequence

from .bm25 import BM25, tokenize
from .corpus import Chunk
from .specref import find_refs

Embedder = Callable[[str], Sequence[float]]


@dataclass
class Hit:
    chunk: Chunk
    score: float
    why: str


def _cos(a: Sequence[float], b: Sequence[float]) -> float:
    num = sum(x * y for x, y in zip(a, b))
    da = math.sqrt(sum(x * x for x in a)) or 1.0
    db = math.sqrt(sum(y * y for y in b)) or 1.0
    return num / (da * db)


def _ranks(scores: dict[int, float]) -> dict[int, int]:
    order = sorted(scores, key=lambda i: (-scores[i], i))
    return {i: r for r, i in enumerate(order, start=1)}


class Retriever:
    def __init__(
        self,
        chunks: list[Chunk],
        embedder: Embedder | None = None,
        rrf_k: int = 60,
        spec_boost: float = 1.0,
        release_boost: float = 0.5,
    ):
        self.chunks = chunks
        self.embedder = embedder
        self.rrf_k = rrf_k
        self.spec_boost = spec_boost
        self.release_boost = release_boost
        # index the citation too, so "TS 23.501" in a question hits the right doc
        self.bm25 = BM25([tokenize(f"{c.spec_raw} {c.section} {c.text}") for c in chunks])

    def search(self, question: str, k: int = 5, strict: bool = False, pool: int = 50) -> list[Hit]:
        sparse = self.bm25.scores(tokenize(question))
        lists = [sparse]
        if self.embedder is not None and any(c.vector for c in self.chunks):
            qv = self.embedder(question)
            dense = {i: _cos(qv, c.vector) for i, c in enumerate(self.chunks) if c.vector}
            top = sorted(dense, key=lambda i: -dense[i])[:pool]
            lists.append({i: dense[i] for i in top})
        fused: dict[int, float] = {}
        for scores in lists:
            top = dict(sorted(scores.items(), key=lambda kv: -kv[1])[:pool])
            for i, r in _ranks(top).items():
                fused[i] = fused.get(i, 0.0) + 1.0 / (self.rrf_k + r)
        if not fused:
            return []
        # normalise fused to 0..1 so the priors are comparable across queries
        mx = max(fused.values())
        fused = {i: s / mx for i, s in fused.items()}

        refs = find_refs(question)
        why: dict[int, str] = {i: "text" for i in fused}
        if refs:
            spec_match = {i for i in fused if self.chunks[i].spec in refs.specs}
            rel_match = {i for i in fused if self.chunks[i].release in refs.releases}
            for i in spec_match:
                fused[i] += self.spec_boost
                why[i] = "spec"
            for i in rel_match:
                fused[i] += self.release_boost
                why[i] = why[i] + "+release" if why[i] != "text" else "release"
            if strict:
                keep = spec_match if refs.specs else rel_match
                if refs.specs and refs.releases and (spec_match & rel_match):
                    keep = spec_match & rel_match
                if keep:
                    fused = {i: fused[i] for i in keep}

        hits: list[Hit] = []
        for i in sorted(fused, key=lambda i: (-fused[i], i)):
            c = self.chunks[i]
            if any(_dup(c, h.chunk) for h in hits):
                continue
            hits.append(Hit(c, round(fused[i], 6), why[i]))
            if len(hits) == k:
                break
        return hits


def _dup(a: Chunk, b: Chunk) -> bool:
    if a.spec != b.spec or a.section != b.section or a.release != b.release:
        return False
    ta, tb = set(tokenize(a.text)), set(tokenize(b.text))
    if not ta or not tb:
        return False
    return len(ta & tb) / min(len(ta), len(tb)) > 0.8
