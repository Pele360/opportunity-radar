"""Small, dependency-free BM25 with a tokenizer that keeps telecom tokens intact.

Standard tokenizers split "23.501", "N3IWF" or "5G-NR" into noise. Here spec
numbers, acronyms with digits and hyphenated terms survive as single tokens,
and a lower-cased stem-free form is used for everything else.
"""
from __future__ import annotations

import math
import re
from collections import Counter

_TOKEN = re.compile(r"\d+(?:\.\d+)+|[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*")
_STOP = frozenset(
    "a an and are as at be by for from has have how in is it its of on or that the this to was "
    "what when where which who why will with does do can shall should may".split()
)


def tokenize(text: str) -> list[str]:
    out: list[str] = []
    for tok in _TOKEN.findall(text or ""):
        low = tok.lower()
        if low in _STOP:
            continue
        out.append(low)
        if "-" in low:  # also index the parts: "5g-nr" -> "5g", "nr"
            out.extend(p for p in low.split("-") if p and p not in _STOP)
    return out


class BM25:
    def __init__(self, docs: list[list[str]], k1: float = 1.5, b: float = 0.75):
        self.k1, self.b = k1, b
        self.docs = docs
        self.n = len(docs)
        self.lengths = [len(d) for d in docs]
        self.avgdl = (sum(self.lengths) / self.n) if self.n else 0.0
        self.tf = [Counter(d) for d in docs]
        df: Counter = Counter()
        for d in docs:
            df.update(set(d))
        self.idf = {t: math.log(1 + (self.n - f + 0.5) / (f + 0.5)) for t, f in df.items()}
        self.postings: dict[str, list[int]] = {}
        for i, d in enumerate(docs):
            for t in set(d):
                self.postings.setdefault(t, []).append(i)

    def scores(self, query: list[str]) -> dict[int, float]:
        """Sparse scores: only documents that share a term with the query."""
        out: dict[int, float] = {}
        for t in set(query):
            idf = self.idf.get(t)
            if idf is None:
                continue
            for i in self.postings[t]:
                f = self.tf[i][t]
                denom = f + self.k1 * (1 - self.b + self.b * self.lengths[i] / (self.avgdl or 1))
                out[i] = out.get(i, 0.0) + idf * f * (self.k1 + 1) / denom
        return out
