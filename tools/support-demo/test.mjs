// Tests for the demo support assistant on docs/services/demo/ (bot.js). Run: node tools/support-demo/test.mjs
// Checks: questions in English, Gulf Arabic and Modern Standard Arabic reach the right FAQ answer; medical
// questions, complaints, refunds and requests for a person are always handed over (even when they also match an
// FAQ); questions the FAQ can't answer are handed over, never guessed; replies come in the asker's language;
// and every suggestion chip on the page gives the answer its label promises.
import { createRequire } from "module";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import path from "path";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const bot = require(path.join(root, "docs/services/demo/bot.js"));

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) pass++; else { fail++; console.error("FAIL " + name + (detail ? " :: " + detail : "")); }
}

// [question, expected kind, expected ids (in order), expected language]
const CASES = [
  // English FAQ
  ["What time do you open on Friday?", "faq", ["hours"], "en"],
  ["What are your opening hours?", "faq", ["hours"], "en"],
  ["Are you closed on Saturday?", "faq", ["hours"], "en"],
  ["Where are you located?", "faq", ["location"], "en"],
  ["Can you send me the address", "faq", ["location"], "en"],
  ["Can I book an appointment for tomorrow?", "faq", ["booking"], "en"],
  ["I'd like to make a booking", "faq", ["booking"], "en"],
  ["I need to cancel my appointment", "faq", ["reschedule"], "en"],
  ["Can I reschedule to next week?", "faq", ["reschedule"], "en"],
  ["How much is teeth whitening?", "faq", ["prices"], "en"],
  ["What are your prices", "faq", ["prices"], "en"],
  ["Do you accept insurance?", "faq", ["insurance"], "en"],
  ["Is my insurance card accepted", "faq", ["insurance"], "en"],
  ["Can I pay with Apple Pay?", "faq", ["payment"], "en"],
  ["Do you take cash or mada", "faq", ["payment"], "en"],
  ["Do you treat kids?", "faq", ["children"], "en"],
  ["Is there a female dentist?", "faq", ["doctors"], "en"],
  ["I broke a tooth, it's urgent", "faq", ["emergency"], "en"],
  ["Do you speak English?", "faq", ["languages"], "en"],
  ["Are you open Friday and how much is cleaning?", "faq", ["prices", "hours"], "en"],
  // Arabic FAQ (Gulf + MSA, with and without hamza / ta marbuta / tashkeel)
  ["متى تفتحون؟", "faq", ["hours"], "ar"],
  ["ما هي أوقات الدوام؟", "faq", ["hours"], "ar"],
  ["وين موقعكم", "faq", ["location"], "ar"],
  ["أين العيادة؟ أرسلوا لي العنوان", "faq", ["location"], "ar"],
  ["ابغى احجز موعد بكرة", "faq", ["booking"], "ar"],
  ["أريد حجز موعد", "faq", ["booking"], "ar"],
  ["ابي الغي موعدي", "faq", ["reschedule"], "ar"],
  ["هل يمكن تأجيل الموعد؟", "faq", ["reschedule"], "ar"],
  ["كم سعر التنظيف", "faq", ["prices"], "ar"],
  ["بكم التبييض؟", "faq", ["prices"], "ar"],
  ["تقبلون التأمين؟", "faq", ["insurance"], "ar"],
  ["هل الدفع بمدى متاح", "faq", ["payment"], "ar"],
  ["تستقبلون الأطفال؟", "faq", ["children"], "ar"],
  ["عندكم دكتورة؟", "faq", ["doctors"], "ar"],
  ["عندي حالة طارئة", "faq", ["emergency"], "ar"],
  ["تتكلمون انجليزي؟", "faq", ["languages"], "ar"],
  ["مَتَى تَفْتَحُونَ", "faq", ["hours"], "ar"],
  // Always handed to a person, even when an FAQ also matches
  ["My tooth hurts, can I book today?", "handover", ["medical"], "en"],
  ["Should I take antibiotics before cleaning?", "handover", ["medical"], "en"],
  ["My gum is swollen and bleeding", "handover", ["medical"], "en"],
  ["Can pregnant women get whitening?", "handover", ["medical"], "en"],
  ["عندي ألم في ضرسي", "handover", ["medical"], "ar"],
  ["هل آخذ مسكن قبل الموعد؟", "handover", ["medical"], "ar"],
  ["I want a refund", "handover", ["complaint"], "en"],
  ["I want to make a complaint about my visit", "handover", ["complaint"], "en"],
  ["أبي أسترجع فلوسي", "handover", ["complaint"], "ar"],
  ["عندي شكوى", "handover", ["complaint"], "ar"],
  ["Can I talk to a real person?", "handover", ["human"], "en"],
  ["ابي اكلم موظف", "handover", ["human"], "ar"],
  // Not in the FAQ: never guessed
  ["Do you do braces?", "handover", ["unknown"], "en"],
  ["Do you sell toothbrushes?", "handover", ["unknown"], "en"],
  ["What's the weather like?", "handover", ["unknown"], "en"],
  ["هل تسوون تقويم أسنان؟", "handover", ["unknown"], "ar"],
  ["هل عندكم زراعة أسنان؟", "handover", ["unknown"], "ar"],
  // one weak word ("when", "time", "متى") is not enough to answer: still handed over
  ["When is the next football match?", "handover", ["unknown"], "en"],
  ["Is it a good time to visit Riyadh?", "handover", ["unknown"], "en"],
  ["متى رمضان؟", "handover", ["unknown"], "ar"],
  // Small talk
  ["Hi", "smalltalk", ["greeting"], "en"],
  ["السلام عليكم", "smalltalk", ["greeting"], "ar"],
  ["thank you!", "smalltalk", ["thanks"], "en"],
  ["شكرا لك", "smalltalk", ["thanks"], "ar"],
  ["   ", "empty", [], "en"],
];

