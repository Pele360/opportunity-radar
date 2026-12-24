// Paid "done for you" offers shown on the free tool pages. Leave a URL empty to keep its card hidden.
// After the Gumroad product is live, paste its link here; every page with a matching card shows it.
const OFFERS = {
  "support-bot": "https://htoomee.gumroad.com/l/ai-support-bot", // AI Support Bot, set up in 48 hours ($299 / $599)
  "whatsapp-bot": "https://htoomee.gumroad.com/l/whatsapp-ai-assistant", // WhatsApp AI Assistant, set up in 5 working days (from $449, 50% deposit)
  "llm-planner": "", // LLM API Budget Planner (Excel), Gumroad listing ready in ai-revenue-holding sales/llm-budget-planner/; cards on /llm-cost-calculator/, /token-counter/, /api/
  "tafqit-excel": "", // Tafqit for Excel (no macros), Gumroad listing ready in ai-revenue-holding sales/tafqit-excel/; card on /amount-in-words/
  "wave25-setup": "", // ZATCA Wave 25 e-invoicing setup, done with you (listing ready in ai-revenue-holding sales/zatca-wave25-setup/; card on /zatca-wave-25/)
  "feasibility-model": "https://htoomee.gumroad.com/l/saudi-feasibility-model", // Saudi Feasibility Model (Excel), listed by owner 23 Dec (USD 19 suggested); card on /feasibility-calculator/
};
document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll("[data-offer]").forEach((card) => {
    const url = OFFERS[card.dataset.offer];
    if (!url) return;
    card.querySelectorAll("a[data-offer-link]").forEach((a) => { a.href = url; });
    card.hidden = false;
  });
});
