// Sanadium Pro for the free web tools: one Gumroad license key unlocks the Pro parts of every tool.
// Needs pro-core.js first. Stores { key, verifiedAt, email } in localStorage under "pele360.pro".
// Nothing but the license key is ever sent, and only to Gumroad's license check.
(function () {
  "use strict";
  // ===== OWNER: fill both after creating the ONE "Sanadium Pro" product on Gumroad (license keys on). =====
  // Use the same product ID in chrome-extension/pro.js (GUMROAD_PRODUCT_ID) so one key works everywhere.
  // While PRODUCT_ID is empty, Pro is "not on sale yet": the free parts keep working and nothing is sent.
  var PRODUCT_ID = "";
  var PRODUCT_URL = "";
  // =========================================================================================================
  var VERIFY_URL = "https://api.gumroad.com/v2/licenses/verify";
  var STORE_KEY = "pele360.pro";
  var P = window.ProCore;
  var listeners = [];

  function load() {
    try { var v = JSON.parse(localStorage.getItem(STORE_KEY) || "null"); return v && typeof v === "object" ? v : null; }
    catch (e) { return null; }
  }
  function save(v) {
    try { if (v) localStorage.setItem(STORE_KEY, JSON.stringify(v)); else localStorage.removeItem(STORE_KEY); } catch (e) {}
  }
  function state() { return P.licenseState(load(), Date.now()); }
  function notify() { var s = state(); listeners.forEach(function (fn) { try { fn(s); } catch (e) {} }); }

  function verify(key, increment) {
    var body = new URLSearchParams({ product_id: PRODUCT_ID, license_key: key, increment_uses_count: increment ? "true" : "false" });
    var ctrl = typeof AbortController === "function" ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 10000) : null;
    return fetch(VERIFY_URL, { method: "POST", body: body, credentials: "omit", cache: "no-store", signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { return P.interpretVerify(r.status, j); }); },
            function () { return P.interpretVerify(0, null); })
      .then(function (v) { if (timer) clearTimeout(timer); return v; });
  }

  var MSG_NETWORK = "This page couldn't reach Gumroad to check the key. You may be offline, or your browser blocked the request. " +
    "Nothing was charged and the key is not used up: try again later.";

  function activate(key) {
    key = P.normalizeKey(key);
    if (!PRODUCT_ID) return Promise.resolve({ ok: false, message: "Pro isn't on sale yet." });
    if (!P.looksLikeKey(key)) return Promise.resolve({ ok: false, message: "That doesn't look like a license key. Copy it from your Gumroad receipt." });
    return verify(key, true).then(function (v) {
      if (v.result === "valid") { save({ key: key, verifiedAt: Date.now(), email: v.email || "" }); notify(); return { ok: true }; }
      return { ok: false, message: v.result === "invalid" ? v.reason : (v.reason === "network" ? MSG_NETWORK : v.reason) };
    });
  }
  function deactivate() { save(null); notify(); }

  function recheckIfDue() {
    var lic = load(), s = P.licenseState(lic, Date.now());
    if (!lic || !s.recheck || !PRODUCT_ID || (navigator.onLine === false)) return;
    verify(lic.key, false).then(function (v) { save(P.applyRecheck(lic, v, Date.now())); notify(); });
  }

  // A small card: buy link / key box / status. opts: { feature: "what Pro adds on this page" }
  function mount(el, opts) {
    if (!el) return;
    opts = opts || {};
    function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function render() {
      var s = state(), lic = load();
      var h = "<b>Sanadium Pro</b> <span class='muted'>· one key for every tool on this site</span>";
      if (opts.feature) h += "<p>" + opts.feature + "</p>";
      if (s.pro) {
        h += "<p class='pro-ok'>✓ Pro is on in this browser" + (lic && lic.email ? " (" + esc(lic.email) + ")" : "") + ".</p>" +
          "<button type='button' class='ghost' data-pro='off'>Remove the key from this browser</button>";
      } else if (!PRODUCT_ID) {
        h += "<p class='muted'>Pro isn't on sale yet. Everything free on this page works now.</p>";
      } else {
        h += (s.reason ? "<p class='pro-bad'>" + esc(s.reason) + "</p>" : "") +
          "<div class='pro-row'><input type='text' data-pro='key' placeholder='License key from your Gumroad receipt' autocomplete='off' spellcheck='false' aria-label='License key'>" +
          "<button type='button' data-pro='on'>Activate</button></div>" +
          "<p class='muted'>No key yet? <a href='" + esc(PRODUCT_URL) + "' target='_blank' rel='noopener'>Get Sanadium Pro</a>. Your key is checked with Gumroad and stays in this browser; nothing else is sent.</p>" +
          "<p class='pro-msg' data-pro='msg' role='status'></p>";
      }
      el.innerHTML = h;
      var on = el.querySelector("[data-pro=on]"), off = el.querySelector("[data-pro=off]");
      if (on) on.addEventListener("click", function () {
        var msg = el.querySelector("[data-pro=msg]"), key = el.querySelector("[data-pro=key]").value;
        on.disabled = true; msg.textContent = "Checking with Gumroad…";
        activate(key).then(function (r) { on.disabled = false; if (!r.ok) msg.textContent = r.message; });
      });
      if (off) off.addEventListener("click", deactivate);
    }
    listeners.push(render);
    render();
  }

  window.Pele360Pro = {
    isPro: function () { return state().pro; },
    onChange: function (fn) { listeners.push(fn); },
    activate: activate, deactivate: deactivate, mount: mount,
    onSale: function () { return !!PRODUCT_ID; }
  };
  recheckIfDue();
})();
