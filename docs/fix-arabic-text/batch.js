// Card 4 of the free "Fix garbled Arabic text" page: fix many files at once and download one ZIP
// (fixed files as UTF-8 with BOM + fix-report.csv). Free: 3 files per batch; Sanadium Pro: 500.
// Each file gets exactly what cards 2 and 3 give for one file (same functions), so the free single-file
// cards stay free and unlimited. Runs on the visitor's device; nothing is uploaded.
// Pure parts (names, checks, batch, report) are tested in Node: node tools/fix-arabic-text/batch-test.mjs
(function (root) {
  "use strict";
  var FREE_LIMIT = 3, PRO_LIMIT = 500;
  var MAX_FILE_BYTES = 50 * 1024 * 1024, MAX_TOTAL_BYTES = 500 * 1024 * 1024;
  var REPORT_NAME = "fix-report.csv";
  var ENC_LABEL = { "utf-8": "UTF-8", "utf-16le": "UTF-16 LE", "utf-16be": "UTF-16 BE", "windows-1256": "Windows-1256 (Arabic Windows)", "iso-8859-6": "ISO-8859-6" };
  var ORDER_LABEL = { letters: "letters of each line were backwards", words: "words of each line were backwards", keep: "reading order was already right" };

  function fmt(n) { return Number(n).toLocaleString("en-US"); }

  // A file name that is safe inside a ZIP on Windows, macOS and Linux: no folders, no reserved characters.
  function safeName(name) {
    var s = String(name == null ? "" : name).split(/[\\/]/).pop();
    s = s.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "_").replace(/^[\s.]+|[\s.]+$/g, "");
    if (s.length > 150) { var m = /(\.[^.]{1,10})$/.exec(s), ext = m ? m[1] : ""; s = s.slice(0, 150 - ext.length) + ext; }
    if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s)) s = "_" + s;
    return s || "file";
  }
  // "data.csv" → "data-fixed.csv"; a name without an extension gets ".txt".
  function outName(name) {
    var s = safeName(name), m = /^(.*?)(\.[^.]+)?$/.exec(s);
    return (m[1] || "file") + "-fixed" + (m[2] || ".txt");
  }
  // Never two files with the same name in one ZIP (compared without case, as Windows does).
  function uniqueName(name, used) {
    var m = /^(.*?)(\.[^.]+)?$/.exec(name), out = name, k = 2;
    while (used[out.toLowerCase()]) out = m[1] + " (" + (k++) + ")" + (m[2] || "");
    used[out.toLowerCase()] = true;
    return out;
  }

  // Files that are not text: say what to do instead of writing a broken copy.
  function sniff(bytes) {
    if (!bytes.length) return "Empty file.";
    if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)
      return "This is a PDF file itself. Copy its text out of the PDF (or extract it with a PDF-to-text tool) and fix that text.";
    if (bytes[0] === 0x50 && bytes[1] === 0x4B && bytes[2] === 0x03 && bytes[3] === 0x04)
      return "This is a ZIP, Excel .xlsx or Word .docx file. Save it as CSV UTF-8 or plain text first.";
    var utf16 = (bytes[0] === 0xFF && bytes[1] === 0xFE) || (bytes[0] === 0xFE && bytes[1] === 0xFF);
    if (!utf16) for (var i = 0, n = Math.min(bytes.length, 8192); i < n; i++)
      if (bytes[i] === 0) return "Looks like a binary file (or UTF-16 text without a byte-order mark), so it was not changed.";
    return null;
  }

  // One file. lib: { fix: ArabicFix, pdf: ArabicPdfFix }. opts: { mode: "garbled" | "pdf", order: "auto" | ... }
  function fixOne(lib, name, bytes, opts) {
    opts = opts || {};
    var err = sniff(bytes);
    if (err) return { status: "error", note: err };
    if (bytes.length > MAX_FILE_BYTES) return { status: "error", note: "Larger than " + fmt(MAX_FILE_BYTES / 1048576) + " MB: split it and try again." };
    var d = lib.fix.decodeBytes(bytes, "auto"), readAs = ENC_LABEL[d.encoding] || d.encoding;
    var wasUtf8Bom = d.encoding === "utf-8" && d.bom;
    if (opts.mode === "pdf") {
      var r = lib.pdf.fixPdfText(d.text, { order: opts.order || "auto" }), notes = [];
      notes.push((r.auto ? "detected: " : "chosen: ") + ORDER_LABEL[r.order]);
      if (r.marks) notes.push(fmt(r.marks) + " direction marks removed");
      if (r.lamAlefSuspect) notes.push("check words like السالم / خالل (لا may be copied as ال)");
      // repairs = lines that changed (the fix keeps every line break, so lines pair up one to one)
      var a = d.text.split(/\r\n|\r|\n/), b = r.text.split(/\r\n|\r|\n/), lines = 0;
      for (var i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) lines++;
      return { status: r.changed ? "fixed" : (wasUtf8Bom ? "no repair needed" : "re-saved as UTF-8"),
        text: r.text, bytes: lib.fix.encodeUtf8Bom(r.text), readAs: readAs,
        repairs: lines, guessed: 0, lost: false, note: notes.join("; ") };
    }
    var f = lib.fix.fixText(d.text), note = [];
    if (f.changed) note.push(f.modes.length + " kind" + (f.modes.length === 1 ? "" : "s") + " of garbling");
    if (f.guessed) note.push(fmt(f.guessed) + " missing letters filled in as ف or ہ: check them");
    if (f.lost) note.push("some characters were already lost (??? or \ufffd): export the original again as UTF-8");
    return { status: f.changed ? "fixed" : (wasUtf8Bom ? "no repair needed" : "re-saved as UTF-8"),
      text: f.text, bytes: lib.fix.encodeUtf8Bom(f.text), readAs: readAs,
      repairs: f.changed, guessed: f.guessed, lost: !!f.lost, note: note.join("; ") };
  }

  // files: [{ name, bytes: Uint8Array }] → { entries: [{ name, data }], rows, counts, total, limited }
  function runBatch(lib, files, opts) {
    opts = opts || {};
    var limit = opts.limit || FREE_LIMIT, used = {}, entries = [], rows = [], total = 0, limited = false;
    var counts = { fixed: 0, same: 0, error: 0, skipped: 0 };
    used[REPORT_NAME] = true;
    files.forEach(function (file, i) {
      var row = { file: String(file.name == null ? "" : file.name), output: "", status: "", readAs: "", repairs: "", guessed: "", lost: "", note: "" };
      if (i >= limit) {
        limited = true; counts.skipped++;
        row.status = "not processed";
        row.note = limit === PRO_LIMIT ? "Pro fixes up to " + fmt(PRO_LIMIT) + " files per batch: run the rest as a new batch."
          : "The free version fixes " + FREE_LIMIT + " files per batch (Sanadium Pro: " + fmt(PRO_LIMIT) + "). Each file also works one at a time in card 2 or 3.";
        rows.push(row); return;
      }
      if (total + file.bytes.length > MAX_TOTAL_BYTES) {
        counts.skipped++; row.status = "not processed"; row.note = "Over " + fmt(MAX_TOTAL_BYTES / 1048576) + " MB in one batch: run it as a new batch.";
        rows.push(row); return;
      }
      total += file.bytes.length;
      var r = fixOne(lib, file.name, file.bytes, opts);
      row.status = r.status; row.note = r.note || "";
      if (r.status === "error") { counts.error++; rows.push(row); return; }
      if (r.status === "fixed") counts.fixed++; else counts.same++;
      row.output = uniqueName(outName(file.name), used);
      row.readAs = r.readAs; row.repairs = String(r.repairs); row.guessed = String(r.guessed); row.lost = r.lost ? "yes" : "no";
      entries.push({ name: row.output, data: r.bytes });
      rows.push(row);
    });
    return { entries: entries, rows: rows, counts: counts, total: files.length, limited: limited };
  }

  // The report that goes into the ZIP: UTF-8 BOM + CRLF for Excel; file names that look like formulas are guarded.
  function reportCsv(csv, rows) {
    var head = ["file", "output_file", "status", "read_as", "repairs", "letters_guessed", "lost_characters", "note"];
    return csv.writeCsv([head].concat(rows.map(function (r) {
      return [csv.guard(r.file), csv.guard(r.output), r.status, r.readAs, r.repairs, r.guessed, r.lost, csv.guard(r.note)];
    })), ",");
  }

  function build(lib, csv, zipLib, files, opts) {
    var res = runBatch(lib, files, opts);
    var all = res.entries.concat([{ name: REPORT_NAME, data: new TextEncoder().encode(reportCsv(csv, res.rows)) }]);
    res.zip = zipLib.zip(all, opts && opts.date);
    return res;
  }

  var api = { FREE_LIMIT: FREE_LIMIT, PRO_LIMIT: PRO_LIMIT, MAX_FILE_BYTES: MAX_FILE_BYTES, MAX_TOTAL_BYTES: MAX_TOTAL_BYTES,
    REPORT_NAME: REPORT_NAME, safeName: safeName, outName: outName, uniqueName: uniqueName, sniff: sniff,
    fixOne: fixOne, runBatch: runBatch, reportCsv: reportCsv, build: build };
  if (typeof module === "object" && module.exports) { module.exports = api; return; }
  root.ArabicFixBatch = api;

  // ---------- page ----------
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function isPro() { return !!(root.Pele360Pro && root.Pele360Pro.isPro()); }
  function init() {
    if (!$("batchFiles")) return;
    var picked = [];
    function limitText() {
      $("batchLimit").textContent = isPro() ? "Pro is on: up to " + fmt(PRO_LIMIT) + " files per batch."
        : "Free: " + FREE_LIMIT + " files per batch. Sanadium Pro: up to " + fmt(PRO_LIMIT) + ". One file at a time in cards 2 and 3 is always free.";
    }
    function syncOrder() { $("batchOrderWrap").hidden = $("batchMode").value !== "pdf"; }
    $("batchFiles").addEventListener("change", function () {
      picked = Array.prototype.slice.call(this.files || []);
      $("batchGo").disabled = !picked.length;
      $("batchOut").innerHTML = picked.length ? "<p class='muted'>" + fmt(picked.length) + " file" + (picked.length === 1 ? "" : "s") + " chosen.</p>" : "";
    });
    $("batchMode").addEventListener("change", syncOrder);
    $("batchGo").addEventListener("click", function () {
      if (!picked.length) return;
      var btn = this; btn.disabled = true;
      $("batchOut").innerHTML = "<p class='muted'>Working…</p>";
      var limit = isPro() ? PRO_LIMIT : FREE_LIMIT;
      // Read only the files that will be processed.
      Promise.all(picked.map(function (f, i) {
        return i < limit ? f.arrayBuffer().then(function (b) { return { name: f.name, bytes: new Uint8Array(b) }; }, function () { return { name: f.name, bytes: new Uint8Array(0) }; })
          : Promise.resolve({ name: f.name, bytes: new Uint8Array(0) });
      })).then(function (files) {
        var res;
        try { res = build({ fix: root.ArabicFix, pdf: root.ArabicPdfFix }, root.Pele360Csv, root.Pele360Zip, files,
          { mode: $("batchMode").value, order: $("batchOrder").value, limit: limit }); }
        catch (e) { $("batchOut").innerHTML = "<p class='fx-warn'>" + esc(e.message || e) + "</p>"; btn.disabled = false; return; }
        var a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([res.zip], { type: "application/zip" }));
        a.download = "arabic-fixed-files.zip"; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
        var c = res.counts, h = "<p><b>" + fmt(res.entries.length) + " file" + (res.entries.length === 1 ? "" : "s") + " in arabic-fixed-files.zip</b> · " +
          fmt(c.fixed) + " repaired · " + fmt(c.same) + " re-saved without repairs" + (c.error ? " · " + fmt(c.error) + " could not be read" : "") +
          (c.skipped ? " · " + fmt(c.skipped) + " not processed" : "") + ". fix-report.csv in the ZIP lists every file.</p>";
        if (res.limited) h += "<p class='pro-bad'>" + esc(isPro() ? "Pro fixes up to " + fmt(PRO_LIMIT) + " files per batch. Run the rest as a new batch."
          : "The free version fixes " + FREE_LIMIT + " files per batch. Sanadium Pro fixes up to " + fmt(PRO_LIMIT) + " (see below), or fix the others one at a time in card 2 or 3.") + "</p>";
        h += "<div class='tablewrap'><table><thead><tr><th>File</th><th>Result</th><th>Notes</th></tr></thead><tbody>" +
          res.rows.slice(0, 50).map(function (r) {
            return "<tr><td dir='auto'>" + esc(r.file) + "</td><td>" + esc(r.status) + (r.readAs ? " <span class='muted'>(read as " + esc(r.readAs) + ")</span>" : "") +
              "</td><td dir='auto'>" + esc(r.note) + "</td></tr>";
          }).join("") + "</tbody></table></div>" + (res.rows.length > 50 ? "<p class='muted'>First 50 of " + fmt(res.rows.length) + " shown; the report has all.</p>" : "");
        $("batchOut").innerHTML = h;
        btn.disabled = false;
      });
    });
    syncOrder(); limitText();
    if (root.Pele360Pro) {
      root.Pele360Pro.mount($("batchPro"), { feature: "Pro here: fix up to " + fmt(PRO_LIMIT) + " files in one go instead of " + FREE_LIMIT + "." });
      root.Pele360Pro.onChange(limitText);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})(typeof self !== "undefined" ? self : this);
