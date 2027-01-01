// Sanadium Pro: license logic shared by the free web tools (no DOM, no network), so it can be tested in Node:
//   node tools/pro/test.mjs
// Same rules as the LLM Cost Calculator extension's Pro (chrome-extension/pro-core.js in PR #31), so one
// Gumroad license key behaves the same everywhere: weekly re-check, 30 days of grace when Gumroad can't be
// reached, and a refunded / charged-back / disputed / ended purchase stops Pro at the next check.
// This is honest-buyer protection on a static site, not DRM: the tools run in the visitor's browser.
(function (root) {
  "use strict";
  var DAY = 24 * 60 * 60 * 1000;
  var RECHECK_EVERY_MS = 7 * DAY;
  var OFFLINE_GRACE_MS = 30 * DAY;

  function normalizeKey(k) { return String(k == null ? "" : k).trim(); }

  // Gumroad keys look like XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX (hex). Only a sanity check before asking Gumroad.
  function looksLikeKey(k) { return /^[A-Za-z0-9]{6,}(-[A-Za-z0-9]{4,}){2,}$/.test(normalizeKey(k)); }

  // Turns the Gumroad /v2/licenses/verify answer into "valid" | "invalid" | "error".
  // status 0 = the request never got an answer (offline, or the browser blocked it).
  function interpretVerify(status, body) {
    if (status === 0 || status == null) return { result: "error", reason: "network" };
    // Rate limit / timeout answers are not a "no": never lock a buyer out because Gumroad was busy.
    if (status === 408 || status === 429) return { result: "error", reason: "Gumroad is busy (HTTP " + status + "). Try again in a minute." };
    if (status === 404 || (body && body.success === false && status < 500))
      return { result: "invalid", reason: (body && body.message) || "Gumroad doesn't recognise this license key." };
    if (status >= 400 || !body || body.success !== true || !body.purchase)
      return { result: "error", reason: "Gumroad didn't answer (HTTP " + status + "). Try again later." };
    var p = body.purchase;
    if (p.refunded) return { result: "invalid", reason: "This purchase was refunded." };
    if (p.chargebacked) return { result: "invalid", reason: "This purchase was charged back." };
    if (p.disputed && !p.dispute_won) return { result: "invalid", reason: "This purchase is disputed." };
    if (p.subscription_ended_at || p.subscription_cancelled_at || p.subscription_failed_at)
      return { result: "invalid", reason: "This membership has ended." };
    return { result: "valid", email: p.email || "" };
  }

  // license: { key, verifiedAt, email } or null → { pro, recheck, reason }
  function licenseState(license, now) {
    if (!license || !license.key || !license.verifiedAt) return { pro: false, recheck: false };
    var age = now - license.verifiedAt;
    if (age < 0) return { pro: true, recheck: true };
    if (age <= RECHECK_EVERY_MS) return { pro: true, recheck: false };
    if (age <= OFFLINE_GRACE_MS) return { pro: true, recheck: true };
    return { pro: false, recheck: true, reason: "Pro needs a quick online license check (the last one was over 30 days ago)." };
  }

  // What to store after a background re-check: the new license, or null to remove it.
  function applyRecheck(license, verdict, now) {
    if (verdict.result === "valid") {
      var out = {}; for (var k in license) out[k] = license[k];
      out.verifiedAt = now; out.email = verdict.email || license.email || "";
      return out;
    }
    if (verdict.result === "invalid") return null;
    return license;
  }

  var api = { normalizeKey: normalizeKey, looksLikeKey: looksLikeKey, interpretVerify: interpretVerify,
    licenseState: licenseState, applyRecheck: applyRecheck, RECHECK_EVERY_MS: RECHECK_EVERY_MS, OFFLINE_GRACE_MS: OFFLINE_GRACE_MS };
  if (typeof module === "object" && module.exports) module.exports = api; else root.ProCore = api;
})(typeof self !== "undefined" ? self : this);
