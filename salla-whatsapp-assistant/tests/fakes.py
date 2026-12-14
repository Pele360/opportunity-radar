"""Test doubles: a fake HTTP session and a scripted fake Claude client. No network."""
from __future__ import annotations

import hashlib
import hmac
import json
import time

from anthropic.types.beta import BetaMessage

from app.config import Config
from app.server import create_app
from app.storage import StoreRepo

APP_SECRET = "test-app-secret"          # dummy values, not real secrets
VERIFY_TOKEN = "test-verify-token"
SALLA_WEBHOOK_SECRET = "test-salla-secret"
PHONE_NUMBER_ID = "100200300"
MERCHANT = "987654"
CUSTOMER = "966501234567"


class FakeResponse:
    def __init__(self, status_code=200, body=None):
        self.status_code = status_code
        self._body = body if body is not None else {}

    def json(self):
        return self._body


class FakeHTTP:
    """requests.Session stand-in. Routes match on (method, url prefix)."""

    def __init__(self):
        self.routes = []
        self.calls = []

    def on(self, method, url_prefix, handler):
        self.routes.append((method, url_prefix, handler))

    def request(self, method, url, **kw):
        self.calls.append({"method": method, "url": url, **kw})
        for m, prefix, handler in self.routes:
            if m == method and url.startswith(prefix):
                r = handler(url, kw) if callable(handler) else handler
                return r if isinstance(r, FakeResponse) else FakeResponse(200, r)
        raise AssertionError(f"unexpected HTTP call {method} {url}")

    def sent_whatsapp(self):
        return [c["json"] for c in self.calls if "graph.facebook.com" in c["url"]]

    def calls_to(self, fragment):
        return [c for c in self.calls if fragment in c["url"]]


def msg(content, stop_reason="end_turn"):
    return BetaMessage.model_validate({
        "id": "msg_test", "type": "message", "role": "assistant", "model": "claude-sonnet-5-5",
        "content": content, "stop_reason": stop_reason, "stop_sequence": None,
        "usage": {"input_tokens": 10, "output_tokens": 10},
    })


def text_msg(text):
    return msg([{"type": "text", "text": text}])


def tool_msg(name, args, tool_id="toolu_1"):
    return msg([{"type": "tool_use", "id": tool_id, "name": name, "input": args}], stop_reason="tool_use")


class FakeClaude:
    """Returns scripted responses in order and records every request."""

    def __init__(self, *responses):
        self.responses = list(responses)
        self.requests = []
        self.beta = self
        self.messages = self

    def create(self, **kwargs):
        # Copy messages now: the caller keeps appending to the same list afterwards.
        snapshot = dict(kwargs, messages=[dict(m) for m in kwargs["messages"]])
        self.requests.append(snapshot)
        if not self.responses:
            raise AssertionError("Claude called more times than scripted")
        return self.responses.pop(0)


def make_config(**over):
    cfg = Config(
        salla_client_id="cid", salla_client_secret="csecret",
        salla_webhook_secret=SALLA_WEBHOOK_SECRET, salla_redirect_uri="https://example.test/cb",
        whatsapp_access_token="wa-token", whatsapp_app_secret=APP_SECRET,
        whatsapp_verify_token=VERIFY_TOKEN, database_path=":memory:", process_async=False,
    )
    for k, v in over.items():
        setattr(cfg, k, v)
    return cfg


def build(claude=None, installed=True, policies=None, **cfg_over):
    http = FakeHTTP()
    http.on("POST", "https://graph.facebook.com/", {"messages": [{"id": "wamid.out"}]})
    repo = StoreRepo(":memory:")
    if installed:
        repo.save_tokens(MERCHANT, "salla-token", "salla-refresh", int(time.time()) + 86400, "products.read")
        repo.link_whatsapp_number(MERCHANT, PHONE_NUMBER_ID)
        repo.set_profile(MERCHANT, store_name="متجر الورد", policies=policies or {})
    app = create_app(make_config(**cfg_over), http=http, claude_client=claude or FakeClaude(), repo=repo)
    return app, http, repo


def wa_payload(text, msg_id="wamid.in1", ts=None, sender=CUSTOMER, mtype="text"):
    m = {"from": sender, "id": msg_id, "timestamp": str(int(ts or time.time())), "type": mtype}
    if mtype == "text":
        m["text"] = {"body": text}
    return {"object": "whatsapp_business_account", "entry": [{"id": "WABA", "changes": [{
        "field": "messages",
        "value": {"messaging_product": "whatsapp",
                  "metadata": {"display_phone_number": "966500000000", "phone_number_id": PHONE_NUMBER_ID},
                  "contacts": [{"profile": {"name": "Customer"}, "wa_id": sender}],
                  "messages": [m]}}]}]}


def post_wa(client, payload, secret=APP_SECRET, signature=None):
    raw = json.dumps(payload, ensure_ascii=False).encode()
    sig = signature or "sha256=" + hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    return client.post("/whatsapp/webhook", data=raw, headers={
        "Content-Type": "application/json", "X-Hub-Signature-256": sig})


def post_salla(client, event, secret=SALLA_WEBHOOK_SECRET, strategy="Signature"):
    raw = json.dumps(event).encode()
    sig = hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    return client.post("/salla/webhook", data=raw, headers={
        "Content-Type": "application/json", "X-Salla-Signature": sig, "X-Salla-Security-Strategy": strategy})
