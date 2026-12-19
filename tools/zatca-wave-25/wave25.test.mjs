// Checks the ZATCA Wave 25 page logic (docs/zatca-wave-25/wave25.js).
//   node --test tools/zatca-wave-25/wave25.test.mjs
import { createRequire } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const W = require(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../docs/zatca-wave-25/wave25.js"));

test("above the threshold in one year is in scope", () => {
  const r = W.inScope(["100000", "", "200000", "50000"]);
  assert.equal(r.status, "in");
  assert.deepEqual(r.above, [2024]);
  assert.deepEqual(r.checked, [2022, 2024, 2025]);
  assert.equal(W.inScope({ 2025: "187500.01" }).status, "in");
});

test("exactly 187,500 is not above the threshold", () => {
  const r = W.inScope(["187500", "187,500", "187500.00", "١٨٧٥٠٠"]);
  assert.equal(r.status, "out");
  assert.deepEqual(r.above, []);
  assert.deepEqual(r.checked, [2022, 2023, 2024, 2025]);
});

test("all entered years at or below the threshold are out of Wave 25", () => {
  assert.equal(W.inScope(["0", "90,000", "150000", "187499.99"]).status, "out");
  assert.equal(W.inScope({ 2023: "120000" }).status, "out");
});

test("blanks, commas, spaces, Arabic digits and currency labels", () => {
  assert.equal(W.parseAmount(""), null);
  assert.equal(W.parseAmount("   "), null);
  assert.equal(W.parseAmount(undefined), null);
  assert.equal(W.parseAmount("1,250,000"), 1250000);
  assert.equal(W.parseAmount("1 250 000"), 1250000);
  assert.equal(W.parseAmount("SAR 200,000.50"), 200000.5);
  assert.equal(W.parseAmount("٢٠٠٬٠٠٠٫٥"), 200000.5);
  assert.equal(W.parseAmount("200000 ر.س"), 200000);
  assert.ok(Number.isNaN(W.parseAmount("abc")));
  assert.ok(Number.isNaN(W.parseAmount("-5")));
  assert.equal(W.inScope(["", "", "", ""]).status, "empty");
  assert.equal(W.inScope({}).status, "empty");
  const bad = W.inScope(["abc", "", "", ""]);
  assert.equal(bad.status, "invalid");
  assert.deepEqual(bad.bad, [2022]);
  // a readable year above the threshold still decides the result
  assert.equal(W.inScope(["abc", "300,000", "", ""]).status, "in");
});

test("countdown counts calendar days in Riyadh time (UTC+3)", () => {
  assert.equal(W.daysLeft(new Date("2026-12-19T09:00:00Z")), 44);
  assert.equal(W.daysLeft(new Date("2027-01-31T20:59:59Z")), 1); // 23:59:59 Riyadh on 31 Jan
  assert.equal(W.daysLeft(new Date("2027-01-31T21:00:00Z")), 0); // midnight Riyadh, 1 Feb
  assert.equal(W.daysLeft(new Date("2027-02-01T12:00:00Z")), 0);
  assert.equal(W.daysLeft(new Date("2027-02-03T12:00:00Z")), -2);
  assert.equal(W.daysLeft(new Date("2026-12-31T21:30:00Z")), 31); // already 1 Jan 2027 in Riyadh
  assert.equal(W.daysLeft(Date.UTC(2026, 6, 24, 12)), 192);
});
