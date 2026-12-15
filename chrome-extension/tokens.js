// Token counter tab for the extension popup. Uses $ and money from calc.js (load calc.js first).
// Same transparent heuristic as the web Token Counter: ~4 chars/token for ASCII text,
// ~2.5 chars/token for Arabic script, ~2 for other scripts (Chinese, emoji...), shown with a ±25% range.
(function () {
  // Finer than calc.js money(): a single prompt often costs well under $0.0001.
  const small = (v) => (v >= 0.01 ? money(v) : v > 0 ? "$" + v.toFixed(6).replace(/0+$/, "") : "$0");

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

  function renderTokens() {
    const text = $("text").value;
    const tokens = estimateTokens(text);
    $("chars").textContent = [...text].length.toLocaleString();
    $("words").textContent = countWords(text).toLocaleString();
    $("tokens").textContent = "≈ " + tokens.toLocaleString();
    $("range").textContent = tokens
      ? "likely " + Math.floor(tokens * 0.75).toLocaleString() + "–" + Math.ceil(tokens * 1.25).toLocaleString()
      : "";
    const cheapest = PRESETS.reduce((a, m) => (m.input < a.input ? m : a), PRESETS[0]);
    const priciest = PRESETS.reduce((a, m) => (m.input > a.input ? m : a), PRESETS[0]);
    $("inputCost").textContent = tokens
      ? small((tokens * cheapest.input) / 1e6) + " (" + cheapest.model + ") to " +
        small((tokens * priciest.input) / 1e6) + " (" + priciest.model + ") to send once"
      : "";
    $("useTokens").disabled = tokens === 0;
    return tokens;
  }

  function showTab(name) {
    ["calc", "count", "pick", "pro"].forEach((t) => {
      const on = t === name;
      $("tab-" + t).setAttribute("aria-selected", on ? "true" : "false");
      $("panel-" + t).hidden = !on;
    });
    if (name === "count") $("text").focus();
  }

  function init() {
    $("tab-calc").addEventListener("click", () => showTab("calc"));
    $("tab-count").addEventListener("click", () => showTab("count"));
    $("tab-pick").addEventListener("click", () => showTab("pick"));
    $("tab-pro").addEventListener("click", () => showTab("pro"));
    $("text").addEventListener("input", renderTokens);
    $("useTokens").addEventListener("click", () => {
      $("inTok").value = renderTokens();
      $("inTok").dispatchEvent(new Event("input"));
      showTab("calc");
    });
    renderTokens();
  }

  document.addEventListener("DOMContentLoaded", init);
  // Exposed for tests only.
  window.__tokenCounter = { estimateTokens, countWords };
  window.__showTab = showTab; // used by pro.js ("Unlock in the Pro tab" buttons)
})();
