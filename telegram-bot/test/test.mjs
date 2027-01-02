// Runs the real bot code against a real D1 database, a stand-in Telegram server and stand-in AI. node test/test.mjs
import http from "node:http"; import { createHash } from "node:crypto"; import { Miniflare } from "miniflare";
import bot, { looksPt, looksId, looksEs, looksTr, looksDe, guestTarget, split, parseQuiz, parseReminder, parseTz, tzText, usd, checkInit, srcTag, audioSeconds, yearSave, isAudioDoc, isVideoDoc, unloop, guestCut, GUEST_MAX } from "../src/index.js"; import { readFileSync } from "node:fs"; import { LANGS, LANG_NAMES, langFrom, langOf, tzOf, T, arN, POSTS, COMMANDS, GROUP_COMMANDS, ABOUT, APP, MENU_BUTTON } from "../src/text.js"; import { ICON_JPG } from "../src/icon.js"; import { createHmac } from "node:crypto";
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.error("FAIL", m); } };
const prose = (k) => Array.from({ length: k }, (_, i) => "w" + i).join(" "); // filler speech that never repeats, so unloop() leaves it alone
let calls = [], fail = {}, failEph = 0, mid = 100, photos = 0, fileBytes = Buffer.from("OggS fake");
const srv = http.createServer((q, r) => { let b = ""; q.on("data", (x) => (b += x)); q.on("end", () => {
  if (q.url.startsWith("/file/")) return r.end(fileBytes);
  const m = q.url.split("/").pop(), body = /^multipart\//.test(q.headers["content-type"] || "") ? { form: b } : b ? JSON.parse(b) : {}; calls.push([m, body]);
  if (fail[m]) { r.statusCode = fail[m]; return r.end(JSON.stringify({ ok: false, error_code: fail[m], description: "test" })); }
  if (failEph && body.ephemeral_message_parameters) { r.statusCode = failEph; return r.end(JSON.stringify({ ok: false, error_code: failEph, description: "test" })); }
  if (body.text && body.text.length > 4096) { return r.end(JSON.stringify({ ok: false, error_code: 400, description: "too long" })); }
  const res = { getMe: { id: 77, username: "test_bot" }, getUserProfilePhotos: { total_count: photos, photos: [] }, getFile: { file_path: "voice/x.ogg", file_size: 9 }, createInvoiceLink: "https://t.me/$inv", sendMessage: { message_id: ++mid } }[m] ?? true; r.end(JSON.stringify({ ok: true, result: res })); }); }).listen(0);
const mf = new Miniflare({ modules: true, script: "export default{fetch(){return new Response('')}}", d1Databases: ["DB"] });
const DB = await mf.getD1Database("DB"); let ai = async (m) => m.includes("whisper") ? { text: "hello world" } : { response: "RESULT" };
const env = { BOT_TOKEN: "1:abc", TG_API: `http://localhost:${srv.address().port}`, DB, AI: { run: (...a) => ai(...a), toMarkdown: async () => [{ format: "markdown", data: "This is a contract with enough letters to be read." }] } };
const sec = createHash("sha256").update("webhook:1:abc").digest("hex"); let uid = 1;
const ctx = { waitUntil() {} };
const send = async (up, s = sec) => { calls = []; const r = await bot.fetch(new Request("https://b.example/tg", { method: "POST", headers: { "x-telegram-bot-api-secret-token": s }, body: JSON.stringify({ update_id: uid++, ...up }) }), env, ctx); return r.status; };
const from = (id, l = "en") => ({ id, is_bot: false, language_code: l, first_name: "x" }), chat = (id) => ({ id, type: "private" });
const msg = (id, x, l) => send({ message: { message_id: 1, from: from(id, l), chat: chat(id), ...x } }), cb = (id, data, m = {}) => send({ callback_query: { id: "q", from: from(id), data, message: { message_id: 2, chat: chat(id), ...m } } });
const said = (to) => calls.filter(([m, b]) => m === "sendMessage" && (!to || b.chat_id === to)).map(([, b]) => b.text).join("\n---\n"), user = (id) => DB.prepare("SELECT * FROM users WHERE id=?").bind(id).first();
const quiet = console.error; const hush = async (f) => { console.error = () => {}; try { return await f(); } finally { console.error = quiet; } };

// setup
let r = await bot.fetch(new Request("https://b.example/"), env, ctx); ok((await r.text()).includes("t.me/test_bot"), "setup page"); const hook = calls.find((c) => c[0] === "setWebhook")[1];
{ const up = calls.filter((c) => c[0] === "setMyProfilePhoto"), f = up[0]?.[1].form || "", ask = calls.find((c) => c[0] === "getUserProfilePhotos")?.[1];
  ok(up.length === 1 && f.includes('"type":"static"') && f.includes('"photo":"attach://icon"') && /name="icon"; filename="icon.jpg"/.test(f) && /image\/jpeg/.test(f) && ask?.user_id === 77, "profile picture uploaded once, as a static JPEG");
  const jpg = Buffer.from(ICON_JPG, "base64"); ok(jpg[0] === 0xff && jpg[1] === 0xd8 && jpg.at(-2) === 0xff && jpg.at(-1) === 0xd9 && jpg.length < 100000, "icon is a whole JPEG under 100 KB");
  ok((await DB.prepare("SELECT v FROM kv WHERE k='photo'").first())?.v === "1", "picture remembered"); }
ok(calls.filter((c) => c[0] === "setMyCommands" && c[1].scope.type === "all_group_chats" && c[1].commands[0].command === "text").length === 7, "group command menu, all seven languages");
ok(hook.url === "https://b.example/tg" && hook.secret_token === sec && /^[\w-]{1,256}$/.test(sec), "webhook"); calls = []; await bot.fetch(new Request("https://b.example/"), env, ctx); ok(!calls.length, "second visit changes nothing");
calls = []; await bot.fetch(new Request("https://m.example/"), env, ctx); { const mb = calls.filter((c) => c[0] === "setChatMenuButton");
  ok(mb.length === 1 && mb[0][1].menu_button.type === "web_app" && mb[0][1].menu_button.web_app.url === "https://m.example/app" && mb[0][1].menu_button.text === MENU_BUTTON && !("chat_id" in mb[0][1]), "menu button opens the Mini App for everyone"); }
ok(MENU_BUTTON.length <= 20 && /Tools/.test(MENU_BUTTON) && /[\u0600-\u06FF]/.test(MENU_BUTTON), "menu button text short, English and Arabic");
fail.setChatMenuButton = 400; calls = []; r = await hush(() => bot.fetch(new Request("https://n.example/"), env, ctx)); delete fail.setChatMenuButton;
ok((await r.text()).includes("Your bot is live") && calls.some((c) => c[0] === "setWebhook" && c[1].url === "https://n.example/tg"), "menu button refused → bot still goes live");
ok(!calls.some((c) => c[0] === "setMyProfilePhoto" || c[0] === "getUserProfilePhotos"), "new address: picture not uploaded again");
await DB.prepare("DELETE FROM kv WHERE k='photo'").run(); photos = 1; calls = []; await bot.fetch(new Request("https://p.example/"), env, ctx); photos = 0;
ok(!calls.some((c) => c[0] === "setMyProfilePhoto") && (await DB.prepare("SELECT v FROM kv WHERE k='photo'").first())?.v === "own", "owner's own picture is never replaced");
await DB.prepare("DELETE FROM kv WHERE k='photo'").run(); fail.setMyProfilePhoto = 400; calls = []; r = await hush(() => bot.fetch(new Request("https://q.example/"), env, ctx)); delete fail.setMyProfilePhoto;
ok((await r.text()).includes("Your bot is live") && calls.some((c) => c[0] === "setWebhook" && c[1].url === "https://q.example/tg") && !(await DB.prepare("SELECT v FROM kv WHERE k='photo'").first()), "picture refused → bot still goes live, tries again next setup");
fail.getUserProfilePhotos = 500; calls = []; r = await hush(() => bot.fetch(new Request("https://s.example/"), env, ctx)); delete fail.getUserProfilePhotos;
ok((await r.text()).includes("Your bot is live") && !calls.some((c) => c[0] === "setMyProfilePhoto"), "can't see the current picture → upload nothing");
calls = []; await bot.fetch(new Request("https://b.example/"), env, ctx); ok(calls.some((c) => c[0] === "setWebhook" && c[1].url === "https://b.example/tg") && calls.some((c) => c[0] === "setMyProfilePhoto"), "back on the test address; picture retried");
ok((await send({ message: {} }, "wrong")) === 403, "wrong secret refused");
// owner = first starter, only once
await msg(1, { text: "/start" }); ok(said().includes("You are the owner"), "owner"); await msg(2, { text: "/start" }); ok(!said().includes("owner"), "second is not owner"); await msg(2, { text: "/stats" }); ok(!said().includes("📊"), "stats hidden"); await msg(1, { text: "/stats" }); ok(said().includes("total 2"), "stats");
// Arabic user
await msg(2, { text: "/help" }); ok(said().includes("In any chat") && said().includes("@test_bot"), "help tells about @bot in any chat");
await msg(3, { text: "/start" }, "ar"); ok(said().includes("أهلًا"), "arabic"); ok(said().includes("في أي محادثة") && said().includes("@test_bot"), "arabic start tells about @bot in any chat"); ok((await user(3)).tz === 180, "arabic tz");
// text → buttons → job, free limit
await msg(2, { text: "hello text" }); ok(calls.at(-1)[1].reply_markup.inline_keyboard.flat().length === 5 && calls.at(-1)[1].reply_parameters, "buttons");
let seen; ai = async (m, i) => { seen = i; return { response: "RESULT" }; };
await cb(2, "j:sum", { text: "What should I do", reply_to_message: { text: "ORIGINAL" } }); ok(seen.messages[1].content === "ORIGINAL" && said().includes("RESULT"), "works on the original");
await cb(2, "j:fix", { text: "TRANSCRIPT" }); ok(seen.messages[1].content === "TRANSCRIPT", "works on result text"); await cb(2, "j:en", { text: "x" }); ok((await user(2)).used === 3, "3 used"); await cb(2, "j:en", { text: "x" }); ok(said().includes("used your 3 free") && !said().includes("RESULT"), "limit");
// the limit message carries the prices, the terms and the buy buttons (one tap to pay)
{ const lim = calls.filter((c) => c[0] === "sendMessage").at(-1)[1], rows = lim.reply_markup.inline_keyboard.flat();
  ok(rows[0].url === "https://t.me/$inv" && rows.some((b) => b.callback_data === "pack") && rows.some((b) => b.callback_data === "share") && lim.text.includes("250 Stars") && lim.text.includes("/terms"), "limit has buy buttons + terms");
  ok(calls.find((c) => c[0] === "createInvoiceLink")[1].subscription_period === 2592000, "limit pro link is the subscription"); }
fail.createInvoiceLink = 500; await hush(() => cb(2, "j:en", { text: "x" })); delete fail.createInvoiceLink; ok(calls.filter((c) => c[0] === "sendMessage").at(-1)[1].reply_markup.inline_keyboard.flat()[0].callback_data === "pro" && said().includes("used your 3 free"), "no Pro link → old Get more button");
// t.me/<bot>?start=pro opens the prices
await msg(2, { text: "/start pro" }); ok(said().includes("agree to the terms: /terms") && calls.some((c) => c[0] === "createInvoiceLink") && !said().includes("Send me a voice note"), "start=pro opens the offer");
ok(ABOUT.en[0].includes("Arabic") && ABOUT.ar[0].includes("بالعربية"), "short description names Arabic"); ok(ABOUT.en[0].startsWith("AI assistant") && ABOUT.ar[0].startsWith("مساعد ذكي") && ABOUT.en[1].startsWith("An AI assistant") && ABOUT.ar[1].startsWith("مساعد ذكي"), "descriptions lead with AI assistant"); ok(/voice notes to text/.test(ABOUT.en[0]) && ABOUT.ar[0].includes("الرسائل الصوتية إلى نص"), "short description keeps voice-to-text as the first tool");
// same update twice
const dup = { update_id: 9000, message: { message_id: 1, from: from(4), chat: chat(4), text: "/start" } }; await send(dup); await send(dup); ok(!calls.length, "duplicate ignored");
// failure gives the use back, model fallback, thinking stripped, new answer format
await hush(async () => { ai = async () => { throw new Error("boom"); }; await cb(4, "j:sum", { text: "x" }); }); ok((await user(4)).used === 0 && said().includes("gave your use back"), "refund use");
// no model Cloudflare has retired (changelog 5 Nov 2026: these answer HTTP 410 since 20 Nov 2026) is ever tried
{ const RETIRED = ["@cf/qwen/qwen3-30b-a3b-fp8", "@cf/meta/llama-3.1-8b-instruct-fp8", "@cf/qwen/qwq-32b", "@cf/meta/llama-3.2-1b-instruct", "@cf/meta/llama-3.2-3b-instruct", "@cf/deepseek-ai/deepseek-r1-distill-qwen-32b", "@cf/openai/whisper-tiny-en", "@cf/zai-org/glm-5.2", "@cf/moonshotai/kimi-k2.6"];
  const seen = []; await hush(async () => { ai = async (m) => { seen.push(m); throw new Error("boom"); }; await cb(4, "j:sum", { text: "x" }); });
  ok(seen.length >= 2 && new Set(seen).size === seen.length && !seen.some((m) => RETIRED.includes(m)) && seen[0] === "@cf/google/gemma-4-26b-a4b-it", "text models: no retired model, each tried once, Gemma first"); }
