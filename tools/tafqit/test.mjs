// Checks the Amount in Words browser tool's logic (docs/amount-in-words/tafqit.js) against vectors made
// by the tafqit Apify Actor's tested Python code (tools/tafqit/make_vectors.py).
//   node tools/tafqit/test.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const T = require(path.resolve(here, "../../docs/amount-in-words/tafqit.js"));
const V = JSON.parse(fs.readFileSync(path.join(here, "vectors.json"), "utf8"));

function run(fn) { try { return { ok: fn() }; } catch (e) { if (e.name !== "TafqitError") throw e; return { error: e.message }; } }
// JSON of a result with sorted keys and Python's separators, as json.dumps(..., sort_keys=True)
function pyJson(v) {
  if (Array.isArray(v)) return "[" + v.map(pyJson).join(", ") + "]";
  if (v && typeof v === "object") return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ": " + pyJson(v[k])).join(", ") + "}";
  return JSON.stringify(v);
}
const sha = (lines) => crypto.createHash("sha256").update(lines.join("\n"), "utf8").digest("hex");

let n = 0;
for (const v of V.amounts) {
  const got = run(() => T.amountInWords(v.input, v.currency, v.miah || "مائة", v.only ?? true, v.tanween ?? true));
  assert.deepEqual(got, v.expect, "amount " + JSON.stringify(v));
  n++;
}

const D = V.digests, range = [...Array(20001).keys()];
for (const fem of [false, true]) for (const miah of ["مائة", "مئة"]) for (const before of [false, true]) {
  const key = `number_words 0-20000 feminine=${fem ? "True" : "False"} miah=${miah} before_noun=${before ? "True" : "False"}`;
  assert.equal(sha(range.map((i) => T.numberWords(i, fem, miah, before))), D[key], key);
  n += range.length;
}
assert.equal(sha(range.map((i) => T.englishWords(i))), D["english_words 0-20000"], "english 0-20000"); n += range.length;
const S = D.sample.numbers;
assert.equal(sha(S.map((i) => T.numberWords(i))), D["sample number_words"], "sample number_words"); n += S.length;
assert.equal(sha(S.map((i) => T.numberWords(i, false, "مائة", true))), D["sample number_words before_noun"], "sample before_noun"); n += S.length;
assert.equal(sha(S.map((i) => T.englishWords(i))), D["sample english_words"], "sample english"); n += S.length;
for (const code of T.CODES) {
  const d = D["sample amounts " + code];
  assert.equal(sha(d.inputs.map((x) => pyJson(run(() => T.amountInWords(x, code))))), d.sha256, "sample amounts " + code);
  n += d.inputs.length;
}
console.log("tafqit.js OK: " + n + " checks against the Actor's Python logic");
