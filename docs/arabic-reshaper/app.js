// Page wiring for docs/arabic-reshaper/ (logic in shape.js, which uses ../fix-arabic-text/pdf.js).
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); }, R = window.ArabicReshaper, result = "";
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function run() {
    var src = $("src").value;
    if (!src.trim()) { result = ""; $("out").innerHTML = "<p class='muted'>Type or paste Arabic above.</p>"; return; }
    var r = R.convert(src, { reverse: $("mode").value !== "shapes", wrap: $("wrap").value });
    result = r.text;
    $("out").innerHTML =
      "<div class='fx-label'>Copy this into your app · انسخ هذا إلى برنامجك</div>" +
      "<textarea id='res' class='rs-res' readonly spellcheck='false'>" + esc(r.text) + "</textarea>" +
      "<div class='fx-label'>How an app that draws letters left to right will show it · كيف سيظهر في البرنامج</div>" +
      "<div class='fx-out rs-app' dir='ltr'>" + esc(r.text) + "</div>" +
      "<p class='muted'>" + r.arabicLines + " right-to-left line" + (r.arabicLines === 1 ? "" : "s") + " converted · " +
      r.shaped + " joined letter shapes" + (r.lines > r.arabicLines ? " · lines with no Arabic or Hebrew left as they were" : "") + "</p>";
  }
  function download() {
    var blob = new Blob([result + "\n"], { type: "text/plain;charset=utf-8" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "arabic-for-app.txt"; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  document.addEventListener("DOMContentLoaded", function () {
    ["src", "mode", "wrap"].forEach(function (id) { $(id).addEventListener("input", run); $(id).addEventListener("change", run); });
    $("copy").addEventListener("click", function () {
      var done = function () { $("copy").textContent = "Copied ✓"; setTimeout(function () { $("copy").textContent = "Copy result"; }, 1500); };
      if (navigator.clipboard) navigator.clipboard.writeText(result).then(done, function () { $("res").select(); document.execCommand("copy"); done(); });
      else { $("res").select(); document.execCommand("copy"); done(); }
    });
    $("dl").addEventListener("click", download);
    run();
  });
})();