let tried = 0; ai = async () => { if (++tried < 2) throw new Error("x"); return { choices: [{ message: { content: "<think>no</think>FINE" } }] }; }; await cb(4, "j:sum", { text: "x" }); ok(said().includes("FINE") && !said().includes("think"), "fallback model");
await hush(async () => { ai = async () => { throw new Error("4006: you have used up your daily free allocation of 10,000 neurons"); }; await cb(4, "j:sum", { text: "x" }); }); ok(said().includes("reached its limit") && (await user(4)).used === 1, "full message");
// two at once never pass the limit
ai = async () => ({ response: "RESULT" }); await msg(5, { text: "/start" }); await Promise.all([1, 2, 3, 4, 5, 6].map((i) => bot.fetch(new Request("https://b.example/tg", { method: "POST", headers: { "x-telegram-bot-api-secret-token": sec }, body: JSON.stringify({ update_id: 9100 + i, callback_query: { id: "q", from: from(5), data: "j:sum", message: { message_id: 2, chat: chat(5), text: "x" } } }) }), env, ctx))); ok((await user(5)).used === 3, "parallel limit");
// payments
const pre = async (payload, amt, cur = "XTR") => { await send({ pre_checkout_query: { id: "p", from: from(5), currency: cur, total_amount: amt, invoice_payload: payload } }); return calls.at(-1)[1].ok; };
ok(await pre("pro", 250) && await pre("pack:40", 100) && !(await pre("pro", 1)) && !(await pre("pack:9999", 100)) && !(await pre("pro", 250, "USD")), "price check");
const pay = (id, charge, payload, amt, x = {}) => msg(id, { successful_payment: { currency: "XTR", total_amount: amt, invoice_payload: payload, telegram_payment_charge_id: charge, ...x } });
await pay(5, "c1", "pack:40", 100); ok((await user(5)).credits === 40 && said(1).includes("/refund 5 c1"), "pack paid, owner told"); await pay(5, "c1", "pack:40", 100); ok((await user(5)).credits === 40, "repeat notice ignored");
await cb(5, "j:sum", { text: "x" }); ok((await user(5)).credits === 39, "credit used after free");
const exp = Math.floor(Date.now() / 1000) + 2592000; await pay(5, "c2", "pro", 250, { is_recurring: true, is_first_recurring: true, subscription_expiration_date: exp }); ok((await user(5)).pro_until === exp && said(5).includes("Pro is on"), "pro"); await cb(5, "j:sum", { text: "x" }); ok((await user(5)).credits === 39, "pro spares credits");
await msg(5, { text: "/account" }); ok(said().includes("Left today: 36"), "account " + said());
await DB.prepare("UPDATE users SET used=40, credits=0 WHERE id=5").run(); await cb(5, "j:sum", { text: "x" }); { const m = calls.filter((c) => c[0] === "sendMessage").at(-1)[1], b = m.reply_markup.inline_keyboard.flat(); ok(said().includes("Pro limit") && !b.some((x) => x.url) && b[0].callback_data === "pack" && !m.text.includes("250 Stars") && m.text.includes("/terms") && (await user(5)).used === 40, "Pro limit offers extra uses only"); } await DB.prepare("UPDATE users SET used=4, credits=39 WHERE id=5").run();
await msg(2, { text: "/refund 5 c2" }); ok(!calls.some((c) => c[0] === "refundStarPayment"), "only owner refunds"); await msg(1, { text: "/refund 5 c2" }); ok((await user(5)).pro_until === 0 && said(5).includes("refunded"), "refund"); await msg(5, { refunded_payment: { telegram_payment_charge_id: "c2" } }); await msg(5, { refunded_payment: { telegram_payment_charge_id: "c1" } }); ok((await user(5)).credits === 0, "refund removes uses, never below 0");
await cb(5, "pro"); ok(calls.find((c) => c[0] === "createInvoiceLink")[1].subscription_period === 2592000, "subscription link"); await cb(5, "pack"); ok(calls.at(-1)[1].prices[0].amount === 100, "pack invoice");
// Pro for a year: one payment of 2,000 Stars (passes the 1,000-Star withdrawal minimum alone), never sold on top of running Pro
{ ok(yearSave({ yearStars: 2000, proStars: 250 }) === 33, "year saving 33%");
  ok(await pre("year", 2000) && !(await pre("year", 250)) && !(await pre("year", 2000, "USD")), "year price check");
  await cb(5, "pro"); const links = calls.filter((c) => c[0] === "createInvoiceLink").map((c) => c[1]), y = links.find((l) => l.payload === "year"), m5 = calls.find((c) => c[0] === "sendMessage")[1], urls = m5.reply_markup.inline_keyboard.flat().filter((b) => b.url);
  ok(y && y.prices[0].amount === 2000 && y.currency === "XTR" && !("subscription_period" in y) && links[0].subscription_period === 2592000, "year invoice: one payment, no renewal; the monthly link stays first");
  ok(urls.length === 2 && m5.reply_markup.inline_keyboard[1][0].text.includes("2000 Stars once (33% less)") && m5.text.includes("Pro for a year") && m5.text.includes("/terms"), "offer shows the year button and line " + m5.text);
  const t0 = Math.floor(Date.now() / 1000); await pay(5, "cy1", "year", 2000); const u5 = await user(5);
  ok(Math.abs(u5.pro_until - (t0 + 365 * 86400)) < 10 && said(5).includes("Pro is on") && said(1).includes("2000 Stars (Pro for a year)") && said(1).includes("/refund 5 cy1"), "year paid: 365 days, owner told");
  ok((await DB.prepare("SELECT kind FROM payments WHERE charge='cy1'").first()).kind === "year", "payment kind year");
  await send({ pre_checkout_query: { id: "p", from: from(5), currency: "XTR", total_amount: 2000, invoice_payload: "year" } }); const a1 = calls.at(-1)[1];
  ok(a1.ok === false && a1.error_message.includes("already have Pro until"), "no year on top of running Pro: " + a1.error_message);
  ok(await pre("pack:40", 100), "a Pro user can still buy extra uses");
  await cb(5, "pro"); ok(!calls.some((c) => c[0] === "createInvoiceLink" && c[1].payload === "year") && !said(5).includes("Pro for a year"), "no year offered to a Pro user");
  await msg(1, { text: "/refund 5 cy1" }); ok((await user(5)).pro_until === 0, "year refund ends Pro");
  const left = t0 + 10 * 86400; await DB.prepare("UPDATE users SET pro_until=? WHERE id=5").bind(left).run(); await pay(5, "cy2", "year", 2000);
  ok(Math.abs((await user(5)).pro_until - (left + 365 * 86400)) < 10, "a year bought in a race is added after the Pro days left"); await msg(1, { text: "/refund 5 cy2" }); await DB.prepare("UPDATE users SET pro_until=0 WHERE id=5").run();
  ok(T.ar.offer({ pro: 40, packUses: 40, yearStars: 2000 }, true).includes("برو لسنة") && !T.ar.offer({ pro: 40, packUses: 40 }, false).includes("برو لسنة") && T.ar.yearBusy("2027-01-01").includes("2027-01-01") && T.ar.b.buyYear(2000, 33).includes("33"), "year texts in Arabic"); }
{ const db = env.DB; env.DB = { prepare: (q) => db.prepare(q), batch: async () => { throw new Error("db"); } }; const s = await hush(() => pay(5, "c9", "pack:40", 100)); env.DB = db; ok(s === 500, "failed payment write asks Telegram to retry"); const s2 = await pay(5, "c9", "pack:40", 100); ok(s2 === 200 && (await user(5)).credits === 40, "retry works"); }
// owner numbers: money in USD and what can be withdrawn; terms before buying; who gives payment help
ok(usd(250) === "3.25" && usd(1000) === "13.00", "usd");
await msg(1, { text: "/stats" }); ok(said(1).includes("total 100 (about USD 1.30)") && said(1).includes("Older than 21 days: 0 of the 1,000"), "stats money " + said(1));
await DB.prepare("UPDATE payments SET at=at-22*86400 WHERE charge='c9'").run(); await DB.prepare("UPDATE payments SET at=at-22*86400 WHERE charge='c1'").run(); await msg(1, { text: "/stats" }); ok(said(1).includes("Older than 21 days: 100 of"), "ripe Stars, refunded ones left out");
await cb(5, "pro"); ok(said(5).includes("agree to the terms: /terms") && calls.find((c) => c[0] === "sendMessage")[1].reply_markup, "terms shown with the buy buttons"); ok(T.ar.offer({ pro: 40, packUses: 40 }).includes("/terms"), "terms ar");
await msg(5, { text: "/paysupport" }); ok(said(5).includes("@BotSupport can't help"), "support notice"); ok(T.ar.support.includes("@BotSupport"), "support notice ar");
// voice
ai = async (m, i) => m.includes("whisper") ? (seen = i, { text: prose(120) }) : { response: "POINTS" }; await msg(6, { voice: { file_id: "f", duration: 60, file_size: 9 } }); ok(seen.audio === Buffer.from("OggS fake").toString("base64") && said().includes("POINTS") && calls.filter((c) => c[0] === "sendMessage").at(-1)[1].reply_markup, "voice"); ok((await user(6)).used === 1, "voice 1 use");
await msg(6, { voice: { file_id: "f", duration: 400 } }); ok(said().includes("up to 3 minutes"), "long is paid"); await msg(6, { voice: { file_id: "f", duration: 1000 } }); ok(said().includes("longer than 15"), "too long"); await DB.prepare("UPDATE users SET credits=10 WHERE id=6").run(); await msg(6, { voice: { file_id: "f", duration: 400 } }); ok((await user(6)).credits === 7, "3 uses for 400 s");
ai = async () => ({ text: " " }); await msg(6, { voice: { file_id: "f", duration: 5 } }); ok(said().includes("couldn't find any words") && (await user(6)).used === 1, "silence is free");
// documents, quiz
ai = async () => ({ response: "POINTS" }); await msg(7, { document: { file_id: "d", file_name: "a.pdf", file_size: 9 } }); ok(said().includes("POINTS"), "pdf"); await msg(7, { document: { file_id: "d", file_name: "a.exe" } }); ok(said().includes("can't read this one"), "exe"); await msg(7, { document: { file_id: "d", file_name: "a.pdf", file_size: 2e7 } }); ok(said().includes("too big"), "big");
ai = async () => ({ response: 'Sure: [{"q":"Q1","options":["a","b"],"answer":1},{"q":"bad","options":["a"],"answer":0}]' }); await cb(7, "j:quiz", { text: "long ".repeat(40) }); const poll = calls.filter((c) => c[0] === "sendPoll"); ok(poll.length === 1 && poll[0][1].correct_option_id === 1, "quiz"); await cb(7, "j:quiz", { text: "tiny" }); ok(said().includes("bit more text"), "short quiz");
ok(!parseQuiz('[{"q":"x","options":["a","a"],"answer":0},{"q":"x","options":["a","b"],"answer":5}]').length && !parseQuiz("none").length, "bad quiz refused");
// day budget: free stops first, payers go on, then everyone
await DB.prepare("UPDATE stats SET n=6500 WHERE k='units'").run(); ai = async () => ({ response: "RESULT" }); await msg(8, { text: "/start" }); await cb(8, "j:sum", { text: "x" }); ok(said().includes("free service is full"), "free full"); await DB.prepare("UPDATE users SET credits=2 WHERE id=8").run(); await cb(8, "j:sum", { text: "x" }); ok(said().includes("RESULT") && (await user(8)).credits === 1 && (await user(8)).used === 0, "paid goes on");
await DB.prepare("UPDATE stats SET n=9600 WHERE k='units'").run(); await cb(8, "j:sum", { text: "x" }); ok(said(8).includes("limit for today") && (await user(8)).credits === 1 && said(1).includes("AI limit"), "all full, owner told"); await cb(8, "j:sum", { text: "x" }); ok(!said(1), "told once"); await DB.prepare("UPDATE stats SET n=0 WHERE k='units'").run();
// invitations
await msg(20, { text: "/start r2" }); ok((await user(20)).credits === 5 && (await user(2)).credits === 5 && said(2).includes("friend joined"), "invite"); await msg(20, { text: "/start r2" }); ok((await user(2)).credits === 5, "invite counts once"); await msg(21, { text: "/start r21" }); ok((await user(21)).credits === 0, "not yourself"); await msg(22, { text: "/start r99999" }); ok((await user(22)).credits === 0, "unknown inviter");
await cb(20, "j:sum", { text: "x" }); await msg(20, { text: "/forget" }); ok((await user(20)) !== null && said().includes("/forget yes"), "forget asks"); await msg(20, { text: "/forget yes" }); ok((await user(20)) === null, "forgotten"); await msg(20, { text: "/start r2" }); ok((await user(20)).credits === 0 && (await user(20)).used === 1, "forget can't be used to get more");
// support
await msg(2, { text: "/paysupport it is broken" }); ok(said(1).includes("#2") && said(2).includes("Sent"), "support in"); await msg(1, { text: "fixed", reply_to_message: { text: "💬 Support #2\nit is broken" } }); ok(said(2).includes("fixed"), "support out"); await msg(3, { text: "x", reply_to_message: { text: "💬 Support #2\nz" } }); ok(!said(2), "only owner answers");
// reminders
const t0 = Date.UTC(2026, 11, 27, 12, 0) / 1000; ok(parseReminder("20m Call", 0, t0).due === t0 + 1200 && parseReminder("20m Call", 0, t0).text === "Call", "20m"); ok(parseReminder("18:30 Med", 180, t0).due === t0 + 3.5 * 3600, "18:30 at +3"); ok(parseReminder("14:00 Med", 180, t0).due === t0 + 23 * 3600, "past → tomorrow"); ok(parseReminder("daily 08:00 Plan", 0, t0).daily === 1 && parseReminder("٢٠ د اتصل بالبنك", 0, t0)?.due === t0 + 1200, "daily, arabic"); ok(!parseReminder("25:00 x", 0, t0) && !parseReminder("hello", 0, t0) && !parseReminder("0m x", 0, t0), "bad ones"); ok(parseReminder("٢٠ د اتصل بالبنك", 0, t0).text === "اتصل بالبنك", "arabic text " + parseReminder("٢٠ د اتصل بالبنك", 0, t0).text);
// reminders in every bot language (units, 'daily' words, 08.00 and 18h30 clocks); '8h' alone stays relative
{ const R = (s, tz = 0) => parseReminder(s, tz, t0);
  ok(R("20 min Ligar")?.due === t0 + 1200 && R("20 minutos Ligar")?.text === "Ligar" && R("20 menit Telepon bank")?.text === "Telepon bank" && R("20 minutes Call")?.due === t0 + 1200, "minute words pt/id/en");
  ok(R("2 horas Tomar")?.due === t0 + 7200 && R("2 jam Minum")?.due === t0 + 7200 && R("3 dias Pagar")?.due === t0 + 3 * 86400 && R("3 hari Bayar")?.due === t0 + 3 * 86400 && R("٢ ساعة اتصل")?.due === t0 + 7200 && R("٢٠ دقيقة اتصل")?.text === "اتصل", "hour/day words pt/id/ar");
  ok(R("todo dia 08:00 Planejar")?.daily === 1 && R("todos os dias 08:00 Planejar")?.text === "Planejar" && R("diariamente 08:00 x")?.daily === 1 && R("setiap hari 08.00 Rencana")?.daily === 1 && R("tiap hari 08:00 x")?.daily === 1 && R("كل يوم 08:00 خطط")?.text === "خطط" && R("every day 08:00 x")?.daily === 1, "daily words pt/id/ar/en");
  ok(R("18.30 Minum obat", 420)?.due === R("18:30 Minum obat", 420)?.due && R("18h30 Tomar", -180)?.due === R("18:30 Tomar", -180)?.due && R("18h30 Tomar", -180)?.daily === 0, "18.30 and 18h30 clocks");
  ok(R("8h Tomar")?.due === t0 + 8 * 3600 && !R("24.00 x") && !R("todo dia x") && !R("20 min") && !R("12:5 x"), "8h relative, bad ones");
  ok(R("daily 08:00 خذ ٢ حبة")?.text === "خذ ٢ حبة" && R("٢٠ د خذ ٢ حبة")?.text === "خذ ٢ حبة", "text keeps the digits as typed");
  ok(LANGS.every((l) => T[l].remindHelp.split("\n").filter((x) => x.startsWith("/remind ")).every((x) => R(x.slice(8)))), "every example in every help parses"); }
// reminders the way people type them without reading the help (radar: 'in 20 min', 'بعد ساعتين', 'a las 18:30', '6pm', 'tomorrow 08:00')
{ const R = (s, tz = 0) => parseReminder(s, tz, t0), H = 3600, at = (tz, d, h, m = 0) => Date.UTC(2026, 11, 27 + d, h, m) / 1000 - tz * 60;
  ok(R("in 20 min Call")?.due === t0 + 1200 && R("in 20 min Call").text === "Call" && R("en 2 horas Salir")?.due === t0 + 2 * H && R("em 10 minutos Ligar")?.text === "Ligar" && R("dalam 2 jam Minum obat")?.text === "Minum obat" && R("بعد ٢٠ دقيقة اتصل")?.due === t0 + 1200 && R("خلال 3 أيام ادفع")?.due === t0 + 3 * 86400, "'in' before a number in every bot language");
  ok(R("بعد ساعتين اتصل بالبنك")?.due === t0 + 2 * H && R("بعد ساعتين اتصل بالبنك").text === "اتصل بالبنك" && R("دقيقتين اطفئ الفرن")?.due === t0 + 120 && R("بعد يومين ادفع")?.due === t0 + 2 * 86400 && R("بعد ساعة اتصل")?.due === t0 + H && R("بعد ٥ ساعه اتصل")?.due === t0 + 5 * H && R("10 دقيقه اتصل")?.due === t0 + 600, "Arabic two-forms, one hour after بعد, ه spelling");
  ok(R("half an hour Call")?.due === t0 + 1800 && R("in half an hour Call")?.due === t0 + 1800 && R("en media hora Salir")?.due === t0 + 1800 && R("meia hora Ligar")?.due === t0 + 1800 && R("setengah jam Minum")?.due === t0 + 1800 && R("بعد نص ساعة اتصل")?.due === t0 + 1800 && R("ربع ساعة اتصل")?.due === t0 + 900 && R("in an hour Call")?.due === t0 + H && R("en una hora Salir")?.due === t0 + H, "half an hour, quarter hour, an hour");
  ok(!R("يوم الجمعة اتصل") && !R("an hour Call") && !R("in Call") && !R("in 20 min") && !R("بعد ساعتين"), "no number and no 'in', or no text: not a reminder");
  ok(R("at 18:30 Med", 180)?.due === R("18:30 Med", 180)?.due && R("a las 18:30 Tomar", -360)?.due === R("18:30 Tomar", -360)?.due && R("às 18h30 Tomar", -180)?.due === R("18:30 Tomar", -180)?.due && R("jam 08.00 Rapat", 420)?.due === R("08:00 Rapat", 420)?.due && R("الساعة ٨:٣٠ اجتماع", 180)?.due === R("08:30 اجتماع", 180)?.due && R("الساعة ٨:٣٠ اجتماع", 180).text === "اجتماع", "'at' words before a clock");
  ok(R("6pm Call")?.due === at(0, 0, 18) && R("6:30 p.m. Call")?.due === at(0, 0, 18, 30) && R("7 am Run")?.due === at(0, 1, 7) && R("12am x")?.due === at(0, 1, 0) && R("12pm x")?.due === at(0, 1, 12) && R("8 م اتصل", 180)?.due === at(180, 0, 20) && R("8 م اتصل", 180).text === "اتصل" && R("٨:٣٠ ص اجتماع", 180)?.due === at(180, 1, 8, 30) && R("a las 8 pm Salir", -360)?.due === at(-360, 0, 20), "am/pm and ص/م");
  ok(!R("13pm x") && !R("0am x") && !R("8 Call") && R("8:00 مراجعة", 180)?.text === "مراجعة" && R("8:00 ambulance")?.text === "ambulance", "13pm refused, '8' alone refused, words after a clock are not am/pm");
  ok(R("tomorrow 08:00 Gym")?.due === at(0, 1, 8) && R("tomorrow 08:00 Gym").daily === 0 && R("tomorrow at 14:00 Call")?.due === at(0, 1, 14) && R("mañana a las 9 am Cita", -360)?.due === at(-360, 1, 9) && R("amanhã às 18h Ligar", -180) === null && R("amanhã às 18h00 Ligar", -180)?.due === at(-180, 1, 18) && R("besok jam 07.30 Lari", 420)?.due === at(420, 1, 7, 30) && R("بكرة الساعة 9:00 موعد", 180)?.due === at(180, 1, 9) && R("غدا 9 م اتصل", 180)?.due === at(180, 1, 21), "tomorrow in every bot language = the next calendar day, once");
  ok(R("today 17:00 Shop")?.due === at(0, 0, 17) && R("today 17:00 Shop").text === "Shop" && R("today at 5pm Shop")?.due === at(0, 0, 17) && R("hoy a las 18:30 Comprar", -360)?.due === at(-360, 0, 18, 30) && R("hoje às 20h00 Ligar", -180)?.due === at(-180, 0, 20) && R("hari ini jam 21.00 Rapat", 420)?.due === at(420, 0, 21) && R("bugün saat 18:00 Ara", 180)?.due === at(180, 0, 18) && R("heute um 19 Uhr Einkaufen", 60)?.due === at(60, 0, 19) && R("heute um 19 Uhr Einkaufen", 60).text === "Einkaufen" && R("اليوم الساعة 8 م اتصل", 180)?.due === at(180, 0, 20) && R("اليوم الساعة 8 م اتصل", 180).text === "اتصل" && R("النهارده 9 م اتصل", 180)?.due === at(180, 0, 21), "today in every bot language = later today");
  ok(R("today 09:00 Shop") === null && R("heute 08:00 Arzt", 60) === null && R("09:00 Shop")?.due === at(0, 1, 9) && R("today Shop") === null && R("todays 17:00 x") === null, "today at a time already past → refused, not moved to tomorrow; a bare clock still rolls over");
  ok(R("daily at 08:00 Plan")?.daily === 1 && R("todos los días a las 08:00 Planear")?.daily === 1 && R("every day 7am Run")?.due === at(0, 1, 7) && R("كل يوم الساعة 8:00 خطط")?.text === "خطط", "daily with 'at' and am/pm"); }
