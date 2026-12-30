// Shared by the page (in the browser) and tools/deal-finder/build.mjs (which writes the first view into the HTML).
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
export const usd = (n) => (n < 0 ? "-$" : "$") + Math.abs(Math.round(n)).toLocaleString("en-US");
export const short = (n) => (n >= 999500 ? "$" + (n / 1e6).toFixed(2).replace(/\.?0+$/, "") + "M" : "$" + Math.round(n / 1e3) + "k");
export const payback = (d) => d.price / d.profit;
export const month = (s) => new Date(s + "-15T12:00:00Z").toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
export const name = (d) => esc(d.types.join(" + ")) + (d.niches.length ? ": " + esc(d.niches.join(", ").toLowerCase()) : "");
export const hours = (d) => `${d.hours} hour${d.hours === 1 ? "" : "s"} a week`;
export const link = (d, ref = "") => "https://empireflippers.com/listing/" + encodeURIComponent(d.id) + "/" + ref;

// Last 6 reported months against the 6 before, in percent. null = the earlier months made no profit.
export function trendOf(months) {
  const sum = (a) => a.reduce((x, y) => x + y, 0), before = sum(months.slice(0, 6)), after = sum(months.slice(6));
  return before > 0 ? Math.round((after / before - 1) * 100) : null;
}
export const falling = (d) => d.trend !== null && d.trend < -5;
export function trendText(d) {
  const t = d.trend;
  if (t === null) return "Loss in the earlier months";
  if (t >= 100) return "Profit more than doubled";
  if (t > 5) return `Profit up ${t}%`;
  if (t < -5) return `<span class="down">Profit down ${-t}%</span>`;
  return "Profit steady";
}

export const SORTS = {
  pay: (a, b) => payback(a) - payback(b),
  price: (a, b) => a.price - b.price,
  profit: (a, b) => b.profit - a.profit,
  hours: (a, b) => a.hours - b.hours || payback(a) - payback(b),
  new: (a, b) => b.listed.localeCompare(a.listed),
};
export const DEFAULTS = { budget: 300000, type: "", hours: 20, hideFalling: true, sort: "pay" };
export const find = (all, q) => all
  .filter((d) => d.price <= q.budget && (!q.type || d.types.includes(q.type)) && d.hours <= q.hours && !(q.hideFalling && falling(d)))
  .sort(SORTS[q.sort] || SORTS.pay);

export function card(d, ref) {
  const top = Math.max(...d.months.map(Math.abs), 1);
  const bars = d.months.map((v) => `<i${v < 0 ? ' class="n"' : ""} style="height:${Math.max(2, Math.round((Math.abs(v) / top) * 100))}%" title="${usd(v)}"></i>`).join("");
  return `<li><div><h3>${name(d)}</h3><p class="sub">${d.since ? "Earning since " + esc(d.since) + ". " : ""}About ${hours(d)}.</p>`
    + `<a href="${link(d, ref)}" target="_blank" rel="${ref ? "sponsored " : ""}noopener">See the full listing</a></div>`
    + `<dl><div><dt>Price</dt><dd>${short(d.price)}</dd></div><div><dt>Profit a year</dt><dd>${short(d.profit)}</dd></div><div><dt>Payback</dt><dd>${payback(d).toFixed(1)} yrs</dd></div></dl>`
    + `<div><div class="sp" role="img" aria-label="Monthly profit to ${month(d.last)}: lowest ${usd(Math.min(...d.months))}, highest ${usd(Math.max(...d.months))}">${bars}</div>`
    + `<p class="tr">${trendText(d)}, to ${month(d.last)}</p></div></li>`;
}

export function week(all, ref) {
  const good = all.filter((d) => !falling(d) && d.trend !== null);
  const cols = [
    ["Newest", [...all].sort(SORTS.new)],
    ["Under $150,000", good.filter((d) => d.price < 150000).sort(SORTS.pay)],
    ["5 hours a week or less", good.filter((d) => d.hours <= 5).sort(SORTS.pay)],
  ];
  return cols.map(([title, rows]) => `<div><h3>${title}</h3><ul>` + rows.slice(0, 4).map((d) =>
    `<li><a href="${link(d, ref)}" target="_blank" rel="${ref ? "sponsored " : ""}noopener"><b>${name(d)}</b><small>${short(d.price)}, earns ${short(d.profit)} a year, ${hours(d)}</small></a></li>`).join("")
    + "</ul></div>").join("");
}
