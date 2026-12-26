// AI Chatbot Cost Calculator: per-resolution comparison card (added 26 Dec 2026).
//
// Checks, in headless Chromium:
//  1. Defaults: 3,000 conversations x 50% x $0.99 = $1,485; AI usage equals the main "AI per month";
//     difference = the two subtracted.
//  2. The card follows inputs (share 0 -> $0.00; share above 100 is capped at 100%; price 0 ->
//     difference shown as negative, i.e. the AI usage is dearer).
//  3. Every model in the selector: the card's AI usage figure matches the main per-month figure.
//  4. No script errors, and the card fits at 390px (nothing in it wider than the card or the screen).
//
//   node tools/chatbot-cost/test.mjs
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const DOCS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../docs");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json" };
let fails = 0, checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) { fails++; console.error("FAIL " + msg); } };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/opportunity-radar/, "");
  if (p.endsWith("/")) p += "index.html";
  const file = path.join(DOCS, p);
  if (!file.startsWith(DOCS) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/opportunity-radar/ai-chatbot-cost/`;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "en-US", timezoneId: "UTC" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
await page.goto(url, { waitUntil: "load" });
const txt = (id) => page.$eval("#" + id, (e) => e.textContent.trim());
const set = async (id, v) => { await page.fill("#" + id, String(v)); await page.dispatchEvent("#" + id, "input"); };
const val = (s) => (s.startsWith("−") ? -1 : 1) * parseFloat(s.replace(/[−$,]/g, ""));

ok(await txt("resMonth") === "$1,485", "default per-resolution month is $1,485, got " + await txt("resMonth"));
ok(await txt("resApi") === await txt("perMonth"), "card AI usage equals main AI per month");
ok(Math.abs(val(await txt("resDiff")) - (1485 - val(await txt("perMonth")))) < 1, "difference = per-resolution minus AI usage");
await set("resShare", 0);
ok(await txt("resMonth") === "$0.0000" || await txt("resMonth") === "$0.00" || val(await txt("resMonth")) === 0, "share 0 gives 0");
ok((await txt("resDiff")).startsWith("−"), "share 0: difference negative");
await set("resShare", 250);
ok(await txt("resMonth") === "$2,970", "share capped at 100%: 3,000 x $0.99 = $2,970, got " + await txt("resMonth"));
await set("resShare", 50); await set("resPrice", 0);
ok((await txt("resDiff")).startsWith("−"), "price 0: difference negative");
await set("resPrice", 0.99); await set("convs", 10000);
ok(await txt("resMonth") === "$4,950", "10,000 conversations: $4,950, got " + await txt("resMonth"));
const n = await page.$$eval("#preset option", (o) => o.length);
for (let i = 0; i < n; i++) {
  await page.selectOption("#preset", String(i)); await page.dispatchEvent("#preset", "input");
  ok(await txt("resApi") === await txt("perMonth"), `model ${i}: card AI usage equals main AI per month`);
}
// The new card itself must fit at 390px (page-wide overflow from fonts of the runner is only reported).
const fit = await page.evaluate(() => {
  const c = document.getElementById("perResolution"), r = c.getBoundingClientRect();
  const wide = [...c.querySelectorAll("*")].filter((e) => e.getBoundingClientRect().right > r.right + 1).map((e) => e.id || e.tagName);
  const page = [...document.body.querySelectorAll("*")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 5)
    .map((e) => e.tagName + (e.id ? "#" + e.id : "") + (e.className ? "." + e.className : ""));
  return { right: r.right, vw: innerWidth, sw: c.scrollWidth, cw: c.clientWidth, wide, page };
});
ok(fit.right <= fit.vw && fit.sw <= fit.cw && fit.wide.length === 0, "card fits at 390px: " + JSON.stringify(fit));
const sw = await page.evaluate(() => document.documentElement.scrollWidth);
if (sw > 390) console.log("info: page scrollWidth " + sw + " at 390px; elements past the edge: " + fit.page.join(", "));
ok(errors.length === 0, "no script errors: " + errors.join("; "));
await browser.close(); server.close();
console.log(`${checks - fails}/${checks} checks passed`);
process.exit(fails ? 1 : 0);
