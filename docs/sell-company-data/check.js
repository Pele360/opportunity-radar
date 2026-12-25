// "Can you license your company's data to AI labs?" check. Runs in the browser; nothing is sent.
// assess() and summary() are pure and exported for Node: tools/sell-company-data/check.test.mjs
(function (root) {
  "use strict";
  var LABELS = {
    status: { operating: "Operating", closing: "Closing down", closed: "Already closed" },
    people: { "1-24": "1 to 24 people", "25-49": "25 to 49 people", "50+": "50 or more people" },
    right: { yes: "I can sign for the company", others: "Others must approve too", no: "I can't sign for it" },
    region: { no: "No EU or UK staff or customers", yes: "Some EU or UK staff or customers", unsure: "Not sure about EU or UK people" }
  };
  var KINDS = { email: "Email", chat: "Team chat", docs: "Documents and procedures", tickets: "Support tickets and CRM", code: "Source code and project history" };
  var SENSITIVE = { clients: "Client work under contract or NDA", records: "Health, payment or ID records", legal: "Emails with lawyers" };

  // a = { status, people, right, region, kinds: [], sensitive: [] }
  function assess(a) {
    var missing = ["status", "people", "right", "region"].filter(function (k) { return !a || !LABELS[k][a[k]]; });
    var kinds = ((a && a.kinds) || []).filter(function (k) { return KINDS[k]; });
    var sens = ((a && a.sensitive) || []).filter(function (k) { return SENSITIVE[k]; });
    if (missing.length || !kinds.length) return { status: "empty", notes: [] };
    var notes = [], blocked = false, legal = false, small = false;
    if (a.right === "no") { blocked = true; notes.push("Start with the person who can sign: an owner, director or, in a formal liquidation, the liquidator."); }
    if (a.right === "others") { legal = true; notes.push("Get the other owners' or directors' approval in writing before you share anything."); }
    if (sens.indexOf("clients") >= 0) { legal = true; notes.push("Client contracts and NDAs may forbid this. Leave that material out unless the client agrees in writing."); }
    if (sens.indexOf("records") >= 0) { legal = true; notes.push("Leave health, payment and ID records out completely. Don't rely on someone else to remove them."); }
    if (sens.indexOf("legal") >= 0) { legal = true; notes.push("Leave out emails with your lawyers. Sharing them can end their legal protection."); }
    if (a.region !== "no") { legal = true; notes.push("EU and UK privacy law can cover staff and customer messages even after names are replaced. Ask a privacy lawyer first."); }
    if (a.people === "1-24") { small = true; notes.push("One broker's published minimum is 25 employees, so it would turn you down. Smaller sales have been reported, mostly for code. Ask before you prepare anything."); }
    if (a.status === "closed") notes.push("Check that you still have admin access to the accounts, and that the company can still sign a contract.");
    if (a.status === "closing") notes.push("Don't cancel your email, chat and code accounts yet. Many providers delete the data after cancellation.");
    if (!notes.length) notes.push("Have a lawyer read the contract before you sign, whoever the buyer is.");
    return { status: blocked ? "blocked" : small ? "small" : legal ? "legal" : "ask", notes: notes };
  }

  function summary(a) {
    var pick = function (m, ids) { return (ids || []).filter(function (k) { return m[k]; }).map(function (k) { return m[k]; }).join(", ") || "None"; };
    return ["Company status: " + (LABELS.status[a.status] || "-"), "Team size at its largest: " + (LABELS.people[a.people] || "-"),
      "Signing: " + (LABELS.right[a.right] || "-"), "EU/UK: " + (LABELS.region[a.region] || "-"),
      "Data: " + pick(KINDS, a.kinds), "Sensitive material: " + pick(SENSITIVE, a.sensitive)].join("\n");
  }

  root.CompanyDataCheck = { assess: assess, summary: summary };
  if (typeof module !== "undefined" && module.exports) module.exports = root.CompanyDataCheck;
  if (typeof document === "undefined") return;

  var HEAD = {
    empty: "Answer the questions to see where you stand.",
    ask: "Worth asking a buyer.",
    legal: "Possible, but sort these out first.",
    small: "Probably too small for most buyers.",
    blocked: "You can't agree to this yourself."
  };
  var MAIL = "premiumproducts.me@gmail.com";
  function read() {
    var val = function (n) { var e = document.querySelector('input[name="' + n + '"]:checked'); return e ? e.value : ""; };
    var all = function (n) { return Array.prototype.map.call(document.querySelectorAll('input[name="' + n + '"]:checked'), function (e) { return e.value; }); };
    return { status: val("status"), people: val("people"), right: val("right"), region: val("region"), kinds: all("kinds"), sensitive: all("sensitive") };
  }
  function render() {
    var a = read(), r = assess(a), box = document.getElementById("result");
    box.innerHTML = "";
    var p = document.createElement("p"); p.className = "sd-head"; p.textContent = HEAD[r.status]; box.appendChild(p);
    if (r.notes.length) {
      var ul = document.createElement("ul");
      r.notes.forEach(function (n) { var li = document.createElement("li"); li.textContent = n; ul.appendChild(li); });
      box.appendChild(ul);
    }
    var body = "Company name and website:\nCountry:\nYears of records:\n\n" + (r.status === "empty" ? "" : summary(a) + "\n\n") +
      "Please don't attach any company data to this email.";
    document.getElementById("mail").href = "mailto:" + MAIL + "?subject=" + encodeURIComponent("Company data introduction") + "&body=" + encodeURIComponent(body);
  }
  document.getElementById("check").addEventListener("change", render);
  render();
})(typeof globalThis !== "undefined" ? globalThis : this);
