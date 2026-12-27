import test from "node:test"; import assert from "node:assert"; import { createRequire } from "node:module";
const Q = createRequire(import.meta.url)("../../docs/question-gap/questions.js");
test("20 unique questions per type", () => { for (const t of Object.keys(Q.TYPES)) { const l = Q.list(t); assert.equal(l.length, 20); assert.equal(new Set(l.map((x) => x.id)).size, 20, t); assert.equal(new Set(l.map((x) => x.q)).size, 20, t); } });
test("score", () => { const r = Q.score("clinic", { hours: "yes", price: "partly", pay: "no", junk: "no", where: "maybe" }); assert.deepEqual([r.yes, r.partly, r.no, r.open], [1, 1, 1, 17]); assert.deepEqual(r.gaps.map((g) => g.id), ["pay", "price"]); });
test("unknown type refused", () => assert.throws(() => Q.list("constructor")));
