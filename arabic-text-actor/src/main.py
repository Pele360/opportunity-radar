"""Arabic Text Normalizer Actor.

Cleans Arabic text for search, RAG and AI pipelines: removes diacritics (tashkeel) and tatweel,
unifies alef/ya/ta marbuta/hamza forms, converts digits, and can add a Buckwalter or readable Latin
transliteration. Runs fully offline. Pay-per-event: one "text-processed" event per dataset item.
"""
from __future__ import annotations

from apify import Actor

from .arabic import build_rows, normalize_input

EVENT_NAME = "text-processed"


async def main() -> None:
    async with Actor:
        try:
            opts = normalize_input(await Actor.get_input())
        except ValueError as e:
            await Actor.fail(status_message=f"Invalid input: {e}. Nothing was charged.")
            return

        rows = build_rows(opts)
        if not rows:
            await Actor.set_status_message("No text to process. Nothing was charged.", is_terminal=True)
            return

        pushed = 0
        for row in rows:
            result = await Actor.push_data(row, charged_event_name=EVENT_NAME)
            pushed += 1
            if result is not None and getattr(result, "event_charge_limit_reached", False):
                Actor.log.info("Spending limit reached; stopping.")
                break

        arabic = sum(1 for r in rows[:pushed] if r["isArabic"])
        await Actor.set_status_message(f"{pushed} texts processed ({arabic} mostly Arabic).", is_terminal=True)
