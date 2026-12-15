// Pro features for the extension popup: license check (Gumroad), saved scenarios, monthly budget alert,
// CSV export of the comparison, and the user's own models. Pure logic lives in pro-core.js (tested in Node).
// Uses $ / el / money and window.__calc from calc.js, window.__showTab from tokens.js (load those first).
(function () {
  // ===== OWNER: fill these two in after creating the "LLM Cost Calculator Pro" product on Gumroad. =====
  // GUMROAD_PRODUCT_ID: the product's ID shown in the "License key" block of the product's Content page while
  // editing it on Gumroad (turn on "Generate a unique license key per sale" first). It is not secret.
  // While it is empty, the upgrade button opens the placeholder below and no license can be activated;
  // every free feature keeps working.
  const GUMROAD_PRODUCT_ID = "";
  // GUMROAD_PRODUCT_URL: the product's page, e.g. "https://htoomee.gumroad.com/l/xxxxx". Empty = placeholder.
  const GUMROAD_PRODUCT_URL = "";
  const PLACEHOLDER_URL = "https://htoomee.gumroad.com/"; // seller's store page until the product exists
  // ======================================================================================================

  const VERIFY_URL = "https://api.gumroad.com/v2/licenses/verify";
  const P = window.ProCore;

  // chrome.storage.local in the extension; localStorage when popup.html is opened as a plain file
  // (store screenshots, local preview) so nothing throws there.
  const ext = globalThis.browser || globalThis.chrome;
  const hasExtStorage = !!(ext && ext.storage && ext.storage.local);
  const store = {
    async get(keys) {
      if (hasExtStorage) return ext.storage.local.get(keys);
      const out = {};
      keys.forEach((k) => { const v = localStorage.getItem("llmcc." + k); if (v != null) out[k] = JSON.parse(v); });
      return out;
    },
    async set(obj) {
      if (hasExtStorage) return ext.storage.local.set(obj);
      Object.entries(obj).forEach(([k, v]) => localStorage.setItem("llmcc." + k, JSON.stringify(v)));
    },
    async remove(keys) {
      if (hasExtStorage) return ext.storage.local.remove(keys);
      keys.forEach((k) => localStorage.removeItem("llmcc." + k));
    },
  };

  let pro = false, license = null, scenarios = [], budget = 0, customModels = [], last = null;

  const say = (id, text) => { $(id).textContent = text || ""; };
  const num = (v) => { const x = parseFloat(v); return isFinite(x) && x >= 0 ? x : 0; };
  const labelOf = (m) => m.provider + " · " + m.model;
  const currentLabel = () => {
    const m = window.__calc.allModels()[parseInt($("preset").value, 10)];
    return m ? labelOf(m) : null;
  };
  function selectByLabel(label) {
    const i = label ? window.__calc.allModels().findIndex((m) => labelOf(m) === label) : -1;
    $("preset").value = String(i);
    return i;
  }

  // ---------- License ----------
  // Firefox (140+) asks the user before an add-on sends data out. The Firefox build declares
  // "authenticationInfo" as optional data collection (see build.sh), so ask for it the first time a key is
  // checked. Chrome / Edge have no such API: there this is always true.
  const isFirefox = () => !!(globalThis.browser && browser.runtime && browser.runtime.getBrowserInfo && browser.permissions);
  async function firefoxConsent(ask) {
    if (!isFirefox()) return true;
    try {
      if (ask) return await browser.permissions.request({ data_collection: ["authenticationInfo"] });
      const perms = await browser.permissions.getAll();
      return !perms.data_collection || perms.data_collection.includes("authenticationInfo");
    } catch (e) {
      return false;
    }
  }

  async function verifyWithGumroad(key, increment) {
    const body = new URLSearchParams({ product_id: GUMROAD_PRODUCT_ID, license_key: key,
      increment_uses_count: increment ? "true" : "false" });
    let status = 0, json = null;
    const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 10000);
    try {
      const r = await fetch(VERIFY_URL, { method: "POST", body, signal: ctrl.signal, credentials: "omit", cache: "no-store" });
      status = r.status;
      try { json = await r.json(); } catch (e) { json = null; }
    } catch (e) {
      status = 0;
    } finally {
      clearTimeout(t);
    }
    return P.interpretVerify(status, json);
  }

  function setPro(on, note) {
    pro = on;
    $("pro-fields").disabled = !on;
    $("cm-fields").disabled = !on;
    $("pro-locked-note").hidden = on;
    $("lic-form").hidden = on;
    $("lic-remove").hidden = !on;
    $("buy").hidden = on;
    say("lic-status", on
      ? "Pro is active" + (license && license.email ? " (" + license.email + ")" : "") + ". Thank you!"
      : note || (GUMROAD_PRODUCT_ID ? "Pro is not active in this browser." : "Pro is coming soon."));
    $("lic-status").className = on ? "lvl-ok" : "";
    applyCustomModels();
    updateBudget();
  }

  async function activate() {
    const key = P.normalizeKey($("lic-key").value);
    if (!key) return say("lic-status", "Paste the license key from your Gumroad receipt first.");
    if (!GUMROAD_PRODUCT_ID) return say("lic-status", "Pro isn't on sale yet, so there is no key to check.");
    if (!(await firefoxConsent(true))) // first await in the click handler, so Firefox still sees the click
      return say("lic-status", "The key can only be checked if you allow sending it to Gumroad.");
    $("lic-activate").disabled = true;
    say("lic-status", "Checking your key with Gumroad…");
    const v = await verifyWithGumroad(key, true);
    $("lic-activate").disabled = false;
    if (v.result !== "valid") return say("lic-status", v.reason);
    license = { key, verifiedAt: Date.now(), email: v.email || "" };
    await store.set({ license });
    $("lic-key").value = "";
    setPro(true);
  }

  async function removeLicense() {
    license = null;
    await store.remove(["license"]);
    setPro(false, "License removed from this browser. Your scenarios, budget and models are kept.");
  }

  async function recheck() {
    if (!(await firefoxConsent(false))) return;
    const v = await verifyWithGumroad(license.key, false);
    const next = P.applyRecheck(license, v, Date.now());
    if (!next) {
      license = null;
      await store.remove(["license"]);
      return setPro(false, "Pro was turned off: " + v.reason);
    }
    if (next !== license) { license = next; await store.set({ license }); }
    const st = P.licenseState(license, Date.now());
    if (st.pro !== pro) setPro(st.pro, st.reason);
  }

  // ---------- Your models ----------
  function applyCustomModels() {
    const label = currentLabel();
    window.__customModels = pro ? customModels : [];
    window.__calc.fillPresets();
    if (label) selectByLabel(label); // if the model was removed this falls back to "Custom prices"
    window.__calc.render();
    $("cm-table").replaceChildren(...customModels.map((m, i) => {
      const tr = el("tr"), td = el("td"), b = el("button", "Remove", { type: "button", "aria-label": "Remove " + m.model });
      b.addEventListener("click", () => removeModel(i));
      td.appendChild(b);
      tr.append(el("td", m.provider), el("td", m.model), el("td", "$" + m.input + " / $" + m.output), td);
      return tr;
    }));
  }

  async function addModel() {
    const r = P.validateCustomModel({ provider: $("cm-provider").value, model: $("cm-model").value,
      input: $("cm-in").value, output: $("cm-out").value }, customModels);
    if (r.error) return say("cm-msg", r.error);
    customModels = customModels.concat([r.model]);
    await store.set({ customModels });
    ["cm-model", "cm-in", "cm-out"].forEach((id) => { $(id).value = ""; });
    say("cm-msg", "Added " + r.model.model + ". It is in the Model list and the comparison.");
    applyCustomModels();
  }

  async function removeModel(i) {
    const m = customModels[i];
    customModels = customModels.filter((_, j) => j !== i);
    await store.set({ customModels });
    say("cm-msg", "Removed " + m.model + ".");
    applyCustomModels();
  }

  // ---------- Scenarios ----------
  function fillScenarios(selectName) {
    const list = $("sc-list");
    list.replaceChildren(...(scenarios.length
      ? scenarios.map((s) => el("option", s.name + " · " + money(P.scenarioMonthly(s)) + "/mo", { value: s.name }))
      : [el("option", "No saved scenarios yet", { value: "" })]));
    if (selectName) list.value = selectName;
    $("sc-load").disabled = $("sc-del").disabled = !scenarios.length;
  }

  async function saveScenario() {
    const r = P.validateScenarioName($("sc-name").value, scenarios);
    if (r.error) return say("pro-msg", r.error);
    const s = { name: r.name, model: currentLabel(), priceIn: num($("priceIn").value), priceOut: num($("priceOut").value),
      inTok: num($("inTok").value), outTok: num($("outTok").value), perDay: num($("perDay").value), savedAt: Date.now() };
    scenarios = scenarios.filter((x) => x.name !== s.name).concat([s]).sort((a, b) => a.name.localeCompare(b.name));
    await store.set({ scenarios });
    fillScenarios(s.name);
    say("pro-msg", (r.replaces ? "Updated " : "Saved ") + "\"" + s.name + "\".");
    updateBudget();
  }

  function loadScenario() {
    const s = scenarios.find((x) => x.name === $("sc-list").value);
    if (!s) return;
    ["priceIn", "priceOut", "inTok", "outTok", "perDay"].forEach((id) => { $(id).value = s[id]; });
    const i = selectByLabel(s.model);
    const m = window.__calc.allModels()[i];
    let note = "Loaded \"" + s.name + "\".";
    if (m && (m.input !== s.priceIn || m.output !== s.priceOut)) {
      $("preset").value = "-1";
      note += " Its saved prices differ from today's list for " + s.model + " ($" + m.input + " / $" + m.output +
        "); pick the model again to use today's prices.";
    } else if (s.model && i < 0) {
      note += " " + s.model + " is no longer in the list, so its saved prices are shown as custom prices.";
    }
    $("sc-name").value = s.name;
    window.__calc.render();
    say("pro-msg", note);
  }

  async function deleteScenario() {
    const name = $("sc-list").value;
    if (!name) return;
    scenarios = scenarios.filter((x) => x.name !== name);
    await store.set({ scenarios });
    fillScenarios();
    say("pro-msg", "Deleted \"" + name + "\".");
    updateBudget();
  }

  // ---------- Budget ----------
  function setBadge(level) {
    const action = ext && ext.action;
    if (!action || !action.setBadgeText) return;
    const text = !pro ? "" : level === "over" ? "!" : level === "warn" ? "80%" : "";
    const quiet = (p) => { if (p && p.catch) p.catch(() => {}); }; // badge is a nice-to-have
    try {
      quiet(action.setBadgeText({ text }));
      if (text) quiet(action.setBadgeBackgroundColor({ color: level === "over" ? "#B3261E" : "#A15C00" }));
    } catch (e) { /* ignore */ }
  }

  function updateBudget() {
    const status = $("budget-status"), all = $("budget-all");
    if (!pro || !last) { status.textContent = ""; status.className = ""; all.textContent = ""; setBadge("none"); return; }
    const month = last.perReq * last.perDay * 30;
    const b = P.budgetStatus(month, budget, last.perReq);
    status.className = b.level === "none" ? "muted" : "lvl-" + b.level;
    if (b.level === "none") {
      status.textContent = "Set a monthly budget to see how much of it this workload uses.";
    } else {
      const pct = Math.round(b.pct * 100) + "% of your " + money(budget) + " monthly budget (" + money(month) + "/month).";
      const room = b.maxPerDay == null ? "" : " The budget covers up to " + b.maxPerDay.toLocaleString() + " requests/day at these prices.";
      if (b.level === "over") {
        const fits = P.comparisonRows(window.__calc.allModels(), last).filter((r) => r.month <= budget).slice(0, 3)
          .map((r) => r.model + " (" + money(r.month) + ")");
        status.textContent = "Over budget: " + pct + room +
          (fits.length ? " Models that fit: " + fits.join(", ") + "." : " No listed model fits this workload.");
      } else {
        status.textContent = (b.level === "warn" ? "Close to budget: " : "Within budget: ") + pct + room;
      }
    }
    // The toolbar badge follows all saved scenarios together (your total planned spend), so it stays meaningful
    // after the popup closes. With no saved scenarios it follows the current workload.
    let badgeLevel = b.level;
    if (scenarios.length) {
      const total = scenarios.reduce((a, s) => a + P.scenarioMonthly(s), 0);
      const t = P.budgetStatus(total, budget, 0);
      badgeLevel = t.level;
      all.textContent = "All " + scenarios.length + " saved scenario" + (scenarios.length > 1 ? "s" : "") + " together: " +
        money(total) + "/month" + (budget > 0 ? " = " + Math.round(t.pct * 100) + "% of budget" +
        (t.level === "over" ? " (over, toolbar badge shows !)" : "") : "") + ".";
    } else {
      all.textContent = "";
    }
    setBadge(badgeLevel);
  }

  // ---------- CSV ----------
  function exportCsv() {
    if (!last) return;
    const csv = "﻿" + P.comparisonCsv(window.__calc.allModels(), last, budget); // BOM: Excel reads UTF-8
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = el("a", null, { href: url, download: "llm-cost-comparison-" + new Date().toISOString().slice(0, 10) + ".csv" });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    say("pro-msg", "Exported " + window.__calc.allModels().length + " models for " + last.inTok + " in / " + last.outTok +
      " out tokens, " + last.perDay + " requests/day.");
  }

  // ---------- Init ----------
  async function init() {
    $("buy").href = GUMROAD_PRODUCT_URL || PLACEHOLDER_URL;
    document.addEventListener("calc:render", (e) => { last = e.detail; updateBudget(); });
    $("go-pro").addEventListener("click", () => window.__showTab("pro"));
    $("lic-activate").addEventListener("click", activate);
    $("lic-key").addEventListener("keydown", (e) => { if (e.key === "Enter") activate(); });
    $("lic-remove").addEventListener("click", removeLicense);
    $("cm-add").addEventListener("click", addModel);
    $("sc-save").addEventListener("click", saveScenario);
    $("sc-load").addEventListener("click", loadScenario);
    $("sc-del").addEventListener("click", deleteScenario);
    $("csv").addEventListener("click", exportCsv);
    $("budget").addEventListener("input", async () => {
      budget = num($("budget").value);
      await store.set({ budget });
      updateBudget();
    });

    let data = {};
    try { data = await store.get(["license", "scenarios", "budget", "customModels"]); } catch (e) { data = {}; }
    license = data.license || null;
    scenarios = Array.isArray(data.scenarios) ? data.scenarios : [];
    customModels = Array.isArray(data.customModels) ? data.customModels : [];
    budget = num(data.budget);
    if (budget) $("budget").value = budget;
    fillScenarios();

    const st = P.licenseState(license, Date.now());
    setPro(st.pro, st.reason);
    if (st.recheck && GUMROAD_PRODUCT_ID && navigator.onLine !== false) recheck();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
