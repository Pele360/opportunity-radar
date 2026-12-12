// Model picker tab for the extension popup: same logic as docs/model-picker/picker.js, with
// "mp-" prefixed element ids so it can share the popup with the calculator and token counter.
// Uses PRESETS from prices.js and $ / money from calc.js (load both first).
(function () {
  const ORDER = ["fast", "balanced", "flagship"];
  const LABEL = { fast: "fast / small", balanced: "balanced", flagship: "flagship" };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const cost = (x) => (x === 0 ? "$0" : x < 0.01 ? "<$0.01" : x < 100 ? "$" + x.toFixed(2) : money(x));

  function sizeOf(p) {
    if (p.size) return p.size;
    const m = p.model.toLowerCase();
    if (/haiku|mini|nano|flash|lite/.test(m)) return "fast";
    if (/opus|fable|pro|ultra/.test(m)) return "flagship";
    return "balanced";
  }
  function radio(name) {
    const el = document.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : null;
  }
  function val(id) { const v = parseFloat($(id).value); return isFinite(v) && v > 0 ? v : 0; }

  function targetSize(job, prio) {
    let i = ORDER.indexOf(job);
    if (prio === "cost") i = Math.max(0, i - 1);
    if (prio === "quality") i = Math.min(ORDER.length - 1, i + 1);
    return ORDER[i];
  }

  // Pure ranking step, exposed for tests: returns { want, top, alts, nearest, rows }.
  function pick(job, prio, prov, perDay, inTok, outTok) {
    const want = targetSize(job, prio);
    const rows = PRESETS.map((p) => {
      const perCall = (inTok * p.input + outTok * p.output) / 1e6;
      return { p, size: sizeOf(p), perK: perCall * 1000, month: perCall * perDay * 30 };
    }).sort((a, b) => a.month - b.month || a.perK - b.perK);
    const pool = rows.filter((r) => !prov || r.p.provider === prov);
    let hits = pool.filter((r) => r.size === want), nearest = false;
    if (!hits.length && pool.length) {
      const wi = ORDER.indexOf(want);
      const best = Math.min(...pool.map((r) => Math.abs(ORDER.indexOf(r.size) - wi)));
      hits = pool.filter((r) => Math.abs(ORDER.indexOf(r.size) - wi) === best);
      nearest = true;
    }
    return { want, top: hits[0] || null, alts: hits.slice(1, 3), nearest, rows };
  }

  function render() {
    const job = radio("mp-job") || "balanced", prio = radio("mp-prio") || "balance";
    const prov = $("mp-provider").value;
    const r = pick(job, prio, prov, val("mp-perDay"), val("mp-inTok"), val("mp-outTok"));

    if (!r.top) {
      $("mp-name").textContent = "No model matches";
      $("mp-month").textContent = "-"; $("mp-k").textContent = "-";
      $("mp-why").textContent = ""; $("mp-alts").textContent = "";
    } else {
      const top = r.top;
      $("mp-name").textContent = top.p.provider + " · " + top.p.model;
      $("mp-month").textContent = cost(top.month);
      $("mp-k").textContent = cost(top.perK);
      const jobTxt = { fast: "simple, high-volume work", balanced: "everyday work", flagship: "the hardest work" }[job];
      const shifted = r.want !== job;
      const prioTxt = prio === "cost" ? (shifted ? "you put cost first, so one size down" : "you put cost first (already the smallest size)")
        : prio === "quality" ? (shifted ? "you put quality first, so one size up" : "you put quality first (already the biggest size)")
        : "you asked for balance";
      let why = "You need a " + LABEL[r.want] + " model: " + jobTxt + ", and " + prioTxt + ". ";
      why += r.nearest
        ? (prov || "Our list") + " has no " + LABEL[r.want] + " model in our price list, so this is its nearest size (" + LABEL[top.size] + "). Expect a quality gap."
        : "This is the cheapest " + LABEL[r.want] + " model" + (prov ? " from " + prov : "") + " at your volume.";
      $("mp-why").textContent = why;
      const alts = r.alts.map((a) => a.p.provider + " " + a.p.model + " (" + cost(a.month) + "/mo)");
      $("mp-alts").textContent = alts.length ? "Also test: " + alts.join("; ") + "." : "";
    }

    const hitSet = r.rows.filter((x) => x.size === r.want).map((x) => x.p.model);
    if (r.top) hitSet.push(r.top.p.model);
    $("mp-table").innerHTML = r.rows.map((x) =>
      "<tr" + (hitSet.includes(x.p.model) ? ' class="hit"' : "") + "><td>" + esc(x.p.provider) + "</td><td>" + esc(x.p.model) +
      "</td><td>" + LABEL[x.size] + "</td><td>" + cost(x.month) + "</td></tr>").join("");
  }

  function init() {
    const sel = $("mp-provider");
    [...new Set(PRESETS.map((p) => p.provider))].forEach((name) => {
      const o = document.createElement("option"); o.value = name; o.textContent = name; sel.appendChild(o);
    });
    const panel = $("panel-pick");
    panel.addEventListener("input", render);
    panel.addEventListener("change", render);
    render();
  }

  document.addEventListener("DOMContentLoaded", init);
  // Exposed for tests only.
  window.__modelPicker = { pick, targetSize, sizeOf };
})();
