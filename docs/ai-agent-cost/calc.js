// AI Agent Cost Calculator. An agent loop calls the model once per step and every call resends the
// system prompt, tool definitions, the task and everything earlier steps added (model output + tool results).
function usage() {
  const steps = Math.round(num("steps")), sys = num("sysTok"), task = num("taskW") * TOK_PER_WORD;
  const out = num("stepW") * TOK_PER_WORD, tool = num("toolTok");
  let inTok = 0, largest = 0;
  for (let i = 1; i <= steps; i++) {
    const call = sys + task + (i - 1) * (out + tool);
    inTok += call;
    largest = Math.max(largest, call);
  }
  return { in: inTok, out: steps * out, largest };
}
function render() {
  const use = usage(), tasks = num("tasks"), m = selected();
  const per = cost(m, use.in, use.out), human = num("humanMin") / 60 * num("humanRate");
  $("perTask").textContent = money(per);
  $("perMonth").textContent = money(per * tasks);
  $("humanMonth").textContent = money(human * tasks);
  $("share").textContent = human > 0 ? pct(per / human * 100) : "–";
  $("largest").textContent = Math.round(use.largest).toLocaleString("en-US") + " tokens";
  compareTable(use, tasks);
}
document.addEventListener("DOMContentLoaded", () => { setupCommon(2, render); render(); });
