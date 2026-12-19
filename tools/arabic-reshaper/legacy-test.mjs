// Tests how card 2 of docs/arabic-reshaper/ reads old Windows code-page files (no BOM, not UTF-8):
// Hebrew Windows-1255 must not be read as Arabic Windows-1256 any more, and Arabic / Persian / Urdu
// Windows-1256 files must still be read as before.
//   1. legacy-vectors.json: files written by Python's cp1255 / cp1256 codecs (independent encoder). Each
//      must be read in its own code page, decode to exactly the Python text, and give byte-identical output
//      to the same text saved as UTF-8 with BOM.
//   2. Every Arabic-script and Hebrew line of the page's other test corpora as a one-line file (the hardest
//      case: least text to go on) must pick the right code page.
//   3. The old reader (always Windows-1256) must fail on the Hebrew files, so this test would catch a revert.
//   node tools/arabic-reshaper/legacy-test.mjs
import { createRequire } from "module";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const docs = path.join(root, "docs");
const R = require(path.join(docs, "arabic-reshaper/shape.js"));
const B = require(path.join(docs, "arabic-reshaper/batch.js"));
const fix = require(path.join(docs, "fix-arabic-text/fix.js"));
const names = require(path.join(docs, "fix-arabic-text/batch.js"));
const csv = require(path.join(docs, "assets/csv.js"));
const Z = require(path.join(docs, "assets/zip.js"));
const lib = { R, fix, names };

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const utf8Bom = (t) => Uint8Array.from([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(t)]);
const LABEL = { cp1255: "Windows-1255 (Hebrew Windows)", cp1256: "Windows-1256 (Arabic Windows)" };
const WHATWG = { cp1255: "windows-1255", cp1256: "windows-1256" };

// ---------- 1. Python-encoded files ----------
const V = JSON.parse(fs.readFileSync(path.join(root, "tools/arabic-reshaper/legacy-vectors.json"), "utf8")).cases;
ok(V.length >= 12, "vectors present");
ok(V.some((c) => c.codepage === "cp1255") && V.some((c) => c.codepage === "cp1256"), "both code pages covered");
for (const c of V) {
  const bytes = Uint8Array.from(Buffer.from(c.b64, "base64"));
  const d = B.decodeLegacy(fix, bytes);
  if (c.script === "none") {
    eq(d.encoding, "utf-8", c.name + ": plain ASCII stays UTF-8");
  } else {
    eq(d.encoding, WHATWG[c.codepage], c.name + ": code page");
    const other = c.codepage === "cp1255" ? "windows-1256" : "windows-1255";
    const alt = new TextDecoder(other).decode(bytes);
    ok(B.goodWords(d.text, c.codepage === "cp1255" ? /^[\u05D0-\u05EA]/ : /^[\u0621-\u06D5]/) > 0, c.name + ": letters found");
    ok(alt !== c.text, c.name + ": the other code page really reads it differently");
  }
  eq(d.text, c.text, c.name + ": browser decoder = Python text");
  const got = B.reshapeOne(lib, c.name, bytes, {});
  const want = B.reshapeOne(lib, c.name, utf8Bom(c.text), {});
  eq(got.text, want.text, c.name + ": same output as the UTF-8 file");
  eq(Buffer.from(got.bytes), Buffer.from(want.bytes), c.name + ": same bytes saved");
  eq(got.arabicLines, want.arabicLines, c.name + ": same line count");
  eq(got.status, c.script === "none" ? "no right-to-left text found" : "reshaped", c.name + ": status");
  if (c.script !== "none") {
    eq(got.readAs, LABEL[c.codepage], c.name + ": report says which code page");
    ok(/saved as UTF-8/.test(got.note), c.name + ": note");
  }
  // shapes-only and wrapped settings follow the same text
  eq(B.reshapeOne(lib, c.name, bytes, { reverse: false, wrap: 20 }).text,
     B.reshapeOne(lib, c.name, utf8Bom(c.text), { reverse: false, wrap: 20 }).text, c.name + ": other settings");
}

