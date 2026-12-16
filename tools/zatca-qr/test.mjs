// Checks the ZATCA QR browser tool's logic (docs/zatca-qr/zatca.js) against vectors made by the
// Apify Actor's tested Python code (tools/zatca-qr/make_vectors.py), then checks that a QR drawn by
// the page's QR library scans back (with the page's own reader library) to the exact payload.
//   node tools/zatca-qr/test.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const docs = path.resolve(here, "../../docs/zatca-qr");
const Z = require(path.join(docs, "zatca.js"));
const qrcode = require(path.join(docs, "qrcode.js"));
const jsQR = require(path.join(docs, "jsQR.js"));
const V = JSON.parse(fs.readFileSync(path.join(here, "vectors.json"), "utf8"));

let n = 0;
function run(fn, x) { try { return { ok: fn(x) }; } catch (e) { if (e.name !== "QrError") throw e; return { error: e.message }; } }

for (const v of V.invoices) {
  const got = run((x) => { const f = Z.normalizeInvoice(x); return { fields: f, payload: Z.buildQr(f) }; }, v.input);
  assert.deepEqual(got, v.expect, "invoice " + JSON.stringify(v.input));
  n++;
}
for (const v of V.payloads) {
  assert.deepEqual(run(Z.decodeQr, v.input), v.expect, "payload " + JSON.stringify(v.input));
  n++;
}
// generate → decode round trip gives back the same fields and no warnings for a clean invoice
for (const v of V.invoices.filter((v) => v.expect.ok)) {
  const d = Z.decodeQr(v.expect.ok.payload);
  assert.deepEqual(d.fields, v.expect.ok.fields);
  n++;
}

// QR image: draw with qrcode-generator (error level M, like the Actor), scan with jsQR
function scan(payload) {
  const qr = qrcode(0, "M"); qr.addData(payload, "Byte"); qr.make();
  const cell = 4, quiet = 4, size = (qr.getModuleCount() + 2 * quiet) * cell;
  const px = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let r = 0; r < qr.getModuleCount(); r++) for (let c = 0; c < qr.getModuleCount(); c++) {
    if (!qr.isDark(r, c)) continue;
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
      const i = (((r + quiet) * cell + y) * size + (c + quiet) * cell + x) * 4;
      px[i] = px[i + 1] = px[i + 2] = 0;
    }
  }
  const res = jsQR(px, size, size);
  return res && res.data;
}
for (const v of V.invoices.filter((v) => v.expect.ok)) {
  assert.equal(scan(v.expect.ok.payload), v.expect.ok.payload, "scan-back " + v.input.sellerName);
  n++;
}
console.log("zatca.js OK: " + n + " checks (vectors from the Actor's Python logic + QR scan-back)");