for (const [q, kind, ids, lang] of CASES) {
  const r = bot.answer(q);
  const got = r.kind + " " + r.ids.join(",") + " " + r.lang;
  check(JSON.stringify(q), r.kind === kind && r.ids.join(",") === ids.join(",") && r.lang === lang,
    "want " + kind + " " + ids.join(",") + " " + lang + ", got " + got);
  // replies are in the question's language
  for (const rep of r.replies) {
    const arabic = /[\u0621-\u064A]/.test(rep.text.replace(/Apple Pay|SAR|mada|Visa|Mastercard/g, ""));
    check("reply language " + JSON.stringify(q), lang === "ar" ? arabic : !arabic, rep.text.slice(0, 40));
    check("reply has text " + JSON.stringify(q), rep.text.length > 20);
  }
}

// Other sample businesses: [profile, question, kind, ids, lang]
const PCASES = [
  ["skin", "What are your opening hours?", "faq", ["hours"], "en"],
  ["skin", "Where are you located?", "faq", ["location"], "en"],
  ["skin", "Can I book a laser appointment on Sunday?", "faq", ["booking"], "en"],
  ["skin", "I need to cancel my session", "faq", ["reschedule"], "en"],
  ["skin", "How much is laser hair removal?", "faq", ["prices"], "en"],
  ["skin", "How much is a laser session?", "faq", ["prices"], "en"],
  ["skin", "What's the price of a HydraFacial?", "faq", ["prices"], "en"],
  ["skin", "Do you have any offers?", "faq", ["packages"], "en"],
  ["skin", "How many sessions will I need?", "faq", ["sessions"], "en"],
  ["skin", "Does insurance cover laser?", "faq", ["insurance"], "en"],
  ["skin", "Is there a female doctor?", "faq", ["doctors"], "en"],
  ["skin", "Can I pay with Apple Pay?", "faq", ["payment"], "en"],
  ["skin", "Is laser safe if I'm pregnant?", "handover", ["medical"], "en"],
  ["skin", "I got a rash after the peel", "handover", ["medical"], "en"],
  ["skin", "Does laser hurt?", "handover", ["medical"], "en"],
  ["skin", "Any side effects of the peel?", "handover", ["medical"], "en"],
  ["skin", "I want a refund for my package", "handover", ["complaint"], "en"],
  ["skin", "Can I talk to a real person?", "handover", ["human"], "en"],
  ["skin", "Do you do Botox?", "handover", ["unknown"], "en"],
  ["skin", "Do you sell sunscreen?", "handover", ["unknown"], "en"],
  ["skin", "متى تفتحون؟", "faq", ["hours"], "ar"],
  ["skin", "كم سعر الليزر للجسم كامل؟", "faq", ["prices"], "ar"],
  ["skin", "بكم تنظيف البشرة؟", "faq", ["prices"], "ar"],
  ["skin", "عندكم عروض على الليزر؟", "faq", ["packages"], "ar"],
  ["skin", "كم جلسة أحتاج؟", "faq", ["sessions"], "ar"],
  ["skin", "فيه قسم نسائي؟", "faq", ["doctors"], "ar"],
  ["skin", "يغطي التأمين الليزر؟", "faq", ["insurance"], "ar"],
  ["skin", "ابغى احجز موعد ليزر", "faq", ["booking"], "ar"],
  ["skin", "عندي احمرار بعد الجلسة", "handover", ["medical"], "ar"],
  ["skin", "هل الليزر آمن للحامل؟", "handover", ["medical"], "ar"],
  ["skin", "عندي حساسية من الكريم", "handover", ["medical"], "ar"],
  ["skin", "أبي أكلم موظف", "handover", ["human"], "ar"],
  ["skin", "عندي شكوى", "handover", ["complaint"], "ar"],
  ["skin", "هل تسوون فيلر؟", "handover", ["unknown"], "ar"],
  ["skin", "Hi", "smalltalk", ["greeting"], "en"],
  ["physio", "Are you open on Friday?", "faq", ["hours"], "en"],
  ["physio", "Where is the centre?", "faq", ["location"], "en"],
  ["physio", "I have back pain, can I book an appointment?", "faq", ["booking"], "en"],
  ["physio", "Do I need a doctor's referral?", "faq", ["referral"], "en"],
  ["physio", "Can I reschedule my session?", "faq", ["reschedule"], "en"],
  ["physio", "How much is a session?", "faq", ["prices"], "en"],
  ["physio", "What does the first assessment cost?", "faq", ["prices"], "en"],
  ["physio", "Do you accept insurance?", "faq", ["insurance"], "en"],
  ["physio", "Do you do home visits?", "faq", ["home"], "en"],
  ["physio", "Is there a female therapist?", "faq", ["therapists"], "en"],
  ["physio", "Do you treat children?", "faq", ["children"], "en"],
  ["physio", "What should I wear?", "faq", ["prepare"], "en"],
  ["physio", "Which exercises help my back?", "handover", ["medical"], "en"],
  ["physio", "Should I use ice or heat on my knee?", "handover", ["medical"], "en"],
  ["physio", "I fell and my leg feels numb", "handover", ["medical"], "en"],
  ["physio", "My pain got worse after the session", "handover", ["medical"], "en"],
  ["physio", "I want to complain about my therapist", "handover", ["complaint"], "en"],
  ["physio", "Can someone call me?", "handover", ["human"], "en"],
  ["physio", "Do you do dry needling?", "handover", ["unknown"], "en"],
  ["physio", "متى تفتحون؟", "faq", ["hours"], "ar"],
  ["physio", "وين موقعكم", "faq", ["location"], "ar"],
  ["physio", "ابي احجز موعد عندي الم في ظهري", "faq", ["booking"], "ar"],
  ["physio", "أحتاج تحويل من الطبيب؟", "faq", ["referral"], "ar"],
  ["physio", "كم سعر الجلسة؟", "faq", ["prices"], "ar"],
  ["physio", "عندكم زيارات منزلية؟", "faq", ["home"], "ar"],
  ["physio", "عندكم أخصائية؟", "faq", ["therapists"], "ar"],
  ["physio", "تقبلون التأمين؟", "faq", ["insurance"], "ar"],
  ["physio", "وش ألبس للجلسة؟", "faq", ["prepare"], "ar"],
  ["physio", "طحت وعندي تنميل في رجلي", "handover", ["medical"], "ar"],
  ["physio", "هل أحتاج عملية؟", "handover", ["medical"], "ar"],
  ["physio", "أبي أكلم موظف", "handover", ["human"], "ar"],
  ["physio", "هل عندكم مسبح علاجي؟", "handover", ["unknown"], "ar"],
  ["physio", "شكرا لك", "smalltalk", ["thanks"], "ar"],
  ["store", "How long does delivery take?", "faq", ["shipping"], "en"],
  ["store", "Do you deliver to Dubai?", "faq", ["shipping"], "en"],
  ["store", "Do you ship to Kuwait?", "faq", ["shipping"], "en"],
  ["store", "How much is shipping to Jeddah?", "faq", ["shipping"], "en"],
  ["store", "Where is my order?", "faq", ["tracking"], "en"],
  ["store", "When will my order arrive?", "faq", ["tracking"], "en"],
  ["store", "Can I track my parcel?", "faq", ["tracking"], "en"],
  ["store", "Where is my order? I paid for express shipping", "faq", ["tracking"], "en"],
  ["store", "وين طلبي؟ صار له اسبوع في الشحن", "faq", ["tracking"], "ar"],
  ["store", "What is your return policy?", "faq", ["returns"], "en"],
  ["store", "Can I return a perfume?", "faq", ["returns"], "en"],
  ["store", "I want to exchange the size", "faq", ["returns"], "en"],
  ["store", "How much is the oud oil?", "faq", ["prices"], "en"],
  ["store", "Do you have cash on delivery?", "faq", ["payment"], "en"],
  ["store", "Can I pay by Apple Pay?", "faq", ["payment"], "en"],
  ["store", "Do you have a discount code?", "faq", ["offers"], "en"],
  ["store", "Can you gift wrap it?", "faq", ["gifts"], "en"],
  ["store", "Can I get a sample first?", "faq", ["testers"], "en"],
  ["store", "Where are you located?", "faq", ["location"], "en"],
  ["store", "When do you close?", "faq", ["hours"], "en"],
  ["store", "Is this oud safe for sensitive skin?", "handover", ["medical"], "en"],
  ["store", "I'm pregnant, is this perfume ok?", "handover", ["medical"], "en"],
  ["store", "I got a rash from the oil", "handover", ["medical"], "en"],
  ["store", "The bottle arrived broken", "handover", ["complaint"], "en"],
  ["store", "I got the wrong item", "handover", ["complaint"], "en"],
  ["store", "My order never arrived", "handover", ["complaint"], "en"],
  ["store", "The perfume is leaking", "handover", ["complaint"], "en"],
  ["store", "I want a refund", "handover", ["complaint"], "en"],
  ["store", "Can I talk to a real person?", "handover", ["human"], "en"],
  ["store", "Do you sell hair mist?", "handover", ["unknown"], "en"],
  ["store", "Do you have branches in Egypt?", "faq", ["location"], "en"],
  ["store", "Do you sell watches?", "handover", ["unknown"], "en"],
  ["store", "كم يوم يوصل الطلب؟", "faq", ["shipping"], "ar"],
  ["store", "كم الشحن لجدة؟", "faq", ["shipping"], "ar"],
  ["store", "توصلون الخليج؟", "faq", ["shipping"], "ar"],
  ["store", "وين طلبي؟", "faq", ["tracking"], "ar"],
  ["store", "ابي اتتبع شحنتي", "faq", ["tracking"], "ar"],
  ["store", "أبي أبدل العطر", "faq", ["returns"], "ar"],
  ["store", "ما هي سياسة الاسترجاع؟", "handover", ["complaint"], "ar"],
  ["store", "عندكم كود خصم؟", "faq", ["offers"], "ar"],
  ["store", "بكم دهن العود؟", "faq", ["prices"], "ar"],
  ["store", "تقبلون الدفع عند الاستلام؟", "faq", ["payment"], "ar"],
  ["store", "تغلفون هدايا؟", "faq", ["gifts"], "ar"],
  ["store", "ابي عينة قبل اشتري", "faq", ["testers"], "ar"],
  ["store", "ما هي ساعات العمل؟", "faq", ["hours"], "ar"],
  ["store", "وصلني الطلب مكسور", "handover", ["complaint"], "ar"],
  ["store", "ما وصلني طلبي", "handover", ["complaint"], "ar"],
  ["store", "وصلني عطر غلط", "handover", ["complaint"], "ar"],
  ["store", "عندي حساسية من العطور", "handover", ["medical"], "ar"],
  ["store", "هل البخور آمن للحامل؟", "handover", ["medical"], "ar"],
  ["store", "أبي أكلم موظف", "handover", ["human"], "ar"],
  ["store", "هل تبيعون ساعات؟", "handover", ["unknown"], "ar"],
  ["store", "السلام عليكم", "smalltalk", ["greeting"], "ar"],
];
for (const [prof, q, kind, ids, lang] of PCASES) {
  const r = bot.answer(q, prof);
  const got = r.kind + " " + r.ids.join(",") + " " + r.lang;
  check("[" + prof + "] " + JSON.stringify(q), r.kind === kind && r.ids.join(",") === ids.join(",") && r.lang === lang,
    "want " + kind + " " + ids.join(",") + " " + lang + ", got " + got);
  for (const rep of r.replies) {
    const arabic = /[\u0621-\u064A]/.test(rep.text.replace(/Apple Pay|SAR|mada|Visa|Mastercard|HydraFacial|WELCOME10|GCC/g, ""));
    check("[" + prof + "] reply language " + JSON.stringify(q), lang === "ar" ? arabic : !arabic, rep.text.slice(0, 40));
  }
}
// The default (no profile, or an unknown one) is still the dental clinic.
check("default profile is dental", bot.answer("How much is a cleaning?").ids.join() === "prices" && bot.answer("How much is a cleaning?", "nope").replies[0].text.includes("cleaning"));
check("profiles answer differently", bot.answer("How much is it?", "skin").replies[0].text !== bot.answer("How much is it?", "physio").replies[0].text);
check("store answers differently", bot.answer("How much is it?", "store").replies[0].text !== bot.answer("How much is it?").replies[0].text);
// The store never answers a damaged, wrong or missing order from the FAQ, whatever else the message says.
for (const q of ["My order arrived damaged, how do I return it?", "Wrong item delivered, can I exchange it?", "وصل الطلب ناقص وابي ابدل", "الطلب ما وصل وين طلبي"]) {
  check("[store] order problem goes to a person: " + q, bot.answer(q, "store").ids.join() === "complaint", bot.answer(q, "store").ids.join());
}

