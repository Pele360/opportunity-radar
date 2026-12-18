"""Pure functions: parse LLM answers, aggregate several runs, build valid Metaculus payloads.

No network, no randomness: everything here is unit-tested.
"""
from __future__ import annotations

import math
import re
import statistics

# Metaculus rejects 0/1; tournament scoring punishes overconfidence, so clip.
P_MIN, P_MAX = 0.01, 0.99
CDF_MIN_STEP = 5e-05  # minimum increase between neighbouring CDF points (Metaculus validation)
CDF_OPEN_TAIL = 0.001  # mass that must stay outside an open bound


# ---------- parsing ----------
_PROB_RE = re.compile(r"probability\s*[:=]\s*([0-9]+(?:\.[0-9]+)?)\s*%", re.I)


def parse_binary(text: str) -> float | None:
    """Find the LAST 'Probability: NN%' in the text and return it as 0..1."""
    hits = _PROB_RE.findall(text or "")
    if not hits:
        return None
    p = float(hits[-1]) / 100.0
    if not (0.0 <= p <= 1.0):
        return None
    return p


def parse_multiple_choice(text: str, options: list[str]) -> dict[str, float] | None:
    """Expect one line per option like 'Option name: 23%'. Uses the last match per option."""
    found: dict[str, float] = {}
    for line in (text or "").splitlines():
        line = line.strip().lstrip("-*• ").strip()
        for opt in options:
            m = re.match(rf"^(?:option\s*)?[\"']?{re.escape(opt)}[\"']?\s*[:=\-]\s*([0-9]+(?:\.[0-9]+)?)\s*%", line, re.I)
            if m:
                found[opt] = float(m.group(1))
    if len(found) != len(options):
        return None
    total = sum(found.values())
    if total <= 0:
        return None
    return {k: v / total for k, v in found.items()}


_PCT_RE = re.compile(r"percentile\s*([0-9]{1,2})\s*[:=]\s*(-?[0-9][0-9,]*(?:\.[0-9]+)?(?:e[+-]?[0-9]+)?)", re.I)


def parse_percentiles(text: str) -> dict[int, float] | None:
    """Expect lines like 'Percentile 10: 1234.5'. Needs >=3 distinct percentiles, values non-decreasing."""
    out: dict[int, float] = {}
    for p, v in _PCT_RE.findall(text or ""):
        out[int(p)] = float(v.replace(",", ""))
    if len(out) < 3:
        return None
    ps = sorted(out)
    vals = [out[p] for p in ps]
    if any(b < a for a, b in zip(vals, vals[1:])):
        return None
    return out


# ---------- aggregation ----------
def clip(p: float) -> float:
    return min(P_MAX, max(P_MIN, p))


def aggregate_binary(ps: list[float]) -> float:
    ps = [p for p in ps if p is not None]
    if not ps:
        raise ValueError("no valid binary forecasts")
    return clip(statistics.median(ps))


def aggregate_mc(dists: list[dict[str, float]], options: list[str]) -> dict[str, float]:
    dists = [d for d in dists if d]
    if not dists:
        raise ValueError("no valid multiple-choice forecasts")
    avg = {o: sum(d[o] for d in dists) / len(dists) for o in options}
    # keep every option >= 1% then renormalise (Metaculus rejects 0)
    floor = 0.01
    avg = {o: max(floor, v) for o, v in avg.items()}
    s = sum(avg.values())
    out = {o: v / s for o, v in avg.items()}
    # fix float drift so values sum to exactly 1 within 1e-9
    drift = 1.0 - sum(out.values())
    top = max(out, key=out.get)
    out[top] += drift
    return out


def aggregate_percentiles(runs: list[dict[int, float]]) -> dict[int, float]:
    runs = [r for r in runs if r]
    if not runs:
        raise ValueError("no valid numeric forecasts")
    keys = sorted(set.intersection(*[set(r) for r in runs]))
    if len(keys) < 3:
        keys = sorted(runs[0])
        runs = [runs[0]]
    agg = {k: statistics.median(r[k] for r in runs) for k in keys}
    # medians of monotone sequences are monotone, but guard anyway
    prev = -math.inf
    for k in keys:
        agg[k] = max(agg[k], prev)
        prev = agg[k]
    return agg


# ---------- continuous CDF ----------
def _to_unit(x: float, lo: float, hi: float, zero_point: float | None) -> float:
    """Map a real value to Metaculus' internal 0..1 axis (log-scaled when zero_point is set)."""
    if zero_point is None:
        return (x - lo) / (hi - lo)
    ratio = (hi - zero_point) / (lo - zero_point)
    inner = (x - lo) * (ratio - 1) / (hi - lo) + 1
    if inner <= 0:
        return -1.0  # far below the range
    return math.log(inner) / math.log(ratio)


