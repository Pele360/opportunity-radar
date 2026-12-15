"""Runs the real Anthropic SDK against a mock transport (no network, dummy key)
to check the request it actually builds, including a tool round trip."""
import json

import anthropic
import httpx2

from app.brain import Assistant
from app.memory import Conversation
from app.salla import SallaClient
from app.storage import Store, StoreRepo
from fakes import FakeHTTP, make_config

REPLIES = [
    {"content": [{"type": "tool_use", "id": "toolu_9", "name": "search_products", "input": {"query": "عود"}}],
     "stop_reason": "tool_use"},
    {"content": [{"type": "text", "text": "متوفر بسعر 250 ريال."}], "stop_reason": "end_turn"},
]


def test_real_sdk_builds_expected_request_and_tool_round_trip():
    bodies, headers = [], []

    def handler(req):
        bodies.append(json.loads(req.content))
        headers.append(req.headers.get("anthropic-beta", ""))
        r = REPLIES[len(bodies) - 1]
        return httpx2.Response(200, json={"id": "m", "type": "message", "role": "assistant",
                                          "model": "claude-sonnet-5-5", "stop_sequence": None,
                                          "usage": {"input_tokens": 1, "output_tokens": 1}, **r})

    client = anthropic.Anthropic(api_key="dummy", max_retries=0, http_client=anthropic.DefaultHttpxClient(
        transport=httpx2.MockTransport(handler)))
    http = FakeHTTP()
    http.on("GET", "https://api.salla.dev/admin/v2/products", {"data": [
        {"name": "عطر عود", "price": {"amount": 250, "currency": "SAR"}, "is_available": True, "status": "sale"}]})
    repo = StoreRepo(":memory:")
    repo.save_tokens("1", "tok", "", 0)
    store = Store(merchant_id="1", access_token="tok", store_name="متجر")
    assistant = Assistant(make_config(), SallaClient(make_config(), repo, http), client=client)

    reply = assistant.respond(store, "966500000000", "عندكم عود؟", Conversation())

    assert reply.text.endswith("متوفر بسعر 250 ريال.")
    first, second = bodies
    assert first["model"] == "claude-sonnet-5-5"
    assert first["tool_choice"] == {"type": "auto"}
    assert first["fallbacks"] == "default"
    assert first["thinking"]["type"] == "adaptive"
    assert "server-side-fallback-2026-07-01" in headers[0]
    assert all(t["strict"] is True for t in first["tools"])
    # The assistant's tool_use turn is passed back unchanged, followed by the tool result.
    assert second["messages"][1]["content"][0]["id"] == "toolu_9"
    assert second["messages"][2]["content"][0]["type"] == "tool_result"
