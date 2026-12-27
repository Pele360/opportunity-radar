"""HTTP server for the Breakout Repos Index (Apify Standby mode). Standard library only.

Routes (GET unless noted). Charged routes call `charge` once, before the response is sent, and only
when the answer has data; bad input, no match, unknown repos, loading and errors are never charged.

  /              readiness probe (header x-apify-container-server-readiness-probe) or a free overview
  /health        free: latest scan, repos tracked, last refresh
  /breakouts     charged: fast-rising repos, filtered and ranked
  /repo?name=    charged: one repo with its star history, e.g. /repo?name=owner/name
  /mcp  (POST)   MCP over streamable HTTP, stateless JSON; each tools/call is charged
"""
from __future__ import annotations

import json
import logging
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Callable
from urllib.parse import parse_qs, urlsplit

from .index import QUERY_KEYS, BreakoutIndex, normalize_input, parse_query

log = logging.getLogger("breakout-index")

EVENT_NAME = "api-call"
READINESS_HEADER = "x-apify-container-server-readiness-probe"
REQUEST_ID_HEADER = "x-actor-request-id"
SERVER_NAME = "breakout-repos-index"
SERVER_VERSION = "1.0.0"
MCP_VERSIONS = ("2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05")
MAX_BODY = 1_000_000

# charge(request_id, event_name) -> None. Called once per billable request, before the response.
# It raises ChargeError when the platform refuses the charge; the answer is then withheld.
Charger = Callable[[str | None, str], None]


class ChargeError(Exception):
    """The platform refused the charge (for example the caller's spending limit). The answer is withheld."""


class HttpError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


# ---------------------------------------------------------------------------------------------
# MCP tool definitions
_FILTER_PROPS: dict[str, Any] = {
    "topic": {"type": "string", "description": "Keep repos whose name, description or topics contain this text, e.g. mcp, agent, rag."},
    "language": {"type": "string", "description": "Main language, e.g. Python, TypeScript, Rust."},
    "minScore": {"type": "integer", "minimum": 0, "maximum": 100, "description": "Lowest breakout score (0-100)."},
    "minStars": {"type": "integer", "minimum": 0, "description": "Lowest star count."},
    "seenWithinDays": {"type": "number", "minimum": 0, "description": "Only repos seen in a scan within this many days (default 3)."},
    "newWithinDays": {"type": "number", "minimum": 0, "description": "Only repos first seen within this many days."},
    "sortBy": {"type": "string", "enum": ["score", "recentStarsPerDay", "stars", "firstSeen"], "description": "Ranking (default score)."},
    "maxResults": {"type": "integer", "minimum": 1, "maximum": 200, "description": "Most repos to return (default 25)."},
}
assert set(_FILTER_PROPS) == set(QUERY_KEYS)

TOOLS: list[dict] = [
    {
        "name": "find_breakout_repos",
        "title": "Fast-rising GitHub repos",
        "description": ("GitHub repositories gaining stars fast right now, scored 0-100 for momentum, ecosystem fit "
                        "and commercial gap, with stars per day over the last week. Filter by topic or language."),
        "inputSchema": {"type": "object", "properties": _FILTER_PROPS, "additionalProperties": False},
        "annotations": {"readOnlyHint": True, "openWorldHint": False},
    },
    {
        "name": "get_repo_history",
        "title": "Star history of a breakout repo",
        "description": "Score and star count of one repo at every scan it appeared in, e.g. owner/name.",
        "inputSchema": {"type": "object", "properties": {"name": {"type": "string", "description": "owner/name"}},
                        "required": ["name"], "additionalProperties": False},
        "annotations": {"readOnlyHint": True, "openWorldHint": False},
    },
]


def call_tool(index: BreakoutIndex, name: str, args: Any) -> dict:
    """Run one MCP tool. Raises ValueError for bad arguments, LookupError for unknown tools/repos."""
    if args is None:
        args = {}
    if not isinstance(args, dict):
        raise ValueError("arguments must be an object")
    if name == "find_breakout_repos":
        return index.breakouts(normalize_input(args))
    if name == "get_repo_history":
        unknown = sorted(set(args) - {"name"})
        if unknown:
            raise ValueError("unknown argument(s): " + ", ".join(unknown))
        found = index.repo(str(args.get("name") or ""))
        if found is None:
            raise LookupError("this repo is not in the index; find_breakout_repos lists the ones tracked")
        return found
    raise LookupError(f"unknown tool: {name}")


