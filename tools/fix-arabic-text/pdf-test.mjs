// Test docs/fix-arabic-text/pdf.js against pdf-vectors.json (made by make-pdf-vectors.mjs from a
// real Chromium PDF + pdftotext and from Chromium's own bidi layout). Runs in CI, no packages.
//   node tools/fix-arabic-text/pdf-test.mjs
import { createRequire } from "module";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const pdf = require(path.resolve(here, "../../docs/fix-arabic-text/pdf.js"));
const { cases } = JSON.parse(fs.readFileSync(path.join(here, "pdf-vectors.json"), "utf8"));

// pdftotext copies every lam-alef ligature as ال. Only the certain cases can be put back, so for
// those inputs a word is also accepted with its lam-alef swapped (السالم for السلام), and the
// page must have said so (lamAlefSuspect).
const swap = (s) => s.replace(/\u0644([\u0627\u0623\u0625\u0622])/g, "$1\u0644");
let checks = 0, fails = 0;
const byKind = {};
function check(ok, msg) { checks++; if (!ok) { fails++; if (fails <= 25) console.log("FAIL", msg); } }

for (const c of cases) {
  const k = (byKind[c.kind] = byKind[c.kind] || { n: 0, exact: 0 });
  k.n++;
  const r = pdf.fixPdfText(c.input);
  const lamCase = /pdftotext/.test(c.kind) && /\u0644[\u0627\u0623\u0625\u0622]/.test(c.expect);
  if (r.text === c.expect) k.exact++;
  // One short line of reversed plain letters can lack any sign of its direction: then auto mode
  // must leave it unchanged (the user picks "reversed letters"), never scramble it.
  const undecided = c.kind === "visual-letters" && r.order === "keep";
  if (undecided) { k.undecided = (k.undecided || 0) + 1; check(r.text === c.input.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ""), `${c.kind}: undecided but changed`); }
  else check(r.order === c.order, `${c.kind}: detected ${r.order}, want ${c.order}\n  in : ${c.input}`);
  if (undecided) {
    check(pdf.fixPdfText(c.input, { order: c.order }).text === c.expect, `${c.kind}: forced ${c.order}\n  in : ${c.input}\n  got: ${pdf.fixPdfText(c.input, { order: c.order }).text}\n  exp: ${c.expect}`);
    continue;
  }
  check(r.text === c.expect || (lamCase && swap(r.text) === swap(c.expect)),
    `${c.kind}: text\n  in : ${c.input}\n  got: ${r.text}\n  exp: ${c.expect}`);
  // A short line with no trace of the swap cannot be told from correct text; longer texts must warn.
  const words = (c.expect.match(/[\u0600-\u06ff]+/g) || []).length;
  if (lamCase && r.text !== c.expect && words >= 12) check(r.lamAlefSuspect, `${c.kind}: lam-alef left swapped without a warning: ${r.text}`);
  // forcing the right order gives the same text
  check(pdf.fixPdfText(c.input, { order: c.order }).text === r.text, `${c.kind}: forced order differs`);
  // the repair is final: running it again changes nothing
  const again = pdf.fixPdfText(r.text);
  check(again.text === r.text && again.order === "keep", `${c.kind}: second run changed the text (${again.order})\n  got: ${again.text}`);
  // invisible direction marks never survive
  check(!/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/.test(r.text), `${c.kind}: direction marks left`);
  // no presentation forms survive
  check(!/[\ufb50-\ufdff\ufe70-\ufefe]/.test(r.text), `${c.kind}: presentation forms left`);
}

// Text with no Arabic is never touched, whatever order is forced.
for (const s of ["Invoice 1042 (paid) 2026/12/18", "cafÃ© ÇáÚÑÈíÉ", "a  b\tc", ""]) {
  for (const order of ["auto", "letters", "words", "keep"]) check(pdf.fixPdfText(s, { order }).text === s, `non-Arabic changed under ${order}: ${s}`);
}
// The lam-alef repair needs proof: correct text with real ال words is left alone.
check(pdf.fixPdfText("قال المدير إن الأعمال ممتازة").text === "قال المدير إن الأعمال ممتازة", "lam-alef repair touched correct text");
check(!pdf.fixPdfText("قال المدير إن الأعمال ممتازة").lamAlefSuspect, "short correct text flagged");
check(!pdf.fixPdfText("السلام عليكم، هذا نص عربي صحيح فيه كلمات كثيرة ولا يحتاج إلى أي إصلاح من أي نوع على الإطلاق").lamAlefSuspect, "long correct text with لا flagged");
check(pdf.fixPdfText("ال التعريف ولا شيء").text === "ال التعريف ولا شيء", "lam-alef repair ran although لا is present");
check(pdf.fixPdfText("ال يوجد إال القليل").text === "لا يوجد إلا القليل", "lam-alef certain cases not repaired");
// Left-to-right / right-to-left marks (LRM, RLM, isolates) are removed in every order mode.
for (const order of ["auto", "letters", "words", "keep"]) {
  const r = pdf.fixPdfText("\u200fمرحبا\u200e بكم \u2067في\u2069 الموقع 2026", { order });
  check(!/[\u200e\u200f\u2066-\u2069]/.test(r.text), `marks left under ${order}: ${JSON.stringify(r.text)}`);
}
check(pdf.fixPdfText("\u200fمرحبا\u200e بكم").text === "مرحبا بكم", "RLM/LRM not removed from correct text");
// Harakat as presentation forms (ﹰ = space + fathatan) become bare marks, no stray spaces.
check(pdf.unshape("\ufe8e\ufe70").text === "\u0627\u064b", "isolated harakah form left a space");
check(pdf.unshape("\ufe77").text === "\u064e", "tatweel harakah form left a tatweel");

Object.keys(byKind).forEach((k) => console.log(`  ${k}: ${byKind[k].exact}/${byKind[k].n} exact` + (byKind[k].undecided ? `, ${byKind[k].undecided} left unchanged by auto (correct when forced)` : "")));
console.log(fails ? `${fails} of ${checks} checks FAILED` : `pdf.js: ${checks} checks OK (${cases.length} vectors)`);
process.exit(fails ? 1 : 0);
