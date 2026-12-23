"""HTTP server for the index (Apify Standby mode). Standard library only.

Routes (GET unless noted). Charged routes call `charge` once, before the response is sent, and only
when the answer has data; bad input, no matching model, unknown models and errors are never charged.

  /            readiness probe (header x-apify-container-server-readiness-probe) or a free overview
  /health      free: price list date, model count, last refresh
  /prices      charged: filtered, ranked models (same parameters as the LLM API Prices Actor)
  /cheapest    charged: the single cheapest model for the filters and workload
  /model?id=   charged: one model by id, e.g. anthropic/claude-sonnet-5-5
  /changes     charged: price changes announced by providers and changes seen by the index
  /mcp  (POST) MCP over streamable HTTP, stateless JSON; each tools/call is charged
"""
from __future__ import annotations

import json
import logging
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Callable
from urllib.parse import parse_qs, urlsplit

from .index import QUERY_KEYS, PriceIndex, parse_query
from .prices import normalize_input

log = logging.getLogger("llm-prices-index")

EVENT_NAME = "api-call"
READINESS_HEADER = "x-apify-container-server-readiness-probe"
REQUEST_ID_HEADER = "x-actor-request-id"
SERVER_NAME = "llm-prices-index"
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
    "provider": {"type": "string", "description": "Anthropic, OpenAI or Google; comma-separate several. Empty = all."},
    "modelContains": {"type": "string", "description": "Keep models whose name or id contains this text, e.g. claude, gpt-5, flash."},
    "sizeClass": {"type": "string", "enum": ["any", "flagship", "balanced", "fast"], "description": "Size class filter."},
    "maxInputPricePer1M": {"type": "number", "minimum": 0, "description": "Drop models above this input price (USD per 1M tokens)."},
    "maxOutputPricePer1M": {"type": "number", "minimum": 0, "description": "Drop models above this output price (USD per 1M tokens)."},
    "inputTokensPerRequest": {"type": "integer", "minimum": 0, "description": "Average prompt tokens per request (default 1000)."},
    "outputTokensPerRequest": {"type": "integer", "minimum": 0, "description": "Average response tokens per request (default 500)."},
    "requestsPerMonth": {"type": "integer", "minimum": 0, "description": "Requests per month (default 10000); 0 = prices only."},
    "sortBy": {"type": "string", "enum": ["monthlyCost", "inputPrice", "outputPrice"], "description": "Ranking, always cheapest first."},
    "maxResults": {"type": "integer", "minimum": 1, "maximum": 1000, "description": "Most models to return (default 50)."},
}
assert set(_FILTER_PROPS) == set(QUERY_KEYS)
_CHEAPEST_PROPS = {k: v for k, v in _FILTER_PROPS.items() if k != "maxResults"}

TOOLS: list[dict] = [
    {
        "name": "get_llm_prices",
        "title": "LLM API prices, cheapest first",
        "description": ("Current official list prices (USD per 1M input and output tokens) for Claude, GPT and Gemini "
                        "API models, filtered and ranked cheapest first, with cost per request and per month for a workload."),
        "inputSchema": {"type": "object", "properties": _FILTER_PROPS, "additionalProperties": False},
        "annotations": {"readOnlyHint": True, "openWorldHint": False},
    },
    {
        "name": "cheapest_llm_model",
        "title": "Cheapest LLM for a workload",
        "description": "The single cheapest Claude, GPT or Gemini model for the filters and workload given.",
        "inputSchema": {"type": "object", "properties": _CHEAPEST_PROPS, "additionalProperties": False},
        "annotations": {"readOnlyHint": True, "openWorldHint": False},
    },
    {
        "name": "get_llm_model_price",
        "title": "Price of one LLM model",
        "description": "Official list price of one model by id, e.g. anthropic/claude-sonnet-5-5 or google/gemini-3-8-flash.",
        "inputSchema": {"type": "object", "properties": {"id": {"type": "string", "description": "Model id."}},
                        "required": ["id"], "additionalProperties": False},
        "annotations": {"readOnlyHint": True, "openWorldHint": False},
    },
    {
        "name": "get_llm_price_changes",
        "title": "LLM price changes",
        "description": ("Price changes the providers have announced (with the date they start) and price changes this "
                        "index has seen, newest first."),
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
        "annotations": {"readOnlyHint": True, "openWorldHint": False},
    },
]


def _opts_from_args(args: dict, *, allowed: set[str]) -> dict:
    unknown = sorted(set(args) - allowed)
    if unknown:
        raise ValueError("unknown argument(s): " + ", ".join(unknown))
    return normalize_input(args)


