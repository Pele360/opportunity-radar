// Tests for the Persian, Urdu and Hebrew support of docs/arabic-reshaper/shape.js.
// Run: node tools/arabic-reshaper/scripts-test.mjs
// Vectors: tools/arabic-reshaper/scripts-vectors.json, made by make-scripts-vectors.mjs (local only):
//   expect = display order Chromium's own layout gives, AND pixel-identical (≤4% ink, 0 on 28 of 29
//   lines) to Chromium drawing the original line right to left, while a version with unjoined
//   letters differs clearly. So both the order and every letter shape were checked by the browser.
import { createRequire } from "module";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const pdf = require(path.join(root, "docs/fix-arabic-text/pdf.js"));
const R = require(path.join(root, "docs/arabic-reshaper/shape.js"));
const B = require(path.join(root, "docs/arabic-reshaper/batch.js"));
const vec = JSON.parse(fs.readFileSync(path.join(root, "tools/arabic-reshaper/scripts-vectors.json"), "utf8"));

let pass = 0, fail = 0;
const check = (name, ok, detail) => { if (ok) pass++; else { fail++; console.error("FAIL " + name + (detail ? " :: " + detail : "")); } };
const show = (s) => JSON.stringify(s);
const F = (s) => Array.from(s).map((c) => pdf.FORM.get(c.codePointAt(0)) || "-").join(",");
const letters = (s) => Array.from(s).map((c) => (pdf.FORM.has(c.codePointAt(0)) ? c.normalize("NFKC") : c)).join("");

const by = (l) => vec.cases.filter((c) => c.lang === l);
check("vectors present", by("fa").length >= 10 && by("ur").length >= 8 && by("he").length >= 8 && by("ar").length >= 2);
for (const c of vec.cases) {
  check("display order + shapes " + c.lang + " " + c.input, R.convert(c.input).text === c.expect, show(R.convert(c.input).text) + " vs " + show(c.expect));
  check("shapes only " + c.lang + " " + c.input, R.convert(c.input, { reverse: false }).text === c.shapes);
  check("pixel-checked when made " + c.input, c.pixels.differ / c.pixels.ink <= 0.04);
  // shapes only = the same letters in the same order (ZWNJ dropped, since the shapes now say it)
  check("letters kept " + c.input, letters(c.shapes) === c.input.replace(/\u200c/g, ""), show(letters(c.shapes)));
  check("converted line counted " + c.input, R.convert(c.input).arabicLines === 1);
}
// The whole set as one document, and with CRLF line ends.
const doc = vec.cases.map((c) => c.input).join("\n");
check("document", R.convert(doc).text === vec.cases.map((c) => c.expect).join("\n"));
check("CRLF document", R.convert(doc.replace(/\n/g, "\r\n")).text === vec.cases.map((c) => c.expect).join("\n"));

// Joining facts a Persian or Urdu reader can check.
check("پ initial/medial/final: پپپ", F(R.shape("پپپ")) === "initial,medial,final", F(R.shape("پپپ")));
check("گچ: گ initial, چ final", F(R.shape("گچ")) === "initial,final");
check("ژ joins only to the right: بژب", F(R.shape("بژب")) === "initial,final,isolated", F(R.shape("بژب")));
check("Farsi yeh ی in the middle: بیت", F(R.shape("بیت")) === "initial,medial,final" && R.shape("بیت").normalize("NFKC") === "بیت");
check("keheh ک: کتاب", F(R.shape("کتاب")) === "initial,medial,final,isolated", F(R.shape("کتاب")));
check("Urdu heh goal ہ after ی: یہ", F(R.shape("یہ")) === "initial,final", F(R.shape("یہ")));
check("Urdu yeh barree ے final: ہے", F(R.shape("ہے")) === "initial,final", F(R.shape("ہے")));
check("Urdu ٹ ڈ ڑ ں ھ have shapes", ["ٹ", "ڈ", "ڑ", "ں", "ھ"].every((c) => F(R.shape(c)) === "isolated"));
check("ۀ (heh with yeh above) final after ن: نۀ", F(R.shape("نۀ")) === "initial,final", F(R.shape("نۀ")));
check("alef maksura ى joins forward like Chromium: ىب", F(R.shape("ىب")) === "initial,final");
check("Arabic ى at word end unchanged: على", F(R.shape("على")) === "initial,medial,final");
// Zero-width non-joiner (Persian half-space)
check("ZWNJ stops joining: می‌خواهم", F(R.shape("می\u200cخواهم")).startsWith("initial,final,initial"), F(R.shape("می\u200cخواهم")));
check("ZWNJ dropped from output", !R.shape("می\u200cخواهم").includes("\u200c") && !R.convert("می\u200cخواهم").text.includes("\u200c"));
check("without ZWNJ the letters join: میخواهم", F(R.shape("میخواهم")).startsWith("initial,medial,medial"), F(R.shape("میخواهم")));
check("Persian digits stay left to right", R.convert("سال ۱۴۰۵").text.startsWith("۱۴۰۵ "), show(R.convert("سال ۱۴۰۵").text));
// Hebrew: order only, points stay on their letter, final letters untouched
check("Hebrew reversed", R.convert("שלום").text === "םולש");
check("Hebrew shapes-only = unchanged", R.convert("שָׁלוֹם", { reverse: false }).text === "שָׁלוֹם");
check("Hebrew points stay after their letter", R.convert("שָׁלוֹם").text === "םוֹלשָׁ", show(R.convert("שָׁלוֹם").text));
check("Hebrew numbers + English stay LTR", R.convert("ברוכים הבאים ל-Pele360 2026").text.includes("Pele360 2026") || R.convert("ברוכים הבאים ל-Pele360 2026").text.startsWith("2026"));
check("Hebrew brackets mirrored", R.convert("(עולם)").text === "(םלוע)");
check("Hebrew line counted, 0 shapes", R.convert("שלום").arabicLines === 1 && R.convert("שלום").shaped === 0);
check("Hebrew presentation forms count as Hebrew", R.hasArabic("\ufb2a"));
// Mixed Arabic + Hebrew lines are reordered as one right-to-left line
check("Arabic + Hebrew line", R.convert("سلام שלום").text === "םולש " + Array.from(R.shape("سلام")).reverse().join(""));
// Lines with no right-to-left text are never touched
for (const s of ["Hello world", "Привет мир", "Ελληνικά 123", "日本語"]) check("untouched " + s, R.convert(s).text === s && !R.hasArabic(s));

// Subtitle files: Persian and Hebrew cues go through card 2 (batch.js) too.
if (B && B.reshapeText) {
  const srt = "1\r\n00:00:01,000 --> 00:00:02,000\r\n<i>می\u200cخواهم</i>\r\n\r\n2\r\n00:00:03,000 --> 00:00:04,000\r\nשלום עולם\r\n";
  const r = B.reshapeText(R, srt, { subtitle: true });
  check("srt: 2 lines converted", r.arabicLines === 2, r.arabicLines + "");
  check("srt: timings + CRLF kept", r.text.includes("00:00:01,000 --> 00:00:02,000\r\n") && r.text.split("\r\n").length === srt.split("\r\n").length);
  check("srt: Hebrew cue reversed", r.text.includes("\r\nםלוע םולש\r\n"));
} else check("batch.js exports reshapeText", false);

console.log((fail ? "FAILED " : "ok ") + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
