"""LLM API Prices Actor.

Returns current list prices (USD per 1M input/output tokens) for Claude, GPT and Gemini API models,
filtered and sorted cheapest first, with an optional monthly cost estimate for a workload.
Pay-per-event: one "model-price" event per dataset item (set the price in Apify Console >
Publication > Monetization).
"""
from __future__ import annotations

import datetime
import os

import httpx
from apify import Actor

from .prices import LIVE_URL, PriceDataError, build_rows, has_workload, load_bundled, normalize_input, validate

EVENT_NAME = "model-price"


async def fetch_prices() -> tuple[dict, str]:
    """Live price list from GitHub Pages; the copy bundled in the image if that fails."""
    if os.environ.get("LLM_PRICES_OFFLINE") != "1":
        try:
            async with httpx.AsyncClient(timeout=15, follow_redirects=True,
                                         headers={"User-Agent": "llm-api-prices-actor"}) as client:
                r = await client.get(LIVE_URL)
                r.raise_for_status()
                return validate(r.json()), "live"
        except (httpx.HTTPError, ValueError, PriceDataError) as e:
            Actor.log.warning(f"Live price list unavailable ({type(e).__name__}: {e}); using the bundled copy.")
    return load_bundled(), "bundled"


async def main() -> None:
    async with Actor:
        try:
            opts = normalize_input(await Actor.get_input())
        except ValueError as e:
            await Actor.fail(status_message=f"Invalid input: {e}. No results were charged.")
            return

        data, source = await fetch_prices()
        fetched_at = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()
        rows = build_rows(data, opts, source=source, fetched_at=fetched_at)
        Actor.log.info(f"Prices checked on {data.get('checked')} (source: {source}); {len(rows)} models match.")

        if not rows:
            await Actor.set_status_message("No models match these filters. No results were charged.", is_terminal=True)
            return

        pushed = 0
        for row in rows:
            result = await Actor.push_data(row, charged_event_name=EVENT_NAME)
            pushed += 1
            if result is not None and getattr(result, "event_charge_limit_reached", False):
                Actor.log.info("Spending limit reached; stopping.")
                break

        cheapest = rows[0]
        if has_workload(opts):
            summary = (f"{pushed} models. Cheapest for this workload: {cheapest['model']} "
                       f"(about ${cheapest['estimatedMonthlyCostUsd']:,.2f}/month).")
        else:
            summary = f"{pushed} models. Cheapest: {cheapest['model']}."
        await Actor.set_status_message(f"{summary} Prices checked {data.get('checked')}.", is_terminal=True)
