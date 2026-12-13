// AI Translation Cost Calculator. Units are 1,000 English source words; the target text costs
// overhead × the English token count. A review pass resends source + translation and rewrites it.
function usage() {
  const src = 1000 * TOK_PER_WORD, tgt = src * num("mult"), passes = Math.max(1, Math.round(num("passes")));
  const instr = 300;
  return { in: (src + instr) + (passes - 1) * (src + tgt + instr), out: passes * tgt };
}
function render() {
  const use = usage(), k = num("words") / 1000, per = cost(selected(), use.in, use.out);
  const human = num("humanRate") * 1000;
  $("per1k").textContent = money(per);
  $("perMonth").textContent = money(per * k);
  $("humanMonth").textContent = money(human * k);
  $("share").textContent = human > 0 ? pct(per / human * 100) : "–";
  compareTable(use, k);
}
document.addEventListener("DOMContentLoaded", () => {
  setupCommon(2, render);
  $("lang").addEventListener("change", () => { const v = parseFloat($("lang").value); if (v) $("mult").value = v; render(); });
  $("mult").addEventListener("input", () => { $("lang").value = "0"; });
  render();
});