// ---------- 2. every one-line file from the other corpora ----------
function encoder(label) { // single-byte table from the browser's own decoder (byte → char), inverted
  const dec = new TextDecoder(label), map = new Map();
  for (let b = 0x80; b < 256; b++) { const ch = dec.decode(Uint8Array.of(b)); if (ch !== "\uFFFD" && !map.has(ch)) map.set(ch, b); }
  return (text) => {
    const out = [];
    for (const ch of text) {
      const cp = ch.codePointAt(0);
      if (cp < 0x80) out.push(cp); else if (map.has(ch)) out.push(map.get(ch)); else return null;
    }
    return Uint8Array.from(out);
  };
}
const enc1255 = encoder("windows-1255"), enc1256 = encoder("windows-1256");
// how old Windows-1256 files store Persian/Urdu text that has no own byte there
const legacyPersian = (t) => t.replace(/\u06CC/g, "\u064A").replace(/\u06A9/g, "\u0643").replace(/\u06D4/g, ".").replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
const scripts = JSON.parse(fs.readFileSync(path.join(root, "tools/arabic-reshaper/scripts-vectors.json"), "utf8")).cases;
const pdfv = JSON.parse(fs.readFileSync(path.join(root, "tools/fix-arabic-text/pdf-vectors.json"), "utf8")).cases;
const arabicLines = [...new Set([
  ...pdfv.filter((c) => c.kind === "logical").map((c) => c.input),
  ...scripts.filter((c) => c.lang !== "he").map((c) => legacyPersian(c.input)),
  ...V.filter((c) => c.codepage === "cp1256" && c.script === "arabic").flatMap((c) => c.text.split(/\r?\n/)).filter((l) => /[\u0600-\u06FF]/.test(l)),
])];
const hebrewLines = [...new Set([
  ...scripts.filter((c) => c.lang === "he").map((c) => c.input),
  ...V.filter((c) => c.codepage === "cp1255").flatMap((c) => c.text.split(/\r?\n/)).filter((l) => /[\u05D0-\u05EA]/.test(l)),
])];
let tried = { ar: 0, he: 0 };
const ambiguousLines = [];
const words = (t) => t.match(/[^\s\x00-\x7F\u060C\u061B\u061F\u00AB\u00BB\u2013\u2014\u2026]+/g) || [];
const AR_WORD = /^[\u0621-\u063A\u0641-\u064A][\u0621-\u063A\u0640-\u065F]*$/;
function ambiguous(bytes) {
  const ar = words(new TextDecoder("windows-1256").decode(bytes));
  return ar.length > 0 && ar.every((w) => AR_WORD.test(w) && !/[\u0629\u0649]./.test(w));
}
for (const line of arabicLines) {
  const b = enc1256(line);
  if (!b) continue;
  tried.ar++;
  const d = B.decodeLegacy(fix, b);
  if (d.encoding === "utf-8") continue; // pure ASCII line
  eq(d.encoding, "windows-1256", "Arabic line stays 1256: " + line);
  eq(d.text, line, "decoded: " + line);
}
for (const line of hebrewLines) {
  const b = enc1255(line);
  if (!b) continue;
  tried.he++;
  const d = B.decodeLegacy(fix, b);
  if (d.encoding === "windows-1256" && ambiguous(b)) { ambiguousLines.push(line); continue; }
  eq(d.encoding, "windows-1255", "Hebrew line read as 1255: " + line);
  eq(d.text, line, "decoded: " + line);
}
// A line is truly ambiguous when every one of its words is also a well-spelled Arabic word in Windows-1256
// (זה = «ون»): no reader can tell them apart, and those stay Windows-1256 as before. Real files hold many
// lines, so they are settled by the other lines (see hebrew-short-words.txt above). Must stay rare.
ok(ambiguousLines.length <= Math.floor(tried.he / 10), "ambiguous one-line Hebrew files are rare: " + ambiguousLines.join(" | "));
ok(tried.ar >= 40, "enough one-line Arabic files (" + tried.ar + ")");
ok(tried.he >= 15, "enough one-line Hebrew files (" + tried.he + ")");

// ---------- 3. the old reader fails the Hebrew files ----------
let oldWrong = 0;
for (const c of V.filter((c) => c.codepage === "cp1255")) {
  const old = fix.decodeBytes(Uint8Array.from(Buffer.from(c.b64, "base64")), "auto");
  if (old.encoding === "windows-1256" && old.text !== c.text) oldWrong++;
}
eq(oldWrong, V.filter((c) => c.codepage === "cp1255").length, "every Hebrew file was garbled before this fix");

// ---------- a mixed batch: report lists the code page per file ----------
const files = V.map((c) => ({ name: c.name, bytes: Uint8Array.from(Buffer.from(c.b64, "base64")) }));
const res = B.build(lib, csv, Z, files, { limit: B.PRO_LIMIT, date: new Date(2026, 11, 19, 7, 0, 0) });
eq(res.entries.length, V.length, "every file in the ZIP");
const report = csv.parseCsv(B.reportCsv(csv, res.rows));
const table = Array.isArray(report) ? report : report.rows;
const head = table[0];
const rows = table.slice(1).filter((r) => r.length > 1);
eq(rows.length, V.length, "one report row per file");
const ra = head.indexOf("read_as");
ok(ra >= 0, "read_as column");
V.forEach((c, i) => {
  if (c.script !== "none") eq(rows[i][ra], LABEL[c.codepage], "report row " + c.name);
});

console.log("arabic-reshaper legacy code pages: " + n + " checks passed (" + V.length + " Python files, " + tried.ar + " Arabic + " + tried.he + " Hebrew one-line files, " + ambiguousLines.length + " ambiguous)");
