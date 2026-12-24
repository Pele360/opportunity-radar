"""Offline tests for the LLM Prices Index Actor: the index, the HTTP/MCP server and billing.

No Apify SDK and no network needed (the server runs on a local port).
Run:  python3 llm-prices-index-actor/tests/test_index.py
 or:  cd llm-prices-index-actor && python3 -m pytest -q tests
"""
import copy
import io
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from src.billing import make_charger, should_charge  # noqa: E402
from src.index import (  # noqa: E402
    PriceIndex, announced_changes, diff_models, is_newer_or_same, merge_history, parse_query,
)
from src.prices import DEFAULTS, build_rows, load_bundled, normalize_input  # noqa: E402
from src.server import EVENT_NAME, TOOLS, ChargeError, make_server, serve_in_thread  # noqa: E402

REPO = ROOT.parent
DATA = load_bundled()


# --- same data and logic as LLM API Prices ---------------------------------------------------
def test_prices_logic_is_a_copy_of_llm_api_prices():
    original = REPO / "llm-prices-actor/src/prices.py"
    if original.exists():
        assert (ROOT / "src/prices.py").read_bytes() == original.read_bytes(), \
            "copy llm-prices-actor/src/prices.py into llm-prices-index-actor/src/"


def test_bundled_list_matches_published_api():
    published = REPO / "docs/api/llm-prices.json"
    if published.exists():
        assert DATA == json.loads(published.read_text(encoding="utf-8")), "run: node tools/api/build-api.mjs"


def test_actor_files():
    for p in (ROOT / ".actor").glob("*.json"):
        json.loads(p.read_text(encoding="utf-8"))
    actor = json.loads((ROOT / ".actor/actor.json").read_text(encoding="utf-8"))
    assert actor["usesStandbyMode"] is True
    assert actor["webServerMcpPath"] == "/mcp"
    assert (ROOT / ".actor" / actor["webServerSchema"]).exists()


def test_openapi_is_3_0_and_matches_input_schema():
    raw = (ROOT / ".actor/openapi.json").read_text(encoding="utf-8")
    spec = json.loads(raw)
    assert spec["openapi"].startswith("3.0")
    assert '"null"' not in raw, "OpenAPI 3.0: use nullable, not type null (Apify build rejects 3.1 style)"
    inp = json.loads((ROOT / ".actor/input_schema.json").read_text(encoding="utf-8"))
    names = [p["name"] for p in spec["paths"]["/prices"]["get"]["parameters"]]
    assert names == list(inp["properties"]) and set(names) == set(DEFAULTS)


# --- index -----------------------------------------------------------------------------------
def opts(raw=None):
    return normalize_input(raw or {})


def test_prices_match_the_original_actor():
    idx = PriceIndex(DATA, source="live")
    for raw in ({}, {"provider": "Google"}, {"sizeClass": "fast", "requestsPerMonth": 0}, {"maxResults": 3}):
        out = idx.prices(opts(raw))
        expected = build_rows(DATA, opts(raw), source="live", fetched_at=out["refreshedAt"])
        assert out["results"] == expected and out["count"] == len(expected)
        assert out["pricesCheckedOn"] == DATA["checked"]


def test_cheapest_and_model_lookup():
    idx = PriceIndex(DATA, source="live")
    cheapest = idx.cheapest(opts({"provider": "Anthropic"}))["result"]
    assert cheapest["provider"] == "Anthropic" and cheapest["rank"] == 1
    assert idx.cheapest(opts({"modelContains": "no-such-model"}))["result"] is None
    mid = DATA["models"][0]["id"]
    found = idx.model(mid.upper())["result"]
    assert found["id"] == mid and "rank" not in found
    assert idx.model("nope/nope") is None and idx.model("") is None


def test_parse_query():
    o = parse_query({"provider": ["Anthropic, Google"], "maxResults": ["2"], "requestsPerMonth": ["0"]})
    assert o["providers"] == ["anthropic", "google"] and o["maxResults"] == 2 and o["requestsPerMonth"] == 0
    for bad in ({"foo": ["1"]}, {"provider": ["a", "b"]}, {"sortBy": ["nope"]}, {"maxResults": ["x"]}):
        try:
            parse_query(bad)
        except ValueError:
            continue
        raise AssertionError(f"accepted {bad}")


