"""Offline tests for the Breakout Repos Index Actor and the history the scanner writes.

No Apify SDK and no network needed (the server runs on a local port).
Run:  python3 breakout-index-actor/tests/test_index.py
 or:  cd breakout-index-actor && python3 -m pytest -q tests
"""
import copy
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPO = ROOT.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(REPO))

import breakout_history as bh  # noqa: E402
from src.index import DEFAULTS, BreakoutIndex, normalize_input, parse_query, validate  # noqa: E402
from src.server import EVENT_NAME, TOOLS, ChargeError, make_server, serve_in_thread  # noqa: E402

HISTORY_FILE = REPO / "docs/api/breakout-history.json"


def sample_history():
    h = bh.empty()
    bh.add_scan(h, "2026-12-01T00:00:00+00:00", [
        {"name": "a/old", "stars": 1000, "score": 50, "description": "an agent framework", "language": "Python",
         "createdAt": "2026-11-01T00:00:00Z", "topics": ["agents"]},
        {"name": "b/gone", "stars": 500, "score": 40, "description": "something else"},
    ])
    bh.add_scan(h, "2026-12-08T00:00:00+00:00", [
        {"name": "a/old", "stars": 8000, "score": 60, "language": "Python", "createdAt": "2026-11-01T00:00:00Z"},
        {"name": "c/new", "stars": 3000, "score": 85, "description": "MCP server for docs", "language": "TypeScript",
         "createdAt": "2026-12-06T00:00:00Z"},
    ])
    return h


# --- the history file ------------------------------------------------------------------------
def test_published_history_is_valid():
    data = json.loads(HISTORY_FILE.read_text(encoding="utf-8"))
    validate(data)
    assert data["schema"] == bh.SCHEMA and data["scans"] == sorted(data["scans"])


def test_add_scan():
    h = sample_history()
    assert h["scans"] == ["2026-12-01T00:00:00+00:00", "2026-12-08T00:00:00+00:00"]
    assert len(h["repos"]["a/old"]["points"]) == 2 and h["repos"]["a/old"]["firstSeen"] == "2026-12-01T00:00:00+00:00"
    assert h["repos"]["a/old"]["description"] == "an agent framework"  # kept when a later scan lacks it
    before = copy.deepcopy(h)
    bh.add_scan(h, "2026-12-08T00:00:00+00:00", [{"name": "a/old", "stars": 1, "score": 1}])
    assert h == before, "the same scan time is added once"
    bh.add_scan(h, "2027-07-01T00:00:00+00:00", [{"name": "c/new", "stars": 9000, "score": 90}])
    assert set(h["repos"]) == {"c/new"}, "repos unseen for KEEP_DAYS are dropped"


def test_items_from_scan():
    repo = {"full_name": "x/y", "stargazers_count": 10, "html_url": "https://github.com/x/y", "description": "d",
            "created_at": "2026-12-01T00:00:00Z", "language": "Go", "topics": ["t"], "homepage": ""}
    item = bh.items_from_scan([(70, 12.34, repo, ["r"], "New repos")])[0]
    assert item == {"name": "x/y", "stars": 10, "score": 70, "velocity": 12.3, "url": "https://github.com/x/y",
                    "description": "d", "reasons": ["r"], "createdAt": "2026-12-01T00:00:00Z", "language": "Go",
                    "topics": ["t"], "hasHomepage": False, "foundVia": "New repos"}


