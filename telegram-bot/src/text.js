// Every sentence the bot says, in English, Arabic, Brazilian Portuguese, Indonesian, Spanish and Turkish. Plain text only (no HTML), so nothing needs escaping.
// Counted nouns. Arabic: 1 and 2 have their own words, 3-10 take the plural, 11-99 the singular with tanween, and
// round hundreds/thousands the plain singular (3 استخدامات, 40 استخدامًا, 100 استخدام). Prices and limits come from
// wrangler.jsonc, so the owner can change a number without breaking the grammar. Forms: [1, 2, 3-10, 11-99, x00-x02].
export const arN = (n, [one, two, few, many, hund]) => { const r = n % 100;
  return n === 1 ? one : n === 2 ? two : r >= 3 && r <= 10 ? `${n} ${few}` : r >= 11 ? `${n} ${many}` : `${n} ${hund}`; };
const USE = ["استخدام واحد", "استخدامان", "استخدامات", "استخدامًا", "استخدام"];
const USE_ACC = ["استخدامًا واحدًا", "استخدامين", "استخدامات", "استخدامًا", "استخدام"];
const EXTRA = ["استخدام إضافي واحد", "استخدامان إضافيان", "استخدامات إضافية", "استخدامًا إضافيًا", "استخدام إضافي"];
const REM = ["تذكير واحد", "تذكيران", "تذكيرات", "تذكيرًا", "تذكير"];
const STAR = ["نجمة واحدة", "نجمتان", "نجوم", "نجمة", "نجمة"];
const au = (n) => arN(n, USE), st = (n) => arN(n, STAR);
const en = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const pn = (n, one, many) => `${n} ${n === 1 ? one : many}`;
// The bot's languages. Telegram gives each user a language_code such as "ar", "pt-br" or "en-us"; anything else gets English.
export const LANGS = ["en", "ar", "pt", "id", "es", "tr"];
export const langOf = (code) => { const c = String(code || "").toLowerCase(); return c.startsWith("ar") ? "ar" : c.startsWith("pt") ? "pt" : c.startsWith("id") ? "id" : c.startsWith("es") ? "es" : c.startsWith("tr") ? "tr" : "en"; };
// First guess at the time zone, in minutes (people fix it with /tz): Arabic → Riyadh +3, Brazilian Portuguese → Brasília −3,
// Indonesian → Jakarta +7 (WIB, where most Indonesians live), Turkish → Türkiye +3 (all year, no summer time since 2016).
export const tzOf = (code) => { const c = String(code || "").toLowerCase(); if (c.startsWith("es")) return ES_TZ[c.slice(3, 5)] ?? -360;
  return c.startsWith("ar") || c.startsWith("tr") ? 180 : c === "pt-br" ? -180 : c.startsWith("id") ? 420 : 0; };
// Spanish: Telegram usually sends plain "es", and most Spanish speakers on Telegram are in Latin America, Mexico the biggest
// (17M downloads in 2023, thunderbit.com/es/blog/telegram-stats), so plain "es" → Mexico City −6 (no summer time since 2022).
// A country in the code wins: Spain +1, Argentina/Chile −3, Venezuela −4, Colombia/Peru/Ecuador −5.
const ES_TZ = { es: 60, ar: -180, cl: -180, ve: -240, co: -300, pe: -300, ec: -300 };
// /lang takes a code ("pt", "pt-br", "id") or a language's name in any of the bot's languages ("Indonesia", "português",
// "عربي"); accents and Arabic hamza/harakat are ignored. Anything else → null, and the bot shows the four buttons.
export const LANG_NAMES = { en: "English", ar: "العربية", pt: "Português", id: "Indonesia", es: "Español", tr: "Türkçe" };
const NAMES = {
  en: ["english", "ingles", "inggris", "ingilizce", "انجليزي", "الانجليزية", "انجليزية"],
  ar: ["arabic", "arabe", "arab", "arapca", "عربي", "العربية", "عربية"],
  pt: ["portuguese", "portugues", "portugis", "portekizce", "brasil", "brazil", "برتغالي", "البرتغالية", "برتغالية"],
  id: ["in", "indonesian", "indonesia", "indonesio", "bahasa", "bahasa indonesia", "endonezce", "اندونيسي", "الاندونيسية", "اندونيسية"],
  es: ["spanish", "espanol", "castellano", "espanhol", "spanyol", "ispanyolca", "اسباني", "الاسبانية", "اسبانية"],
  tr: ["turkish", "turkce", "turk", "turkiye", "turkey", "turkiye turkcesi", "turco", "turki", "bahasa turki", "تركي", "التركية", "تركية"],
};
const plain = (s) => String(s || "").normalize("NFD").replace(/\p{M}/gu, "").replace(/\u0640/g, "").toLowerCase().trim().replace(/\s+/g, " ");
export const langFrom = (arg) => { const a = plain(arg); if (!a) return null;
  const code = /^([a-z]{2})(?:[-_][a-z]{2,4})?$/.exec(a)?.[1]; if (code && LANGS.includes(code)) return code;
  for (const l of LANGS) if (NAMES[l].includes(a)) return l; return null; };