ok(parseTz("+3") === 180 && parseTz("-5:30") === -330 && parseTz("+15") === null && tzText(-330) === "-5:30" && tzText(180) === "+3", "tz");
for (let i = 0; i < 4; i++) await msg(2, { text: `/remind 1${i}m R${i}` }); ok(said().includes("3 reminders"), "3 max"); await DB.prepare("UPDATE reminders SET due=1 WHERE text='R0'").run(); await DB.prepare("UPDATE reminders SET due=?, daily=1 WHERE text='R1'").bind(Math.floor(Date.now() / 1000) - 86400 * 3).run();
const cron = async (h, m) => { calls = []; await bot.scheduled({ scheduledTime: Date.UTC(2026, 11, 27, h, m) }, env); }; await cron(1, 0); ok(said(2).includes("Reminder: R0") && said(2).split("R1").length === 2, "sent once each"); await cron(1, 1); ok(!said(2), "not again"); ok((await DB.prepare("SELECT due FROM reminders WHERE text='R1'").first()).due > Date.now() / 1000, "daily moves on");
await msg(3, { text: "/reminders" }); const rid = (await DB.prepare("SELECT id FROM reminders WHERE text='R2'").first()).id; await cb(3, "d:" + rid); ok(await DB.prepare("SELECT 1 FROM reminders WHERE id=?").bind(rid).first(), "can't delete others'"); await cb(2, "d:" + rid); ok(!(await DB.prepare("SELECT 1 FROM reminders WHERE id=?").bind(rid).first()), "delete own");
// channel
const mem = (id, status) => send({ my_chat_member: { chat: { id: -100, type: "channel", title: "C" }, from: from(id), new_chat_member: { status, can_post_messages: true } } }); await mem(2, "administrator"); await cron(16, 5); ok(!calls.some((c) => c[1].chat_id === -100), "only the owner's channel"); await mem(1, "administrator"); await DB.prepare("DELETE FROM kv WHERE k='posted'").run(); await cron(16, 6); ok(said(-100).includes("t.me/test_bot"), "tip posted"); await cron(16, 7); ok(!said(-100), "one a day");
// recordings sent as files (WhatsApp voice notes shared to Telegram, phone memos, MP3s): the length is read from the file itself.
// Lengths below were measured by ffprobe when test/audio was made with ffmpeg (an independent reader).
{ const A = (f) => readFileSync(new URL("./audio/" + f, import.meta.url)), want = { "PTT-20261229-WA0003.opus": 7.31, "vorbis.ogg": 12, "New Recording 4.m4a": 9.6, "cbr.mp3": 11.05, "vbr.mp3": 14.26, "memo.wav": 2.5 };
  for (const [f, sec] of Object.entries(want)) ok(Math.abs(audioSeconds(A(f)) - sec) <= 1, `length of ${f}: ${audioSeconds(A(f))} vs ffprobe ${sec}`);
  ok([Buffer.from("garbage bytes"), Buffer.alloc(0), Buffer.from("OggS"), Buffer.from("RIFF\0\0\0\0WAVE"), A("cbr.mp3").subarray(0, 3), Buffer.from("....ftyp....")].every((b) => audioSeconds(b) === null), "unreadable or cut files → no length, no guess");
  const wav = Buffer.from(A("memo.wav")); wav.writeUInt32LE(0x7fffffff, wav.indexOf("data", 12, "latin1") + 4); ok(Math.abs(audioSeconds(wav) - 2.5) <= 1, "WAV that claims more data than it has is measured by what it has");
  const ogg = (sec) => { const b = Buffer.alloc(80); b.write("OggS", 0, "latin1"); b.write("OpusHead", 28, "latin1"); b.writeUInt16LE(312, 38); b.write("OggS", 50, "latin1"); b.writeBigUInt64LE(BigInt(sec * 48000 + 312), 56); return b; };
  ok(audioSeconds(ogg(240)) === 240 && audioSeconds(ogg(1000)) === 1000, "Opus length = last granule minus pre-skip");
  ok(isAudioDoc({ file_name: "PTT-20261229-WA0003.opus" }) && isAudioDoc({ file_name: "x", mime_type: "audio/mpeg" }) && !isAudioDoc({ file_name: "a.pdf", mime_type: "audio/mpeg" }) && !isAudioDoc({ file_name: "a.pdf" }) && !isAudioDoc(undefined), "which documents are recordings");
  const doc = (f, x = {}) => ({ document: { file_id: "ad", file_name: f, file_size: 9, ...x } });
  ai = async (m, i) => m.includes("whisper") ? (seen = i, { text: "shared words" }) : { response: "POINTS" };
  fileBytes = A("PTT-20261229-WA0003.opus"); await msg(190, doc("PTT-20261229-WA0003.opus", { mime_type: "audio/ogg" }));
  ok(seen.audio === fileBytes.toString("base64") && said().includes("shared words") && (await user(190)).used === 1 && calls.filter((c) => c[0] === "sendMessage").at(-1)[1].reply_markup, "WhatsApp voice note shared as a file → transcript with buttons, 1 use");
  ok(calls.filter((c) => c[0] === "getFile").length === 1, "the file is downloaded once");
  fileBytes = A("New Recording 4.m4a"); seen = null; await msg(190, doc("New Recording 4.m4a", { mime_type: "audio/x-m4a" })); ok(seen && said().includes("shared words") && (await user(190)).used === 2, "phone voice memo (M4A)");
  fileBytes = Buffer.from("not really audio"); seen = null; await msg(190, doc("song.mp3")); ok(said().includes("couldn't read how long") && !seen && (await user(190)).used === 2, "unreadable recording → told, nothing taken, no AI");
  fileBytes = ogg(1000); seen = null; await msg(190, doc("long.opus")); ok(said().includes("longer than 15") && !seen && (await user(190)).used === 2, "recording over 15 min refused before any AI");
  fileBytes = ogg(240); seen = null; await msg(190, doc("talk.ogg")); ok(said().includes("up to 3 minutes") && !seen && (await user(190)).used === 2, "4-minute file is paid, like a 4-minute voice note");
  await DB.prepare("UPDATE users SET credits=5 WHERE id=190").run(); await msg(190, doc("talk.ogg")); ok(seen && (await user(190)).credits === 3, "paid uses: 2 for 240 s, same rule as voice notes");
  await msg(190, doc("big.mp3", { file_size: 2e7 })); ok(said().includes("too big") && !calls.some((c) => c[0] === "getFile"), "big recording refused before download");
  fail.getFile = 500; await hush(() => msg(190, doc("x.opus"))); delete fail.getFile; ok(said().includes("gave your use back") || said().includes("didn't work"), "download fails → polite failure");
  await msg(190, doc("a.exe")); ok(said().includes("MP3, M4A") , "unsupported file names the recording formats");
  fileBytes = Buffer.from("not audio"); await msg(191, doc("song.mp3"), "ar"); ok(said().includes("لم أستطع معرفة مدة") && !(await user(191)).used, "arabic: unreadable recording");
  // groups: /text in reply to a recording sent as a file
  const G = { id: -8, type: "supergroup", title: "G2" }, gmsg = (id, x) => send({ message: { message_id: 51, from: from(id), chat: G, ...x } });
  fileBytes = A("cbr.mp3"); seen = null; await gmsg(192, { text: "/text", reply_to_message: { message_id: 46, from: from(193), chat: G, ...doc("voice.mp3") } });
  ok(seen && said(-8) === "shared words" && calls.filter((c) => c[0] === "sendMessage").at(-1)[1].reply_parameters.message_id === 46 && (await user(192)).used === 1, "group: /text under an MP3 file");
  fileBytes = Buffer.from("junk"); await gmsg(192, { text: "/text", reply_to_message: { message_id: 47, from: from(193), chat: G, ...doc("voice.mp3") } }); ok(said(-8).includes("couldn't read how long") && (await user(192)).used === 1, "group: unreadable file, nothing taken");
  await gmsg(192, { text: "/text", reply_to_message: { message_id: 48, from: from(193), chat: G, ...doc("report.pdf") } }); ok(said(-8).includes("Reply to a voice note"), "group: a PDF is not a recording");
  fileBytes = Buffer.from("OggS fake"); }
// groups: reply /text to a voice note; uses come from the person who asked; no invoices in the group
{ const G = { id: -7, type: "supergroup", title: "G" }, gmsg = (id, x, l) => send({ message: { message_id: 50, from: from(id, l), chat: G, ...x } });
  const voice = (d = 30) => ({ message_id: 44, from: from(41), chat: G, voice: { file_id: "gv", duration: d, file_size: 9 } }), last = () => calls.filter((c) => c[0] === "sendMessage").at(-1)?.[1];
  ai = async (m, i) => m.includes("whisper") ? (seen = i, { text: "group words" }) : { response: "POINTS" };
  await gmsg(40, { text: "/text", reply_to_message: voice() }); ok(said(-7) === "group words" && last().reply_parameters.message_id === 44 && (await user(40)).used === 1 && calls.some((c) => c[0] === "sendChatAction"), "group transcript under the voice note");
  ok(!calls.some((c) => c[0] === "sendMessage" && c[1].chat_id === 40), "nothing sent privately");
  await gmsg(40, { text: "/text@test_bot", reply_to_message: voice() }); ok(said(-7) === "group words" && (await user(40)).used === 2, "/text@bot works");
  await gmsg(40, { text: "/text@other_bot", reply_to_message: voice() }); ok(!calls.length, "command for another bot ignored");
  await gmsg(40, { text: "/text" }); ok(said(-7).includes("/text@test_bot") && (await user(40)).used === 2, "no voice → how to");
  await gmsg(40, { text: "/text", reply_to_message: { message_id: 45, from: from(41), chat: G, text: "plain" } }); ok(said(-7).includes("Reply to a voice note"), "text message → how to");
  await gmsg(40, { text: "/text", reply_to_message: voice(400) }); ok(said(-7).includes("up to 3 minutes") && last().reply_markup.inline_keyboard[0][0].url === "https://t.me/test_bot?start=pro", "long voice in group points to the bot");
  await gmsg(40, { text: "/t", reply_to_message: voice() }); await gmsg(40, { text: "/text", reply_to_message: voice() }); { const b = last(); ok(said(-7).includes("used your 3 free") && b.reply_markup.inline_keyboard.flat().length === 1 && b.reply_markup.inline_keyboard[0][0].url.endsWith("?start=pro") && !calls.some((c) => ["createInvoiceLink", "sendInvoice"].includes(c[0])) && (await user(40)).used === 3, "group limit links to the bot, no invoice"); }
  await DB.prepare("UPDATE users SET credits=3 WHERE id=40").run(); await gmsg(40, { text: "/text", reply_to_message: voice(400) }); ok((await user(40)).credits === 0 && said(-7) === "group words", "paid uses work in groups, 3 for 400 s");
  ai = async (m) => m.includes("whisper") ? { text: prose(300) } : { response: "POINTS" }; await gmsg(42, { text: "/text", reply_to_message: voice() }); ok(said(-7).startsWith("📝 Summary\nPOINTS") && said(-7).includes("🎙 Transcript\nw0 w1 w2"), "long voice: summary + transcript in one reply");
  ai = async () => ({ text: "" }); await gmsg(42, { text: "/text", reply_to_message: voice() }); ok(said(-7).includes("couldn't find any words") && (await user(42)).used === 1 && last().reply_parameters, "silence is free in groups too");
  await hush(async () => { ai = async () => { throw new Error("boom"); }; await gmsg(42, { text: "/text", reply_to_message: voice() }); }); ok(said(-7).includes("gave your use back") && (await user(42)).used === 1, "failure gives the use back in groups");
  ai = async (m) => m.includes("whisper") ? { text: "نص" } : { response: "R" }; await gmsg(43, { text: "/text", reply_to_message: voice() }, "ar"); ok(said(-7) === "نص", "arabic speaker in group"); await gmsg(43, { text: "/text" }, "ar"); ok(said(-7).includes("رُدّ على رسالة صوتية"), "arabic how to");
  // notes for one person go as ephemeral messages (Bot API 10.2+); transcripts stay public; refused → normal reply
  const eph = (b) => b?.ephemeral_message_parameters?.receiver_user_id;
  ai = async (m) => m.includes("whisper") ? { text: "group words" } : { response: "POINTS" };
  await gmsg(44, { text: "/text", reply_to_message: voice() }); ok(said(-7) === "group words" && !("ephemeral_message_parameters" in last()), "transcript is for the whole group");
  await gmsg(44, { text: "/text" }); ok(eph(last()) === 44 && last().chat_id === -7 && last().text.includes("/text@test_bot") && last().reply_parameters.message_id === 50, "how-to only for the person who asked");
  await gmsg(40, { text: "/text", reply_to_message: voice() }); { const b = last(); ok(eph(b) === 40 && b.text.includes("used your 3 free") && b.reply_markup.inline_keyboard[0][0].url.endsWith("?start=pro") && b.reply_parameters.message_id === 44, "out of uses: only that person sees it, with the bot link"); }
  await gmsg(44, { text: "/text", reply_to_message: voice(400) }); ok(eph(last()) === 44 && last().text.includes("up to 3 minutes"), "too long for free: only that person");
  await gmsg(44, { text: "/text", reply_to_message: voice(1000) }); ok(eph(last()) === 44 && said(-7).includes("longer than 15"), "over 15 minutes: only that person");
  await gmsg(44, { text: "/text", reply_to_message: { message_id: 49, from: from(41), chat: G, video: { file_id: "v", duration: 9, file_size: 9 } } }); ok(eph(last()) === 44 && last().reply_parameters.message_id === 49 && said(-7) === T.en.video, "video note: only that person, under the video");
  ai = async () => ({ text: "" }); await gmsg(44, { text: "/text", reply_to_message: voice() }); ok(eph(last()) === 44 && said(-7).includes("couldn't find any words") && (await user(44)).used === 1, "silence note: only that person, free");
  await hush(async () => { ai = async () => { throw new Error("boom"); }; await gmsg(44, { text: "/text", reply_to_message: voice() }); }); ok(eph(last()) === 44 && said(-7).includes("gave your use back") && (await user(44)).used === 1, "failure note: only that person");
  failEph = 400; await hush(() => gmsg(40, { text: "/text", reply_to_message: voice() })); { const s = calls.filter((c) => c[0] === "sendMessage"); ok(s.length === 2 && eph(s[0][1]) === 40 && !s[1][1].ephemeral_message_parameters && s[1][1].chat_id === -7 && s[1][1].text.includes("used your 3 free") && s[1][1].reply_markup && s[1][1].reply_parameters.message_id === 44, "ephemeral refused → normal reply in the group, as before"); }
  failEph = 403; await hush(() => gmsg(40, { text: "/text", reply_to_message: voice() })); ok(calls.filter((c) => c[0] === "sendMessage").length === 1, "bot removed (403) → no second try"); failEph = 0;
  ai = async (m) => m.includes("whisper") ? { text: "group words" } : { response: "POINTS" };
  const add = (was, is, l = "en") => send({ my_chat_member: { chat: G, from: from(40, l), old_chat_member: { status: was }, new_chat_member: { status: is } } });
  await add("left", "member"); ok(said(-7).includes("/text@test_bot") && said(-7).includes("3 free uses"), "hello when added to a group"); await add("member", "administrator"); ok(!calls.length, "no hello when promoted"); await add("member", "left"); ok(!calls.length, "no hello when removed"); await add("kicked", "member", "ar"); ok(said(-7).includes("أهلًا"), "arabic hello");
  await send({ callback_query: { id: "q", from: from(40), data: "pack", message: { message_id: 2, chat: G } } }); ok(!calls.some((c) => c[0] === "sendInvoice"), "no invoice from a group button");
  // a person seen first in a group can't become the owner; the first private chat does
  const own = (await DB.prepare("SELECT v FROM kv WHERE k='owner'").first()).v; await DB.prepare("DELETE FROM kv WHERE k='owner'").run();
  await gmsg(60, { text: "/text" }); ok(!(await DB.prepare("SELECT v FROM kv WHERE k='owner'").first()), "group user is not the owner");
  await msg(60, { text: "/start" }); ok((await DB.prepare("SELECT v FROM kv WHERE k='owner'").first()).v === "60", "first private chat is the owner, even if seen in a group first");
  await DB.prepare("UPDATE kv SET v=? WHERE k='owner'").bind(own).run(); ai = async (m) => m.includes("whisper") ? { text: "hello world" } : { response: "RESULT" }; }
