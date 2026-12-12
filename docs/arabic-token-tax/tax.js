(function () {
  var D = window.TT_DATA, S = D.summary;
  var $ = function (id) { return document.getElementById(id); };
  var x = function (r) { return r.toFixed(2) + "x"; };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var usd = function (v) { return "$" + Math.round(v).toLocaleString("en-US"); };

  $("r_o200k").textContent = x(S.o200k.ratio);
  $("r_cl100k").textContent = x(S.cl100k.ratio);
  $("d_o200k").textContent = S.o200k.ar + " Arabic vs " + S.o200k.en + " English tokens";
  $("d_cl100k").textContent = S.cl100k.ar + " Arabic vs " + S.cl100k.en + " English tokens";
  $("ar_o200k").textContent = S.o200k.ratio.toFixed(2);
  $("ar_cl100k").textContent = S.cl100k.ratio.toFixed(2);
  $("measured").textContent = D.measured;
  $("lib").textContent = D.lib;

  $("rows").innerHTML = D.samples.map(function (s) {
    return "<tr><td><details><summary>" + esc(s.label) + "</summary>" +
      "<div class='pair' dir='ltr'>" + esc(s.en) + "</div>" +
      "<div class='pair ar' lang='ar'>" + esc(s.ar) + "</div></details></td>" +
      "<td class='n'>" + s.en_o200k + "</td><td class='n'>" + s.ar_o200k + "</td><td class='n'><b>" + x(s.ar_o200k / s.en_o200k) + "</b></td>" +
      "<td class='n'>" + s.en_cl100k + "</td><td class='n'>" + s.ar_cl100k + "</td><td class='n'><b>" + x(s.ar_cl100k / s.en_cl100k) + "</b></td></tr>";
  }).join("") +
    "<tr><td><b>All 6 texts</b></td><td class='n'>" + S.o200k.en + "</td><td class='n'>" + S.o200k.ar + "</td><td class='n'><b>" + x(S.o200k.ratio) +
    "</b></td><td class='n'>" + S.cl100k.en + "</td><td class='n'>" + S.cl100k.ar + "</td><td class='n'><b>" + x(S.cl100k.ratio) + "</b></td></tr>";

  var yourRatio = null;
  function bills() {
    var b = Math.max(0, parseFloat($("bill").value) || 0);
    var rows = [["o200k_base (GPT-4o family), our texts", S.o200k.ratio], ["cl100k_base (GPT-4, GPT-3.5), our texts", S.cl100k.ratio]];
    if (yourRatio) rows.unshift(["Your text, o200k_base", yourRatio]);
    $("bills").innerHTML = rows.map(function (r) {
      return "<tr><td>" + esc(r[0]) + "</td><td class='n'>" + x(r[1]) + "</td><td class='n'>" + usd(b * r[1]) + "</td><td class='n'>" + usd(b * (r[1] - 1) * 12) + "</td></tr>";
    }).join("");
  }

  function count() {
    var en = $("en").value, ar = $("ar").value;
    if (!window.o200kCount) {
      $("status").textContent = "Characters: English " + [...en].length + ", Arabic " + [...ar].length + ". Load the tokenizer for exact token counts.";
      return;
    }
    var e = en.trim() ? window.o200kCount(en) : 0, a = ar.trim() ? window.o200kCount(ar) : 0;
    $("enTok").textContent = e.toLocaleString("en-US");
    $("arTok").textContent = a.toLocaleString("en-US");
    yourRatio = e && a ? a / e : null;
    $("yourRatio").textContent = yourRatio ? x(yourRatio) : "–";
    $("status").textContent = "Exact o200k_base counts. Characters: English " + [...en].length + ", Arabic " + [...ar].length + ".";
    bills();
  }

  var timer;
  function later() { clearTimeout(timer); timer = setTimeout(count, 200); }
  $("en").addEventListener("input", later);
  $("ar").addEventListener("input", later);
  $("bill").addEventListener("input", bills);

  $("load").addEventListener("click", function () {
    var btn = this;
    btn.disabled = true; btn.textContent = "Loading tokenizer...";
    var s = document.createElement("script");
    s.src = "o200k.js";
    s.onload = function () { btn.textContent = "Tokenizer loaded"; count(); };
    s.onerror = function () { btn.disabled = false; btn.textContent = "Load failed, try again"; };
    document.head.appendChild(s);
  });

  // Pre-fill with the first sample so the tool shows something useful immediately.
  $("en").value = D.samples[0].en;
  $("ar").value = D.samples[0].ar;
  bills();
  count();
})();
