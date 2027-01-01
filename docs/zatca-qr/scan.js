// Read many Saudi e-invoices at once: invoice photos, screenshots or PDFs → one Excel file of the QR data
// (seller, VAT number, date, total, VAT), with checks, a per-seller sheet and a summary sheet.
// Free: 10 invoices (files or PDF pages) per batch. Sanadium Pro: 500. Everything runs in the browser.
// QR reading: jsQR.js (Apache-2.0). PDF pages: pdf.js 3.11.174 (Apache-2.0, pdf.min.js + pdf.worker.min.js),
// loaded with isEvalSupported:false (the fix for CVE-2024-4367 on this version), only when a PDF is picked.
// Pure parts (payload → row, duplicate check, exact sums, sheets, XLSX bytes) are tested in Node:
//   node tools/zatca-qr/scan-test.mjs     (page in a real browser: python3 tools/zatca-qr/scan_browser_test.py)
(function (root) {
  "use strict";
  var FREE_LIMIT = 10, PRO_LIMIT = 500;

  // ---------- exact money (BigInt hundredths) ----------
  function toCents(v) {
    var m = /^\s*(\d*)(?:\.(\d*))?\s*$/.exec(String(v == null ? "" : v).replace(/,/g, ""));
    if (!m || (m[1] === "" && !m[2])) return null;
    var frac = (m[2] || ""), whole = BigInt((m[1] || "0") + (frac + "00").slice(0, 2));
    if (frac.length > 2 && +frac[2] >= 5) whole += 1n; // half-up on the third decimal
    return whole;
  }
  function centsStr(c) { var s = c.toString().padStart(3, "0"); return s.slice(0, -2) + "." + s.slice(-2); }

  // ---------- one scanned invoice ----------
  // src: { file, page } (page 0 = an image file). payload: the QR text, or null when no QR was found.
  function rowFromPayload(Z, src, payload) {
    var row = { file: src.file, page: src.page || 0, payload: payload || "", status: "ok", fields: {}, phase: "", warnings: [], error: "" };
    if (!payload || !String(payload).trim()) { row.status = "no-qr"; row.error = "No QR code found on this " + (row.page ? "page" : "image") + "."; return row; }
    try {
      var d = Z.decodeQr(payload);
      row.fields = d.fields; row.phase = d.phase; row.warnings = d.warnings.slice();
    } catch (e) {
      if (e.name !== "QrError") throw e;
      row.status = "not-zatca"; row.error = "A QR code was found, but it is not a ZATCA invoice QR: " + e.message;
    }
    return row;
  }

  // Riyadh local time (UTC+3, no daylight saving) as "YYYY-MM-DD HH:MM", or the text as written when it has no zone.
  function riyadhTime(Z, ts) {
    if (!ts) return "";
    try {
      var t = Z.parseTimestamp(ts);
      if (!t.hasTz) return String(ts).trim().replace("T", " ").slice(0, 16);
      return new Date(t.ms + 3 * 3600000).toISOString().slice(0, 16).replace("T", " ");
    } catch (e) { return ""; }
  }

  // Same seller VAT number + same timestamp + same total = probably the same invoice scanned twice.
  function markDuplicates(rows) {
    var seen = {};
    rows.forEach(function (r, i) {
      if (r.status !== "ok") return;
      var f = r.fields, key = [f.vatNumber, f.timestamp, f.invoiceTotal].join("|");
      if (seen[key] !== undefined) r.warnings.push("Same seller, time and total as invoice #" + (seen[key] + 1) + ": possibly the same invoice twice.");
      else seen[key] = i;
    });
    return rows;
  }

  function summarise(rows) {
    var s = { files: rows.length, ok: 0, noQr: 0, notZatca: 0, withWarnings: 0, total: 0n, vat: 0n, sellers: [] }, by = {};
    rows.forEach(function (r) {
      if (r.status === "no-qr") { s.noQr++; return; }
      if (r.status === "not-zatca") { s.notZatca++; return; }
      s.ok++; if (r.warnings.length) s.withWarnings++;
      var t = toCents(r.fields.invoiceTotal), v = toCents(r.fields.vatTotal);
      if (t !== null) s.total += t; if (v !== null) s.vat += v;
      var k = r.fields.vatNumber || "?";
      if (!by[k]) { by[k] = { vatNumber: k, name: r.fields.sellerName || "", count: 0, total: 0n, vat: 0n }; s.sellers.push(by[k]); }
      by[k].count++; if (t !== null) by[k].total += t; if (v !== null) by[k].vat += v;
    });
    s.sellers.sort(function (a, b) { return a.total > b.total ? -1 : a.total < b.total ? 1 : 0; });
    return s;
  }

  // ---------- sheets: cells are { t: "s" | "n", v } so VAT numbers stay text (Excel would show 3E+14) ----------
  function S(v) { return { t: "s", v: v == null ? "" : String(v) }; }
  function N(c) { return c === null || c === undefined ? S("") : { t: "n", v: centsStr(c) }; }
  var STATUS = { "ok": "OK", "no-qr": "No QR found", "not-zatca": "Not a ZATCA QR" };
  function sheets(Z, rows) {
    var s = summarise(rows);
    var inv = [[S("#"), S("File · الملف"), S("Page · الصفحة"), S("Status · الحالة"), S("Seller · البائع"), S("VAT number · الرقم الضريبي"),
      S("Date, Riyadh time · التاريخ"), S("Timestamp in QR"), S("Total incl. VAT · الإجمالي"), S("VAT · الضريبة"),
      S("Total excl. VAT · قبل الضريبة"), S("Phase · المرحلة"), S("Things to check · ملاحظات"), S("QR text (Base64)")]];
    rows.forEach(function (r, i) {
      var f = r.fields, t = toCents(f.invoiceTotal), v = toCents(f.vatTotal);
      inv.push([{ t: "n", v: String(i + 1) }, S(r.file), r.page ? { t: "n", v: String(r.page) } : S(""), S(STATUS[r.status]),
        S(f.sellerName), S(f.vatNumber), S(riyadhTime(Z, f.timestamp)), S(f.timestamp),
        N(t), N(v), N(t !== null && v !== null ? t - v : null), S(r.phase),
        S(r.error || r.warnings.join(" | ")), S(r.payload)]);
    });
    var sel = [[S("Seller · البائع"), S("VAT number · الرقم الضريبي"), S("Invoices · عدد الفواتير"), S("Total incl. VAT"), S("VAT"), S("Total excl. VAT")]];
    s.sellers.forEach(function (x) { sel.push([S(x.name), S(x.vatNumber), { t: "n", v: String(x.count) }, N(x.total), N(x.vat), N(x.total - x.vat)]); });
    var sum = [[S("Summary · الملخص"), S("")],
      [S("Files and PDF pages read · الملفات والصفحات"), { t: "n", v: String(s.files) }],
      [S("Invoices with a ZATCA QR · فواتير برمز صالح"), { t: "n", v: String(s.ok) }],
      [S("Of those, with something to check · تحتاج مراجعة"), { t: "n", v: String(s.withWarnings) }],
      [S("No QR found · لم يُعثر على رمز"), { t: "n", v: String(s.noQr) }],
      [S("QR found but not ZATCA · رمز غير ضريبي"), { t: "n", v: String(s.notZatca) }],
      [S("Total incl. VAT · الإجمالي شامل الضريبة"), N(s.total)],
      [S("VAT shown on the invoices · الضريبة الظاهرة"), N(s.vat)],
      [S("Total excl. VAT · الإجمالي قبل الضريبة"), N(s.total - s.vat)],
      [S(""), S("")],
      [S("These are the values written in each QR code. Check them against the invoices and your books; this is not tax advice and does not verify Phase 2 signatures."), S("")],
      [S("القيم أعلاه مقروءة من رمز QR في كل فاتورة. راجعها مع الفواتير ودفاترك؛ هذه ليست استشارة ضريبية ولا تتحقق من توقيع المرحلة الثانية."), S("")]];
    return [{ name: "Invoices", rows: inv }, { name: "By seller", rows: sel }, { name: "Summary", rows: sum }];
  }

  // ---------- XLSX (Office Open XML), inline strings, no libraries ----------
  function xml(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; })
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "");
  }
  function col(i) { var s = ""; for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; }
  function sheetXml(rows) {
    var width = rows.reduce(function (m, r) { return Math.max(m, r.length); }, 1), widths = [];
    for (var c = 0; c < width; c++) {
      var w = 8; rows.slice(0, 200).forEach(function (r) { if (r[c]) w = Math.max(w, Math.min(60, r[c].v.length + 2)); });
      widths.push(w);
    }
    var body = rows.map(function (r, ri) {
      return '<row r="' + (ri + 1) + '">' + r.map(function (cell, ci) {
        if (!cell || cell.v === "") return "";
        var ref = col(ci) + (ri + 1), st = ri === 0 ? ' s="1"' : (cell.t === "n" && /\./.test(cell.v) ? ' s="2"' : "");
        if (cell.t === "n") return '<c r="' + ref + '"' + st + "><v>" + cell.v + "</v></c>";
        return '<c r="' + ref + '" t="inlineStr"' + st + '><is><t xml:space="preserve">' + xml(cell.v) + "</t></is></c>";
      }).join("") + "</row>";
    }).join("");
    var cols = widths.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join("");
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      "<cols>" + cols + "</cols><sheetData>" + body + "</sheetData></worksheet>";
  }
  function xlsx(zipFn, list, date) {
    var head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', enc = new TextEncoder(), files = [];
    function add(name, text) { files.push({ name: name, data: enc.encode(text) }); }
    add("[Content_Types].xml", head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      list.map(function (_, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join("") + "</Types>");
    add("_rels/.rels", head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
    add("xl/workbook.xml", head + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
      list.map(function (s, i) { return '<sheet name="' + xml(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join("") + "</sheets></workbook>");
    add("xl/_rels/workbook.xml.rels", head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      list.map(function (_, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join("") +
      '<Relationship Id="rId' + (list.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
    add("xl/styles.xml", head + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
    list.forEach(function (s, i) { add("xl/worksheets/sheet" + (i + 1) + ".xml", sheetXml(s.rows)); });
    return zipFn(files, date);
  }

  var api = { FREE_LIMIT: FREE_LIMIT, PRO_LIMIT: PRO_LIMIT, toCents: toCents, centsStr: centsStr, rowFromPayload: rowFromPayload,
    riyadhTime: riyadhTime, markDuplicates: markDuplicates, summarise: summarise, sheets: sheets, xlsx: xlsx };
  if (typeof module === "object" && module.exports) { module.exports = api; return; }
  root.ZatcaScan = api;

  // ---------- page UI ----------
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function download(name, blob) {
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  function isPro() { return !!(window.Pele360Pro && window.Pele360Pro.isPro()); }
  var loading = {};
  function load(src, test) {
    if (test()) return Promise.resolve();
    if (!loading[src]) loading[src] = new Promise(function (ok, fail) {
      var s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = fail; document.head.appendChild(s);
    });
    return loading[src];
  }
  function loadPdf() {
    return load("pdf.min.js", function () { return !!window.pdfjsLib; }).then(function () {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = "pdf.worker.min.js";
    });
  }
  // Try the whole picture at a few sizes; big scans often only read once scaled down.
  function scanCanvas(src) {
    var sizes = [1600, 1100, 700], found = null;
    sizes.some(function (max) {
      var k = Math.min(1, max / Math.max(src.width, src.height));
      var w = Math.max(1, Math.round(src.width * k)), h = Math.max(1, Math.round(src.height * k));
      var c = document.createElement("canvas"); c.width = w; c.height = h;
      var g = c.getContext("2d", { willReadFrequently: true }); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.drawImage(src, 0, 0, w, h);
      var res = window.jsQR(g.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "attemptBoth" });
      if (res && res.data) found = res.data;
      return !!found;
    });
    return found;
  }
  function imageToCanvas(file) {
    return new Promise(function (ok, fail) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
        c.getContext("2d").drawImage(img, 0, 0); URL.revokeObjectURL(url); ok(c);
      };
      img.onerror = function () { URL.revokeObjectURL(url); fail(new Error("not an image")); };
      img.src = url;
    });
  }
  function isPdf(file) { return /\.pdf$/i.test(file.name) || file.type === "application/pdf"; }

  // files → jobs ({ file, page, get: () => Promise<canvas> }), cut to the limit
  function run(files) {
    var out = $("scanOut"), limit = isPro() ? PRO_LIMIT : FREE_LIMIT, rows = [], skipped = 0, fails = [];
    files = Array.prototype.slice.call(files);
    out.innerHTML = "<p class='muted'>Reading " + files.length + " file" + (files.length === 1 ? "" : "s") + " on your device…</p>";
    function status(t) { out.innerHTML = "<p class='muted'>" + esc(t) + "</p>"; }
    var chain = load("jsQR.js", function () { return !!window.jsQR; });
    files.forEach(function (file) {
      chain = chain.then(function () {
        if (rows.length >= limit) { skipped++; return; }
        if (isPdf(file)) {
          return loadPdf().then(function () { return file.arrayBuffer(); }).then(function (buf) {
            return window.pdfjsLib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
          }).then(function (pdf) {
            var p = 1;
            function nextPage() {
              if (p > pdf.numPages) return;
              if (rows.length >= limit) { skipped += pdf.numPages - p + 1; return; }
              var pageNo = p++;
              status("Reading " + file.name + ", page " + pageNo + " of " + pdf.numPages + "…");
              return pdf.getPage(pageNo).then(function (page) {
                var vp = page.getViewport({ scale: 2 }), c = document.createElement("canvas");
                c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
                var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
                return page.render({ canvasContext: g, viewport: vp }).promise.then(function () {
                  rows.push(rowFromPayload(window.Zatca, { file: file.name, page: pageNo }, scanCanvas(c)));
                });
              }).then(nextPage);
            }
            return nextPage();
          }).catch(function () { fails.push(file.name); });
        }
        status("Reading " + file.name + "…");
        return imageToCanvas(file).then(function (c) {
          rows.push(rowFromPayload(window.Zatca, { file: file.name, page: 0 }, scanCanvas(c)));
        }).catch(function () { fails.push(file.name); });
      });
    });
    chain.then(function () {
      if (!rows.length) {
        out.innerHTML = "<p class='zq-status zq-bad'>Nothing could be read. Pick invoice photos (JPG, PNG) or PDFs.</p>"; return;
      }
      markDuplicates(rows);
      var s = summarise(rows);
      download("zatca-invoices.xlsx", new Blob([xlsx(window.Pele360Zip.zip, sheets(window.Zatca, rows))],
        { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      var h = "<p class='zq-status " + (s.ok === rows.length ? "zq-ok" : "zq-bad") + "'>" + s.ok + " of " + rows.length + " invoice" + (rows.length === 1 ? "" : "s") +
        " read · total incl. VAT " + centsStr(s.total) + " · VAT " + centsStr(s.vat) + (s.withWarnings ? " · " + s.withWarnings + " with things to check" : "") +
        ". zatca-invoices.xlsx is downloading.</p>";
      var bad = rows.filter(function (r) { return r.status !== "ok"; }).slice(0, 10);
      if (bad.length) h += "<ul class='zq-warn'>" + bad.map(function (r) { return "<li>" + esc(r.file) + (r.page ? " p." + r.page : "") + ": " + esc(r.error) + "</li>"; }).join("") + "</ul>";
      if (fails.length) h += "<p class='zq-status zq-bad'>Could not open: " + esc(fails.slice(0, 10).join(", ")) + "</p>";
      if (skipped) h += "<p class='pro-bad'>" + skipped + " more invoice" + (skipped === 1 ? "" : "s") + " not read: " +
        (isPro() ? "Pro reads up to " + PRO_LIMIT + " per batch. Pick the rest as a second batch." : "the free version reads " + FREE_LIMIT + " per batch. Pick the rest as another batch, or Sanadium Pro reads up to " + PRO_LIMIT + " at once (see below).") + "</p>";
      h += "<p class='muted'>The Excel file has 3 sheets: every invoice (with its status and things to check), totals by seller, and a summary.</p>";
      out.innerHTML = h;
    });
  }

  function init() {
    if (!$("scanFiles")) return;
    $("scanFiles").addEventListener("change", function () { if (this.files && this.files.length) run(this.files); this.value = ""; });
    function limitText() {
      $("scanLimit").textContent = isPro() ? "Pro is on: up to " + PRO_LIMIT + " invoices per batch." :
        "Free: " + FREE_LIMIT + " invoices (files or PDF pages) per batch. Sanadium Pro: up to " + PRO_LIMIT + ".";
    }
    if (window.Pele360Pro) {
      window.Pele360Pro.mount($("scanPro"), { feature: "Pro here: read up to " + PRO_LIMIT + " invoices into one Excel file instead of " + FREE_LIMIT + "." });
      window.Pele360Pro.onChange(limitText);
    }
    limitText();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})(typeof self !== "undefined" ? self : this);