// Every entry has a complete answer in both languages and a topic label.
for (const e of Object.values(bot.PROFILES).flatMap((P) => [...P.FAQ, ...P.GUARDS])) {
  check(e.id + " has en+ar text", e.en.length > 20 && e.ar.length > 20 && /[\u0621-\u064A]/.test(e.ar) && !/[\u0621-\u064A]/.test(e.en));
  check(e.id + " has topics", !!(e.topic && e.topic.en && e.topic.ar));
  check(e.id + " has keys", e.keys.length >= 3 && e.keys.every((k) => typeof k[0] === "string" && k[1] >= 1));
}
// Medical safety line is in every handover that can involve health.
for (const [pid, P] of Object.entries(bot.PROFILES)) {
  const id = "medical", g = P.GUARDS.find((x) => x.id === id);
  check(pid + " has a medical guard, complaint and human handover", !!g && ["complaint", "human"].every((h) => P.GUARDS.some((x) => x.id === h)));
  check(pid + " greeting names the business", P.SMALLTALK[0].en.includes(P.BUSINESS.en) && P.SMALLTALK[0].ar.includes(P.BUSINESS.ar));
  const ids = P.FAQ.map((e) => e.id);
  check(pid + " FAQ ids unique", new Set(ids).size === ids.length, ids.join(","));
  check(id + " sends emergencies to hospital (en)", /emergency department/.test(g.en));
  check(id + " sends emergencies to hospital (ar)", /طوارئ مستشفى/.test(g.ar));
  check(id + " gives no advice", !/take|rinse|apply/i.test(g.en));
}
// Normalisation: hamza, ta marbuta, alef maqsura, tashkeel, tatweel, Arabic-Indic digits.
check("norm hamza/ta", bot.norm("أسعار التأمين") === bot.norm("اسعار التامين"));
check("norm tashkeel+tatweel", bot.norm("مَـوْعِد") === "موعد");
check("norm digits", bot.norm("٥ مساءً") === "5 مساء");
check("forms strip prefix+suffix", bot.forms("بمواعيدكم").includes("مواعيد"));

