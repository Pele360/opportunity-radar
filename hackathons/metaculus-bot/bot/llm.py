"""Tiny Anthropic Messages API caller (stdlib only). Swap `complete` in tests."""
from __future__ import annotations

import json
import os
import urllib.request

API_URL = "https://api.anthropic.com/v1/messages"


def complete(prompt: str, *, model: str | None = None, max_tokens: int = 1500, temperature: float = 0.7,
             opener=None) -> str:
    key = os.environ.get("ANTHROPIC_API_KEY")
    if not key:
        raise RuntimeError("ANTHROPIC_API_KEY is not set")
    body = {
        "model": model or os.environ.get("BOT_MODEL", "claude-sonnet-5-5"),
        "max_tokens": max_tokens,
        "temperature": temperature,
        "messages": [{"role": "user", "content": prompt}],
    }
    req = urllib.request.Request(
        API_URL,
        data=json.dumps(body).encode("utf-8"),
        headers={"x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json"},
        method="POST",
    )
    with (opener or urllib.request.urlopen)(req, timeout=180) as r:
        data = json.loads(r.read().decode("utf-8"))
    return "".join(part.get("text", "") for part in data.get("content", []) if part.get("type") == "text")
