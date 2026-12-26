// AI Chatbot Cost Calculator. Each reply resends the system prompt and the whole chat so far.
function usage() {
  const msgs = Math.round(num("msgs")), u = num("userW") * TOK_PER_WORD, b = num("botW") * TOK_PER_WORD, sys = num("sysTok");
  let inTok = 0;
  for (let i = 1; i <= msgs; i++) inTok += sys + i * u + (i - 1) * b;
  return { in: inTok, out: msgs * b };
}
function render() {
  const use = usage(), convs = num("convs"), m = selected();
  const per = cost(m, use.in, use.out), human = num("humanMin") / 60 * num("humanRate");
  $("perConv").textContent = money(per);
  $("perMonth").textContent = money(per * convs);
  $("humanMonth").textContent = money(human * convs);
  $("share").textContent = human > 0 ? pct(per / human * 100) : "–";
  const resShare = Math.min(num("resShare"), 100) / 100, resMonth = convs * resShare * num("resPrice"), apiMonth = per * convs;
  $("resMonth").textContent = money(resMonth);
  $("resApi").textContent = money(apiMonth);
  $("resDiff").textContent = (resMonth < apiMonth ? "−" : "") + money(Math.abs(resMonth - apiMonth));
  compareTable(use, convs);
}
document.addEventListener("DOMContentLoaded", () => { setupCommon(2, render); render(); });
