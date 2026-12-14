import time

from app.salla import SallaClient, _normalize_expiry, same_phone
from app.storage import StoreRepo
from fakes import FakeHTTP, make_config


def test_expired_token_is_refreshed_once_before_api_call():
    http = FakeHTTP()
    http.on("POST", "https://accounts.salla.sa/oauth2/token",
            {"access_token": "NEW", "refresh_token": "RT2", "expires_in": 1209600})
    http.on("GET", "https://api.salla.dev/admin/v2/products", {"data": []})
    repo = StoreRepo(":memory:")
    repo.save_tokens("1", "OLD", "RT1", int(time.time()) - 10)
    salla = SallaClient(make_config(), repo, http)

    salla.search_products(repo.get("1"), "x")

    token_call = http.calls_to("oauth2/token")[0]
    assert token_call["data"]["grant_type"] == "refresh_token" and token_call["data"]["refresh_token"] == "RT1"
    assert http.calls_to("/products")[0]["headers"]["Authorization"] == "Bearer NEW"
    assert repo.get("1").refresh_token == "RT2"     # single-use token replaced


def test_custom_mode_code_exchange():
    http = FakeHTTP()
    http.on("POST", "https://accounts.salla.sa/oauth2/token",
            {"access_token": "AT", "refresh_token": "RT", "expires": 1209600, "scope": "orders.read"})
    http.on("GET", "https://accounts.salla.sa/oauth2/user/info", {"data": {"merchant": {"id": 42}}})
    repo = StoreRepo(":memory:")
    store = SallaClient(make_config(), repo, http).exchange_code("CODE")
    assert store.merchant_id == "42" and store.access_token == "AT"
    assert http.calls_to("oauth2/token")[0]["data"]["grant_type"] == "authorization_code"


def test_expiry_accepts_timestamp_or_lifetime():
    assert _normalize_expiry(1209600, now=1_000_000_000) == 1_001_209_600
    assert _normalize_expiry(2_000_000_000, now=1_000_000_000) == 2_000_000_000


def test_phone_matching():
    assert same_phone("966501234567", "+966", "501234567")
    assert same_phone("966501234567", "+966", "0501234567")
    assert not same_phone("966501234567", "+966", "501234568")
    assert not same_phone("966501234567", None, "")