def from_unit(t: float, lo: float, hi: float, zero_point: float | None) -> float:
    if zero_point is None:
        return lo + t * (hi - lo)
    ratio = (hi - zero_point) / (lo - zero_point)
    return lo + (hi - lo) * (ratio ** t - 1) / (ratio - 1)


def build_cdf(percentiles: dict[int, float], scaling: dict, n_points: int = 201) -> list[float]:
    """Piecewise-linear CDF through the given percentiles on the question's axis, then made valid:
    strictly increasing by >= CDF_MIN_STEP, closed bounds pinned to 0/1, open bounds keep >= 0.1% outside."""
    lo, hi = float(scaling["range_min"]), float(scaling["range_max"])
    zp = scaling.get("zero_point")
    zp = None if zp is None else float(zp)
    open_lo = bool(scaling.get("open_lower_bound"))
    open_hi = bool(scaling.get("open_upper_bound"))

    pts = sorted((_to_unit(v, lo, hi, zp), p / 100.0) for p, v in percentiles.items())
    # de-duplicate equal x (keep highest prob) so interpolation is well defined
    xs, ys = [], []
    for x, y in pts:
        if xs and abs(x - xs[-1]) < 1e-12:
            ys[-1] = max(ys[-1], y)
        else:
            xs.append(x)
            ys.append(y)

    def interp(t: float) -> float:
        if len(xs) == 1:
            return 0.0 if t < xs[0] else 1.0
        if t <= xs[0]:
            slope = (ys[1] - ys[0]) / (xs[1] - xs[0]) if xs[1] != xs[0] else 0
            return ys[0] - (xs[0] - t) * slope
        if t >= xs[-1]:
            slope = (ys[-1] - ys[-2]) / (xs[-1] - xs[-2]) if xs[-1] != xs[-2] else 0
            return ys[-1] + (t - xs[-1]) * slope
        for i in range(1, len(xs)):
            if t <= xs[i]:
                w = (t - xs[i - 1]) / (xs[i] - xs[i - 1])
                return ys[i - 1] + w * (ys[i] - ys[i - 1])
        return ys[-1]

    grid = [i / (n_points - 1) for i in range(n_points)]
    raw = [min(1.0, max(0.0, interp(t))) for t in grid]
    for i in range(1, n_points):  # monotone
        raw[i] = max(raw[i], raw[i - 1])

    lo_val = CDF_OPEN_TAIL if open_lo else 0.0
    hi_val = 1.0 - CDF_OPEN_TAIL if open_hi else 1.0
    if open_lo:
        lo_val = max(lo_val, min(raw[0], 0.5))
    if open_hi:
        hi_val = min(hi_val, max(raw[-1], 0.5))
    # rescale into [lo_val, hi_val]
    a, b = raw[0], raw[-1]
    span = (b - a) if b > a else 1.0
    scaled = [lo_val + (r - a) / span * (hi_val - lo_val) for r in raw]
    # mix with a straight ramp so every step >= CDF_MIN_STEP
    ramp = [lo_val + (hi_val - lo_val) * t for t in grid]
    need = CDF_MIN_STEP * (n_points - 1) / (hi_val - lo_val)
    w = min(1.0, max(0.02, need * 1.05))
    cdf = [(1 - w) * s + w * r for s, r in zip(scaled, ramp)]
    cdf[0], cdf[-1] = lo_val, hi_val
    return [round(c, 10) for c in cdf]


def validate_cdf(cdf: list[float], scaling: dict) -> list[str]:
    errs = []
    if scaling.get("open_lower_bound"):
        if cdf[0] < CDF_OPEN_TAIL - 1e-12:
            errs.append("open lower bound needs cdf[0] >= 0.001")
    elif abs(cdf[0]) > 1e-12:
        errs.append("closed lower bound needs cdf[0] == 0")
    if scaling.get("open_upper_bound"):
        if cdf[-1] > 1 - CDF_OPEN_TAIL + 1e-12:
            errs.append("open upper bound needs cdf[-1] <= 0.999")
    elif abs(cdf[-1] - 1) > 1e-12:
        errs.append("closed upper bound needs cdf[-1] == 1")
    for a, b in zip(cdf, cdf[1:]):
        if b - a < CDF_MIN_STEP - 1e-12:
            errs.append(f"step {b - a:.2e} < {CDF_MIN_STEP}")
            break
    return errs


def cdf_length(question: dict) -> int:
    scaling = question.get("scaling") or {}
    n = scaling.get("inbound_outcome_count") or question.get("inbound_outcome_count")
    return int(n) + 1 if n else 201
