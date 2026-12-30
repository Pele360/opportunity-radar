// The 20 questions of the Question Gap check: 12 every customer asks + 8 per business type.
// Used by this page and by the paid report (ai-revenue-holding delivery/question-gap/). Tests: node --test tools/question-gap/check.test.mjs
(function (root) {
  var COMMON = [
    ["hours", "What are your opening hours, including weekends and holidays?"],
    ["where", "Where are you, or which areas do you serve?"],
    ["price", "How much does it cost?"],
    ["contact", "What is the fastest way to reach a person?"],
    ["reply", "How soon will you reply?"],
    ["pay", "How can I pay?"],
    ["cancel", "Can I cancel, change or get a refund?"],
    ["start", "How do I order or book, step by step?"],
    ["time", "How long does it take?"],
    ["trust", "Who are you, and why should I trust you?"],
    ["problem", "What happens if something goes wrong?"],
    ["privacy", "What do you do with my personal details?"]];
  var TYPES = {
    clinic: { name: "Clinic or practice", q: [["new", "Are you taking new patients?"], ["first", "What happens at the first visit?"], ["insurance", "Which insurance do you accept?"], ["who", "Who will treat me, and what are their qualifications?"], ["urgent", "What do I do if it is urgent or after hours?"], ["bring", "What should I bring or prepare?"], ["referral", "Do I need a referral?"], ["access", "Is there parking and step-free access?"]] },
    store: { name: "Online store", q: [["ship", "Where do you deliver, and what does delivery cost?"], ["eta", "When will my order arrive?"], ["track", "How do I track my order?"], ["returns", "How do returns work, and who pays for them?"], ["size", "How do I choose the right size or version?"], ["stock", "Is it in stock?"], ["damaged", "What if it arrives damaged?"], ["real", "Is it genuine, and is there a warranty?"]] },
    salon: { name: "Salon, spa or gym", q: [["services", "Which services do you offer, and what is included?"], ["length", "How long is an appointment?"], ["staff", "Can I choose who I see?"], ["walkin", "Do you take walk-ins?"], ["deposit", "Is there a deposit or late fee?"], ["prep", "How should I prepare?"], ["suit", "Is it suitable for me, for example if I am pregnant or have sensitive skin?"], ["gift", "Do you sell gift cards or packages?"]] },
    food: { name: "Restaurant or café", q: [["menu", "What is on the menu today, with prices?"], ["diet", "Do you have vegetarian, halal or gluten-free options?"], ["allergy", "How do you handle allergies?"], ["book", "Can I book a table, and for how many?"], ["deliver", "Do you deliver, and through which app?"], ["kids", "Is it suitable for children?"], ["park", "Is there parking?"], ["events", "Can I book a private event?"]] },
    stay: { name: "Hotel or holiday rental", q: [["checkin", "When are check-in and check-out?"], ["included", "What is included in the price?"], ["parking", "Is there parking, and does it cost extra?"], ["pets", "Are pets allowed?"], ["children", "Are children welcome, and is there a cot?"], ["reach", "How do I get there from the airport?"], ["wifi", "Is there Wi-Fi, and is it good enough for work?"], ["fees", "Are there extra fees or a deposit?"]] },
    trade: { name: "Repairs, trades or home services", q: [["area", "Do you come to my address?"], ["quote", "Is the quote free, and is the price fixed?"], ["soon", "How soon can you come?"], ["emergency", "Do you handle emergencies?"], ["licence", "Are you licensed and insured?"], ["guarantee", "Do you guarantee your work?"], ["parts", "Are parts and materials included?"], ["examples", "Can I see examples of your work?"]] },
    b2b: { name: "Agency, consultant or software", q: [["fit", "Who is this for, and who is it not for?"], ["scope", "What exactly do I get?"], ["process", "How does the work run from start to finish?"], ["results", "Can I see real examples?"], ["contract", "Is there a contract or minimum term?"], ["support", "What support do I get afterwards?"], ["own", "Who owns the work and the data?"], ["tools", "Does it work with the tools I already use?"]] }
  };
  function list(type) { if (!Object.prototype.hasOwnProperty.call(TYPES, type)) throw new Error("unknown type " + type); return COMMON.concat(TYPES[type].q).map(function (x) { return { id: x[0], q: x[1] }; }); }
  // answers: {id: "yes" | "partly" | "no"}; anything unanswered is left out of the score and reported.
  function score(type, answers) {
    var r = { yes: 0, partly: 0, no: 0, open: 0, gaps: [] };
    list(type).forEach(function (x) { var a = answers[x.id]; if (a === "yes" || a === "partly" || a === "no") { r[a]++; if (a !== "yes") r.gaps.push({ id: x.id, q: x.q, a: a }); } else r.open++; });
    r.gaps.sort(function (a, b) { return (a.a === "no" ? 0 : 1) - (b.a === "no" ? 0 : 1); });
    return r;
  }
  var api = { TYPES: TYPES, list: list, score: score };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.QGAP = api;
})(this);
