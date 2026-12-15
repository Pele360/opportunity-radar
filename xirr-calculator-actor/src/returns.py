"""Investment return maths: XIRR, IRR, XNPV, NPV, MOIC and payback. Pure Python, no network.

Conventions (the same as Excel and Google Sheets):
- XIRR / XNPV discount each cash flow by (1 + rate) ** (days since the first cash flow / 365).
- IRR / NPV on an undated list treat the first amount as time 0 and each later amount as one period later.
  (Excel's NPV() instead discounts the first amount too; this module does not.)
- Money paid in is negative, money received is positive.

Everything is deterministic so it can be tested offline and gives the same result on every run.
"""
from __future__ import annotations

import csv
import datetime as dt
import io
import math

MAX_INVESTMENTS = 10_000
MAX_CASHFLOWS = 10_000
PERIODS = (1, 2, 4, 12, 52, 365)

DEFAULTS: dict = {
    "investments": [],
    "cashflowsCsv": "",
    "discountRatePercent": 10,
    "periodsPerYear": 1,
    "maxResults": 1000,
}

# Rates are searched between -99.99% and +1,000,000% per year (or per period).
RATE_LOW = -0.9999
RATE_GRID = (
    [-0.9999, -0.999, -0.99, -0.95, -0.9, -0.8, -0.7, -0.6, -0.5, -0.4, -0.3, -0.2, -0.15, -0.1, -0.05, -0.02, 0.0]
    + [0.02, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0, 5.0, 10.0, 20.0, 50.0, 100.0,
       1000.0, 10000.0]
)
GUESS = 0.1  # like Excel, prefer the root nearest 10% when there are several


class InputError(ValueError):
    """A problem with one investment; reported on its own row, the others still run."""


# --- maths -------------------------------------------------------------------------------------

def present_value(rate: float, amounts: list[float], times: list[float]) -> float:
    """Sum of amount / (1 + rate) ** time. Times are in years (dated) or periods (undated)."""
    base = 1.0 + rate
    if base <= 0:
        raise ValueError("rate must be above -100%")
    total = 0.0
    for a, t in zip(amounts, times):
        total += a / base ** t
    return total


def _safe_pv(rate: float, amounts: list[float], times: list[float]) -> float | None:
    try:
        v = present_value(rate, amounts, times)
    except (OverflowError, ZeroDivisionError, ValueError):
        return None
    return v if math.isfinite(v) else None


def _bisect(lo: float, hi: float, amounts: list[float], times: list[float]) -> float:
    f_lo = present_value(lo, amounts, times)
    for _ in range(300):
        mid = (lo + hi) / 2
        f_mid = present_value(mid, amounts, times)
        if f_mid == 0 or (hi - lo) < 1e-14 * max(1.0, abs(mid)):
            return mid
        if (f_mid > 0) == (f_lo > 0):
            lo, f_lo = mid, f_mid
        else:
            hi = mid
    return (lo + hi) / 2


def solve_rate(amounts: list[float], times: list[float]) -> tuple[float | None, int]:
    """Rate where the present value is zero, and how many sign changes of the PV curve were found.

    Returns (None, 0) when no rate in the search range works.
    """
    points = [(r, _safe_pv(r, amounts, times)) for r in RATE_GRID]
    points = [(r, v) for r, v in points if v is not None]
    roots: list[float] = []
    for (r0, v0), (r1, v1) in zip(points, points[1:]):
        if v0 == 0:
            roots.append(r0)
        elif (v0 > 0) != (v1 > 0) and v1 != 0:
            roots.append(_bisect(r0, r1, amounts, times))
    if points and points[-1][1] == 0:
        roots.append(points[-1][0])
    if not roots:
        return None, 0
    best = min(roots, key=lambda r: abs(r - GUESS))
    return best, len(roots)


def sign_changes(amounts: list[float]) -> int:
    signs = [a > 0 for a in amounts if a != 0]
    return sum(1 for a, b in zip(signs, signs[1:]) if a != b)


