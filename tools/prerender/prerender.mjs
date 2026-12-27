// Pre-render the free tool pages so their numbers are in the HTML itself.
//
// Why: the tools fill their tables and results with JavaScript. Visitors see them, but crawlers,
// AI answer engines and link previews that do not run JavaScript saw empty tables and dashes
// (checked 2026-12-13 with a non-JS fetch of the live calculator and Arabic Token Tax pages).
//
// How: each page is opened in headless Chromium (en-US, UTC), its own scripts run, and the
// innerHTML of the listed elements is copied back into the HTML file. The page scripts still
// re-render on load, so visitors see exactly what they saw before; nothing is computed twice
// by hand, so the static copy cannot drift from the scripts' logic.
//
//   node tools/prerender/prerender.mjs          # update docs/*/index.html in place
//   node tools/prerender/prerender.mjs --check  # exit 1 if any page's static HTML is stale
//
// Re-run after editing docs/prices.js or regenerating docs/arabic-token-tax/samples.js.
// Only list elements whose content the page script REPLACES (innerHTML/textContent);
// never ones it appends to (e.g. the model picker's provider <select>).
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// CommonJS require so a global Playwright install (NODE_PATH) works too: npm i playwright
const { chromium } = createRequire(import.meta.url)("playwright");
const DOCS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../docs");
const PAGES = {
  "llm-cost-calculator": ["preset", "perReq", "perDayCost", "perMonth", "perYear", "nextNote", "compare", "checked", "sources"],
  "token-counter": ["compare", "checked", "sources"],
  "model-picker": ["pickName", "pickMonth", "pickK", "why", "alts", "table", "checked", "sources"],
  "ai-chatbot-cost": ["preset", "perConv", "perMonth", "humanMonth", "share", "resMonth", "resApi", "resDiff", "compare", "checked", "sources"],
  "ai-content-cost": ["preset", "perPiece", "perMonth", "perYear", "wordsMonth", "compare", "checked", "sources"],
  "ai-translation-cost": ["preset", "per1k", "perMonth", "humanMonth", "share", "compare", "checked", "sources"],
  "ai-agent-cost": ["preset", "perTask", "perMonth", "humanMonth", "share", "largest", "compare", "checked", "sources"],
  "rag-cost-calculator": ["preset", "perQ", "perMonth", "allMonth", "humanMonth", "share", "sizes", "compare", "checked", "sources"],
  "ai-document-summary-cost": ["preset", "perDoc", "perMonth", "humanMonth", "share", "docTok", "fit", "compare", "checked", "sources"],
  "feasibility-calculator": ["verdict", "rows", "cash"],
  "zatca-qr": ["readOut", "genOut"],
  "zatca-wave-25": ["result"],
  "sell-company-data": ["result"],
  "amount-in-words": ["out", "batchOut"],
  "remove-tashkeel": ["out"],
  "fix-arabic-text": ["out", "pdfOut"],
  "arabic-reshaper": ["out"],
  "api": ["count", "models", "checked", "sources"],
  "arabic-token-tax": ["r_o200k", "r_cl100k", "d_o200k", "d_cl100k", "ar_o200k", "ar_cl100k", "measured", "lib", "rows", "bills"],
};
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json" };

function serve() {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/opportunity-radar/, "");
    if (p.endsWith("/")) p += "index.html";
    const file = path.join(DOCS, p);
    if (!file.startsWith(DOCS) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}

async function grab(browser, url, ids, js) {
  const ctx = await browser.newContext({ javaScriptEnabled: js, locale: "en-US", timezoneId: "UTC" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(url, { waitUntil: "networkidle" });
  const out = await page.evaluate((ids) => Object.fromEntries(ids.map((id) => {
    const el = document.getElementById(id);
    return [id, el ? el.innerHTML : null];
  })), ids);
  await ctx.close();
  if (errors.length) throw new Error(url + " JS errors: " + errors.join("; "));
  return out;
}

// Replace the inner HTML of the element with id="<id>" in the source text.
function inject(src, id, html) {
  const open = new RegExp('<([a-zA-Z0-9]+)\\b[^>]*\\bid="' + id + '"[^>]*>');
  const m = open.exec(src);
  if (!m) throw new Error("no element with id=" + id);
  const tag = m[1], start = m.index + m[0].length;
  // Find the matching close tag, counting nested tags of the same name.
  const re = new RegExp("<(/?)" + tag + "\\b[^>]*>", "gi");
  re.lastIndex = start;
  let depth = 1, t;
  while ((t = re.exec(src))) {
    depth += t[1] ? -1 : 1;
    if (depth === 0) return src.slice(0, start) + html + src.slice(t.index);
  }
  throw new Error("no closing </" + tag + "> for id=" + id);
}

const check = process.argv.includes("--check");
const server = await serve();
const base = "http://127.0.0.1:" + server.address().port + "/opportunity-radar/";
const browser = await chromium.launch();
let stale = 0;
try {
  for (const [dir, ids] of Object.entries(PAGES)) {
    const url = base + dir + "/";
    const live = await grab(browser, url, ids, true);
    for (const id of ids) if (live[id] === null) throw new Error(dir + ": missing #" + id);
    if (check) {
      const stat = await grab(browser, url, ids, false);
      const bad = ids.filter((id) => stat[id] !== live[id]);
      if (bad.length) { stale++; console.log("STALE " + dir + ": " + bad.join(", ")); }
      else console.log("ok    " + dir + " (" + ids.length + " elements match the script output)");
    } else {
      const file = path.join(DOCS, dir, "index.html");
      let src = fs.readFileSync(file, "utf8");
      const before = src;
      for (const id of ids) src = inject(src, id, live[id]);
      if (src !== before) { fs.writeFileSync(file, src); console.log("wrote " + dir + "/index.html"); }
      else console.log("same  " + dir + "/index.html");
    }
  }
} finally {
  await browser.close();
  server.close();
}
if (stale) { console.log(stale + " page(s) stale: run node tools/prerender/prerender.mjs"); process.exit(1); }
