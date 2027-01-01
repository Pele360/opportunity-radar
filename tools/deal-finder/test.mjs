// node --test tools/deal-finder/test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as F from "../../docs/buy-online-business/finder.js";
import { convert, render } from "./build.mjs";
import { GUIDES, order, summary } from "./guides.mjs";

const row = (over = {}) => ({
  listing_number: 12345, listing_price: 100000, average_annual_net_profit: 50000, hours_worked_per_week: 1, unpriced: false,
  monetizations: [{ monetization: "Amazon FBA" }, { monetization: "Brand New Kind" }], niches: [{ niche: "<b>Pets</b>" }],
  metrics: Array.from({ length: 12 }, (_, i) => ({ month: `2026-${String(12 - i).padStart(2, "0")}-01`, net_profit: String(i < 6 ? 5000 : 3333) })),
  first_made_money_at: "2020-01-01", first_listed_at: "2026-12-01T00:00:00Z", summary: "broker text", ...over,
});

test("a feed row becomes our facts, months in order, no broker text", () => {
  const d = convert(row());
  assert.deepEqual(d.types, ["Amazon"]);
  assert.equal(d.months[0], 3333); assert.equal(d.months[11], 5000); assert.equal(d.last, "2026-12"); assert.equal(d.trend, 50);
  assert.ok(!JSON.stringify(d).includes("broker text"));
});
test("rows with a missing or impossible number are left out", () => {
  for (const bad of [{ listing_price: null }, { unpriced: true }, { average_annual_net_profit: 0 }, { average_annual_net_profit: -5 },
    { hours_worked_per_week: null }, { metrics: [] }, { listing_number: "1/../x" }]) assert.equal(convert(row(bad)), null, JSON.stringify(bad));
});
test("halal rule: excluded niches never reach the page, ordinary ones do", () => {
  for (const n of ["Tobacco Accessories", "Romance", "Finance", "Alcohol", "Gambling", "Adult", "Vape Shop", "CBD"])
    assert.equal(convert(row({ niches: [{ niche: "Home" }, { niche: "Pets" }, { niche: n }] })), null, n);
  for (const n of ["Religion & Spirituality", "Gaming", "Culinary", "Home", "Health & Fitness", "Business", "Supplements"])
    assert.ok(convert(row({ niches: [{ niche: n }] })), n);
});
test("feed text cannot add HTML", () => assert.ok(!F.card(convert(row()), "").includes("<b>Pets")));
test("trend: falling, steady, loss before", () => {
  const m = (a, b) => [...Array(6).fill(a), ...Array(6).fill(b)];
  assert.equal(F.trendOf(m(100, 60)), -40); assert.equal(F.trendOf(m(100, 100)), 0); assert.equal(F.trendOf(m(-10, 60)), null);
  assert.ok(F.falling({ trend: -40 })); assert.ok(!F.falling({ trend: -5 })); assert.ok(!F.falling({ trend: null }));
});
test("money and hours read well", () => {
  assert.equal(F.short(2000000), "$2M"); assert.equal(F.short(2510000), "$2.51M"); assert.equal(F.short(999900), "$1M"); assert.equal(F.short(49400), "$49k");
  assert.equal(F.usd(-1234), "-$1,234"); assert.equal(F.hours({ hours: 1 }), "1 hour a week");
});

