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
  // Partner (affiliate) links. Paste the owner's personal link after he is approved; the card stays hidden while empty.
  // Steps and terms: ai-revenue-holding opportunities/work/partner-links/OWNER_STEPS.md
  "partner-n8n": "", // n8n Cloud affiliate (PartnerStack): 30% for 12 months, PayPal; card on /ai-agent-cost/
  "partner-make": "", // Make affiliate: 35% for 12 months, Wise; card on /ai-agent-cost/
  "partner-chatbase": "", // Chatbase affiliate: 20% for 12 months, Stripe; card on /ai-chatbot-cost/
  "partner-elevenlabs": "", // ElevenLabs affiliate (PartnerStack): 22% for 12 months; cards on /ai-content-cost/ and /ai-translation-cost/
  "partner-tidio": "", // Tidio affiliate (PartnerStack): up to 25% recurring per its offer, USD 50 minimum, 30-day last click; card on /ai-chatbot-cost/
  "partner-manychat": "", // ManyChat affiliate (PartnerStack): 30% recurring for 12 months (40-50% at higher tiers), Stripe or PayPal; card on /ai-chatbot-cost/
  "partner-botpress": "", // Botpress affiliate (PartnerStack): 30% of subscriptions for 12 months, 120-day window, monthly; card on /ai-chatbot-cost/
  "partner-immersive": "", // Immersive Translate affiliate (Rewardful): 20% of a new user's first Pro/Max purchase within 365 days, PayPal from USD 20; card on /ai-translation-cost/
};
// /services/#downloads lists every download above; tafqit-excel and llm-planner also show there once their URL is set.
document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll("[data-offer]").forEach((card) => {
    const url = OFFERS[card.dataset.offer];
    if (!url) return;
    card.querySelectorAll("a[data-offer-link]").forEach((a) => {
      a.href = url;
      // Partner links are marked as paid links for search engines and open in a new tab.
      if (card.hasAttribute("data-partner")) { a.rel = "sponsored noopener"; a.target = "_blank"; }
    });
    card.hidden = false;
  });
  // A section marked data-offer-group shows only when at least one of its offer cards is shown.
  document.querySelectorAll("[data-offer-group]").forEach((group) => {
    if (group.querySelector("[data-offer]:not([hidden])")) group.hidden = false;
  });
});
