// Pure logic for the Pro features (no DOM, no chrome.* calls), so it can be unit-tested in Node:
//   node --test chrome-extension/tests/*.test.js
// Loaded in the popup as a plain script (exposes window.ProCore) and in Node via require().
(function (root) {
  const DAY = 24 * 60 * 60 * 1000;
  // Re-check a stored license with Gumroad this often (only when the popup is opened and online).
  const RECHECK_EVERY_MS = 7 * DAY;
  // If Gumroad can't be reached (offline, outage), Pro keeps working this long after the last good check.
  const OFFLINE_GRACE_MS = 30 * DAY;
  const WARN_AT = 0.8; // budget warning from 80% of the monthly budget

  // ---------- CSV ----------
  // RFC 4180 quoting. Text cells that start with = + - @ (or tab / CR) get a leading ' so a spreadsheet
  // never runs them as formulas (custom model names are user input). Numbers are written as numbers.
  function csvCell(v) {
    if (v == null) return "";
    if (typeof v === "number") return isFinite(v) ? String(v) : "";
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCsv(rows) {
    return rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
  }

  const round = (x, d) => Math.round(x * 10 ** d) / 10 ** d;

  // models: [{ provider, model, input, output, custom? }], workload: { inTok, outTok, perDay }
  // Returns rows sorted cheapest first, same maths as the calculator table.
  function comparisonRows(models, workload) {
    const { inTok, outTok, perDay } = workload;
    const rows = models.map((m) => {
      const perReq = (inTok * m.input + outTok * m.output) / 1e6;
      return { provider: m.provider, model: m.model, input: m.input, output: m.output, custom: !!m.custom,
        perReq, perDay: perReq * perDay, month: perReq * perDay * 30, year: perReq * perDay * 365 };
    }).sort((a, b) => a.month - b.month);
    const cheapest = rows.length ? rows[0].month : 0;
    rows.forEach((r) => { r.vsCheapest = cheapest > 0 ? r.month / cheapest : null; });
    return rows;
  }

  function comparisonCsv(models, workload, budget) {
    const rows = comparisonRows(models, workload);
    const head = ["Provider", "Model", "Custom", "Input $/1M", "Output $/1M", "Input tokens/request",
      "Output tokens/request", "Requests/day", "Cost/request $", "Cost/day $", "Cost/month (30d) $", "Cost/year $",
      "vs cheapest"];
    if (budget > 0) head.push("Monthly budget $", "% of budget");
    return toCsv([head, ...rows.map((r) => {
      const line = [r.provider, r.model, r.custom ? "yes" : "no", r.input, r.output, workload.inTok, workload.outTok,
        workload.perDay, round(r.perReq, 8), round(r.perDay, 6), round(r.month, 4), round(r.year, 4),
        r.vsCheapest == null ? "" : round(r.vsCheapest, 2)];
      if (budget > 0) line.push(budget, round((r.month / budget) * 100, 1));
      return line;
    })]);
  }

  // ---------- Budget ----------
  // monthCost: projected cost per 30 days; budget: $ per month; perReq: $ per request.
  // level: "none" (no budget set) | "ok" | "warn" (>= 80%) | "over" (> 100%).
  function budgetStatus(monthCost, budget, perReq) {
    if (!(budget > 0)) return { level: "none", pct: 0, maxPerDay: null, headroom: 0 };
    const pct = monthCost / budget;
    const maxPerDay = perReq > 0 ? Math.floor(budget / 30 / perReq) : null; // null = unlimited (free)
    const level = pct > 1 ? "over" : pct >= WARN_AT ? "warn" : "ok";
    return { level, pct, maxPerDay, headroom: budget - monthCost };
  }

  // A saved scenario's own monthly cost, at the prices saved with it.
  function scenarioMonthly(s) {
    const perReq = ((+s.inTok || 0) * (+s.priceIn || 0) + (+s.outTok || 0) * (+s.priceOut || 0)) / 1e6;
    return perReq * (+s.perDay || 0) * 30;
  }

  // ---------- Custom models ----------
  function validateCustomModel(input, existing) {
    const model = String(input.model || "").trim().slice(0, 60);
    const provider = String(input.provider || "").trim().slice(0, 30) || "Custom";
    const inP = parseFloat(input.input), outP = parseFloat(input.output);
    if (!model) return { error: "Give the model a name." };
    if (!(isFinite(inP) && inP >= 0) || !(isFinite(outP) && outP >= 0)) return { error: "Prices must be 0 or more." };
    if ((existing || []).some((m) => m.provider === provider && m.model === model))
      return { error: "You already have a model with that name." };
    return { model: { provider, model, input: inP, output: outP, custom: true } };
  }

  // ---------- Scenarios ----------
  function validateScenarioName(name, existing) {
    const n = String(name || "").trim().slice(0, 60);
    if (!n) return { error: "Name the scenario first." };
    return { name: n, replaces: (existing || []).some((s) => s.name === n) };
  }

  // ---------- License ----------
  const normalizeKey = (k) => String(k || "").trim();

  // Turns the Gumroad /v2/licenses/verify answer into "valid" | "invalid" | "error".
  // "invalid" is a definite no from Gumroad (unknown, disabled, refunded, charged back, disputed, membership
  // ended); "error" means we couldn't get an answer (offline, 5xx, rate limit) and must not lock anyone out.
  function interpretVerify(status, body) {
    if (status === 0 || status == null) return { result: "error", reason: "Couldn't reach Gumroad." };
    if (status === 404 || (body && body.success === false && status < 500))
      return { result: "invalid", reason: (body && body.message) || "Gumroad doesn't recognise this license key." };
    if (status >= 400 || !body || body.success !== true || !body.purchase)
      return { result: "error", reason: "Gumroad didn't answer (HTTP " + status + "). Try again later." };
    const p = body.purchase;
    if (p.refunded) return { result: "invalid", reason: "This purchase was refunded." };
    if (p.chargebacked) return { result: "invalid", reason: "This purchase was charged back." };
    if (p.disputed && !p.dispute_won) return { result: "invalid", reason: "This purchase is disputed." };
    if (p.subscription_ended_at || p.subscription_cancelled_at || p.subscription_failed_at)
      return { result: "invalid", reason: "This membership has ended." };
    return { result: "valid", email: p.email || "" };
  }

  // license: { key, verifiedAt, email } stored in chrome.storage.local (or null).
  // Returns { pro, recheck, reason }: pro = unlock features now; recheck = ask Gumroad again in the background.
  function licenseState(license, now) {
    if (!license || !license.key || !license.verifiedAt) return { pro: false, recheck: false };
    const age = now - license.verifiedAt;
    if (age < 0) return { pro: true, recheck: true }; // clock moved back: keep Pro, check again
    if (age <= RECHECK_EVERY_MS) return { pro: true, recheck: false };
    if (age <= OFFLINE_GRACE_MS) return { pro: true, recheck: true };
    return { pro: false, recheck: true, reason: "Pro needs a quick online license check (last one over 30 days ago)." };
  }

  // What to store after a re-check: returns the new license object, or null to remove it.
  function applyRecheck(license, verdict, now) {
    if (verdict.result === "valid") return { ...license, verifiedAt: now, email: verdict.email || license.email || "" };
    if (verdict.result === "invalid") return null;
    return license; // "error": keep what we have; licenseState's grace period decides
  }

  const api = { csvCell, toCsv, comparisonRows, comparisonCsv, budgetStatus, scenarioMonthly, validateCustomModel,
    validateScenarioName, normalizeKey, interpretVerify, licenseState, applyRecheck,
    RECHECK_EVERY_MS, OFFLINE_GRACE_MS, WARN_AT };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ProCore = api;
})(typeof window !== "undefined" ? window : globalThis);
