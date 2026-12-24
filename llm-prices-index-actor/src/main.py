"""LLM Prices Index: a Server Actor (Apify Standby) that keeps a fresh cached copy of the
LLM API Prices list in memory and answers each HTTP or MCP request instantly.

Two ways in:
- Server interface (Standby): https://pele360--llm-prices-index.apify.actor/prices?... and /mcp.
  One "api-call" event per successful request (see billing.py).
- Input interface (a normal run): same input as LLM API Prices; the matching models go to the
  dataset and the run is charged one "api-call" event.

The price list is re-read from the published JSON every REFRESH_SECONDS. Price changes seen
between reads are kept in the named key-value store STORE_NAME, so every server run shares them.
"""
from __future__ import annotations

import asyncio
import datetime
import logging
import os

import httpx
from apify import Actor

from .billing import make_charger
from .index import PriceIndex, is_newer_or_same, merge_history
from .prices import LIVE_URL, PriceDataError, build_rows, has_workload, load_bundled, normalize_input, validate
from .server import EVENT_NAME, make_server, serve_in_thread

REFRESH_SECONDS = int(os.environ.get("REFRESH_SECONDS", "600"))
STORE_NAME = "llm-prices-index"
KEY_LAST_LIST = "last-price-list"
KEY_CHANGES = "observed-changes"


async def fetch_live(client: httpx.AsyncClient) -> dict | None:
    if os.environ.get("LLM_PRICES_OFFLINE") == "1":
        return None
    try:
        r = await client.get(LIVE_URL)
        r.raise_for_status()
        return validate(r.json())
    except (httpx.HTTPError, ValueError, PriceDataError) as e:
        Actor.log.warning(f"Live price list unavailable ({type(e).__name__}: {e}).")
        return None


async def open_store():
    try:
        return await Actor.open_key_value_store(name=STORE_NAME)
    except Exception as e:  # noqa: BLE001 - the index still works without the shared log
        Actor.log.warning(f"Shared change log unavailable ({type(e).__name__}: {e}); keeping changes in memory.")
        return None


async def read_value(store, key: str):
    if store is None:
        return None
    try:
        return await store.get_value(key)
    except Exception as e:  # noqa: BLE001
        Actor.log.warning(f"Could not read {key}: {e}")
        return None


async def save_changes(store, index: PriceIndex, data: dict) -> None:
    if store is None:
        return
    try:
        stored = await store.get_value(KEY_CHANGES) or []
        merged = merge_history(stored if isinstance(stored, list) else [], index.history())
        index.replace_history(merged)
        await store.set_value(KEY_CHANGES, merged)
        await store.set_value(KEY_LAST_LIST, data)
    except Exception as e:  # noqa: BLE001
        Actor.log.warning(f"Could not save the change log: {e}")


async def run_server() -> None:
    client = httpx.AsyncClient(timeout=15, follow_redirects=True, headers={"User-Agent": "llm-prices-index-actor"})
    store = await open_store()

    # Start from the newest copy we have: the last list this index saw, else the one built into the image.
    start, source = load_bundled(), "bundled"
    stored = await read_value(store, KEY_LAST_LIST)
    try:
        if stored and is_newer_or_same(validate(stored), start):
            start, source = stored, "cache"
    except PriceDataError:
        pass
    history = await read_value(store, KEY_CHANGES)
    index = PriceIndex(start, source=source, history=history if isinstance(history, list) else [])

    port = int(os.environ.get("ACTOR_WEB_SERVER_PORT") or os.environ.get("APIFY_CONTAINER_PORT") or 4321)
    charger = await asyncio.to_thread(make_charger, os.environ.get("APIFY_TOKEN"), os.environ.get("ACTOR_RUN_ID"),
                                      event_name=EVENT_NAME)
    server = make_server(index, charger, port=port)
    serve_in_thread(server)
    Actor.log.info(f"Index serving on port {port} (prices checked {start.get('checked')}, source {source}).")

    while True:
        live = await fetch_live(client)
        if live is None:
            index.mark_refresh_failed("live price list unreachable")
        else:
            current, _, _ = index.snapshot()
            if is_newer_or_same(live, current):
                changes = index.update(live, source="live")
                if changes:
                    Actor.log.info(f"{len(changes)} price change(s) seen.")
                await save_changes(store, index, live)
        await asyncio.sleep(REFRESH_SECONDS)


async def run_once() -> None:
    """Input interface: one query, results to the dataset, one api-call charge."""
    try:
        opts = normalize_input(await Actor.get_input())
    except ValueError as e:
        await Actor.fail(status_message=f"Invalid input: {e}. Nothing was charged.")
        return
    async with httpx.AsyncClient(timeout=15, follow_redirects=True,
                                 headers={"User-Agent": "llm-prices-index-actor"}) as client:
        live = await fetch_live(client)
    data, source = (live, "live") if live else (load_bundled(), "bundled")
    fetched_at = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()
    rows = build_rows(data, opts, source=source, fetched_at=fetched_at)
    if not rows:
        await Actor.set_status_message("No models match these filters. Nothing was charged.", is_terminal=True)
        return
    await Actor.charge(event_name=EVENT_NAME)
    await Actor.push_data(rows)
    cheapest = rows[0]
    extra = (f" (about ${cheapest['estimatedMonthlyCostUsd']:,.2f}/month)" if has_workload(opts) else "")
    await Actor.set_status_message(
        f"{len(rows)} models. Cheapest: {cheapest['model']}{extra}. Prices checked {data.get('checked')}.",
        is_terminal=True)


async def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    async with Actor:
        if os.environ.get("APIFY_META_ORIGIN") == "STANDBY":
            await run_server()
        else:
            await run_once()