# --- input -------------------------------------------------------------------------------------

def _num(v, what: str) -> float:
    if isinstance(v, bool):
        raise InputError(f"{what} must be a number")
    if isinstance(v, (int, float)):
        x = float(v)
    elif isinstance(v, str):
        s = v.strip().replace(",", "").replace(" ", "")
        neg = s.startswith("(") and s.endswith(")")  # accounting style (1,000) = -1000
        s = s.strip("()").lstrip("$€£¥")
        try:
            x = float(s)
        except ValueError:
            raise InputError(f"{what} is not a number: {v!r}") from None
        if neg:
            x = -abs(x)
    else:
        raise InputError(f"{what} must be a number")
    if not math.isfinite(x):
        raise InputError(f"{what} must be a finite number")
    return x


def _date(v, what: str) -> dt.date:
    if isinstance(v, str):
        s = v.strip()[:10]
        for fmt in ("%Y-%m-%d", "%Y/%m/%d", "%Y.%m.%d"):
            try:
                return dt.datetime.strptime(s, fmt).date()
            except ValueError:
                pass
    raise InputError(f"{what} must be a date as YYYY-MM-DD, got {v!r}")


def parse_csv(text: str) -> list[dict]:
    """Rows of `name,date,amount` or `date,amount` (one investment). A header row is optional."""
    groups: dict[str, list] = {}
    order: list[str] = []
    reader = csv.reader(io.StringIO(text.strip()))
    for n, row in enumerate(reader, start=1):
        cells = [c.strip() for c in row]
        if not any(cells):
            continue
        if len(cells) == 2:
            name, date, amount = "Investment 1", cells[0], cells[1]
        elif len(cells) == 3:
            name, date, amount = cells
        else:
            raise ValueError(f"cashflowsCsv line {n} needs 2 or 3 columns (name,date,amount), got {len(cells)}")
        if n == 1 and amount.lower() in ("amount", "value", "cashflow", "cash flow"):
            continue  # header
        if name not in groups:
            groups[name] = []
            order.append(name)
        groups[name].append({"date": date, "amount": amount})
    return [{"name": k, "cashflows": groups[k]} for k in order]


def normalize_input(raw: dict | None) -> dict:
    """Whole-run options. Raises ValueError for input that no row can be built from."""
    raw = dict(raw or {})
    unknown = set(raw) - set(DEFAULTS)
    if unknown:
        raise ValueError(f"unknown input field(s): {', '.join(sorted(unknown))}")
    opts = {**DEFAULTS, **{k: v for k, v in raw.items() if v is not None}}

    inv = opts["investments"]
    if isinstance(inv, dict):
        inv = [inv]
    if not isinstance(inv, list):
        raise ValueError("investments must be a list of objects, each with a cashflows list")
    if not isinstance(opts["cashflowsCsv"], str):
        raise ValueError("cashflowsCsv must be text")
    inv = list(inv) + (parse_csv(opts["cashflowsCsv"]) if opts["cashflowsCsv"].strip() else [])
    if not inv:
        raise ValueError("give at least one investment in 'investments' or 'cashflowsCsv'")
    if len(inv) > MAX_INVESTMENTS:
        raise ValueError(f"at most {MAX_INVESTMENTS:,} investments per run")
    opts["investments"] = inv

    rate = opts["discountRatePercent"]
    if rate == "":
        rate = None
    if rate is not None:
        if isinstance(rate, bool) or not isinstance(rate, (int, float)) or not -99.99 <= rate <= 10_000:
            raise ValueError("discountRatePercent must be a number from -99.99 to 10000, e.g. 8 for 8%")
    opts["discountRatePercent"] = rate

    ppy = opts["periodsPerYear"]
    if isinstance(ppy, bool) or ppy not in PERIODS:
        raise ValueError(f"periodsPerYear must be one of {', '.join(map(str, PERIODS))}")
    mr = opts["maxResults"]
    if isinstance(mr, bool) or not isinstance(mr, int) or not 1 <= mr <= MAX_INVESTMENTS:
        raise ValueError(f"maxResults must be a whole number from 1 to {MAX_INVESTMENTS}")
    return opts


