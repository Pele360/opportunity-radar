// Amount in Words for a whole CSV file: pick the amount column (and optionally a currency column), get the same
// file back with Arabic words, English words and a note next to it. Same currency/options as box 1.
// Free: the first 100 rows of each file. Sanadium Pro: up to 100,000. Everything runs in the browser.
// Needs tafqit.js and ../assets/csv.js first. Pure parts are tested in Node: node tools/tafqit/bulk-test.mjs
(function (root) {
  "use strict";
  var FREE_LIMIT = 100, PRO_LIMIT = 100000;
  var NODE = typeof module === "object" && module.exports;
  var C = NODE ? require("../assets/csv.js") : root.Pele360Csv;

  // Currency marks people type next to amounts, mapped to the tool's codes (codes themselves match any case).
  var SYMBOLS = [["ر.س", "SAR"], ["ر. س", "SAR"], ["\uFDFC", "SAR"], ["SR", "SAR"], ["د.إ", "AED"], ["د.ك", "KWD"], ["د.ب", "BHD"],
    ["ر.ق", "QAR"], ["ر.ع", "OMR"], ["د.أ", "JOD"], ["ج.م", "EGP"], ["US$", "USD"], ["$", "USD"]];
  var INVISIBLE = /[\s\u00A0\u2007\u2009\u202F\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069]+/g;

  function currencyOf(T, s) {
    var t = String(s == null ? "" : s).replace(INVISIBLE, "");
    if (!t) return "";
    var up = t.toUpperCase();
    if (T.CURRENCIES[up]) return up;
    for (var i = 0; i < SYMBOLS.length; i++) if (t === SYMBOLS[i][0].replace(INVISIBLE, "")) return SYMBOLS[i][1];
    return null; // not a currency we know
  }

  // Split "SAR 1,200.50" / "1,200.50 ر.س" / "$5" into { number, currency ("" when none) }; currency null = unknown mark.
  function splitAmount(T, cell) {
    var t = String(cell == null ? "" : cell).replace(INVISIBLE, "");
    if (!t) return { number: "", currency: "" };
    var m = /^([^\d٠-٩۰-۹+\-]*)([+\-]?[\d٠-٩۰-۹.,٫٬eE+\-]*?)([^\d٠-٩۰-۹]*)$/.exec(t);
    if (!m) return { number: t, currency: "" };
    var pre = m[1], num = m[2], post = m[3];
    if (pre && post) return { number: t, currency: "" }; // marks on both sides: let tafqit report it
    var mark = pre || post;
    if (!mark) return { number: num, currency: "" };
    var code = currencyOf(T, mark);
    return code === null ? { number: t, currency: "" } : { number: num, currency: code };
  }

  // Commas are allowed only as thousands separators (1,200 / 1,234,567.50). "1200,50" or "5,5" (decimal comma,
  // common in semicolon CSVs) would otherwise be read as 120050 / 55, so those rows get an error instead.
  function commaProblem(number) {
    if (!/[,٬]/.test(number)) return "";
    var t = number.replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x660); })
      .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x6F0); });
    if (/^[+\-]?\d{1,3}([,٬]\d{3})+([.٫]\d*)?$/.test(t)) return "";
    return "commas in " + JSON.stringify(number) + " are not thousands separators (decimal comma?); write it as 1200.50";
  }

  function readable(T, cell) {
    var s = splitAmount(T, cell);
    if (!s.number || commaProblem(s.number)) return false;
    try { T.amountInWords(s.number, "SAR"); return true; } catch (e) { if (e.name !== "TafqitError") throw e; return false; }
  }

  var AMOUNT_NAME = /amount|total|sum|price|value|net|gross|balance|paid|due|مبلغ|المبلغ|إجمالي|الإجمالي|اجمالي|المجموع|قيمة|القيمة|السعر|الصافي|المستحق/i;
  var CURRENCY_NAME = /^(currency|cur|ccy|عملة|العملة)$/i;
  // Best amount column: most cells (first 200 data rows) that convert; a column named like an amount wins, then the rightmost.
  function guessAmountColumn(T, rows) {
    if (rows.length < 2) return -1;
    var w = C.width(rows), names = C.columnNames(rows[0]), sample = rows.slice(1, 201), best = -1, bestKey = null;
    for (var c = 0; c < w; c++) {
      var filled = 0, good = 0;
      sample.forEach(function (r) { var v = r[c]; if (v != null && String(v).trim() !== "") { filled++; if (readable(T, v)) good++; } });
      if (!filled || good / filled < 0.5) continue;
      var key = [AMOUNT_NAME.test(names[c] || "") ? 1 : 0, good / filled, c];
      if (!bestKey || key[0] > bestKey[0] || (key[0] === bestKey[0] && (key[1] > bestKey[1] || (key[1] === bestKey[1] && c > bestKey[2])))) { best = c; bestKey = key; }
    }
    return best;
  }
  // A column named "currency"/"العملة", or one where ≥80% of filled cells are currency codes or marks.
  function guessCurrencyColumn(T, rows) {
    if (!rows.length) return -1;
    var w = C.width(rows), sample = rows.slice(1, 201);
    for (var c = 0; c < w; c++) if (CURRENCY_NAME.test(String(rows[0][c] || "").trim())) return c;
    for (c = 0; c < w; c++) {
      var filled = 0, good = 0;
      sample.forEach(function (r) { var v = r[c]; if (v != null && String(v).trim() !== "") { filled++; if (currencyOf(T, v)) good++; } });
      if (filled && good / filled >= 0.8) return c;
    }
    return -1;
  }

  // rows: parsed CSV (first = header). cfg: { amountCol, currencyCol (-1 = none), currency (default code), miah, only,
  // tanween, limit } → { error } or { rows (header first), total, done, limited, converted, failed, rounded, empty }
  function convertRows(T, rows, cfg) {
    if (!rows.length) return { error: "The file is empty." };
    var data = rows.slice(1), take = data.slice(0, cfg.limit);
    var w = C.width([rows[0]].concat(take)), a = cfg.amountCol, cc = cfg.currencyCol == null ? -1 : cfg.currencyCol;
    if (!(a >= 0 && a < w)) return { error: "Pick the column that holds the amounts." };
    if (cc === a) return { error: "The currency column can't be the amount column." };
    if (!(cc >= -1 && cc < w)) cc = -1;
    var names = C.columnNames(rows[0]);
    while (names.length < w) names.push("column " + (names.length + 1));
    var stats = { converted: 0, failed: 0, rounded: 0, empty: 0 };

    var head = [];
    for (var c = 0; c < w; c++) {
      head.push(c < rows[0].length ? rows[0][c] : "");
      if (c === a) head.push(names[a] + "_arabic", names[a] + "_english", names[a] + "_note");
    }

    function one(r) {
      var cell = r[a] == null ? "" : String(r[a]);
      if (cell.replace(INVISIBLE, "") === "") { stats.empty++; return ["", "", ""]; }
      var cur = cfg.currency, from = "box 1";
      if (cc >= 0) {
        var raw = r[cc] == null ? "" : String(r[cc]), code = currencyOf(T, raw);
        if (code === null) { stats.failed++; return ["", "", "unknown currency " + JSON.stringify(raw.trim()) + "; use one of " + T.CODES.join(", ")]; }
        if (code) { cur = code; from = "the currency column"; }
      }
      var s = splitAmount(T, cell);
      if (s.currency && s.currency !== cur) {
        stats.failed++;
        return ["", "", "the cell says " + s.currency + " but the currency from " + from + " is " + cur + "; pick a currency column or change the currency"];
      }
      var bad = commaProblem(s.number);
      if (bad) { stats.failed++; return ["", "", C.guard(bad)]; }
      try {
        var res = T.amountInWords(s.number, cur, cfg.miah, cfg.only, cfg.tanween);
        stats.converted++;
        if (res.warnings.length) stats.rounded++;
        return [C.guard(res.arabic), C.guard(res.english), res.warnings.join("; ")];
      } catch (e) {
        if (e.name !== "TafqitError") throw e;
        stats.failed++;
        return ["", "", C.guard(e.message)];
      }
    }

    var out = [head];
    take.forEach(function (r) {
      var o = [], words = null;
      for (var c = 0; c < w; c++) {
        o.push(r[c] == null ? "" : String(r[c]));
        if (c === a) { words = one(r); o.push(words[0], words[1], words[2]); }
      }
      out.push(o);
    });
    return { rows: out, total: data.length, done: take.length, limited: data.length > cfg.limit,
      converted: stats.converted, failed: stats.failed, rounded: stats.rounded, empty: stats.empty };
  }

  var api = { FREE_LIMIT: FREE_LIMIT, PRO_LIMIT: PRO_LIMIT, currencyOf: currencyOf, splitAmount: splitAmount, commaProblem: commaProblem,
    guessAmountColumn: guessAmountColumn, guessCurrencyColumn: guessCurrencyColumn, convertRows: convertRows };
  if (NODE) { module.exports = api; return; }
  root.TafqitBulk = api;

  // ---------- page UI ----------
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function isPro() { return !!(window.Pele360Pro && window.Pele360Pro.isPro()); }
  function fmt(n) { return n.toLocaleString("en-US"); }
  function plural(n, w) { return fmt(n) + " " + w + (n === 1 ? "" : "s"); }
  var file = null; // { name, rows, delimiter, encoding }

  function showColumns() {
    var T = window.Tafqit, box = $("bulkCols"), w = C.width(file.rows), names = C.columnNames(file.rows[0]);
    while (names.length < w) names.push("column " + (names.length + 1));
    var ga = guessAmountColumn(T, file.rows), gc = guessCurrencyColumn(T, file.rows);
    if (gc === ga) gc = -1;
    function options(sel, none) {
      return (none ? "<option value='-1'" + (sel === -1 ? " selected" : "") + ">" + none + "</option>" : "") +
        names.map(function (n, i) { return "<option value='" + i + "'" + (i === sel ? " selected" : "") + ">" + esc(n) + "</option>"; }).join("");
    }
    var h = "<p class='muted'>" + esc(file.name) + " · " + plural(file.rows.length - 1, "row") + " · " + plural(names.length, "column") +
      " · read as " + file.encoding + (file.delimiter === ";" ? " · semicolons" : file.delimiter === "\t" ? " · tabs" : "") + "</p>";
    if (file.encoding === "Windows-1256") h += "<p class='tf-bad'>This file is not UTF-8, so it was read as Windows-1256 (older Arabic Excel). If Arabic in it looks wrong, repair the file first with <a href='../fix-arabic-text/'>Fix Garbled Arabic Text &amp; CSV</a>.</p>";
    h += "<div class='grid'><div><label for='bulkAmount'>Amount column · عمود المبلغ</label><select id='bulkAmount'>" +
      (ga < 0 ? "<option value='-1' selected>Pick a column…</option>" : "") + options(ga, "") + "</select></div>" +
      "<div><label for='bulkCur'>Currency · العملة</label><select id='bulkCur'>" + options(gc, "Same for every row (box 1)") + "</select></div></div>" +
      "<div class='tf-row'><button type='button' id='bulkGo'>Convert and download CSV</button></div>";
    box.innerHTML = h;
    $("bulkGo").addEventListener("click", go);
  }

  function go() {
    var out = $("bulkOut"), o = window.TafqitPage.options();
    var res = convertRows(window.Tafqit, file.rows, { amountCol: +$("bulkAmount").value, currencyCol: +$("bulkCur").value,
      currency: o.currency, miah: o.miah, only: o.only, tanween: o.tanween, limit: isPro() ? PRO_LIMIT : FREE_LIMIT });
    if (res.error) { out.innerHTML = "<p class='tf-bad'>" + esc(res.error) + "</p>"; return; }
    var name = file.name.replace(/\.(csv|tsv|txt)$/i, "") + "-in-words.csv";
    C.download(C.writeCsv(res.rows, file.delimiter), name);
    var h = "<p class='tf-status " + (res.failed ? "tf-bad" : "tf-ok") + "'>" + plural(res.converted, "amount") + " written in words" +
      (res.failed ? " · " + fmt(res.failed) + " could not be read (reason in the _note column)" : "") +
      (res.rounded ? " · " + fmt(res.rounded) + " rounded" : "") + (res.empty ? " · " + plural(res.empty, "empty cell") + " left empty" : "") +
      ". " + esc(name) + " is downloading.</p>";
    if (res.limited) h += "<p class='tf-bad'>Your file has " + plural(res.total, "row") + "; " +
      (isPro() ? "Pro converts up to " + fmt(PRO_LIMIT) + " per file. Split the file to do the rest." :
        "the free version converts the first " + FREE_LIMIT + " per file, so the download has those rows only. Sanadium Pro converts up to " + fmt(PRO_LIMIT) + " (see below), or paste up to 500 amounts into box 2 above for free.") + "</p>";
    out.innerHTML = h;
  }

  function pick(f) {
    $("bulkOut").innerHTML = ""; $("bulkCols").innerHTML = "<p class='muted'>Reading " + esc(f.name) + "…</p>";
    f.arrayBuffer().then(function (buf) {
      var dec = C.decodeBytes(new Uint8Array(buf)), p = C.parseCsv(dec.text);
      if (!p.rows.length) { $("bulkCols").innerHTML = "<p class='tf-bad'>The file is empty.</p>"; return; }
      file = { name: f.name, rows: p.rows, delimiter: p.delimiter, encoding: dec.encoding };
      showColumns();
    }).catch(function () { $("bulkCols").innerHTML = "<p class='tf-bad'>That file could not be read. Save it from Excel as \"CSV UTF-8\" and try again.</p>"; });
  }

  function init() {
    if (!$("bulkFile")) return;
    $("bulkFile").addEventListener("change", function () { if (this.files && this.files[0]) pick(this.files[0]); this.value = ""; });
    function limitText() { $("bulkLimit").textContent = isPro() ? "Pro is on: up to " + fmt(PRO_LIMIT) + " rows per file." : "Free: the first " + FREE_LIMIT + " rows of each file. Sanadium Pro: up to " + fmt(PRO_LIMIT) + "."; }
    if (window.Pele360Pro) {
      window.Pele360Pro.mount($("bulkPro"), { feature: "Pro here: convert up to " + fmt(PRO_LIMIT) + " rows per CSV file instead of " + FREE_LIMIT + "." });
      window.Pele360Pro.onChange(limitText);
    }
    limitText();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})(typeof self !== "undefined" ? self : this);
