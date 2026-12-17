// Page logic for the free Remove Tashkeel tool. All work happens in the browser.
(function () {
  "use strict";
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  var FLAGS = ["removeDiacritics", "removeTatweel", "normalizeAlef", "normalizeYa", "normalizeTaMarbuta",
    "normalizeHamza", "removePunctuation", "collapseWhitespace"];
  // Presets. "clean" = the Arabic Text Normalizer Actor's defaults.
  var PRESETS = {
    tashkeel: { removeDiacritics: true, removeTatweel: false, normalizeAlef: false, normalizeYa: false, normalizeTaMarbuta: false,
      normalizeHamza: false, removePunctuation: false, collapseWhitespace: false, digits: "keep" },
    clean: { removeDiacritics: true, removeTatweel: true, normalizeAlef: true, normalizeYa: true, normalizeTaMarbuta: false,
      normalizeHamza: false, removePunctuation: false, collapseWhitespace: true, digits: "western" },
    fuzzy: { removeDiacritics: true, removeTatweel: true, normalizeAlef: true, normalizeYa: true, normalizeTaMarbuta: true,
      normalizeHamza: true, removePunctuation: true, collapseWhitespace: true, digits: "western" }
  };

  function opts() {
    var o = { digits: $("digits").value, transliteration: $("translit").value };
    FLAGS.forEach(function (f) { o[f] = $(f).checked; });
    return o;
  }

  // Each line is cleaned on its own when "Keep line breaks" is on, so "Tidy spaces" never joins lines.
  var result = { text: "", latin: "" };
  function run() {
    var o = opts(), src = $("src").value, A = window.ArabicText;
    var lines = $("keepLines").checked ? src.split(/\r\n|\r|\n/) : [src];
    var rows = lines.map(function (l) { return A.process(l, o); });
    var text = rows.map(function (r) { return r.normalized; }).join("\n");
    var latin = o.transliteration === "none" ? "" : rows.map(function (r) { return r.transliteration; }).join("\n");
    var st = A.stats(src, text), removed = o.removeDiacritics ? st.diacriticsRemoved : 0;
    result = { text: text, latin: latin };
    var nLines = text ? text.split("\n").length : 0;
    $("out").innerHTML = !src.trim() ? "<p class='muted'>Paste some text above.</p>" :
      "<div class='tn-label'>Result · النتيجة</div><div class='tn-out' lang='ar' dir='rtl' id='outText'>" + esc(text) + "</div>" +
      (latin ? "<div class='tn-label'>Latin letters (" + (o.transliteration === "buckwalter" ? "Buckwalter" : "simple spelling") +
        ")</div><div class='tn-latin' id='latinText'>" + esc(latin) + "</div>" : "") +
      "<p class='muted'>" + nLines.toLocaleString("en-US") + " line" + (nLines === 1 ? "" : "s") + " · " +
      st.words.toLocaleString("en-US") + " word" + (st.words === 1 ? "" : "s") + " · " +
      removed.toLocaleString("en-US") + " mark" + (removed === 1 ? "" : "s") + " removed · " +
      Math.round(st.arabicLetterRatio * 100) + "% Arabic letters</p>";
    $("copyLatin").hidden = !latin;
  }

  function setPreset(name) {
    var p = PRESETS[name];
    FLAGS.forEach(function (f) { $(f).checked = p[f]; });
    $("digits").value = p.digits;
    markPreset();
    run();
  }
  // Highlight the preset that matches the current options, if any.
  function markPreset() {
    var o = opts();
    Array.prototype.forEach.call(document.querySelectorAll("#presets button[data-p]"), function (b) {
      var p = PRESETS[b.getAttribute("data-p")];
      var same = FLAGS.every(function (f) { return p[f] === o[f]; }) && p.digits === o.digits;
      b.setAttribute("aria-pressed", same ? "true" : "false");
    });
  }

  function copy(btn, text, label) {
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(
      function () { btn.textContent = "Copied"; setTimeout(function () { btn.textContent = label; }, 1500); },
      function () { btn.textContent = "Select and copy by hand"; });
  }

  function init() {
    $("src").addEventListener("input", run);
    FLAGS.concat(["digits", "translit", "keepLines"]).forEach(function (id) {
      $(id).addEventListener("change", function () { markPreset(); run(); });
    });
    $("presets").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-p]"); if (b) setPreset(b.getAttribute("data-p"));
    });
    $("copyOut").addEventListener("click", function () { copy(this, result.text, "Copy result"); });
    $("copyLatin").addEventListener("click", function () { copy(this, result.latin, "Copy Latin"); });
    $("dlOut").addEventListener("click", function () {
      var a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob(["\uFEFF" + result.text + (result.latin ? "\n\n" + result.latin : "") + "\n"], { type: "text/plain;charset=utf-8" }));
      a.download = "arabic-text-clean.txt"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    });
    markPreset();
    run();
  }
  // The CSV card (bulk.js) cleans files with the same mode and options as the paste box.
  window.TashkeelPage = { options: function () { return { opts: opts(), keepLines: $("keepLines").checked }; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
