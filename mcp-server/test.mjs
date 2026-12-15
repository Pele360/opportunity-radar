// End-to-end test of the stdio MCP server: spawns it, speaks JSON-RPC, checks every tool.
//   node mcp-server/test.mjs
import { spawn } from "node:child_process";
import http from "node:http";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SERVER = path.join(HERE, "llm-prices-mcp.mjs");
const BUNDLED = JSON.parse(fs.readFileSync(path.join(HERE, "llm-prices.json"), "utf8"));

function start(env) {
  const p = spawn(process.execPath, [SERVER], { env: { ...process.env, ...env }, stdio: ["pipe", "pipe", "pipe"] });
  let buf = "";
  const waiting = new Map();
  const extra = [];
  p.stdout.on("data", (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      const msg = JSON.parse(line); // every stdout line must be valid JSON
      const key = Array.isArray(msg) ? "batch" : msg.id;
      if (waiting.has(key)) { waiting.get(key)(msg); waiting.delete(key); } else extra.push(msg);
    }
  });
  let n = 0;
  const rpc = (method, params) => new Promise((ok) => {
    const id = ++n; waiting.set(id, ok);
    p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
  const raw = (line, key) => new Promise((ok) => { waiting.set(key, ok); p.stdin.write(line + "\n"); });
  const notify = (method) => p.stdin.write(JSON.stringify({ jsonrpc: "2.0", method }) + "\n");
  return { p, rpc, raw, notify, extra, stop: () => p.kill() };
}

let passed = 0;
const ok = (name) => { passed++; console.log("ok -", name); };

// 1. Offline: protocol + all tools
{
  const s = start({ LLM_PRICES_OFFLINE: "1" });
  const init = await s.rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } });
  assert.equal(init.result.protocolVersion, "2025-06-18");
  assert.ok(init.result.capabilities.tools);
  const init2 = await s.rpc("initialize", { protocolVersion: "1999-01-01" });
  assert.equal(init2.result.protocolVersion, "2025-11-25");
  s.notify("notifications/initialized");
  ok("initialize + version negotiation");

  const list = await s.rpc("tools/list", {});
  assert.deepEqual(list.result.tools.map((t) => t.name), ["list_models", "estimate_cost", "compare_costs"]);
  for (const t of list.result.tools) assert.equal(t.inputSchema.type, "object");
  ok("tools/list");

  const lm = await s.rpc("tools/call", { name: "list_models", arguments: {} });
  assert.equal(lm.result.isError, false);
  assert.equal(lm.result.structuredContent.models.length, BUNDLED.models.length);
  assert.equal(lm.result.structuredContent.source, "bundled snapshot");
  assert.match(lm.result.content[0].text, /Prices checked \d{4}-\d{2}-\d{2}/);
  const lmA = await s.rpc("tools/call", { name: "list_models", arguments: { provider: "anthropic", size: "fast" } });
  assert.ok(lmA.result.structuredContent.models.every((m) => m.provider === "Anthropic" && m.size === "fast"));
  ok("list_models (+ filters)");

  // Hand-computed from the bundled list: first model, 1000 in + 500 out, 1000 requests
  const m0 = BUNDLED.models[0];
  const per = (1000 * m0.input_usd_per_1m + 500 * m0.output_usd_per_1m) / 1e6;
  const ec = await s.rpc("tools/call", { name: "estimate_cost", arguments: { model: m0.id, input_tokens: 1000, output_tokens: 500, requests: 1000 } });
  assert.equal(ec.result.isError, false);
  assert.ok(Math.abs(ec.result.structuredContent.total_usd - per * 1000) < 1e-6);
  ok(`estimate_cost by id (${m0.id}: ${ec.result.structuredContent.total_usd})`);

  const sonnet = BUNDLED.models.filter((m) => m.model.toLowerCase().includes("sonnet"));
  const byName = await s.rpc("tools/call", { name: "estimate_cost", arguments: { model: "sonnet", input_tokens: 10, output_tokens: 10 } });
  assert.equal(byName.result.isError, sonnet.length !== 1);
  const amb = await s.rpc("tools/call", { name: "estimate_cost", arguments: { model: "gpt", input_tokens: 1, output_tokens: 1 } });
  assert.equal(amb.result.isError, true);
  assert.match(amb.result.content[0].text, /matches \d+ models/);
  const none = await s.rpc("tools/call", { name: "estimate_cost", arguments: { model: "nope-9000", input_tokens: 1, output_tokens: 1 } });
  assert.equal(none.result.isError, true);
  const neg = await s.rpc("tools/call", { name: "estimate_cost", arguments: { model: m0.id, input_tokens: -5, output_tokens: 1 } });
  assert.equal(neg.result.isError, true);
  ok("estimate_cost name match, ambiguity, unknown model, bad numbers");

  const cc = await s.rpc("tools/call", { name: "compare_costs", arguments: { input_tokens: 2000, output_tokens: 300, requests: 30000 } });
  const totals = cc.result.structuredContent.results.map((r) => r.total_usd);
  assert.equal(totals.length, BUNDLED.models.length);
  assert.deepEqual(totals, [...totals].sort((a, b) => a - b));
  ok(`compare_costs sorted (cheapest ${cc.result.structuredContent.results[0].id})`);

  const unk = await s.rpc("tools/call", { name: "nope", arguments: {} });
  assert.equal(unk.error.code, -32602);
  const mnf = await s.rpc("resources/list", {});
  assert.equal(mnf.error.code, -32601);
  const pong = await s.rpc("ping", {});
  assert.deepEqual(pong.result, {});
  const parse = await s.raw("{not json", null);
  assert.equal(parse.error.code, -32700);
  const batch = await s.raw(JSON.stringify([{ jsonrpc: "2.0", id: 900, method: "ping" }, { jsonrpc: "2.0", method: "notifications/initialized" }]), "batch");
  assert.equal(batch.length, 1);
  assert.equal(s.extra.length, 0, "no unsolicited output (notifications must not be answered)");
  ok("errors, ping, parse error, batch, no replies to notifications");
  s.stop();
}

