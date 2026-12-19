// Arabic reshaper for apps that can't lay out Arabic themselves (the reverse of "Fix Arabic copied from a
// PDF"): normal Arabic text → joined letter shapes (Unicode presentation forms) in display order, so an
// app that draws characters one by one, left to right, still shows connected, right-to-left Arabic.
// Numbers and English inside a line stay left to right; brackets are drawn mirrored where needed.
// Covers the Arabic alphabet plus the extra Persian and Urdu letters (پ چ ژ گ ک ی ۀ ٹ ڈ ڑ ں ھ ہ ے ۓ),
// whose shapes are in Presentation Forms-A (FB50-FBFF). Hebrew needs no joining: Hebrew lines are only
// put in display order (vowel points stay on their letter). Letters with no presentation form at all
// (rare extensions, e.g. U+0750-U+077F) are left as they are.
// Uses the form table and bidi reordering of ../fix-arabic-text/pdf.js (window.ArabicPdfFix).
// Tests: node tools/arabic-reshaper/test.mjs (checks the output against Chromium's own layout) and
// tools/arabic-reshaper/scripts-test.mjs (Persian, Urdu, Hebrew: vectors checked pixel by pixel).
(function (root) {
  "use strict";
  var pdf = root.ArabicPdfFix || (typeof require === "function" ? require("../fix-arabic-text/pdf.js") : null);

  // base letter (or lam + alef) → { isolated, final, initial, medial }: the FE80-FEFC block (Arabic
  // alphabet + lam-alef) first, then single letters of FB50-FBFF (Persian, Urdu and other extra letters).
  // Ligatures of two or more letters (FBEA-FBFB yeh-hamza pairs, FC00-FDFF) are never used.
  var SHAPES = new Map();
  function addForm(tag, cp) {
    var base = String.fromCodePoint(cp).normalize("NFKC");
    if (base.length > 1 && !/^\u0644[\u0622\u0623\u0625\u0627]$/.test(base)) return; // (defensive: never looked up)
    if (!SHAPES.has(base)) SHAPES.set(base, {});
    var s = SHAPES.get(base);
    if (!s[tag]) s[tag] = String.fromCodePoint(cp);
  }
  pdf.FORM.forEach(function (tag, cp) { if (cp >= 0xfe80) addForm(tag, cp); });
  pdf.FORM.forEach(function (tag, cp) { if (cp >= 0xfb50 && cp <= 0xfbff) addForm(tag, cp); });
  // (This also gives alef maksura ى its initial/medial shapes FBE8/FBE9: Unicode makes ى dual-joining and
  // Chromium joins ىب the same way. In Arabic ى ends a word, so normal Arabic text is unchanged.)
  function isMark(c) { return /[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06dc\u06df-\u06e4\u06e7\u06e8\u06ea-\u06ed]/.test(c); }
  // Hebrew points and accents (niqqud, cantillation): they stay right after their letter.
  function isHebrewMark(c) { return /[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]/.test(c); }
  function dual(c) { return !!(SHAPES.get(c) && SHAPES.get(c).initial) || c === "\u0640"; }
  function joins(c) { return !!(SHAPES.get(c) && SHAPES.get(c).final) || c === "\u0640"; }
  function formOf(c) { return pdf.FORM.get(c.codePointAt(0)); }

  // Normal letters → joined shapes, reading order kept. لا (lam + alef) becomes one ligature.
  function shape(text) {
    var ch = Array.from(String(text)), out = [];
    for (var i = 0; i < ch.length; i++) {
      var c = ch[i];
      // Zero-width non-joiner (Persian half-space, as in می‌خواهم): the letters around it stay apart.
      // Once the shapes say that, the character itself is dropped (many apps draw it as a box).
      if (c === "\u200c") { out.push(""); continue; }
      if (!SHAPES.has(c)) { out.push(c); continue; }
      var j = i + 1, marks = "";
      while (j < ch.length && isMark(ch[j])) marks += ch[j++];
      if (c === "\u0644" && !marks && j < ch.length && SHAPES.has("\u0644" + ch[j])) {
        c = "\u0644" + ch[j]; i = j; j++;
        while (j < ch.length && isMark(ch[j])) marks += ch[j++];
      }
      var p = out.length - 1;
      while (p >= 0 && isMark(out[p])) p--; // (a dropped zero-width non-joiner is "": no joining back)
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

  // Lines that need converting: Arabic script (Arabic, Persian, Urdu …) or Hebrew.
  function hasArabic(s) { return /[\u0590-\u05ff\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb1d-\ufb4f]/.test(s); }

  // Display units: a character plus the marks drawn on it (Arabic harakat, Hebrew points).
  function units(s) {
    var out = [];
    for (var c of s) {
      if ((pdf.bidiType(c) === "NSM" || isHebrewMark(c)) && out.length && out[out.length - 1].type !== "WS") { out[out.length - 1].s += c; continue; }
      out.push({ s: c, type: isHebrewMark(c) ? "NSM" : pdf.bidiType(c) });
    }
    return out;
  }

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
        out.push(pdf.reorder(units(s), r >= l, true));
      });
    });
    return { text: out.join("\n"), lines: out.length, arabicLines: arabicLines, shaped: shaped };
  }

  var api = { shape: shape, wrap: wrap, convert: convert, hasArabic: hasArabic };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ArabicReshaper = api;
})(typeof window !== "undefined" ? window : this);
