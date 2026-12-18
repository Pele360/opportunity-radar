"""A/B test statistics for conversion rates: significance, confidence intervals, sample-ratio mismatch and
sample size. Pure Python (standard library only), no network.

Methods:
- Significance: two-sided two-proportion z-test with pooled standard error (what most A/B calculators use).
- Confidence interval of the difference: unpooled (Wald) interval at the chosen confidence level.
- Several variants against one control: optional Bonferroni correction of the significance level.
- Probability to beat control: Bayesian, uniform Beta(1, 1) priors, normal approximation of the two posteriors.
- Sample-ratio mismatch (SRM): chi-square goodness-of-fit of visitors against the planned split; p < 0.001 warns.
- Sample size: classic formula for two proportions (two-sided), per variant.

Everything is deterministic so it can be tested offline and gives the same result on every run.
"""
from __future__ import annotations

import math
from statistics import NormalDist

N = NormalDist()
MODES = ("analyze", "sampleSize")
CORRECTIONS = ("bonferroni", "none")
MAX_TESTS = 10_000
MAX_VARIANTS = 20
SRM_THRESHOLD = 0.001

DEFAULTS: dict = {
    "mode": "analyze",
    "tests": [],
    "variants": [],
    "confidenceLevel": 95,
    "correction": "bonferroni",
    "baselineRatePercent": None,
    "minimumDetectableEffects": [5, 10, 20],
    "power": 80,
    "variantCount": 2,
    "dailyVisitors": None,
    "maxResults": 1000,
}

ROW_FIELDS = (
    "rowType", "status", "error", "testName",
    # analyze
    "controlName", "variantName", "controlVisitors", "controlConversions", "controlRatePercent",
    "variantVisitors", "variantConversions", "variantRatePercent", "absoluteDifferencePp", "relativeLiftPercent",
    "differenceCiLowPp", "differenceCiHighPp", "relativeLiftCiLowPercent", "relativeLiftCiHighPercent",
    "zScore", "pValue", "significanceLevel", "significant", "winner", "probabilityToBeatControlPercent",
    "srmPValue", "srmWarning",
    # sampleSize
    "baselineRatePercent", "minimumDetectableEffectPercent", "targetRatePercent", "powerPercent", "variantCount",
    "visitorsPerVariant", "totalVisitors", "daysNeeded",
    # both
    "confidenceLevel", "correction", "note",
)


class InputError(ValueError):
    """A problem with one test; reported on its own row, the others still run."""


def _r(x: float | None, nd: int = 4) -> float | None:
    if x is None or not math.isfinite(x):
        return None
    return round(float(x), nd) + 0.0  # + 0.0 turns -0.0 into 0.0


def _row(**kw) -> dict:
    return {**dict.fromkeys(ROW_FIELDS), **kw}


def error_row(test_name: str | None, message: str, row_type: str = "comparison") -> dict:
    return _row(rowType=row_type, status="error", error=message, testName=test_name)


# --- statistics --------------------------------------------------------------------------------

def z_test(n_a: int, c_a: int, n_b: int, c_b: int) -> tuple[float, float]:
    """Two-sided two-proportion z-test with pooled SE. Returns (z, p-value)."""
    p_a, p_b = c_a / n_a, c_b / n_b
    pooled = (c_a + c_b) / (n_a + n_b)
    se = math.sqrt(pooled * (1 - pooled) * (1 / n_a + 1 / n_b))
    if se == 0:
        return 0.0, 1.0
    z = (p_b - p_a) / se
    return z, 2 * (1 - N.cdf(abs(z)))


def diff_interval(n_a: int, c_a: int, n_b: int, c_b: int, alpha: float) -> tuple[float, float]:
    """Unpooled (Wald) two-sided interval for p_b - p_a."""
    p_a, p_b = c_a / n_a, c_b / n_b
    se = math.sqrt(p_a * (1 - p_a) / n_a + p_b * (1 - p_b) / n_b)
    z = N.inv_cdf(1 - alpha / 2)
    d = p_b - p_a
    return d - z * se, d + z * se


def prob_beat(n_a: int, c_a: int, n_b: int, c_b: int) -> float:
    """P(rate_b > rate_a) with Beta(1 + conversions, 1 + non-conversions) posteriors, normal approximation."""
    def mv(n, c):
        a, b = c + 1, n - c + 1
        return a / (a + b), a * b / ((a + b) ** 2 * (a + b + 1))
    m_a, v_a = mv(n_a, c_a)
    m_b, v_b = mv(n_b, c_b)
    return N.cdf((m_b - m_a) / math.sqrt(v_a + v_b))


