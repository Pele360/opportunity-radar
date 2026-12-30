// Builds docs/buy-online-business/ from Empire Flippers' public listings feed (docs: empireflippers.com/marketplace-api/).
//   node tools/deal-finder/build.mjs            fetch today's listings, then write listings.json and index.html
//   node tools/deal-finder/build.mjs --offline  rebuild index.html from the saved listings.json
// Only facts are copied (type, niche, price, profit, hours, dates), never the broker's own text or pictures.
// If the feed looks wrong, nothing is written and the script fails, so the last good page stays online.
// config.json "ref": the text to add to the end of listing links once the owner is an approved referral partner.
// config.json "flippa": the owner's full Flippa referral link (PartnerStack) once Flippa approves him. Empty = no Flippa box anywhere.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as F from "../../docs/buy-online-business/finder.js";
import { GUIDES, guidePage, nav } from "./guides.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.resolve(HERE, "../../docs/buy-online-business");
const FEED = "https://api.empireflippers.com/api/v1/listings/list?listing_status=For%20Sale&limit=100&page=";
export const GROUPS = {
  "Amazon FBA": "Amazon", "Amazon FBM": "Amazon", "Amazon KDP": "Books & print", "Amazon Merch": "Books & print",
  eCommerce: "Online store", DropShipping: "Online store", YouTube: "YouTube", "Display Advertising": "Content site",
  Affiliate: "Content site", "Amazon Associates": "Content site", Newsletter: "Content site", Subscription: "Software & subscription",
  SaaS: "Software & subscription", Application: "Software & subscription", "Digital Product": "Digital product",
  "Info Product": "Digital product", Service: "Service", Agency: "Service",
};
// Owner rule (studio OS §2, halal only): never show a business in these niches. Finance is left out too, because the feed
// cannot tell an interest-based product (loans, credit cards) from any other money topic. Matched on every niche of a row.
export const EXCLUDED = /tobacco|vap(e|ing)\b|cannabis|\bcbd\b|hemp|kratom|alcohol|\bwine|\bbeer|liquor|\bspirits\b|gambl|betting|casino|poker|lotter|adult|\bsex|dating|romance|lingerie|\bfinanc|loan|lending|payday|credit card|forex|crypto/i;
export const allowed = (niches) => !niches.some((n) => EXCLUDED.test(String(n)));

// One feed row → our facts, or null when a number we show is missing.
export function convert(l) {
  const months = [...(l.metrics || [])].sort((a, b) => a.month.localeCompare(b.month)).slice(-12);
  const profits = months.map((m) => Math.round(Number(m.net_profit)));
  const price = Number(l.listing_price), profit = Number(l.average_annual_net_profit);
  if (l.unpriced || !(price > 0) || !(profit > 0) || profits.length !== 12 || profits.some(Number.isNaN)) return null;
  if (!/^\d+$/.test(String(l.listing_number)) || !Number.isFinite(l.hours_worked_per_week)) return null;
  if (!allowed((l.niches || []).map((n) => n.niche))) return null;
  const types = [...new Set((l.monetizations || []).map((m) => GROUPS[m.monetization] || "Other"))];
  return {
    id: String(l.listing_number), types: types.length > 1 ? types.filter((t) => t !== "Other") : types.length ? types : ["Other"],
    niches: (l.niches || []).map((n) => String(n.niche)).slice(0, 2), price: Math.round(price), profit: Math.round(profit),
    hours: l.hours_worked_per_week, months: profits, last: months[11].month.slice(0, 7), trend: F.trendOf(profits),
    since: (l.first_made_money_at || "").slice(0, 4), listed: (l.first_listed_at || l.created_at || "").slice(0, 10),
  };
}

// Flippa box for people who want to sell, not buy (Arabic sellers ask for buyers on Mostaql and OpenSooq). Flippa's referral
// terms: 20% of the listing or success fee for 12 months (flippa.com/lps/referral-program-terms, checked 30 Dec 2026); no logo,
// no look-alike page, never a coupon site, never paid search on its name.
export const FLIPPA_LINK = /^https:\/\/(?:[a-z0-9-]+\.)*(?:flippa\.com|partnerlinks\.io|partnerstack\.com)\/[\w\-./?=&%]*$/;
export function sellBox(flippa) {
  if (!flippa) return "";
  if (!FLIPPA_LINK.test(flippa)) throw new Error("config.json flippa must be an https link on flippa.com, partnerlinks.io or partnerstack.com");
  return `<section class="w checks" id="sell"><h2>Selling an online business instead?</h2>`
    + `<p>Flippa is a marketplace where owners list small online businesses themselves. It charges a listing fee, and a success fee when the business sells; its own pricing page gives today’s amounts.</p>`
    + `<p><a href="${F.esc(flippa)}" rel="sponsored nofollow noopener" target="_blank">Get a free valuation or list it on Flippa</a></p>`
    + `<p lang="ar" dir="rtl">تبيع متجرك أو موقعك الإلكتروني؟ Flippa سوق يعرض فيه أصحاب المشاريع الصغيرة مشاريعهم بأنفسهم، برسوم عرض ورسوم أخرى عند البيع. <a href="${F.esc(flippa)}" rel="sponsored nofollow noopener" target="_blank" lang="en" dir="ltr">Flippa</a></p></section>`;
}
const FLIPPA_NOTE = "<p><strong>We earn a commission from Flippa.</strong> If you list, sell or buy a business on Flippa through the Flippa link here, Flippa pays us part of its own fee. Its fees are the same for you.</p>";

