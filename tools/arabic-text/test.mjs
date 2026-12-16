// Checks the Remove Tashkeel browser tool's logic (docs/remove-tashkeel/normalize.js) against vectors made
// by the Arabic Text Normalizer Apify Actor's tested Python code (tools/arabic-text/make_vectors.py).
//   node tools/arabic-text/test.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const A = require(path.resolve(here, "../../docs/remove-tashkeel/normalize.js"));
const V = JSON.parse(fs.readFileSync(path.join(here, "vectors.json"), "utf8"));

const opts = (extra) => ({ ...A.DEFAULTS, ...extra });
const sha = (lines) => crypto.createHash("sha256").update(lines.join("\n"), "utf8").digest("hex");

let n = 0;
for (const v of V.rows) {
  assert.deepEqual(A.process(v.text, opts(v.options)), v.expect, "row " + JSON.stringify({ text: v.text, options: v.options }));
  n++;
}
for (const v of V.buckwalter) {
  assert.equal(A.toBuckwalter(v.text), v.buckwalter, "buckwalter " + v.text);
  assert.equal(A.fromBuckwalter(v.buckwalter), v.back, "from buckwalter " + v.text);
  n += 2;
}
for (const v of V.simple) { assert.equal(A.toSimple(v.text), v.simple, "simple " + v.text); n++; }

function charLine(text, o) {
  const r = A.process(text, o);
  return [r.normalized, String(r.characters), String(r.words), r.arabicLetterRatio.toFixed(3),
    String(r.isArabic), String(r.diacriticsRemoved), r.transliteration || ""].join("\t");
}
for (const [name, [lo, hi]] of Object.entries(V.blocks)) {
  const cps = [];
  for (let c = lo; c <= hi; c++) if (c < 0xd800 || c > 0xdfff) cps.push(c);
  V.options.forEach((extra, i) => {
    const o = opts(extra);
    const alone = cps.map((c) => charLine(String.fromCodePoint(c), o));
    const between = cps.map((c) => charLine("ب" + String.fromCodePoint(c) + "ب", o));
    const key = `${name} / options ${i}`;
    if (sha(alone.concat(between)) !== V.digests[key]) {
      throw new Error("digest mismatch: " + key + " (Unicode " + process.versions.unicode + ")");
    }
    n += cps.length * 2;
  });
}
console.log("normalize.js OK: " + n + " checks against the Actor's Python logic");