def test_diff_and_change_log():
    new = copy.deepcopy(DATA)
    new["checked"] = "2099-01-01"
    new["models"][0]["input_usd_per_1m"] = 123
    removed = new["models"].pop()
    new["models"].append({**removed, "id": "acme/new-model", "model": "New Model"})
    changes = diff_models(DATA, new, seen_at="t")
    kinds = sorted(c["type"] for c in changes)
    assert kinds == ["added", "input-price", "removed"], kinds
    price = next(c for c in changes if c["type"] == "input-price")
    assert price["newUsdPer1M"] == 123 and price["pricesCheckedOn"] == "2099-01-01"

    idx = PriceIndex(DATA, source="bundled")
    assert idx.update(DATA, source="live") == []
    assert len(idx.update(new, source="live")) == 3
    log = idx.changes()
    assert len(log["observed"]) == 3 and log["source"] == "live"
    # another server run recorded the same changes: no duplicates
    assert len(merge_history(idx.history(), changes)) == 3
    assert is_newer_or_same(new, DATA) and not is_newer_or_same(DATA, new)


def test_announced_changes():
    announced = announced_changes(DATA)
    flagged = [m for m in DATA["models"] if m.get("scheduled_change")]
    assert len(announced) == len(flagged)
    for a in announced:
        assert a["effective"] and a["newInputUsdPer1M"] is not None


# --- HTTP + MCP server -----------------------------------------------------------------------
class Recorder:
    def __init__(self, refuse=False):
        self.calls = []
        self.refuse = refuse

    def __call__(self, request_id, event_name):
        self.calls.append((request_id, event_name))
        if self.refuse:
            raise ChargeError("HTTP 400")


def start(charger):
    server = make_server(PriceIndex(DATA, source="live"), charger, host="127.0.0.1", port=0)
    serve_in_thread(server)
    return server, f"http://127.0.0.1:{server.server_address[1]}"


def get(base, path, headers=None):
    req = urllib.request.Request(base + path, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            body = r.read()
            return r.status, (json.loads(body) if r.headers.get_content_type() == "application/json" else body)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"null")


def post(base, path, payload):
    data = json.dumps(payload).encode()
    req = urllib.request.Request(base + path, data=data, method="POST", headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            body = r.read()
            return r.status, (json.loads(body) if body else None)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"null")


def test_http_endpoints_and_charging():
    rec = Recorder()
    server, base = start(rec)
    try:
        status, body = get(base, "/", {"x-apify-container-server-readiness-probe": "1"})
        assert status == 200 and body == b"ok\n"
        assert get(base, "/")[0] == 200 and get(base, "/health")[1]["models"] == len(DATA["models"])
        assert rec.calls == [], "free endpoints must not charge"

        status, body = get(base, "/prices?provider=Google&maxResults=2", {"X-Actor-Request-ID": "req-1"})
        assert status == 200 and body["count"] <= 2 and all(r["provider"] == "Google" for r in body["results"])
        assert rec.calls == [("req-1", EVENT_NAME)]

        assert get(base, "/cheapest?requestsPerMonth=1000")[1]["result"]["rank"] == 1
        mid = DATA["models"][0]["id"]
        assert get(base, f"/model?id={mid}")[1]["result"]["id"] == mid
        assert "announced" in get(base, "/changes")[1]
        assert len(rec.calls) == 4

        # never charged: no match, bad input, unknown model, unknown path
        assert get(base, "/prices?modelContains=zzz")[1]["count"] == 0
        assert get(base, "/cheapest?modelContains=zzz")[1]["result"] is None
        assert get(base, "/prices?bogus=1")[0] == 400
        assert get(base, "/prices?sortBy=nope")[0] == 400
        assert get(base, "/cheapest?maxResults=3")[0] == 400
        assert get(base, "/model?id=no/such")[0] == 404
        assert get(base, "/model")[0] == 400
        assert get(base, "/changes?x=1")[0] == 400
        assert get(base, "/nowhere")[0] == 404
        assert get(base, "/mcp")[0] == 405
        assert len(rec.calls) == 4
    finally:
        server.shutdown()


