// Tests the CSV part of the Remove Tashkeel page (docs/remove-tashkeel/bulk.js): decoding (UTF-8, UTF-16,
// Windows-1256), CSV reading/writing, the Arabic-column guess, the free/Pro row limits, and that every cleaned
// cell equals what the paste box gives (normalize.js, itself checked against the Actor's Python by test.mjs).
// The written CSV is read back with Python's csv module.
//   node tools/arabic-text/bulk-test.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const docs = path.resolve(here, "../../docs/remove-tashkeel");
const A = require(path.join(docs, "normalize.js"));
const B = require(path.join(docs, "bulk.js"));
let n = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const ok = (c, m) => { assert.ok(c, m); n++; };

const TASHKEEL = { removeDiacritics: true, removeTatweel: false, normalizeAlef: false, normalizeYa: false, normalizeTaMarbuta: false,
  normalizeHamza: false, removePunctuation: false, collapseWhitespace: false, digits: "keep", transliteration: "none" };
const CLEAN = { ...A.DEFAULTS, transliteration: "none" };

// ---------- decoding ----------
const enc = new TextEncoder();
eq(B.decodeBytes(enc.encode("\uFEFFاسم,x")), { text: "اسم,x", encoding: "UTF-8" }, "UTF-8 BOM stripped");
eq(B.decodeBytes(enc.encode("اسم,x")), { text: "اسم,x", encoding: "UTF-8" });
{
  const s = "مُحَمَّد,1\r\n";
  const le = Buffer.concat([Buffer.from([0xFF, 0xFE]), Buffer.from(s, "utf16le")]);
  eq(B.decodeBytes(new Uint8Array(le)), { text: s, encoding: "UTF-16" }, "UTF-16 LE");
  const be = Buffer.from(s, "utf16le"); be.swap16();
  eq(B.decodeBytes(new Uint8Array(Buffer.concat([Buffer.from([0xFE, 0xFF]), be]))), { text: s, encoding: "UTF-16" }, "UTF-16 BE");
}
// Windows-1256 bytes for "محمد,أحمد" (from Python's cp1256 codec)
{
  const bytes = execFileSync("python3", ["-I", "-c", "import sys; sys.stdout.buffer.write('محمد,أحمد\\r\\n'.encode('cp1256'))"]);
  eq(B.decodeBytes(new Uint8Array(bytes)), { text: "محمد,أحمد\r\n", encoding: "Windows-1256" }, "Windows-1256 fallback");
}

// ---------- CSV reader ----------
const P = (t) => B.parseCsv(t);
eq(P("a,b\r\n1,2\r\n"), { rows: [["a", "b"], ["1", "2"]], delimiter: "," });
eq(P("\uFEFFa;b\n1;2"), { rows: [["a", "b"], ["1", "2"]], delimiter: ";" }, "BOM + semicolon, no final newline");
eq(P("a\tb\n1\t2\n\n\n"), { rows: [["a", "b"], ["1", "2"]], delimiter: "\t" }, "trailing blank lines dropped");
eq(P("a,b\n\n1,2\n").rows, [["a", "b"], [""], ["1", "2"]], "blank line inside the file is kept");
eq(P('a,b\n"x, ""y""\nz",2').rows, [["a", "b"], ['x, "y"\nz', "2"]], "quotes, delimiter and newline inside a cell");
eq(P('"a;b",c\n1,2').delimiter, ",", "delimiter inside quotes ignored when detecting");
eq(P("a,b\n1,\n").rows, [["a", "b"], ["1", ""]], "empty last cell");
eq(P('a\n""').rows, [["a"]], "a blank last row is dropped even when quoted");
eq(P('a\n"",x').rows, [["a"], ["", "x"]], "quoted empty first cell");
eq(P("").rows, []);
eq(P("single").rows, [["single"]]);
eq(P("a\rb\r").rows, [["a"], ["b"]], "old Mac CR line ends");

