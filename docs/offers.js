// Paid "done for you" offers shown on the free tool pages. Leave a URL empty to keep its card hidden.
// After the Gumroad product is live, paste its link here; every page with a matching card shows it.
const OFFERS = {
  "support-bot": "https://htoomee.gumroad.com/l/ai-support-bot", // AI Support Bot, set up in 48 hours ($299 / $599)
  "whatsapp-bot": "https://htoomee.gumroad.com/l/whatsapp-ai-assistant", // WhatsApp AI Assistant, set up in 5 working days (from $449, 50% deposit)
  "llm-planner": "", // LLM API Budget Planner (Excel), Gumroad listing ready in ai-revenue-holding sales/llm-budget-planner/; cards on /llm-cost-calculator/, /token-counter/, /api/
  "tafqit-excel": "", // Tafqit for Excel (no macros), Gumroad listing ready in ai-revenue-holding sales/tafqit-excel/; card on /amount-in-words/
  "wave25-setup": "", // ZATCA Wave 25 e-invoicing setup, done with you (listing ready in ai-revenue-holding sales/zatca-wave25-setup/; card on /zatca-wave-25/)
  "feasibility-model": "https://htoomee.gumroad.com/l/saudi-feasibility-model", // Saudi Feasibility Model (Excel), listed by owner 23 Dec (USD 19 suggested); cards on /feasibility-calculator/ and /services/#downloads
  "hijri-excel": "", // Hijri for Excel (Umm al-Qura + expiry tracker), listing ready in ai-revenue-holding sales/hijri-excel/; card on /services/#downloads
  "company-data": "", // Referral link of the data buyer/broker the owner joins (6:8 Labs, Mercor Data...); card on /sell-company-data/
  "skill-pack": "https://htoomee.gumroad.com/l/leumxa", // Solo Business Skill Pack (also the site-wide premium_url in config.json); card on /services/#downloads
};
// /services/#downloads lists every download above; tafqit-excel and llm-planner also show there once their URL is set.
document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll("[data-offer]").forEach((card) => {
    const url = OFFERS[card.dataset.offer];
    if (!url) return;
    card.querySelectorAll("a[data-offer-link]").forEach((a) => { a.href = url; });
    card.hidden = false;
  });
  // A section marked data-offer-group shows only when at least one of its offer cards is shown.
  document.querySelectorAll("[data-offer-group]").forEach((group) => {
    if (group.querySelector("[data-offer]:not([hidden])")) group.hidden = false;
  });
});
