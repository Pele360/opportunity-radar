"""Per-call charging for a multi-tenant Server Actor, standard library only.

Apify's SDKs can't pass the request ID yet, so this calls the charge endpoint directly, as Apify's
"Monetize multi-tenant Server Actors" page says: POST /v2/actor-runs/{runId}/charge with the
caller's X-Actor-Request-ID, before the response is sent.
"""
from __future__ import annotations

import json
import logging
import urllib.error
import urllib.request
import uuid
from typing import Callable

from .server import ChargeError

log = logging.getLogger("llm-prices-index")

API_BASE = "https://api.apify.com"


def make_charger(token: str | None, run_id: str | None, *, api_base: str = API_BASE, timeout: float = 10,
                 opener: Callable = urllib.request.urlopen) -> Callable[[str | None, str], None]:
    """Return charge(request_id, event_name).

    - No token or run id (local runs, tests): nothing is charged.
    - Charge accepted (2xx): returns.
    - Charge refused (4xx): raises ChargeError, so the caller gets no data for free.
    - Apify API unreachable or 5xx after one retry: logs and returns, so a platform hiccup doesn't
      break the caller's request.
    """
    if not token or not run_id:
        def no_charge(request_id: str | None, event_name: str) -> None:
            log.debug("not on the platform; skipped charging %s", event_name)
        return no_charge

    url = f"{api_base}/v2/actor-runs/{run_id}/charge"

    def charge(request_id: str | None, event_name: str) -> None:
        body: dict = {"eventName": event_name, "count": 1}
        if request_id:
            body["requestId"] = request_id
        data = json.dumps(body).encode("utf-8")
        key = str(uuid.uuid4())  # same key on the retry, so a charge is never counted twice
        for attempt in (1, 2):
            req = urllib.request.Request(url, data=data, method="POST", headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
                "idempotency-key": key,
            })
            try:
                with opener(req, timeout=timeout) as resp:
                    resp.read()
                return
            except urllib.error.HTTPError as e:
                detail = e.read().decode("utf-8", "replace")[:300]
                if 400 <= e.code < 500:
                    log.warning("charge refused (%s): %s", e.code, detail)
                    raise ChargeError(f"HTTP {e.code}") from e
                log.warning("charge failed (%s, attempt %s): %s", e.code, attempt, detail)
            except (urllib.error.URLError, TimeoutError, OSError) as e:
                log.warning("charge failed (attempt %s): %s", attempt, e)
        log.error("charge not recorded after a retry; served the request anyway")

    return charge
