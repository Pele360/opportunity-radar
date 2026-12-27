// LLM Cost Calculator. Model prices come from ../prices.js (load it first).

const $ = (id) => document.getElementById(id);
const money = (v) =>
  v >= 100 ? "$" + v.toLocaleString(undefined, { maximumFractionDigits: 0 })
  : v >= 1 ? "$" + v.toFixed(2)
  : "$" + v.toFixed(4);

function num(id) {
  const v = parseFloat($(id).value);
  return isFinite(v) && v >= 0 ? v : 0;
}

function costPerRequest(p, inTok, outTok) {
  return (inTok * p.input + outTok * p.output) / 1e6;
}

function render() {
  const inTok = num("inTok"), outTok = num("outTok"), perDay = num("perDay");
  const p = { input: num("priceIn"), output: num("priceOut") };
  const req = costPerRequest(p, inTok, outTok);
  $("perReq").textContent = money(req);
  $("perDayCost").textContent = money(req * perDay);
  $("perMonth").textContent = money(req * perDay * 30);
  $("perYear").textContent = money(req * perDay * 365);

  const monthOf = (m) => costPerRequest(m, inTok, outTok) * perDay * 30;
  const rows = PRESETS.map((m) => ({ ...m, month: monthOf(m), nextMonth: m.next ? monthOf(m.next) : null }))
    .sort((a, b) => a.month - b.month);
  const cheapest = rows[0] ? rows[0].month : 0;
  $("compare").innerHTML = rows.map((r) =>
    "<tr><td>" + r.provider + "</td><td>" + r.model + "</td><td>$" + r.input + " / $" + r.output +
    "</td><td><b>" + money(r.month) + "</b>" +
    (r.next ? "<br><small>" + money(r.nextMonth) + " from " + r.next.from + "</small>" : "") +
    "</td><td>" + (cheapest > 0 ? (r.month / cheapest).toFixed(1) + "×" : "–") + "</td></tr>").join("");
  renderNext(PRESETS[parseInt($("preset").value, 10)], inTok, outTok, perDay);
}

// A model with an announced list-price change (prices.js `next`): say what this workload will
// cost after it, and which model of the same size class is cheapest at today's prices.
function renderNext(m, inTok, outTok, perDay) {
  const el = $("nextNote");
  if (!m || !m.next || $("preset").value === "-1") { el.hidden = true; el.textContent = ""; return; }
  const month = (p) => costPerRequest(p, inTok, outTok) * perDay * 30;
  const now = month(m), after = month(m.next);
  const pct = now > 0 ? Math.round((after / now - 1) * 100) : 0;
  const alt = PRESETS.filter((o) => o !== m && o.size === m.size)
    .map((o) => ({ o, month: month(o.next || o) }))
    .sort((a, b) => a.month - b.month)[0];
  el.textContent = "Price change announced: from " + m.next.from + " this model's list price is $" +
    m.next.input + " / $" + m.next.output + " per 1M tokens, so this workload goes from " + money(now) +
    " to " + money(after) + " a month (" + (pct >= 0 ? "+" : "") + pct + "%)." +
    (alt ? " Cheapest model in the same size class (" + m.size + "), at its price from that date: " +
      alt.o.provider + " " + alt.o.model + ", " + money(alt.month) + " a month. Test quality before switching." : "");
  el.hidden = false;
}

function applyPreset() {
  const m = PRESETS[parseInt($("preset").value, 10)];
  if (m) { $("priceIn").value = m.input; $("priceOut").value = m.output; }
  render();
}

function init() {
  $("preset").innerHTML = PRESETS.map((m, i) =>
    "<option value='" + i + "'>" + m.provider + " · " + m.model + "</option>").join("") +
    "<option value='-1'>Custom prices</option>";
  $("preset").value = "2";
  $("checked").textContent = PRICES_CHECKED;
  $("sources").innerHTML = SOURCES.map(([n, u]) =>
    "<a href='" + u + "' target='_blank' rel='noopener'>" + n + "</a>").join(" · ");
  $("preset").addEventListener("change", applyPreset);
  ["inTok", "outTok", "perDay", "priceIn", "priceOut"].forEach((id) =>
    $(id).addEventListener("input", () => {
      if (id === "priceIn" || id === "priceOut") $("preset").value = "-1";
      render();
    }));
  applyPreset();
}

document.addEventListener("DOMContentLoaded", init);
