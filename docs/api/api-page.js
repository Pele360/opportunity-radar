// Fills the model table on the LLM Prices API page from ../prices.js (the same list the JSON is built from).
// slug() must stay identical to the one in tools/api/build-api.mjs so the ids shown match llm-prices.json.
// Prerendered into index.html by tools/prerender/prerender.mjs (re-run it after editing prices.js or this file).
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const slug = (provider, model) => {
    const base = model.replace(/\(.*?\)/g, "").trim();
    return (provider + "/" + base).toLowerCase().replace(/[^a-z0-9/]+/g, "-").replace(/-+$/g, "").replace(/-\//g, "/");
  };
  const usd = (v) => "$" + (Number.isInteger(v) ? String(v) : v.toFixed(2));
  const SIZE = { flagship: "flagship", balanced: "balanced", fast: "fast / small" };
  $("models").innerHTML = PRESETS.map((p) => {
    const note = (p.model.match(/\((.*?)\)/) || [])[1];
    return "<tr><td>" + esc(p.provider) + " · " +
      esc(p.model.replace(/\(.*?\)/g, "").trim()) + (note ? "<br><small class=\"muted\">" + esc(note) + "</small>" : "") +
      "</td><td>" + usd(p.input) + "</td><td>" + usd(p.output) + "</td><td>" + (SIZE[p.size] || esc(p.size)) +
      "</td><td><code>" + esc(slug(p.provider, p.model)) + "</code></td></tr>";
  }).join("");
  $("count").textContent = String(PRESETS.length);
  $("checked").textContent = PRICES_CHECKED;
  $("sources").innerHTML = SOURCES.map(([n, u]) => "<a href=\"" + esc(u) + "\" rel=\"noopener\">" + esc(n) + "</a>").join(" · ");
})();