def read_investment(item, index: int) -> dict:
    """One investment as {name, dated, dates, amounts, rate, ppy}. Raises InputError."""
    if isinstance(item, list):
        item = {"cashflows": item}
    if not isinstance(item, dict):
        raise InputError("each investment must be an object with a cashflows list")
    extra = set(item) - {"name", "cashflows", "discountRatePercent", "periodsPerYear"}
    if extra:
        raise InputError(f"unknown field(s) in investment: {', '.join(sorted(extra))}")
    name = item.get("name")
    name = str(name).strip() if name not in (None, "") else f"Investment {index}"
    flows = item.get("cashflows")
    if not isinstance(flows, list) or not flows:
        raise InputError("cashflows must be a non-empty list")
    if len(flows) > MAX_CASHFLOWS:
        raise InputError(f"at most {MAX_CASHFLOWS:,} cash flows per investment")
    if len(flows) < 2:
        raise InputError("need at least 2 cash flows")

    dated = all(isinstance(f, dict) and f.get("date") not in (None, "") for f in flows)
    undated = all(not (isinstance(f, dict) and f.get("date") not in (None, "")) for f in flows)
    if not (dated or undated):
        raise InputError("give a date for every cash flow, or for none of them")

    amounts: list[float] = []
    dates: list[dt.date] = []
    for i, f in enumerate(flows, start=1):
        if isinstance(f, dict):
            bad = set(f) - {"date", "amount"}
            if bad:
                raise InputError(f"cash flow {i}: unknown field(s) {', '.join(sorted(bad))}")
            if "amount" not in f:
                raise InputError(f"cash flow {i} has no amount")
            amounts.append(_num(f["amount"], f"cash flow {i} amount"))
            if dated:
                dates.append(_date(f["date"], f"cash flow {i} date"))
        else:
            amounts.append(_num(f, f"cash flow {i}"))

    if dated:
        pairs = sorted(zip(dates, amounts), key=lambda p: p[0])  # stable: same-day order kept
        dates = [p[0] for p in pairs]
        amounts = [p[1] for p in pairs]

    rate = item.get("discountRatePercent", "inherit")
    if rate != "inherit" and rate is not None:
        if isinstance(rate, bool) or not isinstance(rate, (int, float)) or not -99.99 <= rate <= 10_000:
            raise InputError("discountRatePercent must be a number from -99.99 to 10000")
    ppy = item.get("periodsPerYear", "inherit")
    if ppy != "inherit" and ppy not in PERIODS:
        raise InputError(f"periodsPerYear must be one of {', '.join(map(str, PERIODS))}")
    return {"name": name, "dated": dated, "dates": dates, "amounts": amounts, "rate": rate, "ppy": ppy}


# --- rows --------------------------------------------------------------------------------------

def _r(x: float | None, nd: int = 4) -> float | None:
    if x is None or not math.isfinite(x):
        return None
    return round(float(x), nd) + 0.0  # + 0.0 turns -0.0 into 0.0


def _pct(rate: float | None) -> float | None:
    return None if rate is None else _r(rate * 100, 4)


