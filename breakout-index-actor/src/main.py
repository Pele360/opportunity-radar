"""Breakout Repos Index: a Server Actor (Apify Standby) that keeps the published history of
fast-rising GitHub repositories in memory and answers each HTTP or MCP request instantly.

The history is written by the Opportunity Radar scan (about every 5 hours) to
https://pele360.github.io/opportunity-radar/api/breakout-history.json; this Actor re-reads it
every REFRESH_SECONDS and keeps the last good copy in the named key-value store STORE_NAME.

Two ways in:
- Server interface (Standby): /breakouts, /repo, /mcp; one "api-call" event per successful request.
- Input interface (a normal run): the /breakouts filters as input; rows go to the dataset and the
  run is charged one "api-call" event.
"""
from __future__ import annotations

import asyncio
import json
import logging
import os

import httpx
from apify import Actor

from .billing import make_charger
from .index import LIVE_URL, BreakoutIndex, HistoryError, normalize_input, validate
from .server import EVENT_NAME, make_server, serve_in_thread

REFRESH_SECONDS = int(os.environ.get("REFRESH_SECONDS", "600"))
STORE_NAME = "breakout-index"
KEY_LAST = "last-history"
HEADERS = {"User-Agent": "breakout-repos-index-actor"}


async def fetch_live(client: httpx.AsyncClient) -> dict | None:
    local = os.environ.get("BREAKOUT_HISTORY_FILE")  # tests: read a local copy instead of the published file
    if local:
        try:
            with open(local, encoding="utf-8") as f:
                return validate(json.load(f))
        except (OSError, ValueError) as e:
            Actor.log.warning(f"Local history unreadable: {e}")
            return None
    try:
        r = await client.get(LIVE_URL)
        r.raise_for_status()
        return validate(r.json())
    except (httpx.HTTPError, ValueError, HistoryError) as e:
        Actor.log.warning(f"Live history unavailable ({type(e).__name__}: {e}).")
        return None


async def open_store():
    try:
        return await Actor.open_key_value_store(name=STORE_NAME)
    except Exception as e:  # noqa: BLE001 - the index still works from the live file
        Actor.log.warning(f"Cache store unavailable ({type(e).__name__}: {e}).")
        return None


async def read_cached(store) -> dict | None:
    if store is None:
        return None
    try:
        return validate(await store.get_value(KEY_LAST))
    except Exception:  # noqa: BLE001
        return None


async def run_server() -> None:
    client = httpx.AsyncClient(timeout=20, follow_redirects=True, headers=HEADERS)
    store = await open_store()
    cached = await read_cached(store)
    index = BreakoutIndex(cached, source="cache") if cached else BreakoutIndex(None, source="none")

    port = int(os.environ.get("ACTOR_WEB_SERVER_PORT") or os.environ.get("APIFY_CONTAINER_PORT") or 4321)
    charger = await asyncio.to_thread(make_charger, os.environ.get("APIFY_TOKEN"), os.environ.get("ACTOR_RUN_ID"),
                                      event_name=EVENT_NAME)
    serve_in_thread(make_server(index, charger, port=port))
    Actor.log.info(f"Index serving on port {port} (cached copy: {'yes' if cached else 'no'}).")

    while True:
        live = await fetch_live(client)
        if live is None:
            index.mark_refresh_failed("live history unreachable")
        elif index.update(live, source="live") and store is not None:
            try:
                await store.set_value(KEY_LAST, live)
            except Exception as e:  # noqa: BLE001
                Actor.log.warning(f"Could not cache the history: {e}")
        await asyncio.sleep(REFRESH_SECONDS if index.ready else 15)


async def run_once() -> None:
    try:
        opts = normalize_input(await Actor.get_input())
    except ValueError as e:
        await Actor.fail(status_message=f"Invalid input: {e}. Nothing was charged.")
        return
    async with httpx.AsyncClient(timeout=20, follow_redirects=True, headers=HEADERS) as client:
        live = await fetch_live(client)
    if live is None:
        live = await read_cached(await open_store())
    if live is None:
        await Actor.fail(status_message="The breakout history could not be read right now. Nothing was charged.")
        return
    result = BreakoutIndex(live, source="live").breakouts(opts)
    if not result["count"]:
        await Actor.set_status_message("No repos match these filters. Nothing was charged.", is_terminal=True)
        return
    await Actor.charge(event_name=EVENT_NAME)
    await Actor.push_data(result["results"])
    top = result["results"][0]
    await Actor.set_status_message(
        f"{result['count']} repos. Top: {top['repo']} (score {top['score']}). Latest scan {result['latestScan']}.",
        is_terminal=True)


async def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    async with Actor:
        if os.environ.get("APIFY_META_ORIGIN") == "STANDBY":
            await run_server()
        else:
            await run_once()
