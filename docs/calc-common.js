// Shared helpers for the AI cost tools (chatbot, content, translation). Load after ../prices.js.
const $ = (id) => document.getElementById(id);
const TOK_PER_WORD = 1 / 0.75; // 1 token ≈ 0.75 English words
const money = (v) =>
  v >= 100 ? "$" + v.toLocaleString("en-US", { maximumFractionDigits: 0 })
  : v >= 1 ? "$" + v.toFixed(2)
  : "$" + v.toFixed(4);
const pct = (v) => (v >= 10 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v.toFixed(2)) + "%";
function num(id) { const v = parseFloat($(id).value); return isFinite(v) && v >= 0 ? v : 0; }
const cost = (m, inTok, outTok) => (inTok * m.input + outTok * m.output) / 1e6;

// usage(): {in, out} tokens per unit; perMonth: units per month.
// Fills #preset, #checked, #sources and the #compare table; returns the selected model.
function setupCommon(defaultIdx, onChange) {
  $("preset").innerHTML = PRESETS.map((m, i) =>
    "<option value='" + i + "'>" + m.provider + " · " + m.model + "</option>").join("");
  $("preset").value = String(defaultIdx);
  $("checked").textContent = PRICES_CHECKED;
  $("sources").innerHTML = SOURCES.map(([n, u]) =>
    "<a href='" + u + "' target='_blank' rel='noopener'>" + n + "</a>").join(" · ");
  document.querySelectorAll("input,select").forEach((el) => el.addEventListener("input", onChange));
}
function selected() { return PRESETS[parseInt($("preset").value, 10)] || PRESETS[0]; }
function compareTable(use, perMonth) {
  const rows = PRESETS.map((m) => ({ m, unit: cost(m, use.in, use.out) }))
    .sort((a, b) => a.unit - b.unit);
  $("compare").innerHTML = rows.map(({ m, unit }) =>
    "<tr><td>" + m.provider + "</td><td>" + m.model + "</td><td>" + money(unit) +
    "</td><td><b>" + money(unit * perMonth) + "</b></td></tr>").join("");
}
