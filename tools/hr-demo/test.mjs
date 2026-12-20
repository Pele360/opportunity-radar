// Checks the browser HR-policy assistant (docs/services/arabic-policy-assistant/hr.js) against the Python
// agent it was ported from, using tools/hr-demo/vectors.json (made by tools/hr-demo/make_data.py).
// Run: node tools/hr-demo/test.mjs
import { createRequire } from "module";
import { readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const D = require(path.join(root, "docs/services/arabic-policy-assistant/data.js"));
const make = require(path.join(root, "docs/services/arabic-policy-assistant/hr.js"));
const V = JSON.parse(readFileSync(path.join(root, "tools/hr-demo/vectors.json"), "utf8"));
const H = make(D);
const agent = H.agent();

let checks = 0, fails = 0;
function eq(a, b, what) {
  checks++;
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  if (sa !== sb) { fails++; if (fails <= 25) console.log("FAIL", what, "\n  js:", sa, "\n  py:", sb); }
}
function near(a, b, what) {
  checks++;
  if (!(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)))) { fails++; if (fails <= 25) console.log("FAIL", what, a, b); }
}
function ok(c, what) { checks++; if (!c) { fails++; console.log("FAIL", what); } }

for (const r of V.questions) {
  const tag = JSON.stringify(r.q);
  eq(H.normalize(r.q), r.normalized, "normalize " + tag);
  eq(H.rawTokens(r.q), r.raw, "raw " + tag);
  eq(H.tokens(r.q), r.tokens, "tokens " + tag);
  eq(H.tokens(r.q, true), r.expanded, "expanded " + tag);
  const rk = agent.rank(r.q);
  eq(rk.terms, r.terms, "terms " + tag);
  eq(rk.ranked.map(x => agent.sections[x[1]].id), r.scores.map(x => x[1]), "rank order " + tag);
  rk.ranked.forEach((x, i) => near(x[0], r.scores[i][0], "score " + i + " " + tag));
  const a = agent.ask(r.q);
  eq(a.sectionId, r.section, "section " + tag);
  near(a.coverage, r.coverage, "coverage " + tag);
  eq(a.ranked, r.top3, "top3 " + tag);
  eq(a.text, r.text, "answer text " + tag);
}
for (const d of V.documents) eq(H.tokens(d.s), d.tokens, "doc tokens " + d.s.slice(0, 30));

// Grounding: every answered sentence is copied from the cited section (same rule as the Python test).
for (const r of V.questions) {
  const a = agent.ask(r.q);
  if (a.abstained) { ok(a.text === H.ABSTAIN_TEXT, "abstain text"); continue; }
  const sec = agent.sections.find(s => s.id === a.sectionId);
  const body = a.text.replace(/ \[المصدر: [^\]]+\]$/, "");
  for (const s of H.splitSentences(body)) ok(sec.text.includes(s), "grounded: " + s.slice(0, 40));
  ok(a.text.endsWith("[المصدر: " + sec.title + "]"), "cites title");
}

// The published numbers on the page come from running the eval in the browser: pin them here too.
const dev = H.evaluate(agent, D.dev), held = H.evaluate(agent, D.heldout);
for (const [k, v] of Object.entries({ hitAt1: "hit_at_1", hitAt3: "hit_at_3", factInAnswer: "fact_in_answer", abstainAccuracy: "abstain_accuracy" })) {
  ok(dev[k] >= D.bar[v], `dev ${k}=${dev[k]} meets bar ${D.bar[v]}`);
}
eq([dev.questions, dev.inScope, dev.outOfScope, dev.hitAt1, dev.hitAt3, dev.confidentlyWrong], [24, 20, 4, 1, 1, 0], "dev summary (README table)");
eq([held.questions, held.inScope, held.outOfScope, held.hitAt1, held.hitAt3, held.factInAnswer, held.abstainAccuracy, held.confidentlyWrong],
  [12, 10, 2, 0.6, 1, 0.6, 1, 1], "held-out summary (README table)");

// Page wiring: the HTML loads the three scripts in order, and every example chip is a real question.
const html = readFileSync(path.join(root, "docs/services/arabic-policy-assistant/index.html"), "utf8");
const order = ["data.js", "hr.js", "app.js"].map(s => html.indexOf(`<script src="${s}"></script>`));
ok(order.every(i => i > 0) && order[0] < order[1] && order[1] < order[2], "scripts load in order");
const chips = [...html.matchAll(/data-q="([^"]+)"/g)].map(m => m[1]);
ok(chips.length >= 6, "at least 6 example chips");
for (const q of chips) {
  const a = agent.ask(q), exp = (html.match(new RegExp(`data-q="${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}" data-expect="([^"]+)"`)) || [])[1];
  ok(exp, "chip has data-expect: " + q);
  eq(a.sectionId || "abstain", exp, "chip answer section: " + q);
}
ok(!/fetch\(|XMLHttpRequest|sendBeacon/.test(readFileSync(path.join(root, "docs/services/arabic-policy-assistant/app.js"), "utf8")), "app.js sends nothing");

console.log(`${checks - fails}/${checks} checks passed`);
process.exit(fails ? 1 : 0);
