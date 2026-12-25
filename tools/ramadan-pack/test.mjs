// Checks every puzzle the page can make: node tools/ramadan-pack/test.mjs [packs per language and age]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url), dir = "../../docs/ramadan-activity-pack/";
const P = require(dir + "pack.js"), C = require(dir + "content.js");
let checks = 0, bad = 0;
const ok = (c, m) => { checks++; if (!c) { bad++; if (bad < 20) console.log("FAIL", m); } };
const names = ["Yusuf", "Aïcha", "Maryam", "Idris", "يوسف", "مريم", "Zeynep", "O'Neil", "Li", "محمد أمين", "Sara Lina", "نور"];
const per = Number(process.argv[2] || 12);

const keys = Object.keys(C.en.p).sort().join();
for (const [l, L] of Object.entries(C)) {
  ok(L.themes.length === 5 && L.messages.length === 5 && L.deeds.length === 30, l + " sizes");
  ok(new Set(L.deeds).size === 30, l + " deeds repeat");
  ok(Object.keys(L.p).sort().join() === keys && Object.values(L.p).every(Boolean), l + " labels");
  for (const [t, w] of L.themes) {
    ok(w.length === 8 && new Set(w).size === 8, l + " " + t);
    for (const x of w) ok([...P.letters(x, L.dir)].every((c) => L.dir === "rtl" ? /[ء-ي]/.test(c) : /[A-Z]/.test(c)), l + " letters " + x);
    // A word hidden inside another word of its theme could never appear exactly once.
    for (const x of w) for (const y of w) ok(x === y || !P.letters(y, L.dir).includes(P.letters(x, L.dir)), `${l} ${x} inside ${y}`);
  }
}
ok(C.fr.title("Aïcha") === "Le Ramadan d’Aïcha" && C.fr.title("Hamza") === "Le Ramadan de Hamza", "fr title");
ok(C.de.title("Idris") === "Idris’ Ramadan" && C.de.title("Sara") === "Saras Ramadan", "de title");

for (const lang of Object.keys(C)) for (const age of ["a", "b", "c"]) for (let i = 0; i < per; i++) {
  const o = { name: names[i % names.length], age, lang, edition: 1 + Math.floor(i / names.length) }, tag = `${lang}/${age}/${o.name}`;
  const pack = P.makePack(o, C);
  if (i < 2) ok(JSON.stringify(pack) === JSON.stringify(P.makePack(o, C)), tag + " same input, same pack");
  ok(pack.days.length === 30, tag);
  for (const d of pack.days) {
    const t = `${tag} day ${d.n} ${d.type}`, x = d.data;
    if (d.type === "ws") {
      ok(x.words.length === P.AGES[age].words, t + " words " + x.words.length);
      ok(x.grid.every((row) => row.length === x.grid.length && row.every(Boolean)), t + " grid");
      for (const w of x.words) ok(P.occurrences(x.grid, P.letters(w, C[lang].dir)) === 1, t + " " + w);
      for (const p of x.placed) { const w = P.letters(p.word, C[lang].dir), dy = Math.sign(p.ey - p.y), dx = Math.sign(p.ex - p.x); ok([...w].every((c, k) => x.grid[p.y + dy * k][p.x + dx * k] === c), t + " answer line"); if (age === "a") ok(dy >= 0 && dx >= 0 && dy + dx === 1, t + " easy direction"); }
      for (const b of P.BLOCK[C[lang].dir]) ok(P.occurrences(x.grid, b) === 0 || x.words.some((w) => P.letters(w, C[lang].dir).includes(b)), t + " blocked word");
    } else if (d.type === "maze") {
      let edges = 0; for (let y = 0; y < x.n; y++) for (let z = 0; z < x.n; z++) { if (x.open[y][z] & 1 && z < x.n - 1) edges++; if (x.open[y][z] & 2 && y < x.n - 1) edges++; }
      const seen = new Set(["0,0"]), q = [[0, 0]]; while (q.length) { const c = q.pop(); for (const m of P.neighbours(x.n, x.open, ...c)) if (!seen.has("" + m)) { seen.add("" + m); q.push(m); } }
      ok(seen.size === x.n * x.n && edges === x.n * x.n - 1, t + " one way through");
      ok("" + x.path[0] === "0,0" && "" + x.path.at(-1) === `${x.n - 1},${x.n - 1}` && x.path.every((c, k) => !k || P.neighbours(x.n, x.open, ...c).some((m) => "" + m === "" + x.path[k - 1])), t + " path");
    } else if (d.type === "sudoku") {
      ok(P.countSolutions(x.puzzle.map((r) => [...r]), x.n, x.bh, x.bw, 2) === 1, t + " one solution");
      ok(x.puzzle.every((r, y) => r.every((v, z) => !v || v === x.solution[y][z])), t + " givens match");
      const full = (a) => new Set(a).size === x.n && Math.min(...a) === 1 && Math.max(...a) === x.n;
      for (let k = 0; k < x.n; k++) { ok(full(x.solution[k]) && full(x.solution.map((r) => r[k])), t + " rows");
        const by = Math.floor(k / (x.n / x.bw)) * x.bh, bx = (k % (x.n / x.bw)) * x.bw, box = []; for (let a = 0; a < x.bh; a++) for (let b = 0; b < x.bw; b++) box.push(x.solution[by + a][bx + b]); ok(full(box), t + " box"); }
    } else if (d.type === "code") {
      const back = Object.fromEntries(x.key.map(([c, n]) => [n, c]));
      ok(x.words.map((w) => w.map((n) => back[n]).join("")).join(" ") === P.letters(x.message, C[lang].dir), t + " reads back");
      ok(new Set(x.key.map((k) => k[1])).size === x.key.length, t + " numbers unique");
    } else if (d.type === "maths") {
      for (const m of x.items) { const [a, op, b] = m.q.split(" "); const v = { "+": +a + +b, "−": a - b, "×": a * b, "÷": a / b }[op]; ok(v === m.a && Number.isInteger(v) && v >= 0, t + " " + m.q); }
      ok(new Set(x.items.map((m) => m.q)).size === x.items.length, t + " repeats");
    } else if (d.type === "count") {
      ok(x.counts.every((n, k) => x.cells.filter((c) => c.kind === k).length === n) && new Set(x.cells.map((c) => c.spot)).size === x.cells.length, t + " counts");
    }
  }
}
ok(P.moon(1).lit < 0.05 && P.moon(15).lit > 0.98 && P.moon(29).lit < 0.05 && P.moon(5).growing && !P.moon(20).growing, "moon");
console.log(`${checks - bad}/${checks} checks passed`);
process.exit(bad ? 1 : 0);
