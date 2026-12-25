// Ramadan activity pack: puzzle makers. No DOM, no network, so Node can test them: node tools/ramadan-pack/test.mjs
// The same name + age + language + edition always gives the same pack, and every puzzle carries its own answer.
(function (root) {
  "use strict";
  var CYCLE = { a: ["ws", "maze", "pattern", "count", "sudoku", "maths"], b: ["ws", "maze", "pattern", "sudoku", "code", "maths"] };
  CYCLE.c = CYCLE.b;
  var AGES = {
    a: { grid: 8, words: 5, maxLen: 8, dirs: 2, maze: 9, sud: [4, 2, 2, 8] },
    b: { grid: 10, words: 8, maxLen: 10, dirs: 3, maze: 14, sud: [6, 2, 3, 18] },
    c: { grid: 12, words: 8, maxLen: 12, dirs: 5, maze: 21, sud: [9, 3, 3, 34] }
  };
  // Random filler letters can spell something rude, so a grid holding any of these is thrown away and made again.
  var BLOCK = { ltr: ["SEX", "FUCK", "SHIT", "CUNT", "DICK", "COCK", "PISS", "SLUT", "TITS", "PORN", "RAPE", "ANUS", "NAZI", "KILL", "MERDE", "PUTE", "CUL", "CON", "BITE", "NIQUE", "FICK", "ARSCH", "FOTZE", "HURE", "KUT", "LUL", "HOER", "NEUK", "PIG", "BEER", "WINE", "HARAM"],
    rtl: ["كلب", "حمار", "خمر", "خنزير", "طيز", "نيك", "زنا", "قتل"] };

  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var a = hash(String(seed)); return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function int(r, n) { return Math.floor(r() * n); }
  function shuffle(r, a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = int(r, i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  // Grid letters: no accents in Latin scripts (as printed word searches do); Arabic letters stay as written.
  function letters(w, dir) { return dir === "rtl" ? w : w.normalize("NFD").replace(/[̀-ͯ]/g, ""); }

  // ---- word search. Cells are [row][column]; in Arabic the page draws column 0 on the right, so "forward" reads right to left.
  var DIRS = [[0, 1], [1, 0], [1, 1], [0, -1], [-1, 1]];
  function occurrences(g, w) {
    var n = g.length, hits = {}, all = DIRS.concat([[-1, 0], [-1, -1], [1, -1]]);
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) all.forEach(function (d) {
      var c = [];
      for (var i = 0; i < w.length; i++) { var yy = y + d[0] * i, xx = x + d[1] * i; if (yy < 0 || xx < 0 || yy >= n || xx >= n || g[yy][xx] !== w[i]) return; c.push(yy * n + xx); }
      hits[c.sort(function (p, q) { return p - q; }).join()] = 1;
    });
    return Object.keys(hits).length;
  }
  function wordSearch(r, words, alphabet, age, dir) {
    var A = AGES[age], n = A.grid, block = BLOCK[dir];
    var list = words.filter(function (w) { return letters(w, dir).length <= A.maxLen; });
    list = shuffle(r, list).slice(0, A.words);
    for (var attempt = 0; attempt < 400; attempt++) {
      n = A.grid + Math.floor(attempt / 60); // long words can jam a small grid: let it grow a little
      var g = [], placed = [], ok = true, i;
      for (i = 0; i < n; i++) g.push(new Array(n).fill(null));
      var order = list.slice().sort(function (p, q) { return q.length - p.length; });
      for (var k = 0; k < order.length && ok; k++) {
        var w = letters(order[k], dir), done = false;
        for (var t = 0; t < 200 && !done; t++) {
          var d = DIRS[int(r, A.dirs)], y = int(r, n), x = int(r, n), ey = y + d[0] * (w.length - 1), ex = x + d[1] * (w.length - 1);
          if (ey < 0 || ex < 0 || ey >= n || ex >= n) continue;
          var fits = true, shared = 0;
          for (i = 0; i < w.length; i++) { var c = g[y + d[0] * i][x + d[1] * i]; if (c === w[i]) shared++; else if (c) { fits = false; break; } }
          if (!fits || shared === w.length) continue;
          for (i = 0; i < w.length; i++) g[y + d[0] * i][x + d[1] * i] = w[i];
          placed.push({ word: order[k], y: y, x: x, ey: ey, ex: ex }); done = true;
        }
        ok = done;
      }
      if (!ok) continue;
      for (y = 0; y < n; y++) for (x = 0; x < n; x++) if (!g[y][x]) g[y][x] = alphabet[int(r, alphabet.length)];
      if (!list.every(function (w) { return occurrences(g, letters(w, dir)) === 1; })) continue;
      if (block.some(function (b) { return !list.some(function (w) { return letters(w, dir).indexOf(b) >= 0; }) && occurrences(g, b) > 0; })) continue;
      return { grid: g, words: list, placed: placed };
    }
    throw new Error("word search did not fit");
  }

  // ---- maze: every cell reachable, exactly one way through. open[y][x] bits: 1 = right side open, 2 = bottom side open.
  function maze(r, n) {
    var open = [], seen = [], stack = [[0, 0]], y, i;
    for (y = 0; y < n; y++) { open.push(new Array(n).fill(0)); seen.push(new Array(n).fill(false)); }
    seen[0][0] = true;
    while (stack.length) {
      var c = stack[stack.length - 1], opts = [];
      [[0, 1], [1, 0], [0, -1], [-1, 0]].forEach(function (d) { var yy = c[0] + d[0], xx = c[1] + d[1]; if (yy >= 0 && xx >= 0 && yy < n && xx < n && !seen[yy][xx]) opts.push(d); });
      if (!opts.length) { stack.pop(); continue; }
      var d = opts[int(r, opts.length)], yy = c[0] + d[0], xx = c[1] + d[1];
      if (d[1] === 1) open[c[0]][c[1]] |= 1; else if (d[1] === -1) open[yy][xx] |= 1; else if (d[0] === 1) open[c[0]][c[1]] |= 2; else open[yy][xx] |= 2;
      seen[yy][xx] = true; stack.push([yy, xx]);
    }
    return { n: n, open: open, path: solveMaze(n, open) };
  }
  function neighbours(n, open, y, x) {
    var o = [];
    if (x < n - 1 && open[y][x] & 1) o.push([y, x + 1]);
    if (y < n - 1 && open[y][x] & 2) o.push([y + 1, x]);
    if (x > 0 && open[y][x - 1] & 1) o.push([y, x - 1]);
    if (y > 0 && open[y - 1][x] & 2) o.push([y - 1, x]);
    return o;
  }
  function solveMaze(n, open) {
    var prev = {}, q = [[0, 0]]; prev["0,0"] = null;
    while (q.length) { var c = q.shift(); neighbours(n, open, c[0], c[1]).forEach(function (m) { if (!(m in prev)) { prev[m] = c; q.push(m); } }); }
    var path = [], p = [n - 1, n - 1];
    while (p) { path.unshift(p); p = prev[p]; }
    return path;
  }

  // ---- sudoku with box height bh and box width bw; exactly one solution.
  function canPut(g, n, bh, bw, y, x, v) {
    for (var i = 0; i < n; i++) if (g[y][i] === v || g[i][x] === v) return false;
    var by = y - y % bh, bx = x - x % bw;
    for (var a = 0; a < bh; a++) for (var b = 0; b < bw; b++) if (g[by + a][bx + b] === v) return false;
    return true;
  }
  function countSolutions(g, n, bh, bw, limit) {
    var best = null, y, x, v;
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) if (!g[y][x]) { var o = []; for (v = 1; v <= n; v++) if (canPut(g, n, bh, bw, y, x, v)) o.push(v); if (!best || o.length < best.o.length) best = { y: y, x: x, o: o }; }
    if (!best) return 1;
    var total = 0;
    for (var i = 0; i < best.o.length && total < limit; i++) { g[best.y][best.x] = best.o[i]; total += countSolutions(g, n, bh, bw, limit - total); g[best.y][best.x] = 0; }
    return total;
  }
  function fill(r, g, n, bh, bw) {
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (!g[y][x]) {
      var vs = shuffle(r, Array.from({ length: n }, function (_, i) { return i + 1; }));
      for (var i = 0; i < n; i++) if (canPut(g, n, bh, bw, y, x, vs[i])) { g[y][x] = vs[i]; if (fill(r, g, n, bh, bw)) return true; g[y][x] = 0; }
      return false;
    }
    return true;
  }
  function sudoku(r, spec) {
    var n = spec[0], bh = spec[1], bw = spec[2], givens = spec[3], g = Array.from({ length: n }, function () { return new Array(n).fill(0); });
    fill(r, g, n, bh, bw);
    var solution = g.map(function (row) { return row.slice(); }), left = n * n;
    shuffle(r, Array.from({ length: n * n }, function (_, i) { return i; })).forEach(function (c) {
      if (left <= givens) return;
      var y = Math.floor(c / n), x = c % n, v = g[y][x]; g[y][x] = 0;
      if (countSolutions(g, n, bh, bw, 2) !== 1) g[y][x] = v; else left--;
    });
    return { n: n, bh: bh, bw: bw, puzzle: g, solution: solution };
  }

  // ---- secret message: every letter used, plus decoys, gets its own number.
  function code(r, message, alphabet, dir) {
    var text = letters(message, dir), used = Array.from(new Set(text.replace(/ /g, "").split("")));
    var decoys = shuffle(r, alphabet.split("").filter(function (c) { return used.indexOf(c) < 0; })).slice(0, Math.max(0, 16 - used.length));
    var all = alphabet.split("").concat(used.filter(function (c) { return alphabet.indexOf(c) < 0; }));
    var pool = all.filter(function (c) { return used.indexOf(c) >= 0 || decoys.indexOf(c) >= 0; }), nums = shuffle(r, pool.map(function (_, i) { return i + 1; })), key = {};
    pool.forEach(function (c, i) { key[c] = nums[i]; });
    return { message: message, key: pool.map(function (c) { return [c, key[c]]; }), words: text.split(" ").map(function (w) { return w.split("").map(function (c) { return key[c]; }); }) };
  }

  function maths(r, age) {
    var out = [], seen = {}, count = age === "a" ? 6 : age === "b" ? 9 : 12;
    while (out.length < count) {
      var a, b, q, v;
      if (age === "a") { a = 1 + int(r, 6); b = 1 + int(r, 4); q = a + " + " + b; v = a + b; }
      else if (age === "b") {
        if (r() < 0.5) { a = 6 + int(r, 30); b = 3 + int(r, 14); q = a + " + " + b; v = a + b; } else { a = 12 + int(r, 38); b = 2 + int(r, 10); q = a + " − " + b; v = a - b; }
      } else if (r() < 0.55) { a = 3 + int(r, 10); b = 3 + int(r, 10); q = a + " × " + b; v = a * b; } else { b = 2 + int(r, 9); v = 3 + int(r, 10); q = (b * v) + " ÷ " + b; }
      if (!seen[q]) { seen[q] = 1; out.push({ q: q, a: v }); }
    }
    return { items: out };
  }

  // ---- counting page: 4 kinds of picture scattered on a 6 x 5 board.
  function count(r) {
    var n = [], total = 0, i;
    do { n = [0, 1, 2, 3].map(function () { return 3 + int(r, 6); }); total = n[0] + n[1] + n[2] + n[3]; } while (total > 26 || new Set(n).size < 3);
    var spots = shuffle(r, Array.from({ length: 30 }, function (_, i) { return i; })), cells = [], s = 0;
    for (i = 0; i < 4; i++) for (var j = 0; j < n[i]; j++) cells.push({ kind: i, spot: spots[s++], dx: r() * 0.3 - 0.15, dy: r() * 0.3 - 0.15, turn: Math.round(r() * 30 - 15) });
    return { counts: n, cells: cells };
  }

  function makePack(o, C) {
    var L = C[o.lang], age = o.age, days = [], seen = {}, base = [String(o.name).trim().toLowerCase(), age, o.lang, o.edition || 1].join("|");
    for (var d = 1; d <= 30; d++) {
      var type = CYCLE[age][(d - 1) % 6], k = seen[type] = (seen[type] == null ? 0 : seen[type] + 1), r = rng(base + "|" + d), day = { n: d, type: type, deed: L.deeds[d - 1], k: k };
      if (type === "ws") { day.theme = L.themes[k][0]; day.data = wordSearch(r, L.themes[k][1], L.alphabet, age, L.dir); }
      else if (type === "maze") day.data = maze(r, AGES[age].maze + (age === "a" ? Math.floor(k / 2) : k));
      else if (type === "sudoku") day.data = sudoku(r, AGES[age].sud);
      else if (type === "code") day.data = code(r, L.messages[k], L.alphabet, L.dir);
      else if (type === "maths") day.data = maths(r, age);
      else if (type === "count") day.data = count(r);
      else day.data = { kind: (k + hash(base)) % 5, rand: [r(), r(), r(), r()] };
      days.push(day);
    }
    return { name: o.name, age: age, lang: o.lang, dir: L.dir, days: days };
  }
  // Share of the moon that is lit on night n of a lunar month, and whether it is still growing.
  function moon(n) { var age = Math.min(29, n - 0.3); return { lit: (1 - Math.cos(2 * Math.PI * age / 29.53)) / 2, growing: age < 14.77 }; }

  var api = { makePack: makePack, wordSearch: wordSearch, occurrences: occurrences, letters: letters, maze: maze, neighbours: neighbours, sudoku: sudoku, countSolutions: countSolutions, moon: moon, rng: rng, AGES: AGES, CYCLE: CYCLE, BLOCK: BLOCK };
  if (typeof module === "object" && module.exports) module.exports = api; else root.PackMaker = api;
})(typeof self !== "undefined" ? self : this);
