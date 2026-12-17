// Page logic for the free Amount in Words (tafqit) tool. All work happens in the browser.
(function () {
  "use strict";
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function opts() {
    return { currency: $("cur").value, miah: $("miah").value, only: $("only").checked, tanween: $("tanween").checked };
  }
  window.TafqitPage = { options: opts }; // read by bulk.js (CSV file card)
  function convert(value, o) { return Tafqit.amountInWords(value, o.currency, o.miah, o.only, o.tanween); }

  var last = null;
  function one() {
    var o = opts(), r;
    try { r = convert($("amount").value, o); }
    catch (e) {
      if (e.name !== "TafqitError") throw e;
      last = null; $("copyTools").hidden = true;
      $("out").innerHTML = "<p class='tf-status tf-bad'>" + esc(e.message) + "</p>";
      return;
    }
    last = r; $("copyTools").hidden = false;
    var cur = Tafqit.CURRENCIES[r.currency];
    $("out").innerHTML =
      "<div class='tf-label'>Arabic · بالعربية</div><p class='tf-ar' lang='ar' dir='rtl' id='arText'>" + esc(r.arabic) + "</p>" +
      "<div class='tf-label'>English</div><p class='tf-en' id='enText'>" + esc(r.english) + "</p>" +
      (r.warnings.length ? "<ul class='tf-warn'>" + r.warnings.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul>" : "") +
      "<p class='muted'>Amount read as <b>" + esc(r.amount) + " " + esc(r.currency) + "</b> (" + esc(cur.nameEn) + ", " +
      (cur.per === 1000 ? "3" : "2") + " decimals): " + r.main.toLocaleString("en-US") + " " + esc(cur.enMain[r.main === 1 ? 0 : 1]) +
      (r.sub ? " and " + r.sub + " " + esc(cur.enSub[r.sub === 1 ? 0 : 1]) : "") + ".</p>";
  }

  var rows = [];
  function batch() {
    var o = opts(), lines = $("many").value.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 500);
    rows = lines.map(function (line) {
      try { var r = convert(line, o); return { input: line, amount: r.amount, arabic: r.arabic, english: r.english, note: r.warnings.join("; "), error: "" }; }
      catch (e) { if (e.name !== "TafqitError") throw e; return { input: line, amount: "", arabic: "", english: "", note: "", error: e.message }; }
    });
    var bad = rows.filter(function (r) { return r.error; }).length;
    $("batchOut").innerHTML = !rows.length ? "<p class='muted'>Type one amount per line.</p>" :
      "<p class='tf-status " + (bad ? "tf-bad" : "tf-ok") + "'>" + rows.length + " amount" + (rows.length > 1 ? "s" : "") + " · " +
      (bad ? bad + " could not be read" : "all converted") + "</p><div class='tablewrap'><table><thead><tr><th>Amount</th><th>Arabic</th><th>English</th></tr></thead><tbody>" +
      rows.map(function (r) {
        return r.error ? "<tr><td>" + esc(r.input) + "</td><td colspan='2' class='tf-bad'>" + esc(r.error) + "</td></tr>" :
          "<tr><td>" + esc(r.amount) + (r.note ? "<br><span class='muted'>" + esc(r.note) + "</span>" : "") + "</td><td class='tf-cell-ar' lang='ar' dir='rtl'>" + esc(r.arabic) + "</td><td class='tf-cell-en'>" + esc(r.english) + "</td></tr>";
      }).join("") + "</tbody></table></div>";
    $("csvBtn").disabled = !rows.length;
  }

  // CSV for Excel: UTF-8 with BOM so Arabic opens correctly; cells that a spreadsheet would read as a formula are quoted with '
  function cell(v) {
    v = String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;
    return '"' + v.replace(/"/g, '""') + '"';
  }
  function csv() {
    var head = ["input", "amount", "currency", "arabic", "english", "note", "error"], cur = $("cur").value;
    return "﻿" + [head.map(cell).join(",")].concat(rows.map(function (r) {
      return [r.input, r.amount, r.error ? "" : cur, r.arabic, r.english, r.note, r.error].map(cell).join(",");
    })).join("\r\n") + "\r\n";
  }

  function copy(btn, text, label) {
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(
      function () { btn.textContent = "Copied"; setTimeout(function () { btn.textContent = label; }, 1500); },
      function () { btn.textContent = "Select and copy by hand"; });
  }

  function all() { one(); batch(); }
  function init() {
    ["amount", "many"].forEach(function (id) { $(id).addEventListener("input", id === "amount" ? one : batch); });
    ["cur", "miah", "only", "tanween"].forEach(function (id) { $(id).addEventListener("change", all); });
    $("copyAr").addEventListener("click", function () { if (last) copy(this, last.arabic, "Copy Arabic"); });
    $("copyEn").addEventListener("click", function () { if (last) copy(this, last.english, "Copy English"); });
    $("csvBtn").addEventListener("click", function () {
      if (!rows.length) return;
      var a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([csv()], { type: "text/csv;charset=utf-8" }));
      a.download = "amounts-in-words.csv"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    });
    $("examples").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-v]"); if (!b) return;
      $("amount").value = b.getAttribute("data-v");
      if (b.getAttribute("data-c")) $("cur").value = b.getAttribute("data-c");
      all();
    });
    all();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