def test_refused_charge_withholds_data():
    server, base = start(Recorder(refuse=True))
    try:
        status, body = get(base, "/prices")
        assert status == 402 and "results" not in body
        status, body = post(base, "/mcp", {"jsonrpc": "2.0", "id": 1, "method": "tools/call",
                                           "params": {"name": "get_llm_prices", "arguments": {}}})
        assert status == 200 and body["result"]["isError"] is True and "structuredContent" not in body["result"]
    finally:
        server.shutdown()


def test_mcp():
    rec = Recorder()
    server, base = start(rec)
    try:
        status, body = post(base, "/mcp", {"jsonrpc": "2.0", "id": 1, "method": "initialize",
                                           "params": {"protocolVersion": "2025-06-18", "capabilities": {},
                                                      "clientInfo": {"name": "t", "version": "1"}}})
        assert status == 200 and body["result"]["protocolVersion"] == "2025-06-18"
        assert body["result"]["capabilities"]["tools"]
        assert post(base, "/mcp", {"jsonrpc": "2.0", "method": "notifications/initialized"})[0] == 202
        assert post(base, "/mcp", {"jsonrpc": "2.0", "id": 9, "method": "initialize",
                                   "params": {"protocolVersion": "1999-01-01"}})[1]["result"]["protocolVersion"]

        tools = post(base, "/mcp", {"jsonrpc": "2.0", "id": 2, "method": "tools/list"})[1]["result"]["tools"]
        assert {t["name"] for t in tools} == {t["name"] for t in TOOLS}
        assert rec.calls == []

        def call(name, args, rid=3):
            return post(base, "/mcp", {"jsonrpc": "2.0", "id": rid, "method": "tools/call",
                                       "params": {"name": name, "arguments": args}})[1]

        r = call("cheapest_llm_model", {"provider": "OpenAI", "inputTokensPerRequest": 3000})["result"]
        assert r["isError"] is False and r["structuredContent"]["result"]["provider"] == "OpenAI"
        assert json.loads(r["content"][0]["text"]) == r["structuredContent"]
        r = call("get_llm_prices", {"sizeClass": "fast", "maxResults": 2})["result"]
        assert r["structuredContent"]["count"] <= 2
        assert call("get_llm_model_price", {"id": DATA["models"][1]["id"]})["result"]["isError"] is False
        assert call("get_llm_price_changes", {})["result"]["isError"] is False
        assert len(rec.calls) == 4

        # errors and empty answers are free
        assert call("get_llm_prices", {"bogus": 1})["result"]["isError"] is True
        assert call("get_llm_model_price", {"id": "no/such"})["result"]["isError"] is True
        assert call("get_llm_prices", {"modelContains": "zzz"})["result"]["structuredContent"]["count"] == 0
        assert "error" in call("no_such_tool", {})
        assert post(base, "/mcp", {"jsonrpc": "2.0", "id": 5, "method": "nope"})[1]["error"]["code"] == -32601
        assert len(rec.calls) == 4

        batch = post(base, "/mcp", [{"jsonrpc": "2.0", "id": 6, "method": "ping"},
                                    {"jsonrpc": "2.0", "method": "notifications/initialized"}])[1]
        assert batch == [{"jsonrpc": "2.0", "id": 6, "result": {}}]
    finally:
        server.shutdown()


def test_mcp_bad_bodies():
    server, base = start(Recorder())
    try:
        req = urllib.request.Request(base + "/mcp", data=b"{not json", method="POST")
        try:
            urllib.request.urlopen(req, timeout=5)
            raise AssertionError("accepted bad JSON")
        except urllib.error.HTTPError as e:
            assert e.code == 400 and json.loads(e.read())["error"]["code"] == -32700
    finally:
        server.shutdown()


