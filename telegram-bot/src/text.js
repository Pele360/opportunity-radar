// Every sentence the bot says, in English and Arabic. Plain text only (no HTML), so nothing needs escaping.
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
export const T = {
  en: {
    hello: (c, b) => `Hi! Send me a voice note, a document or some text, and I'll do the work.\n\n🎙 Voice note → text and summary\n📄 PDF, Word or Excel → summary\n🌍 Translate\n✍️ Fix or polish your writing\n🧠 Turn notes into a quiz\n⏰ Reminders\n\nYou get ${en(c.free, "free use")} a day.${b ? `\n\n💬 In any chat, even with a friend: reply to a voice note with @${b} and I'll write it out right there.` : ""}`,
    pick: "What should I do with this?", working: "Working on it…",
    b: { sum: "📝 Summarize", fix: "✍️ Fix mistakes", formal: "👔 Make it formal", quiz: "🧠 Quiz me", en: "🌍 To English", ar: "🌍 To Arabic", pro: "⭐ Get more", share: "🎁 Invite friends", open: "Open the bot", app: "📱 All tools", buyPro: (s) => `Pro: ${s} Stars every 30 days`, buyYear: (s, p) => `Pro for a year: ${s} Stars once (${p}% less)`, buyPack: (n, s) => `${en(n, "extra use")}: ${s} Stars` },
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
    forgot: "Your data is deleted. Payment records are kept.", forgetPro: "Deleting your data also removes your Pro and extra uses. To go ahead, send: /forget yes", lang: "Language set to English.",
  },
  ar: {
    hello: (c, b) => `أهلًا! أرسل رسالة صوتية أو ملفًا أو نصًا، وأنا أتولى الباقي.\n\n🎙 رسالة صوتية ← نص وملخص\n📄 PDF أو Word أو Excel ← ملخص\n🌍 ترجمة\n✍️ تصحيح الكتابة وتحسينها\n🧠 تحويل الملاحظات إلى اختبار\n⏰ تذكيرات\n\nلك ${au(c.free)} مجانًا كل يوم.${b ? `\n\n💬 في أي محادثة، حتى مع صديق: رُدّ على رسالة صوتية بكتابة @${b} وسأكتبها لك في المكان نفسه.` : ""}`,
    pick: "ماذا أفعل بهذا النص؟", working: "جارٍ العمل…",
    b: { sum: "📝 لخّص", fix: "✍️ صحّح الأخطاء", formal: "👔 صياغة رسمية", quiz: "🧠 اختبرني", en: "🌍 إلى الإنجليزية", ar: "🌍 إلى العربية", pro: "⭐ استخدامات أكثر", share: "🎁 ادعُ أصدقاءك", open: "افتح البوت", app: "📱 كل الأدوات", buyPro: (s) => `برو: ${st(s)} كل 30 يومًا`, buyYear: (s, p) => `برو لسنة: ${st(s)} مرة واحدة (أقل بـ${p}%)`, buyPack: (n, s) => `${arN(n, EXTRA)}: ${st(s)}` },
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
    forgot: "حُذفت بياناتك. يبقى سجل المدفوعات فقط.", forgetPro: "حذف بياناتك يلغي برو والاستخدامات الإضافية أيضًا. للمتابعة أرسل: /forget yes", lang: "تم ضبط اللغة على العربية.",
  },
};
export const COMMANDS = {
  en: [["start", "What I can do"], ["pro", "Get more uses"], ["account", "Your plan and uses"], ["invite", "Invite a friend, get 5 uses"], ["remind", "Set a reminder"], ["reminders", "Your reminders"], ["lang", "العربية / English"], ["paysupport", "Payment help"], ["terms", "Terms"], ["privacy", "Privacy"]],
  ar: [["start", "ماذا أستطيع أن أفعل"], ["pro", "استخدامات أكثر"], ["account", "باقتك واستخداماتك"], ["invite", "ادعُ صديقًا واحصل على 5 استخدامات"], ["remind", "إضافة تذكير"], ["reminders", "تذكيراتك"], ["lang", "العربية / English"], ["paysupport", "مساعدة في الدفع"], ["terms", "الشروط"], ["privacy", "الخصوصية"]],
};
// Shown in the command menu of groups. With Telegram's default privacy mode the bot only gets commands meant for it.
export const GROUP_COMMANDS = {
  en: [["text", "Reply to a voice note: turn it into text"]],
  ar: [["text", "رُدّ على رسالة صوتية لتحويلها إلى نص"]],
};
export const ABOUT = {
  // Short line = what people see in search and when someone shares the bot. Lead with "AI assistant" (the big, growing
  // Telegram category: 13.3M monthly users in Nov 2026 vs 1.36M for speech tools, OHLDBot counters), then Arabic, which
  // the rival voice bots don't name, then voice-to-text as the first tool (studio repo PRICING_RESEARCH.md, 29 Dec).
  en: ["AI assistant in Arabic and English: voice notes to text and summaries, translation, writing help, quizzes, reminders.", "An AI assistant for Arabic and English. Send a voice note, a recording (MP3, M4A, or a WhatsApp voice note shared here), a document or text. Get a transcript, a summary, a translation, cleaner writing or a quiz. Set reminders in one line. A few free uses every day; pay with Telegram Stars for more."],
  ar: ["مساعد ذكي بالعربية والإنجليزية: تحويل الرسائل الصوتية إلى نص وملخص، وترجمة وتحسين الكتابة واختبارات وتذكيرات.", "مساعد ذكي بالعربية والإنجليزية. أرسل رسالة صوتية أو تسجيلًا (MP3 أو M4A أو رسالة واتساب صوتية تشاركها هنا) أو ملفًا أو نصًا، واحصل على نص مكتوب أو ملخص أو ترجمة أو صياغة أفضل أو اختبار. وأضف تذكيرًا في سطر واحد. استخدامات مجانية كل يوم، وللمزيد ادفع بنجوم تيليجرام."],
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
    free: (left, all) => `Free plan · ${left} of ${all} uses left today`, pro: (d, left) => `Pro until ${d} · ${left} uses left today`, credits: (n) => `Extra uses: ${n}`,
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
};
// The button beside the message box in every private chat. It opens the Mini App. One text for all languages
// (setChatMenuButton has no language option), so it carries both, short enough to fit next to the message box.
export const MENU_BUTTON = "Tools · الأدوات";
