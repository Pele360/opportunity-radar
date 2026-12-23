// AI Document Summarization Cost Calculator. Each document is sent once as input; the summary is the output.
const LIMITS = [[100000, "Claude Haiku 5.5"], [272000, "the GPT models marked ≤272K"]];
function usage() {
  const words = num("pages") * num("wpp");
  return { in: words * TOK_PER_WORD + num("promptTok"), out: num("sumW") * TOK_PER_WORD };
}
function render() {
  const use = usage(), docs = num("docs"), m = selected();
  const per = cost(m, use.in, use.out), human = num("humanMin") / 60 * num("humanRate");
  $("perDoc").textContent = money(per);
  $("perMonth").textContent = money(per * docs);
  $("humanMonth").textContent = money(human * docs);
  $("share").textContent = human > 0 ? pct(per / human * 100) : "–";
  $("docTok").textContent = Math.round(use.in).toLocaleString("en-US");
  const over = LIMITS.filter(([lim]) => use.in > lim).map(([lim, name]) => name + " (" + lim.toLocaleString("en-US") + ")");
  $("fit").textContent = over.length
    ? "Longer than the prompt-size tier of " + over.join(" and ") + ": those prices don't apply, so split the document into parts and summarize the summaries."
    : "Fits every listed model's price tier in one request.";
  compareTable(use, docs);
}
document.addEventListener("DOMContentLoaded", () => { setupCommon(2, render); render(); });