def chi2_sf(x: float, k: int) -> float:
    """Survival function of the chi-square distribution with k degrees of freedom (k >= 1)."""
    if x <= 0:
        return 1.0
    if k == 1:
        return math.erfc(math.sqrt(x / 2))
    if k == 2:
        return math.exp(-x / 2)
    # Regularized upper incomplete gamma Q(k/2, x/2) by series / continued fraction (Numerical Recipes).
    a, y = k / 2, x / 2
    gln = math.lgamma(a)
    if y < a + 1:
        term = total = 1 / a
        ap = a
        for _ in range(1000):
            ap += 1
            term *= y / ap
            total += term
            if abs(term) < abs(total) * 1e-15:
                break
        return max(0.0, 1 - total * math.exp(-y + a * math.log(y) - gln))
    b = y + 1 - a
    c = 1 / 1e-300
    d = 1 / b
    h = d
    for i in range(1, 1000):
        an = -i * (i - a)
        b += 2
        d = an * d + b
        d = 1e-300 if abs(d) < 1e-300 else d
        c = b + an / c
        c = 1e-300 if abs(c) < 1e-300 else c
        d = 1 / d
        delta = d * c
        h *= delta
        if abs(delta - 1) < 1e-15:
            break
    return min(1.0, math.exp(-y + a * math.log(y) - gln) * h)


def srm_p_value(visitors: list[int], weights: list[float] | None = None) -> float:
    weights = weights or [1.0] * len(visitors)
    total, wsum = sum(visitors), sum(weights)
    chi = sum((v - total * w / wsum) ** 2 / (total * w / wsum) for v, w in zip(visitors, weights))
    return chi2_sf(chi, len(visitors) - 1)


def sample_size(p1: float, p2: float, alpha: float, power: float) -> int:
    """Visitors per variant to detect p1 -> p2 with a two-sided test at level alpha and the given power."""
    za = N.inv_cdf(1 - alpha / 2)
    zb = N.inv_cdf(power)
    pbar = (p1 + p2) / 2
    num = (za * math.sqrt(2 * pbar * (1 - pbar)) + zb * math.sqrt(p1 * (1 - p1) + p2 * (1 - p2))) ** 2
    return math.ceil(num / (p2 - p1) ** 2)


# --- input -------------------------------------------------------------------------------------

def _int(v, what: str, lo: int = 0) -> int:
    if isinstance(v, bool):
        raise InputError(f"{what} must be a whole number")
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    if isinstance(v, str) and v.strip().replace(",", "").isdigit():
        v = int(v.strip().replace(",", ""))
    if not isinstance(v, int) or v < lo:
        raise InputError(f"{what} must be a whole number of at least {lo}")
    return v


def _number(v, what: str, lo: float, hi: float) -> float:
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or not lo <= v <= hi:
        raise ValueError(f"{what} must be a number from {lo:g} to {hi:g}")
    return float(v)