ok(T.en.privacy.includes("In a group") && T.ar.privacy.includes("المجموعات"), "privacy names groups"); for (const l of ["en", "ar"]) ok(GROUP_COMMANDS[l].every(([c, d]) => /^[a-z]{1,32}$/.test(c) && d.length <= 256), "group command limits " + l);
// groups ignored, long text split, texts complete
await send({ message: { message_id: 1, from: from(2), chat: { id: -5, type: "supergroup" }, text: "hi" } }); ok(!calls.length, "groups ignored"); ok(split("word ".repeat(3000)).every((x) => x.length <= 3900) && split("😀".repeat(3000)).every((x) => !/[\ud800-\udbff]$/.test(x)), "split");
ok(JSON.stringify(Object.keys(T.en)) === JSON.stringify(Object.keys(T.ar)) && JSON.stringify(Object.keys(T.en.b)) === JSON.stringify(Object.keys(T.ar.b)), "same texts in both languages"); for (const l of ["en", "ar"]) { ok(ABOUT[l][0].length <= 120 && ABOUT[l][1].length <= 512 && COMMANDS[l].every(([c, d]) => /^[a-z]{1,32}$/.test(c) && d.length <= 256), "Telegram text limits " + l); ok(T[l].proTitle.length <= 32 && T[l].packTitle({ packUses: 40 }).length <= 32, "invoice title"); for (const c of COMMANDS[l]) { await msg(30, { text: "/" + c[0] }); ok(calls.some((x) => x[0] === "sendMessage"), "/" + c[0]); } } ok(POSTS.length === 10, "posts");
// Mini App (/app): Telegram-signed initData only, same invoices as the chat, no secrets in the page
{ const sign = (fields, token = "1:abc") => { const p = new URLSearchParams(fields), check = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join("\n");
    p.set("hash", createHmac("sha256", createHmac("sha256", "WebAppData").update(token).digest()).update(check).digest("hex")); return p.toString(); };
  const t1 = Math.floor(Date.now() / 1000), good = (id, l = "en", at = t1) => sign({ auth_date: String(at), query_id: "AAA", user: JSON.stringify({ id, first_name: "x", language_code: l }) });
  ok((await checkInit("1:abc", good(70)))?.id === 70, "signed initData accepted");
  ok(!(await checkInit("1:abc", good(70).replace(/hash=[0-9a-f]+/, "hash=" + "0".repeat(64)))) && !(await checkInit("9:zzz", good(70))) && !(await checkInit("1:abc", good(70, "en", t1 - 2 * 86400))) && !(await checkInit("1:abc", "user=%7B%22id%22%3A1%7D")) && !(await checkInit("1:abc", null)), "bad, other-bot, old or unsigned initData refused");
  ok(!(await checkInit("1:abc", good(70).replace("AAA", "AAB"))), "changed field refused");
  const app = async (path, body) => { calls = []; const r = await bot.fetch(new Request("https://b.example" + path, body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), env, ctx); return [r.status, r.headers.get("content-type"), await r.text()]; };
  const [st, ct, html] = await app("/app"); ok(st === 200 && ct.includes("text/html") && html.includes("telegram-web-app.js") && html.includes(JSON.stringify(APP.en.title)) && html.includes("250 Stars every 30 days") && html.includes("كل 30 يومًا") && html.includes("2000 Stars once · 33% less") && html.includes("برو لسنة") && html.includes('buy("year")'), "app page, both languages, prices filled in");
  ok(!html.includes("1:abc") && !html.includes("eval(") && !html.includes("innerHTML") && !/\$\{/.test(html), "page has no token, no eval, no innerHTML, no unfilled template");
  ok(html.includes(JSON.stringify(T.en.terms).slice(1, 40)), "terms readable before buying in the app");
  let [s1, , b1] = await app("/app/me", { init: good(70, "ar") }); let me = JSON.parse(b1); ok(s1 === 200 && me.lang === "ar" && me.left === 3 && me.all === 3 && me.credits === 0 && me.pro === "" && me.invite === "https://t.me/test_bot?start=r70" && me.bot === "test_bot", "app/me " + b1);
  ok((await user(70)).lang === "ar" && !(await DB.prepare("SELECT 1 FROM kv WHERE k='owner' AND v='70'").first()), "app makes the user, never the owner");
  ok((await app("/app/me", { init: "auth_date=1&hash=" + "a".repeat(64) }))[0] === 401 && (await app("/app/me", {}))[0] === 401 && (await app("/app/buy", { init: "x", item: "pack" }))[0] === 401, "unsigned calls refused");
  let [s2, , b2] = await app("/app/buy", { init: good(70), item: "pack" }); const inv = calls.find((c) => c[0] === "createInvoiceLink")?.[1]; ok(s2 === 200 && JSON.parse(b2).link === "https://t.me/$inv" && inv.payload === "pack:40" && inv.prices[0].amount === 100 && inv.currency === "XTR", "app pack invoice = chat pack invoice");
  [s2, , b2] = await app("/app/buy", { init: good(70), item: "pro" }); ok(JSON.parse(b2).link && calls.find((c) => c[0] === "createInvoiceLink")[1].subscription_period === 2592000, "app pro invoice is the subscription");
  [s2, , b2] = await app("/app/buy", { init: good(70), item: "year" }); { const y = calls.find((c) => c[0] === "createInvoiceLink")[1]; ok(JSON.parse(b2).link && y.payload === "year" && y.prices[0].amount === 2000 && !("subscription_period" in y), "app year invoice = chat year invoice"); }
  ok((await app("/app/buy", { init: good(70), item: "gold" }))[0] === 400, "unknown item refused");
  fail.createInvoiceLink = 500; [s2, , b2] = await hush(() => app("/app/buy", { init: good(70), item: "pack" })); delete fail.createInvoiceLink; ok(s2 === 200 && JSON.parse(b2).link === null, "no link → page says use /pro");
  await DB.prepare("UPDATE users SET pro_until=?, credits=7, day=?, used=5 WHERE id=70").bind(t1 + 86400 * 10, new Date().toISOString().slice(0, 10)).run();
  me = JSON.parse((await app("/app/me", { init: good(70) }))[2]); ok(me.pro && me.left === 35 && me.all === 40 && me.credits === 7, "app shows Pro and uses left");
  ok((await app("/app/buy", { init: good(70), item: "pro" }))[0] === 400, "Pro user is not sold Pro again");
  ok((await app("/app/buy", { init: good(70), item: "year" }))[0] === 400, "Pro user is not sold a year");
  await msg(70, { text: "/start" }); ok(calls.find((c) => c[0] === "sendMessage")[1].reply_markup.inline_keyboard.flat().some((b) => b.web_app?.url === "https://b.example/app"), "Start shows the app button");
  { const e2 = { ...env, BOT_TOKEN: "" }; const r = await bot.fetch(new Request("https://b.example/app/me", { method: "POST", body: "{}" }), e2, ctx); ok(r.status === 503, "no token → app API waits for setup"); }
  ok(JSON.stringify(Object.keys(APP.en)) === JSON.stringify(Object.keys(APP.ar)) && APP.en.tools.length === APP.ar.tools.length, "app texts in both languages");
  ok(APP.ar.tools.every(([, a, b]) => [a, b].every((x) => !x.includes("/") || /^[^/]*(\u2066\/[^\u2069]+\u2069[^/]*)+$/.test(x))), "Arabic app: every /command is isolated, so it reads in the order it is typed"); }
// link tags: t.me/<bot>?start=s_<tag> records which directory or ad brought a new user; the owner report shows users and Stars per tag
ok(srcTag("s_tapps") === "tapps" && srcTag("s_AD-1") === "ad-1" && srcTag("s_") === null && srcTag("s_" + "x".repeat(21)) === null && srcTag("s_a b") === null && srcTag("pro") === null && srcTag("r5") === null && srcTag("s_<b>") === null, "tag rules");
{ const src = async (id) => (await DB.prepare("SELECT src FROM sources WHERE user=?").bind(id).first())?.src ?? null;
  await msg(90, { text: "/start s_tapps" }); ok(said().includes("Send me a voice note") && (await src(90)) === "tapps", "tagged start: normal welcome, tag saved");
  await msg(90, { text: "/start s_allbots" }); ok((await src(90)) === "tapps", "first link counts, later ones change nothing");
  await msg(91, { text: "/start s_tapps" }); await msg(92, { text: "/start s_ad1" }, "ar"); ok(said().includes("أهلًا") && (await src(92)) === "ad1", "tag works in Arabic too");
  await msg(5, { text: "/start s_late" }); ok((await src(5)) === null, "people who already use the bot are never tagged");
  await msg(93, { text: "/start s_bad tag" }); ok((await src(93)) === null && said().includes("Send me a voice note"), "bad tag ignored, welcome still shown");
  await pay(91, "c90", "pack:40", 100); await pay(92, "c91", "pack:40", 100); await pay(92, "c92", "pack:40", 100); await msg(1, { text: "/refund 92 c92" });
  await msg(1, { text: "/stats" }); const st = said(1);
  ok(st.includes("Links (all time): tapps 2 users, 100 Stars · ad1 1 user, 100 Stars"), "report: users and Stars per link, refunds left out, ties → more users first " + st);
  await pay(92, "c93", "pro", 250); await msg(1, { text: "/stats" }); ok(said(1).includes("Links (all time): ad1 1 user, 350 Stars · tapps"), "more Stars goes first " + said(1));
  await msg(90, { text: "/forget" }); ok((await src(90)) === null, "/forget deletes the tag"); await msg(1, { text: "/stats" }); ok(said(1).includes("tapps 1 user, 100 Stars"), "forgotten user leaves the count");
  ok(T.en.privacy.includes("link you first came from") && T.ar.privacy.includes("وسم الرابط"), "privacy names the tag, both languages"); }
// Whisper repeat loops are cut; normal speech and short repeats are kept
{ const loop = "Welcome to the clinic. " + "Thank you for watching. ".repeat(30) + "Bye.";
  ok(unloop(loop) === "Welcome to the clinic. Thank you for watching. Bye.", "a sentence repeated 30 times is kept once: " + unloop(loop));
  ok(unloop("شكرا " + "اشتركوا في القناة ".repeat(12) + "مع السلامة") === "شكرا اشتركوا في القناة مع السلامة", "Arabic loop cut");
  ok(unloop("no ".repeat(20).trim()) === "no" && unloop("ok ok ok ok ok ok ok") === "ok ok ok ok ok ok ok", "one word: 20 times cut, 7 times kept");
  const keep = ["yes yes yes, I said yes.", "Line one.\nLine two.", "very very very very good", "we will, we will, we will rock you", prose(400), "", "مرحبا  بك"];
  ok(keep.every((x) => unloop(x) === x), "normal speech and short repeats are returned exactly as they came (spacing too)");
  ok(unloop("a b ".repeat(5) + "c") === "a b ".repeat(5) + "c" && unloop("a b ".repeat(6) + "c") === "a b c", "two words: 5 times kept, 6 cut");
  ok(unloop("... ".repeat(50) + "end") === "... ".repeat(50) + "end", "punctuation alone is never treated as a loop");
  const big = ("x ".repeat(5000)).trim(), t0 = Date.now(); ok(unloop(big) === "x" && Date.now() - t0 < 500, "a 5,000-word loop is cut fast");
  ai = async (m) => m.includes("whisper") ? { text: "Hello doctor. " + "Thanks for watching! ".repeat(25) } : { response: "POINTS" };
  await DB.prepare("UPDATE users SET credits=10 WHERE id=6").run(); await msg(6, { voice: { file_id: "f", duration: 20, file_size: 9 } });
  ok(said().includes("Hello doctor. Thanks for watching!") && !said().includes("watching! Thanks"), "the bot sends the cut transcript " + said());
  calls = []; await msg(6, { voice: { file_id: "f", duration: 600, file_size: 12 * 1024 * 1024 } }); const u6 = await user(6);
  ok(said().includes("Telegram voice note") && said().includes("10 MB") && !calls.some((c) => c[0] === "getFile"), "big voice: how to send it smaller, nothing downloaded");
  await msg(6, { document: { file_id: "a", file_name: "PTT-20261229-WA0001.opus", file_size: 11 * 1024 * 1024 } }); ok(said().includes("WhatsApp voice note") && (await user(6)).used === u6.used && (await user(6)).credits === u6.credits, "big recording file: told, nothing taken");
  await msg(6, { document: { file_id: "a", file_name: "report.pdf", file_size: 11 * 1024 * 1024 } }); ok(said() === T.en.big, "big PDF keeps the plain size message");
  ok(T.ar.bigAudio.includes("10 ميجابايت") && T.ar.bigAudio.includes("واتساب") && T.en.bigAudio.length < 400 && T.ar.bigAudio.length < 400, "Arabic size text, both short"); }
{ // videos: the bot says it can't read them yet, points to what works, takes nothing and downloads nothing
  ok(isVideoDoc({ file_name: "clip.mp4", mime_type: "video/mp4" }) && isVideoDoc({ file_name: "IMG_0042.MOV" }) && isVideoDoc({ file_name: "x", mime_type: "video/quicktime" }) && !isVideoDoc({ file_name: "memo.m4a", mime_type: "audio/mp4" }) && !isVideoDoc({ file_name: "a.pdf" }) && !isVideoDoc(undefined) && isAudioDoc({ file_name: "memo.m4a", mime_type: "audio/mp4" }), "which documents are videos");
  const u0 = await user(6);
  calls = []; await msg(6, { video: { file_id: "v", duration: 40, file_size: 3000000, mime_type: "video/mp4" } }); ok(said() === T.en.video && !calls.some((c) => c[0] === "getFile"), "a video: told what works, nothing downloaded");
  calls = []; await msg(6, { document: { file_id: "v", file_name: "lecture.mp4", mime_type: "video/mp4", file_size: 3000000 } }); ok(said() === T.en.video && !calls.some((c) => c[0] === "getFile"), "a video sent as a file: same answer");
  const u1 = await user(6); ok(u1.used === u0.used && u1.credits === u0.credits, "videos take no uses");
  const G = { id: -9, type: "supergroup", title: "G3" }, last = () => calls.filter((c) => c[0] === "sendMessage").at(-1)?.[1];
  calls = []; await send({ message: { message_id: 61, from: from(6), chat: G, text: "/text", reply_to_message: { message_id: 60, from: from(7), chat: G, video: { file_id: "v", duration: 30, file_size: 2000000 } } } });
  ok(said(-9) === T.en.video && last().reply_parameters.message_id === 60 && !calls.some((c) => c[0] === "getFile"), "group /text on a video: answered under the video, nothing downloaded");
  ok(T.en.video.includes("Round video") && T.ar.video.includes("الدائرية") && T.en.video.length < 300 && T.ar.video.length < 300, "video text names what works, both short"); }
// guest mode: "@bot" in reply to a voice note in a chat the bot is not in; one answer via answerGuestQuery, nothing sent to that chat
{ await DB.prepare("UPDATE kv SET v='1' WHERE k='ready'").run(); calls = []; await bot.fetch(new Request("https://b.example/"), env, ctx);
  const st = calls.find((c) => c[0] === "setMySettings")?.[1], wh = calls.find((c) => c[0] === "setWebhook")?.[1];
  ok(st?.supports_guest_queries === true && wh?.allowed_updates.includes("guest_message"), "older live bot re-runs setup once: guest mode on, guest updates asked for");
  calls = []; await bot.fetch(new Request("https://b.example/"), env, ctx); ok(!calls.length, "after the upgrade a visit changes nothing again");
  await DB.prepare("UPDATE kv SET v='1' WHERE k='ready'").run(); fail.setMySettings = 400; calls = []; r = await hush(() => bot.fetch(new Request("https://b.example/"), env, ctx)); delete fail.setMySettings;
  ok((await r.text()).includes("Your bot is live") && calls.some((c) => c[0] === "setWebhook"), "guest mode refused (older API) → bot still goes live");
  const PC = { id: 301, type: "private" }, ans = () => calls.filter((c) => c[0] === "answerGuestQuery"), body = () => ans().at(-1)?.[1], txt = () => body()?.result.input_message_content.message_text;
  const vn = (x = {}) => ({ message_id: 4, from: from(301), chat: PC, voice: { file_id: "gv", duration: 20, file_size: 5000 }, ...x });
  const guest = (id, x, l, q = "g" + uid) => send({ guest_message: { message_id: 5, guest_query_id: q, from: from(id, l), chat: PC, text: "@test_bot", ...x } });
  ai = async (m) => m.includes("whisper") ? { text: "guest words" } : { response: "SUM" };
  await guest(300, { reply_to_message: vn() }, "en", "gq1");
  ok(ans().length === 1 && body().guest_query_id === "gq1" && body().result.type === "article" && txt() === "guest words" && (await user(300)).used === 1, "guest: voice note written out in that chat, 1 use from the caller");
  ok(!calls.some((c) => c[0] === "sendMessage" || c[0] === "sendChatAction"), "guest: nothing sent to the chat id itself");
  ok((await DB.prepare("SELECT src FROM sources WHERE user=300").first())?.src === "guest", "guest: new user tagged 'guest' for the owner report");
  await guest(300, {}); ok(txt() === T.en.guestHelp("test_bot") && (await user(300)).used === 1, "guest: no reply → how to, nothing taken");
  await guest(300, { reply_to_message: { message_id: 6, from: from(301), chat: PC, text: "short" } }); ok(txt() === T.en.guestHelp("test_bot") && (await user(300)).used === 1, "guest: short text → how to, nothing taken");
  seen = null; ai = async (m, i) => { seen = i; return { response: "POINTS" }; };
  await guest(300, { reply_to_message: { message_id: 7, from: from(301), chat: PC, text: prose(40) } }); ok(txt() === "POINTS" && seen.messages[0].content.startsWith("Summarize") && (await user(300)).used === 2, "guest: long text → summary");
  await guest(300, { text: "@test_bot ترجم", reply_to_message: { message_id: 8, from: from(301), chat: PC, text: "هذا نص عربي طويل ".repeat(10) } }); ok(seen.messages[0].content.startsWith("Translate the text into natural English") && (await user(300)).used === 3, "guest: 'ترجم' on Arabic → English");
  await guest(300, { reply_to_message: vn() }); { const b = body(); ok(txt() === T.en.gLimit({ free: 3 }) && b.result.reply_markup.inline_keyboard[0][0].url === "https://t.me/test_bot?start=pro" && !calls.some((c) => ["createInvoiceLink", "sendInvoice", "getFile"].includes(c[0])) && (await user(300)).used === 3, "guest: out of uses → one Open the bot link, no invoice, nothing downloaded"); }
  await DB.prepare("UPDATE users SET credits=2 WHERE id=300").run(); ai = async (m) => m.includes("whisper") ? { text: "paid words" } : { response: "R" };
  await guest(300, { reply_to_message: vn() }); ok(txt() === "paid words" && (await user(300)).credits === 1, "guest: paid uses work");
  fail.answerGuestQuery = 400; await hush(() => guest(300, { reply_to_message: vn() })); delete fail.answerGuestQuery; ok((await user(300)).credits === 1, "guest: answer refused by Telegram → use given back");
  await hush(async () => { ai = async () => { throw new Error("boom"); }; await guest(300, { reply_to_message: vn() }); }); ok(txt() === T.en.failed && (await user(300)).credits === 1, "guest: failure → use given back");
  ai = async () => ({ text: "" }); await guest(300, { reply_to_message: vn() }); ok(txt() === T.en.empty && (await user(300)).credits === 1, "guest: silence is free");
  ai = async (m) => m.includes("whisper") ? { text: prose(1500) } : { response: "LONGSUM" }; await DB.prepare("UPDATE users SET credits=5 WHERE id=300").run();
  await guest(300, { reply_to_message: vn() }); ok(txt().length <= GUEST_MAX && txt().startsWith("📝 Summary\nLONGSUM") && txt().endsWith(T.en.guestMore("test_bot")) && (await user(300)).credits === 4, "guest: long transcript cut to one message, says where to get all of it");
  calls = []; await guest(300, { reply_to_message: { message_id: 9, from: from(301), chat: PC, video: { file_id: "v", duration: 30, file_size: 2000000 } } }); ok(txt() === T.en.video && !calls.some((c) => c[0] === "getFile") && (await user(300)).credits === 4, "guest: video → what works, nothing taken");
  await guest(300, { reply_to_message: vn({ voice: { file_id: "gv", duration: 1000, file_size: 9000 } }) }); ok(txt() === T.en.long(15) && body().result.reply_markup && (await user(300)).credits === 4, "guest: over 15 minutes → nothing taken");
  await guest(302, {}, "ar"); ok(txt() === T.ar.guestHelp("test_bot") && txt().includes("ترجم"), "guest: Arabic caller gets Arabic");
  calls = []; await send({ guest_message: { message_id: 5, guest_query_id: "gb", from: { id: 303, is_bot: true, first_name: "b" }, chat: PC, text: "@test_bot", reply_to_message: vn() } }); ok(!calls.length && !(await user(303)), "guest: other bots ignored");
  calls = []; await send({ guest_message: { message_id: 5, from: from(304), chat: PC, text: "@test_bot", reply_to_message: vn() } }); ok(!calls.length, "guest: no query id → nothing");
  ok(guestCut("short", "x") === "short" && guestCut("a ".repeat(4000), T.ar.guestMore("b")).length <= GUEST_MAX, "guestCut keeps short text, cuts long text under the limit");
  for (const l of ["en", "ar"]) ok(T[l].guestHelp("test_bot").includes("@test_bot") && T[l].guestHelp("x").length < 300 && T[l].guestMore("x").length < 160, `guest texts short (${l})`);
  ok(T.en.privacy.includes("mention the bot in any other chat") && T.ar.privacy.includes("تذكر البوت في أي محادثة أخرى"), "privacy text names guest answers, both languages"); }
// counted nouns: Arabic number agreement and English plurals hold for any number the owner puts in wrangler.jsonc
{ const U = ["استخدام واحد", "استخدامان", "استخدامات", "استخدامًا", "استخدام"];
  ok([1, 2, 3, 10, 11, 40, 99, 100, 102, 250, 2000].map((k) => arN(k, U)).join("|") === "استخدام واحد|استخدامان|3 استخدامات|10 استخدامات|11 استخدامًا|40 استخدامًا|99 استخدامًا|100 استخدام|102 استخدام|250 استخدامًا|2000 استخدام", "Arabic counted noun forms");
  const c = { free: 3, pro: 40, proStars: 250, packStars: 100, yearStars: 2000, packUses: 40 };
  ok(T.ar.remindMax(50).includes("50 تذكيرًا") && T.ar.remindMax(3).includes("3 تذكيرات") && T.en.remindMax(1) === "You can have 1 reminder at a time.", "reminder limit grammar (50 تذكيرًا, 3 تذكيرات, 1 reminder)");
  ok(T.ar.cost(2).includes("استخدامين") && T.ar.cost(5).includes("5 استخدامات") && !/\d استخدامات/.test(T.ar.cost(2)), "recording cost grammar (استخدامين, 5 استخدامات)");
  ok(T.ar.hello(c, "") .includes("لك 3 استخدامات مجانًا") && T.ar.hello({ ...c, free: 20 }, "").includes("لك 20 استخدامًا مجانًا") && T.en.hello({ ...c, free: 1 }, "").includes("1 free use a day"), "hello counts follow FREE_PER_DAY");
  ok(T.ar.b.buyPack(40, 100) === "40 استخدامًا إضافيًا: 100 نجمة" && T.ar.b.buyPack(5, 7) === "5 استخدامات إضافية: 7 نجوم" && T.ar.packTitle({ packUses: 10 }) === "10 استخدامات إضافية" && T.en.packTitle({ packUses: 40 }) === "40 extra uses", "pack titles and buttons agree with the number");
  ok(T.ar.b.buyPro(250) === "برو: 250 نجمة كل 30 يومًا" && T.ar.buyLine(c, true).includes("40 استخدامًا في اليوم") && T.ar.offer(c, true).includes("2000 نجمة دفعة واحدة"), "Arabic price lines unchanged at today's prices");
  for (const left of [0, 1, 2, 3, 11]) ok(!/بقي \d+ استخدامًا/.test(APP.ar.pro("x", left)) && APP.ar.pro("2027-01-30", left).endsWith(`المتبقي اليوم: ${left}`), `Mini App uses left reads right for ${left}`);
  // Mini App plan line is filled in the browser ({a}/{b}), so it can't pick a plural: label form in every language (31 Dec)
  for (const left of [0, 1, 2, 3, 11]) ok(APP.en.pro("2027-01-30", left).endsWith(`uses left today: ${left}`) && APP.pt.pro("2027-01-30", left).endsWith(`usos restantes hoje: ${left}`) && APP.en.free(left, 3).endsWith(`: ${left} of 3`) && APP.pt.free(left, 3).endsWith(`: ${left} de 3`) && !/\b1 uses|restam 1 /.test(APP.en.pro("x", left) + APP.pt.pro("x", left) + APP.en.free(left, 3) + APP.pt.free(left, 3)), `Mini App uses left reads right in English and Portuguese for ${left}`);
  ok(T.en.gHello("b", { free: 5 }).includes("5 free uses") && T.ar.gHello("b", { free: 5 }).includes("5 استخدامات مجانًا") && T.ar.gHello("b", c).includes("3 استخدامات"), "group hello uses FREE_PER_DAY, both languages"); }
// Brazilian Portuguese (31 Dec 2026): own texts, menus, buttons, time zone guess, /lang, guest translation, Mini App
{ ok(JSON.stringify(LANGS) === '["en","ar","pt","id","es","tr","de"]' && JSON.stringify(Object.keys(T.pt)) === JSON.stringify(Object.keys(T.en)) && JSON.stringify(Object.keys(T.pt.b)) === JSON.stringify(Object.keys(T.en.b)) && JSON.stringify(Object.keys(APP.pt)) === JSON.stringify(Object.keys(APP.en)) && APP.pt.tools.length === APP.en.tools.length, "Portuguese has every text the others have");
  ok(COMMANDS.pt.map(([x]) => x).join() === COMMANDS.en.map(([x]) => x).join() && GROUP_COMMANDS.pt[0][0] === "text", "same commands in Portuguese");
  ok(ABOUT.pt[0].length <= 120 && ABOUT.pt[1].length <= 512 && COMMANDS.pt.every(([, d]) => d.length <= 256) && T.pt.proTitle.length <= 32 && T.pt.yearTitle.length <= 32 && T.pt.packTitle({ packUses: 40 }).length <= 32, "Portuguese within Telegram's limits");
  const cc = { free: 3, pro: 40, packUses: 40, packStars: 100, proStars: 250, yearStars: 2000 }, all = [];
  // each text is filled with the first set of values that fills its English twin cleanly; the Portuguese must fill too
  const clean = (x) => typeof x === "string" && x && !/undefined|NaN|\[object/.test(x), tries = [[{ ...cc, left: 2, credits: 1 }, "x"], ["x", cc], [5, 7], ["2027-01-30", 2]];
  const fillLike = (enF, ptF) => { const a = tries.find((x) => clean(enF(...x))); return a ? ptF(...a) : "no English values"; };
  for (const [k, v] of Object.entries(T.pt)) if (typeof v === "function") all.push(fillLike(T.en[k], v)); else if (typeof v === "string") all.push(v);
  for (const [k, v] of Object.entries(T.pt.b)) all.push(typeof v === "function" ? fillLike(T.en.b[k], v) : v);
  for (const [k, v] of Object.entries(APP.pt)) all.push(typeof v === "function" ? fillLike(APP.en[k], v) : JSON.stringify(v));
  ok(all.length > 70 && all.every(clean), "every Portuguese text fills in");
  ok(T.pt.b.buyPack(1, 7) === "1 uso extra: 7 Stars" && T.pt.b.buyPack(40, 100) === "40 usos extras: 100 Stars" && T.pt.hello(cc).includes("3 usos grátis por dia") && T.pt.hello({ free: 1 }).includes("1 uso grátis por dia"), "Portuguese singular and plural");
  ok(langOf("pt-br") === "pt" && langOf("pt") === "pt" && langOf("PT-PT") === "pt" && langOf("ar-SA") === "ar" && langOf("fr") === "en" && langOf(undefined) === "en", "language from Telegram's code");
  ok(tzOf("pt-br") === -180 && tzOf("pt") === 0 && tzOf("ar") === 180 && tzOf("en") === 0, "first time zone guess");
  calls = []; await bot.fetch(new Request("https://pt.example/"), env, ctx); // a new address runs setup again
  const cm = (scope) => calls.filter((x) => x[0] === "setMyCommands" && x[1].scope.type === scope && x[1].language_code === "pt");
  ok(cm("all_private_chats").length === 1 && cm("all_private_chats")[0][1].commands[1].description === "Mais usos" && cm("all_group_chats").length === 1, "setup sends the Portuguese menus");
  ok(calls.some((x) => x[0] === "setMyShortDescription" && x[1].language_code === "pt" && x[1].short_description === ABOUT.pt[0]) && calls.some((x) => x[0] === "setMyDescription" && x[1].language_code === "pt") && calls.some((x) => x[0] === "setMyDescription" && !("language_code" in x[1])), "setup sends the Portuguese descriptions; English stays the default");
  calls = []; await bot.fetch(new Request("https://b.example/"), env, ctx);
  await msg(400, { text: "/start" }, "pt-br"); ok(said().includes("Oi!") && said().includes("3 usos grátis"), "Portuguese start"); ok((await user(400)).lang === "pt" && (await user(400)).tz === -180, "Portuguese user, Brasília time");
  await msg(400, { text: "um texto qualquer" }, "pt-br"); { const kbd = calls.at(-1)[1].reply_markup.inline_keyboard.flat().map((b) => b.callback_data); ok(kbd.length === 6 && kbd.includes("j:pt") && kbd.includes("j:en") && calls.at(-1)[1].text === T.pt.pick, "Portuguese buttons: to Portuguese and to English"); }
  await msg(401, { text: "some text" }); ok(!calls.at(-1)[1].reply_markup.inline_keyboard.flat().some((b) => b.callback_data === "j:pt"), "English speakers keep the old buttons");
  ai = async (m, i) => { seen = i; return { response: "RESULT" }; };
  await cb(400, "j:pt", { text: "Hello" }); ok(/Brazilian Portuguese/.test(seen.messages[0].content) && seen.messages[1].content === "Hello" && said().includes("RESULT"), "to Portuguese job");
  // /lang (31 Dec 2026, 18:3x): no code → four buttons, each name in its own language, the current one ticked; names work too
  await msg(400, { text: "/lang" }); { const m = calls.at(-1)[1], kbd = m.reply_markup?.inline_keyboard || [];
    ok(m.text === T.pt.langPick && kbd.length === 4 && kbd.map((r) => r.length).join() === "2,2,2,1" && kbd.flat().map((b) => b.callback_data).join() === "l:en,l:ar,l:pt,l:id,l:es,l:tr,l:de" && kbd.flat().map((b) => b.text).join() === "English,العربية,✓ Português,Indonesia,Español,Türkçe,Deutsch" && (await user(400)).lang === "pt", "/lang alone: picker in seven languages (rows of two), Portuguese ticked, nothing changed"); }
  await cb(400, "l:id"); ok(said() === T.id.lang && (await user(400)).lang === "id", "picker button sets Indonesian");
  await cb(400, "l:xx"); ok(!calls.some((x) => x[0] === "sendMessage") && (await user(400)).lang === "id", "unknown picker button does nothing");
  await msg(400, { text: "/lang" }); ok(calls.at(-1)[1].text === T.id.langPick && calls.at(-1)[1].reply_markup.inline_keyboard.flat().find((b) => b.callback_data === "l:id").text === "✓ Indonesia", "picker in Indonesian, Indonesia ticked");
  await msg(400, { text: "/lang xx" }); ok(calls.at(-1)[1].text === T.id.langPick && (await user(400)).lang === "id", "/lang with an unknown word shows the picker, changes nothing");
  await msg(400, { text: "/lang English" }); ok(said() === T.en.lang && (await user(400)).lang === "en", "/lang English");
  await msg(400, { text: "/lang عربي" }); ok((await user(400)).lang === "ar", "/lang عربي");
  await msg(400, { text: "/lang Indonesia" }); ok((await user(400)).lang === "id", "/lang Indonesia (was: jumped to the next language)");
  await msg(400, { text: "/lang português" }); ok((await user(400)).lang === "pt", "/lang português");
  await msg(400, { text: "/lang pt-BR" }); ok((await user(400)).lang === "pt", "/lang pt-BR");
  ok(langFrom("PORTUGUÊS") === "pt" && langFrom("inglês") === "en" && langFrom("Inggris") === "en" && langFrom("Bahasa  Indonesia") === "id" && langFrom("in") === "id" && langFrom("الإندونيسية") === "id" && langFrom("الإنجليزية") === "en" && langFrom("árabe") === "ar" && langFrom("البرتغالية") === "pt" && langFrom("en_US") === "en"
    && langFrom("") === null && langFrom("fr") === null && langFrom("french") === null && langFrom("english please") === null, "language names and codes in every bot language");
  ok(LANGS.every((l) => LANG_NAMES[l] && typeof T[l].langPick === "string" && T[l].langPick.length > 3), "every language has a name and a picker line");
  await msg(400, { text: "/lang pt" });
  ok(looksPt("Olá, você está bem?") && looksPt("não sei") && !looksPt("Hello, how are you?") && !looksPt("") , "Portuguese guess");
  ok(guestTarget("pt", "Você vem amanhã?") === "en" && guestTarget("pt", "See you tomorrow") === "pt" && guestTarget("pt", "مرحبا") === "pt" && guestTarget("en", "مرحبا") === "en" && guestTarget("ar", "hello") === "ar" && guestTarget("en", "hello") === "ar", "guest translation target per language");
  const PC = { id: 402, type: "private" }, long = (x) => ({ message_id: 7, from: from(403), chat: PC, text: x.repeat(12) });
  await send({ guest_message: { message_id: 8, guest_query_id: "gp1", from: from(400, "pt-br"), chat: PC, text: "@test_bot traduzir", reply_to_message: long("Você pode me ligar amanhã cedo? ") } });
  ok(/natural English/.test(seen.messages[0].content) && calls.some((x) => x[0] === "answerGuestQuery"), "guest: 'traduzir' on Portuguese → English");
  await send({ guest_message: { message_id: 8, guest_query_id: "gp2", from: from(400, "pt-br"), chat: PC, text: "@test_bot traduzir", reply_to_message: long("Can you call me early tomorrow? ") } });
  ok(/Brazilian Portuguese/.test(seen.messages[0].content), "guest: 'traduzir' on English → Portuguese");
  calls = []; const pg = await (await bot.fetch(new Request("https://b.example/app"), env, ctx)).text();
  ok(pg.includes(JSON.stringify(APP.pt.title)) && pg.includes("250 Stars a cada 30 dias") && pg.includes('startsWith("pt")'), "Mini App carries Portuguese and picks it for pt users"); }
// Indonesian (31 Dec 2026, evening): own texts, menus, buttons, Jakarta time guess, /lang id, guest 'terjemahkan', Mini App
{ ok(JSON.stringify(Object.keys(T.id)) === JSON.stringify(Object.keys(T.en)) && JSON.stringify(Object.keys(T.id.b)) === JSON.stringify(Object.keys(T.en.b)) && ["en", "ar", "pt"].every((l) => JSON.stringify(Object.keys(T[l].b)) === JSON.stringify(Object.keys(T.id.b))) && JSON.stringify(Object.keys(APP.id)) === JSON.stringify(Object.keys(APP.en)) && APP.id.tools.length === APP.en.tools.length, "Indonesian has every text the others have, and every language has the To Indonesian button");
  ok(COMMANDS.id.map(([x]) => x).join() === COMMANDS.en.map(([x]) => x).join() && GROUP_COMMANDS.id[0][0] === "text" && LANGS.every((l) => COMMANDS[l].find(([x]) => x === "lang")[1].includes("Indonesia")), "same commands in Indonesian; /lang names all four languages");
  ok(ABOUT.id[0].length <= 120 && ABOUT.id[1].length <= 512 && COMMANDS.id.every(([, d]) => d.length <= 256) && T.id.proTitle.length <= 32 && T.id.yearTitle.length <= 32 && T.id.packTitle({ packUses: 40 }).length <= 32, "Indonesian within Telegram's limits");
  const cc = { free: 3, pro: 40, packUses: 40, packStars: 100, proStars: 250, yearStars: 2000 }, all = [];
  const clean = (x) => typeof x === "string" && x && !/undefined|NaN|\[object/.test(x), tries = [[{ ...cc, left: 2, credits: 1 }, "x"], ["x", cc], [5, 7], ["2027-01-30", 2]];
  const fillLike = (enF, idF) => { const a = tries.find((x) => clean(enF(...x))); return a ? idF(...a) : "no English values"; };
  for (const [k, v] of Object.entries(T.id)) if (typeof v === "function") all.push(fillLike(T.en[k], v)); else if (typeof v === "string") all.push(v);
  for (const [k, v] of Object.entries(T.id.b)) all.push(typeof v === "function" ? fillLike(T.en.b[k], v) : v);
  for (const [k, v] of Object.entries(APP.id)) all.push(typeof v === "function" ? fillLike(APP.en[k], v) : JSON.stringify(v));
  ok(all.length > 70 && all.every(clean), "every Indonesian text fills in");
  // the time-of-reset texts say both UTC and Jakarta time, and they must agree (00:00 UTC = 07:00 WIB)
  ok(["limitPro", "busy", "full"].every((k) => T.id[k].includes("00:00 UTC (07:00 WIB)")) && T.id.limit(cc).includes("00:00 UTC (07:00 WIB)") && T.id.gLimit(cc).includes("07:00 WIB"), "reset time in UTC and WIB");
  ok(T.id.b.buyPack(1, 7) === "1 kali pakai tambahan: 7 Stars" && T.id.b.buyPack(40, 100) === "40 kali pakai tambahan: 100 Stars" && T.id.hello(cc).includes("3 kali pakai gratis setiap hari") && T.id.b.buyYear(2000, 33) === "Pro setahun: 2000 Stars sekali bayar (hemat 33%)", "Indonesian counts and prices");
  ok(langOf("id") === "id" && langOf("ID") === "id" && langOf("id-ID") === "id" && langOf("pt-br") === "pt" && langOf("ms") === "en" && langOf("it") === "en", "Indonesian from Telegram's code; Malay and Italian stay English");
  ok(tzOf("id") === 420 && tzOf("pt-br") === -180 && tzOf("ar") === 180 && tzOf("en") === 0, "Jakarta time guess");
  calls = []; await bot.fetch(new Request("https://idn.example/"), env, ctx); // a new address runs setup again
  const cm = (scope) => calls.filter((x) => x[0] === "setMyCommands" && x[1].scope.type === scope && x[1].language_code === "id");
  ok(cm("all_private_chats").length === 1 && cm("all_private_chats")[0][1].commands[1].description === "Tambah kuota" && cm("all_group_chats").length === 1, "setup sends the Indonesian menus");
  ok(calls.some((x) => x[0] === "setMyShortDescription" && x[1].language_code === "id" && x[1].short_description === ABOUT.id[0]) && calls.some((x) => x[0] === "setMyDescription" && x[1].language_code === "id"), "setup sends the Indonesian descriptions");
  calls = []; await bot.fetch(new Request("https://b.example/"), env, ctx);
  await msg(410, { text: "/start" }, "id"); ok(said().startsWith("Hai!") && said().includes("3 kali pakai gratis"), "Indonesian start"); ok((await user(410)).lang === "id" && (await user(410)).tz === 420, "Indonesian user, Jakarta time");
  await msg(410, { text: "teks apa saja" }, "id"); { const kbd = calls.at(-1)[1].reply_markup.inline_keyboard.flat(); ok(kbd.length === 6 && kbd.some((b) => b.callback_data === "j:id" && b.text === T.id.b.id) && kbd.some((b) => b.callback_data === "j:en") && !kbd.some((b) => b.callback_data === "j:pt") && calls.at(-1)[1].text === T.id.pick, "Indonesian buttons: to Indonesian and to English"); }
  await msg(400, { text: "um texto qualquer" }); ok(calls.at(-1)[1].reply_markup.inline_keyboard.flat().some((b) => b.callback_data === "j:pt") && !calls.at(-1)[1].reply_markup.inline_keyboard.flat().some((b) => b.callback_data === "j:id"), "Portuguese speakers keep their buttons");
  ai = async (m, i) => { seen = i; return { response: "HASIL" }; };
  await cb(410, "j:id", { text: "Hello" }); ok(/natural Indonesian/.test(seen.messages[0].content) && seen.messages[1].content === "Hello" && said().includes("HASIL"), "to Indonesian job");
  await msg(410, { text: "/lang id" }); ok(said() === T.id.lang && (await user(410)).lang === "id", "/lang id sets Indonesian at once");
  ok(looksId("Kamu sudah makan belum?") && looksId("terima kasih ya") && looksId("Saya tidak bisa datang") && !looksId("Hello, how are you?") && !looksId("Você vem amanhã?") && !looksId(""), "Indonesian guess");
  ok(guestTarget("id", "Besok kamu datang jam berapa?") === "en" && guestTarget("id", "See you tomorrow") === "id" && guestTarget("id", "مرحبا") === "id" && guestTarget("pt", "Você vem amanhã?") === "en" && guestTarget("en", "hello") === "ar" && guestTarget("ar", "مرحبا") === "en", "guest translation target per language");
  const PC = { id: 411, type: "private" }, long = (x) => ({ message_id: 7, from: from(412), chat: PC, text: x.repeat(12) });
  await send({ guest_message: { message_id: 8, guest_query_id: "gi1", from: from(410, "id"), chat: PC, text: "@test_bot terjemahkan", reply_to_message: long("Bisa telepon aku besok pagi? ") } });
  ok(/natural English/.test(seen.messages[0].content) && calls.some((x) => x[0] === "answerGuestQuery"), "guest: 'terjemahkan' on Indonesian → English");
  await send({ guest_message: { message_id: 8, guest_query_id: "gi2", from: from(410, "id"), chat: PC, text: "@test_bot terjemahkan", reply_to_message: long("Can you call me early tomorrow? ") } });
  ok(/natural Indonesian/.test(seen.messages[0].content), "guest: 'terjemahkan' on English → Indonesian");
  await send({ guest_message: { message_id: 8, guest_query_id: "gi3", from: from(413, "id"), chat: PC, text: "@test_bot", reply_to_message: long("Can you call me early tomorrow? ") } });
  ok(/^Summarize/.test(seen.messages[0].content) && (await user(413)).lang === "id", "guest: no 'terjemahkan' → summary (a new Indonesian user)");
  calls = []; const pg = await (await bot.fetch(new Request("https://b.example/app"), env, ctx)).text();
  ok(pg.includes(JSON.stringify(APP.id.title)) && pg.includes("250 Stars setiap 30 hari") && pg.includes('startsWith("id")'), "Mini App carries Indonesian and picks it for id users"); }
// Spanish (1 Jan 2027): own texts, menus, buttons, Mexico City time guess, /lang es, guest 'traducir', /remind words, Mini App
{ ok(JSON.stringify(Object.keys(T.es)) === JSON.stringify(Object.keys(T.en)) && LANGS.every((l) => JSON.stringify(Object.keys(T[l].b)) === JSON.stringify(Object.keys(T.es.b))) && JSON.stringify(Object.keys(APP.es)) === JSON.stringify(Object.keys(APP.en)) && APP.es.tools.length === APP.en.tools.length, "Spanish has every text the others have, and every language has the To Spanish button");
  ok(COMMANDS.es.map(([x]) => x).join() === COMMANDS.en.map(([x]) => x).join() && GROUP_COMMANDS.es[0][0] === "text" && LANGS.every((l) => COMMANDS[l].find(([x]) => x === "lang")[1].includes("Español")), "same commands in Spanish; /lang names all five languages");
  ok(ABOUT.es[0].length <= 120 && ABOUT.es[1].length <= 512 && COMMANDS.es.every(([, d]) => d.length <= 256) && GROUP_COMMANDS.es.every(([, d]) => d.length <= 256) && T.es.proTitle.length <= 32 && T.es.yearTitle.length <= 32 && T.es.packTitle({ packUses: 40 }).length <= 32, "Spanish within Telegram's limits");
  const cc = { free: 3, pro: 40, packUses: 40, packStars: 100, proStars: 250, yearStars: 2000 }, all = [];
  const clean = (x) => typeof x === "string" && x && !/undefined|NaN|\[object/.test(x), tries = [[{ ...cc, left: 2, credits: 1 }, "x"], ["x", cc], [5, 7], ["2027-01-30", 2]];
  const fillLike = (enF, esF) => { const a = tries.find((x) => clean(enF(...x))); return a ? esF(...a) : "no English values"; };
  for (const [k, v] of Object.entries(T.es)) if (typeof v === "function") all.push(fillLike(T.en[k], v)); else if (typeof v === "string") all.push(v);
  for (const [k, v] of Object.entries(T.es.b)) all.push(typeof v === "function" ? fillLike(T.en.b[k], v) : v);
  for (const [k, v] of Object.entries(APP.es)) all.push(typeof v === "function" ? fillLike(APP.en[k], v) : JSON.stringify(v));
  ok(all.length > 70 && all.every(clean) && !all.some((x) => /\b(você|não|obrigad|usos grátis)\b/i.test(x)), "every Spanish text fills in, no Portuguese left in it");
  // reset times name UTC and Mexico City, and they must agree (00:00 UTC = 18:00 in Mexico City, UTC-6 all year)
  ok(["limitPro", "busy", "full"].every((k) => T.es[k].includes("00:00 UTC (18:00 en Ciudad de México)")) && T.es.limit(cc).includes("00:00 UTC (18:00 en Ciudad de México)") && T.es.gLimit(cc).includes("18:00 en Ciudad de México"), "reset time in UTC and Mexico City");
  ok(T.es.b.buyPack(1, 7) === "1 uso extra: 7 Stars" && T.es.b.buyPack(40, 100) === "40 usos extra: 100 Stars" && T.es.hello(cc).includes("3 usos gratis al día") && T.es.hello({ free: 1 }).includes("1 uso gratis al día") && T.es.b.buyYear(2000, 33) === "Pro por un año: 2000 Stars una vez (33% menos)" && T.es.remindMax(1) === "Puedes tener 1 recordatorio a la vez.", "Spanish singular, plural and prices");
  ok(langOf("es") === "es" && langOf("ES") === "es" && langOf("es-MX") === "es" && langOf("es-419") === "es" && langOf("pt-br") === "pt" && langOf("eu") === "en" && langOf("ca") === "en", "Spanish from Telegram's code; Basque and Catalan stay English");
  ok(tzOf("es") === -360 && tzOf("es-MX") === -360 && tzOf("es-419") === -360 && tzOf("es-ES") === 60 && tzOf("es-AR") === -180 && tzOf("es-co") === -300 && tzOf("pt-br") === -180 && tzOf("en") === 0, "Spanish time guess: Mexico City unless the code names the country");
  ok(langFrom("Español") === "es" && langFrom("espanol") === "es" && langFrom("castellano") === "es" && langFrom("es-MX") === "es" && langFrom("الإسبانية") === "es" && langFrom("inglés") === "en" && langFrom("portugués") === "pt", "Spanish names and codes");
  { const t0 = Date.UTC(2027, 0, 1, 12, 0, 0) / 1000, R = (x) => parseReminder(x, -360, t0);
    ok(R("20 minutos Llamar")?.due === t0 + 1200 && R("2 horas Salir")?.due === t0 + 7200 && R("3 días Pagar")?.due === t0 + 3 * 86400 && R("1 día Pagar")?.due === t0 + 86400, "/remind Spanish units: minutos, horas, días");
    ok(R("todos los días 08:00 Planear el día")?.daily === 1 && R("todos los dias 08:00 Planear")?.daily === 1 && R("cada día 21:00 Leer")?.daily === 1 && R("todos los días 08:00 Planear el día").text === "Planear el día", "/remind 'todos los días' / 'cada día' is daily, text kept as typed");
    ok(R("18:30 Tomar la medicina")?.due === Date.UTC(2027, 0, 2, 0, 30) / 1000, "/remind 18:30 in Mexico City = 00:30 UTC the next day"); }
  calls = []; await bot.fetch(new Request("https://esp.example/"), env, ctx); // a new address runs setup again
  const cm = (scope) => calls.filter((x) => x[0] === "setMyCommands" && x[1].scope.type === scope && x[1].language_code === "es");
  ok(cm("all_private_chats").length === 1 && cm("all_private_chats")[0][1].commands[1].description === "Más usos" && cm("all_group_chats").length === 1, "setup sends the Spanish menus");
  ok(calls.some((x) => x[0] === "setMyShortDescription" && x[1].language_code === "es" && x[1].short_description === ABOUT.es[0]) && calls.some((x) => x[0] === "setMyDescription" && x[1].language_code === "es"), "setup sends the Spanish descriptions");
  calls = []; await bot.fetch(new Request("https://b.example/"), env, ctx);
  await msg(420, { text: "/start" }, "es"); ok(said().startsWith("¡Hola!") && said().includes("3 usos gratis"), "Spanish start"); ok((await user(420)).lang === "es" && (await user(420)).tz === -360, "Spanish user, Mexico City time");
  await msg(420, { text: "un texto cualquiera" }, "es"); { const kbd = calls.at(-1)[1].reply_markup.inline_keyboard.flat(); ok(kbd.length === 6 && kbd.some((b) => b.callback_data === "j:es" && b.text === T.es.b.es) && kbd.some((b) => b.callback_data === "j:en") && !kbd.some((b) => b.callback_data === "j:pt") && calls.at(-1)[1].text === T.es.pick, "Spanish buttons: to Spanish and to English"); }
  await msg(410, { text: "teks apa saja" }); ok(calls.at(-1)[1].reply_markup.inline_keyboard.flat().some((b) => b.callback_data === "j:id") && !calls.at(-1)[1].reply_markup.inline_keyboard.flat().some((b) => b.callback_data === "j:es"), "Indonesian speakers keep their buttons");
  ai = async (m, i) => { seen = i; return { response: "RESULTADO" }; };
  await cb(420, "j:es", { text: "Hello" }); ok(/Latin American Spanish/.test(seen.messages[0].content) && seen.messages[1].content === "Hello" && said().includes("RESULTADO"), "to Spanish job");
  await msg(420, { text: "/remind todos los días 08:00 Planear el día" }); ok(said().startsWith("⏰ Te lo recordaré:") && said().includes("(UTC-6)"), "Spanish reminder, Mexico City offset shown");
  await msg(401, { text: "/lang es" }); ok(said() === T.es.lang && (await user(401)).lang === "es", "/lang es sets Spanish at once");
  await msg(401, { text: "/lang Español" }); ok((await user(401)).lang === "es", "/lang Español"); await msg(401, { text: "/lang en" });
  ok(looksEs("¿Me puedes llamar mañana?") && looksEs("gracias por todo") && looksEs("Hola, estoy en la oficina") && !looksEs("Hello, how are you?") && !looksEs("Você vem amanhã? Obrigado") && !looksEs("Kamu sudah makan belum?") && !looksEs(""), "Spanish guess, not Portuguese or Indonesian");
  ok(guestTarget("es", "¿Me puedes llamar mañana?") === "en" && guestTarget("es", "See you tomorrow") === "es" && guestTarget("es", "مرحبا") === "es" && guestTarget("pt", "Você vem amanhã?") === "en" && guestTarget("en", "hello") === "ar", "guest translation target for Spanish speakers");
  const PC = { id: 421, type: "private" }, long = (x) => ({ message_id: 7, from: from(422), chat: PC, text: x.repeat(12) });
  await send({ guest_message: { message_id: 8, guest_query_id: "ge1", from: from(420, "es"), chat: PC, text: "@test_bot traducir", reply_to_message: long("¿Me puedes llamar mañana temprano? ") } });
  ok(/natural English/.test(seen.messages[0].content) && calls.some((x) => x[0] === "answerGuestQuery"), "guest: 'traducir' on Spanish → English");
  await send({ guest_message: { message_id: 8, guest_query_id: "ge2", from: from(420, "es"), chat: PC, text: "@test_bot traducir", reply_to_message: long("Can you call me early tomorrow? ") } });
  ok(/Latin American Spanish/.test(seen.messages[0].content), "guest: 'traducir' on English → Spanish");
  calls = []; const pg = await (await bot.fetch(new Request("https://b.example/app"), env, ctx)).text();
  ok(pg.includes(JSON.stringify(APP.es.title)) && pg.includes("250 Stars cada 30 días") && pg.includes('startsWith("es")'), "Mini App carries Spanish and picks it for es users"); }
// Turkish (1 Jan 2027, 17:xx): own texts, menus, buttons, Türkiye time (+3), /lang tr, guest 'çevir', /remind words, Mini App
{ ok(JSON.stringify(Object.keys(T.tr)) === JSON.stringify(Object.keys(T.en)) && LANGS.every((l) => JSON.stringify(Object.keys(T[l].b)) === JSON.stringify(Object.keys(T.tr.b))) && JSON.stringify(Object.keys(APP.tr)) === JSON.stringify(Object.keys(APP.en)) && APP.tr.tools.length === APP.en.tools.length, "Turkish has every text the others have, and every language has the To Turkish button");
  ok(COMMANDS.tr.map(([x]) => x).join() === COMMANDS.en.map(([x]) => x).join() && GROUP_COMMANDS.tr[0][0] === "text" && LANGS.every((l) => COMMANDS[l].find(([x]) => x === "lang")[1].endsWith("Español / Türkçe / Deutsch")), "same commands in Turkish; /lang names all seven languages");
  ok(ABOUT.tr[0].length <= 120 && ABOUT.tr[1].length <= 512 && COMMANDS.tr.every(([, d]) => d.length <= 256) && GROUP_COMMANDS.tr.every(([, d]) => d.length <= 256) && T.tr.proTitle.length <= 32 && T.tr.yearTitle.length <= 32 && T.tr.packTitle({ packUses: 40 }).length <= 32, "Turkish within Telegram's limits");
  const cc = { free: 3, pro: 40, packUses: 40, packStars: 100, proStars: 250, yearStars: 2000 }, all = [];
  const clean = (x) => typeof x === "string" && x && !/undefined|NaN|\[object/.test(x), tries = [[{ ...cc, left: 2, credits: 1 }, "x"], ["x", cc], [5, 7], ["2027-01-30", 2]];
  const fillLike = (enF, trF) => { const a = tries.find((x) => clean(enF(...x))); return a ? trF(...a) : "no English values"; };
  for (const [k, v] of Object.entries(T.tr)) if (typeof v === "function") all.push(fillLike(T.en[k], v)); else if (typeof v === "string") all.push(v);
  for (const [k, v] of Object.entries(T.tr.b)) all.push(typeof v === "function" ? fillLike(T.en.b[k], v) : v);
  for (const [k, v] of Object.entries(APP.tr)) all.push(typeof v === "function" ? fillLike(APP.en[k], v) : JSON.stringify(v));
  ok(all.length > 70 && all.every(clean) && !all.some((x) => /\b(usos|uses|kali pakai|gracias)\b/i.test(x)), "every Turkish text fills in, no other language left in it");
  // reset times name UTC and Türkiye, and they must agree (00:00 UTC = 03:00 in Türkiye, UTC+3 all year)
  ok(["limitPro", "busy", "full"].every((k) => T.tr[k].includes("(Türkiye saatiyle 03:00)")) && T.tr.limit(cc).includes("00:00 UTC'de (Türkiye saatiyle 03:00)") && T.tr.gLimit(cc).includes("Türkiye saatiyle 03:00"), "reset time in UTC and Türkiye time");
  ok(T.tr.b.buyPack(1, 7) === "1 ek kullanım: 7 Stars" && T.tr.b.buyPack(40, 100) === "40 ek kullanım: 100 Stars" && T.tr.hello(cc).includes("Her gün 3 ücretsiz kullanım hakkın var.") && T.tr.b.buyYear(2000, 33) === "1 yıllık Pro: tek seferde 2000 Stars (%33 daha az)" && APP.tr.buyYear(cc, 33).includes("%33 daha az") && T.tr.remindMax(50) === "Aynı anda en fazla 50 hatırlatıcın olabilir.", "Turkish numbers (no plural after a number), percent written %33");
  ok(langOf("tr") === "tr" && langOf("TR") === "tr" && langOf("tr-TR") === "tr" && langOf("es") === "es" && langOf("tk") === "en" && langOf("az") === "en", "Turkish from Telegram's code; Turkmen and Azerbaijani stay English");
  ok(tzOf("tr") === 180 && tzOf("tr-TR") === 180 && tzOf("ar") === 180 && tzOf("es") === -360 && tzOf("en") === 0, "Turkish time guess: Türkiye +3");
  ok(langFrom("Türkçe") === "tr" && langFrom("turkce") === "tr" && langFrom("TÜRKÇE") === "tr" && langFrom("turkish") === "tr" && langFrom("turco") === "tr" && langFrom("bahasa turki") === "tr" && langFrom("التركية") === "tr" && langFrom("tr-TR") === "tr" && langFrom("İngilizce") === "en" && langFrom("arapça") === "ar" && langFrom("İspanyolca") === "es" && langFrom("portekizce") === "pt" && langFrom("endonezce") === "id" && langFrom("tk") === null, "Turkish names and codes, and Turkish names of the other languages");
  ok(langFrom("Türk") === "tr" && langFrom("türk") === "tr" && langFrom("Türkiye") === "tr" && langFrom("TÜRKİYE") === "tr" && langFrom("Turkey") === "tr" && langFrom("Türkiye Türkçesi") === "tr" && langFrom("tu") === null && langFrom("turkmen") === null, "/lang Türk, Türkiye, Turkey pick Turkish; Turkmen does not");
  { const t0 = Date.UTC(2027, 0, 1, 12, 0, 0) / 1000, R = (x) => parseReminder(x, 180, t0);
    ok(R("20 dakika Bankayı ara")?.due === t0 + 1200 && R("20 dk Bankayı ara")?.due === t0 + 1200 && R("2 saat Çık")?.due === t0 + 7200 && R("3 gün Öde")?.due === t0 + 3 * 86400 && R("1 gün Öde")?.due === t0 + 86400, "/remind Turkish units: dakika, dk, saat, gün");
    ok(R("20 dakika sonra Bankayı ara")?.due === t0 + 1200 && R("20 dakika sonra Bankayı ara").text === "Bankayı ara" && R("2 saat sonra Çık")?.due === t0 + 7200 && R("yarım saat sonra Çayı kapat")?.due === t0 + 1800 && R("yarım saat sonra Çayı kapat").text === "Çayı kapat" && R("bir saat sonra Ara")?.due === t0 + 3600, "/remind Turkish 'sonra' (after): the word is not kept in the reminder");
    ok(R("her gün 08:00 Günü planla")?.daily === 1 && R("her gün 08:00 Günü planla").text === "Günü planla" && R("hergün 08.00 Oku")?.daily === 1, "/remind 'her gün' is daily, text kept as typed, 08.00 as Turks often write it");
    ok(R("saat 18:30 İlacını al")?.due === Date.UTC(2027, 0, 1, 15, 30) / 1000 && R("saat 18:30 İlacını al").text === "İlacını al" && R("18.30 İlacını al")?.due === Date.UTC(2027, 0, 1, 15, 30) / 1000, "/remind 'saat 18:30' is a clock time in Türkiye = 15:30 UTC");
    ok(R("yarın 08:00 Toplantı")?.due === Date.UTC(2027, 0, 2, 5, 0) / 1000 && R("yarın saat 08:00 Toplantı")?.due === Date.UTC(2027, 0, 2, 5, 0) / 1000 && R("yarın 08:00 Toplantı").text === "Toplantı", "/remind 'yarın' (tomorrow), with or without 'saat'");
    ok(R("saat Çay") === null && R("bir gün Ara") === null && parseReminder("20 min Call", 0, t0)?.due === t0 + 1200, "Turkish words don't break the others; 'bir gün' alone (= someday) is not a reminder"); }
  calls = []; await bot.fetch(new Request("https://tur.example/"), env, ctx); // a new address runs setup again
  const cm = (scope) => calls.filter((x) => x[0] === "setMyCommands" && x[1].scope.type === scope && x[1].language_code === "tr");
  ok(cm("all_private_chats").length === 1 && cm("all_private_chats")[0][1].commands[1].description === "Daha fazla kullanım" && cm("all_group_chats").length === 1, "setup sends the Turkish menus");
  ok(calls.some((x) => x[0] === "setMyShortDescription" && x[1].language_code === "tr" && x[1].short_description === ABOUT.tr[0]) && calls.some((x) => x[0] === "setMyDescription" && x[1].language_code === "tr"), "setup sends the Turkish descriptions");
  calls = []; await bot.fetch(new Request("https://b.example/"), env, ctx);
  await msg(430, { text: "/start" }, "tr"); ok(said().startsWith("Merhaba!") && said().includes("3 ücretsiz kullanım"), "Turkish start"); ok((await user(430)).lang === "tr" && (await user(430)).tz === 180, "Turkish user, Türkiye time");
  await msg(430, { text: "herhangi bir metin" }, "tr"); { const kbd = calls.at(-1)[1].reply_markup.inline_keyboard.flat(); ok(kbd.length === 6 && kbd.some((b) => b.callback_data === "j:tr" && b.text === T.tr.b.tr) && kbd.some((b) => b.callback_data === "j:en") && !kbd.some((b) => b.callback_data === "j:es") && calls.at(-1)[1].text === T.tr.pick, "Turkish buttons: to Turkish and to English"); }
  await msg(420, { text: "un texto cualquiera" }, "es"); ok(calls.at(-1)[1].reply_markup.inline_keyboard.flat().some((b) => b.callback_data === "j:es") && !calls.at(-1)[1].reply_markup.inline_keyboard.flat().some((b) => b.callback_data === "j:tr"), "Spanish speakers keep their buttons");
  ai = async (m, i) => { seen = i; return { response: "SONUÇ" }; };
  await cb(430, "j:tr", { text: "Hello" }); ok(/natural Turkish/.test(seen.messages[0].content) && seen.messages[1].content === "Hello" && said().includes("SONUÇ"), "to Turkish job");
  await msg(430, { text: "/remind her gün 08:00 Günü planla" }); ok(said().startsWith("⏰ Sana hatırlatacağım:") && said().includes("(UTC+3)"), "Turkish reminder, Türkiye offset shown");
  await msg(430, { text: "/remind 20 dakika sonra Bankayı ara" }); ok(said().startsWith("⏰ Sana hatırlatacağım:"), "Turkish reminder with 'sonra' accepted in the chat");
  await msg(401, { text: "/lang tr" }); ok(said() === T.tr.lang && (await user(401)).lang === "tr", "/lang tr sets Turkish at once");
  await msg(401, { text: "/lang Türkçe" }); ok((await user(401)).lang === "tr", "/lang Türkçe"); await msg(401, { text: "/lang en" });
  ok(looksTr("Yarın beni arar mısın?") && looksTr("teşekkürler, görüşürüz") && looksTr("Merhaba, ofisteyim") && !looksTr("Hello, how are you?") && !looksTr("¿Me puedes llamar mañana?") && !looksTr("Kamu sudah makan belum?") && !looksTr(""), "Turkish guess, not Spanish or Indonesian");
  ok(guestTarget("tr", "Yarın beni arar mısın?") === "en" && guestTarget("tr", "See you tomorrow") === "tr" && guestTarget("tr", "مرحبا") === "tr" && guestTarget("es", "¿Me puedes llamar mañana?") === "en" && guestTarget("en", "hello") === "ar", "guest translation target for Turkish speakers");
  const PC = { id: 431, type: "private" }, long = (x) => ({ message_id: 7, from: from(432), chat: PC, text: x.repeat(12) });
  await send({ guest_message: { message_id: 8, guest_query_id: "gt1", from: from(430, "tr"), chat: PC, text: "@test_bot çevir", reply_to_message: long("Yarın sabah beni arar mısın? ") } });
  ok(/natural English/.test(seen.messages[0].content) && calls.some((x) => x[0] === "answerGuestQuery"), "guest: 'çevir' on Turkish → English");
  await send({ guest_message: { message_id: 8, guest_query_id: "gt2", from: from(430, "tr"), chat: PC, text: "@test_bot cevir", reply_to_message: long("Can you call me early tomorrow? ") } });
  ok(/natural Turkish/.test(seen.messages[0].content), "guest: 'cevir' (no cedilla) on English → Turkish");
  calls = []; const pg = await (await bot.fetch(new Request("https://b.example/app"), env, ctx)).text();
  ok(pg.includes(JSON.stringify(APP.tr.title)) && pg.includes("30 günde bir 250 Stars") && pg.includes('startsWith("tr")'), "Mini App carries Turkish and picks it for tr users"); }
// German (2 Jan 2027, 05:xx): own texts, menus, buttons, +1 time guess, /lang de, guest 'übersetze', /remind words, Mini App
{ ok(JSON.stringify(Object.keys(T.de)) === JSON.stringify(Object.keys(T.en)) && LANGS.every((l) => JSON.stringify(Object.keys(T[l].b)) === JSON.stringify(Object.keys(T.de.b))) && JSON.stringify(Object.keys(APP.de)) === JSON.stringify(Object.keys(APP.en)) && APP.de.tools.length === APP.en.tools.length, "German has every text the others have, and every language has the To German button");
  ok(COMMANDS.de.map(([x]) => x).join() === COMMANDS.en.map(([x]) => x).join() && GROUP_COMMANDS.de[0][0] === "text" && LANGS.every((l) => COMMANDS[l] && GROUP_COMMANDS[l] && ABOUT[l] && APP[l]), "same commands in German; every language has menus, descriptions and a Mini App");
  ok(ABOUT.de[0].length <= 120 && ABOUT.de[1].length <= 512 && COMMANDS.de.every(([, d]) => d.length <= 256) && GROUP_COMMANDS.de.every(([, d]) => d.length <= 256) && T.de.proTitle.length <= 32 && T.de.yearTitle.length <= 32 && T.de.packTitle({ packUses: 40 }).length <= 32, "German within Telegram's limits");
  const cc = { free: 3, pro: 40, packUses: 40, packStars: 100, proStars: 250, yearStars: 2000 }, all = [];
  const clean = (x) => typeof x === "string" && x && !/undefined|NaN|\[object/.test(x), tries = [[{ ...cc, left: 2, credits: 1 }, "x"], ["x", cc], [5, 7], ["2027-01-30", 2]];
  const fillLike = (enF, deF) => { const a = tries.find((x) => clean(enF(...x))); return a ? deF(...a) : "no English values"; };
  for (const [k, v] of Object.entries(T.de)) if (typeof v === "function") all.push(fillLike(T.en[k], v)); else if (typeof v === "string") all.push(v);
  for (const [k, v] of Object.entries(T.de.b)) all.push(typeof v === "function" ? fillLike(T.en.b[k], v) : v);
  for (const [k, v] of Object.entries(APP.de)) all.push(typeof v === "function" ? fillLike(APP.en[k], v) : JSON.stringify(v));
  ok(all.length > 70 && all.every(clean) && !all.some((x) => /\b(usos|uses|kullanım|kali pakai|gracias)\b/i.test(x)), "every German text fills in, no other language left in it");
  ok(Object.keys(T.de).every((k) => typeof T.de[k] !== "string" || T.de[k] !== T.en[k]) && Object.keys(APP.de).every((k) => typeof APP.de[k] !== "string" || APP.de[k] !== APP.en[k]) && T.de.lang === "Sprache: Deutsch.", "no German text is a copy of the English one");
  // reset times name UTC and German time, winter and summer (00:00 UTC = 01:00 CET = 02:00 CEST)
  ok(["limitPro", "busy", "full"].every((k) => T.de[k].includes("(in Deutschland 01:00 Uhr, im Sommer 02:00 Uhr)")) && T.de.limit(cc).includes("um 00:00 UTC erneuert (in Deutschland 01:00 Uhr, im Sommer 02:00 Uhr)") && T.de.gLimit(cc).includes("01:00 Uhr"), "reset time in UTC and German time");
  ok(T.de.b.buyPack(1, 7) === "1 Extra-Nutzung: 7 Stars" && T.de.b.buyPack(40, 100) === "40 Extra-Nutzungen: 100 Stars" && T.de.hello(cc).includes("Du hast jeden Tag 3 kostenlose Nutzungen.") && T.de.hello({ free: 1 }).includes("1 kostenlose Nutzung.") && T.de.limit(cc).startsWith("Du hast deine 3 kostenlosen Nutzungen") && T.de.b.buyYear(2000, 33) === "Pro für ein Jahr: 2000 Stars einmalig (33 % günstiger)" && T.de.remindMax(3) === "Du kannst 3 Erinnerungen gleichzeitig haben." && T.de.remindMax(1) === "Du kannst 1 Erinnerung gleichzeitig haben." && T.de.packTitle({ packUses: 40 }) === "40 Extra-Nutzungen", "German singular and plural, percent written '33 %'");
  ok(langOf("de") === "de" && langOf("DE") === "de" && langOf("de-AT") === "de" && langOf("de-ch") === "de" && langOf("nl") === "en" && langOf("da") === "en", "German from Telegram's code (Austria and Switzerland too); Dutch and Danish stay English");
  ok(tzOf("de") === 60 && tzOf("de-AT") === 60 && tzOf("tr") === 180 && tzOf("en") === 0, "German time guess: +1 (winter; the texts tell people /tz +2 in summer)");
  ok(langFrom("Deutsch") === "de" && langFrom("deutsch") === "de" && langFrom("german") === "de" && langFrom("alemão") === "de" && langFrom("alemán") === "de" && langFrom("bahasa jerman") === "de" && langFrom("almanca") === "de" && langFrom("الألمانية") === "de" && langFrom("de-DE") === "de" && langFrom("Englisch") === "en" && langFrom("arabisch") === "ar" && langFrom("Spanisch") === "es" && langFrom("portugiesisch") === "pt" && langFrom("indonesisch") === "id" && langFrom("Türkisch") === "tr" && langFrom("nl") === null, "German names and codes, and German names of the other languages");
  { const t0 = Date.UTC(2027, 0, 2, 12, 0, 0) / 1000, R = (x) => parseReminder(x, 60, t0);
    ok(R("20 Minuten Bank anrufen")?.due === t0 + 1200 && R("20 min Bank anrufen")?.due === t0 + 1200 && R("20 Min. Bank anrufen")?.due === t0 + 1200 && R("20 Min. Bank anrufen").text === "Bank anrufen" && R("2 Stunden Los")?.due === t0 + 7200 && R("2 Std. Los")?.due === t0 + 7200 && R("1 Stunde Los")?.due === t0 + 3600 && R("3 Tage Miete zahlen")?.due === t0 + 3 * 86400 && R("1 Tag Zahlen")?.due === t0 + 86400, "/remind German units: Minuten, Min., Stunde(n), Std., Tag(e), dot after the unit kept out of the text");
    ok(R("in 20 Minuten Tee")?.due === t0 + 1200 && R("in 3 Tagen Miete zahlen")?.due === t0 + 3 * 86400 && R("in einer halben Stunde Tee")?.due === t0 + 1800 && R("in einer halben Stunde Tee").text === "Tee" && R("in einer Stunde Los")?.due === t0 + 3600 && R("in einer Viertelstunde Los")?.due === t0 + 900 && R("in einem Tag Los")?.due === t0 + 86400, "/remind 'in 20 Minuten', 'in einer halben Stunde', 'in einer Stunde'");
    ok(R("täglich 08:00 Tag planen")?.daily === 1 && R("täglich 08:00 Tag planen").text === "Tag planen" && R("jeden Tag 07:30 Laufen")?.daily === 1 && R("taeglich 08:00 Lesen")?.daily === 1, "/remind 'täglich' / 'jeden Tag' is daily, text kept as typed");
    ok(R("um 18:30 Tablette nehmen")?.due === Date.UTC(2027, 0, 2, 17, 30) / 1000 && R("um 18:30 Tablette nehmen").text === "Tablette nehmen" && R("18 Uhr Abendessen")?.due === Date.UTC(2027, 0, 2, 17, 0) / 1000 && R("18 Uhr Abendessen").text === "Abendessen" && R("um 8 Uhr Anrufen")?.due === Date.UTC(2027, 0, 3, 7, 0) / 1000 && R("um 18:30 Uhr Sport")?.due === Date.UTC(2027, 0, 2, 17, 30) / 1000 && R("25 Uhr X") === null, "/remind 'um 18:30', '18 Uhr' = 18:00 (24-hour clock), '8 Uhr' already past → tomorrow 08:00 in Germany = 07:00 UTC");
    ok(R("morgen 08:00 Termin")?.due === Date.UTC(2027, 0, 3, 7, 0) / 1000 && R("morgen um 9 Uhr Arzt")?.due === Date.UTC(2027, 0, 3, 8, 0) / 1000 && R("morgen 08:00 Termin").text === "Termin", "/remind 'morgen' (tomorrow), with 'um' and 'Uhr'");
    ok(R("Uhr X") === null && R("8 Anrufen") === null && parseReminder("20 min Call", 0, t0)?.due === t0 + 1200 && parseReminder("8pm Call", 0, t0)?.due === Date.UTC(2027, 0, 2, 20, 0) / 1000 && parseReminder("20 dakika sonra Ara", 180, t0)?.due === t0 + 1200, "German words don't break the others; '8 Anrufen' alone still asks for a clock time"); }
  calls = []; await bot.fetch(new Request("https://ger.example/"), env, ctx); // a new address runs setup again
  const cm = (scope) => calls.filter((x) => x[0] === "setMyCommands" && x[1].scope.type === scope && x[1].language_code === "de");
  ok(cm("all_private_chats").length === 1 && cm("all_private_chats")[0][1].commands[1].description === "Mehr Nutzungen" && cm("all_group_chats").length === 1, "setup sends the German menus");
  ok(calls.some((x) => x[0] === "setMyShortDescription" && x[1].language_code === "de" && x[1].short_description === ABOUT.de[0]) && calls.some((x) => x[0] === "setMyDescription" && x[1].language_code === "de"), "setup sends the German descriptions");
  calls = []; await bot.fetch(new Request("https://b.example/"), env, ctx);
  await msg(440, { text: "/start" }, "de"); ok(said().startsWith("Hallo!") && said().includes("3 kostenlose Nutzungen"), "German start"); ok((await user(440)).lang === "de" && (await user(440)).tz === 60, "German user, +1 time");
  await msg(440, { text: "irgendein Text" }, "de"); { const kbd = calls.at(-1)[1].reply_markup.inline_keyboard.flat(); ok(kbd.length === 6 && kbd.some((b) => b.callback_data === "j:de" && b.text === T.de.b.de) && kbd.some((b) => b.callback_data === "j:en") && !kbd.some((b) => b.callback_data === "j:tr") && calls.at(-1)[1].text === T.de.pick, "German buttons: to German and to English"); }
  await msg(430, { text: "herhangi bir metin" }, "tr"); ok(calls.at(-1)[1].reply_markup.inline_keyboard.flat().some((b) => b.callback_data === "j:tr") && !calls.at(-1)[1].reply_markup.inline_keyboard.flat().some((b) => b.callback_data === "j:de"), "Turkish speakers keep their buttons");
  ai = async (m, i) => { seen = i; return { response: "ERGEBNIS" }; };
  await cb(440, "j:de", { text: "Hello" }); ok(/natural German/.test(seen.messages[0].content) && seen.messages[1].content === "Hello" && said().includes("ERGEBNIS"), "to German job");
  await msg(440, { text: "/remind täglich 08:00 Tag planen" }); ok(said().startsWith("⏰ Ich erinnere dich:") && said().includes("(UTC+1)"), "German reminder, +1 offset shown");
  await msg(440, { text: "/remind in einer halben Stunde Tee" }); ok(said().startsWith("⏰ Ich erinnere dich:"), "German reminder 'in einer halben Stunde' accepted in the chat");
  await msg(440, { text: "/remind 8 Anrufen" }); ok(said() === T.de.remindHelp, "German help when the time is unclear");
  await msg(440, { text: "/tz +2" }); ok(said() === T.de.tzOk("+2") && (await user(440)).tz === 120, "summer time: /tz +2");
  await msg(401, { text: "/lang de" }); ok(said() === T.de.lang && (await user(401)).lang === "de", "/lang de sets German at once");
  await msg(401, { text: "/lang Deutsch" }); ok((await user(401)).lang === "de", "/lang Deutsch"); await msg(401, { text: "/lang en" });
  await cb(401, "l:de"); ok(said() === T.de.lang && (await user(401)).lang === "de", "picker button sets German"); await msg(401, { text: "/lang en" });
  ok(looksDe("Kannst du mich morgen anrufen?") && looksDe("Danke, bis später") && looksDe("Ich bin im Büro") && looksDe("Hallo, wie geht's?") && !looksDe("Hello, how are you?") && !looksDe("¿Me puedes llamar mañana?") && !looksDe("Yarın beni arar mısın?") && !looksDe("Kamu sudah makan belum?") && !looksDe("Você pode me ligar amanhã?") && !looksDe(""), "German guess, not English, Spanish, Turkish, Indonesian or Portuguese");
  ok(guestTarget("de", "Kannst du mich morgen anrufen?") === "en" && guestTarget("de", "See you tomorrow") === "de" && guestTarget("de", "مرحبا") === "de" && guestTarget("tr", "Yarın beni arar mısın?") === "en" && guestTarget("en", "hello") === "ar", "guest translation target for German speakers");
  const PC = { id: 441, type: "private" }, long = (x) => ({ message_id: 7, from: from(442), chat: PC, text: x.repeat(12) });
  await send({ guest_message: { message_id: 8, guest_query_id: "gd1", from: from(440, "de"), chat: PC, text: "@test_bot übersetze", reply_to_message: long("Kannst du mich morgen früh anrufen? ") } });
  ok(/natural English/.test(seen.messages[0].content) && calls.some((x) => x[0] === "answerGuestQuery"), "guest: 'übersetze' on German → English");
  await send({ guest_message: { message_id: 8, guest_query_id: "gd2", from: from(440, "de"), chat: PC, text: "@test_bot uebersetzen bitte", reply_to_message: long("Can you call me early tomorrow? ") } });
  ok(/natural German/.test(seen.messages[0].content), "guest: 'uebersetzen' (no umlaut) on English → German");
  await send({ guest_message: { message_id: 8, guest_query_id: "gd3", from: from(443, "de"), chat: PC, text: "@test_bot", reply_to_message: long("Can you call me early tomorrow? ") } });
  ok(/Summarize/.test(seen.messages[0].content), "guest without 'übersetze' still sums up (a second German user: the first has used his 3 free uses)");
  calls = []; const pg = await (await bot.fetch(new Request("https://b.example/app"), env, ctx)).text();
  ok(pg.includes(JSON.stringify(APP.de.title)) && pg.includes("250 Stars alle 30 Tage") && pg.includes('startsWith("de")'), "Mini App carries German and picks it for de users"); }
await mf.dispose(); srv.close(); console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
