"""Token-budget context packing + prompt with mandatory citations.

TelcoRetrieve scores token efficiency as well as accuracy, so the context is
packed greedily under a budget, and each chunk is trimmed to the sentences that
share the most terms with the question.
"""
from __future__ import annotations

import re

from .bm25 import tokenize
from .retrieve import Hit

_SENT = re.compile(r"(?<=[.;:])\s+(?=[A-Z0-9(])")


def approx_tokens(text: str) -> int:
    """Cheap estimate (~4 chars per token for English technical text)."""
    return max(1, round(len(text) / 4)) if text else 0


def trim_to_relevant(text: str, question: str, max_tokens: int) -> str:
    if approx_tokens(text) <= max_tokens:
        return text
    q = set(tokenize(question))
    sents = _SENT.split(text)
    scored = sorted(range(len(sents)), key=lambda i: (-len(q & set(tokenize(sents[i]))), i))
    chosen: list[int] = []
    used = 0
    for i in scored:
        t = approx_tokens(sents[i])
        if used + t > max_tokens and chosen:
            continue
        chosen.append(i)
        used += t
        if used >= max_tokens:
            break
    return " … ".join(sents[i] for i in sorted(chosen))


def pack(hits: list[Hit], question: str, budget: int = 600, per_chunk: int = 220) -> tuple[str, list[str]]:
    """Return (context, labels). Each block starts with [S<n>] <citation>."""
    blocks, labels, used = [], [], 0
    for n, h in enumerate(hits, start=1):
        body = trim_to_relevant(h.chunk.text, question, per_chunk)
        block = f"[S{n}] {h.chunk.citation()}\n{body}"
        t = approx_tokens(block)
        if used + t > budget and blocks:
            break
        blocks.append(block)
        labels.append(f"S{n}")
        used += t
    return "\n\n".join(blocks), labels


PROMPT = """You answer questions about telecom standards using ONLY the sources below.
Cite every claim with its source label, e.g. [S1]. If the sources do not contain
the answer, reply exactly: NOT IN SOURCES.
{options}
Sources:
{context}

Question: {question}
Answer:"""


def build_prompt(question: str, context: str, options: list[str] | None = None) -> str:
    opt = ""
    if options:
        opt = "Choose one option and start your answer with its number.\n" + "\n".join(
            f"{i}. {o}" for i, o in enumerate(options, start=1)
        ) + "\n"
    return PROMPT.format(options=opt, context=context, question=question)


_CITE = re.compile(r"\[(S\d+)\]")


def check_citations(answer: str, labels: list[str]) -> dict:
    """Flag answers that cite nothing or cite sources that were not given."""
    cited = _CITE.findall(answer or "")
    unknown = sorted(set(cited) - set(labels))
    abstained = (answer or "").strip().upper().startswith("NOT IN SOURCES")
    return {
        "cited": sorted(set(cited)),
        "unknown": unknown,
        "ok": abstained or (bool(cited) and not unknown),
        "abstained": abstained,
    }
