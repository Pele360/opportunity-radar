// Token Counter & Prompt Cost Estimator. Model prices come from ../prices.js (load it first).
// Token counts are a transparent heuristic, not a real tokenizer: ~4 chars/token for ASCII text,
// ~2 chars/token for other scripts. Shown with a ±25% range.

const $ = (id) => document.getElementById(id);
const money = (v) =>
  v >= 100 ? "$" + v.toLocaleString(undefined, { maximumFractionDigits: 0 })
  : v >= 1 ? "$" + v.toFixed(2)
  : v >= 0.01 ? "$" + v.toFixed(3)
  : v > 0 ? "$" + v.toFixed(5)
  : "$0";

function num(id) {
  const v = parseFloat($(id).value);
  return isFinite(v) && v >= 0 ? v : 0;
}

function estimateTokens(text) {
  let ascii = 0, other = 0;
  for (const ch of text) {
    if (ch.codePointAt(0) < 128) ascii++; else other++;
  }
  return Math.ceil(ascii / 4 + other / 2);
}

function countWords(text) {
  const m = text.trim().match(/\S+/g);
  return m ? m.length : 0;
}

function render() {
  const text = $("text").value;
  const tokens = estimateTokens(text);
  const outTok = num("outTok"), perDay = num("perDay");
  $("chars").textContent = [...text].length.toLocaleString();
  $("words").textContent = countWords(text).toLocaleString();
  $("tokens").textContent = "≈ " + tokens.toLocaleString();
  $("range").textContent = tokens ? "likely " + Math.floor(tokens * 0.75).toLocaleString() + "–" +
    Math.ceil(tokens * 1.25).toLocaleString() : "";

  const rows = PRESETS.map((m) => {
    const call = (tokens * m.input + outTok * m.output) / 1e6;
    return { ...m, call };
  }).sort((a, b) => a.call - b.call);
  $("compare").innerHTML = rows.map((r) =>
    "<tr><td>" + r.provider + "</td><td>" + r.model + "</td><td>" + money(r.call) + "</td><td>" +
    money(r.call * 1000) + "</td><td><b>" + money(r.call * perDay * 30) + "</b></td></tr>").join("");
}

function loadFile(file) {
  if (!file || file.size > 5e6) return;
  const reader = new FileReader();
  reader.onload = () => { $("text").value = String(reader.result); render(); };
  reader.readAsText(file);
}

function init() {
  $("checked").textContent = PRICES_CHECKED;
  $("sources").innerHTML = SOURCES.map(([n, u]) =>
    "<a href='" + u + "' target='_blank' rel='noopener'>" + n + "</a>").join(" · ");
  ["text", "outTok", "perDay"].forEach((id) => $(id).addEventListener("input", render));
  const ta = $("text");
  ta.addEventListener("dragover", (e) => e.preventDefault());
  ta.addEventListener("drop", (e) => {
    e.preventDefault();
    loadFile(e.dataTransfer.files && e.dataTransfer.files[0]);
  });
  render();
}

document.addEventListener("DOMContentLoaded", init);
