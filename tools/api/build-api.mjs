// Build the public LLM price API from docs/prices.js (the single price list the free tools use).
//
// Output: docs/api/llm-prices.json  -> https://pele360.github.io/opportunity-radar/api/llm-prices.json
//         mcp-server/llm-prices.json (bundled offline snapshot for the MCP server)
//         llm-prices-actor/src/llm-prices.json (fallback copy bundled in the Apify Actor image)
//         llm-prices-index-actor/src/llm-prices.json (same fallback copy for the Prices Index Actor)
//
//   node tools/api/build-api.mjs          # write both files
//   node tools/api/build-api.mjs --check  # exit 1 if either file is stale (CI)
//
// Re-run after every edit of docs/prices.js (same moment as tools/prerender/prerender.mjs).
// No timestamps other than the prices' own "checked" date, so the output only changes when prices do.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SRC = path.join(ROOT, "docs/prices.js");
const OUTS = [
  path.join(ROOT, "docs/api/llm-prices.json"),
  path.join(ROOT, "mcp-server/llm-prices.json"),
  path.join(ROOT, "llm-prices-actor/src/llm-prices.json"),
  path.join(ROOT, "llm-prices-index-actor/src/llm-prices.json"),
];

export function loadPrices(file = SRC) {
  const ctx = vm.createContext({});
  return vm.runInContext(fs.readFileSync(file, "utf8") + "\n;({ PRICES_CHECKED, PRESETS, SOURCES })", ctx);
}

function slug(provider, model) {
  // Stable id: provider + model name without the parenthesised note, e.g. "anthropic/claude-opus-5-5".
  const base = model.replace(/\(.*?\)/g, "").trim();
  return `${provider}/${base}`.toLowerCase().replace(/[^a-z0-9/]+/g, "-").replace(/-+$/g, "").replace(/-\//g, "/");
}

// An announced price change (prices.js `next`) -> { effective: "YYYY-MM-DD", input_usd_per_1m, output_usd_per_1m }, else null.
function scheduledChange(p) {
  if (!p.next) return null;
  const { from, input, output } = p.next;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from || "") || Number.isNaN(Date.parse(from + "T00:00:00Z"))) throw new Error(`bad next.from for ${p.model}`);
  if (!(input >= 0 && output >= 0)) throw new Error(`bad next price for ${p.model}`);
  return { effective: from, input_usd_per_1m: input, output_usd_per_1m: output };
}

export function buildApi({ PRICES_CHECKED, PRESETS, SOURCES }) {
  const models = PRESETS.map((p) => {
    const note = (p.model.match(/\((.*?)\)/) || [])[1] || null;
    return {
      id: slug(p.provider, p.model),
      provider: p.provider,
      model: p.model.replace(/\(.*?\)/g, "").trim(),
      note,
      input_usd_per_1m: p.input,
      output_usd_per_1m: p.output,
      size: p.size,
      scheduled_change: scheduledChange(p),
    };
  });
  const ids = new Set(models.map((m) => m.id));
  if (ids.size !== models.length) throw new Error("duplicate model ids in docs/prices.js");
  for (const m of models) {
    if (!(m.input_usd_per_1m >= 0 && m.output_usd_per_1m >= 0)) throw new Error(`bad price for ${m.id}`);
  }
  return {
    schema: "https://pele360.github.io/opportunity-radar/api/llm-prices.json#v1",
    description: "Standard (non-batch, non-cached) list prices in USD per 1M tokens, copied from the providers' official pricing pages. models[].scheduled_change is a price change the provider has announced (from the UTC date 'effective'), or null. Always confirm on the official pages before you commit spend.",
    checked: PRICES_CHECKED,
    currency: "USD",
    unit: "per 1M tokens",
    sources: Object.fromEntries(SOURCES),
    calculator: "https://pele360.github.io/opportunity-radar/llm-cost-calculator/",
    models,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const json = JSON.stringify(buildApi(loadPrices()), null, 2) + "\n";
  const check = process.argv.includes("--check");
  let stale = 0;
  for (const out of OUTS) {
    const cur = fs.existsSync(out) ? fs.readFileSync(out, "utf8") : null;
    if (cur === json) continue;
    if (check) { console.error(`STALE: ${path.relative(ROOT, out)} (run: node tools/api/build-api.mjs)`); stale++; continue; }
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, json);
    console.log(`wrote ${path.relative(ROOT, out)}`);
  }
  if (stale) process.exit(1);
  if (check) console.log("API files up to date");
}
