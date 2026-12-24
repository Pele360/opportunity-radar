// Chat UI for the demo support assistant (logic in bot.js). Runs on the visitor's device; sends nothing.
// Four made-up businesses share one engine; ?b=skin, ?b=physio or ?b=store opens that one (default: dental).
(function () {
  "use strict";
  var bot = window.SupportDemo, log = document.getElementById("log"), form = document.getElementById("send"),
    input = document.getElementById("q");
  if (!bot || !log || !form) return;
  var current = "dental";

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
    var r = bot.answer(q, current), ar = r.lang === "ar", src = bot.PROFILES[current].source;
    if (r.kind === "empty") return;
    r.replies.forEach(function (rep) {
      var meta = r.kind === "handover"
        ? (ar ? "↪ " + rep.topic + " (عرض تجريبي: لم يُرسل شيء)" : "↪ " + rep.topic + " (demo: nothing is sent)")
        : r.kind === "faq" ? (ar ? src.ar + ": " + rep.topic : src.en + ": " + rep.topic) : "";
      add("bot" + (r.kind === "handover" ? " handover" : ""), rep.text, r.lang, meta);
    });
  }

  function open(id, push) {
    if (!bot.PROFILES[id]) id = "dental";
    current = id;
    var P = bot.PROFILES[id];
    var en = document.getElementById("bizEn"), arName = document.getElementById("bizAr");
    if (en) en.textContent = P.BUSINESS.en + " · assistant";
    if (arName) arName.textContent = P.BUSINESS.ar;
    document.querySelectorAll("#biz button").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-b") === id ? "true" : "false");
    });
    document.querySelectorAll("#chips .chip").forEach(function (c) { c.hidden = (c.getAttribute("data-profile") || "dental") !== id; });
    log.textContent = "";
    var hi = P.SMALLTALK[0];
    add("bot", hi.en, "en");
    add("bot", hi.ar, "ar");
    if (push) {
      try { history.replaceState(null, "", id === "dental" ? location.pathname : "?b=" + id); } catch (e) { /* preview frames */ }
    }
  }

  var start = "dental";
  try { start = new URLSearchParams(location.search).get("b") || "dental"; } catch (e) { /* old browsers */ }
  open(start, false);

  form.addEventListener("submit", function (e) { e.preventDefault(); ask(input.value); input.value = ""; input.focus(); });
  document.querySelectorAll("#chips .chip").forEach(function (b) {
    b.addEventListener("click", function () { ask(b.getAttribute("data-q")); });
  });
  document.querySelectorAll("#biz button").forEach(function (b) {
    b.addEventListener("click", function () { open(b.getAttribute("data-b"), true); });
  });
})();