import { allowed } from "./build.mjs"; // halal rule (owner OS §2)
const data = JSON.parse(fs.readFileSync(new URL("../../docs/buy-online-business/listings.json", import.meta.url)));
test("saved listings: filters keep only what fits, in order", () => {
  assert.ok(data.listings.every((d) => allowed(d.niches)), "a saved listing is in an excluded niche");
  const got = F.find(data.listings, F.DEFAULTS);
  assert.ok(got.length > 0);
  const want = data.listings.filter((d) => d.price <= 300000 && d.hours <= 20 && !(d.trend < -5 && d.trend !== null));
  assert.equal(got.length, want.length);
  for (let i = 1; i < got.length; i++) assert.ok(F.payback(got[i - 1]) <= F.payback(got[i]));
  for (const d of data.listings) assert.ok(Math.abs(d.months.reduce((a, b) => a + b, 0) - d.profit) <= Math.max(20, d.profit * 0.02), "months do not add up for " + d.id);
});
test("every page matches the saved listings and config", () => {
  const { ref, flippa = "" } = JSON.parse(fs.readFileSync(new URL("config.json", import.meta.url)));
  for (const [name, html] of Object.entries(render(data, ref, flippa)))
    assert.equal(fs.readFileSync(new URL("../../docs/buy-online-business/" + name, import.meta.url), "utf8"), html, name);
});
test("with a referral code: links carry it, are marked sponsored, and the page says we earn", () => {
  for (const [name, html] of Object.entries(render(data, "?ref=abc"))) {
    assert.ok(html.includes("We earn a commission") && !html.includes("not paid for these links"), name);
    const links = html.match(/<a href="https:\/\/empireflippers\.com[^>]+>/g) || [];
    assert.ok(links.every((a) => a.includes("/?ref=abc") && a.includes("sponsored")), name);
    if (name === "index.html") assert.ok(links.length > 10);
  }
  assert.throws(() => render(data, '"><script>'));
});
test("the broker's name is not in the title or meta tags (its partner terms forbid that)", () => {
  for (const [name, html] of Object.entries(render(data, ""))) assert.ok(!/empire/i.test(html.split("<style>")[0]), name);
});
test("kind pages: figures match a separate count, and few or no listings read well", () => {
  const yt = data.listings.filter((d) => d.types.includes("YouTube")), g = GUIDES.find((x) => x.slug === "youtube-channels");
  assert.ok(summary(g, yt).startsWith(`${yt.length} YouTube channels are for sale today.`));
  assert.ok(summary(g, []).startsWith("No YouTube channels are listed today."));
  assert.equal(summary(g, [{ price: 49400 }]), "One YouTube channel is for sale today, at $49k.");
  const html = render({ ...data, listings: [] }, "")["youtube-channels/index.html"];
  assert.ok(html.includes("noindex"));
});
test("kind pages put falling profit last, however cheap it looks", () => {
  const row = (id, price, trend) => ({ id, price, profit: 100, trend });
  assert.deepEqual(order([row("cheap but falling", 10, -60), row("slow", 300, 0), row("fast", 200, 20), row("early loss", 50, null)]).map((d) => d.id),
    ["fast", "slow", "cheap but falling", "early loss"]);
});
test("every kind page is in the sitemap generator", () => {
  const src = fs.readFileSync(new URL("../../generate_site.py", import.meta.url), "utf8");
  for (const g of GUIDES) assert.ok(src.includes(`"buy-online-business/${g.slug}/"`), g.slug);
});
test("no Flippa link set: no Flippa box or Flippa note on any page", () => {
  for (const [name, html] of Object.entries(render(data, "", ""))) assert.ok(!/flippa\.com|partnerlinks|id="sell"|from Flippa/.test(html), name);
});
test("with a Flippa link: every page has one sell box (EN + AR), sponsored links, and says we earn from Flippa", () => {
  const link = "https://flippa.partnerlinks.io/ab12cd?x=1&y=2";
  const pages = Object.entries(render(data, "", link));
  assert.equal(pages.length, GUIDES.length + 1);
  for (const [name, html] of pages) {
    assert.equal((html.match(/id="sell"/g) || []).length, 1, name);
    const links = html.match(/<a href="https:\/\/flippa\.partnerlinks\.io[^>]+>/g) || [];
    assert.equal(links.length, 2, name);
    assert.ok(links.every((a) => a.includes('rel="sponsored nofollow noopener"') && a.includes("x=1&#38;y=2")), name);
    assert.ok(html.includes("We earn a commission from Flippa") && html.includes('lang="ar" dir="rtl"'), name);
    assert.ok(html.includes("not paid for these links"), name + ": the Empire Flippers note must stay as it is");
    assert.ok(html.indexOf('id="sell"') < html.indexOf("<footer"), name + ": box sits above the footer");
    assert.ok(!/flippa/i.test(html.split("<style>")[0]), name + ": no Flippa name in title or meta");
  }
  const both = render(data, "?ref=abc", link)["index.html"];
  assert.ok(both.includes("We earn a commission.") && both.includes("We earn a commission from Flippa"));
});
test("a Flippa link from anywhere else, or one that could add HTML, is refused", () => {
  for (const bad of ["http://flippa.com/x", "https://flippa.com.evil.io/x", "https://evil.io/flippa.com/x", 'https://flippa.com/"><script>',
    "https://notflippa.com/x", "javascript:alert(1)", "https://flippa.partnerlinks.io/a b"]) assert.throws(() => render(data, "", bad), bad);
  for (const ok of ["https://flippa.com/?ref=1", "https://www.flippa.com/sell", "https://flippa.partnerlinks.io/abc", "https://partnerstack.com/x"])
    assert.doesNotThrow(() => render(data, "", ok), ok);
});
