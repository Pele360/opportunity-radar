"""Grounded Arabic HR-policy assistant: BM25 retrieval, coverage-based abstention, cited answers.

Every answer is copied from the policy text and cites its section, so it cannot invent rules.
An LLM can be added on top to rephrase the cited sentences; the eval set below stays the gate.
"""
import json
import math
import re
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path

from .normalize import normalize, tokens

DATA = Path(__file__).parent / "data"
ABSTAIN_TEXT = ("لا تتضمن سياسة الموارد البشرية إجابة واضحة عن هذا السؤال. "
                "سأحوّل سؤالك إلى قسم الموارد البشرية.")


@dataclass
class Answer:
    text: str
    section_id: str | None
    section_title: str | None
    coverage: float
    ranked: list = field(default_factory=list)

    @property
    def abstained(self) -> bool:
        return self.section_id is None


def split_sentences(text: str) -> list[str]:
    return [s.strip() for s in re.split(r"(?<=[.!؟?])\s+", text) if s.strip()]


class PolicyAgent:
    def __init__(self, policy: dict, k1: float = 1.5, b: float = 0.75, min_coverage: float = 0.3):
        self.sections = policy["sections"]
        self.k1, self.b, self.min_coverage = k1, b, min_coverage
        self.docs = [tokens(s["title"] + " " + s["text"]) for s in self.sections]
        self.avgdl = sum(map(len, self.docs)) / len(self.docs)
        df = Counter(t for d in self.docs for t in set(d))
        n = len(self.docs)
        self.idf = {t: math.log(1 + (n - c + 0.5) / (c + 0.5)) for t, c in df.items()}
        self.unseen_idf = math.log(1 + (n + 0.5) / 0.5)
        self.tf = [Counter(d) for d in self.docs]

    @classmethod
    def load(cls, path: Path | None = None, **kw) -> "PolicyAgent":
        return cls(json.loads(Path(path or DATA / "policy.json").read_text(encoding="utf-8")), **kw)

    def _bm25(self, q: list[str], i: int) -> float:
        tf, dl, score = self.tf[i], len(self.docs[i]), 0.0
        for t in q:
            f = tf.get(t, 0)
            if f:
                score += self.idf[t] * f * (self.k1 + 1) / (f + self.k1 * (1 - self.b + self.b * dl / self.avgdl))
        return score

    def rank(self, question: str) -> tuple[list[str], list[tuple[float, int]]]:
        q = list(dict.fromkeys(tokens(question, expand=True)))
        ranked = sorted(((self._bm25(q, i), i) for i in range(len(self.sections))), reverse=True)
        return q, ranked

    def coverage(self, q: list[str], i: int) -> float:
        """Share of the question's information (idf-weighted) found in section i."""
        weights = {t: self.idf.get(t, self.unseen_idf) for t in q}
        total = sum(weights.values())
        if not total:
            return 0.0
        return sum(w for t, w in weights.items() if t in self.tf[i]) / total

    def ask(self, question: str) -> Answer:
        q, ranked = self.rank(question)
        best_score, best = ranked[0]
        cov = self.coverage(q, best)
        ids = [self.sections[i]["id"] for _, i in ranked[:3]]
        if best_score <= 0 or cov < self.min_coverage:
            return Answer(ABSTAIN_TEXT, None, None, cov, ids)
        sec = self.sections[best]
        qset = set(q)
        scored = []
        for pos, sent in enumerate(split_sentences(sec["text"])):
            st = set(tokens(sent))
            scored.append((sum(self.idf.get(t, 0) for t in qset & st), -pos, sent))
        top = sorted(scored, reverse=True)[:2]
        chosen = [s for sc, _, s in sorted(top, key=lambda x: -x[1]) if sc > 0] or [scored[0][2]]
        text = " ".join(chosen) + f" [المصدر: {sec['title']}]"
        return Answer(text, sec["id"], sec["title"], cov, ids)


def load_eval(path: Path | None = None) -> list[dict]:
    lines = Path(path or DATA / "eval.jsonl").read_text(encoding="utf-8").splitlines()
    return [json.loads(x) for x in lines if x.strip()]


def evaluate(agent: PolicyAgent, items: list[dict]) -> dict:
    rows, in_scope, out_scope = [], [], []
    for it in items:
        a = agent.ask(it["q"])
        if it["section"] is None:
            ok = a.abstained
            out_scope.append(ok)
            rows.append({"q": it["q"], "expected": "abstain", "got": a.section_id or "abstain", "pass": ok})
            continue
        hit1 = a.section_id == it["section"]
        hit3 = it["section"] in a.ranked[:3]
        fact = normalize(it["fact"]) in normalize(a.text)
        in_scope.append((hit1, hit3, fact))
        rows.append({"q": it["q"], "expected": it["section"], "got": a.section_id or "abstain",
                     "fact_found": fact, "pass": hit1 and fact})
    n = len(in_scope) or 1
    return {
        "questions": len(items),
        "in_scope": len(in_scope),
        "out_of_scope": len(out_scope),
        "hit_at_1": sum(h for h, _, _ in in_scope) / n,
        "hit_at_3": sum(h for _, h, _ in in_scope) / n,
        "fact_in_answer": sum(f for _, _, f in in_scope) / n,
        "abstain_accuracy": (sum(out_scope) / len(out_scope)) if out_scope else 1.0,
        "rows": rows,
    }
