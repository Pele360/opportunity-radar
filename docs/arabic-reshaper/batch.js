// Card 2 of the free Arabic Reshaper page: reshape many subtitle (.srt, .vtt) or text (.txt) files at once and
// download one ZIP (reshaped copies as UTF-8 with BOM + reshape-report.csv). Free: 3 files per batch; Sanadium
// Pro: 500. Every Arabic line gets exactly what card 1 gives for that line (same convert()), so card 1 stays
// free and unlimited. Lines without Arabic (subtitle numbers, timings, WEBVTT headers, English) are copied
// unchanged, and line endings (CRLF / LF) are kept. Runs on the visitor's device; nothing is uploaded.
// Pure parts are tested in Node: node tools/arabic-reshaper/batch-test.mjs
(function (root) {
  "use strict";
  var FREE_LIMIT = 3, PRO_LIMIT = 500;
  var MAX_FILE_BYTES = 20 * 1024 * 1024, MAX_TOTAL_BYTES = 300 * 1024 * 1024;
  var REPORT_NAME = "reshape-report.csv";
  var ENC_LABEL = { "utf-8": "UTF-8", "utf-16le": "UTF-16 LE", "utf-16be": "UTF-16 BE", "windows-1256": "Windows-1256 (Arabic Windows)",
    "windows-1255": "Windows-1255 (Hebrew Windows)" };
  var SUBTITLE = { srt: true, vtt: true };
  var REFUSE = {
    ass: "ASS/SSA subtitle files keep their text inside formatting fields: export the subtitles as .srt and reshape that.",
    ssa: "ASS/SSA subtitle files keep their text inside formatting fields: export the subtitles as .srt and reshape that.",
    csv: "Reshaping a whole CSV line would reverse its columns too. Paste the cell text into card 1 instead.",
    tsv: "Reshaping a whole TSV line would reverse its columns too. Paste the cell text into card 1 instead."
  };

  function fmt(n) { return Number(n).toLocaleString("en-US"); }
  function ext(name) { var m = /\.([^.\\/]+)$/.exec(String(name || "")); return m ? m[1].toLowerCase() : ""; }

  // "talk.srt" → "talk-reshaped.srt"; a name without an extension gets ".txt". names: ArabicFixBatch (safeName).
  function outName(names, name) {
    var s = names.safeName(name), m = /^(.*?)(\.[^.]+)?$/.exec(s);
    return (m[1] || "file") + "-reshaped" + (m[2] || ".txt");
  }

  // Subtitle formatting inside an Arabic line: a reversed line would turn <i> into >i< and break it, so
  // tags are taken out; position tags like {\an8} at the very start are kept in front (players read them there).
  function splitTags(line) {
    var lead = /^(?:\{\\[^}\n]*\})+/.exec(line), prefix = lead ? lead[0] : "", rest = line.slice(prefix.length), removed = 0;
    rest = rest.replace(/<\/?[A-Za-z][^<>\n]{0,200}>|\{\\[^}\n]*\}/g, function () { removed++; return ""; });
    return { prefix: prefix, text: rest, removed: removed };
  }

  // One text. R: ArabicReshaper. opts: { reverse, wrap, subtitle } → { text, arabicLines, shaped, tagsRemoved }
  function reshapeText(R, text, opts) {
    opts = opts || {};
    var eol = /\r\n/.test(text) ? "\r\n" : /\r/.test(text) ? "\r" : "\n";
    var out = [], arabicLines = 0, shaped = 0, tagsRemoved = 0;
    String(text).split(/\r\n|\r|\n/).forEach(function (line) {
      if (!R.hasArabic(line)) { out.push(line); return; }
      var prefix = "";
      if (opts.subtitle) { var t = splitTags(line); prefix = t.prefix; line = t.text; tagsRemoved += t.removed; }
      var r = R.convert(line, { reverse: opts.reverse !== false, wrap: opts.wrap });
      arabicLines += r.arabicLines; shaped += r.shaped;
      r.text.split("\n").forEach(function (part, i) { out.push((i === 0 ? prefix : "") + part); });
    });
    return { text: out.join(eol), arabicLines: arabicLines, shaped: shaped, tagsRemoved: tagsRemoved };
  }

  // Old files without a byte-order mark that are not valid UTF-8 are either Arabic Windows-1256 or Hebrew
  // Windows-1255. Both are read, and each word (a run of non-ASCII characters) is checked against the script:
  // in the wrong code page most words come out as Latin accents, stray vowel points or unknown bytes. The
  // code page with more well-formed words wins; a tie stays Windows-1256 (as before). Tests:
  // tools/arabic-reshaper/legacy-test.mjs (files written by Python's cp1255/cp1256 codecs).
  var HEB_WORD = /^[\u05D0-\u05EA][\u05B0-\u05C7\u05D0-\u05EA\u05F3\u05F4"'\u2019-]*$/;
  var ARB_WORD = /^[\u0621-\u063A\u0641-\u064A\u066E-\u06D3\u06D5][\u0610-\u061A\u0621-\u063A\u0640-\u065F\u0670-\u06D3\u06D5\u200C\u200D]*$/;
  var ARB_STRICT = { test: function (w) { return ARB_WORD.test(w) && !/[\u0629\u0649][\u0610-\u061A\u0640\u064B-\u065F\u0670]*[\u0621-\u063A\u0641-\u064A\u066E-\u06D3\u06D5]/.test(w); } };
  function goodWords(text, re) {
    var n = 0, words = String(text).match(/[^\s\x00-\x7F\u060C\u061B\u061F\u00AB\u00BB\u2013\u2014\u2026]+/g) || [];
    for (var i = 0; i < words.length; i++) if (re.test(words[i])) n++;
    return n;
  }
  function decodeLegacy(fix, bytes) {
    var d = fix.decodeBytes(bytes, "auto");
    if (d.encoding !== "windows-1256") return d;
    var heb;
    try { heb = new TextDecoder("windows-1255").decode(bytes); } catch (e) { return d; }
    var h = goodWords(heb, HEB_WORD), a = goodWords(d.text, ARB_WORD);
    // a tie (e.g. a file holding only לו, which Windows-1256 reads as the Arabic-looking «ىه») is settled by
    // Arabic spelling: ى and ة end a word, so a word with either one before another letter is not counted
    if (h > a || (h && h === a && goodWords(d.text, ARB_STRICT) < a)) return { text: heb, encoding: "windows-1255", bom: false, note: "1255" };
    return d;
  }

  // One file. lib: { R: ArabicReshaper, fix: ArabicFix (decode/encode), names: ArabicFixBatch (names, sniff) }
  function reshapeOne(lib, name, bytes, opts) {
    opts = opts || {};
    var e = ext(name);
    if (REFUSE[e]) return { status: "error", note: REFUSE[e] };
    var err = lib.names.sniff(bytes);
    if (err) return { status: "error", note: err };
    if (bytes.length > MAX_FILE_BYTES) return { status: "error", note: "Larger than " + fmt(MAX_FILE_BYTES / 1048576) + " MB: split it and try again." };
    var d = decodeLegacy(lib.fix, bytes);
    var r = reshapeText(lib.R, d.text, { reverse: opts.reverse, wrap: opts.wrap, subtitle: !!SUBTITLE[e] });
    var note = [];
    if (r.tagsRemoved) note.push(fmt(r.tagsRemoved) + " formatting tag" + (r.tagsRemoved === 1 ? "" : "s") + " (like <i>) taken out of right-to-left lines");
    if (d.encoding !== "utf-8") note.push("read as " + (ENC_LABEL[d.encoding] || d.encoding) + ", saved as UTF-8");
    return { status: r.arabicLines ? "reshaped" : "no right-to-left text found", text: r.text, bytes: lib.fix.encodeUtf8Bom(r.text),
      readAs: ENC_LABEL[d.encoding] || d.encoding, arabicLines: r.arabicLines, shaped: r.shaped, tagsRemoved: r.tagsRemoved,
      note: note.join("; ") };
  }

  // files: [{ name, bytes: Uint8Array }] → { entries: [{ name, data }], rows, counts, total, limited }
  function runBatch(lib, files, opts) {
    opts = opts || {};
    var limit = opts.limit || FREE_LIMIT, used = {}, entries = [], rows = [], total = 0, limited = false;
    var counts = { reshaped: 0, same: 0, error: 0, skipped: 0 };
    used[REPORT_NAME] = true;
    files.forEach(function (file, i) {
      var row = { file: String(file.name == null ? "" : file.name), output: "", status: "", readAs: "", arabicLines: "", shaped: "", tags: "", note: "" };
      if (i >= limit) {
        limited = true; counts.skipped++; row.status = "not processed";
        row.note = limit === PRO_LIMIT ? "Pro reshapes up to " + fmt(PRO_LIMIT) + " files per batch: run the rest as a new batch."
          : "The free version reshapes " + FREE_LIMIT + " files per batch (Sanadium Pro: " + fmt(PRO_LIMIT) + "). Card 1 is always free for pasted text.";
        rows.push(row); return;
      }
      if (total + file.bytes.length > MAX_TOTAL_BYTES) {
        counts.skipped++; row.status = "not processed"; row.note = "Over " + fmt(MAX_TOTAL_BYTES / 1048576) + " MB in one batch: run it as a new batch.";
        rows.push(row); return;
      }
      total += file.bytes.length;
      var r = reshapeOne(lib, file.name, file.bytes, opts);
      row.status = r.status; row.note = r.note || "";
      if (r.status === "error") { counts.error++; rows.push(row); return; }
      if (r.status === "reshaped") counts.reshaped++; else counts.same++;
      row.output = lib.names.uniqueName(outName(lib.names, file.name), used);
      row.readAs = r.readAs; row.arabicLines = String(r.arabicLines); row.shaped = String(r.shaped); row.tags = String(r.tagsRemoved);
      entries.push({ name: row.output, data: r.bytes });
      rows.push(row);
    });
    return { entries: entries, rows: rows, counts: counts, total: files.length, limited: limited };
  }

  function reportCsv(csv, rows) {
    var head = ["file", "output_file", "status", "read_as", "arabic_lines", "letter_shapes", "tags_removed", "note"];
    return csv.writeCsv([head].concat(rows.map(function (r) {
      return [csv.guard(r.file), csv.guard(r.output), r.status, r.readAs, r.arabicLines, r.shaped, r.tags, csv.guard(r.note)];
    })), ",");
  }

  function build(lib, csv, zipLib, files, opts) {
    var res = runBatch(lib, files, opts);
    var all = res.entries.concat([{ name: REPORT_NAME, data: new TextEncoder().encode(reportCsv(csv, res.rows)) }]);
    res.zip = zipLib.zip(all, opts && opts.date);
    return res;
  }

  var api = { FREE_LIMIT: FREE_LIMIT, PRO_LIMIT: PRO_LIMIT, MAX_FILE_BYTES: MAX_FILE_BYTES, MAX_TOTAL_BYTES: MAX_TOTAL_BYTES,
    REPORT_NAME: REPORT_NAME, outName: outName, decodeLegacy: decodeLegacy, goodWords: goodWords, splitTags: splitTags, reshapeText: reshapeText, reshapeOne: reshapeOne,
    runBatch: runBatch, reportCsv: reportCsv, build: build };
  if (typeof module === "object" && module.exports) { module.exports = api; return; }
  root.ArabicReshapeBatch = api;

  // ---------- page ----------
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function isPro() { return !!(root.Pele360Pro && root.Pele360Pro.isPro()); }
  function init() {
    if (!$("rsFiles")) return;
    var picked = [];
    function limitText() {
      $("rsLimit").textContent = isPro() ? "Pro is on: up to " + fmt(PRO_LIMIT) + " files per batch."
        : "Free: " + FREE_LIMIT + " files per batch. Sanadium Pro: up to " + fmt(PRO_LIMIT) + ". Pasting text in card 1 is always free.";
    }
    $("rsFiles").addEventListener("change", function () {
      picked = Array.prototype.slice.call(this.files || []);
      $("rsGo").disabled = !picked.length;
      $("rsOut").innerHTML = picked.length ? "<p class='muted'>" + fmt(picked.length) + " file" + (picked.length === 1 ? "" : "s") + " chosen.</p>" : "";
    });
    $("rsGo").addEventListener("click", function () {
      if (!picked.length) return;
      var btn = this; btn.disabled = true;
      $("rsOut").innerHTML = "<p class='muted'>Working…</p>";
      var limit = isPro() ? PRO_LIMIT : FREE_LIMIT;
      Promise.all(picked.map(function (f, i) {
        return i < limit ? f.arrayBuffer().then(function (b) { return { name: f.name, bytes: new Uint8Array(b) }; }, function () { return { name: f.name, bytes: new Uint8Array(0) }; })
          : Promise.resolve({ name: f.name, bytes: new Uint8Array(0) });
      })).then(function (files) {
        var res;
        try {
          res = build({ R: root.ArabicReshaper, fix: root.ArabicFix, names: root.ArabicFixBatch }, root.Pele360Csv, root.Pele360Zip, files,
            { reverse: $("mode").value !== "shapes", wrap: $("wrap").value, limit: limit });
        } catch (e) { $("rsOut").innerHTML = "<p class='pro-bad'>" + esc(e.message || e) + "</p>"; btn.disabled = false; return; }
        var a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([res.zip], { type: "application/zip" }));
        a.download = "arabic-reshaped-files.zip"; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
        var c = res.counts, h = "<p><b>" + fmt(res.entries.length) + " file" + (res.entries.length === 1 ? "" : "s") + " in arabic-reshaped-files.zip</b> · " +
          fmt(c.reshaped) + " reshaped" + (c.same ? " · " + fmt(c.same) + " had no Arabic" : "") + (c.error ? " · " + fmt(c.error) + " not reshaped" : "") +
          (c.skipped ? " · " + fmt(c.skipped) + " not processed" : "") + ". " + REPORT_NAME + " in the ZIP lists every file.</p>";
        if (res.limited) h += "<p class='pro-bad'>" + esc(isPro() ? "Pro reshapes up to " + fmt(PRO_LIMIT) + " files per batch. Run the rest as a new batch."
          : "The free version reshapes " + FREE_LIMIT + " files per batch. Sanadium Pro reshapes up to " + fmt(PRO_LIMIT) + " (see below).") + "</p>";
        h += "<div class='tablewrap'><table><thead><tr><th>File</th><th>Result</th><th>Notes</th></tr></thead><tbody>" +
          res.rows.slice(0, 50).map(function (r) {
            return "<tr><td dir='auto'>" + esc(r.file) + "</td><td>" + esc(r.status) + (+r.arabicLines ? " <span class='muted'>(" + esc(r.arabicLines) + " right-to-left line" + (r.arabicLines === "1" ? "" : "s") + ")</span>" : "") +
              "</td><td dir='auto'>" + esc(r.note) + "</td></tr>";
          }).join("") + "</tbody></table></div>" + (res.rows.length > 50 ? "<p class='muted'>First 50 of " + fmt(res.rows.length) + " shown; the report has all.</p>" : "");
        $("rsOut").innerHTML = h;
        btn.disabled = false;
      });
    });
    limitText();
    if (root.Pele360Pro) {
      root.Pele360Pro.mount($("rsPro"), { feature: "Pro here: reshape up to " + fmt(PRO_LIMIT) + " subtitle or text files in one go instead of " + FREE_LIMIT + "." });
      root.Pele360Pro.onChange(limitText);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})(typeof self !== "undefined" ? self : this);
