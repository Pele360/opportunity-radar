// Free feasibility calculator (5 years, 3 scenarios). Runs in the browser; nothing is sent anywhere.
// model() uses the same rules as the Sanadium Excel model. tools/feasibility/vectors.json holds results that
// LibreOffice calculated from that workbook, and test.mjs checks that this file gives the same numbers.
(function (root) {
  "use strict";
  var YEARS = 5;
  // Multipliers for units sold, prices, staff + running costs, and setup costs.
  var SCENARIOS = {
    downside: { v: 0.8, p: 0.95, o: 1.07, c: 1.15 },
    base: { v: 1, p: 1, o: 1, c: 1 },
    upside: { v: 1.12, p: 1.02, o: 1, c: 1 }
  };
  var DIGITS = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
    "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9" };

  // "12,500" / "١٢٥٠٠" / "10%" → number; "" → 0; unreadable → NaN. A minus sign is read only when allowed.
  function parseNum(v, allowNegative) {
    if (typeof v === "number") return isFinite(v) && (allowNegative || v >= 0) ? v : NaN;
    var s = String(v === null || v === undefined ? "" : v).replace(/[٠-٩۰-۹]/g, function (c) { return DIGITS[c]; })
      .replace(/٫/g, ".").replace(/−/g, "-").replace(/[٬\s\u00a0\u202f\u200e\u200f']/g, "").replace(/[%٪]$/, "");
    if (s === "") return 0;
    if (/,/.test(s)) { if (!/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return NaN; s = s.replace(/,/g, ""); } // "1,5" is unclear: refuse
    if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
    var n = parseFloat(s);
    return n < 0 && !allowNegative ? NaN : n;
  }

  function sum(a, f) { return a.reduce(function (t, x) { return t + f(x); }, 0); }

  // Month 1 to month 12, in even steps.
  function ramp(first, last) {
    var out = [];
    for (var m = 0; m < 12; m++) out.push(first + (last - first) * m / 11);
    return out;
  }

  function irr(flows) {
    var npv = function (r) { return flows.reduce(function (t, c, i) { return t + c / Math.pow(1 + r, i); }, 0); };
    var lo = -0.95, hi = 20;
    if (!(npv(lo) * npv(hi) < 0)) return null;
    for (var i = 0; i < 200; i++) {
      var mid = (lo + hi) / 2;
      if (npv(lo) * npv(mid) > 0) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  // d: { lines: [{units, price, cost}] per normal month, setup: [{cost, life}], cont, preop, staffMonth, otherYear,
  //      ramp: [12 shares], volG, priceG, costG: [years 2-5], disc, zakat, wc }   (rates as fractions)
  function model(d, s) {
    var setupTotal = sum(d.setup, function (x) { return x.cost; });
    var start = (setupTotal * (1 + d.cont) + d.preop) * s.c;
    var monthRev = sum(d.lines, function (l) { return l.units * l.price; });
    var monthVar = sum(d.lines, function (l) { return l.units * l.cost; });
    var fixedYear = d.staffMonth * 12 + d.otherYear;
    var rampSum = sum(d.ramp, function (x) { return x; });
    var flows = [-start], cum = [-start], rev = [], net = [], low = -start, prev = 0, vol = 1, price = 1, infl = 1;
    for (var y = 0; y < YEARS; y++) {
      if (y === 0) vol = rampSum / 12;
      else {
        vol = (y === 1 ? 1 : vol) * (1 + d.volG[y - 1]); // year 2 starts from a full normal year
        price *= 1 + d.priceG[y - 1];
        infl *= 1 + d.costG[y - 1];
      }
      var r = monthRev * 12 * vol * price * s.v * s.p;
      var v = monthVar * 12 * vol * infl * s.v;
      var f = fixedYear * infl * s.o;
      var profit = r - v - f;
      var dep = sum(d.setup, function (x) { return x.life > y ? x.cost / x.life : 0; }) * (1 + d.cont) * s.c;
      var zak = Math.max(0, profit - dep) * d.zakat;
      var cash = profit - zak - (r - prev) * d.wc + (y === YEARS - 1 ? r * d.wc : 0);
      if (y === 0) { // the lowest point of the bank balance is usually inside year 1, so follow it month by month (cum adds the year's zakat)
        var c = -start;
        d.ramp.forEach(function (share) {
          var k = rampSum ? share / rampSum : 1 / 12;
          c += (r - v) * k - f / 12 - r * k * d.wc;
          low = Math.min(low, c);
        });
      }
      prev = r;
      flows.push(cash); cum.push(cum[y] + cash); rev.push(r); net.push(profit - dep - zak);
    }
    var pay = null;
    for (var t = 1; t <= YEARS && pay === null; t++) if (cum[t - 1] < 0 && cum[t] >= 0) pay = t - 1 - cum[t - 1] / flows[t];
    var margin = monthRev * s.p - monthVar; // per normal month, year 1 prices, before the volume factor
    return {
      npv: flows.reduce(function (a, c, i) { return a + c / Math.pow(1 + d.disc, i); }, 0),
      irr: irr(flows), pay: pay, need: Math.max(0, -Math.min.apply(null, [low].concat(cum.slice(1)))),
      setup: start, rev: rev, net: net, cum: cum,
      even: margin > 0 ? fixedYear * s.o / 12 / margin : null // share of a normal month's planned units that covers running costs
    };
  }

  function all(d) {
    var out = {};
    Object.keys(SCENARIOS).forEach(function (k) { out[k] = model(d, SCENARIOS[k]); });
    return out;
  }

  var api = { SCENARIOS: SCENARIOS, parseNum: parseNum, ramp: ramp, irr: irr, model: model, all: all };
  if (typeof module === "object" && module.exports) { module.exports = api; return; }
  root.Feasibility = api;

  // ---------- page wiring (browser only) ----------
  if (typeof document === "undefined") return;
  var $ = function (id) { return document.getElementById(id); };
  var KEYS = ["setup", "preop", "u1", "p1", "c1", "u2", "p2", "c2", "u3", "p3", "c3", "m1", "m12", "staff", "rent", "other",
    "cont", "life", "disc", "volG", "priceG", "costG", "wc", "zakat"];
  var SIGNED = { volG: 1, priceG: 1, costG: 1 };
  var defaults = {};
  KEYS.forEach(function (k) { defaults[k] = $(k).value; });
  defaults.cur = $("cur").value;
  var fmt = function (n) { return Math.round(n).toLocaleString("en-US").replace(/^-0$/, "0"); };
  var one = function (n) { return n.toFixed(1); };
  var pct = function (n) { return n === null ? "–" : one(n * 100) + "%"; };
  var AR = " class='ar' lang='ar' dir='rtl'";
  var NAMES = { downside: ["Downside", "متحفظ"], base: ["Base", "أساسي"], upside: ["Upside", "متفائل"] };
  var last = null;

  function read() {
    var v = {}, bad = [];
    KEYS.forEach(function (k) {
      v[k] = parseNum($(k).value, SIGNED[k]);
      var wrong = isNaN(v[k]) || (k === "life" && (v[k] < 1 || v[k] % 1 !== 0)) || (SIGNED[k] && v[k] <= -100);
      $(k).setAttribute("aria-invalid", wrong ? "true" : "false");
      if (wrong) bad.push(k);
    });
    if (bad.length) return { bad: bad };
    var rep = function (x) { return [x / 100, x / 100, x / 100, x / 100]; };
    return { bad: bad, v: v, d: {
      lines: [1, 2, 3].map(function (i) { return { units: v["u" + i], price: v["p" + i], cost: v["c" + i] }; }),
      setup: [{ cost: v.setup, life: v.life }], cont: v.cont / 100, preop: v.preop, staffMonth: v.staff, otherYear: (v.rent + v.other) * 12,
      ramp: ramp(v.m1 / 100, v.m12 / 100), volG: rep(v.volG), priceG: rep(v.priceG), costG: rep(v.costG),
      disc: v.disc / 100, zakat: v.zakat / 100, wc: v.wc / 100 } };
  }

  function payText(r) { return r.pay === null ? (r.cum[0] >= 0 ? "–" : "over 5") : one(r.pay); }

  function verdict(r, cur) {
    var b = r.base, w = r.downside, en, ar, cls;
    if (b.npv >= 0 && w.npv >= 0) {
      cls = "f-good";
      en = "On these numbers the project reaches your required return, even in the downside case.";
      ar = "بهذه الأرقام يحقق المشروع العائد المطلوب، حتى في السيناريو المتحفظ.";
    } else if (b.npv >= 0) {
      cls = "f-warn";
      en = "On these numbers the project reaches your required return, but not in the downside case. Check how sure you are of the sales figures.";
      ar = "بهذه الأرقام يحقق المشروع العائد المطلوب، لكن ليس في السيناريو المتحفظ. راجع مدى ثقتك في أرقام المبيعات.";
    } else {
      cls = "f-warn";
      en = "On these numbers the project does not reach your required return. Try a different price, rent or setup cost.";
      ar = "بهذه الأرقام لا يحقق المشروع العائد المطلوب. جرّب سعرًا أو إيجارًا أو تكلفة تأسيس مختلفة.";
    }
    var even = b.even === null
      ? ["Your direct costs are as high as your prices, so sales can't cover rent and staff.", "التكلفة المباشرة تساوي الأسعار أو تزيد عليها، فلا يمكن للمبيعات تغطية الإيجار والرواتب."]
      : ["You cover the monthly running costs from <b>" + fmt(Math.ceil(b.even * 100)) + "%</b> of a normal month's sales.",
         "تغطي المصاريف الشهرية عند <b>" + fmt(Math.ceil(b.even * 100)) + "%</b> من مبيعات الشهر الاعتيادي."];
    return "<p class='f-status " + cls + "'>" + en + "</p><p>Have <b>" + cur + " " + fmt(b.need) + "</b> ready in the base case and <b>" + cur + " " + fmt(w.need)
      + "</b> in the downside case. " + even[0] + "</p><div" + AR + "><p class='f-status " + cls + "'>" + ar + "</p><p>جهّز <b><bdi>" + fmt(b.need)
      + "</bdi></b> " + AR_CUR[cur] + " في السيناريو الأساسي و<b><bdi>" + fmt(w.need) + "</bdi></b> في المتحفظ. " + even[1] + "</p></div>";
  }
  var AR_CUR = { SAR: "ريال", AED: "درهم", QAR: "ريال قطري", KWD: "دينار كويتي", BHD: "دينار بحريني", OMR: "ريال عماني", EGP: "جنيه", USD: "دولار" };

  function table(r) {
    var rows = [
      ["Most cash you need", "أقصى تمويل مطلوب", function (x) { return fmt(x.need); }],
      ["Payback, years after opening", "فترة الاسترداد (سنوات بعد الافتتاح)", payText],
      ["Net profit, year 1", "صافي ربح السنة الأولى", function (x) { return fmt(x.net[0]); }],
      ["Net profit, year 5", "صافي ربح السنة الخامسة", function (x) { return fmt(x.net[4]); }],
      ["Net present value (NPV)", "صافي القيمة الحالية", function (x) { return fmt(x.npv); }],
      ["Yearly return (IRR)", "معدل العائد الداخلي", function (x) { return pct(x.irr); }],
      ["Sales, year 1", "مبيعات السنة الأولى", function (x) { return fmt(x.rev[0]); }]
    ];
    return rows.map(function (q) {
      return "<tr><td>" + q[0] + "<span" + AR + ">" + q[1] + "</span></td>" + ["downside", "base", "upside"].map(function (k) {
        return "<td class='n'>" + q[2](r[k]) + "</td>"; }).join("") + "</tr>";
    }).join("");
  }

  function cashTable(r) {
    return [0, 1, 2, 3, 4, 5].map(function (y) {
      return "<tr><td>" + (y ? "Year " + y + " <span lang='ar' dir='rtl'>السنة " + y + "</span>" : "Opening <span lang='ar' dir='rtl'>الافتتاح</span>") + "</td>"
        + ["downside", "base", "upside"].map(function (k) { return "<td class='n'>" + fmt(r[k].cum[y]) + "</td>"; }).join("") + "</tr>";
    }).join("");
  }

  function short(n) {
    var a = Math.abs(n), s = a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, "") + "M" : a >= 1e3 ? Math.round(a / 1e3) + "K" : String(Math.round(a));
    return (n < 0 ? "-" : "") + s;
  }
  function ticks(lo, hi) {
    var raw = (hi - lo) / 4 || 1, mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), step = [1, 2, 2.5, 5, 10].filter(function (m) { return m * mag >= raw; })[0] * mag, out = [];
    for (var t = Math.ceil(lo / step) * step; t <= hi + step * 1e-9; t += step) out.push(Math.abs(t) < step * 1e-9 ? 0 : t);
    return out;
  }

  function chart(r) {
    var box = $("chart"), W = Math.max(280, box.clientWidth), H = 240, L = 46, R = 76, T = 12, B = 26, ks = ["upside", "base", "downside"];
    var vals = [0]; ks.forEach(function (k) { vals = vals.concat(r[k].cum); });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), pad = (hi - lo) * 0.06 || 1; lo -= pad; hi += pad;
    var x = function (y) { return L + (W - L - R) * y / 5; }, yy = function (v) { return T + (H - T - B) * (hi - v) / (hi - lo); };
    var s = ticks(lo, hi).map(function (t) {
      return "<line x1='" + L + "' x2='" + (W - R) + "' y1='" + yy(t) + "' y2='" + yy(t) + "' class='" + (t === 0 ? "f-zero" : "f-grid") + "'/><text x='" + (L - 6) + "' y='" + (yy(t) + 4) + "' text-anchor='end'>" + short(t) + "</text>";
    }).join("");
    for (var y = 0; y <= 5; y++) s += "<text x='" + x(y) + "' y='" + (H - 6) + "' text-anchor='middle'>" + (y ? "Y" + y : "Open") + "</text>";
    var ends = ks.map(function (k) { return { k: k, y: yy(r[k].cum[5]) }; }).sort(function (a, b) { return a.y - b.y; });
    for (var i = 1; i < 3; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 15); // keep the end labels apart
    var over = ends[2].y - (H - B); if (over > 0) ends.forEach(function (e, j) { e.y -= over; if (j) e.y = Math.max(e.y, ends[j - 1].y + 15); });
    ks.slice().sort(function (a) { return a === "base" ? 1 : -1; }).forEach(function (k) {
      s += "<path class='f-line f-" + k + "' d='M" + r[k].cum.map(function (v, y) { return x(y).toFixed(1) + "," + yy(v).toFixed(1); }).join("L") + "'/>";
    });
    ends.forEach(function (e) { s += "<text x='" + (W - R + 8) + "' y='" + (e.y + 4) + "' class='f-end" + (e.k === "base" ? " f-strong" : "") + "'>" + NAMES[e.k][0] + "</text>"; });
    s += "<g id='hover' visibility='hidden'><line id='hx' y1='" + T + "' y2='" + (H - B) + "' class='f-cross'/>" + ks.map(function (k) { return "<circle r='4' class='f-dot f-" + k + "'/>"; }).join("") + "</g>";
    box.innerHTML = "<svg width='" + W + "' height='" + H + "' viewBox='0 0 " + W + " " + H + "' role='img' aria-label='Cumulative cash by year in three scenarios. The same numbers are in the table below.'>" + s + "</svg><div class='f-tip' id='tip' hidden></div>";
    var svg = box.firstChild, g = $("hover"), tip = $("tip");
    svg.onpointermove = svg.onpointerdown = function (e) {
      var px = e.clientX - svg.getBoundingClientRect().left, y = Math.max(0, Math.min(5, Math.round((px - L) / (W - L - R) * 5)));
      g.setAttribute("visibility", "visible"); $("hx").setAttribute("x1", x(y)); $("hx").setAttribute("x2", x(y));
      ks.forEach(function (k, j) { var c = g.querySelectorAll("circle")[j]; c.setAttribute("cx", x(y)); c.setAttribute("cy", yy(r[k].cum[y])); });
      tip.innerHTML = "<b>" + (y ? "After year " + y : "At opening") + "</b>" + ks.map(function (k) { return "<span>" + NAMES[k][0] + "<em>" + fmt(r[k].cum[y]) + "</em></span>"; }).join("");
      tip.hidden = false; tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, x(y) + (y > 2 ? -tip.offsetWidth - 10 : 10))) + "px";
    };
    svg.onpointerleave = function () { g.setAttribute("visibility", "hidden"); tip.hidden = true; };
  }

  function render() {
    var q = read(), cur = $("cur").value;
    document.querySelectorAll("[data-cur]").forEach(function (e) { e.textContent = cur; });
    $("errors").hidden = !q.bad.length;
    $("answers").hidden = !!q.bad.length;
    if (q.bad.length) {
      last = null;
      $("errors").innerHTML = "<p class='f-status f-warn'>Check the outlined box" + (q.bad.length > 1 ? "es" : "") + ". Use plain numbers such as 12500 or 12,500.</p><p class='f-status f-warn ar' lang='ar' dir='rtl'>راجع الخانات المحددة، واستخدم أرقامًا فقط مثل 12500 أو 12,500.</p>";
      return;
    }
    last = all(q.d);
    $("verdict").innerHTML = verdict(last, cur);
    $("rows").innerHTML = table(last);
    $("cash").innerHTML = cashTable(last);
    chart(last);
  }

  // Numbers can be shared as a link. They sit after the "#", which browsers do not send to the server.
  function link() {
    var p = KEYS.concat("cur").filter(function (k) { return $(k).value !== defaults[k]; }).map(function (k) { return k + "=" + encodeURIComponent($(k).value); });
    return location.href.split("#")[0] + (p.length ? "#" + p.join("&") : "");
  }
  function load() {
    location.hash.slice(1).split("&").forEach(function (kv) {
      var i = kv.indexOf("="), k = kv.slice(0, i), v;
      if (i < 1 || (k !== "cur" && KEYS.indexOf(k) < 0)) return;
      try { v = decodeURIComponent(kv.slice(i + 1)).slice(0, 24); } catch (e) { return; }
      if (k !== "cur" || AR_CUR[v]) $(k).value = v;
    });
  }
  function summary() {
    var cur = $("cur").value, b = last.base, w = last.downside;
    return "Feasibility check (" + cur + ", 5 years)\nMost cash needed: " + fmt(b.need) + " base, " + fmt(w.need) + " downside\nPayback: " + payText(b) + " years base, " + payText(w)
      + " downside\nNet profit year 1 / year 5: " + fmt(b.net[0]) + " / " + fmt(b.net[4]) + "\nNPV: " + fmt(b.npv) + " base, " + fmt(w.npv) + " downside\nIRR: " + pct(b.irr) + " base\n" + link();
  }
  function copy(btn, text) {
    var old = btn.dataset.label || (btn.dataset.label = btn.textContent);
    var done = function (t) { btn.textContent = t; setTimeout(function () { btn.textContent = old; }, 2000); };
    if (!navigator.clipboard) return done("Copy is blocked here");
    navigator.clipboard.writeText(text).then(function () { done("Copied · تم النسخ"); }, function () { done("Copy is blocked here"); });
  }

  load();
  KEYS.forEach(function (k) { $(k).addEventListener("input", render); });
  $("cur").addEventListener("change", render);
  $("copySummary").onclick = function () { if (last) copy(this, summary()); };
  $("copyLink").onclick = function () { copy(this, link()); };
  $("reset").onclick = function () { KEYS.concat("cur").forEach(function (k) { $(k).value = defaults[k]; }); history.replaceState(null, "", location.pathname + location.search); render(); };
  var w = 0;
  addEventListener("resize", function () { if (last && $("chart").clientWidth !== w) { w = $("chart").clientWidth; chart(last); } });
  render();
})(typeof self !== "undefined" ? self : this);
