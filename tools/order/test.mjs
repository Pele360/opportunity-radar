// Order page: every item can be chosen by link, builds the right email, fits a phone. node tools/order/test.mjs
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const root = path.resolve("docs"); let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.error("FAIL", m); } };
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const s = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); r.end(b); }); }).listen(0);
const base = `http://localhost:${s.address().port}/`;
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ["--no-sandbox"] } : {});
for (const w of [1280, 390]) {
  const p = await b.newPage({ viewport: { width: w, height: 900 } }); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(base + "order/", { waitUntil: "load" });
  const items = await p.$$eval("#item option", (o) => o.map((x) => x.value)); ok(items.length === await p.evaluate(() => Object.keys(ORDER_ITEMS).length), "all items listed");
  for (const i of items) {
    await p.goto(base + "order/?item=" + i, { waitUntil: "load" });
    ok(await p.$eval("#item", (e) => e.value) === i, i + " preselected");
    await p.click("#copy"); ok(!(await p.isVisible("#pv")), i + " needs a name");
    await p.fill("#name", "Test & Co <b>"); await p.fill("#note", "سطر أول\nline 2"); await p.click("#copy");
    const t = await p.textContent("#preview"); ok(t.includes("Test & Co <b>") && t.includes("سطر أول\nline 2"), i + " text");
    ok(await p.isVisible("#card") === await p.evaluate((k) => !!ORDER_ITEMS[k].card, i), i + " card option");
  }
  await p.goto(base + "order/?item=constructor"); ok(await p.$eval("#item", (e) => e.value) === items[0], "unknown item ignored");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), w + " no sideways scroll"); ok(!errs.length, w + " " + errs.join());
  if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}-${w}.png`, fullPage: true });
  // every own offer link points at a real item
  await p.goto(base + "order/"); ok(await p.evaluate(() => Object.values(OFFERS).filter((u) => u.includes("/order/?item=")).every((u) => u.split("item=")[1] in ORDER_ITEMS)), "offers resolve");
  await p.close();
}
await b.close(); s.close(); console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
