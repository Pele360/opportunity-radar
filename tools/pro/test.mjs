// Tests the Sanadium Pro license logic used by the web tools (docs/assets/pro-core.js).
//   node tools/pro/test.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const P = require("../../docs/assets/pro-core.js");
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };

// key shape
ok(P.looksLikeKey("A1B2C3D4-E5F6A7B8-C9D0E1F2-A3B4C5D6"), "gumroad-style key");
ok(P.looksLikeKey("  A1B2C3D4-E5F6A7B8-C9D0E1F2-A3B4C5D6\n"), "trimmed");
ok(!P.looksLikeKey(""), "empty");
ok(!P.looksLikeKey("hello world"), "words");
ok(!P.looksLikeKey("ABCDEF"), "no dashes");

// Gumroad answers
eq(P.interpretVerify(0, null).result, "error");
eq(P.interpretVerify(0, null).reason, "network");
eq(P.interpretVerify(404, { success: false, message: "That license does not exist for the provided product." }),
  { result: "invalid", reason: "That license does not exist for the provided product." });
eq(P.interpretVerify(500, null).result, "error");
eq(P.interpretVerify(429, { success: false }).result, "error"); // rate limit is not a "no"
eq(P.interpretVerify(408, null).result, "error");
eq(P.interpretVerify(400, { success: false }).result, "invalid"); // other definite 'no' answers under 500
eq(P.interpretVerify(503, { success: false }).result, "error");
eq(P.interpretVerify(200, { success: true, purchase: { email: "a@b.c" } }), { result: "valid", email: "a@b.c" });
eq(P.interpretVerify(200, { success: true, purchase: { refunded: true } }).result, "invalid");
eq(P.interpretVerify(200, { success: true, purchase: { chargebacked: true } }).result, "invalid");
eq(P.interpretVerify(200, { success: true, purchase: { disputed: true } }).result, "invalid");
eq(P.interpretVerify(200, { success: true, purchase: { disputed: true, dispute_won: true } }).result, "valid");
eq(P.interpretVerify(200, { success: true, purchase: { subscription_cancelled_at: "2026-12-01" } }).result, "invalid");
eq(P.interpretVerify(200, { success: true }).result, "error");

// license state over time
const DAY = 86400000, t0 = Date.UTC(2026, 11, 17);
eq(P.licenseState(null, t0), { pro: false, recheck: false });
eq(P.licenseState({ key: "k", verifiedAt: t0 }, t0 + DAY), { pro: true, recheck: false });
eq(P.licenseState({ key: "k", verifiedAt: t0 }, t0 + 7 * DAY), { pro: true, recheck: false });
eq(P.licenseState({ key: "k", verifiedAt: t0 }, t0 + 8 * DAY), { pro: true, recheck: true });
eq(P.licenseState({ key: "k", verifiedAt: t0 }, t0 + 30 * DAY), { pro: true, recheck: true });
ok(!P.licenseState({ key: "k", verifiedAt: t0 }, t0 + 31 * DAY).pro, "grace over");
eq(P.licenseState({ key: "k", verifiedAt: t0 }, t0 - DAY), { pro: true, recheck: true }, "clock moved back");

// re-check outcome
const lic = { key: "k", verifiedAt: t0, email: "a@b.c" };
eq(P.applyRecheck(lic, { result: "valid", email: "" }, t0 + 9 * DAY), { key: "k", verifiedAt: t0 + 9 * DAY, email: "a@b.c" });
eq(P.applyRecheck(lic, { result: "invalid" }, t0 + 9 * DAY), null);
eq(P.applyRecheck(lic, { result: "error" }, t0 + 9 * DAY), lic);
console.log("pro-core: " + n + " checks passed");
