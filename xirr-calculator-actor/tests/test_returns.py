"""Offline tests for the XIRR, IRR & NPV Calculator logic (no Apify, no network).

Run:  python3 -m pytest xirr-calculator-actor/tests   or   python3 xirr-calculator-actor/tests/test_returns.py
Expected values are the worked examples in Microsoft's Excel help for XIRR, XNPV, IRR and NPV.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from src.returns import (  # noqa: E402
    DEFAULTS, ROW_FIELDS, build_rows, normalize_input, present_value, solve_rate,
)

EXCEL_XIRR = [
    {"date": "2008-01-01", "amount": -10000},
    {"date": "2008-03-01", "amount": 2750},
    {"date": "2008-10-30", "amount": 4250},
    {"date": "2009-02-15", "amount": 3250},
    {"date": "2009-04-01", "amount": 2750},
]


def run(*investments, **kw):
    return build_rows(normalize_input({"investments": list(investments), **kw}))


def close(a, b, tol=1e-3):
    return a is not None and abs(a - b) <= tol


def test_schemas_parse_and_match_code():
    for p in (ROOT / ".actor").glob("*.json"):
        json.loads(p.read_text(encoding="utf-8"))
    schema = json.loads((ROOT / ".actor/input_schema.json").read_text(encoding="utf-8"))
    for name, prop in schema["properties"].items():
        assert name in DEFAULTS, name
        assert prop.get("description"), name
        if "default" in prop:
            assert prop["default"] == DEFAULTS[name], name
    rows = build_rows(normalize_input({"investments": schema["properties"]["investments"]["prefill"]}))
    assert all(r["status"] == "ok" and r["irrAnnualPercent"] is not None for r in rows)
    ds = json.loads((ROOT / ".actor/dataset_schema.json").read_text(encoding="utf-8"))
    assert set(ds["fields"]["properties"]) == {"index", *ROW_FIELDS}


def test_excel_xirr_example():
    [r] = run({"name": "x", "cashflows": EXCEL_XIRR})
    assert r["status"] == "ok" and r["dated"] is True
    assert close(r["xirrPercent"], 37.3363)  # Excel: 0.373362535
    assert r["irrAnnualPercent"] == r["xirrPercent"] and r["irrPerPeriodPercent"] is None
    assert r["totalInvested"] == 10000 and r["totalReturned"] == 13000 and r["moic"] == 1.3
    assert r["firstDate"] == "2008-01-01" and r["lastDate"] == "2009-04-01"
    assert r["paybackDate"] == "2009-02-15"


def test_excel_xnpv_example():
    [r] = run({"cashflows": EXCEL_XIRR}, discountRatePercent=9)
    assert close(r["npv"], 2086.65, 0.01)  # Excel XNPV example: 2086.65


def test_unsorted_dates_are_sorted():
    [r] = run({"cashflows": list(reversed(EXCEL_XIRR))})
    assert close(r["xirrPercent"], 37.3363)


def test_excel_irr_examples():
    [a, b] = run({"cashflows": [-70000, 12000, 15000, 18000, 21000]},
                 {"cashflows": [-70000, 12000, 15000, 18000, 21000, 26000]})
    assert close(a["irrPerPeriodPercent"], -2.1245, 1e-3)  # Excel: -2.1%
    assert close(b["irrPerPeriodPercent"], 8.6631, 1e-3)  # Excel: 8.66%
    assert a["paybackYears"] is None and b["paybackYears"] == 5


def test_npv_first_flow_at_time_zero():
    [r] = run({"cashflows": [-10000, 3000, 4200, 6800]}, discountRatePercent=10)
    # Excel's NPV discounts the first value too and gives 1188.44; at time 0 that is 1188.44 * 1.1.
    assert close(r["npv"], 1307.29, 0.01)


def test_monthly_irr_is_annualized():
    flows = [-1000] + [100] * 12
    [r] = run({"cashflows": flows}, periodsPerYear=12)
    monthly = r["irrPerPeriodPercent"] / 100
    assert close(r["irrAnnualPercent"], ((1 + monthly) ** 12 - 1) * 100, 1e-2)
    assert r["years"] == 1 and r["periodsPerYear"] == 12


def test_solution_really_zeroes_npv():
    amounts = [-5000, 1200, -300, 2500, 3100]
    times = [0, 0.5, 1.2, 2.0, 3.7]
    rate, n = solve_rate(amounts, times)
    assert rate is not None and abs(present_value(rate, amounts, times)) < 1e-6


def test_multiple_irr_flagged():
    [r] = run({"cashflows": [-100, 230, -132]})  # roots at 10% and 20%
    assert r["multipleIrrPossible"] is True and r["signChanges"] == 2
    assert close(r["irrPerPeriodPercent"], 10.0) and "more than one IRR" in r["note"]


def test_no_irr_without_both_signs():
    [r] = run({"cashflows": [100, 200]})
    assert r["status"] == "ok" and r["irrAnnualPercent"] is None and "negative" in r["note"]
    assert r["moic"] is None


def test_same_day_flows():
    [r] = run({"cashflows": [{"date": "2024-01-01", "amount": -5}, {"date": "2024-01-01", "amount": 6}]})
    assert r["xirrPercent"] is None and "same date" in r["note"]


def test_csv_input_with_header_and_accounting_negatives():
    csv_text = "name,date,amount\nFund A,2021-01-01,\"(1,000)\"\nFund A,2022-01-01,1100\nFund B,2021-01-01,-500\n" \
               "Fund B,2023-01-01,605\n"
    rows = build_rows(normalize_input({"cashflowsCsv": csv_text}))
    assert [r["name"] for r in rows] == ["Fund A", "Fund B"]
    assert close(rows[0]["xirrPercent"], 10.0, 1e-2)
    assert close(rows[1]["xirrPercent"], 10.0, 1e-2)
    [one] = build_rows(normalize_input({"cashflowsCsv": "2021-01-01,-100\n2022-01-01,110"}))
    assert one["name"] == "Investment 1" and close(one["xirrPercent"], 10.0, 1e-2)


def test_per_investment_overrides():
    [r] = run({"cashflows": [-100, 110], "discountRatePercent": None})
    assert r["npv"] is None
    [r] = run({"cashflows": [-100, 110], "discountRatePercent": 5, "periodsPerYear": 4})
    assert r["discountRatePercent"] == 5 and r["periodsPerYear"] == 4


def test_bad_investments_become_error_rows():
    rows = run(
        {"name": "one flow", "cashflows": [5]},
        {"name": "mixed", "cashflows": [{"date": "2024-01-01", "amount": -1}, 2]},
        {"name": "bad date", "cashflows": [{"date": "01/02/2024", "amount": -1}, {"date": "2024-05-01", "amount": 2}]},
        {"name": "text", "cashflows": [-1, "lots"]},
        {"name": "extra", "cashflows": [-1, 2], "foo": 1},
        "not an object",
        {"name": "fine", "cashflows": [-1, 2]},
    )
    assert [r["status"] for r in rows] == ["error"] * 6 + ["ok"]
    for r in rows[:6]:
        assert r["error"] and set(r) == {"index", *ROW_FIELDS}
    assert rows[0]["name"] == "one flow" and rows[5]["name"] == "Investment 6"


def test_max_results():
    rows = run(*[{"cashflows": [-1, 2]}] * 5, maxResults=2)
    assert [r["index"] for r in rows] == [1, 2]


def test_bad_whole_input():
    for bad in ({}, {"investments": []}, {"investments": "x"}, {"foo": 1},
                {"investments": [[-1, 2]], "periodsPerYear": 3},
                {"investments": [[-1, 2]], "discountRatePercent": "ten"},
                {"investments": [[-1, 2]], "maxResults": 0},
                {"cashflowsCsv": "a,b,c,d"}):
        try:
            normalize_input(bad)
        except ValueError:
            continue
        raise AssertionError(f"accepted {bad}")


if __name__ == "__main__":
    fns = [v for k, v in dict(globals()).items() if k.startswith("test_")]
    for f in fns:
        f()
    print(f"{len(fns)} passed")
