// Checks docs/figma-sites-closing/ in headless Chromium.   node tools/figma-sites-closing/test.mjs   (needs Playwright)
import { createRequire } from "node:module"; import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright"), DOCS = fileURLToPath(new URL("../../docs", import.meta.url));
const TYPE = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png" };
let n = 0, bad = 0, links = false; const ok = (c, m) => { n++; if (!c) { bad++; console.error("FAIL", m); } };
const srv = http.createServer((q, r) => {
  let f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html";
  if (!f.startsWith(DOCS) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  let d = fs.readFileSync(f); if (f.endsWith("offers.js")) d = d.toString().replace(/("(partner-[a-z0-9]+)":\s*)"[^"]*"/g, (_, a, k) => `${a}"${links ? "https://example.com/" + k : ""}"`);
  r.writeHead(200, { "content-type": TYPE[path.extname(f)] || "text/plain" }); r.end(d);
});
await new Promise((k) => srv.listen(0, "127.0.0.1", k)); const url = `http://127.0.0.1:${srv.address().port}/figma-sites-closing/`, b = await chromium.launch();
async function open({ width = 1280, scheme = "light", js = true, day = "2026-12-28T12:00:00" } = {}) {
  const c = await b.newContext({ viewport: { width, height: 900 }, colorScheme: scheme, javaScriptEnabled: js }), p = await c.newPage(), errors = [];
  p.on("pageerror", (e) => errors.push(e.message)); if (js) await p.clock.setFixedTime(new Date(day)); await p.goto(url); return { p, c, errors };
}
const IDS = ["out", "bars", "list", "todo", "src"], html = (p) => p.evaluate((ids) => ids.map((i) => document.getElementById(i).innerHTML.replace(/<!--.*?-->/g, "").trim()), IDS);
// Fits every screen, no script errors, every on-page link has a target.
for (const width of [1280, 700, 360]) for (const scheme of ["light", "dark"]) {
  const { p, c, errors } = await open({ width, scheme });
  ok(await p.evaluate("document.documentElement.scrollWidth<=innerWidth"), `${width} ${scheme}: page scrolls sideways`);
  const wide = await p.evaluate(() => [...document.querySelectorAll("main *,section *")].filter((e) => !e.closest("svg") && e.type !== "radio" && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.tagName + "." + e.className).slice(0, 5));
  ok(!wide.length, `${width} ${scheme}: too wide: ${wide}`); ok(!errors.length, `${width} ${scheme}: ${errors}`);
  ok(await p.evaluate(() => [...document.querySelectorAll('a[href^="#"]')].every((a) => document.querySelector(a.getAttribute("href")))), "broken on-page link");
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${width}-${scheme}.png`, fullPage: true });
  await c.close();
}
// The text baked into the HTML equals what the script draws.
{ const a = await open({ js: false }), z = await open(); const [x, y] = [await html(a.p), await html(z.p)]; IDS.forEach((i, k) => ok(x[k] === y[k] && x[k].length > 50, `#${i} is out of date: run bake.cjs`)); await a.c.close(); await z.c.close(); }
// Suggestions, and answers and ticks remembered.
{
  const { p, c } = await open(), pick = async (...v) => { for (const [i, x] of v.entries()) await p.click(`label:has(#q${i + 1}-${x})`); return p.textContent("#out h3"); };
  for (const [v, want] of [["few easy yes", "Figma Make"], ["blog canvas no", "figma.to.website"], ["few visual yes", "Framer"], ["big visual yes", "Webflow"], ["one simple yes", "Carrd"], ["shop easy yes", "Squarespace"]]) ok(await pick(...v.split(" ")) === want, `${v} should suggest ${want}`);
  await p.click("label[for=t2]"); await p.reload();
  ok(await p.textContent("#out h3") === "Squarespace" && await p.isChecked("#t2"), "answers or ticks not remembered"); await p.click("#clear"); ok(!(await p.isChecked("#t2")), "untick everything"); await c.close();
}
// Countdown before, on the last day, and after closing.
for (const [day, want] of [["2026-12-28T12:00:00", "35"], ["2027-01-31T12:00:00", "1"], ["2027-02-01T12:00:00", "Closed"]]) { const { p, c } = await open({ day }); ok(await p.textContent("#s2") === want, `${day}: sign should say ${want}`); await c.close(); }
// The partner label shows on paid links only, and the commission notice is always there.
for (links of [false, true]) {
  const { p, c } = await open(), paid = await p.$$eval("#list a", (as) => as.map((a) => [a.rel.includes("sponsored"), a.href.includes("example.com"), a.parentElement.textContent.includes("(partner link)")]));
  ok(paid.every((x) => x[0] === x[1] && x[1] === x[2]) && paid.filter((x) => x[0]).length === (links ? 4 : 0), `partner labels wrong with links ${links}: ${JSON.stringify(paid)}`);
  ok(!paid[0][0], "the first option must not be a paid link"); ok(/may earn a commission/.test(await p.textContent("#disclose")), "commission notice missing"); await c.close();
}
await b.close(); srv.close(); console.log(`${n - bad}/${n} checks passed`); process.exit(bad ? 1 : 0);
