"""ZATCA QR Code Generator & Reader Actor.

generate: Saudi simplified-invoice QR payloads (Phase 1 TLV, tags 1-5) + SVG image per invoice.
decode:   read any ZATCA QR payload (tags 1-9) back into fields and flag problems.
Pay-per-event: one "qr-processed" event per successful row. Rows that fail (ok=false) are
pushed so you can see why, but are not charged.
"""
from __future__ import annotations

from apify import Actor

from .zatca import build_rows, normalize_input

EVENT_NAME = "qr-processed"


async def main() -> None:
    async with Actor:
        try:
            opts = normalize_input(await Actor.get_input())
        except ValueError as e:
            await Actor.fail(status_message=f"Invalid input: {e}. Nothing was charged.")
            return

        rows = build_rows(opts)
        done = failed = 0
        for row in rows:
            if row["ok"]:
                result = await Actor.push_data(row, charged_event_name=EVENT_NAME)
                done += 1
                if result is not None and getattr(result, "event_charge_limit_reached", False):
                    Actor.log.info("Spending limit reached; stopping.")
                    break
            else:
                await Actor.push_data(row)
                failed += 1

        verb = "generated" if opts["mode"] == "generate" else "read"
        msg = f"{done} QR code(s) {verb}."
        if failed:
            msg += f" {failed} failed (see the 'error' field; not charged)."
        await Actor.set_status_message(msg, is_terminal=True)
