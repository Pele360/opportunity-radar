"""XIRR, IRR & NPV Calculator Actor.

Takes one or more investments as cash flows (dated or one per period) and returns XIRR or IRR, NPV at a
discount rate, money multiple (MOIC) and payback for each. Runs fully offline.
Pay-per-event: one "investment-analyzed" event per investment analyzed; investments that can't be read are
returned with an error and not charged.
"""
from __future__ import annotations

from apify import Actor

from .returns import build_rows, error_row, normalize_input

EVENT_NAME = "investment-analyzed"


async def main() -> None:
    async with Actor:
        try:
            opts = normalize_input(await Actor.get_input())
        except ValueError as e:
            # One uncharged row that says what is wrong, so API and MCP callers see the reason.
            await Actor.push_data({"index": 0, **error_row("", f"Invalid input: {e}")})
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

        msg = f"{ok} investments analyzed."
        if failed:
            msg += f" {failed} could not be read and were not charged."
        if len(rows) == 1 and ok == 1:
            r = rows[0]
            irr = r["irrAnnualPercent"]
            msg = f"{r['name']}: " + (f"IRR {irr:.2f}% a year" if irr is not None else "no IRR")
            if r["moic"] is not None:
                msg += f", {r['moic']:.2f}x money multiple"
            msg += "."
        await Actor.set_status_message(msg, is_terminal=True)
