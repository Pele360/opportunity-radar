// Partner (affiliate) cards on the free calculator pages.
//
// Checks, in headless Chromium:
//  1. With the real docs/offers.js (partner links still empty) every partner card stays hidden
//     and the page has no script errors.
//  2. With test links filled in, every partner card shows, its button points at the link,
//     is marked rel="sponsored" and opens in a new tab, and the card says we earn a commission.
//  3. Every data-offer key used on any page exists in OFFERS, and every partner card has the
//     commission notice in its HTML (so it can never be shown without it).
//
//   node tools/partners/test.mjs
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const DOCS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../docs");
const PAGES = {
  "ai-agent-cost": ["partner-n8n", "partner-make"],
  "ai-chatbot-cost": ["partner-chatbase", "partner-tidio", "partner-manychat", "partner-botpress"],
  "ai-content-cost": ["partner-elevenlabs"],
  "ai-translation-cost": ["partner-elevenlabs", "partner-immersive"],
};
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json" };
let fails = 0, checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) { fails++; console.error("FAIL " + msg); } };

// 3. Static checks over every page.
const offersSrc = fs.readFileSync(path.join(DOCS, "offers.js"), "utf8");
const keys = new Set([...offersSrc.matchAll(/^\s*"([a-z0-9-]+)":/gm)].map((m) => m[1]));
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".html") ? [path.join(d, e.name)] : []);
for (const f of walk(DOCS)) {
  const html = fs.readFileSync(f, "utf8");
  for (const m of html.matchAll(/data-offer="([^"]+)"/g)) ok(keys.has(m[1]), `${path.relative(DOCS, f)} uses unknown offer "${m[1]}"`);
  for (const m of html.matchAll(/<div class="card" data-offer="([^"]+)" data-partner hidden>([\s\S]*?)<\/div>/g)) {
    ok(/pays Sanadium a commission/.test(m[2]), `${path.relative(DOCS, f)} partner card ${m[1]} lacks the commission notice`);
    ok(m[1].startsWith("partner-"), `${path.relative(DOCS, f)} partner card key ${m[1]} must start with partner-`);
  }
  if (/data-partner/.test(html)) ok(html.includes('src="../offers.js"'), `${path.relative(DOCS, f)} has partner cards but does not load offers.js`);
}
for (const k of keys) if (k.startsWith("partner-")) ok(new RegExp(`"${k}":\\s*""`).test(offersSrc) || /^https:\/\//.test((offersSrc.match(new RegExp(`"${k}":\\s*"([^"]*)"`)) || [])[1] || ""), `${k} must be empty or an https link`);

let filled = null; // when set, offers.js is served with these partner links
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/opportunity-radar/, "");
  if (p.endsWith("/")) p += "index.html";
  const file = path.join(DOCS, p);
  if (!file.startsWith(DOCS) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  let body = fs.readFileSync(file);
  if (filled && p === "/offers.js") {
    let s = body.toString();
    for (const [k, v] of Object.entries(filled)) s = s.replace(new RegExp(`"${k}":\\s*"[^"]*"`), `"${k}": "${v}"`);
    body = Buffer.from(s);
  }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
  res.end(body);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();

async function visit(slug) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base + slug + "/", { waitUntil: "load" });
  const cards = await page.$$eval("[data-partner]", (els) => els.map((c) => {
    const a = c.querySelector("a[data-offer-link]");
    return { key: c.dataset.offer, hidden: c.hidden, visible: !!(c.offsetWidth || c.offsetHeight), href: a.href, rel: a.rel, target: a.target, text: c.innerText };
  }));
  await page.close();
  return { cards, errors };
}

// 1. Real config: everything hidden.
for (const [slug, want] of Object.entries(PAGES)) {
  const { cards, errors } = await visit(slug);
  ok(errors.length === 0, `${slug}: script errors ${errors.join("; ")}`);
  ok(JSON.stringify(cards.map((c) => c.key).sort()) === JSON.stringify([...want].sort()), `${slug}: partner cards ${cards.map((c) => c.key)} != ${want}`);
  for (const c of cards) {
    // A key that already has a real link may show; an empty one must not.
    const live = (offersSrc.match(new RegExp(`"${c.key}":\\s*"([^"]*)"`)) || [])[1];
    if (!live) ok(c.hidden && !c.visible, `${slug}: ${c.key} shows while its link is empty`);
  }
}

// 2. Test links filled in: every card shows with a correct, marked link.
filled = Object.fromEntries([...keys].filter((k) => k.startsWith("partner-")).map((k) => [k, `https://example.com/${k}?ref=test`]));
for (const [slug] of Object.entries(PAGES)) {
  const { cards, errors } = await visit(slug);
  ok(errors.length === 0, `${slug} (filled): script errors ${errors.join("; ")}`);
  for (const c of cards) {
    ok(!c.hidden && c.visible, `${slug}: ${c.key} hidden although its link is set`);
    ok(c.href === filled[c.key], `${slug}: ${c.key} href ${c.href}`);
    ok(c.rel.split(" ").includes("sponsored"), `${slug}: ${c.key} rel "${c.rel}" lacks sponsored`);
    ok(c.target === "_blank", `${slug}: ${c.key} does not open in a new tab`);
    ok(/commission/.test(c.text), `${slug}: ${c.key} visible text lacks the commission notice`);
  }
}
// Own offers keep their old behaviour: no sponsored mark on our own products.
{
  const page = await browser.newPage();
  await page.goto(base + "ai-chatbot-cost/", { waitUntil: "load" });
  const own = await page.$eval('[data-offer="support-bot"] a[data-offer-link]', (a) => ({ rel: a.rel, href: a.href }));
  ok(!own.rel.includes("sponsored") && own.href.includes("/order/?item=support-bot"), `own offer changed: ${JSON.stringify(own)}`);
  await page.close();
}

await browser.close();
server.close();
console.log(`${checks} checks, ${fails} failed`);
process.exit(fails ? 1 : 0);
