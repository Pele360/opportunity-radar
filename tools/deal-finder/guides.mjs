// Pages for one kind of business each, e.g. /buy-online-business/youtube-channels/. The figures are worked
// out from the day's listings; only the "check" lists are fixed text.
import * as F from "../../docs/buy-online-business/finder.js";

export const GUIDES = [
  { slug: "amazon-businesses", title: "Amazon businesses for sale", one: "Amazon business", many: "Amazon businesses", fits: (d) => d.types.includes("Amazon"), check: [
    ["Stock is usually extra", "The asking price often leaves out the stock in the warehouse. Ask what it is worth today and how much of it is slow to sell."],
    ["One product or many", "If most of the profit comes from one product, a single bad review or a new rival can hurt it. Ask for profit by product."],
    ["Account health", "Ask to see past warnings and suspensions in the seller account, and check that the account or brand can be moved to you."]] },
  { slug: "youtube-channels", title: "YouTube channels for sale", one: "YouTube channel", many: "YouTube channels", fits: (d) => d.types.includes("YouTube"), check: [
    ["Who is on camera", "If viewers come for one person, they may leave with that person. Channels without a presenter are easier to take over."],
    ["Old videos or new ones", "Ask how much of last month's income came from videos over a year old. That part keeps going if you slow down."],
    ["Copyright", "Ask for the list of claims and strikes, and who owns the footage, music and voice-overs."]] },
  { slug: "content-websites", title: "Content websites for sale", one: "content website", many: "content websites", fits: (d) => d.types.includes("Content site"), check: [
    ["Where visitors come from", "A site that depends on one search engine can lose half its visitors in one update. Ask for visits by source for two years."],
    ["Bought links", "Ask how other sites came to link to this one. Paid links can lead to a penalty after you buy."],
    ["Who writes", "Find out what each article costs, and whether the writers will stay with you."]] },
  { slug: "online-stores", title: "Online stores for sale", one: "online store", many: "online stores", fits: (d) => d.types.includes("Online store"), check: [
    ["Advertising", "Ask what one new customer costs in ads, and how that has changed over the year. Rising ad costs eat the profit first."],
    ["Suppliers", "Ask whether the supplier's price and terms stay the same for a new owner, and get it in writing."],
    ["Refunds", "Ask for refunds and card disputes by month. They show product problems before the profit does."]] },
  { slug: "software-businesses", title: "Software and subscription businesses for sale", one: "software or subscription business", many: "software and subscription businesses", fits: (d) => d.types.includes("Software & subscription"), check: [
    ["How many customers leave", "Ask what share of paying customers cancels each month. It matters more than how many join."],
    ["Who can fix it", "If you do not write code, get a price from a developer for looking after it before you make an offer."],
    ["Outside services", "Ask which other companies the software depends on, and what happens if one raises its price."]] },
  { slug: "under-100k", title: "Online businesses for sale under $100,000", one: "business under $100,000", many: "businesses under $100,000", fits: (d) => d.price < 100000, check: [
    ["Short history", "Smaller businesses are often young. Prefer ones with at least two full years of accounts, so you can see more than one season."],
    ["Your own time", "Work out the profit left after paying yourself, or someone else, for the hours it needs."],
    ["Keep money back", "Do not spend the whole budget on the price. Leave some for stock, repairs and a slow first few months."]] },
  { slug: "five-hours-a-week", title: "Online businesses that need 5 hours a week or less", one: "business that needs 5 hours a week or less", many: "businesses that need 5 hours a week or less", fits: (d) => d.hours <= 5, check: [
    ["Whose hours", "The figure is the owner's own time as the seller reports it. Ask what helpers and freelancers do on top, and what they cost."],
    ["Learning time", "Expect to spend far more than 5 hours a week in the first months, while you learn how it works."],
    ["What gets skipped", "Ask what the owner stopped doing to save time. Falling profit can be the result."]] },
];

// A collapsing business looks cheap by payback, so those with falling profit (or early losses) go last.
const weak = (d) => F.falling(d) || d.trend === null;
export const order = (rows) => [...rows].sort((a, b) => weak(a) - weak(b) || F.SORTS.pay(a, b));
const middle = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export function summary(g, rows) {
  if (!rows.length) return `No ${g.many} are listed today. The list is checked every day, so look again soon.`;
  if (rows.length === 1) return `One ${g.one} is for sale today, at ${F.short(rows[0].price)}.`;
  const down = rows.filter(F.falling).length;
  return `${rows.length} ${g.many} are for sale today. The middle asking price is ${F.short(middle(rows.map((d) => d.price)))}, `
    + `for about ${F.short(middle(rows.map((d) => d.profit)))} of profit a year. `
    + (down ? `Profit is down more than 5% at ${down} of them` : "Profit is not down more than 5% at any of them") + ", comparing the last 6 reported months with the 6 before.";
}

export const nav = (prefix, current = "") => `<nav class="kinds" aria-label="Kinds of business">` + GUIDES.map((g) =>
  g.slug === current ? `<b>${F.esc(g.title)}</b>` : `<a href="${prefix}${g.slug}/">${F.esc(g.title)}</a>`).join("") + "</nav>";

export function guidePage(g, data, ref, { style, disclosure, elsewhere, date }) {
  const rows = order(data.listings.filter(g.fits)), text = summary(g, rows);
  const url = `https://pele360.github.io/opportunity-radar/buy-online-business/${g.slug}/`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${F.esc(g.title)}: prices and profit, updated daily</title>
<meta name="description" content="${F.esc(text)}">
<link rel="canonical" href="${url}">${rows.length < 5 ? '\n<meta name="robots" content="noindex">' : ""}
<meta property="og:title" content="${F.esc(g.title)}"><meta property="og:description" content="${F.esc(text)}">
<meta property="og:type" content="website"><meta property="og:url" content="${url}">
<link rel="icon" href="../../favicon.svg" type="image/svg+xml"><link rel="icon" href="../../favicon.ico" sizes="32x32">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Schibsted+Grotesk:wght@400;500;700&display=swap" rel="stylesheet">
<style>${style}</style></head><body>
<header class="w"><h1>${F.esc(g.title)}</h1><p>${F.esc(text)}</p><p>Updated <time datetime="${data.updated}">${date}</time>. <a href="../">Filter all ${data.listings.length} businesses by budget and hours</a></p></header>
<section class="w checks"><h2>What to check before you buy</h2><div class="three">${g.check.map(([h, p]) => `<div><h3>${F.esc(h)}</h3><p>${F.esc(p)}</p></div>`).join("")}</div></section>
<section class="w one"><div class="bar"><strong>${rows.length > 30 ? `30 of ${rows.length}` : `All ${rows.length}`}</strong><span>Fastest payback first, falling profit last</span></div><ul id="list">${rows.slice(0, 30).map((d) => F.card(d, ref)).join("")}</ul>${elsewhere}</section>
<section class="week"><div class="w"><h2>Other kinds of business</h2>${nav("../", g.slug)}</div></section>
<footer class="w"><p><strong>How to read the numbers.</strong> Payback is the price divided by the last 12 reported months of profit, assuming profit stays the same. Figures come from the broker’s listing and have not been checked by this page. This is information, not financial advice.</p>${disclosure}<p>Made by <a href="../../">Pele360</a>.</p></footer>
</body></html>
`;
}