# --- billing ---------------------------------------------------------------------------------
class FakeResponse(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def fake_opener(codes):
    seen = []

    def opener(req, timeout):
        seen.append(req)
        code = codes[len(seen) - 1]
        if code == "net":
            raise urllib.error.URLError("down")
        if code >= 400:
            raise urllib.error.HTTPError(req.full_url, code, "x", {}, io.BytesIO(b"{}"))
        return FakeResponse(b"{}")
    return opener, seen


def test_billing():
    make_charger(None, None)("req", EVENT_NAME)  # local: no-op

    opener, seen = fake_opener([201])
    make_charger("tok", "run1", opener=opener)("req-7", EVENT_NAME)
    req = seen[0]
    assert req.full_url == "https://api.apify.com/v2/actor-runs/run1/charge"
    assert req.get_header("Authorization") == "Bearer tok"
    assert json.loads(req.data) == {"eventName": EVENT_NAME, "count": 1, "requestId": "req-7"}

    opener, seen = fake_opener([400])
    try:
        make_charger("tok", "run1", opener=opener)("req-8", EVENT_NAME)
        raise AssertionError("a refused charge must raise")
    except ChargeError:
        pass
    assert len(seen) == 1

    opener, seen = fake_opener([503, 200])
    make_charger("tok", "run1", opener=opener)("req-9", EVENT_NAME)
    assert len(seen) == 2
    assert seen[0].get_header("Idempotency-key") == seen[1].get_header("Idempotency-key")

    opener, seen = fake_opener(["net", "net"])
    make_charger("tok", "run1", opener=opener)(None, EVENT_NAME)  # served anyway
    assert "requestId" not in json.loads(seen[0].data)


PPE_RUN = {"standby": {"deployment": "MULTI_TENANT_PAYING_USERS"},
           "pricingInfo": {"pricingModel": "PAY_PER_EVENT",
                           "pricingPerEvent": {"actorChargeEvents": {EVENT_NAME: {"eventPriceUsd": 0.003}}}}}


def test_should_charge():
    assert should_charge(PPE_RUN, EVENT_NAME)[0] is True
    assert should_charge({**PPE_RUN, "standby": None}, EVENT_NAME)[0] is True  # normal run
    assert should_charge({**PPE_RUN, "standby": {"deployment": "MULTI_TENANT_FREE_USERS"}}, EVENT_NAME)[0] is True
    assert should_charge({**PPE_RUN, "standby": {"deployment": "MULTI_TENANT_OWNER_PAID"}}, EVENT_NAME)[0] is False
    assert should_charge({"pricingInfo": None}, EVENT_NAME)[0] is False  # not priced yet (seen live: charge -> 405)
    assert should_charge({"pricingInfo": {"pricingModel": "FREE"}}, EVENT_NAME)[0] is False
    assert should_charge(PPE_RUN, "other-event")[0] is False


def run_opener(run, charge_codes=(201,)):
    seen = []

    def opener(req, timeout):
        seen.append(req)
        if req.get_method() == "GET":
            if run is None:
                raise urllib.error.URLError("down")
            return FakeResponse(json.dumps({"data": run}).encode())
        code = charge_codes[0]
        if code >= 400:
            raise urllib.error.HTTPError(req.full_url, code, "x", {}, io.BytesIO(b"{}"))
        return FakeResponse(b"{}")
    return opener, seen


def test_charger_reads_pricing_first():
    # not priced per event: no charge call, data served
    opener, seen = run_opener({"pricingInfo": None}, charge_codes=(405,))
    charge = make_charger("tok", "run1", opener=opener, event_name=EVENT_NAME)
    charge("req", EVENT_NAME)
    assert [r.get_method() for r in seen] == ["GET"]
    assert seen[0].full_url == "https://api.apify.com/v2/actor-runs/run1"

    # priced: charges, and a refusal still withholds the data
    opener, seen = run_opener(PPE_RUN)
    make_charger("tok", "run1", opener=opener, event_name=EVENT_NAME)("req", EVENT_NAME)
    assert [r.get_method() for r in seen] == ["GET", "POST"]
    opener, seen = run_opener(PPE_RUN, charge_codes=(402,))
    try:
        make_charger("tok", "run1", opener=opener, event_name=EVENT_NAME)("req", EVENT_NAME)
        raise AssertionError("a refused charge must raise")
    except ChargeError:
        pass

    # pricing unreadable: charge as usual
    opener, seen = run_opener(None)
    make_charger("tok", "run1", opener=opener, event_name=EVENT_NAME)("req", EVENT_NAME)
    assert [r.get_method() for r in seen] == ["GET", "POST"]


if __name__ == "__main__":
    fns = [v for k, v in sorted(globals().items()) if k.startswith("test_") and callable(v)]
    for fn in fns:
        fn()
        print("ok", fn.__name__)
    print(f"{len(fns)} tests passed")
