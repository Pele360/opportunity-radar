// ZATCA e-invoicing Phase 2 "Wave 25" checker for the free browser page. Nothing is sent anywhere.
// Rule (ZATCA news, checked 19 Dec 2026): taxpayers whose revenues subject to VAT EXCEEDED SAR 187,500
// in any of 2022, 2023, 2024 or 2025 must integrate with the Fatoora platform by 1 February 2027.
// "Exceeded" means strictly above: exactly 187,500 is not in scope by revenue.
// Pure logic (parseAmount, inScope, daysLeft) is exported for Node: tools/zatca-wave-25/wave25.test.mjs
(function (root) {
  "use strict";
  var THRESHOLD = 187500;
  var YEARS = [2022, 2023, 2024, 2025];
  var DEADLINE_UTC = Date.UTC(2027, 1, 1); // 1 Feb 2027 (calendar day, Riyadh)
  var RIYADH_OFFSET_MS = 3 * 3600000;      // Saudi Arabia is UTC+3 all year (no daylight saving)
  var DIGITS = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
    "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9" };

  // "1,250,000" / "١٢٥٠٠٠" / "SAR 200,000.50" / "200000 ر.س" → number; "" → null; unreadable → NaN.
  function parseAmount(v) {
    if (v === null || v === undefined) return null;
    if (typeof v === "number") return isFinite(v) && v >= 0 ? v : NaN;
    var s = String(v).replace(/[٠-٩۰-۹]/g, function (c) { return DIGITS[c]; })
      .replace(/٫/g, ".").replace(/[,٬\s\u00a0\u202f']/g, "")
      .replace(/^(SAR|SR|ر\.?س\.?|ريال)/i, "").replace(/(SAR|SR|ر\.?س\.?|ريالا?)$/i, "");
    if (s === "") return null;
    if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
    return parseFloat(s);
  }

  // revenues: array or {2022: "...", ...}. Returns
  // { status: "empty" | "invalid" | "in" | "out", above: [years > threshold], checked: [years entered], bad: [years unreadable] }
  function inScope(revenues) {
    var vals = Array.isArray(revenues) ? revenues : YEARS.map(function (y) { return revenues ? revenues[y] : null; });
    var above = [], checked = [], bad = [];
    YEARS.forEach(function (y, i) {
      var n = parseAmount(vals[i]);
      if (n === null) return;
      if (isNaN(n)) { bad.push(y); return; }
      checked.push(y);
      if (n > THRESHOLD) above.push(y);
    });
    var status = above.length ? "in" : bad.length ? "invalid" : checked.length ? "out" : "empty";
    return { status: status, above: above, checked: checked, bad: bad };
  }

  // Whole calendar days from today's date in Riyadh to 1 Feb 2027 (0 on the deadline day, negative after).
  function daysLeft(now) {
    var ms = now instanceof Date ? now.getTime() : (typeof now === "number" ? now : Date.now());
    var r = new Date(ms + RIYADH_OFFSET_MS);
    var today = Date.UTC(r.getUTCFullYear(), r.getUTCMonth(), r.getUTCDate());
    return Math.round((DEADLINE_UTC - today) / 86400000);
  }

  var api = { THRESHOLD: THRESHOLD, YEARS: YEARS, parseAmount: parseAmount, inScope: inScope, daysLeft: daysLeft };
  if (typeof module === "object" && module.exports) { module.exports = api; return; }
  root.Wave25 = api;

  // ---------- page wiring (browser only) ----------
  if (typeof document === "undefined") return;
  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) { return n.toLocaleString("en-US"); };
  var list = function (ys, sep) { return ys.join(sep); };

  function render() {
    var r = inScope(YEARS.map(function (y) { return $("rev" + y).value; }));
    var out = $("result"), html;
    if (r.status === "empty") {
      html = "<p class='w-status'>Enter your VAT-subject revenue for at least one year (2022 to 2025) to see the result.</p>"
        + "<p class='w-status ar' lang='ar' dir='rtl'>أدخل إيراداتك الخاضعة لضريبة القيمة المضافة لسنة واحدة على الأقل (من 2022 إلى 2025) لتظهر النتيجة.</p>";
    } else if (r.status === "in") {
      html = "<p class='w-status w-in'>In scope of Wave 25 (unless ZATCA already put you in an earlier wave): integrate with Fatoora by 1 Feb 2027.</p>"
        + "<p class='muted'>Above SAR " + fmt(THRESHOLD) + " in: " + list(r.above, ", ") + ".</p>"
        + "<p class='w-status w-in ar' lang='ar' dir='rtl'>منشأتك ضمن الموجة 25 (ما لم تكن الهيئة قد أدرجتك في موجة سابقة): يجب ربط حلّ الفوترة الإلكترونية بمنصة فاتورة في موعد أقصاه 1 فبراير 2027.</p>"
        + "<p class='muted ar' lang='ar' dir='rtl'>تجاوزت الإيرادات " + fmt(THRESHOLD) + " ريال في: " + list(r.above, "، ") + ".</p>";
    } else if (r.status === "invalid") {
      html = "<p class='w-status w-bad'>Could not read the amount for " + list(r.bad, ", ") + ". Use digits only, for example 250000 or 250,000.</p>"
        + "<p class='w-status w-bad ar' lang='ar' dir='rtl'>تعذّرت قراءة مبلغ سنة " + list(r.bad, "، ") + ". استخدم الأرقام فقط، مثل 250000 أو 250,000.</p>";
    } else {
      html = "<p class='w-status w-out'>Not in Wave 25 by revenue; watch for future waves (ZATCA gives at least 6 months' notice).</p>"
        + "<p class='muted'>Checked: " + list(r.checked, ", ") + " (SAR " + fmt(THRESHOLD) + " or less). A year you left blank is not checked.</p>"
        + "<p class='w-status w-out ar' lang='ar' dir='rtl'>منشأتك ليست ضمن الموجة 25 بحسب الإيرادات؛ تابع الموجات القادمة (تُبلغ الهيئة كل موجة قبل 6 أشهر على الأقل).</p>"
        + "<p class='muted ar' lang='ar' dir='rtl'>السنوات التي فُحصت: " + list(r.checked, "، ") + " (" + fmt(THRESHOLD) + " ريال أو أقل). السنة المتروكة فارغة لا تُفحص.</p>";
    }
    out.innerHTML = html;
  }

  function arDays(n) { // Arabic counted-noun form: 3-10 أيام, 11-99 يومًا, otherwise يوم
    var t = n % 100;
    return n === 2 ? "يومان" : (t >= 3 && t <= 10) ? "أيام" : (t >= 11 && t <= 99) ? "يومًا" : "يوم";
  }

  function countdown() {
    var d = daysLeft(new Date()), en, ar;
    if (d > 1) { en = "<b>" + d + "</b> days left until 1 February 2027 (Riyadh time)"; ar = "متبقٍ <b>" + d + "</b> " + arDays(d) + " حتى 1 فبراير 2027 (بتوقيت الرياض)"; }
    else if (d === 1) { en = "<b>1</b> day left until 1 February 2027 (Riyadh time)"; ar = "متبقٍ يوم <b>واحد</b> حتى 1 فبراير 2027 (بتوقيت الرياض)"; }
    else if (d === 0) { en = "Today, 1 February 2027, is the deadline"; ar = "اليوم 1 فبراير 2027 هو آخر موعد"; }
    else { en = "The 1 February 2027 deadline passed " + (-d) + " day" + (d === -1 ? "" : "s") + " ago"; ar = "انقضى موعد 1 فبراير 2027 منذ " + (-d) + " " + arDays(-d); }
    $("countEn").innerHTML = en;
    $("countAr").innerHTML = ar;
  }

  YEARS.forEach(function (y) { $("rev" + y).addEventListener("input", render); });
  render();
  countdown();
  setInterval(countdown, 60000);
})(typeof self !== "undefined" ? self : this);
