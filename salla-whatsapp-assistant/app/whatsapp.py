"""WhatsApp Cloud API: parse inbound notifications, send a text reply.

Confirmed from developers.facebook.com (see README "Docs relied on"):
  - Verification GET: hub.mode=subscribe, hub.verify_token, hub.challenge -> echo challenge with 200.
  - POST signature: X-Hub-Signature-256: sha256=<HMAC-SHA256(raw body, app secret)>.
  - Payload: entry[].changes[] with field "messages"; value.metadata.phone_number_id;
    value.contacts[].profile.name / wa_id; value.messages[] {from, id, timestamp, type, text.body}.
  - Send: POST https://graph.facebook.com/<version>/<PHONE_NUMBER_ID>/messages with
    {"messaging_product": "whatsapp", "recipient_type": "individual", "to", "type": "text",
     "text": {"preview_url": false, "body"}} and Authorization: Bearer <token>.

This module only ever *replies* to a customer who just wrote to the store
(inside the 24-hour customer service window). It has no code for template or
marketing messages.
"""
from __future__ import annotations

import time
from dataclasses import dataclass

SERVICE_WINDOW_SECONDS = 24 * 3600
MAX_BODY_CHARS = 4096          # WhatsApp text body limit


@dataclass
class InboundMessage:
    phone_number_id: str          # the store's WhatsApp number (business side)
    sender: str                   # customer's WhatsApp id (international digits)
    message_id: str
    timestamp: int
    type: str
    text: str | None
    profile_name: str | None = None


def parse_inbound(payload: dict) -> list[InboundMessage]:
    out: list[InboundMessage] = []
    for entry in payload.get("entry") or []:
        for change in entry.get("changes") or []:
            if change.get("field") != "messages":
                continue
            value = change.get("value") or {}
            pnid = str((value.get("metadata") or {}).get("phone_number_id", ""))
            names = {c.get("wa_id"): (c.get("profile") or {}).get("name")
                     for c in value.get("contacts") or []}
            for m in value.get("messages") or []:   # statuses[] (delivery receipts) are ignored
                text = (m.get("text") or {}).get("body") if m.get("type") == "text" else None
                out.append(InboundMessage(
                    phone_number_id=pnid, sender=str(m.get("from", "")), message_id=str(m.get("id", "")),
                    timestamp=int(m.get("timestamp") or 0), type=str(m.get("type", "")), text=text,
                    profile_name=names.get(m.get("from")),
                ))
    return out


def within_service_window(msg: InboundMessage, now: float | None = None) -> bool:
    now = now or time.time()
    return msg.timestamp > 0 and now - msg.timestamp < SERVICE_WINDOW_SECONDS


class WhatsAppClient:
    def __init__(self, config, http):
        self.cfg = config
        self.http = http

    def send_text(self, phone_number_id: str, to: str, body: str) -> bool:
        url = f"{self.cfg.whatsapp_graph_base}/{self.cfg.whatsapp_graph_version}/{phone_number_id}/messages"
        resp = self.http.request("POST", url, json={
            "messaging_product": "whatsapp",
            "recipient_type": "individual",
            "to": to,
            "type": "text",
            "text": {"preview_url": False, "body": body[:MAX_BODY_CHARS]},
        }, headers={"Authorization": f"Bearer {self.cfg.whatsapp_access_token}"}, timeout=20)
        return 200 <= resp.status_code < 300
