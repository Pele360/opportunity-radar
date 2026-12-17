// Clean whole columns of a CSV file with the Remove Tashkeel rules (same mode and options as the paste box).
// Free: the first 100 rows of each file. Pele360 Pro: up to 100,000. Everything runs in the browser.
// Pure parts (decoding, CSV reader/writer, column guess, cleaning) are tested in Node: node tools/arabic-text/bulk-test.mjs
(function (root) {
  "use strict";
  var FREE_LIMIT = 100, PRO_LIMIT = 100000;

  // ---------- bytes → text ----------
  // UTF-8 (with or without BOM), UTF-16 with a BOM, else Windows-1256 (what older Arabic Excel saves as "CSV").
  function decodeBytes(u8) {
    if (u8.length >= 2 && u8[0] === 0xFF && u8[1] === 0xFE) return { text: new TextDecoder("utf-16le").decode(u8.subarray(2)), encoding: "UTF-16" };
    if (u8.length >= 2 && u8[0] === 0xFE && u8[1] === 0xFF) return { text: new TextDecoder("utf-16be").decode(u8.subarray(2)), encoding: "UTF-16" };
    try { return { text: new TextDecoder("utf-8", { fatal: true }).decode(u8).replace(/^\uFEFF/, ""), encoding: "UTF-8" }; }
    catch (e) { return { text: new TextDecoder("windows-1256").decode(u8), encoding: "Windows-1256" }; }
  }

  // ---------- CSV ----------
  // Delimiter , ; or tab, picked from the header line (quotes ignored).
  function detectDelimiter(text) {
    var line = "", q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (c === '"') q = !q;
      else if (!q && (c === "\n" || c === "\r")) break;
      line += q ? "" : c;
    }
    var best = ",", n = 0;
    [",", ";", "\t"].forEach(function (d) { var k = line.split(d).length - 1; if (k > n) { n = k; best = d; } });
    return best;
  }
  // RFC 4180 with Excel's habits (BOM, CRLF or LF). Blank lines inside the file are kept as rows, so the output
  // has the same rows as the input; only blank lines at the very end are dropped.
  function parseCsv(text) {
    text = String(text || "").replace(/^\uFEFF/, "");
    var d = detectDelimiter(text), rows = [], row = [], cell = "", q = false, dirty = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
        continue;
      }
      if (c === '"' && cell === "") { q = true; dirty = true; }
      else if (c === d) { row.push(cell); cell = ""; dirty = true; }
      else if (c === "\r" || c === "\n") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = ""; dirty = false;
      } else { cell += c; dirty = true; }
    }
    if (dirty) { row.push(cell); rows.push(row); }
    while (rows.length && rows[rows.length - 1].every(function (x) { return x === ""; })) rows.pop();
    return { rows: rows, delimiter: d };
  }
  function writeCell(v, d) {
    var s = v == null ? "" : String(v);
    return (s.indexOf(d) >= 0 || /["\r\n]/.test(s)) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  // UTF-8 BOM + CRLF so Excel opens Arabic correctly; same delimiter as the file that came in.
  function writeCsv(rows, d) {
    return "\uFEFF" + rows.map(function (r) { return r.map(function (c) { return writeCell(c, d); }).join(d); }).join("\r\n") + "\r\n";
  }

  // ---------- columns ----------
  var ARABIC = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
  function columnNames(header) {
    return header.map(function (h, i) { var s = String(h == null ? "" : h).trim(); return s || "column " + (i + 1); });
  }
  // Columns where at least 30% of the non-empty cells (first 200 rows) contain Arabic script: checked by default.
  function arabicColumns(rows) {
    if (!rows.length) return [];
    var width = rows.reduce(function (m, r) { return Math.max(m, r.length); }, 0), out = [];
    var sample = rows.slice(1, 201);
    for (var c = 0; c < width; c++) {
      var filled = 0, ar = 0;
      sample.forEach(function (r) { var v = r[c]; if (v != null && String(v).trim() !== "") { filled++; if (ARABIC.test(v)) ar++; } });
      if (filled && ar / filled >= 0.3) out.push(c);
    }
    return out;
  }

  // A new or changed cell that starts like a formula gets a leading apostrophe, so Excel shows it as text.
  function guard(s) { return /^[=+@\t\r]/.test(s) ? "'" + s : s; }

  // rows: parsed CSV (first = header). cols: column indexes to clean. opts: ArabicText options (incl. transliteration).
  // cfg: { keepLines (clean each line of a cell on its own), replace (overwrite instead of adding "_clean"), limit }
  // → { error } or { rows (header first), total, done, limited, changed, marks }
  function cleanRows(A, rows, cols, opts, cfg) {
    if (!rows.length) return { error: "The file is empty." };
    cols = (cols || []).slice().sort(function (a, b) { return a - b; });
    if (!cols.length) return { error: "Pick at least one column to clean." };
    var latin = opts.transliteration && opts.transliteration !== "none";
    var data = rows.slice(1), take = data.slice(0, cfg.limit);
    var width = [rows[0]].concat(take).reduce(function (m, r) { return Math.max(m, r.length); }, 0);
    var want = {}; cols.forEach(function (c) { if (c >= 0 && c < width) want[c] = true; });
    if (!Object.keys(want).length) return { error: "Pick at least one column to clean." };
    var names = columnNames(rows[0]), changed = 0, marks = 0;
    while (names.length < width) names.push("column " + (names.length + 1));

    function head() {
      var h = [];
      for (var c = 0; c < width; c++) {
        h.push(c < rows[0].length ? rows[0][c] : "");
        if (!want[c]) continue;
        if (!cfg.replace) h.push(names[c] + "_clean");
        if (latin) h.push(names[c] + "_latin");
      }
      return h;
    }
    function clean(cell) {
      var lines = cfg.keepLines ? cell.split(/\r\n|\r|\n/) : [cell];
      var res = lines.map(function (l) { return A.process(l, opts); });
      var text = res.map(function (r) { return r.normalized; }).join("\n");
      res.forEach(function (r) { marks += r.diacriticsRemoved || 0; });
      if (text !== cell) changed++;
      return { text: text, latin: latin ? res.map(function (r) { return r.transliteration; }).join("\n") : "" };
    }
    var out = [head()];
    take.forEach(function (r) {
      var o = [];
      for (var c = 0; c < width; c++) {
        var v = r[c] == null ? "" : String(r[c]);
        if (!want[c]) { o.push(v); continue; }
        var k = clean(v), t = k.text === v ? v : guard(k.text);
        if (cfg.replace) o.push(t); else { o.push(v); o.push(t); }
        if (latin) o.push(guard(k.latin));
      }
      out.push(o);
    });
    return { rows: out, total: data.length, done: take.length, limited: data.length > cfg.limit, changed: changed, marks: marks };
  }

  var api = { FREE_LIMIT: FREE_LIMIT, PRO_LIMIT: PRO_LIMIT, decodeBytes: decodeBytes, detectDelimiter: detectDelimiter,
    parseCsv: parseCsv, writeCsv: writeCsv, columnNames: columnNames, arabicColumns: arabicColumns, guard: guard, cleanRows: cleanRows };
  if (typeof module === "object" && module.exports) { module.exports = api; return; }
  root.TashkeelBulk = api;

  // ---------- page UI ----------
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function isPro() { return !!(window.Pele360Pro && window.Pele360Pro.isPro()); }
  function fmt(n) { return n.toLocaleString("en-US"); }
  var file = null; // { name, rows, delimiter, encoding }

  function showColumns() {
    var box = $("bulkCols"), names = columnNames(file.rows[0]), guess = arabicColumns(file.rows);
    var width = file.rows.reduce(function (m, r) { return Math.max(m, r.length); }, 0);
    while (names.length < width) names.push("column " + (names.length + 1));
    var h = "<p class='muted'>" + esc(file.name) + " · " + fmt(file.rows.length - 1) + " row" + (file.rows.length === 2 ? "" : "s") +
      " · " + names.length + " column" + (names.length === 1 ? "" : "s") + " · read as " + file.encoding +
      (file.delimiter === ";" ? " · semicolons" : file.delimiter === "\t" ? " · tabs" : "") + "</p>";
    if (file.encoding === "Windows-1256") h += "<p class='pro-bad'>This file is not UTF-8, so it was read as Windows-1256 (older Arabic Excel). If the Arabic below looks wrong, repair the file first with <a href='../fix-arabic-text/'>Fix Garbled Arabic Text &amp; CSV</a>.</p>";
    h += "<div class='tn-label'>Columns to clean · الأعمدة</div><div class='tn-checks' id='bulkColList'>" + names.map(function (n, i) {
      return "<label><input type='checkbox' value='" + i + "'" + (guess.indexOf(i) >= 0 ? " checked" : "") + "> <bdi>" + esc(n) + "</bdi></label>";
    }).join("") + "</div>" +
      "<div class='tn-checks'><label><input type='radio' name='bulkMode' value='add' checked> Add a cleaned column next to each one</label>" +
      "<label><input type='radio' name='bulkMode' value='replace'> Replace the column</label></div>" +
      "<div class='tn-row'><button type='button' id='bulkGo'>Clean and download CSV</button></div>";
    box.innerHTML = h;
    $("bulkGo").addEventListener("click", go);
  }

  function go() {
    var out = $("bulkOut"), o = window.TashkeelPage.options();
    var cols = Array.prototype.map.call(document.querySelectorAll("#bulkColList input:checked"), function (x) { return +x.value; });
    var replace = document.querySelector("input[name=bulkMode]:checked").value === "replace";
    var res = cleanRows(window.ArabicText, file.rows, cols, o.opts, { keepLines: o.keepLines, replace: replace, limit: isPro() ? PRO_LIMIT : FREE_LIMIT });
    if (res.error) { out.innerHTML = "<p class='pro-bad'>" + esc(res.error) + "</p>"; return; }
    var name = file.name.replace(/\.(csv|tsv|txt)$/i, "") + "-clean.csv";
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([writeCsv(res.rows, file.delimiter)], { type: "text/csv;charset=utf-8" }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    var h = "<p class='pro-ok'>" + fmt(res.done) + " row" + (res.done === 1 ? "" : "s") + " cleaned · " + fmt(res.changed) + " cell" + (res.changed === 1 ? "" : "s") + " changed" +
      (o.opts.removeDiacritics ? " · " + fmt(res.marks) + " mark" + (res.marks === 1 ? "" : "s") + " removed" : "") + ". " + esc(name) + " is downloading.</p>";
    if (res.limited) h += "<p class='pro-bad'>Your file has " + fmt(res.total) + " rows; " +
      (isPro() ? "Pro cleans up to " + fmt(PRO_LIMIT) + " per file. Split the file to do the rest." :
        "the free version cleans the first " + FREE_LIMIT + " per file, so the download has those rows only. Pele360 Pro cleans up to " + fmt(PRO_LIMIT) + " (see below), or paste a column into box 1 above, which has no limit.") + "</p>";
    out.innerHTML = h;
  }

  function pick(f) {
    var out = $("bulkOut");
    out.innerHTML = ""; $("bulkCols").innerHTML = "<p class='muted'>Reading " + esc(f.name) + "…</p>";
    f.arrayBuffer().then(function (buf) {
      var dec = decodeBytes(new Uint8Array(buf)), p = parseCsv(dec.text);
      if (!p.rows.length) { $("bulkCols").innerHTML = "<p class='pro-bad'>The file is empty.</p>"; return; }
      file = { name: f.name, rows: p.rows, delimiter: p.delimiter, encoding: dec.encoding };
      showColumns();
    }).catch(function () { $("bulkCols").innerHTML = "<p class='pro-bad'>That file could not be read. Save it from Excel as \"CSV UTF-8\" and try again.</p>"; });
  }

  function init() {
    if (!$("bulkFile")) return;
    $("bulkFile").addEventListener("change", function () { if (this.files && this.files[0]) pick(this.files[0]); this.value = ""; });
    function limitText() { $("bulkLimit").textContent = isPro() ? "Pro is on: up to " + fmt(PRO_LIMIT) + " rows per file." : "Free: the first " + FREE_LIMIT + " rows of each file. Pele360 Pro: up to " + fmt(PRO_LIMIT) + "."; }
    if (window.Pele360Pro) {
      window.Pele360Pro.mount($("bulkPro"), { feature: "Pro here: clean up to " + fmt(PRO_LIMIT) + " rows per CSV file instead of " + FREE_LIMIT + "." });
      window.Pele360Pro.onChange(limitText);
    }
    limitText();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})(typeof self !== "undefined" ? self : this);