// Every page we write, as { "path under docs/buy-online-business": html }.
export function render(data, ref, flippa = "") {
  if (ref && !/^[?/][\w\-./?=&%]*$/.test(ref)) throw new Error("config.json ref must start with ? or /");
  const SELL = sellBox(flippa);
  const all = data.listings, first = F.find(all, F.DEFAULTS), count = (t) => all.filter((d) => d.types.includes(t)).length;
  const types = [...new Set(all.flatMap((d) => d.types))].sort((a, b) => count(b) - count(a) || a.localeCompare(b));
  const values = {
    COUNT: all.length, FIT: first.length, ISO: data.updated,
    DATE: new Date(data.updated).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
    TYPES: types.map((t) => `<option>${F.esc(t)}</option>`).join(""), LIST: first.slice(0, 12).map((d) => F.card(d, ref)).join(""),
    WEEK: F.week(all, ref), REF: JSON.stringify(ref), KINDS: nav(""),
    DISCLOSURE: ref
      ? "<p><strong>We earn a commission.</strong> Listings come from Empire Flippers, a broker. If you buy through a link here, the broker pays us part of its own fee. You pay nothing extra.</p>"
      : "<p><strong>Where the listings come from.</strong> The public listing feed of Empire Flippers, a broker. This site is independent of it and is not paid for these links today. If that changes, this note will say so.</p>",
    SELL,
  };
  if (flippa) values.DISCLOSURE += FLIPPA_NOTE;
  const template = fs.readFileSync(path.join(HERE, "template.html"), "utf8"), pages = {};
  pages["index.html"] = template.replace(/\{\{([A-Z]+)\}\}/g, (_, k) => {
    if (!(k in values)) throw new Error("no value for " + k);
    return values[k];
  });
  const shared = { style: template.match(/<style>([^]*?)<\/style>/)[1], disclosure: values.DISCLOSURE, date: values.DATE, sell: SELL };
  for (const g of GUIDES) pages[g.slug + "/index.html"] = guidePage(g, data, ref, shared);
  return pages;
}

async function download() {
  const rows = [];
  let total = Infinity;
  for (let page = 1; rows.length < total && page <= 20; page++) {
    if (page > 1) await new Promise((r) => setTimeout(r, 1500)); // the feed allows 1 request a second
    const r = await fetch(FEED + page, { signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error("feed answered " + r.status);
    const { data } = await r.json();
    total = data.count;
    if (!data.listings.length) break;
    rows.push(...data.listings);
  }
  const listings = [...new Map(rows.map(convert).filter(Boolean).map((d) => [d.id, d])).values()].sort((a, b) => b.id - a.id);
  if (listings.length < 30 || listings.length < rows.length * 0.7) throw new Error(`only ${listings.length} of ${rows.length} listings are usable; keeping the old page`);
  return { updated: new Date().toISOString(), listings };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = path.join(OUT, "listings.json");
  const data = process.argv.includes("--offline") ? JSON.parse(fs.readFileSync(file, "utf8")) : await download();
  data.listings = data.listings.filter((d) => allowed(d.niches));
  const { ref, flippa = "" } = JSON.parse(fs.readFileSync(path.join(HERE, "config.json"), "utf8"));
  const pages = render(data, ref, flippa);
  fs.writeFileSync(file, `{"updated":${JSON.stringify(data.updated)},"listings":[\n${data.listings.map((d) => JSON.stringify(d)).join(",\n")}\n]}\n`);
  for (const [name, html] of Object.entries(pages)) {
    fs.mkdirSync(path.dirname(path.join(OUT, name)), { recursive: true });
    fs.writeFileSync(path.join(OUT, name), html);
  }
  console.log(`${data.listings.length} listings, updated ${data.updated}`);
}