def normalize_input(raw: dict | None) -> dict:
    """Whole-run options. Raises ValueError for input that no row can be built from."""
    raw = dict(raw or {})
    unknown = set(raw) - set(DEFAULTS)
    if unknown:
        raise ValueError(f"unknown input field(s): {', '.join(sorted(unknown))}")
    opts = {**DEFAULTS, **{k: v for k, v in raw.items() if v is not None}}

    if opts["mode"] not in MODES:
        raise ValueError(f"mode must be one of {', '.join(MODES)}")
    if opts["correction"] not in CORRECTIONS:
        raise ValueError(f"correction must be one of {', '.join(CORRECTIONS)}")
    opts["confidenceLevel"] = _number(opts["confidenceLevel"], "confidenceLevel", 50, 99.99)
    opts["power"] = _number(opts["power"], "power", 50, 99.99)
    mr = opts["maxResults"]
    if isinstance(mr, bool) or not isinstance(mr, int) or not 1 <= mr <= MAX_TESTS:
        raise ValueError(f"maxResults must be a whole number from 1 to {MAX_TESTS}")

    if opts["mode"] == "analyze":
        tests = opts["tests"]
        if isinstance(tests, dict):
            tests = [tests]
        if not isinstance(tests, list):
            raise ValueError("tests must be a list of objects, each with a variants list")
        if not isinstance(opts["variants"], list):
            raise ValueError("variants must be a list of {name, visitors, conversions}")
        if opts["variants"]:
            tests = [{"name": "Test 1", "variants": opts["variants"]}] + list(tests)
        if not tests:
            raise ValueError("give at least one test in 'tests', or its variants in 'variants'")
        if len(tests) > MAX_TESTS:
            raise ValueError(f"at most {MAX_TESTS:,} tests per run")
        opts["tests"] = tests
    else:
        if opts["baselineRatePercent"] is None:
            raise ValueError("sampleSize mode needs baselineRatePercent, e.g. 3.5 for a 3.5% conversion rate")
        opts["baselineRatePercent"] = _number(opts["baselineRatePercent"], "baselineRatePercent", 0.0001, 99.9999)
        mdes = opts["minimumDetectableEffects"]
        if isinstance(mdes, (int, float)) and not isinstance(mdes, bool):
            mdes = [mdes]
        if not isinstance(mdes, list) or not mdes or len(mdes) > 1000:
            raise ValueError("minimumDetectableEffects must be a list of 1 to 1000 relative lifts in %, e.g. [5, 10]")
        opts["minimumDetectableEffects"] = mdes
        vc = opts["variantCount"]
        if isinstance(vc, bool) or not isinstance(vc, int) or not 2 <= vc <= MAX_VARIANTS:
            raise ValueError(f"variantCount must be a whole number from 2 to {MAX_VARIANTS} (control included)")
        dv = opts["dailyVisitors"]
        if dv is not None and (isinstance(dv, bool) or not isinstance(dv, (int, float)) or dv <= 0):
            raise ValueError("dailyVisitors must be a positive number")
    return opts


def read_test(item, index: int) -> tuple[str, list[dict], list[float] | None]:
    if not isinstance(item, dict):
        raise InputError("each test must be an object with a variants list")
    extra = set(item) - {"name", "variants", "expectedSplit"}
    if extra:
        raise InputError(f"unknown field(s) in test: {', '.join(sorted(extra))}")
    variants = item.get("variants")
    if not isinstance(variants, list) or len(variants) < 2:
        raise InputError("a test needs at least 2 variants: the control first, then one or more variants")
    if len(variants) > MAX_VARIANTS:
        raise InputError(f"at most {MAX_VARIANTS} variants per test")
    out = []
    for i, v in enumerate(variants):
        label = "control" if i == 0 else f"variant {i}"
        if not isinstance(v, dict):
            raise InputError(f"{label} must be an object with visitors and conversions")
        bad = set(v) - {"name", "visitors", "conversions"}
        if bad:
            raise InputError(f"{label}: unknown field(s) {', '.join(sorted(bad))}")
        n = _int(v.get("visitors"), f"{label} visitors", 1)
        c = _int(v.get("conversions"), f"{label} conversions", 0)
        if c > n:
            raise InputError(f"{label} has more conversions ({c}) than visitors ({n})")
        name = v.get("name")
        name = str(name).strip() if name not in (None, "") else ("Control" if i == 0 else f"Variant {chr(65 + i)}")
        out.append({"name": name, "n": n, "c": c})
    split = item.get("expectedSplit")
    if split is not None:
        if (not isinstance(split, list) or len(split) != len(out)
                or not all(isinstance(w, (int, float)) and not isinstance(w, bool) and w > 0 for w in split)):
            raise InputError("expectedSplit must list one positive weight per variant, e.g. [50, 50]")
        split = [float(w) for w in split]
    return (str(item.get("name") or f"Test {index}")), out, split


# --- rows --------------------------------------------------------------------------------------

