import io
import json
import math
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from bot import forecast_math as fm  # noqa: E402
from bot import prompts  # noqa: E402
from bot.metaculus import MetaculusClient, already_forecasted  # noqa: E402
from bot.runner import forecast_question, run  # noqa: E402

LINEAR_OPEN = {"range_min": 0, "range_max": 100, "zero_point": None, "open_lower_bound": True, "open_upper_bound": True}
LINEAR_CLOSED = {"range_min": 0, "range_max": 100, "zero_point": None, "open_lower_bound": False, "open_upper_bound": False}
LOG_OPEN = {"range_min": 1, "range_max": 10000, "zero_point": 0, "open_lower_bound": False, "open_upper_bound": True}


class Parsing(unittest.TestCase):
    def test_binary_last_match(self):
        self.assertAlmostEqual(fm.parse_binary("draft Probability: 80%\n...final\nProbability: 35%"), 0.35)

    def test_binary_decimal_and_missing(self):
        self.assertAlmostEqual(fm.parse_binary("Probability = 12.5 %"), 0.125)
        self.assertIsNone(fm.parse_binary("I think it's likely"))
        self.assertIsNone(fm.parse_binary("Probability: 150%"))

    def test_mc(self):
        t = "reasoning\n- Yes: 30%\n- No: 50%\n- Maybe later: 20%"
        d = fm.parse_multiple_choice(t, ["Yes", "No", "Maybe later"])
        self.assertAlmostEqual(sum(d.values()), 1.0)
        self.assertAlmostEqual(d["No"], 0.5)

    def test_mc_missing_option(self):
        self.assertIsNone(fm.parse_multiple_choice("Yes: 30%\nNo: 70%", ["Yes", "No", "Other"]))

    def test_mc_renormalises(self):
        d = fm.parse_multiple_choice("A: 30%\nB: 30%", ["A", "B"])
        self.assertAlmostEqual(d["A"], 0.5)

    def test_percentiles(self):
        t = "Percentile 10: 1,200\nPercentile 50: 2000\nPercentile 90: 3.5e3"
        self.assertEqual(fm.parse_percentiles(t), {10: 1200.0, 50: 2000.0, 90: 3500.0})

    def test_percentiles_reject_decreasing(self):
        self.assertIsNone(fm.parse_percentiles("Percentile 10: 5\nPercentile 50: 3\nPercentile 90: 9"))

    def test_percentiles_negative(self):
        self.assertEqual(fm.parse_percentiles("Percentile 10: -5\nPercentile 50: -1\nPercentile 90: 2")[10], -5.0)


class Aggregation(unittest.TestCase):
    def test_binary_median_and_clip(self):
        self.assertAlmostEqual(fm.aggregate_binary([0.2, None, 0.4, 0.9]), 0.4)
        self.assertEqual(fm.aggregate_binary([0.0, 0.0]), fm.P_MIN)
        self.assertEqual(fm.aggregate_binary([1.0]), fm.P_MAX)
        with self.assertRaises(ValueError):
            fm.aggregate_binary([None])

    def test_mc_floor_and_sum(self):
        d = fm.aggregate_mc([{"A": 1.0, "B": 0.0}, None], ["A", "B"])
        self.assertGreaterEqual(d["B"], 0.0099)
        self.assertAlmostEqual(sum(d.values()), 1.0, places=12)

    def test_percentile_median(self):
        agg = fm.aggregate_percentiles([{10: 1, 50: 5, 90: 9}, {10: 3, 50: 6, 90: 20}, {10: 2, 50: 4, 90: 10}])
        self.assertEqual(agg, {10: 2, 50: 5, 90: 10})


