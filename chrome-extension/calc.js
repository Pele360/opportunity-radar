// LLM Cost Calculator. Model prices (PRESETS, SOURCES, PRICES_CHECKED) come from prices.js,
// a copy of docs/prices.js made by build.sh. Load prices.js before this file.

const $ = (id) => document.getElementById(id);
const money = (v) =>
  v >= 100 ? "$" + v.toLocaleString(undefined, { maximumFractionDigits: 0 })
  : v >= 1 ? "$" + v.toFixed(2)
  : "$" + v.toFixed(4);

// Builds DOM nodes instead of HTML strings (no innerHTML: Firefox add-on review flags it).
function el(tag, text, attrs) {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  if (attrs) Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
  return n;
}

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

  const rows = PRESETS.map((m) => ({ ...m, month: costPerRequest(m, inTok, outTok) * perDay * 30 }))
    .sort((a, b) => a.month - b.month);
  const cheapest = rows[0] ? rows[0].month : 0;
  $("compare").replaceChildren(...rows.map((r) => {
    const tr = el("tr"), monthCell = el("td");
    monthCell.appendChild(el("b", money(r.month)));
    tr.append(el("td", r.provider), el("td", r.model), el("td", "$" + r.input + " / $" + r.output), monthCell,
      el("td", cheapest > 0 ? (r.month / cheapest).toFixed(1) + "×" : "–"));
    return tr;
  }));
}

function applyPreset() {
  const m = PRESETS[parseInt($("preset").value, 10)];
  if (m) { $("priceIn").value = m.input; $("priceOut").value = m.output; }
  render();
}

function init() {
  $("preset").replaceChildren(...PRESETS.map((m, i) => el("option", m.provider + " · " + m.model, { value: String(i) })),
    el("option", "Custom prices", { value: "-1" }));
  $("preset").value = "2";
  $("checked").textContent = PRICES_CHECKED;
  $("sources").replaceChildren(...SOURCES.flatMap(([n, u], i) => {
    const a = el("a", n, { href: u, target: "_blank", rel: "noopener" });
    return i ? [document.createTextNode(" · "), a] : [a];
  }));
  $("preset").addEventListener("change", applyPreset);
  ["inTok", "outTok", "perDay", "priceIn", "priceOut"].forEach((id) =>
    $(id).addEventListener("input", () => {
      if (id === "priceIn" || id === "priceOut") $("preset").value = "-1";
      render();
    }));
  applyPreset();
}

document.addEventListener("DOMContentLoaded", init);
