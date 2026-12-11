// LLM Cost Calculator. Model prices (PRESETS, SOURCES, PRICES_CHECKED) come from prices.js,
// a copy of docs/prices.js made by build.sh. Load prices.js before this file.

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

  const rows = PRESETS.map((m) => ({ ...m, month: costPerRequest(m, inTok, outTok) * perDay * 30 }))
    .sort((a, b) => a.month - b.month);
  const cheapest = rows[0] ? rows[0].month : 0;
  $("compare").innerHTML = rows.map((r) =>
    "<tr><td>" + r.provider + "</td><td>" + r.model + "</td><td>$" + r.input + " / $" + r.output +
    "</td><td><b>" + money(r.month) + "</b></td><td>" +
    (cheapest > 0 ? (r.month / cheapest).toFixed(1) + "×" : "–") + "</td></tr>").join("");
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
