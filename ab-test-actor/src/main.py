"""A/B Test Significance & Sample Size Calculator Actor.

Analyze mode: for each test, compares every variant with the control (conversion rates, lift, confidence
interval, p-value, significance, probability to beat control, sample-ratio mismatch check).
Sample-size mode: visitors needed per variant for each minimum detectable effect.
Runs fully offline. Pay-per-event: one "ab-test-result" event per result row; rows that can't be computed are
returned with an error and not charged.
"""
from __future__ import annotations

from apify import Actor

from .abtest import build_rows, error_row, normalize_input

EVENT_NAME = "ab-test-result"


async def main() -> None:
    async with Actor:
        try:
            opts = normalize_input(await Actor.get_input())
        except ValueError as e:
            # One uncharged row that says what is wrong, so API and MCP callers see the reason.
            await Actor.push_data(error_row(None, f"Invalid input: {e}", "input"))
            await Actor.set_status_message(f"Invalid input: {e}. Nothing was charged.", is_terminal=True)
            return

        rows = build_rows(opts)
        ok = failed = 0
        for row in rows:
            if row["status"] == "error":
                await Actor.push_data(row)
                failed += 1
                continue
            result = await Actor.push_data(row, charged_event_name=EVENT_NAME)
            ok += 1
            if result is not None and getattr(result, "event_charge_limit_reached", False):
                Actor.log.info("Spending limit reached; stopping.")
                break

        if opts["mode"] == "sampleSize":
            msg = f"{ok} sample-size plans."
        else:
            wins = sum(1 for r in rows[: ok + failed] if r["status"] == "ok" and r["significant"])
            msg = f"{ok} variant comparisons, {wins} significant."
            if len(rows) == 1 and ok == 1:
                r = rows[0]
                lift = r["relativeLiftPercent"]
                msg = (f"{r['variantName']} vs {r['controlName']}: "
                       + (f"{lift:+.2f}% lift, " if lift is not None else f"{r['absoluteDifferencePp']:+.2f} pp, ")
                       + f"p = {r['pValue']:.4f}, " + ("significant." if r["significant"] else "not significant yet."))
        if failed:
            msg += f" {failed} could not be computed and were not charged."
        await Actor.set_status_message(msg, is_terminal=True)
