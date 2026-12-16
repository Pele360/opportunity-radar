"""Amount in Words (Arabic & English) Actor - tafqit for invoices, cheques and contracts.

One "amount-converted" pay-per-event charge per successful row. Rows that fail (ok=false)
are pushed with the reason but are not charged.
"""
from __future__ import annotations

from apify import Actor

from .tafqit import build_rows, normalize_input

EVENT_NAME = "amount-converted"


async def main() -> None:
    async with Actor:
        try:
            opts = normalize_input(await Actor.get_input())
        except ValueError as e:
            await Actor.fail(status_message=f"Invalid input: {e}. Nothing was charged.")
            return

        done = failed = 0
        for row in build_rows(opts):
            if row["ok"]:
                result = await Actor.push_data(row, charged_event_name=EVENT_NAME)
                done += 1
                if result is not None and getattr(result, "event_charge_limit_reached", False):
                    Actor.log.info("Spending limit reached; stopping.")
                    break
            else:
                await Actor.push_data(row)
                failed += 1

        msg = f"{done} amount(s) converted to words."
        if failed:
            msg += f" {failed} failed (see the 'error' field; not charged)."
        await Actor.set_status_message(msg, is_terminal=True)
