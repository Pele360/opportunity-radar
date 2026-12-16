// ZATCA (Saudi e-invoicing) QR payload logic for the free browser tool.
// A line-by-line port of zatca-qr-actor/src/zatca.py; tools/zatca-qr/test.mjs checks that both give
// the same payloads, fields, warnings and errors. Runs in the browser and in Node, no network.
//
// The QR on a Saudi simplified tax invoice holds TLV fields (1 tag byte, 1 length byte counting UTF-8
// BYTES, then the value) in tag order, Base64-encoded: 1 seller name · 2 VAT number · 3 timestamp ·
// 4 total incl. VAT · 5 VAT total (Phase 1), plus 6-9 (hash, signature, public key, ZATCA's
// signature on the key) in Phase 2. This GENERATES Phase 1 payloads and READS tags 1-9. It never
// creates or verifies the Phase 2 cryptographic stamp.
(function (root) {
  "use strict";
  var TAG_NAMES = { 1: "sellerName", 2: "vatNumber", 3: "timestamp", 4: "invoiceTotal", 5: "vatTotal",
    6: "invoiceHash", 7: "signature", 8: "publicKey", 9: "certificateSignature" };
  var TEXT_TAGS = { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 };

  function QrError(msg) { var e = new Error(msg); e.name = "QrError"; return e; }
  function utf8(s) { return new TextEncoder().encode(s); }
  function repr(v) { return typeof v === "string" ? "'" + v + "'" : String(v); }

  // ---------- money: exact decimal strings, rounded half-up to 2 places ----------
  function money(value, field) {
    if (value === null || value === undefined || typeof value === "boolean" ||
        (typeof value === "string" && !value.trim())) throw QrError(field + " is missing");
    var s = String(value).trim().replace(/,/g, "");
    var m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(s);
    if (!m || (m[2] === "" && (m[3] === undefined || m[3] === ""))) throw QrError(field + " is not a number: " + repr(value));
    var digits = (m[2] || "") + (m[3] || ""), scale = (m[3] || "").length - (m[4] ? parseInt(m[4], 10) : 0);
    digits = digits.replace(/^0+(?=\d)/, "");
    var neg = m[1] === "-" && /[1-9]/.test(digits);
    if (neg) throw QrError(field + " can't be negative");
    // value = digits × 10^-scale → cents = round_half_up(value × 100)
    var shift = 2 - scale, cents;
    if (shift >= 0) cents = BigInt(digits) * (10n ** BigInt(shift));
    else {
      var p = 10n ** BigInt(-shift), n = BigInt(digits);
      cents = n / p; if ((n % p) * 2n >= p) cents += 1n;
    }
    var str = cents.toString().padStart(3, "0");
    return str.slice(0, -2) + "." + str.slice(-2);
  }
  function cents(s) { // decimal string → BigInt hundredths (half-up); null if not a number
    try { return BigInt(money(s, "x").replace(".", "")); } catch (e) { return null; }
  }

  // ---------- timestamps ----------
  var TS = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,6}))?)?\s*(Z|z|[+-]\d{2}(?::?\d{2}(?::?\d{2})?)?)?$/;
  function parseTimestamp(value) {
    if (typeof value !== "string" || !value.trim()) throw QrError("timestamp is missing");
    var s = value.trim(), bad = QrError("timestamp must be ISO 8601 like 2026-12-15T14:30:00Z, got " + repr(value));
    if (!/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(s)) throw bad;
    var m = TS.exec(s);
    if (!m) throw bad;
    var y = +m[1], mo = +m[2], d = +m[3], h = +m[4], mi = +m[5], se = m[6] ? +m[6] : 0;
    var dim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    if (y < 1 || mo < 1 || mo > 12 || d < 1 || d > dim || h > 23 || mi > 59 || se > 59) throw bad;
    var off = 0, tz = m[8];
    if (tz && tz !== "Z" && tz !== "z") {
      var t = tz.replace(/:/g, ""), sign = t[0] === "-" ? -1 : 1;
      var oh = +t.slice(1, 3), om = t.length >= 5 ? +t.slice(3, 5) : 0;
      if (oh > 23 || om > 59) throw bad;
      off = sign * (oh * 60 + om);
    }
    var ms = Date.UTC(y, mo - 1, d, h, mi, se) - off * 60000;
    return { ms: ms, hasTz: !!tz };
  }
  function isoZ(ms) { return new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z"); }

  // ---------- checks ----------
  function checkFields(f) {
    var warnings = [], vat = f.vatNumber || "";
    if (/^\d{15}$/.test(vat) && !(vat[0] === "3" && vat[14] === "3"))
      warnings.push("Saudi VAT registration numbers normally start and end with 3; check the number.");
    if (f.invoiceTotal === undefined || f.vatTotal === undefined) return warnings;
    var total = exact(f.invoiceTotal), vatTotal = exact(f.vatTotal);
    if (total === null || vatTotal === null) return warnings;
    if (cmp(vatTotal, total) > 0) warnings.push("VAT total is larger than the invoice total.");
    else if (total.n > 0n) {
      // expected = round_half_up(total × 0.15 / 1.15, 2) = round_half_up(total × 3 / 23, 2)
      var num = total.n * 3n * 100n, den = 23n * (10n ** BigInt(total.s));
      var neg = num < 0n, q = (neg ? -num : num) / den, r = (neg ? -num : num) % den;
      if (r * 2n >= den) q += 1n;
      var exp = { n: neg ? -q : q, s: 2 }, diff = sub(exp, vatTotal);
      if (cmp(abs(diff), { n: 1n, s: 2 }) > 0) {
        var es = exp.n.toString().padStart(3, "0");
        warnings.push("VAT total is not 15% of the pre-VAT amount (that would be " + es.slice(0, -2) + "." + es.slice(-2) +
          "). Fine if the invoice has zero-rated or exempt items.");
      }
    }
    var ts = f.timestamp || "";
    if (ts) {
      try { if (!parseTimestamp(ts).hasTz) warnings.push("Timestamp has no time zone; ZATCA examples use UTC with a trailing Z."); }
      catch (e) { warnings.push(e.message); }
    }
    return warnings;
  }
  // exact decimals {n: BigInt, s: scale} for comparisons on decoded (unrounded) values
  function exact(v) {
    var m = /^\s*([+-]?)(\d*)(?:\.(\d*))?\s*$/.exec(String(v));
    if (!m || (m[2] === "" && !m[3])) return null;
    var n = BigInt((m[2] || "0") + (m[3] || "")); return { n: m[1] === "-" ? -n : n, s: (m[3] || "").length };
  }
  function align(a, b) { var s = Math.max(a.s, b.s); return [a.n * 10n ** BigInt(s - a.s), b.n * 10n ** BigInt(s - b.s), s]; }
  function cmp(a, b) { var x = align(a, b); return x[0] < x[1] ? -1 : x[0] > x[1] ? 1 : 0; }
  function sub(a, b) { var x = align(a, b); return { n: x[0] - x[1], s: x[2] }; }
  function abs(a) { return { n: a.n < 0n ? -a.n : a.n, s: a.s }; }

  function normalizeInvoice(inv, toUtc) {
    if (toUtc === undefined) toUtc = true;
    if (!inv || typeof inv !== "object") throw QrError("each invoice must be an object");
    var name = String(inv.sellerName || "").trim();
    if (!name) throw QrError("sellerName is missing");
    var vat = String(inv.vatNumber || "").replace(/\s/g, "");
    if (!/^\d{15}$/.test(vat)) throw QrError("vatNumber must be the 15-digit VAT registration number, got " + repr(inv.vatNumber));
    var t = parseTimestamp(inv.timestamp);
    var ts = t.hasTz && toUtc ? isoZ(t.ms) : String(inv.timestamp).trim();
    var fields = { sellerName: name, vatNumber: vat, timestamp: ts,
      invoiceTotal: money(inv.invoiceTotal, "invoiceTotal"), vatTotal: money(inv.vatTotal, "vatTotal") };
    for (var tag = 1; tag <= 5; tag++)
      if (utf8(fields[TAG_NAMES[tag]]).length > 255) throw QrError(TAG_NAMES[tag] + " is longer than 255 bytes in UTF-8");
    return fields;
  }

  // ---------- Base64 + TLV ----------
  function b64encode(bytes) {
    var s = ""; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }
  function b64decode(s) {
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(s) || s.length % 4 === 1) throw QrError("QR payload is not valid Base64");
    var bin;
    try { bin = atob(s); } catch (e) { throw QrError("QR payload is not valid Base64"); }
    var out = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function buildQr(fields) {
    var out = [];
    for (var tag = 1; tag <= 5; tag++) {
      var v = utf8(fields[TAG_NAMES[tag]]);
      if (v.length > 255) throw QrError("tag " + tag + " is longer than 255 bytes");
      out.push(tag, v.length); for (var i = 0; i < v.length; i++) out.push(v[i]);
    }
    return b64encode(out);
  }
  function decodeQr(payload) {
    if (typeof payload !== "string" || !payload.trim()) throw QrError("QR payload is empty");
    var s = payload.replace(/\s/g, "");
    s += "====".slice(0, (4 - s.length % 4) % 4);
    var raw = b64decode(s), fields = {}, tags = [], warnings = [], i = 0;
    var dec = new TextDecoder("utf-8", { fatal: true });
    while (i < raw.length) {
      if (i + 2 > raw.length) throw QrError("payload ends in the middle of a tag header at byte " + i);
      var tag = raw[i], length = raw[i + 1], value = raw.subarray(i + 2, i + 2 + length);
      if (value.length !== length) throw QrError("tag " + tag + " says " + length + " bytes but only " + value.length + " are left");
      if (!TAG_NAMES[tag]) throw QrError("unknown tag " + tag + " at byte " + i + "; this is not a ZATCA QR payload");
      if (TEXT_TAGS[tag]) {
        try { fields[TAG_NAMES[tag]] = dec.decode(value); }
        catch (e) { throw QrError("tag " + tag + " (" + TAG_NAMES[tag] + ") is not valid UTF-8 text"); }
      } else fields[TAG_NAMES[tag]] = b64encode(value);
      tags.push(tag); i += 2 + length;
    }
    if (new Set(tags).size !== tags.length) warnings.push("A tag appears more than once.");
    if (tags.some(function (t, k) { return k && t < tags[k - 1]; })) warnings.push("Tags are not in order 1, 2, 3 …; ZATCA requires the fixed order.");
    var missing = [1, 2, 3, 4, 5].filter(function (t) { return tags.indexOf(t) < 0; }).map(function (t) { return TAG_NAMES[t]; });
    if (missing.length) warnings.push("Missing required field(s): " + missing.join(", ") + ".");
    var p2 = tags.filter(function (t) { return t >= 6; }).sort();
    if (p2.length && p2.join() !== "6,7,8,9") warnings.push("Only some Phase 2 tags (6-9) are present; a Phase 2 QR has all four.");
    ["invoiceTotal", "vatTotal"].forEach(function (k) {
      if (k in fields && exact(fields[k]) === null) warnings.push(k + " is not a number: " + repr(fields[k]) + ".");
    });
    if ("vatNumber" in fields && !/^\d{15}$/.test(fields.vatNumber)) warnings.push("vatNumber is not 15 digits.");
    warnings = warnings.concat(checkFields(fields));
    return { fields: fields, tags: tags, phase: p2.length ? 2 : 1, warnings: warnings };
  }

  var api = { TAG_NAMES: TAG_NAMES, normalizeInvoice: normalizeInvoice, buildQr: buildQr, decodeQr: decodeQr,
    checkFields: checkFields, parseTimestamp: parseTimestamp, money: money };
  if (typeof module === "object" && module.exports) module.exports = api; else root.Zatca = api;
})(typeof self !== "undefined" ? self : this);
