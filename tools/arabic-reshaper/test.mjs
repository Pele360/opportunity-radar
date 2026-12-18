// Tests for docs/arabic-reshaper/ (Arabic for Photoshop, Premiere, After Effects, Unity…).
// Run: node tools/arabic-reshaper/test.mjs
// Oracle 1: tools/fix-arabic-text/pdf-vectors.json holds, for 32 Arabic lines, the display order that
//   CHROMIUM's own layout gives (x position of every character) for the joined shapes: our reversed
//   output must equal it exactly, character for character.
// Oracle 2: the "Fix Arabic copied from a PDF" repair must turn our output back into the original.
// Oracle 3: NFKC (Unicode's own decomposition of the shapes) must give back the original letters.
import { createRequire } from "module";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const pdf = require(path.join(root, "docs/fix-arabic-text/pdf.js"));
const R = require(path.join(root, "docs/arabic-reshaper/shape.js"));
const vec = JSON.parse(fs.readFileSync(path.join(root, "tools/fix-arabic-text/pdf-vectors.json"), "utf8"));

let pass = 0, fail = 0;
const check = (name, ok, detail) => { if (ok) pass++; else { fail++; console.error("FAIL " + name + (detail ? " :: " + detail : "")); } };
const show = (s) => JSON.stringify(s);

const visual = vec.cases.filter((c) => c.kind === "visual-forms");
const logicalForms = vec.cases.filter((c) => c.kind === "logical-forms");
check("vectors present", visual.length >= 30 && logicalForms.length === visual.length, visual.length + "");

for (const c of visual) {
  const out = R.convert(c.expect).text;
  check("Chromium layout " + c.expect, out === c.input, show(out) + " vs " + show(c.input));
  check("PDF repair round trip " + c.expect, pdf.fixPdfText(out, { order: "letters" }).text === c.expect);
}
for (const c of logicalForms) {
  check("shapes only " + c.expect, R.convert(c.expect, { reverse: false }).text === c.input);
  check("NFKC gives the letters back " + c.expect,
    Array.from(R.shape(c.expect)).map((ch) => pdf.FORM.has(ch.codePointAt(0)) ? ch.normalize("NFKC").replace(/^ /, "") : ch).join("") === c.expect);
}
// Whole documents: lines stay in order, each converted on its own.
const doc = vec.cases.find((c) => c.kind === "doc-visual-forms");
check("document", R.convert(doc.expect).text === doc.input);
check("CRLF document", R.convert(doc.expect.replace(/\n/g, "\r\n")).text === doc.input);

// Word joining facts that any Arabic reader can check.
const F = (s) => Array.from(s).map((c) => pdf.FORM.get(c.codePointAt(0)) || "-").join(",");
check("بيت = initial, medial, final", F(R.shape("بيت")) === "initial,medial,final", F(R.shape("بيت")));
check("دار: د and ا never join forward, so all isolated", F(R.shape("دار")) === "isolated,isolated,isolated", F(R.shape("دار")));
check("بدر: ب joins د, د does not join ر", F(R.shape("بدر")) === "initial,final,isolated", F(R.shape("بدر")));
check("لا is one ligature", Array.from(R.shape("لا")).length === 1 && R.shape("لا").normalize("NFKC") === "لا");
check("سلام: final lam-alef", F(R.shape("سلام")) === "initial,final,isolated", F(R.shape("سلام")));
check("lone letter isolated", F(R.shape("و")) === "isolated");
check("harakat kept after their letter", R.shape("بَيْت").normalize("NFKC") === "بَيْت");
check("reversed: first letter drawn last", Array.from(R.convert("بيت").text).map((c) => c.normalize("NFKC")).join("") === "تيب");
check("numbers stay left to right", R.convert("رقم 1042").text.startsWith("1042 "), show(R.convert("رقم 1042").text));
check("English stays left to right", R.convert("شركة Pele360 Studio").text.includes("Pele360 Studio"));
check("brackets mirrored for display", R.convert("(مقدمة)").text.startsWith("(") && R.convert("(مقدمة)").text.endsWith(")") ===
  true && Array.from(R.convert("(مقدمة)").text)[1].normalize("NFKC") === "ة");

// Lines with no Arabic are never touched; empty input stays empty.
for (const s of ["Hello world", "Price: $5 (USD)", "", "   ", "12345"]) check("untouched " + show(s), R.convert(s).text === s);
check("counts", R.convert("سلام\nhello\nبيت").arabicLines === 2 && R.convert("سلام\nhello\nبيت").lines === 3);

// Wrapping: on the normal text, before reversing; no line longer than the limit unless one word is.
const long = "تعلم اللغة العربية مجانا على الإنترنت مع دروس قصيرة كل يوم";
for (const n of [10, 15, 20, 30]) {
  const parts = R.wrap(long, n);
  check("wrap " + n + " keeps words", parts.join(" ") === long);
  check("wrap " + n + " length", parts.every((p) => Array.from(p).length <= n || !p.includes(" ")), show(parts));
  const out = R.convert(long, { wrap: n });
  check("wrap " + n + " lines", out.lines === parts.length);
  check("wrap " + n + " each line round-trips", out.text.split("\n").every((l, i) => pdf.fixPdfText(l, { order: "letters" }).text === parts[i]));
}
check("wrap 0 = off", R.convert(long, { wrap: 0 }).lines === 1);

console.log((fail ? "FAILED " : "ok ") + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
