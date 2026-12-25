// Checks the company-data page logic (docs/sell-company-data/check.js).
//   node --test tools/sell-company-data/check.test.mjs
import { createRequire } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const C = require(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../docs/sell-company-data/check.js"));
const base = { status: "operating", people: "50+", right: "yes", region: "no", kinds: ["email"], sensitive: [] };

test("nothing is judged until every question has an answer", () => {
  assert.equal(C.assess(null).status, "empty");
  for (const k of ["status", "people", "right", "region"]) assert.equal(C.assess({ ...base, [k]: "" }).status, "empty");
  assert.equal(C.assess({ ...base, kinds: [] }).status, "empty");
  assert.equal(C.assess({ ...base, kinds: ["nonsense"] }).status, "empty");
});
test("a clean case still tells the owner to get the contract read", () => {
  const r = C.assess(base);
  assert.equal(r.status, "ask");
  assert.match(r.notes[0], /lawyer read the contract/);
});
test("someone who cannot sign is stopped, whatever else they answer", () => {
  assert.equal(C.assess({ ...base, right: "no" }).status, "blocked");
  assert.equal(C.assess({ ...base, right: "no", sensitive: ["clients", "records", "legal"], region: "yes" }).status, "blocked");
});
test("every sensitive answer, EU/UK people and shared ownership need sorting out first", () => {
  for (const s of ["clients", "records", "legal"]) assert.equal(C.assess({ ...base, sensitive: [s] }).status, "legal");
  for (const g of ["yes", "unsure"]) assert.equal(C.assess({ ...base, region: g }).status, "legal");
  assert.equal(C.assess({ ...base, right: "others" }).status, "legal");
});
test("companies under 25 people are told they are probably too small, with every other warning kept", () => {
  const r = C.assess({ ...base, people: "1-24", sensitive: ["records"] });
  assert.equal(r.status, "small");
  assert.match(r.notes.join(" "), /minimum is 25 employees/);
  assert.match(r.notes.join(" "), /payment and ID records/);
  assert.equal(C.assess({ ...base, people: "1-24", right: "no" }).status, "blocked");
  assert.equal(C.assess({ ...base, people: "25-49" }).status, "ask");
});
test("closing companies are told to keep their accounts", () => {
  assert.match(C.assess({ ...base, status: "closing" }).notes.join(" "), /Don't cancel/);
});
test("the email summary lists the answers and nothing else", () => {
  const s = C.summary({ ...base, kinds: ["email", "code"], sensitive: ["legal"] });
  assert.match(s, /Data: Email, Source code and project history/);
  assert.match(s, /Sensitive material: Emails with lawyers/);
  assert.equal(s.split("\n").length, 6);
});
