"""HTTP routes (Flask).

  GET  /health                       liveness
  GET  /salla/install                Custom Mode: redirect the merchant to Salla's consent page
  GET  /salla/oauth/callback         Custom Mode: exchange ?code= for tokens
  POST /salla/webhook                Salla events (Easy Mode token delivery, uninstall), signature-checked
  GET  /whatsapp/webhook             Meta verification handshake
  POST /whatsapp/webhook             inbound WhatsApp messages, signature-checked
"""
from __future__ import annotations

import hashlib
import json
import logging
import secrets
from concurrent.futures import ThreadPoolExecutor

import requests
from flask import Flask, abort, jsonify, redirect, request, session

from . import texts
from .brain import Assistant
from .config import Config
from .memory import ConversationMemory
from .salla import SallaClient, SallaError
from .security import verify_salla_signature, verify_whatsapp_signature
from .storage import StoreRepo
from .whatsapp import WhatsAppClient, parse_inbound, within_service_window

log = logging.getLogger("assistant")


def _anon(phone: str) -> str:
    """Log a short hash, never the phone number itself."""
    return hashlib.sha256(phone.encode()).hexdigest()[:10]


def create_app(config: Config | None = None, http=None, claude_client=None,
               repo: StoreRepo | None = None) -> Flask:
    cfg = config or Config.from_env()
    http = http or requests.Session()
    repo = repo or StoreRepo(cfg.database_path)
    salla = SallaClient(cfg, repo, http)
    wa = WhatsAppClient(cfg, http)
    brain = Assistant(cfg, salla, client=claude_client)
    memory = ConversationMemory(cfg.memory_ttl_minutes * 60, cfg.memory_max_turns)
    pool = ThreadPoolExecutor(max_workers=8) if cfg.process_async else None

    app = Flask(__name__)
    # Signs only the short-lived OAuth `state` cookie. Set SESSION_SECRET when running
    # more than one process; otherwise a random per-process key is used.
    app.secret_key = cfg.session_secret or secrets.token_hex(32)
    app.extensions["assistant"] = {"repo": repo, "memory": memory, "brain": brain, "salla": salla}

    # ---------------- health ----------------
    @app.get("/health")
    def health():
        return {"ok": True}

    # ---------------- Salla ----------------
    @app.get("/salla/install")
    def salla_install():
        state = secrets.token_urlsafe(16)
        session["salla_state"] = state
        return redirect(salla.authorize_url(state))

    @app.get("/salla/oauth/callback")
    def salla_callback():
        expected = session.pop("salla_state", None)
        given = request.args.get("state", "")
        if not request.args.get("code") or not expected or not secrets.compare_digest(given, expected):
            abort(400)
        try:
            store = salla.exchange_code(request.args["code"])
        except SallaError as exc:
            log.warning("OAuth callback failed: %s", exc)
            abort(502)
        return f"Installed for store {store.merchant_id}. You can close this page."

    @app.post("/salla/webhook")
    def salla_webhook():
        raw = request.get_data()
        if not verify_salla_signature(cfg.salla_webhook_secret, raw,
                                      request.headers.get("X-Salla-Signature"),
                                      request.headers.get("X-Salla-Security-Strategy")):
            abort(401)
        try:
            event = json.loads(raw)
        except ValueError:
            abort(400)
        result = salla.handle_app_event(event)
        log.info("Salla event %s -> %s", event.get("event"), result)
        return jsonify({"result": result})

    # ---------------- WhatsApp ----------------
    @app.get("/whatsapp/webhook")
    def wa_verify():
        if (cfg.whatsapp_verify_token
                and request.args.get("hub.mode") == "subscribe"
                and secrets.compare_digest(request.args.get("hub.verify_token", ""), cfg.whatsapp_verify_token)):
            return request.args.get("hub.challenge", ""), 200, {"Content-Type": "text/plain"}
        abort(403)

    @app.post("/whatsapp/webhook")
    def wa_inbound():
        raw = request.get_data()
        if not verify_whatsapp_signature(cfg.whatsapp_app_secret, raw,
                                         request.headers.get("X-Hub-Signature-256")):
            abort(401)
        try:
            payload = json.loads(raw)
        except ValueError:
            abort(400)
        for msg in parse_inbound(payload):
            if pool:
                pool.submit(handle_message, msg)
            else:
                handle_message(msg)
        return "", 200                       # acknowledge fast; Meta retries otherwise

    def handle_message(msg):
        try:
            _handle_message(msg)
        except Exception:                     # never let one message kill the worker
            log.exception("failed to handle message for %s", _anon(msg.sender))

    def _handle_message(msg):
        if not memory.first_time_seen(msg.message_id):
            return                            # duplicate delivery
        if not within_service_window(msg):
            return                            # only answer inside the 24-hour service window
        store = repo.get_by_phone_number_id(msg.phone_number_id)
        if store is None:
            log.warning("no store linked to phone_number_id %s", msg.phone_number_id)
            return
        key = f"{store.merchant_id}:{msg.sender}"
        if memory.in_handover(key):
            return                            # a person has the chat; stay silent
        name = store.store_name or cfg.default_store_name

        if msg.type != "text" or not msg.text:
            wa.send_text(msg.phone_number_id, msg.sender, texts.t("unsupported_type", "ar", name))
            return

        if cfg.log_message_text:
            log.info("in %s: %s", _anon(msg.sender), msg.text)
        conv = memory.get(key)
        reply = brain.respond(store, msg.sender, msg.text, conv)
        wa.send_text(msg.phone_number_id, msg.sender, reply.text)

        if reply.handover:
            memory.start_handover(key, cfg.handover_ttl_hours * 3600)
            memory.forget(key)                # the person takes over; drop the AI memory
            notify_staff(store, msg, reply.handover_reason)
        else:
            memory.save(key, conv)

    def notify_staff(store, msg, reason):
        """Tell the store a customer wants a person. Sends no WhatsApp message to the
        merchant (that would need an approved template); posts to an optional
        webhook the store owner configures (helpdesk, Slack, email bridge...)."""
        log.info("handover for store %s, customer %s", store.merchant_id, _anon(msg.sender))
        if not cfg.handover_webhook_url:
            return
        try:
            http.request("POST", cfg.handover_webhook_url, json={
                "merchant_id": store.merchant_id,
                "customer_whatsapp": msg.sender,      # needed so staff can reply
                "customer_name": msg.profile_name,
                "reason": reason,
            }, timeout=10)
        except requests.RequestException:
            log.warning("handover webhook failed")

    return app


def main():
    logging.basicConfig(level=logging.INFO)
    create_app().run(host="0.0.0.0", port=8000)


if __name__ == "__main__":
    main()
