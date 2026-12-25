// Draws the pack as printable pages (HTML + SVG strings). Needs pack.js and content.js. No network.
(function (root) {
  "use strict";
  var P = root.PackMaker, C = root.PACK_CONTENT;
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function f(n) { return Math.round(n * 100) / 100; }

  // Line drawings on a 40 x 40 board: 0 crescent, 1 star, 2 lantern, 3 date palm, 4 mosque.
  var ICON = [
    '<path d="M26 6a15 15 0 1 0 8 22A12.500 12.5 0 0 1 26 6z"/>',
    '<path d="M20 4l4.600 10.600L36 15.700l-8.7 7.500L30 34.5 20 28.5 10 34.500l2.700-11.300L4 15.700l11.400-1.100z"/>',
    '<path d="M20 3v4M15 7h10l3 6H12zM12 13h16l2 14-4 6H14l-4-6zM16 33h8v4h-8zM20 13v20M11 20h18"/>',
    '<path d="M18 37c2-8 2-14 1-20h3c1 7 1 13 0 20zM20 17C14 9 8 10 4 15c6-2 11-1 16 2zM20 17c6-8 12-7 16-2-6-2-11-1-16 2zM20 17C18 9 14 5 9 5c5 3 8 7 11 12zM20 17c2-8 6-12 11-12-5 3-8 7-11 12z"/>',
    '<path d="M8 36V22h24v14zM10 22c0-7 5-10 10-14 5 4 10 7 10 14zM20 8V4M17 36v-6a3 3 0 0 1 6 0v6M4 36V14l2-4 2 4v22M32 36V14l2-4 2 4v22"/>'];
  function icon(k, x, y, s, turn) { return '<g transform="translate(' + f(x) + " " + f(y) + ") scale(" + f(s / 40) + ")" + (turn ? " rotate(" + turn + " 20 20)" : "") + '" class="ic">' + ICON[k] + "</g>"; }
  function svg(w, h, inner, cls) { return '<svg viewBox="0 0 ' + f(w) + " " + f(h) + '" class="' + (cls || "") + '" aria-hidden="true">' + inner + "</svg>"; }

  // The moon as it looks on that night of the month (northern hemisphere: it grows from the right).
  function moonPath(n, cx, cy, r) {
    var m = P.moon(n), k = 1 - 2 * m.lit, rx = f(Math.abs(k) * r), s = m.growing ? 1 : 0, top = cx + " " + (cy - r), bot = cx + " " + (cy + r);
    return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" class="moon-off"/><path class="moon-on" d="M' + top + "A" + r + " " + r + " 0 0 " + s + " " + bot + "A" + rx + " " + r + " 0 0 " + ((k > 0) === m.growing ? 0 : 1) + " " + top + 'Z"/>';
  }

  // ---- geometric patterns, drawn from scratch each time.
  function star(cx, cy, points, R, r, turn) {
    var d = "";
    for (var i = 0; i < points * 2; i++) { var a = (turn || 0) + Math.PI * i / points, q = i % 2 ? r : R; d += (i ? "L" : "M") + f(cx + q * Math.cos(a)) + " " + f(cy + q * Math.sin(a)); }
    return '<path d="' + d + 'Z"/>';
  }
  function poly(cx, cy, n, R, turn) { return star(cx, cy, n / 2, R, R, turn); }
  function rosette(cx, cy, n, R, v) {
    var o = '<circle cx="' + cx + '" cy="' + cy + '" r="' + f(R) + '"/>', half = Math.PI / n, i, a;
    o += star(cx, cy, n, R, R * (0.7 + v[0] * 0.08), 0) + star(cx, cy, n, R * (0.7 + v[0] * 0.08), R * 0.5, half);
    o += star(cx, cy, n, R * 0.5, R * (0.34 + v[1] * 0.06), 0) + '<circle cx="' + cx + '" cy="' + cy + '" r="' + f(R * 0.3) + '"/>' + star(cx, cy, n / 2, R * 0.3, R * (0.14 + v[2] * 0.06), 0);
    for (i = 0; i < n; i++) { a = half * (2 * i + 1); o += '<circle cx="' + f(cx + R * 0.9 * Math.cos(a)) + '" cy="' + f(cy + R * 0.9 * Math.sin(a)) + '" r="' + f(R * 0.045) + '"/>'; }
    return o;
  }
  function khatam(w, h, cols, inner) {
    var s = w / cols, o = "", rows = Math.round(h / s);
    for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
      var cx = s * (x + 0.5), cy = s * (y + 0.5), R = s / 2;
      o += star(cx, cy, 8, R, R * 0.7654, 0) + (inner < 0.5 ? poly(cx, cy, 8, R * 0.52, Math.PI / 8) : star(cx, cy, 8, R * 0.55, R * 0.42, Math.PI / 8)) + star(cx, cy, 4, R * 0.36, R * 0.16, 0);
    }
    for (y = 1; y < rows; y++) for (x = 1; x < cols; x++) o += poly(s * x, s * y, 4, s * 0.14, inner < 0.5 ? 0 : Math.PI / 4);
    return o;
  }
  function hexstars(w, h, cols, inner) {
    var s = w / cols, dy = s * Math.sqrt(3) / 2, o = "", rows = Math.floor((h - s) / dy) + 1, off = (h - (rows - 1) * dy) / 2;
    for (var y = 0; y < rows; y++) for (var x = 0; x < cols - (y % 2); x++) {
      var cx = s * (x + 0.5 + (y % 2) / 2), cy = off + y * dy, R = s / 2;
      o += star(cx, cy, 6, R, R * 0.577, 0) + poly(cx, cy, 6, R * 0.577, Math.PI / 6) + (inner < 0.5 ? star(cx, cy, 6, R * 0.42, R * 0.24, Math.PI / 6) : '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(R * 0.3) + '"/>');
    }
    return o;
  }
  function pattern(d, age, uid) {
    var v = d.rand, big = age === "a" ? 0 : age === "b" ? 1 : 2, w = 180, h = 196;
    if (d.kind === 0) return svg(w, h, '<rect x=".5" y=".5" width="179" height="195"/>' + khatam(w, h, 3 + big, v[3]), "pat");
    if (d.kind === 1) return svg(w, h, '<rect x=".5" y=".5" width="179" height="195"/>' + hexstars(w, h, 3 + big, v[3]), "pat");
    if (d.kind === 2) return svg(w, h, rosette(90, 98, 12, 88, v) + [[14, 16], [166, 16], [14, 180], [166, 180]].map(function (c) { return star(c[0], c[1], 8, 13, 9, 0) + star(c[0], c[1], 4, 6, 3, 0); }).join(""), "pat");
    if (d.kind === 3) return svg(w, h, rosette(90, 98, big ? 16 : 10, 88, v) + [[14, 16], [166, 16], [14, 180], [166, 180]].map(function (c) { return star(c[0], c[1], 6, 13, 7.5, 0); }).join(""), "pat");
    var body = "M52 62h76l14 78-22 28H60l-22-28z";
    return svg(w, h, '<clipPath id="' + uid + '"><path d="' + body + '"/></clipPath><path d="M90 4a9 9 0 1 1 0 18 9 9 0 1 1 0-18M90 22v8M74 30h32l22 26H52zM48 56h84v6H48zM60 168h60v10H60zM68 178h44l-8 12H76z"/><g clip-path="url(#' + uid + ')"><g transform="translate(30 60)">' + khatam(120, 120, 2 + big, v[3]) + '</g></g><path d="' + body + '"/>' + star(20, 40, 5, 12, 5, -Math.PI / 2) + star(160, 40, 5, 12, 5, -Math.PI / 2) + star(18, 110, 5, 8, 3.4, -Math.PI / 2) + star(162, 110, 5, 8, 3.4, -Math.PI / 2), "pat");
  }

  // ---- puzzles
  function wsTable(d, solved) {
    var on = {};
    if (solved) d.placed.forEach(function (p) { var dy = Math.sign(p.ey - p.y), dx = Math.sign(p.ex - p.x), n = Math.max(Math.abs(p.ey - p.y), Math.abs(p.ex - p.x)); for (var i = 0; i <= n; i++) on[(p.y + dy * i) + "," + (p.x + dx * i)] = 1; });
    return '<table class="ws n' + d.grid.length + '">' + d.grid.map(function (row, y) { return "<tr>" + row.map(function (c, x) { return "<td" + (on[y + "," + x] ? ' class="on"' : "") + ">" + c + "</td>"; }).join("") + "</tr>"; }).join("") + "</table>";
  }
  function mazeSvg(d, solved) {
    var n = d.n, s = 180 / n, p = "M" + f(s) + " 0H180V" + f(180 - s) + "M180 180H0V0", o = "", y, x;
    p = "M0 0H180V" + f(180 - s) + "M180 180H0V" + f(s);
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
      if (x < n - 1 && !(d.open[y][x] & 1)) p += "M" + f((x + 1) * s) + " " + f(y * s) + "v" + f(s);
      if (y < n - 1 && !(d.open[y][x] & 2)) p += "M" + f(x * s) + " " + f((y + 1) * s) + "h" + f(s);
    }
    if (solved) o = '<path class="route" d="M' + d.path.map(function (c) { return f((c[1] + 0.5) * s) + " " + f((c[0] + 0.5) * s); }).join("L") + '"/>';
    return '<svg viewBox="-20 -3 220 186" class="maze" aria-hidden="true">' + o + '<path class="wall" d="' + p + '"/>' + icon(2, -19, s / 2 - 8, 16) + icon(4, 182, 180 - s / 2 - 9, 17) + "</svg>";
  }
  function sudokuTable(d, icons, solved) {
    var g = solved ? d.solution : d.puzzle;
    return '<table class="su n' + d.n + '" dir="ltr">' + g.map(function (row, y) { return "<tr>" + row.map(function (v, x) {
      var c = (x % d.bw === 0 ? "l " : "") + (y % d.bh === 0 ? "t " : "") + (solved && !d.puzzle[y][x] ? "new" : "");
      return '<td class="' + c + '">' + (v ? (icons ? svg(40, 40, icon(v - 1, 0, 0, 40)) : v) : "") + "</td>"; }).join("") + "</tr>"; }).join("") + "</table>";
  }
  function codeHtml(d) {
    return '<div class="key">' + d.key.map(function (k) { return "<span><b>" + k[1] + "</b>" + k[0] + "</span>"; }).join("") + '</div><div class="msg">' + d.words.map(function (w) { return '<div class="word">' + w.map(function (n) { return "<span><i></i>" + n + "</span>"; }).join("") + "</div>"; }).join("") + "</div>";
  }
  function mathsHtml(d) {
    return '<div class="lamps m' + d.items.length + '" dir="ltr">' + d.items.map(function (m) {
      return '<div>' + svg(60, 76, '<path d="M30 2v6M22 8h16l6 10H16zM16 18h28l6 34-8 14H18l-8-14zM22 66h16v7H22z"/>', "lamp") + "<b>" + m.q + "</b></div>"; }).join("") + "</div>";
  }
  function countHtml(d) {
    var o = '<rect x="1" y="1" width="178" height="148" rx="6"/>' + d.cells.map(function (c) { return icon(c.kind, 5 + (c.spot % 6) * 29 + c.dx * 20, 3 + Math.floor(c.spot / 6) * 29 + c.dy * 20, 24, c.turn); }).join("");
    return svg(180, 150, o, "board") + '<div class="tally">' + [0, 1, 2, 3].map(function (k) { return "<div>" + svg(40, 40, icon(k, 0, 0, 40)) + "<i></i></div>"; }).join("") + "</div>";
  }

  // Each drawing gets its own clip id: the same day can be on the page twice (preview and print).
  var uids = 0;
  var TITLES = { ws: ["ws", "wsHow"], maze: ["maze", "mazeHow"], sudoku: ["sudoku", "sudokuHow"], pattern: ["pattern", "patternHow"], code: ["code", "codeHow"], maths: ["maths", "mathsHow"], count: ["count", "countHow"] };
  function dayPage(d, pack) {
    var p = C[pack.lang].p, t = TITLES[d.type], how = p[d.type === "sudoku" && pack.age === "a" ? "sudokuHowIcons" : t[1]], x = d.data, body;
    if (d.type === "ws") body = wsTable(x) + '<ul class="words">' + x.words.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul>";
    else if (d.type === "maze") body = mazeSvg(x);
    else if (d.type === "sudoku") body = sudokuTable(x, pack.age === "a");
    else if (d.type === "code") body = codeHtml(x);
    else if (d.type === "maths") body = mathsHtml(x);
    else if (d.type === "count") body = countHtml(x);
    else body = pattern(x, pack.age, "lamp" + (++uids));
    return '<section class="sheet" dir="' + pack.dir + '" data-day="' + d.n + '"><header>' + svg(24, 24, moonPath(d.n, 12, 12, 11), "moon") + "<div><small>" + p.day + " " + d.n + " " + p.of + "</small><h3>" + esc(p[t[0]]) + (d.theme ? ": " + esc(d.theme) : "") + "</h3></div></header><p class=\"how\">" + esc(how) + '</p><div class="body b-' + d.type + '">' + body + '</div><footer><div class="deed"><i></i><div><small>' + esc(p.deed) + "</small><b>" + esc(d.deed) + '</b></div></div><div class="thanks"><small>' + esc(p.thankful) + "</small><i></i></div></footer></section>";
  }
  function cover(pack) {
    var L = C[pack.lang], title = L.title(pack.name), arc = "";
    for (var n = 1; n <= 30; n++) { var a = Math.PI * (1 - (pack.dir === "rtl" ? 30 - n : n - 1) / 29); arc += moonPath(n, f(100 + 88 * Math.cos(a)), f(100 - 88 * Math.sin(a)), 3.9); }
    var scene = arc + '<g class="ic" transform="translate(50 32) scale(2.5)">' + ICON[4] + "</g>" + icon(1, 40, 52, 11) + icon(1, 149, 52, 11) + icon(1, 95, 20, 10);
    return '<section class="sheet cover" dir="' + pack.dir + '">' + svg(200, 134, scene, "scene") + '<h2 style="font-size:' + (title.length > 26 ? 13 : title.length > 18 ? 17 : 22) + 'mm">' + esc(title) + "</h2><p>" + esc(L.p.cover) + "</p></section>";
  }
  function tracker(pack) {
    var p = C[pack.lang].p, o = "";
    for (var n = 1; n <= 30; n++) o += "<div>" + svg(24, 24, moonPath(n, 12, 12, 11), "moon line") + "<span>" + n + "<i></i></span></div>";
    return '<section class="sheet" dir="' + pack.dir + '"><header>' + svg(24, 24, moonPath(4, 12, 12, 11), "moon") + "<div><small>" + esc(C[pack.lang].title(pack.name)) + "</small><h3>" + esc(p.tracker) + '</h3></div></header><p class="how">' + esc(p.trackerHow) + '</p><div class="nights">' + o + "</div></section>";
  }
  function answers(pack) {
    var p = C[pack.lang].p, cells = [], out = "";
    pack.days.forEach(function (d) {
      var x = d.data, b = d.type === "ws" ? wsTable(x, true) : d.type === "maze" ? mazeSvg(x, true) : d.type === "sudoku" ? sudokuTable(x, pack.age === "a", true) : d.type === "code" ? '<p class="big">' + esc(x.message) + "</p>" :
        d.type === "maths" ? '<ol class="res" dir="ltr">' + x.items.map(function (m) { return "<li>" + m.q + " = <b>" + m.a + "</b></li>"; }).join("") + "</ol>" : d.type === "count" ? '<div class="tally">' + x.counts.map(function (n, k) { return "<div>" + svg(40, 40, icon(k, 0, 0, 40)) + "<b>" + n + "</b></div>"; }).join("") + "</div>" : "";
      if (b) cells.push('<div class="ans"><small>' + p.day + " " + d.n + "</small>" + b + "</div>");
    });
    for (var i = 0; i < cells.length; i += 9) out += '<section class="sheet" dir="' + pack.dir + '"><header><div><small>' + esc(p.answersNote) + "</small><h3>" + esc(p.answers) + '</h3></div></header><div class="anss">' + cells.slice(i, i + 9).join("") + "</div></section>";
    return out;
  }
  function certificate(pack) {
    var p = C[pack.lang].p;
    return '<section class="sheet cert" dir="' + pack.dir + '">' + svg(180, 90, rosette(90, 45, 16, 43, [0.4, 0.6, 0.5]) + icon(0, 14, 28, 34) + icon(2, 132, 28, 34), "pat") + "<h2>" + esc(p.cert) + '</h2><p class="who">' + esc(pack.name) + "</p><p>" + esc(p.certText) + '</p><div class="sign"><small>' + esc(p.certSign) + "</small><i></i></div></section>";
  }
  root.PackRender = { cover: cover, tracker: tracker, dayPage: dayPage, answers: answers, certificate: certificate, title: function (pack) { return C[pack.lang].title(pack.name); }, typeName: function (d, lang) { return C[lang].p[TITLES[d.type][0]]; }, moonPath: moonPath, svg: svg };
})(window);
