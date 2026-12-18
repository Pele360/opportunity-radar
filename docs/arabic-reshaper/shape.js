// Arabic reshaper for apps that can't lay out Arabic themselves (the reverse of "Fix Arabic copied from a
// PDF"): normal Arabic text → joined letter shapes (Unicode presentation forms) in display order, so an
// app that draws characters one by one, left to right, still shows connected, right-to-left Arabic.
// Numbers and English inside a line stay left to right; brackets are drawn mirrored where needed.
// Uses the form table and bidi reordering of ../fix-arabic-text/pdf.js (window.ArabicPdfFix).
// Tests: node tools/arabic-reshaper/test.mjs (checks the output against Chromium's own layout).
(function (root) {
  "use strict";
  var pdf = root.ArabicPdfFix || (typeof require === "function" ? require("../fix-arabic-text/pdf.js") : null);

  // base letter (or lam + alef) → { isolated, final, initial, medial }, from the FE80-FEFC block
  var SHAPES = new Map();
  pdf.FORM.forEach(function (tag, cp) {
    if (cp < 0xfe80) return;
    var base = String.fromCodePoint(cp).normalize("NFKC");
    if (!SHAPES.has(base)) SHAPES.set(base, {});
    var s = SHAPES.get(base);
    if (!s[tag]) s[tag] = String.fromCodePoint(cp);
  });
  function isMark(c) { return /[\u064b-\u065f\u0670]/.test(c); }
  function dual(c) { return !!(SHAPES.get(c) && SHAPES.get(c).initial) || c === "\u0640"; }
  function joins(c) { return !!(SHAPES.get(c) && SHAPES.get(c).final) || c === "\u0640"; }
  function formOf(c) { return pdf.FORM.get(c.codePointAt(0)); }

  // Normal letters → joined shapes, reading order kept. لا (lam + alef) becomes one ligature.
  function shape(text) {
    var ch = Array.from(String(text)), out = [];
    for (var i = 0; i < ch.length; i++) {
      var c = ch[i];
      if (!SHAPES.has(c)) { out.push(c); continue; }
      var j = i + 1, marks = "";
      while (j < ch.length && isMark(ch[j])) marks += ch[j++];
      if (c === "\u0644" && !marks && j < ch.length && SHAPES.has("\u0644" + ch[j])) {
        c = "\u0644" + ch[j]; i = j; j++;
        while (j < ch.length && isMark(ch[j])) marks += ch[j++];
      }
      var p = out.length - 1;
      while (p >= 0 && isMark(out[p])) p--;
      var prevBase = p >= 0 ? out[p].normalize("NFKC").slice(-1) : "";
      var joinPrev = p >= 0 && dual(prevBase) && joins(c[0]) && out[p].normalize("NFKC") !== "\u0644\u0627" &&
        !/^\u0644./.test(out[p].normalize("NFKC"));
      var next = ch[j];
      var joinNext = c.length === 1 && dual(c) && !!next && joins(next);
      var s = SHAPES.get(c);
      var form = joinPrev && joinNext ? s.medial : joinPrev ? s.final : joinNext ? s.initial : s.isolated;
      if (joinPrev && p >= 0) { // the previous letter learns only now that it joins forward
        var ps = SHAPES.get(out[p].normalize("NFKC")), pp = formOf(out[p]);
        if (ps) out[p] = pp === "final" || pp === "medial" ? ps.medial || out[p] : ps.initial || out[p];
      }
      out.push(form || c);
      for (var m of marks) out.push(m);
      i = j - 1;
    }
    return out.join("");
  }

  // Break a line at spaces so no piece is longer than max characters (0 = no wrapping). Done on the
  // normal text, before reversing, so the lines still read top to bottom in the app.
  function wrap(line, max) {
    if (!max || Array.from(line).length <= max) return [line];
    var words = line.split(/ +/), lines = [], cur = "";
    words.forEach(function (w) {
      if (!cur) cur = w;
      else if (Array.from(cur + " " + w).length <= max) cur += " " + w;
      else { lines.push(cur); cur = w; }
    });
    if (cur || !lines.length) lines.push(cur);
    return lines;
  }

  function hasArabic(s) { return /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/.test(s); }

  // opts: { reverse: true (display order, for apps with no right-to-left support) | false (shapes only),
  //         wrap: max characters per line (0 = off) }
  // → { text, lines, arabicLines, shaped (letters turned into joined shapes) }
  function convert(text, opts) {
    opts = opts || {};
    var reverse = opts.reverse !== false, max = Math.max(0, parseInt(opts.wrap, 10) || 0);
    var out = [], arabicLines = 0, shaped = 0;
    String(text).replace(/\r\n?/g, "\n").split("\n").forEach(function (line) {
      wrap(line, max).forEach(function (part) {
        if (!hasArabic(part)) { out.push(part); return; }
        arabicLines++;
        var s = shape(part);
        for (var c0 of s) if (formOf(c0)) shaped++;
        if (!reverse) { out.push(s); return; }
        var r = 0, l = 0;
        for (var c of s) { var t = pdf.bidiType(c); if (t === "R" || t === "AN") r++; else if (t === "L") l++; }
        out.push(pdf.reorder(pdf.clusters(s), r >= l, true));
      });
    });
    return { text: out.join("\n"), lines: out.length, arabicLines: arabicLines, shaped: shaped };
  }

  var api = { shape: shape, wrap: wrap, convert: convert, hasArabic: hasArabic };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ArabicReshaper = api;
})(typeof window !== "undefined" ? window : this);
