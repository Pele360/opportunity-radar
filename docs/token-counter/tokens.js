// Token Counter & Prompt Cost Estimator. Model prices come from ../prices.js (load it first).
// Token counts are a transparent heuristic, not a real tokenizer: ~4 chars/token for ASCII text,
// ~2.5 chars/token for Arabic script, ~2 chars/token for other scripts. Shown with a ±25% range.
// The Arabic rate is calibrated on tools/arabic-token-tax/corpus.json so the estimate's Arabic/English
// ratio (1.26x) matches the measured o200k_base ratio (1.28x); at 2 chars/token it was 1.54x.
// Optional exact count for OpenAI rows: on click, lazy-loads ../arabic-token-tax/o200k.js
// (js-tiktoken + o200k_base, the encoding tiktoken maps GPT-5 models to), which defines window.o200kCount.
// Only rows flagged o200k: true in ../prices.js use it; OpenAI has not published GPT-6's tokenizer.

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

const isArabic = (cp) => (cp >= 0x600 && cp <= 0x6FF) || (cp >= 0x750 && cp <= 0x77F) || (cp >= 0x8A0 && cp <= 0x8FF) ||
  (cp >= 0xFB50 && cp <= 0xFDFF) || (cp >= 0xFE70 && cp <= 0xFEFF);

function estimateTokens(text) {
  let ascii = 0, arabic = 0, other = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp < 128) ascii++; else if (isArabic(cp)) arabic++; else other++;
  }
  return Math.ceil(ascii / 4 + arabic / 2.5 + other / 2);
}

function countWords(text) {
  const m = text.trim().match(/\S+/g);
  return m ? m.length : 0;
}

let exactFor = null, exactTokens = null, exactTimer = null;

function updateExact() {
  if (!window.o200kCount) return;
  const text = $("text").value;
  if (text === exactFor) return;
  clearTimeout(exactTimer);
  exactTimer = setTimeout(() => {
    exactFor = text;
    exactTokens = text ? window.o200kCount(text) : 0;
    render();
  }, text.length > 50000 ? 600 : 150);
}

function render() {
  const text = $("text").value;
  const tokens = estimateTokens(text);
  const exact = window.o200kCount && exactFor === text ? exactTokens : null;
  if (window.o200kCount) {
    $("exact").textContent = exact === null ? "counting…" : exact.toLocaleString();
    updateExact();
  }
  const outTok = num("outTok"), perDay = num("perDay");
  $("chars").textContent = [...text].length.toLocaleString();
  $("words").textContent = countWords(text).toLocaleString();
  $("tokens").textContent = "≈ " + tokens.toLocaleString();
  $("range").textContent = tokens ? "likely " + Math.floor(tokens * 0.75).toLocaleString() + "–" +
    Math.ceil(tokens * 1.25).toLocaleString() : "";

  const rows = PRESETS.map((m) => {
    const isExact = exact !== null && m.o200k === true;
    const inTok = isExact ? exact : tokens;
    const call = (inTok * m.input + outTok * m.output) / 1e6;
    return { ...m, call, isExact };
  }).sort((a, b) => a.call - b.call);
  $("compare").innerHTML = rows.map((r) =>
    "<tr><td>" + r.provider + "</td><td>" + r.model + (r.isExact ? " <span class='muted'>(exact)</span>" : "") +
    "</td><td>" + money(r.call) + "</td><td>" +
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
  $("loadExact").addEventListener("click", function () {
    const btn = this;
    btn.disabled = true; btn.textContent = "Loading tokenizer…";
    const s = document.createElement("script");
    s.src = "../arabic-token-tax/o200k.js";
    s.onload = () => { btn.textContent = "Tokenizer loaded"; $("exactNote").textContent = "Exact for GPT-5 models (o200k_base). OpenAI rows below use it."; render(); };
    s.onerror = () => { btn.disabled = false; btn.textContent = "Load failed, try again"; };
    document.head.appendChild(s);
  });
  render();
}

document.addEventListener("DOMContentLoaded", init);
