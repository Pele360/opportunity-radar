"""Load chunks from JSONL with a configurable field mapping.

The official TelcoRetrieve-Chunks schema is only visible after joining the
challenge, so every field name is mappable. Defaults try common names.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

from .specref import normalise_spec, parse_release

DEFAULT_FIELDS = {
    "id": ("id", "chunk_id", "uid"),
    "text": ("text", "content", "chunk", "page_content"),
    "spec": ("spec", "spec_id", "doc_id", "document", "source", "standard"),
    "release": ("release", "rel", "version", "spec_version"),
    "section": ("section", "clause", "heading", "title"),
    "vector": ("vector", "embedding", "emb"),
}


@dataclass
class Chunk:
    id: str
    text: str
    spec: str | None  # normalised, e.g. "3gpp:23.501"
    spec_raw: str
    release: int | None
    section: str
    vector: list[float] | None = None

    def citation(self) -> str:
        rel = f" Rel-{self.release}" if self.release is not None else ""
        sec = f" §{self.section}" if self.section else ""
        return f"{self.spec_raw or 'unknown spec'}{rel}{sec}"


def _pick(row: dict, names) -> object:
    for n in names:
        if n in row and row[n] not in (None, ""):
            return row[n]
    return None


def chunk_from_row(row: dict, i: int, fields: dict | None = None) -> Chunk:
    f = {**DEFAULT_FIELDS, **(fields or {})}
    f = {k: (v,) if isinstance(v, str) else tuple(v) for k, v in f.items()}
    spec_raw = str(_pick(row, f["spec"]) or "")
    text = str(_pick(row, f["text"]) or "")
    vec = _pick(row, f["vector"])
    return Chunk(
        id=str(_pick(row, f["id"]) or i),
        text=text,
        spec=normalise_spec(spec_raw) if spec_raw else None,
        spec_raw=spec_raw,
        release=parse_release(_pick(row, f["release"])),
        section=str(_pick(row, f["section"]) or ""),
        vector=[float(x) for x in vec] if isinstance(vec, list) else None,
    )


def load_jsonl(path: str | Path, fields: dict | None = None) -> list[Chunk]:
    chunks = []
    with open(path, encoding="utf-8") as fh:
        for i, line in enumerate(fh):
            line = line.strip()
            if line:
                chunks.append(chunk_from_row(json.loads(line), i, fields))
    return chunks
