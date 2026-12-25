// Page logic: form, live preview, printing, and the licence key for the full pack.
// The child's name stays in this browser. Only a licence key is ever sent, and only to Gumroad.
(function () {
  "use strict";
  // ===== After the Gumroad product exists: paste its link, product ID and price label here. =====
  // While PRODUCT_ID is empty the page says the full pack isn't on sale yet and nothing is sent.
  var SALE = window.PACK_SALE || { PRODUCT_ID: "", PRODUCT_URL: "", PRICE: "" };
  // ===============================================================================================
  var FREE = 3, KEY = "pele360.ramadan", FORM = "pele360.ramadan.form", DAY = 864e5;
  var $ = function (id) { return document.getElementById(id); }, U = JSON.parse($("ui").textContent), R = window.PackRender, lang = document.documentElement.lang;
  function get(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function set(k, v) { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch (e) {} }
  var lic = get(KEY), form = get(FORM) || {}, edition = form.edition || 1, pack, shown = "";
  // A checked key works offline for the season. If Gumroad can't be reached, a well-formed key works for 7 days and is checked again:
  // a parent who paid is never stuck because of a blocked request.
  function unlocked() { return !!(lic && lic.key && (lic.checked || Date.now() - lic.since < 7 * DAY)); }

  function name() { return $("name").value.trim().replace(/\s+/g, " ").slice(0, 24) || U.sample; }
  function age() { return document.querySelector("input[name=age]:checked").value; }
  function paper() { return $("paper").value; }
  function sheets(full) {
    var html = R.cover(pack) + R.tracker(pack);
    pack.days.slice(0, full ? 30 : FREE).forEach(function (d) { html += R.dayPage(d, pack); });
    return full ? html + R.certificate(pack) + R.answers(pack) : html;
  }
  function draw() {
    var id = [name(), age(), edition, paper(), unlocked()].join("|");
    if (id === shown) return; shown = id;
    pack = window.PackMaker.makePack({ name: name(), age: age(), lang: lang, edition: edition }, window.PACK_CONTENT);
    document.body.dataset.paper = paper();
    $("pageSize").textContent = "@page{size:" + (paper() === "letter" ? "letter" : "A4") + " portrait;margin:0}";
    $("hero").innerHTML = R.cover(pack) + R.dayPage(pack.days[0], pack);
    var h = R.tracker(pack);
    pack.days.forEach(function (d) {
      if (d.n === 1) return;
      h += d.n <= FREE || unlocked() ? R.dayPage(d, pack) : '<div class="locked"><span>' + R.svg(24, 24, R.moonPath(d.n, 12, 12, 11), "moon") + "</span><b>" + d.n + "</b><small>" + R.typeName(d, lang) + "</small></div>";
    });
    $("pages").innerHTML = h;
    document.querySelectorAll("[data-name]").forEach(function (e) { e.textContent = name(); });
    set(FORM, { name: $("name").value, age: age(), paper: paper(), edition: edition });
  }
  function print(full) {
    draw(); $("print").innerHTML = sheets(full); var t = document.title; document.title = R.title(pack);
    // Fonts load only once used: wait for them so the first print isn't in a fallback font.
    (document.fonts && document.fonts.ready || Promise.resolve()).then(function () { setTimeout(function () { window.print(); document.title = t; }, 60); });
  }
  function sale() {
    var on = !!SALE.PRODUCT_ID, u = unlocked();
    $("offsale").hidden = on || u; $("buy").hidden = !on || u; $("owned").hidden = !u;
    $("printBtn").textContent = u ? U.printAll : U.printFree;
    $("buyLink").href = SALE.PRODUCT_URL || "#"; $("price").textContent = SALE.PRICE || "";
  }
  function check(key, quiet) {
    var msg = $("keyMsg"), say = function (t) { if (!quiet) msg.textContent = t; };
    key = window.ProCore.normalizeKey(key);
    if (!window.ProCore.looksLikeKey(key)) { say(U.badKey); return; }
    say(U.checking);
    var body = new URLSearchParams({ product_id: SALE.PRODUCT_ID, license_key: key, increment_uses_count: quiet ? "false" : "true" });
    fetch("https://api.gumroad.com/v2/licenses/verify", { method: "POST", body: body, credentials: "omit", cache: "no-store" })
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { return window.ProCore.interpretVerify(r.status, j); }); }, function () { return window.ProCore.interpretVerify(0, null); })
      .then(function (v) {
        if (v.result === "invalid") { lic = null; set(KEY, null); say(U.badKey); }
        else { lic = { key: key, checked: v.result === "valid", since: quiet && lic ? lic.since : Date.now() }; set(KEY, lic); say(""); }
        sale(); draw();
      });
  }

  if (form.name) $("name").value = form.name;
  if (form.age && $("age-" + form.age)) $("age-" + form.age).checked = true;
  $("paper").value = form.paper || (/-(US|CA|MX)$/i.test(navigator.language || "") ? "letter" : "a4");
  var timer; $("form").addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(draw, 180); });
  $("form").addEventListener("submit", function (e) { e.preventDefault(); print(unlocked()); });
  $("again").addEventListener("click", function () { edition++; draw(); });
  $("printAll").addEventListener("click", function () { print(true); });
  $("keyForm").addEventListener("submit", function (e) { e.preventDefault(); check($("key").value); });
  $("share").addEventListener("click", function () {
    var url = document.querySelector("link[rel=canonical]").href, b = this;
    if (navigator.share) navigator.share({ title: document.title, url: url }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { b.textContent = U.copied; });
  });
  window.addEventListener("afterprint", function () { $("print").innerHTML = ""; });
  sale(); draw();
  if (SALE.PRODUCT_ID && lic && lic.key && !lic.checked) check(lic.key, true);
})();