def call_tool(index: PriceIndex, name: str, args: Any) -> dict:
    """Run one MCP tool. Raises ValueError for bad arguments, LookupError for unknown tools/models."""
    if args is None:
        args = {}
    if not isinstance(args, dict):
        raise ValueError("arguments must be an object")
    if name == "get_llm_prices":
        return index.prices(_opts_from_args(args, allowed=set(_FILTER_PROPS)))
    if name == "cheapest_llm_model":
        return index.cheapest(_opts_from_args(args, allowed=set(_CHEAPEST_PROPS)))
    if name == "get_llm_model_price":
        unknown = sorted(set(args) - {"id"})
        if unknown:
            raise ValueError("unknown argument(s): " + ", ".join(unknown))
        found = index.model(str(args.get("id") or ""))
        if found is None:
            raise LookupError("no model with that id; known ids: " + ", ".join(index.model_ids()))
        return found
    if name == "get_llm_price_changes":
        if args:
            raise ValueError("this tool takes no arguments")
        return index.changes()
    raise LookupError(f"unknown tool: {name}")


# ---------------------------------------------------------------------------------------------
def overview(index: PriceIndex) -> dict:
    return {
        "name": "LLM Prices Index",
        "description": ("Cached, always-on index of official Claude, GPT and Gemini API list prices. "
                        "Each successful call to a charged endpoint is billed once."),
        **index.meta(),
        "endpoints": {
            "GET /prices": "filtered models ranked cheapest first (charged). Parameters: " + ", ".join(QUERY_KEYS),
            "GET /cheapest": "the cheapest model for the filters and workload (charged)",
            "GET /model?id=anthropic/claude-sonnet-5-5": "one model (charged)",
            "GET /changes": "announced and observed price changes (charged)",
            "POST /mcp": "MCP server (streamable HTTP); each tool call is charged",
            "GET /health": "status (free)",
        },
    }


class Handler(BaseHTTPRequestHandler):
    server_version = "llm-prices-index/1.0"
    protocol_version = "HTTP/1.1"
    index: PriceIndex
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
            elif path == "/prices":
                result = self.index.prices(parse_query(params))
                if result["count"]:
                    self._bill()
                self._send(200, result)
            elif path == "/cheapest":
                if "maxResults" in params:
                    raise ValueError("maxResults is not used by /cheapest")
                result = self.index.cheapest(parse_query(params))
                if result["result"] is not None:
                    self._bill()
                self._send(200, result)
            elif path == "/model":
                unknown = sorted(set(params) - {"id"})
                if unknown or len(params.get("id", [])) != 1:
                    raise ValueError("give exactly one parameter: id, e.g. /model?id=anthropic/claude-sonnet-5-5")
                found = self.index.model(params["id"][0])
                if found is None:
                    raise HttpError(404, "no model with that id; known ids: " + ", ".join(self.index.model_ids()))
                self._bill()
                self._send(200, found)
            elif path == "/changes":
                if params:
                    raise ValueError("/changes takes no parameters")
                result = self.index.changes()
                self._bill()
                self._send(200, result)
            elif path == "/mcp":
                self._error(405, "use POST for MCP requests")
            else:
                raise HttpError(404, "not found; see GET / for the endpoints")
        except ChargeError as e:
            self._error(402, f"the call could not be charged ({e}), so no data was returned")
        except HttpError as e:
            self._error(e.status, e.message)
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
                "serverInfo": {"name": SERVER_NAME, "title": "LLM Prices Index", "version": SERVER_VERSION},
                "instructions": ("Official Claude, GPT and Gemini API list prices in USD per 1M tokens. Use "
                                 "cheapest_llm_model or get_llm_prices to pick a model on cost for a workload."),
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
    """No model matched: not charged, like the LLM API Prices Actor."""
    return result.get("count") == 0 or ("result" in result and result["result"] is None)


def _rpc_result(rid: Any, result: dict) -> dict:
    return {"jsonrpc": "2.0", "id": rid, "result": result}


def _rpc_error(rid: Any, code: int, message: str) -> dict:
    return {"jsonrpc": "2.0", "id": rid, "error": {"code": code, "message": message}}


def make_server(index: PriceIndex, charge: Charger, *, host: str = "0.0.0.0", port: int = 4321) -> ThreadingHTTPServer:
    handler = type("BoundHandler", (Handler,), {"index": index, "charge": staticmethod(charge)})
    server = ThreadingHTTPServer((host, port), handler)
    server.daemon_threads = True
    return server


def serve_in_thread(server: ThreadingHTTPServer) -> threading.Thread:
    t = threading.Thread(target=server.serve_forever, name="http", daemon=True)
    t.start()
    return t
