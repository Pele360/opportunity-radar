// Unit tests for the Pro logic. Run: node --test chrome-extension/tests/*.test.js
// (Not part of the extension zip: build.sh copies only the files it lists.)
const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../pro-core.js");

const DAY = 864e5;
const models = [
  { provider: "A", model: "Big", input: 10, output: 30 },
  { provider: "B", model: "Small", input: 1, output: 2 },
  { provider: "Me", model: "=HYPERLINK(\"x\")", input: 0, output: 0, custom: true },
];

test("csvCell quotes, escapes and defuses formulas", () => {
  assert.equal(P.csvCell("plain"), "plain");
  assert.equal(P.csvCell('a "b", c'), '"a ""b"", c"');
  assert.equal(P.csvCell("line\nbreak"), '"line\nbreak"');
  assert.equal(P.csvCell("=1+1"), "'=1+1");
  assert.equal(P.csvCell("-x"), "'-x");
  assert.equal(P.csvCell("@SUM(A1)"), "'@SUM(A1)");
  assert.equal(P.csvCell(-3.5), "-3.5"); // numbers are never prefixed
  assert.equal(P.csvCell(Infinity), "");
  assert.equal(P.csvCell(null), "");
});

test("comparisonRows sorts cheapest first and matches the calculator maths", () => {
  const rows = P.comparisonRows(models, { inTok: 2000, outTok: 500, perDay: 1000 });
  assert.deepEqual(rows.map((r) => r.model), ['=HYPERLINK("x")', "Small", "Big"]);
  const small = rows[1];
  assert.equal(small.perReq, (2000 * 1 + 500 * 2) / 1e6); // $0.003
  assert.ok(Math.abs(small.month - 90) < 1e-9);
  assert.ok(Math.abs(small.year - 1095) < 1e-9);
  assert.equal(rows[0].vsCheapest, null); // cheapest is $0 -> no ratio
});

test("comparisonCsv has a header, one line per model, and budget columns only with a budget", () => {
  const w = { inTok: 2000, outTok: 500, perDay: 1000 };
  const noBudget = P.comparisonCsv(models.slice(0, 2), w, 0).trim().split("\r\n");
  assert.equal(noBudget.length, 3);
  assert.ok(noBudget[0].startsWith("Provider,Model,Custom,"));
  assert.ok(!noBudget[0].includes("budget"));
  assert.equal(noBudget[1], "B,Small,no,1,2,2000,500,1000,0.003,3,90,1095,1");
  assert.equal(noBudget[2], "A,Big,no,10,30,2000,500,1000,0.035,35,1050,12775,11.67");
  const withBudget = P.comparisonCsv(models, w, 500).trim().split("\r\n");
  assert.ok(withBudget[0].endsWith("Monthly budget $,% of budget"));
  assert.ok(withBudget[1].startsWith("Me,\"'=HYPERLINK")); // quoted and defused
  assert.ok(withBudget[3].endsWith(",500,210")); // Big: $1050 of $500 = 210%
});

test("budgetStatus levels, max requests/day and headroom", () => {
  assert.equal(P.budgetStatus(100, 0, 0.01).level, "none");
  const ok = P.budgetStatus(90, 500, 0.003);
  assert.equal(ok.level, "ok");
  assert.equal(ok.maxPerDay, Math.floor(500 / 30 / 0.003)); // 5555
  assert.equal(ok.headroom, 410);
  assert.equal(P.budgetStatus(400, 500, 0.01).level, "warn"); // exactly 80%
  assert.equal(P.budgetStatus(500, 500, 0.01).level, "warn"); // exactly 100% is not over
  assert.equal(P.budgetStatus(500.01, 500, 0.01).level, "over");
  assert.equal(P.budgetStatus(0, 500, 0).maxPerDay, null); // free model: no limit
});

test("scenarioMonthly uses the scenario's own saved prices", () => {
  assert.ok(Math.abs(P.scenarioMonthly({ priceIn: 1, priceOut: 2, inTok: 2000, outTok: 500, perDay: 1000 }) - 90) < 1e-9);
  assert.equal(P.scenarioMonthly({}), 0);
});

