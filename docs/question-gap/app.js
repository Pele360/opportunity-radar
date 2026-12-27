(function () {
  var $ = function (i) { return document.getElementById(i); }, el = function (t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; }, answers = {};
  Object.keys(QGAP.TYPES).forEach(function (k) { var o = el("option", "", QGAP.TYPES[k].name); o.value = k; $("type").append(o); });
  function render() {
    answers = {}; $("qs").textContent = "";
    QGAP.list($("type").value).forEach(function (x, i) {
      var f = el("fieldset", "q"); f.append(el("legend", "", (i + 1) + ". " + x.q)); var d = el("div", "opts");
      [["yes", "Yes"], ["partly", "Partly"], ["no", "No"]].forEach(function (v) { var l = el("label"), r = el("input"); r.type = "radio"; r.name = x.id; r.value = v[0]; r.addEventListener("change", function () { answers[x.id] = v[0]; update(); }); l.append(r, v[1]); d.append(l); });
      f.append(d); $("qs").append(f);
    }); update();
  }
  function update() {
    var r = QGAP.score($("type").value, answers), done = 20 - r.open;
    $("score").textContent = done ? r.yes + " of " + done + " answered clearly" : "Answer the questions to see your gaps";
    $("left").textContent = r.open && done ? r.open + " questions left." : "";
    $("gaps").textContent = "";
    r.gaps.forEach(function (g) { $("gaps").append(el("li", "", (g.a === "no" ? "Missing: " : "Unclear: ") + g.q)); });
    $("copy").hidden = !r.gaps.length;
  }
  $("copy").addEventListener("click", function () {
    var t = QGAP.score($("type").value, answers).gaps.map(function (g) { return "Q: " + g.q + "\nA: [write your answer here]"; }).join("\n\n");
    var ok = function () { $("copied").textContent = "Copied. Paste it into your FAQ page and fill in the answers."; }, no = function () { $("copied").textContent = "Your browser blocked copying. Select the list above instead."; };
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(ok, no); else no();
  });
  $("type").addEventListener("change", render); render();
})();
