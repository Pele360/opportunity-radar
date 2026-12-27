// Phone-width check with the site's REAL fonts (added 26 Dec 2026).
//
// The CI runner cannot reach Google Fonts, so other browser tests fall back to wider system fonts and
// measured the shared header at 416px on a 390px screen. Here the Google Fonts requests are answered
// from the npm @fontsource copies of the same IBM Plex families, so widths match what visitors see.
//
// For the homepage, /services/, every config.json tool page and the 5 Ramadan pack pages, at 390px:
//  1. IBM Plex actually loaded (otherwise the check would prove nothing),
//  2. no sideways scroll (document scrollWidth <= 390),
//  3. with the "Free tools" menu opened, everything in it stays on screen.
//
//   npm i --no-save playwright @fontsource/ibm-plex-sans@6.0.0 @fontsource/ibm-plex-mono@6.0.0 @fontsource/ibm-plex-sans-arabic@6.0.0
//   node tools/mobile-fit/test.mjs
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const DOCS = path.join(ROOT, "docs");
const W = 390;

// Google Fonts CSS → the @fontsource files of the same families and weights the pages ask for.
const FAMILIES = [["ibm-plex-sans", [400, 500, 600, 700]], ["ibm-plex-mono", [400, 500, 600]], ["ibm-plex-sans-arabic", [400, 600]]];
const fontDir = {};
let css = "";
for (const [pkg, weights] of FAMILIES) {
  let dir;
  try { dir = path.dirname(require.resolve(`@fontsource/${pkg}/package.json`)); }
  catch { console.error(`FAIL @fontsource/${pkg} is not installed (see the npm line at the top of this file)`); process.exit(1); }
  fontDir[pkg] = dir;
  for (const w of weights) css += fs.readFileSync(path.join(dir, `${w}.css`), "utf8").replaceAll("./files/", `https://fonts.gstatic.com/${pkg}/files/`) + "\n";
}

const config = JSON.parse(fs.readFileSync(path.join(ROOT, "config.json"), "utf8"));
const toolPages = (config.tools || []).map((t) => (t.url || t.path || "").split("opportunity-radar/").pop()).filter(Boolean);
const PAGES = ["", "services/", "order/", ...toolPages, "ramadan-activity-pack/", "ramadan-activity-pack/fr/", "ramadan-activity-pack/de/",
  "ramadan-activity-pack/nl/", "ramadan-activity-pack/ar/"];

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json",
  ".woff2": "font/woff2", ".png": "image/png", ".ico": "image/x-icon" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/opportunity-radar/, "");
  if (p.endsWith("/")) p += "index.html";
  const file = path.join(DOCS, p);
  if (!file.startsWith(DOCS) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/opportunity-radar/`;

let fails = 0, checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) { fails++; console.error("FAIL " + msg); } };
const browser = await chromium.launch();
for (const p of PAGES) {
  const ctx = await browser.newContext({ viewport: { width: W, height: 844 }, locale: "en-US", timezoneId: "UTC" });
  const page = await ctx.newPage();
  // Later routes win in Playwright: the catch-all abort goes first, the font routes after it.
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await page.route(/fonts\.googleapis\.com/, (r) => r.fulfill({ contentType: "text/css", body: css }));
  await page.route(/fonts\.gstatic\.com/, (r) => {
    const [, pkg, , file] = new URL(r.request().url()).pathname.split("/");
    const f = fontDir[pkg] && path.join(fontDir[pkg], "files", path.basename(file || ""));
    return f && fs.existsSync(f) ? r.fulfill({ path: f, contentType: "font/woff2" }) : r.abort();
  });
  const resp = await page.goto(base + p, { waitUntil: "load" });
  ok(resp && resp.status() === 200, `/${p}: HTTP ${resp && resp.status()}`);
  await page.evaluate(() => document.fonts.ready);
  const usesPlex = await page.evaluate(() => [...document.querySelectorAll("link[rel=stylesheet]")].some((l) => l.href.includes("fonts.googleapis.com")));
  const loaded = await page.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded" && f.family.includes("IBM Plex")).length);
  if (usesPlex) ok(loaded > 0, `/${p}: IBM Plex did not load, so this check would not use the real fonts`);
  const fit = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    past: [...document.body.querySelectorAll("*")].filter((e) => e.offsetParent !== null && !e.closest("details:not([open])") &&
      e.getBoundingClientRect().right > innerWidth + 1).slice(0, 4).map((e) => e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") +
      (typeof e.className === "string" && e.className ? "." + e.className.split(" ")[0] : "")),
  }));
  ok(fit.sw <= W, `/${p}: sideways scroll at ${W}px (scrollWidth ${fit.sw}; past the edge: ${fit.past.join(", ")})`);
  const summary = await page.$("header details > summary");
  if (summary) {
    await summary.click();
    const menu = await page.evaluate(() => {
      const d = document.querySelector("header details");
      const els = [...d.querySelectorAll("*")].filter((e) => e.offsetParent !== null);
      const r = els.reduce((m, e) => { const b = e.getBoundingClientRect(); return { l: Math.min(m.l, b.left), r: Math.max(m.r, b.right) }; }, { l: 1e9, r: -1e9 });
      return { open: d.open, left: r.l, right: r.r, sw: document.documentElement.scrollWidth };
    });
    ok(menu.open && menu.left >= -1 && menu.right <= W + 1 && menu.sw <= W, `/${p}: open menu off screen: ${JSON.stringify(menu)}`);
  }
  await ctx.close();
}
await browser.close(); server.close();
console.log(`${checks - fails}/${checks} checks passed on ${PAGES.length} pages at ${W}px with IBM Plex`);
process.exit(fails ? 1 : 0);
