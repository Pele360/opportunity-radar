// AI Content Cost Calculator. Draft 1 sends instructions; each revision also resends the previous draft.
function usage() {
  const w = num("words") * TOK_PER_WORD, d = Math.max(1, Math.round(num("drafts"))), p = num("promptTok");
  return { in: d * p + (d - 1) * w, out: d * w };
}
function render() {
  const use = usage(), n = num("pieces"), per = cost(selected(), use.in, use.out);
  $("perPiece").textContent = money(per);
  $("perMonth").textContent = money(per * n);
  $("perYear").textContent = money(per * n * 12);
  $("wordsMonth").textContent = Math.round(num("words") * n).toLocaleString("en-US");
  compareTable(use, n);
}
document.addEventListener("DOMContentLoaded", () => {
  setupCommon(2, render);
  $("kind").addEventListener("change", () => { const v = parseInt($("kind").value, 10); if (v) $("words").value = v; render(); });
  $("words").addEventListener("input", () => { $("kind").value = "0"; });
  render();
});
