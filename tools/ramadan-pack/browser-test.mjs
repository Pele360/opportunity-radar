// End-to-end check in Chromium: free printing, buying key accepted / refused / Gumroad unreachable, name never sent.
//   node tools/ramadan-pack/browser-test.mjs     (needs Playwright)
import { createRequire } from "node:module"; import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright"), root = fileURLToPath(new URL("../../docs", import.meta.url));
const TYPE = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": TYPE[path.extname(f)] || "text/plain" }); r.end(e ? "" : d); }); });
await new Promise((k) => srv.listen(0, k)); const base = `http://localhost:${srv.address().port}/ramadan-activity-pack/`;
const b = await chromium.launch(); let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log("FAIL", m); } };
const KEYTEXT = "ABCDEF01-ABCDEF02-ABCDEF03-ABCDEF04", NAME = "Zzyzxia";
async function open(lang, sale, gumroad, width = 1280) {
  const c = await b.newContext({ viewport: { width, height: 900 } }), p = await c.newPage(), sent = [], errors = [];
  p.on("pageerror", (e) => errors.push(e.message)); p.on("request", (r) => { if (!r.url().startsWith("data:")) sent.push(r.url() + " " + (r.postData() || "")); });
  await p.route("https://api.gumroad.com/**", (r) => gumroad ? r.fulfill({ status: gumroad[0], headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body: JSON.stringify(gumroad[1]) }) : r.abort());
  await p.addInitScript((on) => { window.print = () => { window.printed = document.querySelectorAll("#print .sheet").length; }; if (on) window.PACK_SALE = { PRODUCT_ID: "test==", PRODUCT_URL: "https://example.gumroad.com/l/x", PRICE: "$6" }; }, sale);
  await p.goto(base + lang); await p.fill("#name", NAME); await p.waitForTimeout(350);
  return { p, sent, errors, c };
}
const press = async (p, sel) => { await p.evaluate("window.printed=0"); await p.click(sel); await p.waitForFunction("window.printed>0"); return p.evaluate("window.printed"); };
for (const lang of ["", "fr/", "de/", "nl/", "ar/"]) for (const w of [1280, 360]) {
  const { p, sent, errors, c } = await open(lang, false, null, w);
  ok((await p.textContent("#hero h2")).includes(NAME), lang + " live preview");
  ok(await p.isVisible("#offsale") && !(await p.isVisible("#buy")) && !(await p.isVisible("#owned")), lang + " not on sale state");
  ok(await press(p, "#printBtn") === 5, lang + " free print = cover, tracker, 3 days");
  ok(await p.evaluate("document.documentElement.scrollWidth<=innerWidth"), lang + w + " sideways scroll");
  ok(!errors.length, lang + errors); ok(sent.every((s) => s.startsWith(base.replace(/\/ramadan.*/, "")) && !s.includes(NAME)), lang + " nothing sent");
  await c.close();
}
const good = [200, { success: true, purchase: { email: "x@example.com" } }];
for (const [label, answer, unlocks] of [["valid", good, true], ["refunded", [200, { success: true, purchase: { refunded: true } }], false], ["unknown key", [404, { success: false, message: "no" }], false], ["Gumroad unreachable", null, true], ["Gumroad busy", [429, {}], true]]) {
  const { p, sent, errors, c } = await open("", true, answer);
  ok(await p.isVisible("#buy") && (await p.textContent("#price")) === "$6" && (await p.getAttribute("#buyLink", "href")).includes("gumroad"), label + " buy box");
  await p.fill("#key", "nonsense"); await p.click("#keyForm button"); ok(!sent.some((s) => s.includes("nonsense")) && await p.isVisible("#buy"), label + " bad key not sent");
  await p.fill("#key", KEYTEXT); await p.click("#keyForm button"); await p.waitForTimeout(400);
  ok(await p.isVisible("#owned") === unlocks, label + " unlock state");
  if (unlocks) { ok(await press(p, "#printAll") === 36, label + " full print"); ok(await p.locator("#pages .locked").count() === 0, label + " no locked pages"); await p.reload(); await p.waitForTimeout(400); ok(await p.isVisible("#owned"), label + " stays after reload"); }
  ok(!sent.some((s) => s.includes(NAME)), label + " name not sent"); ok(!errors.length, label + errors); await c.close();
}
// A provisional unlock ends at the first real refusal.
{ const { p, c } = await open("", true, [404, { success: false }]); await p.evaluate((k) => localStorage.setItem("pele360.ramadan", JSON.stringify({ key: k, checked: false, since: Date.now() })), KEYTEXT); await p.reload(); await p.waitForTimeout(500); ok(await p.isVisible("#buy"), "fake key ends once Gumroad answers"); await c.close(); }
await b.close(); srv.close(); console.log(`${n - bad}/${n} browser checks passed`); process.exit(bad ? 1 : 0);