def analyze(inv: dict, default_rate: float | None, default_ppy: int) -> dict:
    amounts, dates, dated = inv["amounts"], inv["dates"], inv["dated"]
    rate_pct = default_rate if inv["rate"] == "inherit" else inv["rate"]
    ppy = default_ppy if inv["ppy"] == "inherit" else inv["ppy"]

    invested = -sum(a for a in amounts if a < 0)
    returned = sum(a for a in amounts if a > 0)
    if dated:
        times = [(d - dates[0]).days / 365.0 for d in dates]
        years = times[-1]
    else:
        times = [float(i) for i in range(len(amounts))]
        years = (len(amounts) - 1) / ppy

    notes: list[str] = []
    changes = sign_changes(amounts)
    rate = None
    roots = 0
    if invested == 0 or returned == 0:
        notes.append("IRR needs at least one negative (money in) and one positive (money out) cash flow.")
    elif dated and years == 0:
        notes.append("All cash flows are on the same date, so there is no rate of return.")
    else:
        rate, roots = solve_rate(amounts, times)
        if rate is None:
            notes.append("No rate between -99.99% and +1,000,000% makes the NPV zero.")
    if changes > 1:
        notes.append(f"The cash flows change sign {changes} times, so more than one IRR is possible"
                     + (f" ({roots} found; the one nearest 10% is shown)." if roots > 1 else "."))

    # Cumulative cash: payback is when the running total first gets back to zero or above.
    running, payback_idx, was_negative = 0.0, None, False
    for i, a in enumerate(amounts):
        running += a
        if running < 0:
            was_negative = True
        elif was_negative and payback_idx is None:
            payback_idx = i

    row = {
        "name": inv["name"],
        "status": "ok",
        "error": None,
        "dated": dated,
        "cashflowCount": len(amounts),
        "firstDate": dates[0].isoformat() if dated else None,
        "lastDate": dates[-1].isoformat() if dated else None,
        "periodsPerYear": None if dated else ppy,
        "years": _r(years, 4),
        "totalInvested": _r(invested, 2),
        "totalReturned": _r(returned, 2),
        "netCashflow": _r(returned - invested, 2),
        "moic": _r(returned / invested, 4) if invested else None,
        "xirrPercent": _pct(rate) if dated else None,
        "irrPerPeriodPercent": None if dated else _pct(rate),
        "irrAnnualPercent": None,
        "discountRatePercent": rate_pct,
        "npv": None,
        "paybackDate": None,
        "paybackYears": None,
        "signChanges": changes,
        "multipleIrrPossible": changes > 1,
        "note": " ".join(notes) or None,
    }
    if rate is not None:
        if dated:
            row["irrAnnualPercent"] = row["xirrPercent"]
        else:
            try:
                row["irrAnnualPercent"] = _pct((1 + rate) ** ppy - 1)
            except OverflowError:
                row["irrAnnualPercent"] = None
    if rate_pct is not None:
        r = rate_pct / 100
        if not dated and ppy != 1:
            r = (1 + r) ** (1 / ppy) - 1  # annual discount rate -> per period
        row["npv"] = _r(_safe_pv(r, amounts, times), 2)
    if payback_idx is not None:
        row["paybackYears"] = _r(times[payback_idx] if dated else payback_idx / ppy, 4)
        if dated:
            row["paybackDate"] = dates[payback_idx].isoformat()
    return row


ROW_FIELDS = (
    "name", "status", "error", "dated", "cashflowCount", "firstDate", "lastDate", "periodsPerYear", "years",
    "totalInvested", "totalReturned", "netCashflow", "moic", "xirrPercent", "irrPerPeriodPercent",
    "irrAnnualPercent", "discountRatePercent", "npv", "paybackDate", "paybackYears", "signChanges",
    "multipleIrrPossible", "note",
)


def error_row(name: str, message: str) -> dict:
    """Same fields as a result row, so tables and spreadsheets line up; everything but the error is null."""
    return {**dict.fromkeys(ROW_FIELDS), "name": name, "status": "error", "error": message}


def build_rows(opts: dict) -> list[dict]:
    rows = []
    for i, item in enumerate(opts["investments"][: opts["maxResults"]], start=1):
        fallback = item.get("name") if isinstance(item, dict) and item.get("name") else f"Investment {i}"
        try:
            inv = read_investment(item, i)
        except InputError as e:
            rows.append({"index": i, **error_row(str(fallback), str(e))})
            continue
        rows.append({"index": i, **analyze(inv, opts["discountRatePercent"], opts["periodsPerYear"])})
    return rows
