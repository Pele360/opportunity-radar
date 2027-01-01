// Bulk ZATCA QR codes from a CSV: one Phase 1 QR (PNG) per invoice, plus results.csv, in one ZIP.
// Free: the first 5 invoices of a file. Sanadium Pro: up to 1,000 per file. Everything runs in the browser.
// Pure parts (CSV reader, column mapping, rows → payloads, ZIP writer) are tested in Node: node tools/zatca-qr/bulk-test.mjs
(function (root) {
  "use strict";
  var FREE_LIMIT = 5, PRO_LIMIT = 1000;

  // ---------- CSV ----------
  // RFC 4180 with Excel's habits: optional UTF-8 BOM, CRLF or LF, delimiter , ; or tab (picked from the header line).
  function detectDelimiter(text) {
    var line = "", q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (c === '"') q = !q;
      else if (!q && (c === "\n" || c === "\r")) break;
      line += q ? "" : c;
    }
    var best = ",", n = -1;
    [",", ";", "\t"].forEach(function (d) { var k = line.split(d).length - 1; if (k > n) { n = k; best = d; } });
    return best;
  }
  function parseCsv(text) {
    text = String(text || "").replace(/^\uFEFF/, "");
    var d = detectDelimiter(text), rows = [], row = [], cell = "", q = false, i = 0;
    for (; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"' && cell === "") q = true;
      else if (c === d) { row.push(cell); cell = ""; }
      else if (c === "\r" || c === "\n") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return String(x).trim() !== ""; }); });
  }

  // ---------- columns ----------
  var ALIASES = {
    sellerName: ["sellername", "seller", "name", "اسمالبائع", "البائع"],
    vatNumber: ["vatnumber", "vatno", "vat registration number", "vatregistrationnumber", "trn", "taxnumber", "الرقمالضريبي"],
    timestamp: ["timestamp", "datetime", "date", "invoicedate", "invoicedatetime", "time", "التاريخ", "تاريخالفاتورة", "التاريخوالوقت"],
    invoiceTotal: ["invoicetotal", "total", "totalwithvat", "totalinclvat", "الإجمالي", "الاجمالي", "إجماليالفاتورة"],
    vatTotal: ["vattotal", "vat", "vatamount", "tax", "taxamount", "الضريبة", "إجماليالضريبة", "مبلغالضريبة"],
    invoiceNumber: ["invoicenumber", "invoiceno", "invoice", "number", "filename", "file", "id", "رقمالفاتورة"]
  };
  var REQUIRED = ["sellerName", "vatNumber", "timestamp", "invoiceTotal", "vatTotal"];
  var TEMPLATE_HEADER = ["invoice_number", "seller_name", "vat_number", "timestamp", "invoice_total", "vat_total"];
  function squash(h) { return String(h).replace(/^\uFEFF/, "").toLowerCase().replace(/[\s_\-.()]/g, ""); }
  function mapHeader(header) {
    var map = {}, used = {};
    header.forEach(function (h, i) {
      var s = squash(h);
      Object.keys(ALIASES).forEach(function (k) {
        if (map[k] === undefined && !used[i] && ALIASES[k].map(squash).indexOf(s) >= 0) { map[k] = i; used[i] = true; }
      });
    });
    var missing = REQUIRED.filter(function (k) { return map[k] === undefined; });
    return { map: map, missing: missing };
  }

  function safeName(s) { return String(s).trim().replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^[._]+|[._]+$/g, "").slice(0, 60); }

  // rows (array of arrays, first = header) → { error } or { items, total, limited }
  // items: [{ row (spreadsheet row number), invoiceNumber, file, payload, fields, warnings } | { row, invoiceNumber, error }]
  function buildRows(Z, rows, limit) {
    if (!rows.length) return { error: "The file is empty." };
    var h = mapHeader(rows[0]);
    if (h.missing.length) return { error: "Missing column(s): " + h.missing.join(", ") + ". The first row must name the columns, e.g. " + TEMPLATE_HEADER.join(", ") + "." };
    var data = rows.slice(1), take = data.slice(0, limit), names = {}, items = [];
    take.forEach(function (r, i) {
      var get = function (k) { return h.map[k] === undefined ? "" : (r[h.map[k]] == null ? "" : String(r[h.map[k]])); };
      var rowNo = i + 2, num = get("invoiceNumber").trim();
      var inv = { sellerName: get("sellerName"), vatNumber: get("vatNumber"), timestamp: get("timestamp"),
        invoiceTotal: get("invoiceTotal"), vatTotal: get("vatTotal") };
      try {
        var f = Z.normalizeInvoice(inv, true);
        var base = safeName(num) || ("row-" + String(rowNo).padStart(4, "0")), file = base + ".png", k = 2;
        while (names[file.toLowerCase()]) file = base + "-" + (k++) + ".png";
        names[file.toLowerCase()] = true;
        items.push({ row: rowNo, invoiceNumber: num, file: file, payload: Z.buildQr(f), fields: f, warnings: Z.checkFields(f) });
      } catch (e) {
        if (e.name !== "QrError") throw e;
        var msg = e.message;
        if (/vatNumber/.test(msg) && /e\+/i.test(inv.vatNumber)) msg += ". Excel turned the number into scientific notation: format the column as Text and save the CSV again";
        items.push({ row: rowNo, invoiceNumber: num, error: msg });
      }
    });
    return { items: items, total: data.length, limited: data.length > limit };
  }

  // ---------- results.csv ----------
  function csvCell(v) {
    var s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function resultsCsv(items) {
    var lines = [["row", "invoice_number", "status", "qr_file", "warnings", "error", "qr_payload_base64"]];
    items.forEach(function (it) {
      lines.push([it.row, it.invoiceNumber, it.error ? "error" : "ok", it.file || "", (it.warnings || []).join(" | "), it.error || "", it.payload || ""]);
    });
    return "\uFEFF" + lines.map(function (l) { return l.map(csvCell).join(","); }).join("\r\n") + "\r\n";
  }

  // ---------- ZIP (stored, no compression: PNGs are already compressed) ----------
  var CRC = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  // entries: [{ name, data: Uint8Array }] → Uint8Array (a valid .zip)
  function zip(entries, date) {
    var d = date || new Date();
    var dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    var dosDate = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    var enc = new TextEncoder(), parts = [], central = [], offset = 0;
    function u16(a, v) { a.push(v & 0xFF, (v >>> 8) & 0xFF); }
    function u32(a, v) { a.push(v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF); }
    entries.forEach(function (e) {
      var name = enc.encode(e.name), data = e.data, crc = crc32(data), h = [];
      u32(h, 0x04034b50); u16(h, 20); u16(h, 0x0800); u16(h, 0); u16(h, dosTime); u16(h, dosDate);
      u32(h, crc); u32(h, data.length); u32(h, data.length); u16(h, name.length); u16(h, 0);
      parts.push(new Uint8Array(h), name, data);
      var c = [];
      u32(c, 0x02014b50); u16(c, 20); u16(c, 20); u16(c, 0x0800); u16(c, 0); u16(c, dosTime); u16(c, dosDate);
      u32(c, crc); u32(c, data.length); u32(c, data.length); u16(c, name.length); u16(c, 0); u16(c, 0);
      u16(c, 0); u16(c, 0); u32(c, 0); u32(c, offset);
      central.push(new Uint8Array(c), name);
      offset += h.length + name.length + data.length;
    });
    var cdSize = central.reduce(function (s, p) { return s + p.length; }, 0), end = [];
    u32(end, 0x06054b50); u16(end, 0); u16(end, 0); u16(end, entries.length); u16(end, entries.length);
    u32(end, cdSize); u32(end, offset); u16(end, 0);
    var all = parts.concat(central, [new Uint8Array(end)]), size = all.reduce(function (s, p) { return s + p.length; }, 0);
    var out = new Uint8Array(size), at = 0;
    all.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }

  function template() {
    return "\uFEFF" + [TEMPLATE_HEADER.join(","),
      "INV-1001,شركة المثال للتجارة,300000000000003,2026-12-15T17:30:00+03:00,115.00,15.00",
      "INV-1002,شركة المثال للتجارة,300000000000003,2026-12-15T18:05:00+03:00,1150.00,150.00",
      "INV-1003,Example Trading Co.,300000000000003,2026-12-16T09:00:00Z,57.50,7.50"].join("\r\n") + "\r\n";
  }

  var api = { FREE_LIMIT: FREE_LIMIT, PRO_LIMIT: PRO_LIMIT, parseCsv: parseCsv, mapHeader: mapHeader, buildRows: buildRows,
    resultsCsv: resultsCsv, zip: zip, crc32: crc32, safeName: safeName, template: template, TEMPLATE_HEADER: TEMPLATE_HEADER };
  if (typeof module === "object" && module.exports) { module.exports = api; return; }
  root.ZatcaBulk = api;

  // ---------- page UI ----------
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function download(name, blob) {
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  function png(payload) {
    var qr = qrcode(0, "M"); qr.addData(payload, "Byte"); qr.make();
    var n = qr.getModuleCount(), cell = 8, quiet = 4, size = (n + 2 * quiet) * cell;
    var c = document.createElement("canvas"); c.width = c.height = size;
    var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, size, size); g.fillStyle = "#000";
    for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (qr.isDark(r, k)) g.fillRect((k + quiet) * cell, (r + quiet) * cell, cell, cell);
    return new Promise(function (ok) { c.toBlob(function (b) { b.arrayBuffer().then(function (buf) { ok(new Uint8Array(buf)); }); }, "image/png"); });
  }
  function isPro() { return !!(window.Pele360Pro && window.Pele360Pro.isPro()); }

  function run(file) {
    var out = $("bulkOut");
    out.innerHTML = "<p class='muted'>Reading " + esc(file.name) + "…</p>";
    file.text().then(function (text) {
      var limit = isPro() ? PRO_LIMIT : FREE_LIMIT;
      var res = buildRows(window.Zatca, parseCsv(text), limit);
      if (res.error) { out.innerHTML = "<p class='zq-status zq-bad'>" + esc(res.error) + "</p>"; return; }
      var ok = res.items.filter(function (it) { return !it.error; }), bad = res.items.length - ok.length;
      var entries = [], i = 0;
      function next() {
        if (i < ok.length) {
          out.innerHTML = "<p class='muted'>Drawing QR " + (i + 1) + " of " + ok.length + "…</p>";
          return png(ok[i].payload).then(function (bytes) { entries.push({ name: ok[i].file, data: bytes }); i++; return next(); });
        }
        entries.push({ name: "results.csv", data: new TextEncoder().encode(resultsCsv(res.items)) });
        download("zatca-qr-codes.zip", new Blob([zip(entries)], { type: "application/zip" }));
        var withWarn = ok.filter(function (it) { return it.warnings.length; }).length;
        var h = "<p class='zq-status " + (bad ? "zq-bad" : "zq-ok") + "'>" + ok.length + " QR code" + (ok.length === 1 ? "" : "s") + " made" +
          (bad ? " · " + bad + " row" + (bad === 1 ? "" : "s") + " with errors (not in the ZIP)" : "") +
          (withWarn ? " · " + withWarn + " with things to check" : "") + ". zatca-qr-codes.zip is downloading.</p>";
        if (res.limited) h += "<p class='pro-bad'>Your file has " + res.total + " invoices; " + (isPro() ? "Pro makes up to " + PRO_LIMIT : "the free version makes the first " + FREE_LIMIT) +
          " per file. " + (isPro() ? "Split the file to do the rest." : "Sanadium Pro makes up to " + PRO_LIMIT + " per file (see below).") + "</p>";
        var errs = res.items.filter(function (it) { return it.error; }).slice(0, 10);
        if (errs.length) h += "<ul class='zq-warn'>" + errs.map(function (it) { return "<li>Row " + it.row + ": " + esc(it.error) + "</li>"; }).join("") + "</ul>";
        h += "<p class='muted'>results.csv in the ZIP lists every row with its status, warnings and the QR text, so you can check or reprint any invoice.</p>";
        out.innerHTML = h;
      }
      return next();
    }).catch(function () { out.innerHTML = "<p class='zq-status zq-bad'>That file could not be read. Save it from Excel as \"CSV UTF-8\" and try again.</p>"; });
  }

  function init() {
    if (!$("bulkFile")) return;
    $("bulkFile").addEventListener("change", function () { if (this.files && this.files[0]) run(this.files[0]); this.value = ""; });
    $("bulkTemplate").addEventListener("click", function () { download("zatca-qr-template.csv", new Blob([template()], { type: "text/csv;charset=utf-8" })); });
    function limitText() { $("bulkLimit").textContent = isPro() ? "Pro is on: up to " + PRO_LIMIT + " invoices per file." : "Free: the first " + FREE_LIMIT + " invoices of each file. Sanadium Pro: up to " + PRO_LIMIT + "."; }
    if (window.Pele360Pro) {
      window.Pele360Pro.mount($("bulkPro"), { feature: "Pro here: up to " + PRO_LIMIT + " QR codes per CSV file instead of " + FREE_LIMIT + "." });
      window.Pele360Pro.onChange(limitText);
    }
    limitText();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})(typeof self !== "undefined" ? self : this);
