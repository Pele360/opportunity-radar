// Shared CSV helpers for the free tools' "whole CSV file" features (Remove Tashkeel, Amount in Words).
// Reads what Excel saves (UTF-8 ±BOM, UTF-16 with BOM, Windows-1256; comma, semicolon or tab) and writes
// UTF-8 with a BOM + CRLF so Excel shows Arabic correctly. Runs in the browser (window.Pele360Csv) and in Node.
// Tested by tools/arabic-text/bulk-test.mjs and tools/tafqit/bulk-test.mjs (both read the output back with Python's csv).
(function (root) {
  "use strict";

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
  function columnNames(header) {
    return header.map(function (h, i) { var s = String(h == null ? "" : h).trim(); return s || "column " + (i + 1); });
  }
  function width(rows) { return rows.reduce(function (m, r) { return Math.max(m, r.length); }, 0); }

  // A new or changed cell that starts like a formula gets a leading apostrophe, so Excel shows it as text.
  function guard(s) { return /^[=+@\t\r]/.test(s) ? "'" + s : s; }

  // Start a browser download of a CSV text.
  function download(text, name) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  var api = { decodeBytes: decodeBytes, detectDelimiter: detectDelimiter, parseCsv: parseCsv, writeCsv: writeCsv,
    columnNames: columnNames, width: width, guard: guard, download: download };
  if (typeof module === "object" && module.exports) module.exports = api; else root.Pele360Csv = api;
})(typeof self !== "undefined" ? self : this);