// ---------- writer: round trip ----------
const tricky = [["الاسم", "note"], ['قال "مرحبا"', "a,b"], ["سطر\nثان", "x;y"], ["", " spaced "], ["=1+1", "\t"]];
for (const d of [",", ";", "\t"]) {
  const csv = B.writeCsv(tricky, d);
  ok(csv.startsWith("\uFEFF") && csv.endsWith("\r\n"), "BOM + CRLF");
  eq(P(csv).rows, tricky.map((r) => r), "round trip with " + JSON.stringify(d));
  eq(P(csv).delimiter, d, "delimiter kept " + JSON.stringify(d));
}

// ---------- column guess ----------
eq(B.arabicColumns([["id", "name", "city", "mixed"], ["1", "مُحَمَّد", "Riyadh", "x"], ["2", "أحمد", "Jeddah", "سارة"], ["3", "", "Dammam", "y"], ["4", "Ali", "Abha", "z"]]),
  [1], "name column 2/3 Arabic → checked; mixed 1/4 → not");
eq(B.arabicColumns([["a"]]), [], "header only");
eq(B.columnNames(["name", " ", "", "مدينة"]), ["name", "column 2", "column 3", "مدينة"]);

// ---------- cleaning ----------
const rows = [["id", "name", "notes"], ["1", "مُحَمَّدٌ", "شُكْراً\nجَزِيلاً"], ["2", "أحمد", ""], ["3", "Ali", "ok"]];
{
  const r = B.cleanRows(A, rows, [1, 2], TASHKEEL, { keepLines: true, replace: false, limit: 100 });
  eq(r.rows[0], ["id", "name", "name_clean", "notes", "notes_clean"], "add mode header");
  eq(r.rows[1], ["1", "مُحَمَّدٌ", "محمد", "شُكْراً\nجَزِيلاً", "شكرا\nجزيلا"], "add mode row, line break kept");
  eq(r.rows[2], ["2", "أحمد", "أحمد", "", ""], "tashkeel-only keeps letters");
  eq([r.total, r.done, r.limited, r.changed], [3, 3, false, 2]);
  eq(r.marks, A.countDiacritics("مُحَمَّدٌ") + A.countDiacritics("شُكْراً\nجَزِيلاً"), "marks counted");
}
{
  const r = B.cleanRows(A, rows, [1], CLEAN, { keepLines: true, replace: true, limit: 100 });
  eq(r.rows[0], ["id", "name", "notes"], "replace mode header");
  eq(r.rows.map((x) => x[1]), ["name", "محمد", "احمد", "Ali"], "clean mode unifies alef");
}
{
  const r = B.cleanRows(A, rows, [1], { ...CLEAN, transliteration: "buckwalter" }, { keepLines: true, replace: false, limit: 100 });
  eq(r.rows[0], ["id", "name", "name_clean", "name_latin", "notes"], "latin column added");
  eq(r.rows[1].slice(1, 4), ["مُحَمَّدٌ", "محمد", "mHmd"]);
}
{ // keepLines off: whole cell is one text, so "Tidy spaces" joins the lines
  const r = B.cleanRows(A, rows, [2], CLEAN, { keepLines: false, replace: true, limit: 100 });
  eq(r.rows[1][2], "شكرا جزيلا");
  const k = B.cleanRows(A, rows, [2], CLEAN, { keepLines: true, replace: true, limit: 100 });
  eq(k.rows[1][2], "شكرا\nجزيلا");
}
// every cleaned cell equals the paste box's per-line result, for all three presets, on a mixed corpus
{
  const corpus = ["بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ", "محـــمد  أحمد إبراهيم", "مصطفى کتاب ١٢٣ ۴۵۶", "مدرسة مسؤول رئيس، نعم؟",
    "Hello, world", "", "  مسافات  ", "قرآن ٱلْكِتَٰبُ ۖ", "line1\nسطرٌ٢", "=SUM(A1)", "+966 ٥٠"];
  const presets = { TASHKEEL, CLEAN, FUZZY: { ...CLEAN, normalizeTaMarbuta: true, normalizeHamza: true, removePunctuation: true } };
  const data = [["t"]].concat(corpus.map((c) => [c]));
  for (const [name, o] of Object.entries(presets)) {
    const r = B.cleanRows(A, data, [0], o, { keepLines: true, replace: false, limit: 1000 });
    corpus.forEach((c, i) => {
      const expect = c.split(/\r\n|\r|\n/).map((l) => A.process(l, o).normalized).join("\n");
      eq(r.rows[i + 1][1], expect === c ? c : B.guard(expect), name + " " + JSON.stringify(c));
    });
  }
}
// formula guard only on cells we produce, never on the user's own cells
{
  const r = B.cleanRows(A, [["a"], ["=مُحَمَّد"], ["=1+1"], ["@x"]], [0], TASHKEEL, { keepLines: true, replace: false, limit: 10 });
  eq(r.rows[1], ["=مُحَمَّد", "'=محمد"], "changed cell starting with = gets an apostrophe");
  eq(r.rows[2], ["=1+1", "=1+1"], "unchanged cell copied as is");
  eq(r.rows[3], ["@x", "@x"]);
}
// ragged rows, header shorter than data, out-of-range columns
{
  const r = B.cleanRows(A, [["a"], ["1", "مُحَمَّد"], ["2"]], [1], TASHKEEL, { keepLines: true, replace: false, limit: 10 });
  eq(r.rows, [["a", "", "column 2_clean"], ["1", "مُحَمَّد", "محمد"], ["2", "", ""]]);
  eq(B.cleanRows(A, rows, [9], TASHKEEL, { keepLines: true, limit: 10 }).error, "Pick at least one column to clean.");
  eq(B.cleanRows(A, rows, [], TASHKEEL, { keepLines: true, limit: 10 }).error, "Pick at least one column to clean.");
  eq(B.cleanRows(A, [], [0], TASHKEEL, { keepLines: true, limit: 10 }).error, "The file is empty.");
}
// limits: free 100 rows, Pro 100,000; blank rows inside the file stay in place
{
  const big = [["name"]].concat(Array.from({ length: 250 }, (_, i) => [i % 50 === 0 ? "" : "مُحَمَّد " + i]));
  const f = B.cleanRows(A, big, [0], TASHKEEL, { keepLines: true, replace: true, limit: B.FREE_LIMIT });
  eq([B.FREE_LIMIT, f.done, f.total, f.limited, f.rows.length], [100, 100, 250, true, 101], "free limit");
  eq(f.rows[51], [""], "blank row 50 kept in place");
  const p = B.cleanRows(A, big, [0], TASHKEEL, { keepLines: true, replace: true, limit: B.PRO_LIMIT });
  eq([B.PRO_LIMIT, p.done, p.limited, p.rows[250][0]], [100000, 250, false, "محمد 249"], "Pro limit");
}
// end to end: bytes in → CSV out → Python's csv module reads the same table
{
  const src = "\uFEFFid;الاسم;ملاحظة\r\n1;مُحَمَّدٌ;\"سطرٌ\nثانٍ\"\r\n2;\"أحمد; علي\";=1\r\n";
  const dec = B.decodeBytes(enc.encode(src)), p = B.parseCsv(dec.text);
  eq(p.delimiter, ";");
  const cols = B.arabicColumns(p.rows);
  eq(cols, [1, 2], "Arabic columns guessed");
  const r = B.cleanRows(A, p.rows, cols, TASHKEEL, { keepLines: true, replace: false, limit: B.FREE_LIMIT });
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "tn-")), "out.csv");
  fs.writeFileSync(file, B.writeCsv(r.rows, p.delimiter), "utf8");
  const py = execFileSync("python3", ["-I", "-c",
    "import csv,json,sys\nwith open(sys.argv[1], encoding='utf-8-sig', newline='') as f: print(json.dumps(list(csv.reader(f, delimiter=';')), ensure_ascii=False))", file], { encoding: "utf8" });
  eq(JSON.parse(py), [["id", "الاسم", "الاسم_clean", "ملاحظة", "ملاحظة_clean"],
    ["1", "مُحَمَّدٌ", "محمد", "سطرٌ\nثانٍ", "سطر\nثان"],
    ["2", "أحمد; علي", "أحمد; علي", "=1", "=1"]], "Python csv reads the written file");
}

console.log("tashkeel CSV bulk: " + n + " checks OK");