def analyze_test(name: str, variants: list[dict], split: list[float] | None, opts: dict) -> list[dict]:
    comparisons = len(variants) - 1
    alpha = 1 - opts["confidenceLevel"] / 100
    if opts["correction"] == "bonferroni" and comparisons > 1:
        alpha /= comparisons
    srm_p = srm_p_value([v["n"] for v in variants], split)
    srm = srm_p < SRM_THRESHOLD
    ctrl = variants[0]
    p_a = ctrl["c"] / ctrl["n"]
    rows = []
    for v in variants[1:]:
        p_b = v["c"] / v["n"]
        z, p = z_test(ctrl["n"], ctrl["c"], v["n"], v["c"])
        lo, hi = diff_interval(ctrl["n"], ctrl["c"], v["n"], v["c"], alpha)
        sig = p < alpha
        notes = []
        if srm:
            notes.append(f"Sample-ratio mismatch: visitors are not split as planned (p = {srm_p:.2g}). "
                         "Check assignment and tracking before trusting the result.")
        small = min(ctrl["c"], ctrl["n"] - ctrl["c"], v["c"], v["n"] - v["c"])
        if small < 5:
            notes.append("Fewer than 5 conversions or non-conversions in a group; the normal approximation is rough.")
        if opts["correction"] == "bonferroni" and comparisons > 1:
            notes.append(f"Bonferroni: {comparisons} comparisons, so each is tested at {alpha:.4g}.")
        rows.append(_row(
            rowType="comparison", status="ok", testName=name,
            controlName=ctrl["name"], variantName=v["name"],
            controlVisitors=ctrl["n"], controlConversions=ctrl["c"], controlRatePercent=_r(p_a * 100),
            variantVisitors=v["n"], variantConversions=v["c"], variantRatePercent=_r(p_b * 100),
            absoluteDifferencePp=_r((p_b - p_a) * 100),
            relativeLiftPercent=_r((p_b - p_a) / p_a * 100) if p_a else None,
            differenceCiLowPp=_r(lo * 100), differenceCiHighPp=_r(hi * 100),
            relativeLiftCiLowPercent=_r(lo / p_a * 100) if p_a else None,
            relativeLiftCiHighPercent=_r(hi / p_a * 100) if p_a else None,
            zScore=_r(z), pValue=_r(p, 6), significanceLevel=_r(alpha, 6), significant=sig,
            winner=("variant" if p_b > p_a else "control") if sig else "none yet",
            probabilityToBeatControlPercent=_r(prob_beat(ctrl["n"], ctrl["c"], v["n"], v["c"]) * 100, 2),
            srmPValue=_r(srm_p, 6), srmWarning=srm,
            confidenceLevel=opts["confidenceLevel"], correction=opts["correction"],
            note=" ".join(notes) or None,
        ))
    return rows


def plan_rows(opts: dict) -> list[dict]:
    p1 = opts["baselineRatePercent"] / 100
    k = opts["variantCount"]
    alpha = 1 - opts["confidenceLevel"] / 100
    corrected = opts["correction"] == "bonferroni" and k > 2
    if corrected:
        alpha /= k - 1
    rows = []
    for mde in opts["minimumDetectableEffects"][: opts["maxResults"]]:
        name = f"{mde:+g}% relative" if isinstance(mde, (int, float)) and not isinstance(mde, bool) else str(mde)
        if isinstance(mde, bool) or not isinstance(mde, (int, float)) or not math.isfinite(mde) or mde == 0:
            rows.append(error_row(name, f"minimum detectable effect must be a non-zero number, got {mde!r}",
                                  "sampleSize"))
            continue
        p2 = p1 * (1 + mde / 100)
        if not 0 < p2 < 1:
            rows.append(error_row(name, f"a {mde}% lift on {opts['baselineRatePercent']}% gives a rate outside "
                                        "0-100%", "sampleSize"))
            continue
        n = sample_size(p1, p2, alpha, opts["power"] / 100)
        total = n * k
        days = math.ceil(total / opts["dailyVisitors"]) if opts["dailyVisitors"] else None
        note = f"Bonferroni: {k - 1} comparisons, each tested at {alpha:.4g}." if corrected else None
        rows.append(_row(
            rowType="sampleSize", status="ok", testName=name,
            baselineRatePercent=opts["baselineRatePercent"], minimumDetectableEffectPercent=mde,
            targetRatePercent=_r(p2 * 100), powerPercent=opts["power"], variantCount=k,
            visitorsPerVariant=n, totalVisitors=total, daysNeeded=days,
            significanceLevel=_r(alpha, 6), confidenceLevel=opts["confidenceLevel"], correction=opts["correction"],
            note=note,
        ))
    return rows


def build_rows(opts: dict) -> list[dict]:
    if opts["mode"] == "sampleSize":
        return plan_rows(opts)
    rows: list[dict] = []
    for i, item in enumerate(opts["tests"], start=1):
        if len(rows) >= opts["maxResults"]:
            break
        fallback = item.get("name") if isinstance(item, dict) and item.get("name") else f"Test {i}"
        try:
            name, variants, split = read_test(item, i)
        except InputError as e:
            rows.append(error_row(str(fallback), str(e)))
            continue
        rows.extend(analyze_test(name, variants, split, opts))
    return rows[: opts["maxResults"]]
