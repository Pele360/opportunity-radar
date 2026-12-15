import time

from fakes import (CUSTOMER, PHONE_NUMBER_ID, VERIFY_TOKEN, FakeClaude, build, post_salla, post_wa,
                   text_msg, wa_payload)


# ---------- WhatsApp verification handshake ----------
def test_whatsapp_verification_echoes_challenge():
    app, _, _ = build()
    r = app.test_client().get("/whatsapp/webhook", query_string={
        "hub.mode": "subscribe", "hub.verify_token": VERIFY_TOKEN, "hub.challenge": "1158201444"})
    assert r.status_code == 200
    assert r.get_data(as_text=True) == "1158201444"


def test_whatsapp_verification_rejects_wrong_token():
    app, _, _ = build()
    r = app.test_client().get("/whatsapp/webhook", query_string={
        "hub.mode": "subscribe", "hub.verify_token": "wrong", "hub.challenge": "x"})
    assert r.status_code == 403


# ---------- signatures ----------
def test_whatsapp_post_with_bad_signature_is_rejected_and_nothing_is_sent():
    claude = FakeClaude()
    app, http, _ = build(claude)
    r = post_wa(app.test_client(), wa_payload("مرحبا"), signature="sha256=" + "0" * 64)
    assert r.status_code == 401
    assert http.calls == [] and claude.requests == []


def test_whatsapp_post_signed_with_other_secret_is_rejected():
    app, http, _ = build()
    r = post_wa(app.test_client(), wa_payload("hi"), secret="not-the-app-secret")
    assert r.status_code == 401
    assert http.calls == []


def test_whatsapp_post_without_signature_is_rejected():
    app, _, _ = build()
    r = app.test_client().post("/whatsapp/webhook", json=wa_payload("hi"))
    assert r.status_code == 401


def test_salla_webhook_rejects_bad_signature():
    app, _, repo = build(installed=False)
    r = post_salla(app.test_client(), {"event": "app.store.authorize", "merchant": 1,
                                       "data": {"access_token": "x"}}, secret="wrong")
    assert r.status_code == 401
    assert repo.get("1") is None


def test_salla_webhook_rejects_token_strategy():
    app, _, _ = build(installed=False)
    r = post_salla(app.test_client(), {"event": "app.installed", "merchant": 1, "data": {}}, strategy="Token")
    assert r.status_code == 401


# ---------- Salla Easy Mode install / uninstall ----------
def test_easy_mode_authorize_stores_tokens_and_uninstall_deletes_them():
    app, _, repo = build(installed=False)
    c = app.test_client()
    r = post_salla(c, {"event": "app.store.authorize", "merchant": 555, "created_at": "2026-12-14 10:00:00",
                       "data": {"access_token": "AT", "refresh_token": "RT", "expires": int(time.time()) + 1209600,
                                "scope": "offline_access products.read orders.read", "token_type": "bearer"}})
    assert r.status_code == 200 and r.json["result"] == "stored"
    store = repo.get("555")
    assert store.access_token == "AT" and store.refresh_token == "RT"

    r = post_salla(c, {"event": "app.uninstalled", "merchant": 555, "data": {"id": 1}})
    assert r.json["result"] == "deleted"
    assert repo.get("555") is None


# ---------- 24-hour window, duplicates, unknown numbers ----------
def test_messages_older_than_24h_get_no_reply():
    claude = FakeClaude()
    app, http, _ = build(claude)
    post_wa(app.test_client(), wa_payload("مرحبا", ts=time.time() - 25 * 3600))
    assert http.sent_whatsapp() == [] and claude.requests == []


def test_duplicate_delivery_is_answered_once():
    claude = FakeClaude(text_msg("أهلاً! كيف أقدر أساعدك؟"))
    app, http, _ = build(claude)
    c = app.test_client()
    post_wa(c, wa_payload("مرحبا", msg_id="wamid.same"))
    post_wa(c, wa_payload("مرحبا", msg_id="wamid.same"))
    assert len(http.sent_whatsapp()) == 1


def test_number_not_linked_to_a_store_is_ignored():
    app, http, _ = build(installed=False)
    r = post_wa(app.test_client(), wa_payload("مرحبا"))
    assert r.status_code == 200
    assert http.sent_whatsapp() == []


def test_reply_goes_to_sender_from_the_store_number():
    claude = FakeClaude(text_msg("أهلاً"))
    app, http, _ = build(claude)
    post_wa(app.test_client(), wa_payload("السلام عليكم"))
    call = http.calls_to("graph.facebook.com")[0]
    assert call["url"].endswith(f"/{PHONE_NUMBER_ID}/messages")
    assert call["headers"]["Authorization"] == "Bearer wa-token"
    assert call["json"]["type"] == "text" and call["json"]["messaging_product"] == "whatsapp"
    assert call["json"]["to"] == CUSTOMER


def test_oauth_callback_requires_matching_state():
    app, http, _ = build(installed=False)
    c = app.test_client()
    assert c.get("/salla/oauth/callback?code=abc").status_code == 400          # no state at all
    r = c.get("/salla/install")
    assert r.status_code == 302 and r.location.startswith("https://accounts.salla.sa/oauth2/auth?")
    assert c.get("/salla/oauth/callback?code=abc&state=forged").status_code == 400
    assert http.calls == []                                                     # no token exchange tried