export const T = {
  en: {
    hello: (c, b) => `Hi! Send me a voice note, a document or some text, and I'll do the work.\n\n🎙 Voice note → text and summary\n📄 PDF, Word or Excel → summary\n🌍 Translate\n✍️ Fix or polish your writing\n🧠 Turn notes into a quiz\n⏰ Reminders\n\nYou get ${en(c.free, "free use")} a day.${b ? `\n\n💬 In any chat, even with a friend: reply to a voice note with @${b} and I'll write it out right there.` : ""}`,
    pick: "What should I do with this?", working: "Working on it…",
    b: { sum: "📝 Summarize", fix: "✍️ Fix mistakes", formal: "👔 Make it formal", quiz: "🧠 Quiz me", en: "🌍 To English", ar: "🌍 To Arabic", pt: "🌍 To Portuguese", id: "🌍 To Indonesian", es: "🌍 To Spanish", tr: "🌍 To Turkish", pro: "⭐ Get more", share: "🎁 Invite friends", open: "Open the bot", app: "📱 All tools", buyPro: (s) => `Pro: ${s} Stars every 30 days`, buyYear: (s, p) => `Pro for a year: ${s} Stars once (${p}% less)`, buyPack: (n, s) => `${en(n, "extra use")}: ${s} Stars` },
    limit: (c) => `You've used your ${en(c.free, "free use")} for today. They reset at 00:00 UTC.\n\nGet more now, or invite a friend and you both get 5 uses.`,
    buyLine: (c, pro) => `${pro ? `Pro: ${c.proStars} Stars for 30 days, ${en(c.pro, "use")} a day. ` : ""}Extra: ${en(c.packUses, "use")} for ${c.packStars} Stars, no renewal.\nBy buying you agree to the terms: /terms`,
    limitPro: "You've reached today's Pro limit. It resets at 00:00 UTC. Extra uses work right away.",
    busy: "The free service is full for today. It opens again at 00:00 UTC. Pro and extra uses still work.",
    full: "The bot has reached its limit for today. Nothing was taken from your uses. Please try again after 00:00 UTC.",
    failed: "That didn't work, so I gave your use back. Please try again in a minute.",
    long: (m) => `This recording is longer than ${m} minutes. Please send a shorter one.`, longFree: "Free uses cover recordings up to 3 minutes. Pro and extra uses go up to 15 minutes.",
    big: "This file is too big. The limit is 10 MB.", bigAudio: "This recording is too big for me to read: the limit is 10 MB, about 10 minutes of MP3 at normal quality. Nothing was taken from your uses. Send it as a Telegram voice note instead (hold the microphone button), or share the WhatsApp voice note itself: both are much smaller.", type: "I can read PDF, Word, Excel, CSV, HTML and text files, and recordings (MP3, M4A, OGG, OPUS, WAV). I can't read this one yet.", video: "I can't read videos yet, so nothing was taken from your uses. If you have the sound as a voice note or a recording (MP3, M4A, OGG or WAV), send that and I'll write it out. Round video messages do work.",
    noLen: "I couldn't read how long this recording is, so nothing was taken from your uses. Send it as a voice note, or as MP3, M4A, OGG or WAV.",
    empty: "I couldn't find any words in that.", short: "I need a bit more text for a quiz. Send at least a few sentences.",
    transcript: "🎙 Transcript", summary: "📝 Summary", cost: (n) => `This recording counts as ${n} uses.`,
    account: (a) => `Plan: ${a.pro ? "Pro until " + a.pro : "Free"}\nLeft today: ${a.left}\nExtra uses: ${a.credits}`,
    offer: (c, year) => `Pro: ${en(c.pro, "use")} a day, recordings up to 15 minutes and 50 reminders. It renews every 30 days until you cancel.${year ? `\n\nPro for a year: the same for 365 days, ${c.yearStars} Stars in one payment, no renewal.` : ""}\n\nExtra uses: ${en(c.packUses, "use")} that don't expire. One payment, no renewal.\n\nA recording counts as one use for every 3 minutes.\n\nBy buying you confirm that you have read and agree to the terms: /terms`,
    proTitle: "Pro for 30 days", proDesc: (c) => `${en(c.pro, "use")} a day. Renews every 30 days until you cancel.`, yearTitle: "Pro for 1 year", yearDesc: (c) => `${en(c.pro, "use")} a day for 365 days. One payment, no renewal.`, yearBusy: (d) => `You already have Pro until ${d}. Buy the year after it ends, or cancel the 30-day renewal first.`, packTitle: (c) => en(c.packUses, "extra use"), packDesc: "One payment. They don't expire.",
    thanksPro: (d) => `Thank you! Pro is on until ${d}.`, thanksPack: (n) => `Thank you! ${en(n, "extra use")} added.`, refunded: "Your payment was refunded.",
    share: (l) => `Share this link. When a friend starts the bot, you both get 5 uses:\n${l}`, joined: "You got 5 extra uses from your friend's invitation.", friend: "A friend joined with your link. You got 5 extra uses.",
    remindHelp: "Send it like this:\n/remind 20m Call the bank\n/remind 18:30 Take the medicine\n/remind daily 08:00 Plan the day\n\n/reminders shows your list. /tz +3 sets your time zone.",
    remindOk: (t, z) => `⏰ I'll remind you: ${t} (UTC${z}).`, remindMax: (n) => `You can have ${en(n, "reminder")} at a time.`, remindNone: "You have no reminders.", remindDel: "Tap a reminder to delete it.", deleted: "Deleted.", reminder: "⏰ Reminder:",
    tzOk: (z) => `Your time zone is UTC${z}.`, tzBad: "Send it like this: /tz +3 or /tz -5:30",
    support: "Payment help: write your question in one message after the command, like this:\n/paysupport I paid but Pro is not on\n\nTo stop Pro, open Telegram Settings → My Stars → your subscription → Cancel.\n\nTelegram support and @BotSupport can't help with purchases made in this bot. Only /paysupport can.", supportOk: "Sent. You'll get an answer here.", answer: "Answer from support:",
    terms: "Terms: the tools use AI and can make mistakes, so check anything important. Don't use them for medical, legal or safety decisions. Uses and Pro are for you only. If something you paid for doesn't work, ask with /paysupport and you'll get help or a refund. Telegram's own Stars terms also apply.",
    privacy: "Privacy: your messages, recordings and files are sent to Cloudflare's AI service to do the job, and this bot doesn't save them. In a group, the text of a voice note goes to that group, where everyone in it can read it; the same when you mention the bot in any other chat: its answer is posted in that chat. It saves your Telegram ID, name-free usage counts, payments, language, time zone, the tag of the link you first came from (for example a directory) and the text of your reminders until they are sent. Messages to /paysupport go to the owner. /forget deletes your data, except payment records.",
    gHello: (b, c) => `Hi! I turn voice notes into text in this group, in Arabic, English and many other languages.\n\nReply to a voice note with /text@${b}\n\nEach person gets ${en(c.free, "free use")} a day. I only see messages that are meant for me.`,
    gHelp: (b) => `Reply to a voice note with /text@${b} and I'll write it out here.`,
    guestHelp: (b) => `In any chat, reply to a voice note (or a long message) with @${b} and I'll write it out right there. Add "translate" to translate a message instead of summing it up.`,
    guestMore: (b) => `(Cut here: Telegram allows one message. Send the recording to @${b} for all of it.)`,
    gLimit: (c) => `You've used your ${en(c.free, "free use")} for today. Open the bot to get more, or try again after 00:00 UTC.`,
    forgot: "Your data is deleted. Payment records are kept.", forgetPro: "Deleting your data also removes your Pro and extra uses. To go ahead, send: /forget yes", lang: "Language set to English.", langPick: "Choose a language:",
  },
  ar: {
    hello: (c, b) => `أهلًا! أرسل رسالة صوتية أو ملفًا أو نصًا، وأنا أتولى الباقي.\n\n🎙 رسالة صوتية ← نص وملخص\n📄 PDF أو Word أو Excel ← ملخص\n🌍 ترجمة\n✍️ تصحيح الكتابة وتحسينها\n🧠 تحويل الملاحظات إلى اختبار\n⏰ تذكيرات\n\nلك ${au(c.free)} مجانًا كل يوم.${b ? `\n\n💬 في أي محادثة، حتى مع صديق: رُدّ على رسالة صوتية بكتابة @${b} وسأكتبها لك في المكان نفسه.` : ""}`,
    pick: "ماذا أفعل بهذا النص؟", working: "جارٍ العمل…",
    b: { sum: "📝 لخّص", fix: "✍️ صحّح الأخطاء", formal: "👔 صياغة رسمية", quiz: "🧠 اختبرني", en: "🌍 إلى الإنجليزية", ar: "🌍 إلى العربية", pt: "🌍 إلى البرتغالية", id: "🌍 إلى الإندونيسية", es: "🌍 إلى الإسبانية", tr: "🌍 إلى التركية", pro: "⭐ استخدامات أكثر", share: "🎁 ادعُ أصدقاءك", open: "افتح البوت", app: "📱 كل الأدوات", buyPro: (s) => `برو: ${st(s)} كل 30 يومًا`, buyYear: (s, p) => `برو لسنة: ${st(s)} مرة واحدة (أقل بـ${p}%)`, buyPack: (n, s) => `${arN(n, EXTRA)}: ${st(s)}` },
    limit: (c) => `انتهت استخداماتك المجانية اليوم (${c.free}). تتجدد الساعة 00:00 بتوقيت UTC.\n\nاحصل على المزيد الآن، أو ادعُ صديقًا ولكل منكما 5 استخدامات.`,
    buyLine: (c, pro) => `${pro ? `برو: ${st(c.proStars)} لمدة 30 يومًا، ${au(c.pro)} في اليوم. ` : ""}إضافي: ${au(c.packUses)} مقابل ${st(c.packStars)}، بلا تجديد.\nبالشراء توافق على الشروط: /terms`,
    limitPro: "وصلت إلى حد برو لهذا اليوم. يتجدد الساعة 00:00 بتوقيت UTC. الاستخدامات الإضافية تعمل فورًا.",
    busy: "اكتملت الخدمة المجانية اليوم، وتعود الساعة 00:00 بتوقيت UTC. برو والاستخدامات الإضافية ما زالت تعمل.",
    full: "وصل البوت إلى حده اليوم، ولم يُخصم شيء من استخداماتك. حاول بعد الساعة 00:00 بتوقيت UTC.",
    failed: "لم تنجح العملية، وأعدت لك الاستخدام. حاول مرة أخرى بعد دقيقة.",
    long: (m) => `التسجيل أطول من ${m} دقيقة. أرسل تسجيلًا أقصر.`, longFree: "الاستخدام المجاني للتسجيلات حتى 3 دقائق. برو والاستخدامات الإضافية حتى 15 دقيقة.",
    big: "الملف كبير. الحد الأقصى 10 ميجابايت.", bigAudio: "التسجيل أكبر من أن أقرأه: الحد الأقصى 10 ميجابايت، أي نحو 10 دقائق من ملف MP3 بجودة عادية. لم يُخصم شيء من استخداماتك. أرسله رسالة صوتية في تيليجرام (اضغط مطولًا على زر الميكروفون)، أو شارك رسالة واتساب الصوتية نفسها، فهما أصغر بكثير.", type: "أقرأ ملفات PDF وWord وExcel وCSV وHTML والنصوص، والتسجيلات الصوتية (MP3 وM4A وOGG وOPUS وWAV). لا أستطيع قراءة هذا النوع حاليًا.", video: "لا أقرأ الفيديو بعد، ولم يُخصم شيء من استخداماتك. إن كان الصوت عندك رسالة صوتية أو تسجيلًا (MP3 أو M4A أو OGG أو WAV) فأرسله وسأكتبه لك. رسائل الفيديو الدائرية تعمل.",
    noLen: "لم أستطع معرفة مدة هذا التسجيل، ولم يُخصم شيء من استخداماتك. أرسله رسالة صوتية، أو بصيغة MP3 أو M4A أو OGG أو WAV.",
    empty: "لم أجد أي كلمات فيه.", short: "أحتاج نصًا أطول للاختبار. أرسل عدة جمل على الأقل.",
    transcript: "🎙 النص", summary: "📝 الملخص", cost: (n) => `يُحتسب هذا التسجيل ${arN(n, USE_ACC)}.`,
    account: (a) => `الباقة: ${a.pro ? "برو حتى " + a.pro : "مجانية"}\nالمتبقي اليوم: ${a.left}\nاستخدامات إضافية: ${a.credits}`,
    offer: (c, year) => `برو: ${au(c.pro)} في اليوم، وتسجيلات حتى 15 دقيقة، و50 تذكيرًا. يتجدد كل 30 يومًا حتى تلغيه.${year ? `\n\nبرو لسنة: المزايا نفسها لمدة 365 يومًا، ${st(c.yearStars)} دفعة واحدة، بلا تجديد.` : ""}\n\nاستخدامات إضافية: ${au(c.packUses)} بلا تاريخ انتهاء. دفعة واحدة بلا تجديد.\n\nكل 3 دقائق من التسجيل تُحسب استخدامًا واحدًا.\n\nبالشراء تؤكد أنك قرأت الشروط ووافقت عليها: /terms`,
    proTitle: "برو لمدة 30 يومًا", proDesc: (c) => `${au(c.pro)} في اليوم. يتجدد كل 30 يومًا حتى تلغيه.`, yearTitle: "برو لمدة سنة", yearDesc: (c) => `${au(c.pro)} في اليوم لمدة 365 يومًا. دفعة واحدة، بلا تجديد.`, yearBusy: (d) => `لديك برو حتى ${d}. اشترِ السنة بعد انتهائه، أو ألغِ التجديد الشهري أولًا.`, packTitle: (c) => arN(c.packUses, EXTRA), packDesc: "دفعة واحدة، بلا تاريخ انتهاء.",
    thanksPro: (d) => `شكرًا لك! برو مفعّل حتى ${d}.`, thanksPack: (n) => `شكرًا لك! أُضيف إلى رصيدك ${au(n)}.`, refunded: "تمت إعادة المبلغ لك.",
    share: (l) => `شارك هذا الرابط. عندما يبدأ صديقك البوت، يحصل كل منكما على 5 استخدامات:\n${l}`, joined: "حصلت على 5 استخدامات إضافية من دعوة صديقك.", friend: "انضم صديق عبر رابطك. حصلت على 5 استخدامات إضافية.",
    remindHelp: "اكتبها هكذا:\n/remind 20m اتصل بالبنك\n/remind 18:30 خذ الدواء\n/remind daily 08:00 خطط ليومك\n\n/reminders يعرض قائمتك. /tz +3 يضبط منطقتك الزمنية.",
    remindOk: (t, z) => `⏰ سأذكّرك: ${t} (UTC${z}).`, remindMax: (n) => `الحد الأقصى ${arN(n, REM)} في الوقت نفسه.`, remindNone: "ليس لديك تذكيرات.", remindDel: "اضغط على التذكير لحذفه.", deleted: "تم الحذف.", reminder: "⏰ تذكير:",
    tzOk: (z) => `منطقتك الزمنية UTC${z}.`, tzBad: "اكتبها هكذا: /tz +3 أو /tz -5:30",
    support: "للمساعدة في الدفع، اكتب سؤالك بعد الأمر في رسالة واحدة:\n/paysupport دفعت ولم يتفعّل برو\n\nلإيقاف برو: إعدادات تيليجرام ← نجومي ← اشتراكك ← إلغاء.\n\nدعم تيليجرام و@BotSupport لا يستطيعان المساعدة في المشتريات داخل هذا البوت، فقط /paysupport.", supportOk: "تم الإرسال. سيصلك الرد هنا.", answer: "رد الدعم:",
    terms: "الشروط: تستخدم الأدوات الذكاء الاصطناعي وقد تخطئ، فراجع أي شيء مهم. لا تعتمد عليها في قرارات طبية أو قانونية أو تخص السلامة. الاستخدامات وبرو لك وحدك. إذا لم يعمل شيء دفعت مقابله، راسلنا عبر /paysupport لنساعدك أو نعيد لك المبلغ. وتنطبق أيضًا شروط نجوم تيليجرام.",
    privacy: "الخصوصية: تُرسل رسائلك وتسجيلاتك وملفاتك إلى خدمة الذكاء الاصطناعي في Cloudflare لتنفيذ طلبك، ولا يحفظها هذا البوت. في المجموعات يُرسل نص الرسالة الصوتية إلى المجموعة نفسها، ويقرؤه كل من فيها، وكذلك عندما تذكر البوت في أي محادثة أخرى: يُنشر رده في تلك المحادثة. يحفظ البوت رقم حسابك في تيليجرام وعدد الاستخدامات والمدفوعات واللغة والمنطقة الزمنية ووسم الرابط الذي جئت منه أول مرة (مثل اسم دليل) ونص تذكيراتك حتى إرسالها. رسائل /paysupport تصل إلى مالك البوت. أمر /forget يحذف بياناتك ما عدا سجل المدفوعات.",
    gHello: (b, c) => `أهلًا! أحوّل الرسائل الصوتية إلى نص في هذه المجموعة، بالعربية والإنجليزية ولغات كثيرة غيرها.\n\nرُدّ على الرسالة الصوتية بالأمر /text@${b}\n\nلكل شخص ${au(c.free)} مجانًا كل يوم. لا أرى إلا الرسائل الموجهة إليّ.`,
    gHelp: (b) => `رُدّ على رسالة صوتية بالأمر /text@${b} وسأكتبها هنا.`,
    guestHelp: (b) => `في أي محادثة، رُدّ على رسالة صوتية (أو رسالة طويلة) بكتابة @${b} وسأكتبها لك في المكان نفسه. أضف كلمة "ترجم" لترجمة الرسالة بدل تلخيصها.`,
    guestMore: (b) => `(توقف النص هنا: يسمح تيليجرام برسالة واحدة. أرسل التسجيل إلى @${b} لتحصل عليه كاملًا.)`,
    gLimit: (c) => `انتهت استخداماتك المجانية اليوم (${c.free}). افتح البوت للحصول على المزيد، أو حاول بعد الساعة 00:00 بتوقيت UTC.`,
    forgot: "حُذفت بياناتك. يبقى سجل المدفوعات فقط.", forgetPro: "حذف بياناتك يلغي برو والاستخدامات الإضافية أيضًا. للمتابعة أرسل: /forget yes", lang: "تم ضبط اللغة على العربية.", langPick: "اختر اللغة:",
  },
  // Brazilian Portuguese (31 Dec 2026): Telegram itself transcribes only 2 voice notes a week on the free plan
  // (tecnoblog.net), and Brazilian guides for Telegram voice-to-text are many (studio repo PRICING_RESEARCH.md).
  pt: {
    hello: (c, b) => `Oi! Me mande um áudio, um documento ou um texto, e eu faço o trabalho.\n\n🎙 Áudio → texto e resumo\n📄 PDF, Word ou Excel → resumo\n🌍 Tradução\n✍️ Corrigir ou melhorar seu texto\n🧠 Transformar anotações em quiz\n⏰ Lembretes\n\nVocê tem ${pn(c.free, "uso grátis", "usos grátis")} por dia.${b ? `\n\n💬 Em qualquer conversa, até com um amigo: responda a um áudio com @${b} e eu escrevo ali mesmo.` : ""}`,
    pick: "O que eu faço com isto?", working: "Trabalhando nisso…",
    b: { sum: "📝 Resumir", fix: "✍️ Corrigir erros", formal: "👔 Deixar formal", quiz: "🧠 Me teste", en: "🌍 Para inglês", ar: "🌍 Para árabe", pt: "🌍 Para português", id: "🌍 Para indonésio", es: "🌍 Para espanhol", tr: "🌍 Para turco", pro: "⭐ Mais usos", share: "🎁 Convidar amigos", open: "Abrir o bot", app: "📱 Todas as ferramentas", buyPro: (s) => `Pro: ${s} Stars a cada 30 dias`, buyYear: (s, p) => `Pro por um ano: ${s} Stars uma vez (${p}% a menos)`, buyPack: (n, s) => `${pn(n, "uso extra", "usos extras")}: ${s} Stars` },
    limit: (c) => `Você já usou ${pn(c.free, "uso grátis", "usos grátis")} de hoje. Eles voltam às 00:00 UTC.\n\nCompre mais agora, ou convide um amigo e vocês dois ganham 5 usos.`,
    buyLine: (c, pro) => `${pro ? `Pro: ${c.proStars} Stars por 30 dias, ${pn(c.pro, "uso", "usos")} por dia. ` : ""}Extra: ${pn(c.packUses, "uso", "usos")} por ${c.packStars} Stars, sem renovação.\nAo comprar você aceita os termos: /terms`,
    limitPro: "Você chegou ao limite Pro de hoje. Ele volta às 00:00 UTC. Os usos extras funcionam na hora.",
    busy: "O serviço grátis está cheio hoje. Ele volta às 00:00 UTC. Pro e usos extras continuam funcionando.",
    full: "O bot chegou ao limite de hoje. Nada foi descontado dos seus usos. Tente de novo depois das 00:00 UTC.",
    failed: "Não deu certo, então devolvi o seu uso. Tente de novo daqui a um minuto.",
    long: (m) => `Esta gravação tem mais de ${m} minutos. Mande uma mais curta.`, longFree: "Os usos grátis valem para gravações de até 3 minutos. Pro e usos extras vão até 15 minutos.",
    big: "Este arquivo é grande demais. O limite é 10 MB.", bigAudio: "Esta gravação é grande demais para eu ler: o limite é 10 MB, cerca de 10 minutos de MP3 em qualidade normal. Nada foi descontado dos seus usos. Mande como áudio do Telegram (segure o botão do microfone), ou compartilhe o próprio áudio do WhatsApp: os dois são bem menores.", type: "Eu leio arquivos PDF, Word, Excel, CSV, HTML e texto, e gravações (MP3, M4A, OGG, OPUS, WAV). Ainda não consigo ler este.", video: "Ainda não leio vídeos, então nada foi descontado dos seus usos. Se você tiver o som como áudio ou gravação (MP3, M4A, OGG ou WAV), mande e eu escrevo. Vídeos redondos (mensagens de vídeo) funcionam.",
    noLen: "Não consegui ler a duração desta gravação, então nada foi descontado dos seus usos. Mande como áudio, ou em MP3, M4A, OGG ou WAV.",
    empty: "Não encontrei nenhuma palavra aí.", short: "Preciso de um pouco mais de texto para o quiz. Mande pelo menos algumas frases.",
    transcript: "🎙 Transcrição", summary: "📝 Resumo", cost: (n) => `Esta gravação conta como ${n} usos.`,
    account: (a) => `Plano: ${a.pro ? "Pro até " + a.pro : "Grátis"}\nRestam hoje: ${a.left}\nUsos extras: ${a.credits}`,
    offer: (c, year) => `Pro: ${pn(c.pro, "uso", "usos")} por dia, gravações de até 15 minutos e 50 lembretes. Renova a cada 30 dias até você cancelar.${year ? `\n\nPro por um ano: o mesmo por 365 dias, ${c.yearStars} Stars em um pagamento, sem renovação.` : ""}\n\nUsos extras: ${pn(c.packUses, "uso", "usos")} que não expiram. Um pagamento, sem renovação.\n\nUma gravação conta como um uso a cada 3 minutos.\n\nAo comprar você confirma que leu e aceita os termos: /terms`,
    proTitle: "Pro por 30 dias", proDesc: (c) => `${pn(c.pro, "uso", "usos")} por dia. Renova a cada 30 dias até você cancelar.`, yearTitle: "Pro por 1 ano", yearDesc: (c) => `${pn(c.pro, "uso", "usos")} por dia durante 365 dias. Um pagamento, sem renovação.`, yearBusy: (d) => `Você já tem Pro até ${d}. Compre o ano depois que ele acabar, ou cancele antes a renovação de 30 dias.`, packTitle: (c) => pn(c.packUses, "uso extra", "usos extras"), packDesc: "Um pagamento. Não expiram.",
    thanksPro: (d) => `Obrigado! O Pro está ativo até ${d}.`, thanksPack: (n) => `Obrigado! ${pn(n, "uso extra adicionado", "usos extras adicionados")}.`, refunded: "Seu pagamento foi reembolsado.",
    share: (l) => `Compartilhe este link. Quando um amigo iniciar o bot, vocês dois ganham 5 usos:\n${l}`, joined: "Você ganhou 5 usos extras pelo convite do seu amigo.", friend: "Um amigo entrou pelo seu link. Você ganhou 5 usos extras.",
    remindHelp: "Mande assim:\n/remind 20m Ligar para o banco\n/remind 18:30 Tomar o remédio\n/remind todo dia 08:00 Planejar o dia\n\n/reminders mostra sua lista. /tz -3 define seu fuso horário.",
    remindOk: (t, z) => `⏰ Vou te lembrar: ${t} (UTC${z}).`, remindMax: (n) => `Você pode ter ${pn(n, "lembrete", "lembretes")} ao mesmo tempo.`, remindNone: "Você não tem lembretes.", remindDel: "Toque em um lembrete para apagar.", deleted: "Apagado.", reminder: "⏰ Lembrete:",
    tzOk: (z) => `Seu fuso horário é UTC${z}.`, tzBad: "Mande assim: /tz -3 ou /tz +5:30",
    support: "Ajuda com pagamento: escreva sua pergunta em uma mensagem depois do comando, assim:\n/paysupport Paguei mas o Pro não ativou\n\nPara parar o Pro, abra Configurações do Telegram → Minhas Stars → sua assinatura → Cancelar.\n\nO suporte do Telegram e o @BotSupport não podem ajudar com compras feitas neste bot. Só o /paysupport pode.", supportOk: "Enviado. Você vai receber a resposta aqui.", answer: "Resposta do suporte:",
    terms: "Termos: as ferramentas usam IA e podem errar, então confira tudo o que for importante. Não use para decisões médicas, jurídicas ou de segurança. Os usos e o Pro são só para você. Se algo que você pagou não funcionar, peça pelo /paysupport e você recebe ajuda ou reembolso. Os termos das Stars do próprio Telegram também valem.",
    privacy: "Privacidade: suas mensagens, gravações e arquivos são enviados ao serviço de IA da Cloudflare para fazer o trabalho, e este bot não os guarda. Em um grupo, o texto de um áudio vai para esse grupo, onde todos podem ler; o mesmo quando você menciona o bot em qualquer outra conversa: a resposta é publicada nessa conversa. Ele guarda seu ID do Telegram, contagens de uso sem nome, pagamentos, idioma, fuso horário, a marca do link pelo qual você chegou primeiro (por exemplo, um diretório) e o texto dos seus lembretes até serem enviados. Mensagens ao /paysupport vão para o dono. /forget apaga seus dados, menos os registros de pagamento.",
    gHello: (b, c) => `Oi! Eu transformo áudios em texto neste grupo, em português, árabe, inglês e muitos outros idiomas.\n\nResponda a um áudio com /text@${b}\n\nCada pessoa tem ${pn(c.free, "uso grátis", "usos grátis")} por dia. Só vejo as mensagens feitas para mim.`,
    gHelp: (b) => `Responda a um áudio com /text@${b} e eu escrevo aqui.`,
    guestHelp: (b) => `Em qualquer conversa, responda a um áudio (ou a uma mensagem longa) com @${b} e eu escrevo ali mesmo. Acrescente "traduzir" para traduzir a mensagem em vez de resumir.`,
    guestMore: (b) => `(Cortado aqui: o Telegram permite uma mensagem. Mande a gravação para @${b} para ter tudo.)`,
    gLimit: (c) => `Você já usou ${pn(c.free, "uso grátis", "usos grátis")} de hoje. Abra o bot para ter mais, ou tente de novo depois das 00:00 UTC.`,
    forgot: "Seus dados foram apagados. Os registros de pagamento ficam.", forgetPro: "Apagar seus dados também remove seu Pro e seus usos extras. Para continuar, mande: /forget yes", lang: "Idioma: português.", langPick: "Escolha o idioma:",
  },
  // Indonesian (31 Dec 2026, evening): Telegram's free plan transcribes only a few voice notes, and Indonesian guides
  // for Telegram voice-to-text are many (transkriptor.com/id, screenapp.io/id, vomo.ai/id; studio repo PRICING_RESEARCH.md).
  // Counted nouns need no plural in Indonesian: "1 kali pakai", "40 kali pakai". 00:00 UTC is 07:00 in Jakarta (WIB).
  id: {
    hello: (c, b) => `Hai! Kirim voice note, dokumen, atau teks, dan aku yang kerjakan.\n\n🎙 Voice note → teks dan ringkasan\n📄 PDF, Word, atau Excel → ringkasan\n🌍 Terjemahan\n✍️ Perbaiki atau rapikan tulisanmu\n🧠 Ubah catatan jadi kuis\n⏰ Pengingat\n\nKamu dapat ${c.free} kali pakai gratis setiap hari.${b ? `\n\n💬 Di chat mana pun, bahkan dengan teman: balas voice note dengan @${b} dan aku tuliskan di situ juga.` : ""}`,
    pick: "Mau aku apakan ini?", working: "Sedang dikerjakan…",
    b: { sum: "📝 Ringkas", fix: "✍️ Perbaiki kesalahan", formal: "👔 Jadikan formal", quiz: "🧠 Kuis aku", en: "🌍 Ke bahasa Inggris", ar: "🌍 Ke bahasa Arab", pt: "🌍 Ke bahasa Portugis", id: "🌍 Ke bahasa Indonesia", es: "🌍 Ke bahasa Spanyol", tr: "🌍 Ke bahasa Turki", pro: "⭐ Tambah kuota", share: "🎁 Undang teman", open: "Buka bot", app: "📱 Semua alat", buyPro: (s) => `Pro: ${s} Stars setiap 30 hari`, buyYear: (s, p) => `Pro setahun: ${s} Stars sekali bayar (hemat ${p}%)`, buyPack: (n, s) => `${n} kali pakai tambahan: ${s} Stars` },
    limit: (c) => `Jatah ${c.free} kali pakai gratis hari ini sudah habis. Jatahnya kembali pukul 00:00 UTC (07:00 WIB).\n\nBeli tambahan sekarang, atau undang teman dan kalian berdua dapat 5 kali pakai.`,
    buyLine: (c, pro) => `${pro ? `Pro: ${c.proStars} Stars untuk 30 hari, ${c.pro} kali pakai per hari. ` : ""}Tambahan: ${c.packUses} kali pakai seharga ${c.packStars} Stars, tanpa perpanjangan.\nDengan membeli, kamu setuju dengan ketentuan: /terms`,
    limitPro: "Batas Pro hari ini sudah tercapai. Batasnya kembali pukul 00:00 UTC (07:00 WIB). Kali pakai tambahan langsung bisa dipakai.",
    busy: "Layanan gratis sudah penuh hari ini. Buka lagi pukul 00:00 UTC (07:00 WIB). Pro dan kali pakai tambahan tetap jalan.",
    full: "Bot sudah mencapai batasnya hari ini. Jatahmu tidak berkurang. Coba lagi setelah pukul 00:00 UTC (07:00 WIB).",
    failed: "Gagal, jadi jatahmu sudah aku kembalikan. Coba lagi dalam satu menit.",
    long: (m) => `Rekaman ini lebih dari ${m} menit. Kirim yang lebih pendek.`, longFree: "Kali pakai gratis berlaku untuk rekaman hingga 3 menit. Pro dan kali pakai tambahan bisa sampai 15 menit.",
    big: "File ini terlalu besar. Batasnya 10 MB.", bigAudio: "Rekaman ini terlalu besar untuk aku baca: batasnya 10 MB, sekitar 10 menit MP3 kualitas biasa. Jatahmu tidak berkurang. Kirim sebagai voice note Telegram (tahan tombol mikrofon), atau bagikan langsung voice note WhatsApp-nya: keduanya jauh lebih kecil.", type: "Aku bisa membaca file PDF, Word, Excel, CSV, HTML, dan teks, juga rekaman (MP3, M4A, OGG, OPUS, WAV). File ini belum bisa aku baca.", video: "Aku belum bisa membaca video, jadi jatahmu tidak berkurang. Kalau suaranya ada sebagai voice note atau rekaman (MP3, M4A, OGG, atau WAV), kirim saja dan aku tuliskan. Video bulat (pesan video) bisa.",
    noLen: "Aku tidak bisa membaca durasi rekaman ini, jadi jatahmu tidak berkurang. Kirim sebagai voice note, atau dalam format MP3, M4A, OGG, atau WAV.",
    empty: "Aku tidak menemukan kata apa pun di situ.", short: "Aku butuh teks sedikit lebih banyak untuk kuis. Kirim setidaknya beberapa kalimat.",
    transcript: "🎙 Transkrip", summary: "📝 Ringkasan", cost: (n) => `Rekaman ini dihitung ${n} kali pakai.`,
    account: (a) => `Paket: ${a.pro ? "Pro sampai " + a.pro : "Gratis"}\nSisa hari ini: ${a.left}\nKali pakai tambahan: ${a.credits}`,
    offer: (c, year) => `Pro: ${c.pro} kali pakai per hari, rekaman hingga 15 menit, dan 50 pengingat. Diperpanjang setiap 30 hari sampai kamu membatalkannya.${year ? `\n\nPro setahun: sama, selama 365 hari, ${c.yearStars} Stars sekali bayar, tanpa perpanjangan.` : ""}\n\nKali pakai tambahan: ${c.packUses} kali pakai yang tidak kedaluwarsa. Sekali bayar, tanpa perpanjangan.\n\nSatu rekaman dihitung satu kali pakai untuk setiap 3 menit.\n\nDengan membeli, kamu menyatakan sudah membaca dan menyetujui ketentuan: /terms`,
    proTitle: "Pro untuk 30 hari", proDesc: (c) => `${c.pro} kali pakai per hari. Diperpanjang setiap 30 hari sampai kamu membatalkannya.`, yearTitle: "Pro untuk 1 tahun", yearDesc: (c) => `${c.pro} kali pakai per hari selama 365 hari. Sekali bayar, tanpa perpanjangan.`, yearBusy: (d) => `Kamu sudah punya Pro sampai ${d}. Beli paket setahun setelah itu berakhir, atau batalkan dulu perpanjangan 30 harinya.`, packTitle: (c) => `${c.packUses} kali pakai tambahan`, packDesc: "Sekali bayar. Tidak kedaluwarsa.",
    thanksPro: (d) => `Terima kasih! Pro aktif sampai ${d}.`, thanksPack: (n) => `Terima kasih! ${n} kali pakai tambahan sudah masuk.`, refunded: "Pembayaranmu sudah dikembalikan.",
    share: (l) => `Bagikan link ini. Saat seorang teman memulai bot, kalian berdua dapat 5 kali pakai:\n${l}`, joined: "Kamu dapat 5 kali pakai tambahan dari undangan temanmu.", friend: "Seorang teman bergabung lewat link-mu. Kamu dapat 5 kali pakai tambahan.",
    remindHelp: "Kirim seperti ini:\n/remind 20m Telepon bank\n/remind 18.30 Minum obat\n/remind setiap hari 08.00 Rencanakan hari ini\n\n/reminders menampilkan daftarmu. /tz +7 mengatur zona waktumu.",
    remindOk: (t, z) => `⏰ Aku akan mengingatkanmu: ${t} (UTC${z}).`, remindMax: (n) => `Kamu bisa punya ${n} pengingat sekaligus.`, remindNone: "Kamu belum punya pengingat.", remindDel: "Ketuk pengingat untuk menghapusnya.", deleted: "Dihapus.", reminder: "⏰ Pengingat:",
    tzOk: (z) => `Zona waktumu UTC${z}.`, tzBad: "Kirim seperti ini: /tz +7 atau /tz +8",
    support: "Bantuan pembayaran: tulis pertanyaanmu dalam satu pesan setelah perintah, seperti ini:\n/paysupport Aku sudah bayar tapi Pro belum aktif\n\nUntuk menghentikan Pro, buka Pengaturan Telegram → Stars → langgananmu → Batalkan.\n\nDukungan Telegram dan @BotSupport tidak bisa membantu pembelian di bot ini. Hanya /paysupport yang bisa.", supportOk: "Terkirim. Balasannya akan muncul di sini.", answer: "Balasan dari dukungan:",
    terms: "Ketentuan: alat-alat ini memakai AI dan bisa salah, jadi periksa semua yang penting. Jangan gunakan untuk keputusan medis, hukum, atau keselamatan. Kali pakai dan Pro hanya untukmu. Kalau sesuatu yang kamu bayar tidak berfungsi, minta lewat /paysupport dan kamu akan dibantu atau uangmu dikembalikan. Ketentuan Stars dari Telegram sendiri juga berlaku.",
    privacy: "Privasi: pesan, rekaman, dan file kamu dikirim ke layanan AI Cloudflare untuk dikerjakan, dan bot ini tidak menyimpannya. Di grup, teks dari voice note dikirim ke grup itu, tempat semua orang bisa membacanya; begitu juga saat kamu menyebut bot di chat lain: jawabannya muncul di chat itu. Bot menyimpan ID Telegram-mu, jumlah pemakaian tanpa nama, pembayaran, bahasa, zona waktu, tanda link tempat kamu pertama kali datang (misalnya sebuah direktori), dan teks pengingatmu sampai terkirim. Pesan ke /paysupport dikirim ke pemilik bot. /forget menghapus datamu, kecuali catatan pembayaran.",
    gHello: (b, c) => `Hai! Aku mengubah voice note jadi teks di grup ini, dalam bahasa Indonesia, Inggris, Arab, dan banyak bahasa lain.\n\nBalas voice note dengan /text@${b}\n\nSetiap orang dapat ${c.free} kali pakai gratis per hari. Aku hanya melihat pesan yang ditujukan kepadaku.`,
    gHelp: (b) => `Balas voice note dengan /text@${b} dan aku tuliskan di sini.`,
    guestHelp: (b) => `Di chat mana pun, balas voice note (atau pesan panjang) dengan @${b} dan aku tuliskan di situ juga. Tambahkan "terjemahkan" untuk menerjemahkan pesannya, bukan meringkas.`,
    guestMore: (b) => `(Terpotong di sini: Telegram hanya mengizinkan satu pesan. Kirim rekamannya ke @${b} untuk versi lengkap.)`,
    gLimit: (c) => `Jatah ${c.free} kali pakai gratis hari ini sudah habis. Buka bot untuk tambahan, atau coba lagi setelah pukul 00:00 UTC (07:00 WIB).`,
    forgot: "Datamu sudah dihapus. Catatan pembayaran tetap disimpan.", forgetPro: "Menghapus datamu juga menghapus Pro dan kali pakai tambahanmu. Untuk lanjut, kirim: /forget yes", lang: "Bahasa: Indonesia.", langPick: "Pilih bahasa:",
  },
  // Spanish (1 Jan 2027): neutral Latin American Spanish with "tú". Latin America is 21% of Telegram's users and Mexico
  // its biggest Spanish-speaking market (thunderbit.com/es/blog/telegram-stats, updated 9 Jun 2026); Spanish guides for
  // Telegram voice-to-text are many (xatakamovil.com, hipertextual.com, transkriptor.com/es, sonix.ai/es). Reset times
  // name UTC and Mexico City (00:00 UTC = 18:00 in Mexico City, the day before). "usos extra" keeps "extra" unchanged.
  es: {
    hello: (c, b) => `¡Hola! Mándame un audio, un documento o un texto y yo hago el trabajo.\n\n🎙 Audio → texto y resumen\n📄 PDF, Word o Excel → resumen\n🌍 Traducción\n✍️ Corregir o mejorar tu texto\n🧠 Convertir tus apuntes en un quiz\n⏰ Recordatorios\n\nTienes ${pn(c.free, "uso gratis", "usos gratis")} al día.${b ? `\n\n💬 En cualquier chat, incluso con un amigo: responde a un audio con @${b} y lo escribo ahí mismo.` : ""}`,
    pick: "¿Qué hago con esto?", working: "Trabajando en ello…",
    b: { sum: "📝 Resumir", fix: "✍️ Corregir errores", formal: "👔 Hacerlo formal", quiz: "🧠 Ponme a prueba", en: "🌍 Al inglés", ar: "🌍 Al árabe", pt: "🌍 Al portugués", id: "🌍 Al indonesio", es: "🌍 Al español", tr: "🌍 Al turco", pro: "⭐ Más usos", share: "🎁 Invitar amigos", open: "Abrir el bot", app: "📱 Todas las herramientas", buyPro: (s) => `Pro: ${s} Stars cada 30 días`, buyYear: (s, p) => `Pro por un año: ${s} Stars una vez (${p}% menos)`, buyPack: (n, s) => `${pn(n, "uso extra", "usos extra")}: ${s} Stars` },
    limit: (c) => `Ya usaste ${pn(c.free, "uso gratis", "usos gratis")} de hoy. Vuelven a las 00:00 UTC (18:00 en Ciudad de México).\n\nCompra más ahora, o invita a un amigo y los dos reciben 5 usos.`,
    buyLine: (c, pro) => `${pro ? `Pro: ${c.proStars} Stars por 30 días, ${pn(c.pro, "uso", "usos")} al día. ` : ""}Extra: ${pn(c.packUses, "uso", "usos")} por ${c.packStars} Stars, sin renovación.\nAl comprar aceptas los términos: /terms`,
    limitPro: "Llegaste al límite Pro de hoy. Vuelve a las 00:00 UTC (18:00 en Ciudad de México). Los usos extra funcionan al instante.",
    busy: "El servicio gratis está lleno hoy. Vuelve a las 00:00 UTC (18:00 en Ciudad de México). Pro y los usos extra siguen funcionando.",
    full: "El bot llegó a su límite de hoy. No se descontó nada de tus usos. Inténtalo de nuevo después de las 00:00 UTC (18:00 en Ciudad de México).",
    failed: "No funcionó, así que te devolví el uso. Inténtalo de nuevo en un minuto.",
    long: (m) => `Esta grabación dura más de ${m} minutos. Manda una más corta.`, longFree: "Los usos gratis sirven para grabaciones de hasta 3 minutos. Pro y los usos extra llegan hasta 15 minutos.",
    big: "Este archivo es demasiado grande. El límite es 10 MB.", bigAudio: "Esta grabación es demasiado grande para leerla: el límite es 10 MB, unos 10 minutos de MP3 en calidad normal. No se descontó nada de tus usos. Mándala como audio de Telegram (mantén pulsado el botón del micrófono), o comparte el audio de WhatsApp tal cual: los dos pesan mucho menos.", type: "Leo archivos PDF, Word, Excel, CSV, HTML y de texto, y grabaciones (MP3, M4A, OGG, OPUS, WAV). Este todavía no puedo leerlo.", video: "Todavía no leo videos, así que no se descontó nada de tus usos. Si tienes el sonido como audio o grabación (MP3, M4A, OGG o WAV), mándalo y lo escribo. Los videos redondos (videomensajes) sí funcionan.",
    noLen: "No pude leer la duración de esta grabación, así que no se descontó nada de tus usos. Mándala como audio, o en MP3, M4A, OGG o WAV.",
    empty: "No encontré ninguna palabra ahí.", short: "Necesito un poco más de texto para el quiz. Manda al menos unas cuantas frases.",
    transcript: "🎙 Transcripción", summary: "📝 Resumen", cost: (n) => `Esta grabación cuenta como ${n} usos.`,
    account: (a) => `Plan: ${a.pro ? "Pro hasta " + a.pro : "Gratis"}\nTe quedan hoy: ${a.left}\nUsos extra: ${a.credits}`,
    offer: (c, year) => `Pro: ${pn(c.pro, "uso", "usos")} al día, grabaciones de hasta 15 minutos y 50 recordatorios. Se renueva cada 30 días hasta que lo canceles.${year ? `\n\nPro por un año: lo mismo durante 365 días, ${c.yearStars} Stars en un solo pago, sin renovación.` : ""}\n\nUsos extra: ${pn(c.packUses, "uso", "usos")} que no caducan. Un solo pago, sin renovación.\n\nUna grabación cuenta como un uso por cada 3 minutos.\n\nAl comprar confirmas que leíste y aceptas los términos: /terms`,
    proTitle: "Pro por 30 días", proDesc: (c) => `${pn(c.pro, "uso", "usos")} al día. Se renueva cada 30 días hasta que lo canceles.`, yearTitle: "Pro por 1 año", yearDesc: (c) => `${pn(c.pro, "uso", "usos")} al día durante 365 días. Un solo pago, sin renovación.`, yearBusy: (d) => `Ya tienes Pro hasta ${d}. Compra el año cuando termine, o cancela antes la renovación de 30 días.`, packTitle: (c) => pn(c.packUses, "uso extra", "usos extra"), packDesc: "Un solo pago. No caducan.",
    thanksPro: (d) => `¡Gracias! Pro está activo hasta ${d}.`, thanksPack: (n) => `¡Gracias! ${pn(n, "uso extra añadido", "usos extra añadidos")}.`, refunded: "Tu pago fue reembolsado.",
    share: (l) => `Comparte este enlace. Cuando un amigo inicie el bot, los dos reciben 5 usos:\n${l}`, joined: "Recibiste 5 usos extra por la invitación de tu amigo.", friend: "Un amigo entró con tu enlace. Recibiste 5 usos extra.",
    remindHelp: "Mándalo así:\n/remind 20 min Llamar al banco\n/remind 18:30 Tomar la medicina\n/remind todos los días 08:00 Planear el día\n\n/reminders muestra tu lista. /tz -6 fija tu zona horaria (México -6, Colombia -5, Argentina -3, España +1).",
    remindOk: (t, z) => `⏰ Te lo recordaré: ${t} (UTC${z}).`, remindMax: (n) => `Puedes tener ${pn(n, "recordatorio", "recordatorios")} a la vez.`, remindNone: "No tienes recordatorios.", remindDel: "Toca un recordatorio para borrarlo.", deleted: "Borrado.", reminder: "⏰ Recordatorio:",
    tzOk: (z) => `Tu zona horaria es UTC${z}.`, tzBad: "Mándalo así: /tz -6 o /tz +1",
    support: "Ayuda con pagos: escribe tu pregunta en un mensaje después del comando, así:\n/paysupport Pagué pero Pro no se activó\n\nPara dejar Pro, abre Ajustes de Telegram → Mis Stars → tu suscripción → Cancelar.\n\nEl soporte de Telegram y @BotSupport no pueden ayudar con compras hechas en este bot. Solo /paysupport puede.", supportOk: "Enviado. Recibirás la respuesta aquí.", answer: "Respuesta del soporte:",
    terms: "Términos: las herramientas usan IA y pueden equivocarse, así que revisa todo lo importante. No las uses para decisiones médicas, legales o de seguridad. Los usos y Pro son solo para ti. Si algo que pagaste no funciona, pídelo por /paysupport y recibes ayuda o un reembolso. También se aplican los términos de las Stars del propio Telegram.",
    privacy: "Privacidad: tus mensajes, grabaciones y archivos se envían al servicio de IA de Cloudflare para hacer el trabajo, y este bot no los guarda. En un grupo, el texto de un audio va a ese grupo, donde todos pueden leerlo; lo mismo cuando mencionas el bot en cualquier otro chat: la respuesta se publica en ese chat. Guarda tu ID de Telegram, conteos de uso sin nombre, pagos, idioma, zona horaria, la marca del enlace por el que llegaste primero (por ejemplo, un directorio) y el texto de tus recordatorios hasta que se envían. Los mensajes a /paysupport van al dueño. /forget borra tus datos, salvo los registros de pago.",
    gHello: (b, c) => `¡Hola! Convierto audios en texto en este grupo, en español, inglés, árabe y muchos otros idiomas.\n\nResponde a un audio con /text@${b}\n\nCada persona tiene ${pn(c.free, "uso gratis", "usos gratis")} al día. Solo veo los mensajes dirigidos a mí.`,
    gHelp: (b) => `Responde a un audio con /text@${b} y lo escribo aquí.`,
    guestHelp: (b) => `En cualquier chat, responde a un audio (o a un mensaje largo) con @${b} y lo escribo ahí mismo. Añade "traducir" para traducir el mensaje en vez de resumirlo.`,
    guestMore: (b) => `(Cortado aquí: Telegram permite un solo mensaje. Manda la grabación a @${b} para tenerlo todo.)`,
    gLimit: (c) => `Ya usaste ${pn(c.free, "uso gratis", "usos gratis")} de hoy. Abre el bot para tener más, o inténtalo de nuevo después de las 00:00 UTC (18:00 en Ciudad de México).`,
    forgot: "Tus datos se borraron. Los registros de pago se quedan.", forgetPro: "Borrar tus datos también quita tu Pro y tus usos extra. Para seguir, manda: /forget yes", lang: "Idioma: español.", langPick: "Elige el idioma:",
  },
  // Turkish (1 Jan 2027, Money Hunter): Türkiye is in Telegram's top ten by downloads (9.79M, demandsage.com, updated
  // 30 Dec 2026), 1,000 Stars cost TRY 999 on the Turkish App Store (u7buy.com, 23 Dec 2026), and Turkish guides for
  // Telegram voice-to-text are many (sonix.ai/resources/tr, transkriptor.com/tr). Türkiye is UTC+3 all year.
  tr: {
    hello: (c, b) => `Merhaba! Bana bir sesli mesaj, bir belge ya da bir metin gönder, gerisini ben hallederim.\n\n🎙 Sesli mesaj → metin ve özet\n📄 PDF, Word veya Excel → özet\n🌍 Çeviri\n✍️ Yazını düzelt ya da güzelleştir\n🧠 Notlarından quiz hazırla\n⏰ Hatırlatıcılar\n\nHer gün ${c.free} ücretsiz kullanım hakkın var.${b ? `\n\n💬 Herhangi bir sohbette, bir arkadaşınla bile: sesli mesajı @${b} yazarak yanıtla, orada yazıya dökeyim.` : ""}`,
    pick: "Bununla ne yapayım?", working: "Üzerinde çalışıyorum…",
    b: { sum: "📝 Özetle", fix: "✍️ Hataları düzelt", formal: "👔 Resmî yap", quiz: "🧠 Beni sına", en: "🌍 İngilizceye", ar: "🌍 Arapçaya", pt: "🌍 Portekizceye", id: "🌍 Endonezceye", es: "🌍 İspanyolcaya", tr: "🌍 Türkçeye", pro: "⭐ Daha fazla kullanım", share: "🎁 Arkadaş davet et", open: "Botu aç", app: "📱 Tüm araçlar", buyPro: (s) => `Pro: 30 günde bir ${s} Stars`, buyYear: (s, p) => `1 yıllık Pro: tek seferde ${s} Stars (%${p} daha az)`, buyPack: (n, s) => `${n} ek kullanım: ${s} Stars` },
    limit: (c) => `Bugünkü ${c.free} ücretsiz kullanım hakkını bitirdin. Haklar 00:00 UTC'de (Türkiye saatiyle 03:00) yenilenir.\n\nŞimdi daha fazlasını al ya da bir arkadaşını davet et, ikiniz de 5 kullanım kazanın.`,
    buyLine: (c, pro) => `${pro ? `Pro: 30 gün için ${c.proStars} Stars, günde ${c.pro} kullanım. ` : ""}Ek: ${c.packStars} Stars karşılığında ${c.packUses} kullanım, yenileme yok.\nSatın alarak şartları kabul etmiş olursun: /terms`,
    limitPro: "Bugünkü Pro sınırına ulaştın. 00:00 UTC'de (Türkiye saatiyle 03:00) yenilenir. Ek kullanımlar hemen çalışır.",
    busy: "Ücretsiz hizmet bugün doldu. 00:00 UTC'de (Türkiye saatiyle 03:00) yeniden açılır. Pro ve ek kullanımlar çalışmaya devam ediyor.",
    full: "Bot bugünkü sınırına ulaştı. Kullanımlarından hiçbir şey düşülmedi. Lütfen 00:00 UTC'den (Türkiye saatiyle 03:00) sonra tekrar dene.",
    failed: "Olmadı, bu yüzden kullanım hakkını geri verdim. Lütfen bir dakika sonra tekrar dene.",
    long: (m) => `Bu kayıt ${m} dakikadan uzun. Lütfen daha kısa bir kayıt gönder.`, longFree: "Ücretsiz kullanım 3 dakikaya kadar olan kayıtlar için geçerli. Pro ve ek kullanımlar 15 dakikaya kadar çıkar.",
    big: "Bu dosya çok büyük. Sınır 10 MB.", bigAudio: "Bu kayıt okuyamayacağım kadar büyük: sınır 10 MB, yani normal kalitede yaklaşık 10 dakikalık MP3. Kullanımlarından hiçbir şey düşülmedi. Bunun yerine Telegram sesli mesajı olarak gönder (mikrofon düğmesine basılı tut) ya da WhatsApp sesli mesajının kendisini paylaş: ikisi de çok daha küçük.", type: "PDF, Word, Excel, CSV, HTML ve metin dosyalarını, ayrıca ses kayıtlarını (MP3, M4A, OGG, OPUS, WAV) okuyabiliyorum. Bu dosyayı henüz okuyamıyorum.", video: "Videoları henüz okuyamıyorum, bu yüzden kullanımlarından hiçbir şey düşülmedi. Sesi sesli mesaj ya da kayıt olarak (MP3, M4A, OGG veya WAV) elinde varsa onu gönder, yazıya dökeyim. Yuvarlak görüntülü mesajlar çalışıyor.",
    noLen: "Bu kaydın ne kadar sürdüğünü okuyamadım, bu yüzden kullanımlarından hiçbir şey düşülmedi. Sesli mesaj olarak ya da MP3, M4A, OGG veya WAV olarak gönder.",
    empty: "Bunda hiç kelime bulamadım.", short: "Quiz için biraz daha metin lazım. En az birkaç cümle gönder.",
    transcript: "🎙 Metin", summary: "📝 Özet", cost: (n) => `Bu kayıt ${n} kullanım sayılır.`,
    account: (a) => `Paket: ${a.pro ? a.pro + " tarihine kadar Pro" : "Ücretsiz"}\nBugün kalan: ${a.left}\nEk kullanımlar: ${a.credits}`,
    offer: (c, year) => `Pro: günde ${c.pro} kullanım, 15 dakikaya kadar kayıtlar ve 50 hatırlatıcı. İptal edene kadar her 30 günde bir yenilenir.${year ? `\n\n1 yıllık Pro: aynısı 365 gün boyunca, tek ödemede ${c.yearStars} Stars, yenileme yok.` : ""}\n\nEk kullanımlar: süresi dolmayan ${c.packUses} kullanım. Tek ödeme, yenileme yok.\n\nBir kayıt her 3 dakika için bir kullanım sayılır.\n\nSatın alarak şartları okuduğunu ve kabul ettiğini onaylamış olursun: /terms`,
    proTitle: "30 günlük Pro", proDesc: (c) => `Günde ${c.pro} kullanım. İptal edene kadar her 30 günde bir yenilenir.`, yearTitle: "1 yıllık Pro", yearDesc: (c) => `365 gün boyunca günde ${c.pro} kullanım. Tek ödeme, yenileme yok.`, yearBusy: (d) => `Zaten ${d} tarihine kadar Pro'n var. Yıllık paketi o bitince al ya da önce 30 günlük yenilemeyi iptal et.`, packTitle: (c) => `${c.packUses} ek kullanım`, packDesc: "Tek ödeme. Süresi dolmaz.",
    thanksPro: (d) => `Teşekkürler! Pro ${d} tarihine kadar açık.`, thanksPack: (n) => `Teşekkürler! ${n} ek kullanım eklendi.`, refunded: "Ödemen iade edildi.",
    share: (l) => `Bu bağlantıyı paylaş. Bir arkadaşın botu başlatınca ikiniz de 5 kullanım kazanırsınız:\n${l}`, joined: "Arkadaşının davetiyle 5 ek kullanım kazandın.", friend: "Bir arkadaşın senin bağlantınla katıldı. 5 ek kullanım kazandın.",
    remindHelp: "Şöyle gönder:\n/remind 20 dk Bankayı ara\n/remind 18:30 İlacını al\n/remind her gün 08:00 Günü planla\n\n/reminders listeni gösterir. /tz +3 saat dilimini ayarlar (Türkiye +3).",
    remindOk: (t, z) => `⏰ Sana hatırlatacağım: ${t} (UTC${z}).`, remindMax: (n) => `Aynı anda en fazla ${n} hatırlatıcın olabilir.`, remindNone: "Hiç hatırlatıcın yok.", remindDel: "Silmek için bir hatırlatıcıya dokun.", deleted: "Silindi.", reminder: "⏰ Hatırlatma:",
    tzOk: (z) => `Saat dilimin UTC${z}.`, tzBad: "Şöyle gönder: /tz +3 ya da /tz -5:30",
    support: "Ödeme yardımı: sorunu komuttan sonra tek mesajda yaz, şöyle:\n/paysupport Ödedim ama Pro açılmadı\n\nPro'yu durdurmak için Telegram Ayarları → My Stars (Yıldızlarım) → aboneliğin → İptal et yolunu izle.\n\nTelegram desteği ve @BotSupport bu botta yapılan satın almalarda yardım edemez. Yalnızca /paysupport edebilir.", supportOk: "Gönderildi. Yanıt buraya gelecek.", answer: "Destekten yanıt:",
    terms: "Şartlar: araçlar yapay zekâ kullanır ve hata yapabilir, bu yüzden önemli her şeyi kontrol et. Tıbbi, hukuki ya da güvenlikle ilgili kararlar için kullanma. Kullanımlar ve Pro yalnızca senin içindir. Ödediğin bir şey çalışmazsa /paysupport ile sor, yardım ya da iade alırsın. Telegram'ın kendi Stars şartları da geçerlidir.",
    privacy: "Gizlilik: mesajların, kayıtların ve dosyaların işi yapmak için Cloudflare'in yapay zekâ hizmetine gönderilir ve bu bot onları saklamaz. Bir grupta sesli mesajın metni o gruba gider ve oradaki herkes okuyabilir; botu başka bir sohbette andığında da öyle: yanıtı o sohbette paylaşılır. Bot Telegram kimliğini, isimsiz kullanım sayılarını, ödemeleri, dilini, saat dilimini, ilk geldiğin bağlantının etiketini (örneğin bir dizin) ve hatırlatıcılarının metnini gönderilene kadar saklar. /paysupport mesajları bot sahibine gider. /forget, ödeme kayıtları dışında verilerini siler.",
    gHello: (b, c) => `Merhaba! Bu grupta sesli mesajları Türkçe, İngilizce, Arapça ve daha pek çok dilde yazıya döküyorum.\n\nBir sesli mesajı /text@${b} ile yanıtla\n\nHerkesin günde ${c.free} ücretsiz kullanım hakkı var. Yalnızca bana yazılan mesajları görürüm.`,
    gHelp: (b) => `Bir sesli mesajı /text@${b} ile yanıtla, buraya yazayım.`,
    guestHelp: (b) => `Herhangi bir sohbette bir sesli mesajı (ya da uzun bir mesajı) @${b} yazarak yanıtla, orada yazıya dökeyim. Özet yerine çeviri için "çevir" ekle.`,
    guestMore: (b) => `(Burada kesildi: Telegram tek mesaja izin veriyor. Tamamı için kaydı @${b} adresine gönder.)`,
    gLimit: (c) => `Bugünkü ${c.free} ücretsiz kullanım hakkını bitirdin. Daha fazlası için botu aç ya da 00:00 UTC'den (Türkiye saatiyle 03:00) sonra tekrar dene.`,
    forgot: "Verilerin silindi. Ödeme kayıtları saklanır.", forgetPro: "Verilerini silmek Pro'nu ve ek kullanımlarını da kaldırır. Devam etmek için gönder: /forget yes", lang: "Dil: Türkçe.", langPick: "Bir dil seç:",
  },
};
export const COMMANDS = {
  en: [["start", "What I can do"], ["pro", "Get more uses"], ["account", "Your plan and uses"], ["invite", "Invite a friend, get 5 uses"], ["remind", "Set a reminder"], ["reminders", "Your reminders"], ["lang", "English / العربية / Português / Indonesia / Español / Türkçe"], ["paysupport", "Payment help"], ["terms", "Terms"], ["privacy", "Privacy"]],
  ar: [["start", "ماذا أستطيع أن أفعل"], ["pro", "استخدامات أكثر"], ["account", "باقتك واستخداماتك"], ["invite", "ادعُ صديقًا واحصل على 5 استخدامات"], ["remind", "إضافة تذكير"], ["reminders", "تذكيراتك"], ["lang", "English / العربية / Português / Indonesia / Español / Türkçe"], ["paysupport", "مساعدة في الدفع"], ["terms", "الشروط"], ["privacy", "الخصوصية"]],
  pt: [["start", "O que eu faço"], ["pro", "Mais usos"], ["account", "Seu plano e seus usos"], ["invite", "Convide um amigo, ganhe 5 usos"], ["remind", "Criar um lembrete"], ["reminders", "Seus lembretes"], ["lang", "English / العربية / Português / Indonesia / Español / Türkçe"], ["paysupport", "Ajuda com pagamento"], ["terms", "Termos"], ["privacy", "Privacidade"]],
  es: [["start", "Lo que hago"], ["pro", "Más usos"], ["account", "Tu plan y tus usos"], ["invite", "Invita a un amigo, gana 5 usos"], ["remind", "Crear un recordatorio"], ["reminders", "Tus recordatorios"], ["lang", "English / العربية / Português / Indonesia / Español / Türkçe"], ["paysupport", "Ayuda con pagos"], ["terms", "Términos"], ["privacy", "Privacidad"]],
  tr: [["start", "Neler yapabilirim"], ["pro", "Daha fazla kullanım"], ["account", "Paketin ve kullanımların"], ["invite", "Arkadaşını davet et, 5 kullanım kazan"], ["remind", "Hatırlatıcı kur"], ["reminders", "Hatırlatıcıların"], ["lang", "English / العربية / Português / Indonesia / Español / Türkçe"], ["paysupport", "Ödeme yardımı"], ["terms", "Şartlar"], ["privacy", "Gizlilik"]],
  id: [["start", "Apa yang bisa aku lakukan"], ["pro", "Tambah kuota"], ["account", "Paket dan sisa kuotamu"], ["invite", "Undang teman, dapat 5 kali pakai"], ["remind", "Buat pengingat"], ["reminders", "Pengingatmu"], ["lang", "English / العربية / Português / Indonesia / Español / Türkçe"], ["paysupport", "Bantuan pembayaran"], ["terms", "Ketentuan"], ["privacy", "Privasi"]],
};
// Shown in the command menu of groups. With Telegram's default privacy mode the bot only gets commands meant for it.
export const GROUP_COMMANDS = {
  en: [["text", "Reply to a voice note: turn it into text"]],
  ar: [["text", "رُدّ على رسالة صوتية لتحويلها إلى نص"]],
  pt: [["text", "Responda a um áudio: vira texto"]],
  id: [["text", "Balas voice note: ubah jadi teks"]],
  es: [["text", "Responde a un audio: se vuelve texto"]],
  tr: [["text", "Sesli mesajı yanıtla: yazıya dökülsün"]],
};
export const ABOUT = {
  // Short line = what people see in search and when someone shares the bot. Lead with "AI assistant" (the big, growing
  // Telegram category: 13.3M monthly users in Nov 2026 vs 1.36M for speech tools, OHLDBot counters), then Arabic, which
  // the rival voice bots don't name, then voice-to-text as the first tool (studio repo PRICING_RESEARCH.md, 29 Dec).
  en: ["AI assistant in Arabic and English: voice notes to text and summaries, translation, writing help, quizzes, reminders.", "An AI assistant for Arabic and English. Send a voice note, a recording (MP3, M4A, or a WhatsApp voice note shared here), a document or text. Get a transcript, a summary, a translation, cleaner writing or a quiz. Set reminders in one line. A few free uses every day; pay with Telegram Stars for more."],
  ar: ["مساعد ذكي بالعربية والإنجليزية: تحويل الرسائل الصوتية إلى نص وملخص، وترجمة وتحسين الكتابة واختبارات وتذكيرات.", "مساعد ذكي بالعربية والإنجليزية. أرسل رسالة صوتية أو تسجيلًا (MP3 أو M4A أو رسالة واتساب صوتية تشاركها هنا) أو ملفًا أو نصًا، واحصل على نص مكتوب أو ملخص أو ترجمة أو صياغة أفضل أو اختبار. وأضف تذكيرًا في سطر واحد. استخدامات مجانية كل يوم، وللمزيد ادفع بنجوم تيليجرام."],
  pt: ["Assistente de IA: áudio do Telegram e do WhatsApp em texto e resumo, tradução, correção de texto, quiz, lembretes.", "Assistente de IA em português, inglês e árabe. Mande um áudio, uma gravação (MP3, M4A ou um áudio do WhatsApp compartilhado aqui), um documento ou um texto. Receba a transcrição, um resumo, uma tradução, um texto corrigido ou um quiz. Crie lembretes em uma linha. Alguns usos grátis todo dia; pague com Telegram Stars para ter mais."],
  id: ["Asisten AI: voice note Telegram dan WhatsApp jadi teks dan ringkasan, terjemahan, perbaiki tulisan, kuis, pengingat.", "Asisten AI dalam bahasa Indonesia, Inggris, dan Arab. Kirim voice note, rekaman (MP3, M4A, atau voice note WhatsApp yang dibagikan ke sini), dokumen, atau teks. Dapatkan transkrip, ringkasan, terjemahan, tulisan yang lebih rapi, atau kuis. Buat pengingat dalam satu baris. Beberapa kali pakai gratis setiap hari; bayar dengan Telegram Stars untuk tambahan."],
  es: ["Asistente de IA: audios de Telegram y WhatsApp a texto y resumen, traducción, corrección, quiz, recordatorios.", "Asistente de IA en español, inglés y árabe. Manda un audio, una grabación (MP3, M4A o un audio de WhatsApp compartido aquí), un documento o un texto. Recibe la transcripción, un resumen, una traducción, un texto corregido o un quiz. Crea recordatorios en una línea. Algunos usos gratis cada día; paga con Telegram Stars para tener más."],
  tr: ["Yapay zekâ asistanı: Telegram ve WhatsApp sesli mesajlarını metne ve özete çevirir, çeviri, düzeltme, quiz, hatırlatıcı.", "Türkçe, İngilizce ve Arapça yapay zekâ asistanı. Bir sesli mesaj, bir kayıt (MP3, M4A ya da buraya paylaşılan bir WhatsApp sesli mesajı), bir belge veya bir metin gönder. Metnini, özetini, çevirisini, düzeltilmiş hâlini ya da bir quiz al. Tek satırda hatırlatıcı kur. Her gün birkaç ücretsiz kullanım; daha fazlası için Telegram Stars ile öde."],
};
// Channel posts: one a day, in this order, once. The link is added under each.
export const POSTS = [
  "Got a long voice note you can't play right now? Forward it to the bot and read it instead.\n\nوصلتك رسالة صوتية طويلة؟ حوّلها إلى البوت واقرأها.",
  "Exam coming up? Paste one page of notes and answer the quiz it makes from them.\n\nعندك اختبار؟ الصق صفحة من ملاحظاتك وجاوب على الأسئلة.",
  "Before you send an important message, let the bot fix the mistakes and keep your meaning.\n\nقبل إرسال رسالة مهمة، دع البوت يصحح الأخطاء ويحافظ على المعنى.",
  "Send a PDF and get the main points first. Then decide if you need to read all of it.\n\nأرسل ملف PDF واحصل على أهم النقاط أولًا.",
  "/remind 20m Check the oven. That's the whole setup.\n\n/remind 20m راجع الفرن. هذا كل المطلوب.",
  "Working across languages? Translate a message between Arabic and English without leaving Telegram.\n\nترجم بين العربية والإنجليزية دون الخروج من تيليجرام.",
  "Record your idea while walking. The bot writes it down and sums it up.\n\nسجّل فكرتك وأنت تمشي، والبوت يكتبها ويلخصها.",
  "Need a formal version of a quick note? One tap on “Make it formal”.\n\nتحتاج صياغة رسمية لرسالة سريعة؟ اضغط «صياغة رسمية».",
  "A daily reminder takes one line: /remind daily 08:00 Plan the day.\n\nتذكير يومي في سطر واحد: /remind daily 08:00 خطط ليومك.",
  "Invite a friend and you both get 5 extra uses. Send /invite to get your link.\n\nادعُ صديقًا ولكل منكما 5 استخدامات. أرسل /invite.",
];
// The Mini App page (/app). Telegram shows bots with a main Mini App in the Apps tab of search, and may feature
// ones that take Stars (core.telegram.org/bots/webapps). Plain text only: the page writes these with textContent.
export const APP = {
  en: {
    title: "Your tools", outside: "Open this page from the bot in Telegram.", wait: "Loading…", failed: "Couldn't load. Close this page and open it again.",
    free: (left, all) => `Free plan · uses left today: ${left} of ${all}`, pro: (d, left) => `Pro until ${d} · uses left today: ${left}`, credits: (n) => `Extra uses: ${n}`,
    tools: [["🎙", "Voice note → text and summary", "Send or forward it in the chat"], ["📄", "PDF, Word or Excel → summary", "Send the file in the chat"], ["🌍", "Translate Arabic ⇄ English", "Send the text, then tap the button"], ["✍️", "Fix or polish your writing", "Send the text, then tap the button"], ["🧠", "Notes → quiz", "Send a few sentences, then tap Quiz me"], ["⏰", "Reminders", "/remind 20m Call the bank"], ["👥", "In groups", "Reply /text to a voice note"]],
    buyPro: (c) => `⭐ Pro: ${c.proStars} Stars every 30 days · ${en(c.pro, "use")} a day`, buyYear: (c, p) => `📅 Pro for a year: ${c.yearStars} Stars once · ${p}% less · no renewal`, buyPack: (c) => `➕ ${en(c.packUses, "extra use")} for ${c.packStars} Stars · no renewal`,
    agree: "By buying you agree to the terms:", termsBtn: "Read the terms", invite: "🎁 Invite a friend: you both get 5 uses", chat: "💬 Open the chat",
    paid: "Thank you! Your purchase is being added.", noLink: "Payment is not available right now. Send /pro in the chat.",
  },
  ar: {
    title: "أدواتك", outside: "افتح هذه الصفحة من البوت داخل تيليجرام.", wait: "جارٍ التحميل…", failed: "تعذر التحميل. أغلق الصفحة وافتحها مرة أخرى.",
    free: (left, all) => `الباقة المجانية · المتبقي اليوم: ${left} من ${all}`, pro: (d, left) => `برو حتى ${d} · المتبقي اليوم: ${left}`, credits: (n) => `استخدامات إضافية: ${n}`,
    tools: [["🎙", "رسالة صوتية ← نص وملخص", "أرسلها أو حوّلها في المحادثة"], ["📄", "PDF أو Word أو Excel ← ملخص", "أرسل الملف في المحادثة"], ["🌍", "ترجمة عربي ⇄ إنجليزي", "أرسل النص ثم اضغط الزر"], ["✍️", "تصحيح الكتابة وتحسينها", "أرسل النص ثم اضغط الزر"], ["🧠", "الملاحظات ← اختبار", "أرسل عدة جمل ثم اضغط «اختبرني»"], ["⏰", "تذكيرات", "\u2066/remind 20m\u2069 اتصل بالبنك"], ["👥", "في المجموعات", "رُدّ على الرسالة الصوتية بالأمر \u2066/text\u2069"]],
    buyPro: (c) => `⭐ برو: ${st(c.proStars)} كل 30 يومًا · ${au(c.pro)} في اليوم`, buyYear: (c, p) => `📅 برو لسنة: ${st(c.yearStars)} مرة واحدة · أقل بـ${p}% · بلا تجديد`, buyPack: (c) => `➕ ${arN(c.packUses, EXTRA)} مقابل ${st(c.packStars)} · بلا تجديد`,
    agree: "بالشراء توافق على الشروط:", termsBtn: "اقرأ الشروط", invite: "🎁 ادعُ صديقًا ولكل منكما 5 استخدامات", chat: "💬 افتح المحادثة",
    paid: "شكرًا لك! تُضاف مشترياتك الآن.", noLink: "الدفع غير متاح الآن. أرسل /pro في المحادثة.",
  },
  pt: {
    title: "Suas ferramentas", outside: "Abra esta página pelo bot no Telegram.", wait: "Carregando…", failed: "Não foi possível carregar. Feche esta página e abra de novo.",
    free: (left, all) => `Plano grátis · usos restantes hoje: ${left} de ${all}`, pro: (d, left) => `Pro até ${d} · usos restantes hoje: ${left}`, credits: (n) => `Usos extras: ${n}`,
    tools: [["🎙", "Áudio → texto e resumo", "Mande ou encaminhe na conversa"], ["📄", "PDF, Word ou Excel → resumo", "Mande o arquivo na conversa"], ["🌍", "Traduzir para português ou inglês", "Mande o texto e toque no botão"], ["✍️", "Corrigir ou melhorar seu texto", "Mande o texto e toque no botão"], ["🧠", "Anotações → quiz", "Mande algumas frases e toque em Me teste"], ["⏰", "Lembretes", "/remind 20m Ligar para o banco"], ["👥", "Em grupos", "Responda /text a um áudio"]],
    buyPro: (c) => `⭐ Pro: ${c.proStars} Stars a cada 30 dias · ${pn(c.pro, "uso", "usos")} por dia`, buyYear: (c, p) => `📅 Pro por um ano: ${c.yearStars} Stars uma vez · ${p}% a menos · sem renovação`, buyPack: (c) => `➕ ${pn(c.packUses, "uso extra", "usos extras")} por ${c.packStars} Stars · sem renovação`,
    agree: "Ao comprar você aceita os termos:", termsBtn: "Ler os termos", invite: "🎁 Convide um amigo: vocês dois ganham 5 usos", chat: "💬 Abrir a conversa",
    paid: "Obrigado! Sua compra está sendo adicionada.", noLink: "O pagamento não está disponível agora. Mande /pro na conversa.",
  },
  id: {
    title: "Alat-alatmu", outside: "Buka halaman ini dari bot di Telegram.", wait: "Memuat…", failed: "Gagal memuat. Tutup halaman ini dan buka lagi.",
    free: (left, all) => `Paket gratis · sisa hari ini: ${left} dari ${all}`, pro: (d, left) => `Pro sampai ${d} · sisa hari ini: ${left}`, credits: (n) => `Kali pakai tambahan: ${n}`,
    tools: [["🎙", "Voice note → teks dan ringkasan", "Kirim atau teruskan di chat"], ["📄", "PDF, Word, atau Excel → ringkasan", "Kirim file-nya di chat"], ["🌍", "Terjemahkan ke Indonesia atau Inggris", "Kirim teksnya, lalu ketuk tombolnya"], ["✍️", "Perbaiki atau rapikan tulisanmu", "Kirim teksnya, lalu ketuk tombolnya"], ["🧠", "Catatan → kuis", "Kirim beberapa kalimat, lalu ketuk Kuis aku"], ["⏰", "Pengingat", "/remind 20m Telepon bank"], ["👥", "Di grup", "Balas voice note dengan /text"]],
    buyPro: (c) => `⭐ Pro: ${c.proStars} Stars setiap 30 hari · ${c.pro} kali pakai per hari`, buyYear: (c, p) => `📅 Pro setahun: ${c.yearStars} Stars sekali bayar · hemat ${p}% · tanpa perpanjangan`, buyPack: (c) => `➕ ${c.packUses} kali pakai tambahan seharga ${c.packStars} Stars · tanpa perpanjangan`,
    agree: "Dengan membeli, kamu setuju dengan ketentuan:", termsBtn: "Baca ketentuan", invite: "🎁 Undang teman: kalian berdua dapat 5 kali pakai", chat: "💬 Buka chat",
    paid: "Terima kasih! Pembelianmu sedang ditambahkan.", noLink: "Pembayaran belum tersedia sekarang. Kirim /pro di chat.",
  },
  es: {
    title: "Tus herramientas", outside: "Abre esta página desde el bot en Telegram.", wait: "Cargando…", failed: "No se pudo cargar. Cierra esta página y ábrela de nuevo.",
    free: (left, all) => `Plan gratis · usos restantes hoy: ${left} de ${all}`, pro: (d, left) => `Pro hasta ${d} · usos restantes hoy: ${left}`, credits: (n) => `Usos extra: ${n}`,
    tools: [["🎙", "Audio → texto y resumen", "Mándalo o reenvíalo en el chat"], ["📄", "PDF, Word o Excel → resumen", "Manda el archivo en el chat"], ["🌍", "Traducir al español o al inglés", "Manda el texto y toca el botón"], ["✍️", "Corregir o mejorar tu texto", "Manda el texto y toca el botón"], ["🧠", "Apuntes → quiz", "Manda unas frases y toca Ponme a prueba"], ["⏰", "Recordatorios", "/remind 20m Llamar al banco"], ["👥", "En grupos", "Responde /text a un audio"]],
    buyPro: (c) => `⭐ Pro: ${c.proStars} Stars cada 30 días · ${pn(c.pro, "uso", "usos")} al día`, buyYear: (c, p) => `📅 Pro por un año: ${c.yearStars} Stars una vez · ${p}% menos · sin renovación`, buyPack: (c) => `➕ ${pn(c.packUses, "uso extra", "usos extra")} por ${c.packStars} Stars · sin renovación`,
    agree: "Al comprar aceptas los términos:", termsBtn: "Leer los términos", invite: "🎁 Invita a un amigo: los dos reciben 5 usos", chat: "💬 Abrir el chat",
    paid: "¡Gracias! Tu compra se está añadiendo.", noLink: "El pago no está disponible ahora. Manda /pro en el chat.",
  },
  tr: {
    title: "Araçların", outside: "Bu sayfayı Telegram'daki bottan aç.", wait: "Yükleniyor…", failed: "Yüklenemedi. Bu sayfayı kapatıp yeniden aç.",
    free: (left, all) => `Ücretsiz paket · bugün kalan: ${left} / ${all}`, pro: (d, left) => `${d} tarihine kadar Pro · bugün kalan: ${left}`, credits: (n) => `Ek kullanımlar: ${n}`,
    tools: [["🎙", "Sesli mesaj → metin ve özet", "Sohbette gönder ya da ilet"], ["📄", "PDF, Word veya Excel → özet", "Dosyayı sohbette gönder"], ["🌍", "Türkçeye ya da İngilizceye çevir", "Metni gönder, sonra düğmeye dokun"], ["✍️", "Yazını düzelt ya da güzelleştir", "Metni gönder, sonra düğmeye dokun"], ["🧠", "Notlar → quiz", "Birkaç cümle gönder, sonra Beni sına'ya dokun"], ["⏰", "Hatırlatıcılar", "/remind 20 dk Bankayı ara"], ["👥", "Gruplarda", "Sesli mesajı /text ile yanıtla"]],
    buyPro: (c) => `⭐ Pro: 30 günde bir ${c.proStars} Stars · günde ${c.pro} kullanım`, buyYear: (c, p) => `📅 1 yıllık Pro: tek seferde ${c.yearStars} Stars · %${p} daha az · yenileme yok`, buyPack: (c) => `➕ ${c.packStars} Stars karşılığında ${c.packUses} ek kullanım · yenileme yok`,
    agree: "Satın alarak şartları kabul etmiş olursun:", termsBtn: "Şartları oku", invite: "🎁 Arkadaşını davet et: ikiniz de 5 kullanım kazanın", chat: "💬 Sohbeti aç",
    paid: "Teşekkürler! Satın aldığın ekleniyor.", noLink: "Ödeme şu anda kullanılamıyor. Sohbette /pro gönder.",
  },
};
// The button beside the message box in every private chat. It opens the Mini App. One text for all languages
// (setChatMenuButton has no language option), so it carries both, short enough to fit next to the message box.
export const MENU_BUTTON = "Tools · الأدوات";
