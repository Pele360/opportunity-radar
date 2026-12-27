// Offers shown on the free tool pages. Leave a URL empty to keep its card hidden.
// Since 27 Dec 2026 our own products go to our own order page (docs/order/), not to a marketplace.
// Everything the order page sells is in ORDER_ITEMS; "card" is an optional extra checkout and may be empty.
const ORDER_ITEMS = {
  "whatsapp-bot": { name: "WhatsApp AI Assistant", price: "Starter $449 or Pro $799, 50% deposit", what: "Answers customers on your WhatsApp Business number from your own FAQs and prices, in Arabic and English. Live in 5 working days after your intake form and Meta access.", card: "https://htoomee.gumroad.com/l/whatsapp-ai-assistant" },
  "support-bot": { name: "Website Support Bot", price: "$299, or $599 with documents", what: "A chat assistant for your website that answers from your own FAQs and policies. Set up in 2 working days after your intake form.", card: "https://htoomee.gumroad.com/l/ai-support-bot" },
  "question-gap": { name: "Question Gap Report", price: "$49", what: "We check your website against 20 questions customers ask, show the evidence, and write the missing answers. One website, up to 30 public pages. Put your website address in the form.", card: "" },
  "custom": { name: "Custom AI automation", price: "Quoted per project", what: "Document processing, data collection, reports, Excel and Google Sheets automation. Tell us the task and we reply with a price.", card: "" },
  "feasibility-model": { name: "Saudi Feasibility Model (Excel)", price: "$19", what: "A 5-year feasibility study workbook in Arabic and English, sent by email.", card: "https://htoomee.gumroad.com/l/saudi-feasibility-model" },
  "tafqit-excel": { name: "Tafqit for Excel", price: "$7", what: "Turns amounts into Arabic and English words in 9 currencies. Plain formulas, no macros. Sent by email.", card: "" },
  "hijri-excel": { name: "Hijri for Excel", price: "$7", what: "Umm al-Qura date conversion both ways, plus an expiry tracker. No macros. Sent by email.", card: "" },
  "llm-planner": { name: "LLM API Budget Planner (Excel)", price: "$9", what: "Monthly cost of each AI feature on Claude, GPT and Gemini models, with a 12-month forecast. Sent by email.", card: "" },
  "skill-pack": { name: "Solo Business Skill Pack", price: "$19", what: "4 ready-to-use AI agent skills: copywriting, SEO blogging, support replies and social posts. Sent by email.", card: "https://htoomee.gumroad.com/l/leumxa" },
};
const OFFERS = {
  "support-bot": "https://pele360.github.io/opportunity-radar/order/?item=support-bot", // AI Support Bot, set up in 48 hours ($299 / $599)
  "whatsapp-bot": "https://pele360.github.io/opportunity-radar/order/?item=whatsapp-bot", // WhatsApp AI Assistant, set up in 5 working days (from $449, 50% deposit)
  "llm-planner": "https://pele360.github.io/opportunity-radar/order/?item=llm-planner", // LLM API Budget Planner (Excel), files in ai-revenue-holding sales/llm-budget-planner/; cards on /llm-cost-calculator/, /token-counter/, /api/
  "tafqit-excel": "https://pele360.github.io/opportunity-radar/order/?item=tafqit-excel", // Tafqit for Excel (no macros), files in ai-revenue-holding sales/tafqit-excel/; card on /amount-in-words/
  "wave25-setup": "", // ZATCA Wave 25 e-invoicing setup, done with you (listing ready in ai-revenue-holding sales/zatca-wave25-setup/; card on /zatca-wave-25/)
  "feasibility-model": "https://pele360.github.io/opportunity-radar/order/?item=feasibility-model", // Saudi Feasibility Model (Excel), listed by owner 23 Dec (USD 19 suggested); cards on /feasibility-calculator/ and /services/#downloads
  "hijri-excel": "https://pele360.github.io/opportunity-radar/order/?item=hijri-excel", // Hijri for Excel (Umm al-Qura + expiry tracker), files in ai-revenue-holding sales/hijri-excel/; card on /services/#downloads
  "company-data": "", // Referral link of the data buyer/broker the owner joins (6:8 Labs, Mercor Data...); card on /sell-company-data/
  "skill-pack": "https://pele360.github.io/opportunity-radar/order/?item=skill-pack", // Solo Business Skill Pack (also the site-wide premium_url in config.json); card on /services/#downloads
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