# --- index -----------------------------------------------------------------------------------
def test_breakouts_and_filters():
    idx = BreakoutIndex(sample_history(), source="live")
    out = idx.breakouts(normalize_input({}))
    assert [r["repo"] for r in out["results"]] == ["c/new", "a/old"], "b/gone is older than 3 days"
    assert out["results"][0]["rank"] == 1 and out["latestScan"] == "2026-12-08T00:00:00+00:00"
    old = out["results"][1]
    assert old["recentStarsPerDay"] == 1000.0  # 7000 stars over 7 days
    assert old["starsPerDay"] == round(8000 / 37, 1)
    assert out["results"][0]["recentStarsPerDay"] is None  # one scan only
    every = idx.breakouts(normalize_input({"seenWithinDays": 30}))
    assert {r["repo"] for r in every["results"]} == {"a/old", "b/gone", "c/new"}
    assert [r["repo"] for r in idx.breakouts(normalize_input({"topic": "mcp"}))["results"]] == ["c/new"]
    assert [r["repo"] for r in idx.breakouts(normalize_input({"language": "python"}))["results"]] == ["a/old"]
    assert [r["repo"] for r in idx.breakouts(normalize_input({"newWithinDays": 2}))["results"]] == ["c/new"]
    assert idx.breakouts(normalize_input({"sortBy": "recentStarsPerDay"}))["results"][0]["repo"] == "a/old"
    assert idx.breakouts(normalize_input({"minScore": 99}))["count"] == 0


def test_repo_lookup():
    idx = BreakoutIndex(sample_history(), source="live")
    r = idx.repo("https://github.com/A/OLD")["result"]
    assert r["repo"] == "a/old" and [p["stars"] for p in r["history"]] == [1000, 8000]
    assert idx.repo("no/such") is None


def test_inputs():
    assert parse_query({"topic": ["MCP"], "maxResults": ["5"]})["topic"] == "mcp"
    for bad in ({"foo": "1"}, {"sortBy": "x"}, {"maxResults": 0}, {"minScore": "x"}):
        try:
            normalize_input(bad)
        except ValueError:
            continue
        raise AssertionError(f"accepted {bad}")


def test_older_history_never_replaces_newer():
    h = sample_history()
    idx = BreakoutIndex(h, source="live")
    older = copy.deepcopy(h)
    older["scans"] = older["scans"][:1]
    assert idx.update(older, source="live") is False
    assert idx.meta()["latestScan"] == "2026-12-08T00:00:00+00:00"


def test_real_history_answers():
    idx = BreakoutIndex(json.loads(HISTORY_FILE.read_text(encoding="utf-8")), source="live")
    out = idx.breakouts(normalize_input({"seenWithinDays": 400, "maxResults": 5}))
    assert out["count"] == 5 and out["results"][0]["score"] >= out["results"][-1]["score"]


# --- Actor files -----------------------------------------------------------------------------
def test_actor_files():
    for p in (ROOT / ".actor").glob("*.json"):
        json.loads(p.read_text(encoding="utf-8"))
    actor = json.loads((ROOT / ".actor/actor.json").read_text(encoding="utf-8"))
    assert actor["usesStandbyMode"] is True and actor["webServerMcpPath"] == "/mcp"
    raw = (ROOT / ".actor/openapi.json").read_text(encoding="utf-8")
    assert json.loads(raw)["openapi"].startswith("3.0") and '"null"' not in raw
    inp = json.loads((ROOT / ".actor/input_schema.json").read_text(encoding="utf-8"))
    assert set(inp["properties"]) == set(DEFAULTS)
    for name, prop in inp["properties"].items():
        if "default" in prop:
            assert prop["default"] == DEFAULTS[name], name
    names = [p["name"] for p in json.loads(raw)["paths"]["/breakouts"]["get"]["parameters"]]
    assert names == list(inp["properties"])


def test_billing_is_the_llm_index_copy():
    other = REPO / "llm-prices-index-actor/src/billing.py"
    if other.exists():
        assert (ROOT / "src/billing.py").read_bytes() == other.read_bytes(), "keep billing.py in sync"


# --- HTTP + MCP server -----------------------------------------------------------------------
class Recorder:
    def __init__(self, refuse=False):
        self.calls, self.refuse = [], refuse

    def __call__(self, request_id, event_name):
        self.calls.append((request_id, event_name))
        if self.refuse:
            raise ChargeError("HTTP 402")