class Cdf(unittest.TestCase):
    def check(self, pct, scaling, n=201):
        cdf = fm.build_cdf(pct, scaling, n)
        self.assertEqual(len(cdf), n)
        self.assertEqual(fm.validate_cdf(cdf, scaling), [])
        return cdf

    def test_linear_open(self):
        cdf = self.check({10: 20, 50: 50, 90: 80}, LINEAR_OPEN)
        self.assertAlmostEqual(cdf[100], 0.5, delta=0.03)  # median ~ 50 => t = 0.5

    def test_linear_closed(self):
        cdf = self.check({10: 20, 50: 50, 90: 80}, LINEAR_CLOSED)
        self.assertEqual(cdf[0], 0.0)
        self.assertEqual(cdf[-1], 1.0)

    def test_log_scale_median(self):
        cdf = self.check({10: 10, 50: 100, 90: 1000}, LOG_OPEN)
        # 100 on a log axis 1..10000 (zero_point 0) sits at t=0.5
        t = fm._to_unit(100, 1, 10000, 0)
        self.assertAlmostEqual(t, 0.5, places=3)
        self.assertAlmostEqual(cdf[100], 0.5, delta=0.04)

    def test_unit_roundtrip(self):
        for zp in (None, 0, -5):
            for x in (1, 37, 999, 10000):
                t = fm._to_unit(x, 1, 10000, zp)
                self.assertAlmostEqual(fm.from_unit(t, 1, 10000, zp), x, places=6)

    def test_mass_outside_range(self):
        # all percentiles above range: open upper bound must still end <= 0.999
        self.check({10: 150, 50: 200, 90: 300}, LINEAR_OPEN)
        self.check({10: -50, 50: -20, 90: -10}, LINEAR_OPEN)

    def test_point_mass_still_valid(self):
        self.check({10: 50, 50: 50, 90: 50}, LINEAR_CLOSED)
        self.check({10: 50, 50: 50, 90: 50}, LINEAR_OPEN)

    def test_discrete_length(self):
        q = {"scaling": dict(LINEAR_CLOSED, inbound_outcome_count=10)}
        self.assertEqual(fm.cdf_length(q), 11)
        self.check({10: 20, 50: 50, 90: 80}, LINEAR_CLOSED, 11)
        self.assertEqual(fm.cdf_length({"scaling": LINEAR_OPEN}), 201)

    def test_fuzz_always_valid(self):
        import random
        rng = random.Random(7)
        scalings = [LINEAR_OPEN, LINEAR_CLOSED, LOG_OPEN, dict(LOG_OPEN, open_lower_bound=True),
                    {"range_min": -50, "range_max": 50, "zero_point": None, "open_lower_bound": False, "open_upper_bound": True}]
        for i in range(400):
            s = scalings[i % len(scalings)]
            lo, hi = s["range_min"], s["range_max"]
            vals = sorted(rng.uniform(lo - (hi - lo) * 0.3, hi * 1.3) for _ in range(6))
            if s.get("zero_point") is not None:
                vals = [max(v, lo * 0.5 + 1e-9) for v in vals]
            pct = dict(zip([10, 20, 40, 60, 80, 90], vals))
            n = 201 if i % 3 else 11
            cdf = fm.build_cdf(pct, s, n)
            self.assertEqual(fm.validate_cdf(cdf, s), [], (s, pct))

    def test_validator_catches_bad(self):
        bad = [0.0] * 201
        bad[-1] = 1.0
        self.assertTrue(fm.validate_cdf(bad, LINEAR_CLOSED))
        good = [i / 200 for i in range(201)]
        self.assertTrue(fm.validate_cdf(good, LINEAR_OPEN))  # 0 and 1 not allowed on open bounds
        self.assertEqual(fm.validate_cdf(good, LINEAR_CLOSED), [])


