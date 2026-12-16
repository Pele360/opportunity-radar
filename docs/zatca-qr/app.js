// UI for the free ZATCA QR checker & generator. All work happens in the browser: nothing is sent anywhere.
// Logic: zatca.js (tested against the Apify Actor's Python code). QR drawing: qrcode.js (MIT).
// QR photo reading: jsQR.js (Apache-2.0), loaded only when a visitor picks an image.
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var LABELS = {
    sellerName: ["Seller name", "اسم البائع"],
    vatNumber: ["VAT registration number", "الرقم الضريبي"],
    timestamp: ["Invoice date and time", "تاريخ ووقت الفاتورة"],
    invoiceTotal: ["Invoice total incl. VAT", "إجمالي الفاتورة شامل الضريبة"],
    vatTotal: ["VAT total", "إجمالي ضريبة القيمة المضافة"],
    invoiceHash: ["Invoice XML hash", "بصمة (تجزئة) الفاتورة"],
    signature: ["Invoice signature (ECDSA)", "التوقيع الرقمي للفاتورة"],
    publicKey: ["Public key", "المفتاح العام"],
    certificateSignature: ["ZATCA's signature on the key", "توقيع الهيئة على الشهادة"]
  };
  var ORDER = ["sellerName", "vatNumber", "timestamp", "invoiceTotal", "vatTotal", "invoiceHash", "signature", "publicKey", "certificateSignature"];

  function riyadh(ts) { // "2026-12-15T14:30:00Z" → "2026-12-15 17:30 Riyadh time (UTC+3)"
    try {
      var t = Zatca.parseTimestamp(ts);
      if (!t.hasTz) return "";
      var d = new Date(t.ms + 3 * 3600000).toISOString();
      return d.slice(0, 10) + " " + d.slice(11, 16) + " Riyadh time (UTC+3)";
    } catch (e) { return ""; }
  }

  function status(ok, text) {
    return "<p class='zq-status " + (ok ? "zq-ok" : "zq-bad") + "'>" + text + "</p>";
  }
  function warnList(ws) {
    if (!ws.length) return "";
    return "<ul class='zq-warn'>" + ws.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul>";
  }

  // ---------- read / check ----------
  function check() {
    var out = $("readOut"), d;
    try { d = Zatca.decodeQr($("payload").value); }
    catch (e) {
      out.innerHTML = status(false, "Not a valid ZATCA QR payload: " + esc(e.message) + " <span class='ar' lang='ar'>· الرمز غير صالح</span>");
      return;
    }
    var rows = ORDER.filter(function (k) { return k in d.fields; }).map(function (k) {
      var v = d.fields[k], extra = k === "timestamp" ? riyadh(v) : "";
      var cls = k === "sellerName" ? " dir='auto' class='zq-name'" : "";
      var val = d.tags.indexOf(6) >= 0 && ORDER.indexOf(k) >= 5 ? "<code class='zq-long'>" + esc(v) + "</code>" : "<b" + cls + ">" + esc(v) + "</b>";
      return "<tr><td>" + (ORDER.indexOf(k) + 1) + "</td><td>" + LABELS[k][0] + "<br><span class='ar' lang='ar'>" + LABELS[k][1] + "</span></td><td>" + val +
        (extra ? "<br><span class='muted'>= " + esc(extra) + "</span>" : "") + "</td></tr>";
    }).join("");
    var head = "Phase " + d.phase + " QR (tags " + d.tags.join(", ") + ") · " +
      (d.warnings.length ? d.warnings.length + " thing" + (d.warnings.length > 1 ? "s" : "") + " to check" : "no problems found");
    out.innerHTML = status(!d.warnings.length, esc(head)) + warnList(d.warnings) +
      "<div class='tablewrap'><table><thead><tr><th>Tag</th><th>Field</th><th>Value</th></tr></thead><tbody>" + rows + "</tbody></table></div>" +
      (d.phase === 2 ? "<p class='muted'>Tags 6-9 are shown as Base64. This page reads them but does not verify the signature; that needs the signed invoice XML and ZATCA's certificate chain.</p>" : "");
  }

  // ---------- generate ----------
  var lastPayload = "", lastQr = null;
  function generate() {
    var out = $("genOut"), f;
    var inv = { sellerName: $("gSeller").value, vatNumber: $("gVat").value, timestamp: $("gTime").value,
      invoiceTotal: $("gTotal").value, vatTotal: $("gVatTotal").value };
    try { f = Zatca.normalizeInvoice(inv, true); }
    catch (e) {
      lastPayload = ""; lastQr = null; $("genTools").hidden = true;
      out.innerHTML = status(false, "Can't make the QR yet: " + esc(e.message));
      return;
    }
    var payload = Zatca.buildQr(f), ws = Zatca.checkFields(f);
    var qr = qrcode(0, "M"); qr.addData(payload, "Byte"); qr.make();
    lastPayload = payload; lastQr = qr; $("genTools").hidden = false;
    out.innerHTML = "<div class='zq-gen'><div class='zq-qr'>" + qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true, title: "ZATCA QR code" }) + "</div><div>" +
      status(!ws.length, ws.length ? "QR made · " + ws.length + " thing" + (ws.length > 1 ? "s" : "") + " to check" : "QR made · no problems found") + warnList(ws) +
      "<div class='muted'>Base64 payload (this text is what the QR holds)</div><code class='zq-long' id='genPayload'>" + esc(payload) + "</code>" +
      "<p class='muted'>Time in the QR: <b>" + esc(f.timestamp) + "</b>" + (riyadh(f.timestamp) ? " = " + esc(riyadh(f.timestamp)) : "") + ". Amounts: " +
      esc(f.invoiceTotal) + " total, " + esc(f.vatTotal) + " VAT.</p></div></div>";
  }

  function download(name, blob) {
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function svgFile() {
    return lastQr.createSvgTag({ cellSize: 8, margin: 32, title: "ZATCA QR code" });
  }
  function pngFile(cb) {
    var n = lastQr.getModuleCount(), cell = 10, quiet = 4, size = (n + 2 * quiet) * cell;
    var c = document.createElement("canvas"); c.width = c.height = size;
    var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, size, size); g.fillStyle = "#000";
    for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (lastQr.isDark(r, k)) g.fillRect((k + quiet) * cell, (r + quiet) * cell, cell, cell);
    c.toBlob(cb, "image/png");
  }

  // ---------- read a QR from a photo / screenshot ----------
  var jsqrLoading = null;
  function loadJsQR() {
    if (window.jsQR) return Promise.resolve();
    if (!jsqrLoading) jsqrLoading = new Promise(function (ok, fail) {
      var s = document.createElement("script"); s.src = "jsQR.js"; s.onload = ok; s.onerror = fail; document.head.appendChild(s);
    });
    return jsqrLoading;
  }
  function readImage(file) {
    var note = $("imgNote");
    note.textContent = "Reading the image in your browser…";
    loadJsQR().then(function () {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var found = null;
        [1600, 1000, 600].some(function (max) {
          var k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
          var w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
          var c = document.createElement("canvas"); c.width = w; c.height = h;
          var g = c.getContext("2d"); g.drawImage(img, 0, 0, w, h);
          var res = window.jsQR(g.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "attemptBoth" });
          if (res && res.data) found = res.data;
          return !!found;
        });
        URL.revokeObjectURL(url);
        if (found) { $("payload").value = found; note.textContent = "QR found in the image. Checked below."; check(); }
        else note.textContent = "No QR code found. Try a sharper, closer crop of just the QR.";
      };
      img.onerror = function () { URL.revokeObjectURL(url); note.textContent = "That file could not be opened as an image."; };
      img.src = url;
    }, function () { note.textContent = "The QR reader could not load. Paste the payload instead."; });
  }

  function init() {
    $("checkBtn").addEventListener("click", check);
    $("payload").addEventListener("input", check);
    $("exampleBtn").addEventListener("click", function () { $("payload").value = $("payload").defaultValue; check(); });
    $("qrImage").addEventListener("change", function () { if (this.files && this.files[0]) readImage(this.files[0]); this.value = ""; });
    ["gSeller", "gVat", "gTime", "gTotal", "gVatTotal"].forEach(function (id) { $(id).addEventListener("input", generate); });
    $("nowBtn").addEventListener("click", function () {
      var d = new Date(Date.now() + 3 * 3600000).toISOString();
      $("gTime").value = d.slice(0, 19) + "+03:00"; generate();
    });
    $("vatFromTotal").addEventListener("click", function () {
      try {
        var t = BigInt(Zatca.money($("gTotal").value, "invoiceTotal").replace(".", ""));
        var q = (t * 3n) / 23n, r = (t * 3n) % 23n; if (r * 2n >= 23n) q += 1n;
        var s = q.toString().padStart(3, "0"); $("gVatTotal").value = s.slice(0, -2) + "." + s.slice(-2); generate();
      } catch (e) { generate(); }
    });
    $("copyBtn").addEventListener("click", function () {
      if (!lastPayload) return;
      var b = this;
      (navigator.clipboard ? navigator.clipboard.writeText(lastPayload) : Promise.reject()).then(
        function () { b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy payload"; }, 1500); },
        function () { var r = document.createRange(); r.selectNodeContents($("genPayload")); var s = getSelection(); s.removeAllRanges(); s.addRange(r); });
    });
    $("svgBtn").addEventListener("click", function () { if (lastQr) download("zatca-qr.svg", new Blob([svgFile()], { type: "image/svg+xml" })); });
    $("pngBtn").addEventListener("click", function () { if (lastQr) pngFile(function (b) { download("zatca-qr.png", b); }); });
    check(); generate();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
