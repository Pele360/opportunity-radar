"""Webhook signature checks (constant-time comparisons)."""
from __future__ import annotations

import hashlib
import hmac


def _hmac_sha256_hex(secret: str, body: bytes) -> str:
    return hmac.new(secret.encode("utf-8"), body, hashlib.sha256).hexdigest()


def verify_whatsapp_signature(app_secret: str, raw_body: bytes, header: str | None) -> bool:
    """Meta: header `X-Hub-Signature-256: sha256=<hex HMAC-SHA256(raw body, app secret)>`."""
    if not app_secret or not header or not header.startswith("sha256="):
        return False
    expected = _hmac_sha256_hex(app_secret, raw_body)
    return hmac.compare_digest(expected, header[len("sha256="):].strip().lower())


def verify_salla_signature(webhook_secret: str, raw_body: bytes, header: str | None,
                           strategy: str | None) -> bool:
    """Salla "Signature" strategy: `X-Salla-Signature` = hex HMAC-SHA256(raw body, webhook secret).

    We accept only the Signature strategy (the default for Partner apps). The
    Token and None strategies are rejected on purpose.
    """
    if not webhook_secret or not header:
        return False
    if (strategy or "").strip().lower() != "signature":
        return False
    expected = _hmac_sha256_hex(webhook_secret, raw_body)
    return hmac.compare_digest(expected, header.strip().lower())
