// Chat + evaluation UI for the Arabic HR-policy assistant demo (logic in hr.js, data in data.js).
// Everything runs on the visitor's device; nothing is sent or saved.
(function () {
  "use strict";
  var H = window.HRPolicy, D = window.HRPolicyData;
  var log = document.getElementById("log"), form = document.getElementById("send"), input = document.getElementById("q");
  if (!H || !D || !log || !form) return;
  var agent = H.agent(), titles = {};
  agent.sections.forEach(function (s) { titles[s.id] = s.title; });
  titles.abstain = "تحويل إلى الموارد البشرية";

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function add(cls, text, meta) {
    var m = el("div", "msg " + cls, text);
    m.dir = cls === "user" ? "auto" : "rtl";
    if (meta) m.appendChild(el("span", "meta", meta));
    log.appendChild(m);
    log.scrollTop = log.scrollHeight;
  }

  function pct(x) { return Math.round(x * 100) + "%"; }

  function ask(q) {
    q = String(q || "").trim().slice(0, 300);
    if (!q) return;
    add("user", q);
    var a = agent.ask(q);
    var near = a.ranked.map(function (id) { return titles[id]; }).join("، ");
    if (a.abstained) {
      add("bot handover", a.text, "↪ حُوّل إلى الموارد البشرية (عرض تجريبي: لم يُرسل شيء) · تغطية السؤال " + pct(a.coverage) +
        " أقل من 30% · أقرب الأقسام: " + near);
    } else {
      add("bot", a.text, "القسم: " + a.sectionTitle + " · تغطية السؤال " + pct(a.coverage) + " · أقرب 3 أقسام: " + near);
    }
  }

  add("bot", "أهلًا، أنا مساعد سياسة الموارد البشرية لشركة الواحة للتجارة (شركة وهمية للعرض). اسأل بالعامية أو الفصحى عن الإجازات والدوام والعمل الإضافي والعمل عن بعد والاستقالة والتأمين وغيرها. أجيب من نص السياسة فقط وأذكر القسم، وما ليس في السياسة أحوّله للموارد البشرية.");

  form.addEventListener("submit", function (e) { e.preventDefault(); ask(input.value); input.value = ""; input.focus(); });
  document.querySelectorAll("#chips .chip").forEach(function (b) {
    b.addEventListener("click", function () { ask(b.getAttribute("data-q")); });
  });

  // Evaluation: the same 24 dev + 12 held-out questions as the Python tests, run here in the browser.
  function report(id, items) {
    var box = document.getElementById(id);
    if (!box) return;
    var r = H.evaluate(agent, items);
    var sum = box.querySelector(".sum");
    sum.textContent = "Top-1 section " + pct(r.hitAt1) + " · top-3 " + pct(r.hitAt3) + " · key fact in answer " + pct(r.factInAnswer) +
      " · out-of-scope refused " + Math.round(r.abstainAccuracy * r.outOfScope) + "/" + r.outOfScope +
      " · confidently wrong " + r.confidentlyWrong + " (" + r.inScope + " in scope + " + r.outOfScope + " out of scope)";
    var tb = box.querySelector("tbody");
    r.rows.forEach(function (row) {
      var tr = el("tr", row.pass ? "pass" : (row.got === "abstain" ? "safe" : "fail"));
      tr.appendChild(el("td", "res", row.pass ? "pass" : (row.got === "abstain" ? "refused (safe)" : "WRONG")));
      var q = el("td", "ar", row.q); q.dir = "rtl"; q.lang = "ar";
      tr.appendChild(q);
      var e1 = el("td", "ar", titles[row.expected] || row.expected); e1.dir = "rtl";
      var e2 = el("td", "ar", titles[row.got] || row.got); e2.dir = "rtl";
      tr.appendChild(e1); tr.appendChild(e2);
      tb.appendChild(tr);
    });
  }
  report("evalDev", D.dev);
  report("evalHeld", D.heldout);

  // The policy itself, so a visitor can check every answer against its source.
  var pol = document.getElementById("policy");
  if (pol) agent.sections.forEach(function (s) {
    var d = el("div", "sec");
    d.appendChild(el("b", null, s.title));
    d.appendChild(el("p", null, s.text));
    pol.appendChild(d);
  });
})();
