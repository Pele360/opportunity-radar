// Arabic text cleaning for the free Remove Tashkeel tool: remove diacritics (tashkeel) and tatweel, unify
// letter variants, convert digits, transliterate. A line-by-line port of arabic-text-actor/src/arabic.py
// (the Arabic Text Normalizer Apify Actor); tools/arabic-text/test.mjs checks both give the same output.
// Runs in the browser and in Node, no network.
(function (root) {
  "use strict";

  // Harakat and other combining marks used in Arabic script (tashkeel), incl. Quranic annotation marks.
  var DIACRITICS_SRC = "[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED\u08D3-\u08E1\u08E3-\u08FF]";
  var DIACRITICS = new RegExp(DIACRITICS_SRC);
  var DIACRITICS_G = new RegExp(DIACRITICS_SRC, "g");
  var TATWEEL = "\u0640";
  var ARABIC_LETTER = /[\u0621-\u063A\u0641-\u064A\u0671-\u06D3\u06FA-\u06FF]/;
  // Python's [^\W\d_]: alphabetic, or numeric but not a decimal digit
  var ANY_LETTER = /[\p{L}\p{Nl}\p{No}]/u;
  var PUNCT = /\p{P}/u;
  var ARABIC_PUNCT = "\u060C\u061B\u061F\u066A\u066B\u066C\u06D4"; // ، ؛ ؟ ٪ ٫ ٬ ۔
  // Python's str.isspace() / re \s (JS \s differs: it adds U+FEFF and leaves out U+001C-U+001F and U+0085)
  var WS = "\t\n\u000B\f\r\u001C\u001D\u001E\u001F \u0085\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000";
  var WS_RUN = new RegExp("[" + WS + "]+", "g");
  var WS_EDGE = new RegExp("^[" + WS + "]+|[" + WS + "]+$", "g");

  function table(pairs) { var t = {}; for (var k in pairs) t[k] = pairs[k]; return t; }
  var ALEF_VARIANTS = table({ "\u0623": "\u0627", "\u0625": "\u0627", "\u0622": "\u0627", "\u0671": "\u0627" });
  var YA_VARIANTS = table({ "\u0649": "\u064A", "\u06CC": "\u064A" }); // ى and Persian ی -> ي
  var KAF_VARIANTS = table({ "\u06A9": "\u0643" }); // Persian ک -> ك
  var TA_MARBUTA = table({ "\u0629": "\u0647" });
  var HAMZA_CARRIERS = table({ "\u0624": "\u0648", "\u0626": "\u064A" });

  var ARABIC_INDIC = "\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669";
  var EASTERN_ARABIC_INDIC = "\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9";
  var WESTERN = "0123456789";
  var TO_WESTERN = {}, TO_ARABIC_INDIC = {};
  for (var i = 0; i < 10; i++) {
    TO_WESTERN[ARABIC_INDIC[i]] = WESTERN[i]; TO_WESTERN[EASTERN_ARABIC_INDIC[i]] = WESTERN[i];
    TO_ARABIC_INDIC[WESTERN[i]] = ARABIC_INDIC[i]; TO_ARABIC_INDIC[EASTERN_ARABIC_INDIC[i]] = ARABIC_INDIC[i];
  }

  // Buckwalter transliteration (the standard in Arabic NLP). Reversible.
  var BUCKWALTER = table({
    "\u0621": "'", "\u0622": "|", "\u0623": ">", "\u0624": "&", "\u0625": "<", "\u0626": "}",
    "\u0627": "A", "\u0628": "b", "\u0629": "p", "\u062A": "t", "\u062B": "v", "\u062C": "j",
    "\u062D": "H", "\u062E": "x", "\u062F": "d", "\u0630": "*", "\u0631": "r", "\u0632": "z",
    "\u0633": "s", "\u0634": "$", "\u0635": "S", "\u0636": "D", "\u0637": "T", "\u0638": "Z",
    "\u0639": "E", "\u063A": "g", "\u0640": "_", "\u0641": "f", "\u0642": "q", "\u0643": "k",
    "\u0644": "l", "\u0645": "m", "\u0646": "n", "\u0647": "h", "\u0648": "w", "\u0649": "Y",
    "\u064A": "y", "\u064B": "F", "\u064C": "N", "\u064D": "K", "\u064E": "a", "\u064F": "u",
    "\u0650": "i", "\u0651": "~", "\u0652": "o", "\u0670": "`", "\u0671": "{"
  });
  var BUCKWALTER_REVERSE = {};
  for (var k in BUCKWALTER) BUCKWALTER_REVERSE[BUCKWALTER[k]] = k;

  // A readable Latin spelling; approximate unless the text carries diacritics: محمد -> mhmd, مُحَمَّد -> muhammad.
  var SIMPLE = table({
    "\u0621": "'", "\u0622": "aa", "\u0623": "a", "\u0624": "'", "\u0625": "i", "\u0626": "'",
    "\u0627": "a", "\u0628": "b", "\u0629": "a", "\u062A": "t", "\u062B": "th", "\u062C": "j",
    "\u062D": "h", "\u062E": "kh", "\u062F": "d", "\u0630": "dh", "\u0631": "r", "\u0632": "z",
    "\u0633": "s", "\u0634": "sh", "\u0635": "s", "\u0636": "d", "\u0637": "t", "\u0638": "z",
    "\u0639": "'", "\u063A": "gh", "\u0641": "f", "\u0642": "q", "\u0643": "k", "\u0644": "l",
    "\u0645": "m", "\u0646": "n", "\u0647": "h", "\u0648": "w", "\u0649": "a", "\u064A": "y",
    "\u064E": "a", "\u064F": "u", "\u0650": "i", "\u064B": "an", "\u064C": "un", "\u064D": "in",
    "\u0671": "a", "\u06A9": "k", "\u06CC": "y", "\u067E": "p", "\u0686": "ch", "\u06AF": "g",
    "\u06A4": "v", "\u060C": ",", "\u061B": ";", "\u061F": "?", "\u06D4": "."
  });
  var SHADDA = "\u0651", SUKUN = "\u0652";

  var DIGIT_MODES = ["keep", "western", "arabic-indic"];
  var TRANSLIT_MODES = ["none", "buckwalter", "simple"];
  var DEFAULTS = {
    removeDiacritics: true, removeTatweel: true, normalizeAlef: true, normalizeYa: true,
    normalizeTaMarbuta: false, normalizeHamza: false, removePunctuation: false, collapseWhitespace: true,
    digits: "western", transliteration: "none"
  };

  function translate(s, map) {
    var out = "";
    for (var c of s) out += Object.prototype.hasOwnProperty.call(map, c) ? map[c] : c;
    return out;
  }
  function collapse(s) { return s.replace(WS_RUN, " ").replace(WS_EDGE, ""); }
  function countDiacritics(text) { var m = text.match(DIACRITICS_G); return m ? m.length : 0; }

  function normalize(text, opts) {
    var s = text.normalize("NFC");
    if (opts.removeDiacritics) s = s.replace(DIACRITICS_G, "");
    if (opts.removeTatweel) s = s.split(TATWEEL).join("");
    if (opts.normalizeAlef) s = translate(s, ALEF_VARIANTS);
    if (opts.normalizeYa) s = translate(translate(s, YA_VARIANTS), KAF_VARIANTS);
    if (opts.normalizeTaMarbuta) s = translate(s, TA_MARBUTA);
    if (opts.normalizeHamza) s = translate(s, HAMZA_CARRIERS);
    if (opts.digits === "western") s = translate(s, TO_WESTERN);
    else if (opts.digits === "arabic-indic") s = translate(s, TO_ARABIC_INDIC);
    if (opts.removePunctuation) {
      var p = "";
      for (var c of s) p += (PUNCT.test(c) || ARABIC_PUNCT.indexOf(c) >= 0) ? " " : c;
      s = p;
    }
    if (opts.collapseWhitespace) s = collapse(s);
    return s;
  }

  function toBuckwalter(text) { return translate(text, BUCKWALTER); }
  function fromBuckwalter(text) { return translate(text, BUCKWALTER_REVERSE); }

  function toSimple(text) {
    var out = [], lastLetter = -1; // index in out of the last Arabic letter, for shadda (may follow its vowel)
    for (var c of text) {
      if (c === SHADDA) {
        if (lastLetter >= 0) { out.splice(lastLetter + 1, 0, out[lastLetter]); lastLetter = -1; }
        continue;
      }
      if (c === SUKUN || c === TATWEEL) continue;
      var isMark = DIACRITICS.test(c);
      if (isMark && !Object.prototype.hasOwnProperty.call(SIMPLE, c)) continue;
      out.push(Object.prototype.hasOwnProperty.call(SIMPLE, c) ? SIMPLE[c] : c);
      if (ARABIC_LETTER.test(c)) lastLetter = out.length - 1;
      else if (!isMark) lastLetter = -1;
    }
    return collapse(translate(out.join(""), TO_WESTERN));
  }

  function words(s) { var t = collapse(s); return t ? t.split(" ").length : 0; }
  // Python round(a / b, 3): half-to-even on exact ties, done in integers
  function ratio3(a, b) {
    var n = a * 1000, q = Math.floor(n / b), r = n - q * b;
    if (2 * r > b || (2 * r === b && q % 2 === 1)) q++;
    return q / 1000;
  }

  function stats(original, normalized) {
    var letters = 0, arabic = 0, chars = 0;
    for (var c of original) { chars++; if (ANY_LETTER.test(c)) letters++; if (ARABIC_LETTER.test(c)) arabic++; }
    var ratio = letters ? ratio3(arabic, letters) : 0;
    return {
      characters: chars, words: words(normalized), arabicLetterRatio: ratio, isArabic: ratio >= 0.5,
      diacriticsRemoved: normalized !== original ? countDiacritics(original) : 0
    };
  }

  function process(text, opts) {
    var out = normalize(text, opts), st = stats(text, out);
    var row = { text: text, normalized: out };
    for (var key in st) row[key] = st[key];
    if (!opts.removeDiacritics) row.diacriticsRemoved = 0;
    var t = opts.transliteration;
    row.transliteration = t === "buckwalter" ? toBuckwalter(out) : t === "simple" ? toSimple(out) : null;
    row.transliterationScheme = t === "none" ? null : t;
    return row;
  }

  var api = { DEFAULTS: DEFAULTS, DIGIT_MODES: DIGIT_MODES, TRANSLIT_MODES: TRANSLIT_MODES, normalize: normalize,
    countDiacritics: countDiacritics, toBuckwalter: toBuckwalter, fromBuckwalter: fromBuckwalter, toSimple: toSimple,
    stats: stats, process: process };
  if (typeof module === "object" && module.exports) module.exports = api; else root.ArabicText = api;
})(this);