def start(charger, data=None):
    idx = BreakoutIndex(data if data is not None else sample_history(), source="live") if data is not False \
        else BreakoutIndex(None, source="none")
    server = make_server(idx, charger, host="127.0.0.1", port=0)
    serve_in_thread(server)
    return server, f"http://127.0.0.1:{server.server_address[1]}"


def get(base, path, headers=None):
    try:
        with urllib.request.urlopen(urllib.request.Request(base + path, headers=headers or {}), timeout=5) as r:
            body = r.read()
            return r.status, (json.loads(body) if r.headers.get_content_type() == "application/json" else body)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"null")


def post(base, payload):
    req = urllib.request.Request(base + "/mcp", data=json.dumps(payload).encode(), method="POST",
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            body = r.read()
            return r.status, (json.loads(body) if body else None)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"null")


def test_http():
    rec = Recorder()
    server, base = start(rec)
    try:
        assert get(base, "/", {"x-apify-container-server-readiness-probe": "1"}) == (200, b"ok\n")
        assert get(base, "/")[1]["reposTracked"] == 3 and get(base, "/health")[1]["status"] == "ok"
        assert rec.calls == []
        status, body = get(base, "/breakouts?topic=mcp", {"X-Actor-Request-ID": "r1"})
        assert status == 200 and body["results"][0]["repo"] == "c/new"
        assert rec.calls == [("r1", EVENT_NAME)]
        assert get(base, "/repo?name=a/old")[1]["result"]["scansSeen"] == 2
        assert len(rec.calls) == 2
        # never charged
        assert get(base, "/breakouts?minScore=99")[1]["count"] == 0
        assert get(base, "/breakouts?bogus=1")[0] == 400
        assert get(base, "/repo?name=no/such")[0] == 404
        assert get(base, "/repo")[0] == 400
        assert get(base, "/elsewhere")[0] == 404
        assert len(rec.calls) == 2
    finally:
        server.shutdown()


def test_loading_and_refused_charge():
    server, base = start(Recorder(), data=False)
    try:
        assert get(base, "/", {"x-apify-container-server-readiness-probe": "1"})[0] == 200
        assert get(base, "/health")[1]["status"] == "loading"
        assert get(base, "/breakouts")[0] == 503
    finally:
        server.shutdown()
    server, base = start(Recorder(refuse=True))
    try:
        status, body = get(base, "/breakouts")
        assert status == 402 and "results" not in body
    finally:
        server.shutdown()


def test_mcp():
    rec = Recorder()
    server, base = start(rec)
    try:
        init = post(base, {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-06-18"}})
        assert init[1]["result"]["serverInfo"]["title"] == "Breakout Repos Index"
        tools = post(base, {"jsonrpc": "2.0", "id": 2, "method": "tools/list"})[1]["result"]["tools"]
        assert {t["name"] for t in tools} == {t["name"] for t in TOOLS}

        def call(name, args):
            return post(base, {"jsonrpc": "2.0", "id": 3, "method": "tools/call",
                               "params": {"name": name, "arguments": args}})[1]["result"]

        r = call("find_breakout_repos", {"language": "TypeScript"})
        assert r["isError"] is False and r["structuredContent"]["results"][0]["repo"] == "c/new"
        assert call("get_repo_history", {"name": "a/old"})["structuredContent"]["result"]["history"]
        assert len(rec.calls) == 2
        assert call("find_breakout_repos", {"bogus": 1})["isError"] is True
        assert call("get_repo_history", {"name": "no/such"})["isError"] is True
        assert call("find_breakout_repos", {"minScore": 99})["structuredContent"]["count"] == 0
        assert len(rec.calls) == 2
    finally:
        server.shutdown()


if __name__ == "__main__":
    fns = [v for k, v in sorted(globals().items()) if k.startswith("test_") and callable(v)]
    for fn in fns:
        fn()
        print("ok", fn.__name__)
    print(f"{len(fns)} tests passed")
