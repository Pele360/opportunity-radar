// Repair garbled ("mojibake") Arabic text and re-save text/CSV files so Excel opens them.
// Pure functions, no network. Used by the page (window.ArabicFix) and by Node tests (module.exports).
//
// Arabic text turns into nonsense when bytes written in one encoding are read in another:
//   T1  UTF-8 read as Windows-1252 / Latin-1   العربية -> Ø§Ù„Ø¹Ø±Ø¨ÙŠØ©
//   T2  UTF-8 read as Windows-1256 (Arabic)    العربية -> ط§ظ„ط¹ط±ط¨ظٹط©
//   T3  Windows-1256 read as Windows-1252      العربية -> ÇáÚÑÈíÉ
// Each is reversible: write the garbled characters back as the bytes they came from, then read
// those bytes in the right encoding. A change is kept only when the result is valid and reads as
// Arabic (T1 may also repair Latin text such as cafÃ© -> café), so correct text is left alone.
// Question marks (?????) are different: the letters were thrown away and cannot be recovered.
(function (root) {
  "use strict";

  function table(label) {
    var bytes = new Uint8Array(256);
    for (var i = 0; i < 256; i++) bytes[i] = i;
    var chars = Array.from(new TextDecoder(label).decode(bytes));
    var rev = new Map();
    chars.forEach(function (c, i) { if (!rev.has(c)) rev.set(c, i); });
    return rev;
  }
  var ENC = { "1252": table("windows-1252"), "1256": table("windows-1256") };
  // Latin-1 readers (e.g. PHP utf8_encode) leave bytes 0x80-0x9F as C1 control characters.
  for (var c1 = 0x80; c1 <= 0x9f; c1++) { var ch = String.fromCharCode(c1); if (!ENC["1252"].has(ch)) ENC["1252"].set(ch, c1); }

  var UTF8 = new TextDecoder("utf-8", { fatal: true });
  var W1256 = new TextDecoder("windows-1256");

  function isArabicChar(cp) {
    return (cp >= 0x0600 && cp <= 0x06ff) || (cp >= 0x0750 && cp <= 0x077f) || (cp >= 0x08a0 && cp <= 0x08ff) ||
      (cp >= 0xfb50 && cp <= 0xfdff) || (cp >= 0xfe70 && cp <= 0xfeff);
  }
  function isArabicLetter(cp) {
    return (cp >= 0x0620 && cp <= 0x064a) || (cp >= 0x066e && cp <= 0x06d3) || cp === 0x06d5 ||
      (cp >= 0x06fa && cp <= 0x06fc) || cp === 0x06ff || (cp >= 0x0750 && cp <= 0x077f) || (cp >= 0x08a0 && cp <= 0x08c9) ||
      (cp >= 0xfb50 && cp <= 0xfdfb) || (cp >= 0xfe70 && cp <= 0xfefc);
  }
  // Characters that may sit next to Arabic in real text (not evidence either way).
  var NEUTRAL = /[\u00a0\u00ab\u00bb\u00b7\u200c-\u200f\u2010-\u2027\u2030-\u203a\u20ac\u2122\u00d7\u00f7\u00b0]/;

  // Arabic letters (or Arabic-Indic digits) >= minLetters and >= 80% of the non-ASCII characters.
  // strict: only «» and no-break space are ignored (used for byte-to-byte T3, which has no
  // validity check of its own); otherwise common punctuation and symbols are ignored too.
  function looksArabic(s, minLetters, strict) {
    var letters = 0, ar = 0, other = 0;
    for (var ch of s) {
      var cp = ch.codePointAt(0);
      if (cp < 0x80) continue;
      if (isArabicChar(cp)) {
        ar++;
        if (isArabicLetter(cp) || (cp >= 0x0660 && cp <= 0x0669) || (cp >= 0x06f0 && cp <= 0x06f9)) letters++;
      } else if (strict ? /[\u00a0\u00ab\u00bb]/.test(ch) : NEUTRAL.test(ch)) continue;
      else other++;
    }
    return letters >= minLetters && ar / Math.max(1, ar + other) >= (strict ? 0.9 : 0.8);
  }
  function hasControl(s) { return /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\ufffd]/.test(s); }

  // UTF-8 lead bytes whose single continuation byte was a C1 character that got stripped
  // (copy/paste and many editors drop U+0081 etc.). D9 81 = ف and DB 81 = ہ are the likeliest.
  var LOST = { 0xd9: 0x81, 0xdb: 0x81 };
  function decodeUtf8(bytes, allowGuess) {
    try { return { text: UTF8.decode(bytes), guessed: 0 }; } catch (e) { if (!allowGuess) return null; }
    var out = [], guessed = 0;
    for (var i = 0; i < bytes.length; i++) {
      var b = bytes[i];
      out.push(b);
      var next = i + 1 < bytes.length ? bytes[i + 1] : -1;
      if (LOST[b] !== undefined && !(next >= 0x80 && next <= 0xbf)) { out.push(LOST[b]); guessed++; }
    }
    if (!guessed) return null;
    try { return { text: UTF8.decode(Uint8Array.from(out)), guessed: guessed }; } catch (e) { return null; }
  }
  function encode(from, chars) {
    var rev = ENC[from], bytes = new Uint8Array(chars.length);
    for (var i = 0; i < chars.length; i++) {
      var b = rev.get(chars[i]);
      if (b === undefined) return null;
      bytes[i] = b;
    }
    return bytes;
  }

  var MODES = [
    { id: "T1", from: "1252", to: "utf8", label: "UTF-8 read as Windows-1252 / Latin-1", sample: "Ø§Ù„" },
    { id: "T2", from: "1256", to: "utf8", label: "UTF-8 read as Windows-1256 (Arabic Windows)", sample: "ط§ظ„" },
    { id: "T3", from: "1252", to: "1256", label: "Windows-1256 read as Windows-1252", sample: "ÇáÚÑÈíÉ" }
  ];

  // Try one run (only non-ASCII characters the source encoding can hold) under one mode.
  function tryRun(mode, run, o) {
    if (mode.to === "utf8") {
      // UTF-8 decoding is self-checking. Up to 3 layers, for text that was garbled twice.
      var chars = run, guessed = 0, latin = null;
      for (var level = 0; level < 3; level++) {
        var bytes = encode(level ? "1252" : mode.from, chars);
        if (!bytes) break;
        // Stripped characters can only be filled back in on the outer layer.
        var r = decodeUtf8(bytes, o.allowGuess && level === 0);
        if (!r) break;
        guessed += r.guessed;
        // Inner layers may hold C1 characters (they are bytes of the next layer); results may not.
        if (hasControl(r.text)) { chars = Array.from(r.text); continue; }
        if (looksArabic(r.text, 1, false)) {
          // A guessed letter needs at least one real Arabic letter in the same run as company.
          if (guessed && Array.from(r.text).filter(function (c) { return isArabicLetter(c.codePointAt(0)); }).length <= guessed && !o.docEvidence) return null;
          return { text: r.text, guessed: guessed };
        }
        // Latin mojibake (cafÃ© -> café): T1 only, plain Latin letters and signs, no guessing.
        if (mode.id === "T1" && !guessed && /^[\u00a0-\u024f\u2010-\u2122]+$/.test(r.text)) latin = r.text;
        chars = Array.from(r.text);
      }
      return latin ? { text: latin, guessed: 0 } : null;
    }
    var b2 = encode(mode.from, run);
    if (!b2) return null;
    var t = W1256.decode(b2);
    if (hasControl(t) || !looksArabic(t, o.strict ? 3 : 1, true)) return null;
    return { text: t, guessed: 0 };
  }

  function applyMode(mode, s, o, log) {
    var rev = ENC[mode.from], chars = Array.from(s), out = "", i = 0;
    while (i < chars.length) {
      var c = chars[i];
      if (c.codePointAt(0) < 0x80 || !rev.has(c)) { out += c; i++; continue; }
      var j = i;
      while (j < chars.length && chars[j].codePointAt(0) >= 0x80 && rev.has(chars[j])) j++;
      var run = chars.slice(i, j), r = tryRun(mode, run, o);
      if (r && r.text !== run.join("")) {
        out += r.text;
        log.push({ mode: mode.id, from: run.join(""), to: r.text, guessed: r.guessed });
      } else out += run.join("");
      i = j;
    }
    return out;
  }

  // Repair a string. Returns { text, changed (runs fixed), guessed (letters filled in),
  // modes (ids used), log, lost (true if ????? or U+FFFD suggest letters were already destroyed) }.
  function fixText(s) {
    var log = [], text = String(s);
    for (var pass = 0; pass < 3; pass++) {
      var before = text;
      MODES.forEach(function (m) {
        // A first look with the strictest rules decides whether this text is garbled this way at all.
        // Only then are short (T3) or partly guessed (T1) runs accepted, so Latin words with accents
        // (AÇÃO, OÙ) are never turned into Arabic in text that shows no other sign of this damage.
        var probe = [];
        applyMode(m, text, { strict: true, allowGuess: false, docEvidence: false }, probe);
        if (m.id === "T1") {
          // Evidence = Arabic runs that decode cleanly, or with a guessed letter next to real ones.
          applyMode(m, text, { strict: false, allowGuess: true, docEvidence: false }, probe);
          var evidence = probe.some(function (l) { return looksArabic(l.to, 1, false); });
          text = applyMode(m, text, { strict: false, allowGuess: true, docEvidence: evidence }, log);
          return;
        }
        if (!probe.length) return;
        text = applyMode(m, text, { strict: false, allowGuess: false, docEvidence: true }, log);
      });
      if (text === before) break;
    }
    var modes = [];
    log.forEach(function (l) { if (modes.indexOf(l.mode) < 0) modes.push(l.mode); });
    var hasArabic = /[\u0600-\u06ff]/.test(text);
    return {
      text: text,
      changed: log.length,
      guessed: log.reduce(function (a, l) { return a + l.guessed; }, 0),
      modes: modes,
      log: log,
      lost: /\ufffd/.test(text) || (/\?{3,}/.test(text) && !hasArabic)
    };
  }

  // Read file bytes. forced: "auto" | "utf-8" | "windows-1256" | "iso-8859-6" | "utf-16le" | "utf-16be".
  function decodeBytes(bytes, forced) {
    bytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    var enc = forced && forced !== "auto" ? forced : null, bom = false, note = "";
    if (!enc) {
      if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) { enc = "utf-8"; bom = true; note = "utf8-bom"; }
      else if (bytes[0] === 0xff && bytes[1] === 0xfe) { enc = "utf-16le"; bom = true; note = "utf16"; }
      else if (bytes[0] === 0xfe && bytes[1] === 0xff) { enc = "utf-16be"; bom = true; note = "utf16"; }
      else {
        try { UTF8.decode(bytes); enc = "utf-8"; note = "utf8-nobom"; }
        catch (e) { enc = "windows-1256"; note = "1256"; }
      }
    }
    var text = new TextDecoder(enc).decode(bytes); // the decoder drops a matching BOM itself
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    return { text: text, encoding: enc, bom: bom, note: note || "forced" };
  }

  // UTF-8 with a byte-order mark: the form Excel (Windows and Mac) opens correctly by double-click.
  function encodeUtf8Bom(text) {
    var body = new TextEncoder().encode(text), out = new Uint8Array(body.length + 3);
    out.set([0xef, 0xbb, 0xbf]); out.set(body, 3);
    return out;
  }

  function fixFile(bytes, forced) {
    var d = decodeBytes(bytes, forced), f = fixText(d.text);
    return { encoding: d.encoding, bom: d.bom, note: d.note, text: f.text, fix: f, bytes: encodeUtf8Bom(f.text) };
  }

  var api = { fixText: fixText, decodeBytes: decodeBytes, fixFile: fixFile, encodeUtf8Bom: encodeUtf8Bom, MODES: MODES };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ArabicFix = api;
})(typeof window !== "undefined" ? window : this);
