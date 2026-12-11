// Model picker: maps job + priority to a size class, then ranks models from ../prices.js by cost.
(function () {
  var ORDER = ["fast", "balanced", "flagship"];
  var LABEL = { fast: "fast / small", balanced: "balanced", flagship: "flagship" };
  var $ = function (id) { return document.getElementById(id); };

  function sizeOf(p) {
    if (p.size) return p.size;
    var m = p.model.toLowerCase();
    if (/haiku|mini|nano|flash|lite/.test(m)) return "fast";
    if (/opus|fable|pro|ultra/.test(m)) return "flagship";
    return "balanced";
  }
  function radio(name) {
    var el = document.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : null;
  }
  function num(id) { var v = parseFloat($(id).value); return isFinite(v) && v > 0 ? v : 0; }
  function money(x) {
    if (x === 0) return "$0";
    if (x < 0.01) return "<$0.01";
    if (x < 100) return "$" + x.toFixed(2);
    return "$" + Math.round(x).toLocaleString("en-US");
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function targetSize(job, prio) {
    var i = ORDER.indexOf(job);
    if (prio === "cost") i = Math.max(0, i - 1);
    if (prio === "quality") i = Math.min(ORDER.length - 1, i + 1);
    return ORDER[i];
  }

  function render() {
    var job = radio("job") || "balanced", prio = radio("prio") || "balance";
    var prov = $("provider").value;
    var perDay = num("perDay"), inTok = num("inTok"), outTok = num("outTok");
    var want = targetSize(job, prio);

    var rows = PRESETS.map(function (p) {
      var perCall = (inTok * p.input + outTok * p.output) / 1e6;
      return { p: p, size: sizeOf(p), perK: perCall * 1000, month: perCall * perDay * 30 };
    }).sort(function (a, b) { return a.month - b.month || a.perK - b.perK; });

    var pool = rows.filter(function (r) { return !prov || r.p.provider === prov; });
    var hits = pool.filter(function (r) { return r.size === want; });
    var note = "";
    if (!hits.length) {
      // No model of that size from the chosen provider: take the nearest size available.
      var wi = ORDER.indexOf(want), best = null;
      pool.forEach(function (r) {
        var d = Math.abs(ORDER.indexOf(r.size) - wi);
        if (best === null || d < best) best = d;
      });
      hits = pool.filter(function (r) { return Math.abs(ORDER.indexOf(r.size) - wi) === best; });
      if (hits.length) note = "nearest";
    }

    if (!hits.length) {
      $("pickName").textContent = "No model matches";
      $("pickMonth").textContent = "-"; $("pickK").textContent = "-";
      $("why").textContent = ""; $("alts").textContent = "";
    } else {
      var top = hits[0];
      $("pickName").textContent = top.p.provider + " · " + top.p.model;
      $("pickMonth").textContent = money(top.month);
      $("pickK").textContent = money(top.perK);
      var jobTxt = { fast: "simple, high-volume work", balanced: "everyday work", flagship: "the hardest work" }[job];
      var shifted = want !== job;
      var prioTxt = prio === "cost" ? (shifted ? "you put cost first, so we went one size down" : "you put cost first (this is already the smallest size)")
        : prio === "quality" ? (shifted ? "you put quality first, so we went one size up" : "you put quality first (this is already the biggest size)")
        : "you asked for balance";
      var why = "You need a " + LABEL[want] + " model: " + jobTxt + ", and " + prioTxt + ". ";
      if (note) {
        why += (prov || "Our list") + " has no " + LABEL[want] + " model in our price list, so this is its nearest size (" + LABEL[top.size] +
          "). Expect a quality gap; compare it with the highlighted size class from another provider.";
      } else {
        why += "This is the cheapest " + LABEL[want] + " model" + (prov ? " from " + prov : "") + " at your volume.";
      }
      $("why").textContent = why;
      var alts = hits.slice(1, 3).map(function (r) { return r.p.provider + " " + r.p.model + " (" + money(r.month) + "/mo)"; });
      $("alts").textContent = alts.length ? "Also test: " + alts.join("; ") + "." : "";
    }

    // Highlight every model in the wanted size class (all providers), plus the pick itself.
    var hitSet = rows.filter(function (r) { return r.size === want; }).map(function (r) { return r.p.model; });
    if (hits.length) hitSet.push(hits[0].p.model);
    $("table").innerHTML = rows.map(function (r) {
      var hit = hitSet.indexOf(r.p.model) !== -1 ? ' class="hit"' : "";
      return "<tr" + hit + "><td>" + esc(r.p.provider) + "</td><td>" + esc(r.p.model) + "</td><td>" + LABEL[r.size] +
        "</td><td>" + money(r.perK) + "</td><td>" + money(r.month) + "</td></tr>";
    }).join("");
  }

  var provs = [];
  PRESETS.forEach(function (p) { if (provs.indexOf(p.provider) === -1) provs.push(p.provider); });
  provs.forEach(function (name) {
    var o = document.createElement("option"); o.value = name; o.textContent = name; $("provider").appendChild(o);
  });
  $("checked").textContent = PRICES_CHECKED;
  $("sources").innerHTML = SOURCES.map(function (s) { return '<a href="' + s[1] + '" rel="noopener">' + esc(s[0]) + "</a>"; }).join(" · ");
  document.addEventListener("input", render);
  document.addEventListener("change", render);
  render();
})();