// 2. Live list is used when reachable and valid; falls back when not
{
  const live = { ...BUNDLED, checked: "2099-01-01", models: [{ ...BUNDLED.models[0], input_usd_per_1m: 1, output_usd_per_1m: 2 }] };
  const srv = http.createServer((req, res) => {
    if (req.url === "/good.json") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify(live)); }
    if (req.url === "/bad.json") { res.writeHead(200); return res.end(JSON.stringify({ hello: 1 })); }
    res.writeHead(404); res.end();
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${srv.address().port}`;

  const s1 = start({ LLM_PRICES_URL: `${base}/good.json` });
  const r1 = await s1.rpc("tools/call", { name: "list_models", arguments: {} });
  assert.equal(r1.result.structuredContent.source, "live price list");
  assert.equal(r1.result.structuredContent.checked, "2099-01-01");
  assert.equal(r1.result.structuredContent.models.length, 1);
  s1.stop();
  ok("live price list used when valid");

  for (const p of ["/bad.json", "/missing.json"]) {
    const s2 = start({ LLM_PRICES_URL: `${base}${p}` });
    const r2 = await s2.rpc("tools/call", { name: "list_models", arguments: {} });
    assert.equal(r2.result.structuredContent.source, "bundled snapshot");
    assert.equal(r2.result.structuredContent.models.length, BUNDLED.models.length);
    s2.stop();
  }
  ok("falls back to bundled snapshot on bad / missing live list");
  srv.close();
}

// 3. Announced price changes (models[].scheduled_change) apply by themselves on their date
{
  assert.ok(BUNDLED.models.every((m) => "scheduled_change" in m), "every model carries scheduled_change (object or null)");
  const base = BUNDLED.models[0];
  const list = { ...BUNDLED, checked: "2099-01-01", models: [
    { ...base, id: "x/changing", model: "Changing", note: null, input_usd_per_1m: 1, output_usd_per_1m: 2,
      scheduled_change: { effective: "2030-06-01", input_usd_per_1m: 3, output_usd_per_1m: 6 } },
    { ...base, id: "x/steady", model: "Steady", note: null, input_usd_per_1m: 2, output_usd_per_1m: 2, scheduled_change: null },
  ] };
  const srv = http.createServer((req, res) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(list)); });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${srv.address().port}/list.json`;
  const args = { model: "x/changing", input_tokens: 1e6, output_tokens: 1e6 };

  const before = start({ LLM_PRICES_URL: url, LLM_PRICES_TODAY: "2030-05-31" });
  const b = await before.rpc("tools/call", { name: "estimate_cost", arguments: args });
  assert.equal(b.result.structuredContent.total_usd, 3);
  assert.equal(b.result.structuredContent.priced_for, "2030-05-31");
  assert.match(b.result.content[0].text, /changes to \$3\/\$6 on 2030-06-01/);
  const bc = await before.rpc("tools/call", { name: "compare_costs", arguments: { input_tokens: 1e6, output_tokens: 1e6 } });
  assert.deepEqual(bc.result.structuredContent.results.map((r) => r.id), ["x/changing", "x/steady"]);
  before.stop();
  ok("before the date: current price + upcoming change shown");

  const after = start({ LLM_PRICES_URL: url, LLM_PRICES_TODAY: "2030-06-01" });
  const a = await after.rpc("tools/call", { name: "estimate_cost", arguments: args });
  assert.equal(a.result.structuredContent.total_usd, 9);
  assert.equal(a.result.structuredContent.note, "price since 2030-06-01");
  assert.equal(a.result.structuredContent.scheduled_change, null);
  const ac = await after.rpc("tools/call", { name: "compare_costs", arguments: { input_tokens: 1e6, output_tokens: 1e6 } });
  assert.deepEqual(ac.result.structuredContent.results.map((r) => r.id), ["x/steady", "x/changing"]);
  const al = await after.rpc("tools/call", { name: "list_models", arguments: {} });
  assert.equal(al.result.structuredContent.models[0].input_usd_per_1m, 3);
  after.stop();
  ok("on/after the date: new price used by every tool");
  srv.close();
}

console.log(`\n${passed} checks passed`);
