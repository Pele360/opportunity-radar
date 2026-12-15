"""Hijri Date Converter Actor.

Converts dates between the Hijri (Umm al-Qura) and Gregorian calendars, in both directions, with
Arabic and English month and weekday names. With no input it returns today's date in Makkah time.
Pay-per-event: one "date-converted" event per successful conversion; dates that fail are returned
with an error and not charged.
"""
from __future__ import annotations

from apify import Actor

from .hijri import build_rows, normalize_input

EVENT_NAME = "date-converted"


async def main() -> None:
    async with Actor:
        try:
            opts = normalize_input(await Actor.get_input())
        except ValueError as e:
            await Actor.fail(status_message=f"Invalid input: {e}. Nothing was charged.")
            return

        rows = build_rows(opts)
        ok = failed = 0
        for row in rows:
            if row["error"]:
                await Actor.push_data(row)
                failed += 1
                continue
            result = await Actor.push_data(row, charged_event_name=EVENT_NAME)
            ok += 1
            if result is not None and getattr(result, "event_charge_limit_reached", False):
                Actor.log.info("Spending limit reached; stopping.")
                break

        msg = f"{ok} dates converted."
        if failed:
            msg += f" {failed} could not be read and were not charged."
        if len(rows) == 1 and ok == 1:
            r = rows[0]
            msg = f"{r['gregorian']} = {r['hijriFormattedEn']} ({r['hijriFormattedAr']})."
        await Actor.set_status_message(msg, is_terminal=True)