test("validateCustomModel and validateScenarioName", () => {
  assert.ok(P.validateCustomModel({ model: "", input: 1, output: 1 }).error);
  assert.ok(P.validateCustomModel({ model: "x", input: -1, output: 1 }).error);
  assert.ok(P.validateCustomModel({ model: "x", input: "abc", output: 1 }).error);
  const ok = P.validateCustomModel({ provider: " ", model: " Mine ", input: "0.5", output: "2" }, []);
  assert.deepEqual(ok.model, { provider: "Custom", model: "Mine", input: 0.5, output: 2, custom: true });
  assert.ok(P.validateCustomModel({ model: "Mine", input: 1, output: 1 }, [ok.model]).error);
  assert.ok(P.validateScenarioName("  ", []).error);
  assert.deepEqual(P.validateScenarioName(" Bot ", [{ name: "Bot" }]), { name: "Bot", replaces: true });
});

test("interpretVerify: valid, definite no, and can't-tell", () => {
  const good = { success: true, uses: 1, purchase: { email: "a@b.c", refunded: false, chargebacked: false,
    disputed: false, subscription_ended_at: null, subscription_cancelled_at: null, subscription_failed_at: null } };
  assert.deepEqual(P.interpretVerify(200, good), { result: "valid", email: "a@b.c" });
  assert.equal(P.interpretVerify(404, { success: false, message: "That license does not exist for the provided product." }).result, "invalid");
  assert.equal(P.interpretVerify(200, { ...good, purchase: { ...good.purchase, refunded: true } }).result, "invalid");
  assert.equal(P.interpretVerify(200, { ...good, purchase: { ...good.purchase, chargebacked: true } }).result, "invalid");
  assert.equal(P.interpretVerify(200, { ...good, purchase: { ...good.purchase, disputed: true } }).result, "invalid");
  assert.equal(P.interpretVerify(200, { ...good, purchase: { ...good.purchase, disputed: true, dispute_won: true } }).result, "valid");
  assert.equal(P.interpretVerify(200, { ...good, purchase: { ...good.purchase, subscription_ended_at: "2026-01-01" } }).result, "invalid");
  assert.equal(P.interpretVerify(0, null).result, "error"); // offline
  assert.equal(P.interpretVerify(500, { success: false, message: "The 'product_id' parameter is required" }).result, "error");
  assert.equal(P.interpretVerify(429, null).result, "error");
  assert.equal(P.interpretVerify(200, "<html>").result, "error");
});

test("licenseState: weekly re-check, 30-day offline grace", () => {
  const now = 1_800_000_000_000;
  assert.deepEqual(P.licenseState(null, now), { pro: false, recheck: false });
  const lic = (age) => ({ key: "K", verifiedAt: now - age });
  assert.deepEqual(P.licenseState(lic(1 * DAY), now), { pro: true, recheck: false });
  assert.deepEqual(P.licenseState(lic(8 * DAY), now), { pro: true, recheck: true });
  assert.deepEqual(P.licenseState(lic(30 * DAY), now), { pro: true, recheck: true });
  const old = P.licenseState(lic(31 * DAY), now);
  assert.equal(old.pro, false);
  assert.equal(old.recheck, true);
  assert.deepEqual(P.licenseState(lic(-DAY), now), { pro: true, recheck: true });
});

test("applyRecheck: refresh on valid, drop on invalid, keep on error", () => {
  const lic = { key: "K", verifiedAt: 1, email: "" };
  assert.deepEqual(P.applyRecheck(lic, { result: "valid", email: "x@y.z" }, 99), { key: "K", verifiedAt: 99, email: "x@y.z" });
  assert.equal(P.applyRecheck(lic, { result: "invalid", reason: "r" }, 99), null);
  assert.equal(P.applyRecheck(lic, { result: "error", reason: "r" }, 99), lic);
});
