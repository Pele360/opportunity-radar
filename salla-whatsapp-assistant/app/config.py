"""Configuration, read only from environment variables.

No secret has a default value. Missing secrets make the matching feature
refuse to work (for example, an unset WHATSAPP_APP_SECRET makes every
WhatsApp POST fail signature verification) instead of silently running open.
"""
from __future__ import annotations

import os
from dataclasses import dataclass


def _int(name: str, default: int) -> int:
    raw = os.environ.get(name, "").strip()
    return int(raw) if raw else default


def _bool(name: str, default: bool) -> bool:
    raw = os.environ.get(name, "").strip().lower()
    if not raw:
        return default
    return raw in ("1", "true", "yes", "on")


@dataclass
class Config:
    # --- Salla app (from the Salla Partners portal) ---
    salla_client_id: str = ""
    salla_client_secret: str = ""
    salla_webhook_secret: str = ""
    salla_redirect_uri: str = ""          # only for Custom Mode OAuth
    session_secret: str = ""              # signs the OAuth state cookie (Custom Mode)
    salla_accounts_base: str = "https://accounts.salla.sa"
    salla_api_base: str = "https://api.salla.dev/admin/v2"

    # --- WhatsApp Cloud API (from Meta for Developers) ---
    whatsapp_access_token: str = ""
    whatsapp_app_secret: str = ""
    whatsapp_verify_token: str = ""
    whatsapp_graph_version: str = "v21.0"
    whatsapp_graph_base: str = "https://graph.facebook.com"

    # --- Claude ---
    anthropic_api_key: str = ""           # read by the Anthropic SDK itself
    claude_model: str = "claude-sonnet-5-5"
    claude_effort: str = "low"
    claude_max_tokens: int = 4096
    max_tool_rounds: int = 4

    # --- Behaviour / data handling ---
    database_path: str = "data/stores.sqlite3"
    memory_ttl_minutes: int = 30          # chat memory lives in RAM only
    memory_max_turns: int = 10
    handover_ttl_hours: int = 24
    handover_webhook_url: str = ""        # optional: where to notify staff
    process_async: bool = True            # reply after returning 200 to Meta
    log_message_text: bool = False        # PDPL: off by default
    max_inbound_chars: int = 1000
    default_store_name: str = "المتجر"

    @classmethod
    def from_env(cls) -> "Config":
        e = os.environ.get
        return cls(
            salla_client_id=e("SALLA_CLIENT_ID", ""),
            salla_client_secret=e("SALLA_CLIENT_SECRET", ""),
            salla_webhook_secret=e("SALLA_WEBHOOK_SECRET", ""),
            salla_redirect_uri=e("SALLA_REDIRECT_URI", ""),
            session_secret=e("SESSION_SECRET", ""),
            whatsapp_access_token=e("WHATSAPP_ACCESS_TOKEN", ""),
            whatsapp_app_secret=e("WHATSAPP_APP_SECRET", ""),
            whatsapp_verify_token=e("WHATSAPP_VERIFY_TOKEN", ""),
            whatsapp_graph_version=e("WHATSAPP_GRAPH_VERSION", "v21.0"),
            anthropic_api_key=e("ANTHROPIC_API_KEY", ""),
            claude_model=e("CLAUDE_MODEL", "claude-sonnet-5-5"),
            claude_effort=e("CLAUDE_EFFORT", "low"),
            claude_max_tokens=_int("CLAUDE_MAX_TOKENS", 4096),
            database_path=e("DATABASE_PATH", "data/stores.sqlite3"),
            memory_ttl_minutes=_int("MEMORY_TTL_MINUTES", 30),
            memory_max_turns=_int("MEMORY_MAX_TURNS", 10),
            handover_ttl_hours=_int("HANDOVER_TTL_HOURS", 24),
            handover_webhook_url=e("HANDOVER_WEBHOOK_URL", ""),
            process_async=_bool("PROCESS_ASYNC", True),
            log_message_text=_bool("LOG_MESSAGE_TEXT", False),
        )
