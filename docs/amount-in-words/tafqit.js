// Amount in words, Arabic and English (tafqit / التفقيط) for the free browser tool.
// A line-by-line port of tafqit-actor/src/tafqit.py; tools/tafqit/test.mjs checks that both give the
// same words, rounding warnings and errors. Runs in the browser and in Node, no network.
//
// Arabic grammar (Modern Standard Arabic, nominative, as written on invoices):
// 1 and 2 put the noun first («ريال واحد», «ريالان»); 3-10 take the opposite gender and a plural noun
// («ثلاثة ريالات», «ثلاث هللات»); 11-99 a singular noun with tanween («أحد عشر ريالًا»); round hundreds
// and thousands a singular noun, and duals drop their nun before it («مائتا ريال», «ألفا ريال»);
// amounts above 100 ending in 01/02 use the singular after the number («مائة وواحد ريال», Gulf usage).
(function (root) {
  "use strict";
  var MAX_AMOUNT = 1000000000000; // exclusive (10**12)
  var TANWEEN = "ً"; // fathatan

  function TafqitError(msg) { var e = new Error(msg); e.name = "TafqitError"; return e; }
  // Python repr() of a str, enough for error messages
  function repr(v) {
    if (typeof v !== "string") return String(v);
    var q = v.indexOf("'") >= 0 && v.indexOf('"') < 0 ? '"' : "'";
    return q + v.replace(/\\/g, "\\\\").split(q).join("\\" + q) + q;
  }

  // ---------------------------------------------------------------- Arabic number words
  var UNITS_M = ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة", "عشرة"];
  var UNITS_F = ["", "واحدة", "اثنتان", "ثلاث", "أربع", "خمس", "ست", "سبع", "ثماني", "تسع", "عشر"];
  var TENS = ["", "عشرة", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"];
  var HUNDRED_PREFIX = ["", "", "", "ثلاث", "أربع", "خمس", "ست", "سبع", "ثمان", "تسع"];

  function hundreds(h, miah) {
    if (h === 1) return miah;
    if (h === 2) return miah.slice(0, -1) + "تان"; // مائتان / مئتان
    return HUNDRED_PREFIX[h] + miah;
  }

  function below100(n, feminine) {
    if (n <= 10) return (feminine ? UNITS_F : UNITS_M)[n];
    if (n === 11) return feminine ? "إحدى عشرة" : "أحد عشر";
    if (n === 12) return feminine ? "اثنتا عشرة" : "اثنا عشر";
    if (n < 20) {
      var u0 = n - 10;
      return feminine ? UNITS_F[u0] + " عشرة" : UNITS_M[u0] + " عشر";
    }
    var t = Math.floor(n / 10), u = n % 10;
    if (u === 0) return TENS[t];
    var unit = u === 1 ? (feminine ? "إحدى" : "واحد") : (feminine ? UNITS_F : UNITS_M)[u];
    return unit + " و" + TENS[t];
  }

  function below1000(n, feminine, miah) {
    var h = Math.floor(n / 100), r = n % 100, parts = [];
    if (h) parts.push(hundreds(h, miah));
    if (r) parts.push(below100(r, feminine));
    return parts;
  }

  var SCALES = [ // value, singular, dual, plural
    [1000000000, "مليار", "ملياران", "مليارات"],
    [1000000, "مليون", "مليونان", "ملايين"],
    [1000, "ألف", "ألفان", "آلاف"],
  ];
  var SCALE_DUALS = SCALES.map(function (s) { return s[2]; });

  function endsWith(s, x) { return s.slice(-x.length) === x; }
  function construct(word) { // dual before a noun drops its final nun: مائتان → مائتا
    if (endsWith(word, "ان") && (word.indexOf("مائت") === 0 || word.indexOf("مئت") === 0 || SCALE_DUALS.indexOf(word) >= 0)) return word.slice(0, -1);
    return word;
  }

  function scaleGroup(t, sing, dual, plural, miah, beforeNoun) {
    if (t === 1) return sing;
    if (t === 2) return beforeNoun ? dual.slice(0, -1) : dual;
    var words = below1000(t, false, miah).join(" و"), r = t % 100;
    if (r >= 3 && r <= 10) return words + " " + plural;
    if (r >= 11 && r <= 99) return beforeNoun ? words + " " + sing : words + " " + sing + TANWEEN + "ا";
    if (r === 0 && t % 100 === 0 && Math.floor(t / 100) === 2) words = construct(words); // مائتا ألف
    return words + " " + sing;
  }

  function numberWords(n, feminine, miah, beforeNoun) {
    miah = miah || "مائة";
    if (!(n >= 0 && n < MAX_AMOUNT) || Math.floor(n) !== n) throw TafqitError("number out of range");
    if (n === 0) return "صفر";
    var parts = [], rest = n;
    SCALES.forEach(function (s) {
      var t = Math.floor(rest / s[0]); rest = rest % s[0];
      if (t) parts.push(scaleGroup(t, s[1], s[2], s[3], miah, !!beforeNoun && rest === 0));
    });
    if (rest) {
      var low = below1000(rest, !!feminine, miah);
      if (beforeNoun && rest % 100 === 0) low[low.length - 1] = construct(low[low.length - 1]); // مائتا ريال
      parts = parts.concat(low);
    }
    return parts.join(" و");
  }

  // ---------------------------------------------------------------- counted nouns
  function Noun(sing, dual, plural, feminine, adj) {
    this.sing = sing; this.dual = dual; this.plural = plural; this.feminine = feminine; this.adj = adj || "";
  }
  Noun.prototype.acc = function () { // هللةً but ريالًا
    return endsWith(this.sing, "ة") ? this.sing + TANWEEN : this.sing + TANWEEN + "ا";
  };
  Noun.prototype.form = function (kind) {
    var noun = { sing: this.sing, dual: this.dual, plural: this.plural, acc: this.acc() }[kind];
    if (!this.adj) return noun;
    var a = this.adj, adj = { sing: a, dual: a + "ان", plural: a + "ة", acc: a + TANWEEN + "ا" }[kind];
    return noun + " " + adj;
  };

  function countPhrase(n, noun, miah) {
    if (n === 1) return noun.form("sing") + " " + (noun.feminine ? "واحدة" : "واحد");
    if (n === 2) return noun.form("dual");
    var r = n % 100;
    if (r >= 3 && r <= 10) return numberWords(n, noun.feminine, miah) + " " + noun.form("plural");
    if (r >= 11 && r <= 99) return numberWords(n, noun.feminine, miah) + " " + noun.form("acc");
    return numberWords(n, noun.feminine, miah, r === 0) + " " + noun.form("sing");
  }

  // ---------------------------------------------------------------- currencies
  // code: main noun, subunit noun, subunits per main unit, English main [sing, plural], English sub [sing, plural]
  function C(main, sub, per, enMain, enSub, nameEn, nameAr) { return { main: main, sub: sub, per: per, enMain: enMain, enSub: enSub, nameEn: nameEn, nameAr: nameAr }; }
  var CURRENCIES = {
    SAR: C(new Noun("ريال", "ريالان", "ريالات", false, "سعودي"), new Noun("هللة", "هللتان", "هللات", true), 100,
      ["Saudi riyal", "Saudi riyals"], ["halala", "halalas"], "Saudi riyal", "ريال سعودي"),
    AED: C(new Noun("درهم", "درهمان", "دراهم", false, "إماراتي"), new Noun("فلس", "فلسان", "فلوس", false), 100,
      ["UAE dirham", "UAE dirhams"], ["fils", "fils"], "UAE dirham", "درهم إماراتي"),
    KWD: C(new Noun("دينار", "ديناران", "دنانير", false, "كويتي"), new Noun("فلس", "فلسان", "فلوس", false), 1000,
      ["Kuwaiti dinar", "Kuwaiti dinars"], ["fils", "fils"], "Kuwaiti dinar", "دينار كويتي"),
    BHD: C(new Noun("دينار", "ديناران", "دنانير", false, "بحريني"), new Noun("فلس", "فلسان", "فلوس", false), 1000,
      ["Bahraini dinar", "Bahraini dinars"], ["fils", "fils"], "Bahraini dinar", "دينار بحريني"),
    QAR: C(new Noun("ريال", "ريالان", "ريالات", false, "قطري"), new Noun("درهم", "درهمان", "دراهم", false), 100,
      ["Qatari riyal", "Qatari riyals"], ["dirham", "dirhams"], "Qatari riyal", "ريال قطري"),
    OMR: C(new Noun("ريال", "ريالان", "ريالات", false, "عماني"), new Noun("بيسة", "بيستان", "بيسات", true), 1000,
      ["Omani rial", "Omani rials"], ["baisa", "baisa"], "Omani rial", "ريال عماني"),
    JOD: C(new Noun("دينار", "ديناران", "دنانير", false, "أردني"), new Noun("فلس", "فلسان", "فلوس", false), 1000,
      ["Jordanian dinar", "Jordanian dinars"], ["fils", "fils"], "Jordanian dinar", "دينار أردني"),
    EGP: C(new Noun("جنيه", "جنيهان", "جنيهات", false, "مصري"), new Noun("قرش", "قرشان", "قروش", false), 100,
      ["Egyptian pound", "Egyptian pounds"], ["piastre", "piastres"], "Egyptian pound", "جنيه مصري"),
    USD: C(new Noun("دولار", "دولاران", "دولارات", false, "أمريكي"), new Noun("سنت", "سنتان", "سنتات", false), 100,
      ["US dollar", "US dollars"], ["cent", "cents"], "US dollar", "دولار أمريكي"),
  };
  var CODES = Object.keys(CURRENCIES);

  // ---------------------------------------------------------------- English
  var EN_ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
    "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  var EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

  function enBelow1000(n) {
    var h = Math.floor(n / 100), r = n % 100, out = [];
    if (h) out.push(EN_ONES[h] + " hundred");
    if (r) {
      if (r < 20) out.push(EN_ONES[r]);
      else out.push(EN_TENS[Math.floor(r / 10)] + (r % 10 ? "-" + EN_ONES[r % 10] : ""));
    }
    return out.join(" ");
  }

  function englishWords(n) {
    if (!(n >= 0 && n < MAX_AMOUNT) || Math.floor(n) !== n) throw TafqitError("number out of range");
    if (n === 0) return "zero";
    var out = [];
    [[1000000000, "billion"], [1000000, "million"], [1000, "thousand"]].forEach(function (s) {
      var t = Math.floor(n / s[0]); n = n % s[0];
      if (t) out.push(enBelow1000(t) + " " + s[1]);
    });
    if (n) out.push(enBelow1000(n));
    return out.join(" ");
  }

  // ---------------------------------------------------------------- amounts (exact decimals via BigInt)
  var AR_DIGITS = "٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹";

  // → { neg, digits (no leading zeros), exp }: value = digits × 10^exp
  function parseAmount(value) {
    if (typeof value === "boolean" || value === null || value === undefined) throw TafqitError("amount is missing");
    var text = String(value).trim().replace(/[,٬]/g, "").replace(/٫/g, ".");
    text = text.replace(/[٠-٩۰-۹]/g, function (ch) { return String(AR_DIGITS.indexOf(ch) % 10); });
    if (!text) throw TafqitError("amount is empty");
    var m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text);
    if (!m || (m[2] === "" && !m[3])) throw TafqitError("not a number: " + repr(value));
    var frac = m[3] || "", digits = (m[2] + frac).replace(/^0+(?=\d)/, "");
    var exp = (m[4] ? parseInt(m[4], 10) : 0) - frac.length;
    if (m[1] === "-" && /[1-9]/.test(digits)) throw TafqitError("negative amounts are not supported");
    return { digits: digits, exp: exp };
  }

  // Python's str(Decimal) for a non-negative value with exponent <= 0 (the only case that rounds)
  function decimalStr(p) {
    var d = p.digits.replace(/^0+(?=\d)/, ""), exp = p.exp;
    var adjusted = exp + d.length - 1;
    if (exp <= 0 && adjusted >= -6) {
      if (exp === 0) return d;
      var k = -exp, s = d.padStart(k + 1, "0");
      return s.slice(0, -k) + "." + s.slice(-k);
    }
    return d[0] + (d.length > 1 ? "." + d.slice(1) : "") + "E" + (adjusted >= 0 ? "+" : "") + adjusted;
  }

  function amountInWords(value, currency, miah, only, tanween) {
    var code = String(currency || "SAR").trim().toUpperCase();
    if (!CURRENCIES[code]) throw TafqitError("unsupported currency " + repr(currency) + "; use one of " + CODES.join(", "));
    miah = miah || "مائة";
    if (only === undefined) only = true;
    if (tanween === undefined) tanween = true;
    var cur = CURRENCIES[code], per = cur.per, decimals = String(per).length - 1;
    var p = parseAmount(value), warnings = [];
    var isZero = !/[1-9]/.test(p.digits);
    // units = round_half_up(value × per)
    var shift = p.exp + decimals, units, rounded = false;
    if (isZero) units = 0n;
    else if (shift >= 0) {
      if (shift > 40) throw TafqitError("amount must be below 1,000,000,000,000");
      units = BigInt(p.digits) * (10n ** BigInt(shift));
    } else {
      var div = 10n ** BigInt(-shift), n = BigInt(p.digits);
      units = n / div; var r = n % div;
      if (r * 2n >= div) units += 1n;
      rounded = r !== 0n;
    }
    var unitStr = units.toString().padStart(decimals + 1, "0");
    var q = unitStr.slice(0, -decimals) + "." + unitStr.slice(-decimals);
    if (rounded) warnings.push("rounded " + decimalStr(p) + " to " + q + " (" + decimals + " decimals for " + code + ")");
    var mainBig = units / BigInt(per), sub = Number(units % BigInt(per));
    if (mainBig >= BigInt(MAX_AMOUNT)) throw TafqitError("amount must be below 1,000,000,000,000");
    var main = Number(mainBig);

    var ar;
    if (main === 0 && sub === 0) ar = "صفر " + cur.main.form("sing");
    else {
      var pieces = [];
      if (main) pieces.push(countPhrase(main, cur.main, miah));
      if (sub) pieces.push(countPhrase(sub, cur.sub, miah));
      ar = pieces.join(" و");
    }
    if (only) ar = "فقط " + ar + " لا غير";
    if (!tanween) ar = ar.split(TANWEEN).join("");

    function en(n, names) { return englishWords(n) + " " + (n === 1 ? names[0] : names[1]); }
    var enText;
    if (main === 0 && sub === 0) enText = en(0, cur.enMain);
    else if (main && sub) enText = en(main, cur.enMain) + " and " + en(sub, cur.enSub);
    else enText = main ? en(main, cur.enMain) : en(sub, cur.enSub);
    enText = enText[0].toUpperCase() + enText.slice(1);
    if (only) enText += " only";

    return { amount: q, currency: code, main: main, sub: sub, arabic: ar, english: enText, warnings: warnings };
  }

  var api = { MAX_AMOUNT: MAX_AMOUNT, CURRENCIES: CURRENCIES, CODES: CODES, numberWords: numberWords,
    englishWords: englishWords, countPhrase: countPhrase, amountInWords: amountInWords, TafqitError: TafqitError };
  if (typeof module === "object" && module.exports) module.exports = api; else root.Tafqit = api;
})(this);
