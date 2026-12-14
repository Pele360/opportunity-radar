"""Salla side: OAuth (Easy and Custom Mode), token refresh, Merchant API reads.

Confirmed from docs.salla.dev (see README "Docs relied on"):
  - OAuth URLs: https://accounts.salla.sa/oauth2/auth, /oauth2/token, /oauth2/user/info
  - Token request: grant_type=authorization_code, code, client_id, client_secret,
    redirect_uri; scope offline_access gives a refresh token.
  - Access tokens last 14 days; refresh tokens are single-use (reuse revokes access).
  - app.store.authorize webhook (Easy Mode): data.access_token, data.refresh_token,
    data.expires (numeric), data.scope, data.token_type; `merchant` = store id.
  - Merchant API base https://api.salla.dev/admin/v2, header Authorization: Bearer <token>.
  - GET /products?keyword=&per_page=  (keyword matches name or SKU; scope products.read)
  - GET /orders?reference_id=  and  GET /orders?keyword=  (keyword matches
    customer.mobile, customer.name, shipping_number, reference_id; scope orders.read)
  - GET /orders/{order_id} (needs format=light per the docs)
"""
from __future__ import annotations

import logging
import threading
import time
import urllib.parse

from .storage import Store, StoreRepo

log = logging.getLogger(__name__)

# Scopes the app asks for: read-only, the minimum the assistant needs.
REQUIRED_SCOPES = "offline_access products.read orders.read"


class SallaError(Exception):
    pass


def _normalize_expiry(expires, now: float | None = None) -> int:
    """The docs describe `expires` both as a Unix timestamp and as seconds.
    Treat small numbers as a lifetime in seconds, large ones as a timestamp."""
    now = now or time.time()
    try:
        value = int(expires)
    except (TypeError, ValueError):
        return int(now) + 14 * 24 * 3600
    if value < 10 * 365 * 24 * 3600:   # < ~10 years: a lifetime in seconds
        return int(now) + value
    return value


def digits(phone: str | None) -> str:
    return "".join(ch for ch in str(phone or "") if ch.isdigit())


def same_phone(wa_id: str, mobile_code: str | None, mobile: str | None) -> bool:
    """Compare a WhatsApp sender id (international digits, e.g. 9665XXXXXXXX)
    with Salla's customer.mobile_code + customer.mobile."""
    wa = digits(wa_id)
    full = digits(mobile_code) + digits(mobile).lstrip("0")
    local = digits(mobile).lstrip("0")
    if not wa or not local:
        return False
    return wa == full or (len(local) >= 8 and wa.endswith(local))


