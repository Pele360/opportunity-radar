// Runs the Mini App page (/app) in a real browser against the real Worker code. node test/app-browser.mjs
// Needs Playwright with Chromium (not a dependency of the bot, so Cloudflare's install stays small). Skips if it is missing.
// node test/app-browser.mjs --preview also rewrites the seven pictures in preview/.
// Telegram's script is replaced by a stand-in that hands the page signed initData, like Telegram does.
import http from "node:http"; import { createHmac } from "node:crypto"; import { Miniflare } from "miniflare";
import bot from "../src/index.js"; import { APP } from "../src/text.js";
import { createRequire } from "node:module";
let chromium; try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch { console.log("app-browser: Playwright not installed, skipped"); process.exit(0); }
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.error("FAIL", m); } };

// stand-in Telegram Bot API
let tgCalls = [];
const tgSrv = http.createServer((q, r) => { let b = ""; q.on("data", (x) => (b += x)); q.on("end", () => { const m = q.url.split("/").pop(); tgCalls.push([m, /^multipart\//.test(q.headers["content-type"] || "") ? { form: b } : b ? JSON.parse(b) : {}]); // the profile picture upload is multipart
  r.end(JSON.stringify({ ok: true, result: { getMe: { username: "test_bot" }, createInvoiceLink: "https://t.me/$inv" }[m] ?? true })); }); }).listen(0);
const mf = new Miniflare({ modules: true, script: "export default{fetch(){return new Response('')}}", d1Databases: ["DB"] });
const DB = await mf.getD1Database("DB");
const env = { BOT_TOKEN: "1:abc", TG_API: `http://localhost:${tgSrv.address().port}`, DB, AI: { run: async () => ({ response: "x" }) }, PRO_STARS: "250", YEAR_STARS: "2000", PACK_STARS: "100", PACK_USES: "40", FREE_PER_DAY: "3", PRO_PER_DAY: "40" };
const ctx = { waitUntil() {} };
await bot.fetch(new Request("http://127.0.0.1/"), env, ctx); // setup page: stores the bot's username, as on a real install

// the Worker, served over HTTP for the browser
const web = http.createServer(async (q, r) => { let b = ""; q.on("data", (x) => (b += x)); q.on("end", async () => {
  const res = await bot.fetch(new Request("http://127.0.0.1" + q.url, { method: q.method, headers: { "content-type": q.headers["content-type"] || "" }, body: q.method === "POST" ? b : undefined }), env, ctx);
  r.writeHead(res.status, Object.fromEntries(res.headers)); r.end(Buffer.from(await res.arrayBuffer())); }); }).listen(0);
const base = `http://127.0.0.1:${web.address().port}`;

const sign = (fields) => { const p = new URLSearchParams(fields), check = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join("\n");
  p.set("hash", createHmac("sha256", createHmac("sha256", "WebAppData").update(env.BOT_TOKEN).digest()).update(check).digest("hex")); return p.toString(); };
const stub = (user) => user ? `window.Telegram={WebApp:{initData:${JSON.stringify(sign({ auth_date: String(Math.floor(Date.now() / 1000)), query_id: "AAA", user: JSON.stringify(user) }))},
  initDataUnsafe:{user:${JSON.stringify(user)}},ready(){},expand(){},openInvoice(l,cb){window.__inv=(window.__inv||[]).concat(l);cb&&cb("cancelled");},openTelegramLink(l){window.__links=(window.__links||[]).concat(l);}}};`
  : "window.Telegram={WebApp:{initData:'',initDataUnsafe:{},ready(){},expand(){},openInvoice(){},openTelegramLink(){}}};";

const browser = await chromium.launch(); const shots = process.argv.includes("--shots");
async function open(user, width = 390) {
  const page = await browser.newPage({ viewport: { width, height: 760 } }), errors = [];
  page.on("pageerror", (e) => errors.push(String(e))); page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.route("https://telegram.org/js/telegram-web-app.js", (rt) => rt.fulfill({ contentType: "text/javascript", body: stub(user) }));
  await page.goto(base + "/app"); await page.waitForFunction(() => document.getElementById("h").textContent !== "…" && !/Loading|جارٍ|Carregando|Memuat/.test(document.getElementById("h").textContent));
  await page.waitForTimeout(150); return { page, errors };
}
const read = (page) => page.evaluate(() => ({ h: h.textContent, plan: plan.textContent, tools: document.querySelectorAll("#tools li").length, buy: [...document.querySelectorAll("#buy button")].map((b) => b.textContent),
  dir: document.documentElement.dir, lang: document.documentElement.lang, wide: document.documentElement.scrollWidth > innerWidth + 1, agree: agree.textContent, inv: inv.textContent, chat: chat.textContent }));

for (const [id, code, l] of [[501, "en", "en"], [502, "ar", "ar"], [504, "pt-br", "pt"], [506, "id", "id"], [508, "es-MX", "es"], [510, "tr", "tr"], [512, "de-AT", "de"]]) {
  const a = APP[l]; let { page, errors } = await open({ id, first_name: "x", language_code: code }); let s = await read(page);
  ok(!errors.length, `${l}: no script errors ${errors}`);
  ok(s.h === a.title && s.plan === a.free(3, 3) && s.tools === a.tools.length && s.lang === l && s.dir === (l === "ar" ? "rtl" : "ltr"), `${l}: title, plan, ${a.tools.length} tools, direction ${JSON.stringify(s)}`);
  ok(s.buy.length === 3 && s.buy[0].includes("250") && s.buy[1].includes("2000") && s.buy[1].includes("33") && s.buy[2].includes("100") && s.agree === a.agree && s.inv && s.chat, `${l}: three buy buttons with prices (month, year, extra uses), terms line ${s.buy}`);
  ok(!s.wide, `${l}: no sideways scroll at 390px`);
  if (shots) await page.screenshot({ path: `app-${l}-check.png`, fullPage: true });
  await page.click("#tb"); ok(await page.evaluate(() => getComputedStyle(terms).display === "block" && terms.textContent.length > 100), `${l}: terms open before buying`);
  tgCalls = []; await page.click("#buy button"); await page.waitForFunction(() => window.__inv?.length, null, { timeout: 4000 }).catch(() => {});
  ok((await page.evaluate(() => window.__inv?.[0])) === "https://t.me/$inv" && tgCalls.some(([m, b]) => m === "createInvoiceLink" && b.subscription_period === 2592000 && b.currency === "XTR"), `${l}: Pro button opens the Stars subscription invoice`);
  tgCalls = []; await page.click("#buy button:nth-child(2)"); await page.waitForFunction(() => window.__inv?.length === 2, null, { timeout: 4000 }).catch(() => {});
  ok(tgCalls.some(([m, b]) => m === "createInvoiceLink" && b.payload === "year" && b.prices[0].amount === 2000 && !("subscription_period" in b)), `${l}: year button opens the one-payment 2000-Star invoice`);
  tgCalls = []; await page.click("#buy button:nth-child(3)"); await page.waitForFunction(() => window.__inv?.length === 3, null, { timeout: 4000 }).catch(() => {});
  ok(tgCalls.some(([m, b]) => m === "createInvoiceLink" && b.payload === "pack:40" && b.prices[0].amount === 100), `${l}: pack button opens the 100-Star invoice`);
  await page.click("#inv"); await page.click("#chat"); const links = await page.evaluate(() => window.__links);
  ok(links[0] === "https://t.me/share/url?url=" + encodeURIComponent(`https://t.me/test_bot?start=r${id}`) && links[1] === "https://t.me/test_bot", `${l}: invite + chat links ${links}`);
  await page.close();
}
// Pro user: no Pro button, plan line shows Pro
await DB.prepare("UPDATE users SET pro_until=? WHERE id=501").bind(Math.floor(Date.now() / 1000) + 86400 * 20).run();
{ const { page, errors } = await open({ id: 501, first_name: "x", language_code: "en" }); const s = await read(page);
  ok(!errors.length && s.buy.length === 1 && s.buy[0].includes("100") && s.plan.startsWith("Pro until"), `pro user sees only the pack ${JSON.stringify(s)}`); await page.close(); }
// opened outside Telegram: a plain note, no buttons, no errors
{ const { page, errors } = await open(null); const s = await read(page);
  ok(!errors.length && s.plan === APP.en.outside && s.buy.length === 0 && s.tools === 0, `outside Telegram ${JSON.stringify(s)}`); await page.close(); }
// narrow phone (320px), Arabic: still no sideways scroll
{ const { page } = await open({ id: 503, first_name: "x", language_code: "ar" }, 320); ok(!(await read(page)).wide, "ar: no sideways scroll at 320px"); await page.close(); }

// narrow phone (320px), Portuguese (the longest button texts): still no sideways scroll
{ const { page } = await open({ id: 505, first_name: "x", language_code: "pt-br" }, 320); const s = await read(page); ok(!s.wide && s.lang === "pt" && s.buy.every((b) => b.includes("Stars")), "pt: no sideways scroll at 320px"); await page.close(); }
// narrow phone (320px), Indonesian (long buy buttons too): still no sideways scroll
{ const { page } = await open({ id: 507, first_name: "x", language_code: "id" }, 320); const s = await read(page); ok(!s.wide && s.lang === "id" && s.h === APP.id.title && s.buy.every((b) => b.includes("Stars")), "id: no sideways scroll at 320px"); await page.close(); }
// narrow phone (320px), Spanish (plain "es", as most Telegram apps send it): still no sideways scroll
{ const { page } = await open({ id: 509, first_name: "x", language_code: "es" }, 320); const s = await read(page); ok(!s.wide && s.lang === "es" && s.h === APP.es.title && s.buy.every((b) => b.includes("Stars")), "es: no sideways scroll at 320px"); await page.close(); }
// narrow phone (320px), Turkish (long words such as "karşılığında"): still no sideways scroll
{ const { page } = await open({ id: 511, first_name: "x", language_code: "tr" }, 320); const s = await read(page); ok(!s.wide && s.lang === "tr" && s.h === APP.tr.title && s.buy.every((b) => b.includes("Stars")), "tr: no sideways scroll at 320px"); await page.close(); }
// narrow phone (320px), German (long words such as "Zusammenfassung" and "Extra-Nutzungen"): still no sideways scroll
{ const { page } = await open({ id: 513, first_name: "x", language_code: "de" }, 320); const s = await read(page); ok(!s.wide && s.lang === "de" && s.h === APP.de.title && s.buy.every((b) => b.includes("Stars")), "de: no sideways scroll at 320px"); await page.close(); }

// --preview: rewrite preview/app-en.png, app-ar.png, app-pt.png, app-id.png, app-es.png, app-tr.png and app-de.png (BotFather media previews) from the real page: 2 of 3 uses left, 5 extra uses
if (process.argv.includes("--preview")) for (const [id, l] of [[601, "en"], [602, "ar"], [603, "pt"], [604, "id"], [605, "es"], [606, "tr"], [607, "de"]]) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await page.route("https://telegram.org/js/telegram-web-app.js", (rt) => rt.fulfill({ contentType: "text/javascript", body: stub({ id, first_name: "x", language_code: l }) }));
  await page.goto(base + "/app"); await page.waitForSelector("#tools li");
  await DB.prepare("UPDATE users SET day=?, used=1, credits=5 WHERE id=?").bind(new Date().toISOString().slice(0, 10), id).run();
  await page.reload(); await page.waitForSelector("#tools li"); await page.waitForTimeout(200);
  ok((await page.textContent("#cred")).includes("5"), `${l}: preview shows the extra uses`);
  await page.screenshot({ path: new URL(`../preview/app-${l}.png`, import.meta.url).pathname }); await page.close();
}
await browser.close(); web.close(); tgSrv.close(); await mf.dispose();
console.log(`app-browser: ${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
