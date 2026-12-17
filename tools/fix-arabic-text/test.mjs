// Checks docs/fix-arabic-text/fix.js against vectors made by Python's codecs (make_vectors.py).
//   node tools/fix-arabic-text/test.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const F = createRequire(import.meta.url)(path.join(here, "../../docs/fix-arabic-text/fix.js"));
const V = JSON.parse(fs.readFileSync(path.join(here, "vectors.json"), "utf8"));
let pass = 0, fail = 0;
function check(ok, what) { if (ok) pass++; else { fail++; console.log("FAIL", what); } }

for (const c of V.cases) {
  const r = F.fixText(c.garbled);
  check(r.text === c.want, `${c.kind}: ${JSON.stringify(c.garbled).slice(0, 60)} -> ${JSON.stringify(r.text).slice(0, 60)}`);
  if (["correct", "latin", "lost"].includes(c.kind)) check(r.changed === 0, `${c.kind} changed something: ${c.garbled}`);
  else check(r.changed > 0, `${c.kind} reported no change`);
  if (c.kind === "T1-stripped") check(r.guessed > 0, "stripped case must report guessed letters");
  else check(r.guessed === 0, `${c.kind} guessed letters it should not`);
  if (c.kind === "lost") check(r.lost === true, "lost text must be flagged");
  else check(r.lost === false, `${c.kind} wrongly flagged as lost`);
  // Idempotent: fixing the fixed text changes nothing.
  check(F.fixText(r.text).text === r.text, `${c.kind} not idempotent`);
}

for (const f of V.files) {
  const bytes = Uint8Array.from(Buffer.from(f.hex, "hex"));
  const r = F.fixFile(bytes, "auto");
  check(r.encoding === f.enc, `file ${f.kind}: encoding ${r.encoding} != ${f.enc}`);
  check(r.text === f.want, `file ${f.kind}: text differs`);
  const out = Buffer.from(r.bytes);
  check(out[0] === 0xef && out[1] === 0xbb && out[2] === 0xbf, `file ${f.kind}: output has no UTF-8 BOM`);
  check(out.subarray(3).toString("utf8") === f.want, `file ${f.kind}: output bytes are not the text in UTF-8`);
  // Re-opening our own output gives the same text.
  check(F.fixFile(r.bytes, "auto").text === f.want, `file ${f.kind}: output does not round-trip`);
}

// Fuzz: every pair of accented Latin-1 letters inside a word must be left alone
// (two Latin letters can never be valid UTF-8, and a lone pair is too short for the T3 rule).
let fuzzBad = 0;
for (let a = 0xc0; a <= 0xff; a++) for (let b = 0xc0; b <= 0xff; b++) {
  if (a === 0xd7 || a === 0xf7 || b === 0xd7 || b === 0xf7) continue; // × ÷ are not letters
  const w = "x" + String.fromCharCode(a, b) + "y " + String.fromCharCode(a) + "s";
  if (F.fixText(w).text !== w) fuzzBad++;
}
check(fuzzBad === 0, `${fuzzBad} accented Latin letter pairs were changed`);

// Forced encodings and edge cases.
check(F.decodeBytes(new Uint8Array([]), "auto").text === "", "empty file");
check(F.fixText("").text === "" && F.fixText("").changed === 0, "empty text");
check(F.decodeBytes(Buffer.from("ÇáÚÑÈíÉ", "latin1"), "windows-1256").text === "العربية", "forced windows-1256");

console.log(`${pass} checks passed, ${fail} failed (${V.cases.length} text cases, ${V.files.length} file cases)`);
process.exit(fail ? 1 : 0);