class FakeResp(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def fake_opener(pages):
    calls = []

    def opener(req, timeout=0):
        calls.append(req)
        if req.get_method() == "GET":
            return FakeResp(json.dumps(pages.pop(0)).encode())
        return FakeResp(b"{}")

    opener.calls = calls
    return opener


POSTS = {
    "next": None,
    "results": [
        {"id": 11, "title": "Will X happen?", "question": {"id": 101, "type": "binary", "title": "Will X happen?"}},
        {"id": 12, "title": "Which?", "question": {"id": 102, "type": "multiple_choice", "title": "Which?",
                                                    "options": ["A", "B", "C"]}},
        {"id": 13, "title": "How many?", "question": {"id": 103, "type": "numeric", "title": "How many?",
                                                       "scaling": LINEAR_OPEN}},
        {"id": 14, "title": "Group", "group_of_questions": {"questions": [
            {"id": 104, "type": "binary", "title": "Sub 1",
             "my_forecasts": {"latest": {"end_time": None, "forecast_values": [0.6, 0.4]}}},
            {"id": 105, "type": "date", "title": "When?"}]}},
    ],
}


def fake_llm(prompt, **kw):
    if "research brief" in prompt:
        return "Status quo: nothing has changed."
    if "Percentile 10:" in prompt:
        return "thinking...\nPercentile 10: 10\nPercentile 20: 20\nPercentile 40: 40\nPercentile 60: 60\nPercentile 80: 80\nPercentile 90: 90"
    if "Options:" in prompt:
        return "A: 50%\nB: 30%\nC: 20%"
    return "base rate low\nProbability: 22%"


class Client(unittest.TestCase):
    def test_lists_and_expands_groups(self):
        op = fake_opener([POSTS])
        qs = MetaculusClient("tok", opener=op).open_questions("fall-2026")
        self.assertEqual([q["id"] for q in qs], [101, 102, 103, 104, 105])
        self.assertEqual(qs[3]["post_id"], 14)
        req = op.calls[0]
        self.assertIn("tournaments=fall-2026", req.full_url)
        self.assertEqual(req.headers["Authorization"], "Token tok")

    def test_already_forecasted(self):
        self.assertTrue(already_forecasted({"my_forecasts": {"latest": {"end_time": None}}}))
        self.assertFalse(already_forecasted({"my_forecasts": {"latest": {"end_time": "2026-01-01"}}}))
        self.assertFalse(already_forecasted({}))

    def test_dry_run_never_posts(self):
        op = fake_opener([POSTS])
        c = MetaculusClient("tok", dry_run=True, opener=op)
        stats = run("t", live=False, runs=3, max_q=10, refresh=False, complete=fake_llm, client=c)
        self.assertEqual(stats["forecast"], 3)  # binary, mc, numeric
        self.assertEqual(stats["skipped"], 1)  # 104 already forecast
        self.assertEqual(len(stats["errors"]), 1)  # date unsupported
        self.assertEqual([r.get_method() for r in op.calls], ["GET"])  # nothing POSTed
        forecasts = [b for p, b in c.sent if p == "/questions/forecast/"]
        self.assertEqual(forecasts[0], [{"question": 101, "probability_yes": 0.22}])
        self.assertEqual(len(forecasts[2][0]["continuous_cdf"]), 201)
        comments = [b for p, b in c.sent if p == "/comments/create/"]
        self.assertEqual(len(comments), 3)
        self.assertTrue(all(cm["is_private"] and cm["included_forecast"] for cm in comments))
        self.assertIn("percentiles", comments[2]["text"])  # numeric comment shows percentiles, not 201 numbers

    def test_live_posts(self):
        op = fake_opener([POSTS])
        c = MetaculusClient("tok", dry_run=False, opener=op)
        run("t", live=True, runs=1, max_q=1, refresh=False, complete=fake_llm, client=c)
        self.assertEqual([r.get_method() for r in op.calls], ["GET", "POST", "POST"])
        self.assertTrue(op.calls[1].full_url.endswith("/api/questions/forecast/"))

    def test_bad_model_output_is_error_not_crash(self):
        q = {"id": 1, "type": "binary", "title": "x"}
        with self.assertRaises(ValueError):
            forecast_question(q, lambda p, **k: "no number here", runs=2)


class Prompts(unittest.TestCase):
    def test_prompts_contain_format_lines(self):
        q = {"title": "T", "options": ["A", "B"], "scaling": LINEAR_OPEN}
        self.assertIn("Probability: ZZ%", prompts.binary_prompt(q, "", "2026-12-18"))
        self.assertIn("A: PP%", prompts.mc_prompt(q, "", "2026-12-18"))
        self.assertIn("Percentile 90: X", prompts.numeric_prompt(q, "", "2026-12-18"))
        self.assertIn("open (values below", prompts.numeric_prompt(q, ""))


if __name__ == "__main__":
    unittest.main()