class SallaClient:
    def __init__(self, config, repo: StoreRepo, http):
        self.cfg = config
        self.repo = repo
        self.http = http           # a requests.Session-like object (tests inject a fake)
        self._refresh_lock = threading.Lock()

    # ---------------- OAuth ----------------
    def authorize_url(self, state: str) -> str:
        q = urllib.parse.urlencode({
            "client_id": self.cfg.salla_client_id,
            "response_type": "code",
            "redirect_uri": self.cfg.salla_redirect_uri,
            "scope": REQUIRED_SCOPES,
            "state": state,
        })
        return f"{self.cfg.salla_accounts_base}/oauth2/auth?{q}"

    def exchange_code(self, code: str) -> Store:
        """Custom Mode: trade the callback `code` for tokens, then find the merchant id."""
        resp = self.http.request("POST", f"{self.cfg.salla_accounts_base}/oauth2/token", data={
            "grant_type": "authorization_code",
            "code": code,
            "client_id": self.cfg.salla_client_id,
            "client_secret": self.cfg.salla_client_secret,
            "redirect_uri": self.cfg.salla_redirect_uri,
            "scope": REQUIRED_SCOPES,
        }, timeout=20)
        if resp.status_code != 200:
            raise SallaError(f"token exchange failed: HTTP {resp.status_code}")
        tok = resp.json()
        merchant_id = self._merchant_id_from_user_info(tok["access_token"])
        self.repo.save_tokens(merchant_id, tok["access_token"], tok.get("refresh_token", ""),
                              _normalize_expiry(tok.get("expires", tok.get("expires_in"))),
                              tok.get("scope", ""))
        return self.repo.get(merchant_id)

    def _merchant_id_from_user_info(self, access_token: str) -> str:
        # TODO(confirm): the user-info URL is confirmed, but the response shape is not
        # rendered in the docs. We assume data.merchant.id (as in Salla's own SDKs).
        resp = self.http.request("GET", f"{self.cfg.salla_accounts_base}/oauth2/user/info",
                                 headers={"Authorization": f"Bearer {access_token}"}, timeout=20)
        if resp.status_code != 200:
            raise SallaError(f"user info failed: HTTP {resp.status_code}")
        body = resp.json()
        merchant = (body.get("data") or {}).get("merchant") or {}
        if not merchant.get("id"):
            raise SallaError("user info had no merchant id")
        return str(merchant["id"])

    def handle_app_event(self, event: dict) -> str:
        """Easy Mode and lifecycle events from the Salla webhook."""
        name = event.get("event")
        merchant_id = str(event.get("merchant", ""))
        data = event.get("data") or {}
        if name == "app.store.authorize":
            self.repo.save_tokens(merchant_id, data["access_token"], data.get("refresh_token", ""),
                                  _normalize_expiry(data.get("expires")), data.get("scope", ""))
            return "stored"
        if name == "app.uninstalled":
            self.repo.delete(merchant_id)          # forget the store's tokens and settings
            return "deleted"
        return "ignored"

    def _refresh(self, store: Store) -> Store:
        # Refresh tokens are single-use: serialize refreshes so two threads never reuse one.
        with self._refresh_lock:
            fresh = self.repo.get(store.merchant_id)
            if fresh and fresh.expires_at > time.time() + 300:
                return fresh                        # another thread already refreshed it
            resp = self.http.request("POST", f"{self.cfg.salla_accounts_base}/oauth2/token", data={
                "grant_type": "refresh_token",
                "refresh_token": store.refresh_token,
                "client_id": self.cfg.salla_client_id,
                "client_secret": self.cfg.salla_client_secret,
            }, timeout=20)
            if resp.status_code != 200:
                raise SallaError(f"token refresh failed: HTTP {resp.status_code}; store may need to reinstall")
            tok = resp.json()
            self.repo.save_tokens(store.merchant_id, tok["access_token"],
                                  tok.get("refresh_token", store.refresh_token),
                                  _normalize_expiry(tok.get("expires_in", tok.get("expires"))),
                                  tok.get("scope", store.scope))
            return self.repo.get(store.merchant_id)

    def _token(self, store: Store) -> str:
        if store.expires_at and store.expires_at < time.time() + 300 and store.refresh_token:
            store = self._refresh(store)
        return store.access_token

    # ---------------- Merchant API ----------------
    def _get(self, store: Store, path: str, params: dict) -> dict:
        resp = self.http.request("GET", f"{self.cfg.salla_api_base}{path}", params=params,
                                 headers={"Authorization": f"Bearer {self._token(store)}",
                                          "Accept": "application/json"}, timeout=20)
        if resp.status_code == 404:
            return {"data": []}
        if resp.status_code != 200:
            raise SallaError(f"Salla API {path} failed: HTTP {resp.status_code}")
        return resp.json()

    def search_products(self, store: Store, query: str, limit: int = 5) -> list[dict]:
        body = self._get(store, "/products", {"keyword": query, "per_page": limit})
        out = []
        for p in (body.get("data") or [])[:limit]:
            price = p.get("price") or {}
            sale = p.get("sale_price") or {}
            urls = p.get("urls") or {}
            out.append({
                "name": p.get("name"),
                "sku": p.get("sku"),
                "price": price.get("amount"),
                "currency": price.get("currency"),
                "sale_price": sale.get("amount") or None,
                "in_stock": bool(p.get("is_available")) and p.get("status") != "out",
                "quantity": p.get("quantity"),
                "url": urls.get("customer") or p.get("url"),
                "description": (p.get("description") or "")[:300],
            })
        return out

    def find_order(self, store: Store, reference: str, customer_wa_id: str) -> dict:
        """Look up one order by its reference number and return it only if it
        belongs to the person writing (mobile must match the WhatsApp sender)."""
        ref = digits(reference)
        if not ref:
            return {"found": False, "reason": "invalid_reference"}
        body = self._get(store, "/orders", {"reference_id": ref})
        for o in body.get("data") or []:
            if str(o.get("reference_id")) != ref:
                continue
            cust = o.get("customer") or {}
            if not same_phone(customer_wa_id, cust.get("mobile_code"), cust.get("mobile")):
                return {"found": False, "reason": "not_owner"}
            return self._order_summary(store, o)
        return {"found": False, "reason": "not_found"}

    def orders_for_customer(self, store: Store, customer_wa_id: str, limit: int = 3) -> list[dict]:
        """Latest orders for the sender's own phone number.
        TODO(confirm): docs say `keyword` matches customer.mobile but do not say
        whether the value must include the country code; we send the local part
        and still filter on the exact mobile below."""
        wa = digits(customer_wa_id)
        local = wa[3:] if wa.startswith("966") else wa
        body = self._get(store, "/orders", {"keyword": local})
        out = []
        for o in body.get("data") or []:
            cust = o.get("customer") or {}
            if same_phone(customer_wa_id, cust.get("mobile_code"), cust.get("mobile")):
                out.append(self._order_summary(store, o))
            if len(out) >= limit:
                break
        return out

    def _order_summary(self, store: Store, o: dict) -> dict:
        status = o.get("status") or {}
        total = o.get("total") or (o.get("amounts") or {}).get("total") or {}
        date = o.get("date") or {}
        return {
            "found": True,
            "reference": o.get("reference_id"),
            "status": status.get("name"),
            "status_slug": status.get("slug"),
            "total": total.get("amount"),
            "currency": total.get("currency"),
            "date": date.get("date") if isinstance(date, dict) else date,
            "tracking": self.shipment_tracking(store, o.get("id")),
        }

    def shipment_tracking(self, store: Store, order_id) -> dict | None:
        """TODO(confirm): Order Details (GET /orders/{id}?format=light) documents
        shipments[].tracking_number / tracking_link only in the deprecated full
        response (unsupported from 1 Sept 2026). Until a supported shipments
        endpoint is confirmed in the Salla docs, tracking is read from the
        details response when present and otherwise omitted."""
        if not order_id:
            return None
        try:
            body = self._get(store, f"/orders/{order_id}", {"format": "light"})
        except SallaError:
            return None
        data = body.get("data") or {}
        for s in data.get("shipments") or []:
            if s.get("tracking_number") or s.get("tracking_link"):
                return {"company": s.get("courier_name"), "number": s.get("tracking_number"),
                        "link": s.get("tracking_link")}
        return None
