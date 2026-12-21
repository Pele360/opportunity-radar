// RAG Cost Calculator. Each question sends the instructions, the question and the few passages the search
// step found; the alternative sends every document with every question. Embedding, search and hosting are
// NOT estimated: the visitor types them in as one monthly figure from their own bill.
function usage() {
  const base = num("sysTok") + num("qW") * TOK_PER_WORD, out = num("ansW") * TOK_PER_WORD;
  // Retrieval can never send more text than the library holds.
  const passages = Math.min(Math.round(num("chunks")) * num("chunkW"), num("libW")) * TOK_PER_WORD;
  return { in: base + passages, out, allIn: base + num("libW") * TOK_PER_WORD };
}
// Some list prices only cover prompts up to a size that is part of the model name, e.g. "(prompts ≤100K tokens)".
function promptLimit(m) { const x = /prompts ≤(\d+)K tokens/.exec(m.model); return x ? x[1] * 1000 : null; }
function render() {
  const use = usage(), qs = num("qs"), fixed = num("fixed"), m = selected(), limit = promptLimit(m);
  const tok = (v) => Math.round(v).toLocaleString("en-US");
  const per = cost(m, use.in, use.out), month = per * qs + fixed, human = num("humanMin") / 60 * num("humanRate") * qs;
  $("perQ").textContent = money(per);
  $("perMonth").textContent = money(month);
  $("allMonth").textContent = money(cost(m, use.allIn, use.out) * qs);
  $("humanMonth").textContent = money(human);
  $("share").textContent = human > 0 ? pct(month / human * 100) : "–";
  let note = "Each question sends about " + tok(use.in) + " tokens with search, or " + tok(use.allIn) + " tokens if you send every document. ";
  note += limit === null ? "Check that your prompt fits this model's context limit."
    : use.in > limit ? "Both are larger than the " + tok(limit) + "-token prompts this price covers, so the real cost can be higher."
    : use.allIn > limit ? "Sending every document is larger than the " + tok(limit) + "-token prompts this price covers, so that figure can be too low."
    : "Both are within the " + tok(limit) + "-token prompts this price covers.";
  $("sizes").textContent = note;
  compareTable(use, qs);
}
document.addEventListener("DOMContentLoaded", () => { setupCommon(2, render); render(); });
