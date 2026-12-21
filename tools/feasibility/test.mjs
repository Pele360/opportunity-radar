// Checks docs/feasibility-calculator/feasibility.js against results LibreOffice calculated in the Excel model
// (vectors.json, made by make_vectors.py), plus number reading and break-even.   node tools/feasibility/test.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url)), page = path.resolve(here, "../../docs/feasibility-calculator");
const F = createRequire(import.meta.url)(process.env.FEAS_JS || path.join(page, "feasibility.js"));
let n = 0, bad = 0;
const ok = (c, msg) => { n++; if (!c) { bad++; console.log("BAD", msg); } };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const seen = { paid: 0, over: 0, noIrr: 0 };

for (const { name, in: d, out } of JSON.parse(fs.readFileSync(path.join(here, "vectors.json"), "utf8"))) {
  const got = F.all({ ...d, lines: d.lines.map(([units, price, cost]) => ({ units, price, cost })), setup: d.setup.map(([cost, life]) => ({ cost, life })) });
  for (const [scn, w] of Object.entries(out)) {
    const g = got[scn], at = name + " " + scn + " ", tol = Math.max(0.01, Math.abs(w.r5) * 1e-9);
    for (const [k, v] of Object.entries({ npv: g.npv, need: g.need, setup: g.setup, r1: g.rev[0], r5: g.rev[4], n1: g.net[0], n5: g.net[4] })) ok(near(v, w[k], tol), at + k + " " + v + " vs " + w[k]);
    g.cum.forEach((v, i) => ok(near(v, w.cum[i], tol), at + "cum" + i));
    if (typeof w.pay === "number") { seen.paid++; ok(g.pay !== null && near(g.pay, w.pay, 1e-6), at + "pay " + g.pay + " vs " + w.pay); } else { seen.over++; ok(g.pay === null, at + "pay " + g.pay + " vs " + w.pay); }
    if (typeof w.irr === "number") ok(g.irr !== null && near(g.irr, w.irr, 1e-6), at + "irr " + g.irr + " vs " + w.irr); else { seen.noIrr++; ok(g.irr === null, at + "irr " + g.irr + " vs " + w.irr); }
    // Break-even: at that share of a normal month's units, year-1 prices cover exactly the running costs.
    const s = F.SCENARIOS[scn], t = (f) => d.lines.reduce((a, l) => a + f(l), 0), m = t(([u, p, c]) => u * (p * s.p - c));
    ok(m > 0 ? near(g.even * m, (d.staffMonth + d.otherYear / 12) * s.o, 0.01) : g.even === null, at + "break-even");
  }
}
ok(seen.paid > 10 && seen.over > 10, "vectors cover both outcomes " + JSON.stringify(seen));

for (const [s, want, neg] of [["12,500", 12500], ["١٢٬٥٠٠", 12500], ["١٢٥٠٠٫٥", 12500.5], ["", 0], [" 7 500 ", 7500], ["10%", 10], ["-3", -3, true], ["−3", -3, true], ["1,234,567.5", 1234567.5], ["۱۲۳", 123]])
  ok(F.parseNum(s, neg) === want, "parse " + s + " → " + F.parseNum(s, neg));
for (const s of ["-3", "1,5", "12,50", "abc", "1.2.3", "5 SAR x", "1e5", "Infinity", "."]) ok(Number.isNaN(F.parseNum(s)), "must refuse " + s);

// The example on the page must be the first vector, so the numbers visitors see first are the checked ones.
const html = fs.readFileSync(path.join(page, "index.html"), "utf8");
const val = (id) => F.parseNum(html.match(new RegExp('id="' + id + '"[^>]*? value="([^"]*)"'))[1], true);
const ex = JSON.parse(fs.readFileSync(path.join(here, "vectors.json"), "utf8"))[0].in;
const same = [[val("setup"), ex.setup[0][0]], [val("life"), ex.setup[0][1]], [val("preop"), ex.preop], [val("staff"), ex.staffMonth], [(val("rent") + val("other")) * 12, ex.otherYear],
  [val("m1") / 100, ex.ramp[0]], [val("m12") / 100, ex.ramp[11]], [val("disc") / 100, ex.disc], [val("cont") / 100, ex.cont], [val("wc") / 100, ex.wc], [val("zakat") / 100, ex.zakat],
  [val("volG") / 100, ex.volG[0]], [val("priceG") / 100, ex.priceG[0]], [val("costG") / 100, ex.costG[0]], ...[1, 2, 3].flatMap((i) => ["u", "p", "c"].map((k, j) => [val(k + i), ex.lines[i - 1][j]]))];
same.forEach(([a, b], i) => ok(near(a, b, 1e-9), "page example input " + i + ": " + a + " vs " + b));

console.log(n + " checks, " + bad + " bad " + JSON.stringify(seen));
process.exit(bad ? 1 : 0);
