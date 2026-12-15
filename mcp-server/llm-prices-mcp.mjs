#!/usr/bin/env node
// LLM Prices MCP server: current Claude, GPT and Gemini API list prices + cost estimates, for any MCP client.
// Zero dependencies (Node 18+). Speaks MCP over stdio (newline-delimited JSON-RPC 2.0).
//
// Prices come from the free LLM API Cost Calculator's public price list:
//   https://pele360.github.io/opportunity-radar/api/llm-prices.json
// fetched at most every 6 hours, falling back to the snapshot bundled next to this file
// (llm-prices.json) when offline. Set LLM_PRICES_OFFLINE=1 to never touch the network.
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const VERSION = "0.2.1";
const LIVE_URL = process.env.LLM_PRICES_URL || "https://pele360.github.io/opportunity-radar/api/llm-prices.json";
const OFFLINE = process.env.LLM_PRICES_OFFLINE === "1";
const TTL_MS = 6 * 60 * 60 * 1000;
const PROTOCOLS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUNDLED = JSON.parse(fs.readFileSync(path.join(HERE, "llm-prices.json"), "utf8"));

let cache = { data: BUNDLED, source: "bundled snapshot", at: 0 };

// Today's UTC date (YYYY-MM-DD). LLM_PRICES_TODAY overrides it, for testing scheduled price changes.
function today() {
  const t = process.env.LLM_PRICES_TODAY;
  if (t && /^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  return new Date().toISOString().slice(0, 10);
}

// Price lists can carry an announced price change (models[].scheduled_change). Once its date has
// passed, use the new price, so a stale live list or the bundled snapshot still quotes the right one.
function current(m, day) {
  const ch = m.scheduled_change;
  if (!ch || !(day >= ch.effective) || !Number.isFinite(ch.input_usd_per_1m) || !Number.isFinite(ch.output_usd_per_1m)) return m;
  return { ...m, input_usd_per_1m: ch.input_usd_per_1m, output_usd_per_1m: ch.output_usd_per_1m,
    note: `price since ${ch.effective}`, scheduled_change: null, changed_on: ch.effective };
}

// Name + note, plus the upcoming change when the note doesn't already mention it.
function label(m) {
  const ch = m.scheduled_change;
  const notes = [m.note, ch && !(m.note || "").includes(ch.effective) ? `changes to $${ch.input_usd_per_1m}/$${ch.output_usd_per_1m} on ${ch.effective}` : null].filter(Boolean);
  return `${m.provider} ${m.model}${notes.length ? ` (${notes.join("; ")})` : ""}`;
}

function validPriceList(d) {
  return d && Array.isArray(d.models) && d.models.length > 0 &&
    d.models.every((m) => typeof m.id === "string" && Number.isFinite(m.input_usd_per_1m) && Number.isFinite(m.output_usd_per_1m));
}

async function prices() {
  if (OFFLINE || Date.now() - cache.at < TTL_MS) return cache;
  cache.at = Date.now(); // one attempt per TTL window, success or not
  try {
    const res = await fetch(LIVE_URL, { signal: AbortSignal.timeout(4000), headers: { "user-agent": `llm-prices-mcp/${VERSION}` } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const d = await res.json();
    if (!validPriceList(d)) throw new Error("unexpected format");
    cache = { data: d, source: "live price list", at: cache.at };
  } catch (e) {
    process.stderr.write(`llm-prices-mcp: live price list unavailable (${e.message}); using bundled snapshot\n`);
  }
  return cache;
}

// ---------- tools ----------
const num = (min) => ({ type: "number", minimum: min });
const FILTERS = {
  provider: { type: "string", description: "Only this provider: Anthropic, OpenAI or Google (case-insensitive)." },
  size: { type: "string", enum: ["flagship", "balanced", "fast"], description: "Only this size class (the provider's own positioning)." },
};
const TOOLS = [
  {
    name: "list_models",
    title: "List LLM API prices",
    description: "List current standard API list prices (USD per 1M input/output tokens) for Claude, GPT and Gemini models, with the date they were checked against the official pricing pages.",
    inputSchema: { type: "object", properties: { ...FILTERS }, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: "estimate_cost",
    title: "Estimate cost for one model",
    description: "Estimate the USD cost of a workload on one model: cost per request and in total. Model can be an id from list_models (e.g. 'anthropic/claude-sonnet-5-5') or part of a model name (e.g. 'sonnet').",
    inputSchema: {
      type: "object",
      properties: {
        model: { type: "string", description: "Model id or part of its name." },
        input_tokens: { ...num(0), description: "Input (prompt) tokens per request." },
        output_tokens: { ...num(0), description: "Output (completion) tokens per request." },
        requests: { ...num(0), description: "Number of requests (default 1). Use requests per month to get a monthly cost." },
      },
      required: ["model", "input_tokens", "output_tokens"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: "compare_costs",
    title: "Compare cost across models",
    description: "Rank every model by the USD cost of the same workload, cheapest first. Optionally filter by provider or size class.",
    inputSchema: {
      type: "object",
      properties: {
        input_tokens: { ...num(0), description: "Input (prompt) tokens per request." },
        output_tokens: { ...num(0), description: "Output (completion) tokens per request." },
        requests: { ...num(0), description: "Number of requests (default 1)." },
        ...FILTERS,
      },
      required: ["input_tokens", "output_tokens"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
];

class ToolError extends Error {}

function usd(x) {
  if (x === 0) return "$0";
  if (x < 0.01) return "$" + x.toPrecision(2);
  return "$" + x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function filtered(models, { provider, size } = {}) {
  return models.filter((m) =>
    (!provider || m.provider.toLowerCase() === String(provider).toLowerCase()) && (!size || m.size === size));
}

function needNumber(args, key, dflt) {
  const v = args[key] === undefined ? dflt : args[key];
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new ToolError(`'${key}' must be a number ≥ 0`);
  return v;
}

function findModel(models, q) {
  const s = String(q || "").trim().toLowerCase();
  if (!s) throw new ToolError("'model' is required");
  const exact = models.find((m) => m.id === s || m.model.toLowerCase() === s);
  if (exact) return exact;
  const hits = models.filter((m) => m.id.includes(s.replace(/\s+/g, "-")) || m.model.toLowerCase().includes(s));
  if (hits.length === 1) return hits[0];
  if (hits.length > 1) throw new ToolError(`'${q}' matches ${hits.length} models: ${hits.map((m) => m.id).join(", ")}. Use one id.`);
  throw new ToolError(`No model matches '${q}'. Known ids: ${models.map((m) => m.id).join(", ")}`);
}

function cost(m, inTok, outTok, reqs) {
  const perRequest = (inTok * m.input_usd_per_1m + outTok * m.output_usd_per_1m) / 1e6;
  return { id: m.id, provider: m.provider, model: m.model, note: m.note || null, scheduled_change: m.scheduled_change || null, per_request_usd: +perRequest.toFixed(8), total_usd: +(perRequest * reqs).toFixed(6) };
}

function footer(c) {
  const d = c.data;
  return `\nPrices checked ${d.checked} (${c.source}); standard list prices, no batch/caching discounts. Confirm on the official pages before you commit spend. Interactive calculator: ${d.calculator}`;
}

async function callTool(name, args = {}) {
  const c = await prices();
  const day = today();
  const models = c.data.models.map((m) => current(m, day));
  const meta = { checked: c.data.checked, source: c.source, sources: c.data.sources, priced_for: day };
  if (name === "list_models") {
    const rows = filtered(models, args);
    if (!rows.length) throw new ToolError("No models match those filters.");
    const text = rows.map((m) => `${m.id} — ${label(m)}: $${m.input_usd_per_1m} in / $${m.output_usd_per_1m} out per 1M tokens [${m.size}]`).join("\n");
    return { text: text + footer(c), structured: { ...meta, models: rows } };
  }
  if (name === "estimate_cost") {
    const m = findModel(models, args.model);
    const inTok = needNumber(args, "input_tokens"), outTok = needNumber(args, "output_tokens"), reqs = needNumber(args, "requests", 1);
    const r = cost(m, inTok, outTok, reqs);
    const text = `${label(m)}: ${usd(r.per_request_usd)} per request (${inTok} in + ${outTok} out tokens) × ${reqs} = ${usd(r.total_usd)}`;
    return { text: text + footer(c), structured: { ...meta, input_tokens: inTok, output_tokens: outTok, requests: reqs, ...r } };
  }
  if (name === "compare_costs") {
    const inTok = needNumber(args, "input_tokens"), outTok = needNumber(args, "output_tokens"), reqs = needNumber(args, "requests", 1);
    const byId = new Map(models.map((m) => [m.id, m]));
    const rows = filtered(models, args).map((m) => cost(m, inTok, outTok, reqs)).sort((a, b) => a.total_usd - b.total_usd);
    if (!rows.length) throw new ToolError("No models match those filters.");
    const text = `Cost of ${reqs} request(s) × (${inTok} in + ${outTok} out tokens), cheapest first:\n` +
      rows.map((r, i) => `${i + 1}. ${label(byId.get(r.id))}: ${usd(r.total_usd)} (${usd(r.per_request_usd)}/request)`).join("\n");
    return { text: text + footer(c), structured: { ...meta, input_tokens: inTok, output_tokens: outTok, requests: reqs, results: rows } };
  }
  return null;
}

// ---------- JSON-RPC over stdio ----------
const send = (msg) => process.stdout.write(JSON.stringify(msg) + "\n");
const reply = (id, result) => ({ jsonrpc: "2.0", id, result });
const fail = (id, code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });

export async function handle(msg) {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return msg && msg.id !== undefined ? fail(msg.id, -32600, "Invalid request") : null;
  }
  const { id, method, params = {} } = msg;
  if (id === undefined || id === null) return null; // notification (initialized, cancelled, ...): nothing to answer
  switch (method) {
    case "initialize": {
      const asked = params.protocolVersion;
      return reply(id, {
        protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "llm-prices", title: "LLM API Prices", version: VERSION },
        instructions: "Use list_models for current Claude/GPT/Gemini API list prices, estimate_cost for one model, compare_costs to rank models for a workload. Prices are standard list prices with a checked date; mention that date when quoting them.",
      });
    }
    case "ping": return reply(id, {});
    case "tools/list": return reply(id, { tools: TOOLS });
    case "tools/call": {
      if (!TOOLS.some((t) => t.name === params.name)) return fail(id, -32602, `Unknown tool: ${params.name}`);
      try {
        const out = await callTool(params.name, params.arguments || {});
        return reply(id, { content: [{ type: "text", text: out.text }], structuredContent: out.structured, isError: false });
      } catch (e) {
        if (!(e instanceof ToolError)) process.stderr.write(`llm-prices-mcp: ${e.stack}\n`);
        return reply(id, { content: [{ type: "text", text: e instanceof ToolError ? e.message : "Internal error" }], isError: true });
      }
    }
    default: return fail(id, -32601, `Method not found: ${method}`);
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on("line", async (line) => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch { return send(fail(null, -32700, "Parse error")); }
    if (Array.isArray(msg)) {
      const out = (await Promise.all(msg.map(handle))).filter(Boolean);
      if (out.length) send(out);
      return;
    }
    const out = await handle(msg);
    if (out) send(out);
  });
}
