"""Find telecom standard references (spec number + release) in free text.

The TelcoRetrieve task is graded on retrieving the passage from the *right
specification and the right release*. Questions often name them ("TS 23.501",
"Rel-17", "ITU-T Y.3172", "TMF630"), so we extract them and use them to boost
or filter candidate chunks.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

# 3GPP: "TS 23.501", "3GPP TR 38.912", "TS23.501", "38.331"
_3GPP = re.compile(r"\b(?:3GPP\s*)?(T[SR])\s*-?\s*(\d{2}\.\d{3})\b", re.I)
_3GPP_BARE = re.compile(r"(?<![\d.])(\d{2}\.\d{3})(?![\d.])")
# ITU-T recommendations: "ITU-T Y.3172", "Rec. G.8275.1", "Y.3172"
_ITU = re.compile(r"\b(?:ITU-T\s*(?:Rec(?:ommendation)?\.?\s*)?)?([A-Z])\.(\d{3,4}(?:\.\d+)?)\b")
# TM Forum: "TMF630", "TMF 641", "IG1228", "GB922"
_TMF = re.compile(r"\b(TMF|IG|GB)\s?-?(\d{3,4})\b", re.I)
# Releases: "Rel-17", "Rel 18", "Release 16", "R17"
_REL = re.compile(r"\b(?:Rel(?:ease)?\.?\s*-?\s*|R)(\d{1,2})\b", re.I)


@dataclass(frozen=True)
class SpecRefs:
    specs: frozenset = field(default_factory=frozenset)  # normalised ids, e.g. "3gpp:23.501"
    releases: frozenset = field(default_factory=frozenset)  # ints

    def __bool__(self) -> bool:  # true when anything was found
        return bool(self.specs or self.releases)


def normalise_spec(raw: str) -> str | None:
    """Normalise one spec id string to the canonical key used everywhere."""
    refs = find_refs(raw)
    return next(iter(sorted(refs.specs)), None)


def find_refs(text: str) -> SpecRefs:
    if not text:
        return SpecRefs()
    specs: set[str] = set()
    for _kind, num in _3GPP.findall(text):
        specs.add(f"3gpp:{num}")
    for num in _3GPP_BARE.findall(text):
        major = int(num.split(".")[0])
        if 21 <= major <= 55:  # 3GPP series numbers; avoids matching e.g. prices
            specs.add(f"3gpp:{num}")
    for series, num in _ITU.findall(text):
        if series.upper() in "GHIKLMPQXYZ" and not re.fullmatch(r"\d{2}\.\d{3}", f"{series}.{num}"):
            specs.add(f"itu:{series.upper()}.{num}")
    for prefix, num in _TMF.findall(text):
        specs.add(f"tmf:{prefix.upper()}{num}")
    releases = {int(r) for r in _REL.findall(text) if 5 <= int(r) <= 25}
    return SpecRefs(frozenset(specs), frozenset(releases))


def parse_release(value) -> int | None:
    """Release from a chunk field: 18, "18", "Rel-18", "V18.2.0", "18.2.0"."""
    if value is None:
        return None
    if isinstance(value, int):
        return value
    s = str(value).strip()
    m = _REL.search(s)
    if m:
        return int(m.group(1))
    m = re.match(r"^[vV]?(\d{1,2})(?:\.\d+)*$", s)
    return int(m.group(1)) if m else None