# ---------------------------------------------------------------------------------------------
def overview(index: BreakoutIndex) -> dict:
    out = {
        "name": "Breakout Repos Index",
        "description": ("Always-on index of fast-rising GitHub repositories, rescanned about every 5 hours, "
                        "with star history. Each successful call to a charged endpoint is billed once."),
        "endpoints": {
            "GET /breakouts": "fast-rising repos, filtered and ranked (charged). Parameters: " + ", ".join(QUERY_KEYS),
            "GET /repo?name=owner/name": "one repo with its star history (charged)",
            "POST /mcp": "MCP server (streamable HTTP); each tool call is charged",
            "GET /health": "status (free)",
        },
    }
    if index.ready:
        out.update(index.meta())
    return out


class Handler(BaseHTTPRequestHandler):
    server_version = "breakout-index/1.0"
    protocol_version = "HTTP/1.1"
    index: BreakoutIndex
    charge: Charger

    def log_message(self, fmt: str, *args: Any) -> None:  # route stdlib logs to our logger
        log.debug("%s %s", self.address_string(), fmt % args)

    # --- helpers -----------------------------------------------------------------------
    def _send(self, status: int, payload: Any, *, content_type: str = "application/json") -> None:
        body = payload if isinstance(payload, bytes) else (
            json.dumps(payload, ensure_ascii=False, indent=None, separators=(",", ":")) + "\n").encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", f"{content_type}; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _error(self, status: int, message: str) -> None:
        self._send(status, {"error": {"status": status, "message": message}})

    def _bill(self) -> None:
        self.charge(self.headers.get(REQUEST_ID_HEADER), EVENT_NAME)

    # --- GET ---------------------------------------------------------------------------
    def do_HEAD(self) -> None:
        self.do_GET()

    def do_GET(self) -> None:
        if self.headers.get(READINESS_HEADER):
            self._send(200, b"ok\n", content_type="text/plain")
            return
        url = urlsplit(self.path)
        path = url.path.rstrip("/") or "/"
        try:
            params = parse_qs(url.query, keep_blank_values=True)
            if path == "/":
                self._send(200, overview(self.index))
            elif path == "/health":
                self._send(200, self.index.health())
            elif path == "/breakouts":
                result = self.index.breakouts(parse_query(params))
                if result["count"]:
                    self._bill()
                self._send(200, result)
            elif path == "/repo":
                unknown = sorted(set(params) - {"name"})
                if unknown or len(params.get("name", [])) != 1:
                    raise ValueError("give exactly one parameter: name, e.g. /repo?name=owner/name")
                found = self.index.repo(params["name"][0])
                if found is None:
                    raise HttpError(404, "this repo is not in the index; GET /breakouts lists the ones tracked")
                self._bill()
                self._send(200, found)
            elif path == "/mcp":
                self._error(405, "use POST for MCP requests")
            else:
                raise HttpError(404, "not found; see GET / for the endpoints")
        except ChargeError as e:
            self._error(402, f"the call could not be charged ({e}), so no data was returned")
        except HttpError as e:
            self._error(e.status, e.message)
        except LookupError as e:
            self._error(503, f"{e}. Nothing was charged.")
        except ValueError as e:
            self._error(400, f"{e}. Nothing was charged.")
        except Exception:  # noqa: BLE001
            log.exception("request failed")
            self._error(500, "internal error. Nothing was charged.")

    # --- POST /mcp ---------------------------------------------------------------------
    def do_POST(self) -> None:
        path = urlsplit(self.path).path.rstrip("/")
        if path != "/mcp":
            self._error(404, "not found; POST is only for /mcp")
            return
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = -1
        if length <= 0 or length > MAX_BODY:
            self._send(400, _rpc_error(None, -32600, "request body missing or too large"))
            return
        try:
            message = json.loads(self.rfile.read(length).decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            self._send(400, _rpc_error(None, -32700, "parse error"))
            return
        if isinstance(message, list):  # JSON-RPC batch (older MCP clients)
            replies = [r for r in (self._rpc(m) for m in message) if r is not None]
            if replies:
                self._send(200, replies)
            else:
                self._send(202, b"", content_type="application/json")
            return
        reply = self._rpc(message)
        if reply is None:
            self._send(202, b"", content_type="application/json")
        else:
            self._send(200, reply)

    def _rpc(self, msg: Any) -> dict | None:
        if not isinstance(msg, dict) or msg.get("jsonrpc") != "2.0" or not isinstance(msg.get("method"), str):
            if isinstance(msg, dict) and "method" not in msg and ("result" in msg or "error" in msg):
                return None  # a client's response to us; nothing to do
            return _rpc_error(msg.get("id") if isinstance(msg, dict) else None, -32600, "invalid request")
        method, rid, params = msg["method"], msg.get("id"), msg.get("params") or {}
        is_notification = "id" not in msg
        if is_notification:
            return None
        if method == "initialize":
            asked = params.get("protocolVersion") if isinstance(params, dict) else None
            version = asked if asked in MCP_VERSIONS else MCP_VERSIONS[1]
            return _rpc_result(rid, {
                "protocolVersion": version,
                "capabilities": {"tools": {"listChanged": False}},
                "serverInfo": {"name": SERVER_NAME, "title": "Breakout Repos Index", "version": SERVER_VERSION},
                "instructions": ("Fast-rising GitHub repositories with scores and star history. Use "
                                 "find_breakout_repos to see what is taking off, get_repo_history for one repo."),
            })
        if method == "ping":
            return _rpc_result(rid, {})
        if method == "tools/list":
            return _rpc_result(rid, {"tools": TOOLS})
        if method == "tools/call":
            if not isinstance(params, dict) or not isinstance(params.get("name"), str):
                return _rpc_error(rid, -32602, "params.name is required")
            name = params["name"]
            if name not in {t["name"] for t in TOOLS}:
                return _rpc_error(rid, -32602, f"unknown tool: {name}")
            try:
                result = call_tool(self.index, name, params.get("arguments"))
            except (ValueError, LookupError) as e:
                return _rpc_result(rid, {"content": [{"type": "text", "text": f"Error: {e}. Nothing was charged."}],
                                         "isError": True})
            if _is_empty(result):
                return _rpc_result(rid, {"content": [{"type": "text", "text": json.dumps(result, ensure_ascii=False)}],
                                         "structuredContent": result, "isError": False})
            try:
                self._bill()
            except ChargeError as e:
                return _rpc_result(rid, {"content": [{"type": "text", "text": f"Error: the call could not be charged ({e}), so no data was returned."}],
                                         "isError": True})
            return _rpc_result(rid, {"content": [{"type": "text", "text": json.dumps(result, ensure_ascii=False)}],
                                     "structuredContent": result, "isError": False})
        if method in ("resources/list", "prompts/list"):
            return _rpc_result(rid, {method.split("/")[0]: []})
        return _rpc_error(rid, -32601, f"method not found: {method}")


def _is_empty(result: dict) -> bool:
    """Nothing matched: not charged."""
    return result.get("count") == 0 or ("result" in result and result["result"] is None)


def _rpc_result(rid: Any, result: dict) -> dict:
    return {"jsonrpc": "2.0", "id": rid, "result": result}


def _rpc_error(rid: Any, code: int, message: str) -> dict:
    return {"jsonrpc": "2.0", "id": rid, "error": {"code": code, "message": message}}


def make_server(index: BreakoutIndex, charge: Charger, *, host: str = "0.0.0.0", port: int = 4321) -> ThreadingHTTPServer:
    handler = type("BoundHandler", (Handler,), {"index": index, "charge": staticmethod(charge)})
    server = ThreadingHTTPServer((host, port), handler)
    server.daemon_threads = True
    return server


def serve_in_thread(server: ThreadingHTTPServer) -> threading.Thread:
    t = threading.Thread(target=server.serve_forever, name="http", daemon=True)
    t.start()
    return t