// Suggestion chips on the page: data-q must give the answer named by data-expect.
const html = readFileSync(path.join(root, "docs/services/demo/index.html"), "utf8");
const chips = [...html.matchAll(/<button type="button" class="chip"[^>]*?(?:data-profile="([a-z]+)" )?data-q="([^"]+)" data-expect="([^"]+)"/g)];
check("page has suggestion chips", chips.length >= 28, String(chips.length));
for (const id of Object.keys(bot.PROFILES)) {
  const n = chips.filter((c) => (c[1] || "dental") === id).length;
  check("profile " + id + " has 8+ chips", n >= 8, String(n));
  check("page has a switch button for " + id, html.includes("data-b='" + id + "'"));
  if (id !== "dental") check("page links ?b=" + id, html.includes("href='?b=" + id + "'"));
}
for (const [, prof, q, expect] of chips) {
  const text = q.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
  const r = bot.answer(text, prof || "dental");
  check("chip [" + (prof || "dental") + "] " + text, r.ids.join(",") === expect, "got " + r.ids.join(","));
}
check("page says it is a made-up business", /made-up/.test(html) && /نموذجي|تجريبي/.test(html));
check("hidden chips really hide (site.css sets button display)", html.includes("button.chip[hidden]{display:none}"));
check("page loads bot.js", /<script src="bot\.js"><\/script>/.test(html));

console.log((fail ? "FAILED " : "ok ") + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
