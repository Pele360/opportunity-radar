// Chat UI for the demo support assistant (logic in bot.js). Runs on the visitor's device; sends nothing.
(function () {
  "use strict";
  var bot = window.SupportDemo, log = document.getElementById("log"), form = document.getElementById("send"),
    input = document.getElementById("q");
  if (!bot || !log || !form) return;

  function add(cls, text, lang, meta) {
    var m = document.createElement("div");
    m.className = "msg " + cls;
    m.dir = lang === "ar" ? "rtl" : lang === "en" ? "ltr" : "auto";
    m.textContent = text;
    if (meta) { var s = document.createElement("span"); s.className = "meta"; s.textContent = meta; m.appendChild(s); }
    log.appendChild(m);
    log.scrollTop = log.scrollHeight;
    return m;
  }

  function ask(q) {
    q = String(q || "").trim().slice(0, 300);
    if (!q) return;
    add("user", q, "auto");
    var r = bot.answer(q), ar = r.lang === "ar";
    if (r.kind === "empty") return;
    r.replies.forEach(function (rep) {
      var meta = r.kind === "handover"
        ? (ar ? "↪ " + rep.topic + " (عرض تجريبي: لم يُرسل شيء)" : "↪ " + rep.topic + " (demo: nothing is sent)")
        : r.kind === "faq" ? (ar ? "من معلومات العيادة: " + rep.topic : "From the clinic's info: " + rep.topic) : "";
      add("bot" + (r.kind === "handover" ? " handover" : ""), rep.text, r.lang, meta);
    });
  }

  var hi = bot.SMALLTALK[0];
  add("bot", hi.en, "en");
  add("bot", hi.ar, "ar");

  form.addEventListener("submit", function (e) { e.preventDefault(); ask(input.value); input.value = ""; input.focus(); });
  document.querySelectorAll("#chips .chip").forEach(function (b) {
    b.addEventListener("click", function () { ask(b.getAttribute("data-q")); });
  });
})();
