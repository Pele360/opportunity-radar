// Page logic for the free "Fix garbled Arabic text" tool. All work happens in the browser.
(function () {
  "use strict";
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function n(x) { return x.toLocaleString("en-US"); }
  var LABEL = {};
  window.ArabicFix.MODES.forEach(function (m) { LABEL[m.id] = m.label; });

  function summary(f) {
    var parts = [];
    if (f.changed) parts.push(n(f.changed) + " garbled stretch" + (f.changed === 1 ? "" : "es") + " repaired (" +
      f.modes.map(function (m) { return esc(LABEL[m]); }).join("; ") + ")");
    var html = parts.length ? "<p class='muted'>" + parts.join(" · ") + "</p>" : "";
    if (f.guessed) html += "<p class='fx-warn'>" + n(f.guessed) + " letter" + (f.guessed === 1 ? " was" : "s were") +
      " missing (an invisible character had been deleted) and filled in as <span class='ar' lang='ar'>ف</span> or <span class='ar' lang='ar'>ہ</span>, the likeliest letters. Check " + (f.guessed === 1 ? "it" : "them") + ".</p>";
    if (f.lost) html += "<p class='fx-warn'>Some characters were already destroyed before you got this text (question marks or �). They cannot be recovered here: go back to the original file or export it again as UTF-8.</p>";
    return html;
  }

  var result = "";
  function run() {
    var src = $("src").value;
    if (!src.trim()) { result = ""; $("out").innerHTML = "<p class='muted'>Paste some text above.</p>"; return; }
    var f = window.ArabicFix.fixText(src);
    result = f.text;
    $("out").innerHTML = "<div class='fx-label'>Result · النتيجة</div><div class='fx-out' dir='auto' id='outText'>" + esc(f.text) + "</div>" +
      (f.changed ? summary(f) : (f.lost ? summary(f) : "<p class='muted'>Nothing to repair: no garbled Arabic found. If the text still looks wrong, open the original file in step 2.</p>"));
  }

  var fileName = "", fileBytes = null, fixed = null;
  // Trusted, fixed HTML (not user data).
  var NOTE = {
    "utf8-bom": "Saved as UTF-8 with BOM (Excel can already read this encoding).",
    "utf8-nobom": "Saved as UTF-8 without BOM. Excel on Windows guesses the local code page for such files, which turns Arabic into <bdi lang='ar'>ط§ظ„</bdi>. The download adds the BOM.",
    "1256": "Saved as Windows-1256 (Arabic Windows / ANSI). It only opens correctly on PCs set to Arabic. The download is UTF-8, which opens everywhere.",
    "utf16": "Saved as UTF-16 (Unicode text). The download is UTF-8 with BOM.",
    "forced": "Read with the encoding you chose."
  };
  function showFile() {
    if (!fileBytes) return;
    fixed = window.ArabicFix.fixFile(fileBytes, $("enc").value);
    var lines = fixed.text.replace(/(\r\n|\r|\n)$/, "").split(/\r\n|\r|\n/), preview = lines.slice(0, 20).join("\n");
    if (preview.length > 4000) preview = preview.slice(0, 4000) + "…";
    $("fileOut").innerHTML = "<p><b>" + esc(fileName) + "</b> · " + n(fileBytes.length) + " bytes · " + n(lines.length) + " lines</p>" +
      "<p>" + (NOTE[fixed.note] || "") + "</p>" + summary(fixed.fix) +
      "<div class='fx-label'>Preview, first " + Math.min(20, lines.length) + " lines · معاينة</div><div class='fx-pre' dir='auto'>" + esc(preview) + "</div>";
    $("dlFile").disabled = false;
  }
  function download(bytes, name) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([bytes], { type: "text/plain;charset=utf-8" }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  // Card 3: Arabic copied from a PDF.
  var ORDER = { letters: "letters of each line were backwards", words: "words of each line were backwards", keep: "reading order was already right" };
  var pdfResult = "";
  function runPdf() {
    var src = $("pdfSrc").value, want = $("pdfOrder").value;
    if (!src.trim()) { pdfResult = ""; $("pdfOut").innerHTML = "<p class='muted'>Paste some text above.</p>"; return; }
    var r = window.ArabicPdfFix.fixPdfText(src, { order: want });
    pdfResult = r.text;
    var notes = [];
    notes.push((r.auto ? "Detected: " : "You chose: ") + ORDER[r.order]);
    if (r.forms) notes.push(n(r.forms) + " letter-shape character" + (r.forms === 1 ? "" : "s") + " turned into normal letters");
    if (r.marks) notes.push(n(r.marks) + " invisible direction mark" + (r.marks === 1 ? "" : "s") + " removed");
    if (r.lamAlef) notes.push(n(r.lamAlef) + " <span class='ar' lang='ar'>لا</span> put back the right way round");
    var html = "<div class='fx-label'>Result · النتيجة</div><div class='fx-out' dir='rtl' id='pdfText'>" + esc(r.text) + "</div>" +
      "<p class='muted'>" + (r.changed ? notes.join(" · ") : "Nothing to fix: this already reads as normal Arabic.") + "</p>";
    if (r.auto && r.order === "keep" && !r.forms && !r.marks && /[\u0600-\u06ff]/.test(src))
      html += "<p class='muted'>Still reads backwards? Choose <i>Letters of each line are backwards</i> above: a short line can look right either way.</p>";
    if (r.lamAlefSuspect) html += "<p class='fx-warn'>This PDF seems to copy <span class='ar' lang='ar'>لا</span> as <span class='ar' lang='ar'>ال</span>. Words such as <span class='ar' lang='ar'>السالم</span> (<span class='ar' lang='ar'>السلام</span>) or <span class='ar' lang='ar'>خالل</span> (<span class='ar' lang='ar'>خلال</span>) can be real words, so they were left as they are: check them.</p>";
    $("pdfOut").innerHTML = html;
  }

  function init() {
    $("pdfSrc").addEventListener("input", runPdf);
    $("pdfOrder").addEventListener("change", runPdf);
    $("copyPdf").addEventListener("click", function () {
      var btn = this;
      (navigator.clipboard ? navigator.clipboard.writeText(pdfResult) : Promise.reject()).then(
        function () { btn.textContent = "Copied"; setTimeout(function () { btn.textContent = "Copy result"; }, 1500); },
        function () { btn.textContent = "Select and copy by hand"; });
    });
    $("dlPdf").addEventListener("click", function () { download(window.ArabicFix.encodeUtf8Bom(pdfResult + "\n"), "arabic-from-pdf-fixed.txt"); });
    runPdf();
    $("src").addEventListener("input", run);
    $("copyOut").addEventListener("click", function () {
      var btn = this;
      (navigator.clipboard ? navigator.clipboard.writeText(result) : Promise.reject()).then(
        function () { btn.textContent = "Copied"; setTimeout(function () { btn.textContent = "Copy result"; }, 1500); },
        function () { btn.textContent = "Select and copy by hand"; });
    });
    $("dlOut").addEventListener("click", function () { download(window.ArabicFix.encodeUtf8Bom(result + "\n"), "arabic-text-fixed.txt"); });
    $("file").addEventListener("change", function () {
      var f = this.files && this.files[0];
      if (!f) return;
      fileName = f.name;
      f.arrayBuffer().then(function (buf) { fileBytes = new Uint8Array(buf); showFile(); },
        function () { $("fileOut").innerHTML = "<p class='fx-warn'>Could not read that file.</p>"; });
    });
    $("enc").addEventListener("change", showFile);
    $("dlFile").addEventListener("click", function () {
      if (!fixed) return;
      var m = /^(.*?)(\.[^.]*)?$/.exec(fileName);
      download(fixed.bytes, (m[1] || "file") + "-utf8" + (m[2] || ".csv"));
    });
    run();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
