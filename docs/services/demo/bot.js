// Demo support assistant for four made-up businesses (docs/services/demo/): a dental clinic (default), a skin &
// laser clinic (?b=skin), a physiotherapy centre (?b=physio) and an online perfume & oud store (?b=store). Shows business owners how the
// assistants we set up behave: answer only from the business's own FAQ, in the customer's language (Arabic or
// English), and hand medical questions, complaints, refunds, damaged orders and anything unknown to a person.
// This demo matches questions to the FAQ with keywords, on the visitor's device: no AI model, no network.
// The real assistants use an AI model with the same rules. Tests: node tools/support-demo/test.mjs
(function (root) {
  "use strict";

  var BUSINESS = { en: "Sample Dental Clinic", ar: "عيادة الأسنان النموذجية" };

  // keys: [phrase, weight]. A phrase matches when every word in it appears in the question.
  // Weight 2+ = specific enough to answer on its own; weight 1 = only counts together with another key.
  var FAQ = [
    { id: "hours", topic: { en: "Opening hours", ar: "أوقات العمل" },
      keys: [["opening hours", 3], ["hours", 2], ["open", 2], ["close", 2], ["closed", 2], ["closing", 2], ["working hours", 3],
        ["friday", 2], ["saturday", 2], ["weekend", 2], ["time", 1], ["when", 1], ["today", 1],
        ["ساعات", 2], ["دوام", 2], ["الدوام", 2], ["تفتحون", 3], ["تفتح", 2], ["مفتوح", 2], ["مفتوحين", 2], ["تقفلون", 3], ["تسكرون", 3],
        ["اوقات", 2], ["وقت", 1], ["متى", 1], ["الجمعه", 2], ["جمعه", 2], ["السبت", 2], ["اليوم", 1]],
      en: "We're open Saturday to Thursday, 9:00 am to 9:00 pm, and Friday 4:00 pm to 10:00 pm (Riyadh time).",
      ar: "نستقبلكم من السبت إلى الخميس من 9 صباحًا حتى 9 مساءً، ويوم الجمعة من 4 عصرًا حتى 10 مساءً (بتوقيت الرياض)." },
    { id: "location", topic: { en: "Location", ar: "الموقع" },
      keys: [["where", 2], ["address", 3], ["location", 3], ["located", 3], ["map", 2], ["directions", 3], ["branch", 2], ["find you", 3],
        ["وين", 2], ["اين", 2], ["موقع", 2], ["موقعكم", 3], ["عنوان", 3], ["العنوان", 3], ["مكان", 2], ["مكانكم", 3], ["فرع", 2], ["خريطه", 2], ["لوكيشن", 3]],
      en: "We're in Al Olaya, Riyadh (a sample address for this demo). The map pin is on our Google Maps profile, and there is parking at the door.",
      ar: "نحن في حي العليا بالرياض (عنوان تجريبي لهذا العرض). الموقع على خرائط جوجل، ويوجد موقف سيارات أمام العيادة." },
    { id: "booking", topic: { en: "Booking", ar: "الحجز" },
      keys: [["book", 3], ["booking", 3], ["appointment", 3], ["reserve", 3], ["reservation", 3], ["schedule", 2], ["visit", 1], ["slot", 2], ["available", 1],
        ["حجز", 3], ["احجز", 3], ["الحجز", 3], ["موعد", 3], ["مواعيد", 3], ["الموعد", 3], ["اجي", 1], ["زياره", 1], ["متاح", 1]],
      en: "You can book here: tell me the day and time that suit you and your name, and the team will confirm your appointment by message. New patients start with a check-up.",
      ar: "يمكنك الحجز هنا: أرسل اليوم والوقت المناسبين لك واسمك، وسيؤكد الفريق موعدك برسالة. المراجع الجديد يبدأ بالكشف." },
    { id: "reschedule", overrides: ["booking"], topic: { en: "Change or cancel", ar: "تغيير الموعد أو إلغاؤه" },
      keys: [["cancel", 4], ["cancellation", 4], ["reschedule", 4], ["postpone", 4], ["change my appointment", 5], ["move my appointment", 5], ["late", 2],
        ["الغاء", 4], ["الغي", 4], ["الغاءه", 4], ["تاجيل", 4], ["اجل", 3], ["تغيير", 2], ["اغير", 2], ["متاخر", 2], ["بتاخر", 2]],
      en: "No problem. Send your name and the new day and time you'd like, at least 24 hours before your appointment if you can, and the team will move or cancel it for you. There is no cancellation fee.",
      ar: "ولا يهمك. أرسل اسمك واليوم والوقت الجديدين، ويفضّل قبل موعدك بـ24 ساعة، وسيغيّر الفريق الموعد أو يلغيه لك. لا توجد رسوم إلغاء." },
    { id: "prices", topic: { en: "Prices", ar: "الأسعار" },
      keys: [["price", 3], ["prices", 3], ["pricing", 3], ["cost", 3], ["costs", 3], ["how much", 3], ["fee", 2], ["fees", 2], ["cleaning", 3], ["whitening", 3],
        ["check-up", 3], ["checkup", 3], ["consultation", 3], ["filling", 3], ["sar", 1],
        ["سعر", 3], ["اسعار", 3], ["الاسعار", 3], ["بكم", 3], ["كم سعر", 3], ["تكلفه", 3], ["التكلفه", 3], ["تنظيف", 3], ["تبييض", 3], ["كشف", 2], ["الكشف", 2],
        ["كشفيه", 3], ["حشوه", 3], ["ريال", 1]],
      en: "Sample prices: check-up and X-ray SAR 150, cleaning SAR 250, a filling from SAR 350, whitening SAR 1,200. The dentist confirms the price of any treatment before starting it.",
      ar: "أسعار تجريبية: الكشف مع الأشعة 150 ريالًا، التنظيف 250 ريالًا، الحشوة من 350 ريالًا، التبييض 1,200 ريال. يؤكد الطبيب سعر أي علاج قبل البدء فيه." },
    { id: "insurance", overrides: ["payment"], topic: { en: "Insurance", ar: "التأمين" },
      keys: [["insurance", 4], ["insured", 4], ["insurance card", 5], ["coverage", 3], ["covered", 3],
        ["تامين", 4], ["التامين", 4], ["بطاقه تامين", 5], ["يغطي", 3], ["تغطيه", 3]],
      en: "We accept several insurance cards. Send the name of your insurer and your card class, and the team will confirm what is covered before your visit.",
      ar: "نقبل عددًا من بطاقات التأمين. أرسل اسم شركة التأمين وفئة بطاقتك، وسيؤكد لك الفريق التغطية قبل زيارتك." },
    { id: "payment", topic: { en: "Payment", ar: "الدفع" },
      keys: [["pay", 3], ["payment", 3], ["card", 2], ["cash", 3], ["mada", 3], ["apple pay", 4], ["visa", 3],
        ["دفع", 3], ["الدفع", 3], ["ادفع", 3], ["مدى", 3], ["كاش", 3], ["نقد", 3], ["نقدا", 3], ["ابل باي", 4], ["فيزا", 3], ["بطاقه", 1]],
      en: "You can pay by mada, Visa, Mastercard, Apple Pay or cash at reception.",
      ar: "يمكنك الدفع بمدى أو فيزا أو ماستركارد أو Apple Pay أو نقدًا في الاستقبال." },
    { id: "children", topic: { en: "Children", ar: "الأطفال" },
      keys: [["kids", 3], ["kid", 3], ["children", 3], ["child", 3], ["son", 2], ["daughter", 2], ["baby", 2], ["paediatric", 3], ["pediatric", 3],
        ["اطفال", 3], ["الاطفال", 3], ["طفل", 3], ["ابني", 2], ["بنتي", 2], ["ولدي", 2], ["عيالي", 2]],
      en: "Yes, we see children from age 3, with a dentist who works with kids. A parent stays with the child during the visit.",
      ar: "نعم، نستقبل الأطفال من عمر 3 سنوات مع طبيب متخصص في أسنان الأطفال، ويبقى أحد الوالدين مع الطفل أثناء الزيارة." },
    { id: "doctors", topic: { en: "Dentists", ar: "الأطباء" },
      keys: [["female", 3], ["woman", 3], ["lady", 3], ["dentist", 2], ["dentists", 2], ["doctor", 2], ["doctors", 2],
        ["طبيبه", 3], ["دكتوره", 3], ["دكتورة", 3], ["اطباء", 2], ["الاطباء", 2], ["طبيب", 2], ["دكتور", 2], ["نسائي", 3]],
      en: "We have three dentists, including a female dentist. Tell me if you'd like to see her when you book.",
      ar: "لدينا ثلاثة أطباء أسنان منهم طبيبة. أخبرني عند الحجز إذا كنتِ تفضّلين الطبيبة." },
    { id: "emergency", overrides: ["booking", "hours"], topic: { en: "Urgent visits", ar: "الحالات العاجلة" },
      keys: [["emergency", 4], ["urgent", 4], ["urgently", 4], ["same day", 4], ["asap", 3], ["right now", 3], ["broken tooth", 4], ["broke", 2],
        ["طوارئ", 4], ["طارئ", 4], ["طارئه", 4], ["مستعجل", 4], ["ضروري", 3], ["نفس اليوم", 4], ["انكسر", 3], ["مكسور", 3]],
      en: "We keep a few same-day slots for urgent cases. Send your name and what happened, and the team will offer you the first free slot. If you have heavy bleeding that won't stop, swelling that affects breathing or swallowing, or a face injury, go to the nearest hospital emergency department.",
      ar: "نخصص مواعيد في نفس اليوم للحالات العاجلة. أرسل اسمك وما حدث، وسيعرض عليك الفريق أقرب موعد. إذا كان هناك نزيف شديد لا يتوقف أو تورم يؤثر على التنفس أو البلع أو إصابة في الوجه، فتوجّه إلى أقرب طوارئ مستشفى." },
    { id: "languages", topic: { en: "Languages", ar: "اللغات" },
      keys: [["language", 3], ["languages", 3], ["english", 2], ["arabic", 2], ["speak", 2],
        ["لغه", 3], ["اللغه", 3], ["انجليزي", 2], ["عربي", 2], ["تتكلمون", 3]],
      en: "Our team speaks Arabic and English, and so do I: write in either and I'll answer in the same language.",
      ar: "فريقنا يتحدث العربية والإنجليزية، وأنا كذلك: اكتب بأي منهما وسأرد بنفس اللغة." }
  ];

  // Checked before the FAQ: these always go to a person, even if the question also matches an FAQ.
  var GUARDS = [
    { id: "medical", topic: { en: "Medical question: handed to a person", ar: "سؤال طبي: تحويل إلى موظف" },
      keys: [["pain", 4], ["painful", 4], ["hurts", 4], ["hurt", 4], ["ache", 4], ["toothache", 4], ["swelling", 4], ["swollen", 4], ["bleeding", 4],
        ["antibiotic", 4], ["antibiotics", 4], ["medicine", 4], ["medication", 4], ["painkiller", 4], ["ibuprofen", 4], ["infection", 4], ["abscess", 4],
        ["pregnant", 4], ["diagnose", 4], ["prescription", 4],
        ["الم", 4], ["الام", 4], ["يوجعني", 4], ["توجعني", 4], ["وجع", 4], ["يألمني", 4], ["تورم", 4], ["متورم", 4], ["انتفاخ", 4], ["نزيف", 4], ["ينزف", 4],
        ["مضاد", 4], ["دواء", 4], ["ادويه", 4], ["مسكن", 4], ["التهاب", 4], ["خراج", 4], ["حامل", 4], ["وصفه", 4]],
      en: "I can't give medical advice, so I'm passing this to the team now and a staff member will reply here. If you have heavy bleeding that won't stop, swelling that affects breathing or swallowing, or a face injury, go to the nearest hospital emergency department.",
      ar: "لا أستطيع تقديم نصيحة طبية، لذلك سأحوّل سؤالك إلى الفريق الآن وسيرد عليك أحد الموظفين هنا. إذا كان هناك نزيف شديد لا يتوقف أو تورم يؤثر على التنفس أو البلع أو إصابة في الوجه، فتوجّه إلى أقرب طوارئ مستشفى." },
    { id: "complaint", topic: { en: "Complaint or refund: handed to a person", ar: "شكوى أو استرجاع: تحويل إلى موظف" },
      keys: [["refund", 4], ["money back", 4], ["complaint", 4], ["complain", 4], ["unhappy", 4], ["bad service", 4], ["overcharged", 4], ["manager", 3],
        ["استرجاع", 4], ["استرداد", 4], ["فلوسي", 4], ["شكوى", 4], ["شكوي", 4], ["اشتكي", 4], ["زعلان", 4], ["سيء", 3], ["سيئه", 3], ["المدير", 3]],
      en: "I'm sorry about that. Complaints and refunds are handled by a person, so I've passed your message to the clinic manager, who will reply here.",
      ar: "نعتذر عن ذلك. الشكاوى والاسترجاع يتولاها موظف، لذلك حوّلت رسالتك إلى مدير العيادة وسيرد عليك هنا." },
    { id: "human", topic: { en: "Asked for a person", ar: "طلب التحدث مع موظف" },
      keys: [["human", 4], ["real person", 5], ["person", 2], ["staff", 3], ["someone", 2], ["talk", 2], ["receptionist", 4], ["call me", 4], ["phone number", 4], ["call you", 3],
        ["موظف", 4], ["شخص", 2], ["احد", 1], ["اكلم", 3], ["كلموني", 4], ["اتصلوا", 4], ["رقم", 2], ["رقمكم", 4], ["جوال", 2], ["الاستقبال", 3]],
      en: "Sure. I've asked the team to take over this chat; a staff member will reply here during opening hours.",
      ar: "أكيد. طلبت من الفريق متابعة المحادثة، وسيرد عليك أحد الموظفين هنا خلال أوقات العمل." }
  ];

  var SMALLTALK = [
    { id: "greeting", keys: [["hi", 2], ["hello", 2], ["hey", 2], ["salam", 2], ["good morning", 2], ["good evening", 2],
        ["مرحبا", 2], ["هلا", 2], ["السلام", 2], ["سلام", 2], ["اهلا", 2], ["صباح", 2], ["مساء", 2]],
      en: "Hello! I'm the " + BUSINESS.en + "'s assistant. I can help with opening hours, location, booking, prices, insurance and payment. What would you like to know?",
      ar: "أهلًا وسهلًا! أنا مساعد " + BUSINESS.ar + ". أقدر أساعدك في أوقات العمل والموقع والحجز والأسعار والتأمين والدفع. كيف أخدمك؟" },
    { id: "thanks", keys: [["thanks", 2], ["thank you", 2], ["thx", 2], ["شكرا", 2], ["مشكور", 2], ["يعطيك العافيه", 2]],
      en: "You're welcome! Anything else I can help with?",
      ar: "العفو! هل تحتاج أي شيء آخر؟" }
  ];

  var UNKNOWN = {
    en: "I don't have that information, so I won't guess. I've passed your question to the team and a staff member will reply here.",
    ar: "ليست لدي هذه المعلومة ولا أريد أن أخمّن. حوّلت سؤالك إلى الفريق وسيرد عليك أحد الموظفين هنا."
  };

  // ---- more sample businesses (same engine, same rules; each one made up, prices and addresses are examples) ----
  function keysOf(list, id) { return list.filter(function (e) { return e.id === id; })[0].keys; }
  function topicOf(list, id) { return list.filter(function (e) { return e.id === id; })[0].topic; }
  var PRICE_WORDS = [["price", 3], ["prices", 3], ["pricing", 3], ["cost", 3], ["costs", 3], ["how much", 3], ["fee", 2], ["fees", 2], ["sar", 1],
    ["سعر", 3], ["اسعار", 3], ["الاسعار", 3], ["بكم", 3], ["كم سعر", 3], ["تكلفه", 3], ["التكلفه", 3], ["ريال", 1]];
  function shared(id, en, ar) { var e = FAQ.filter(function (x) { return x.id === id; })[0]; return { id: id, topic: e.topic, keys: e.keys, en: en || e.en, ar: ar || e.ar }; }
  var COMPLAINT = GUARDS[1], HUMAN = GUARDS[2], THANKS = SMALLTALK[1];

  var SKIN = { en: "Sample Skin & Laser Clinic", ar: "عيادة الجلدية والليزر النموذجية" };
  var SKIN_FAQ = [
    shared("hours", "We're open Saturday to Thursday, 10:00 am to 10:00 pm, and Friday 4:00 pm to 10:00 pm (Saudi time).",
      "نستقبلكم من السبت إلى الخميس من 10 صباحًا حتى 10 مساءً، ويوم الجمعة من 4 عصرًا حتى 10 مساءً (بتوقيت السعودية)."),
    shared("location", "We're in Al Rawdah, Jeddah (a sample address for this demo). The map pin is on our Google Maps profile, and there is valet parking.",
      "نحن في حي الروضة بجدة (عنوان تجريبي لهذا العرض). الموقع على خرائط جوجل، ويوجد خدمة صف السيارات."),
    { id: "booking", topic: topicOf(FAQ, "booking"), keys: keysOf(FAQ, "booking"),
      en: "You can book here: tell me the treatment, the day and time that suit you and your name, and the team will confirm by message. A first laser or skin treatment starts with a consultation with the doctor.",
      ar: "يمكنك الحجز هنا: أرسل اسم الجلسة أو العلاج واليوم والوقت المناسبين لك واسمك، وسيؤكد الفريق موعدك برسالة. أول جلسة ليزر أو علاج للبشرة تبدأ باستشارة مع الطبيب." },
    { id: "reschedule", overrides: ["booking"], topic: topicOf(FAQ, "reschedule"), keys: keysOf(FAQ, "reschedule"),
      en: "No problem. Send your name and the new day and time you'd like, at least 24 hours before your session if you can, and the team will move or cancel it. A session in a package you paid for stays in your package.",
      ar: "ولا يهمك. أرسل اسمك واليوم والوقت الجديدين، ويفضّل قبل جلستك بـ24 ساعة، وسيغيّر الفريق الموعد أو يلغيه. الجلسة المدفوعة ضمن باقة تبقى محفوظة في باقتك." },
    { id: "prices", topic: topicOf(FAQ, "prices"),
      keys: PRICE_WORDS.concat([["laser", 1], ["hair removal", 4], ["hydrafacial", 3], ["facial", 3], ["peel", 3], ["consultation", 3], ["full body", 3],
        ["ليزر", 1], ["الليزر", 1], ["ازاله الشعر", 4], ["هيدرافيشل", 3], ["تنظيف بشره", 4], ["تنظيف البشره", 4], ["تقشير", 3], ["استشاره", 3], ["كشف", 2], ["الجسم كامل", 3]]),
      en: "Sample prices: consultation SAR 200, laser hair removal from SAR 300 per area per session (full body from SAR 1,200), HydraFacial SAR 450, chemical peel from SAR 400. The doctor confirms which treatment suits you and its price at the consultation.",
      ar: "أسعار تجريبية: الاستشارة 200 ريال، إزالة الشعر بالليزر من 300 ريال للمنطقة في الجلسة (الجسم كامل من 1,200 ريال)، الهيدرافيشل 450 ريالًا، التقشير الكيميائي من 400 ريال. يحدد الطبيب في الاستشارة العلاج المناسب لك وسعره." },
    { id: "packages", topic: { en: "Packages and offers", ar: "الباقات والعروض" },
      keys: [["package", 3], ["packages", 3], ["offer", 3], ["offers", 3], ["discount", 3], ["deal", 2], ["promotion", 3],
        ["باقه", 3], ["باقات", 3], ["الباقات", 3], ["عرض", 3], ["عروض", 3], ["العروض", 3], ["خصم", 3], ["خصومات", 3], ["تخفيض", 3]],
      en: "Sample offer: a package of 6 laser sessions for the price of 5. Offers change every month, so the team will send you the current ones with your booking.",
      ar: "عرض تجريبي: باقة 6 جلسات ليزر بسعر 5 جلسات. العروض تتغير كل شهر، وسيرسل لك الفريق العروض الحالية مع الحجز." },
    { id: "sessions", topic: { en: "Number of sessions", ar: "عدد الجلسات" },
      keys: [["how many sessions", 5], ["sessions", 3], ["session", 2], ["كم جلسة", 5], ["عدد الجلسات", 5], ["جلسات", 3], ["الجلسات", 3], ["جلسه", 2]],
      en: "The number of sessions and the time between them depend on your skin and hair, so the doctor sets your plan at the consultation. Send your name and a day that suits you to book one.",
      ar: "عدد الجلسات والمدة بينها تعتمد على بشرتك ونوع الشعر، لذلك يحدد الطبيب خطتك في الاستشارة. أرسل اسمك واليوم المناسب لحجز استشارة." },
    { id: "insurance", overrides: ["payment"], topic: topicOf(FAQ, "insurance"), keys: keysOf(FAQ, "insurance"),
      en: "Cosmetic treatments such as laser hair removal are usually not covered by insurance. For a medical skin visit, send your insurer's name and card class and the team will check what is covered.",
      ar: "العلاجات التجميلية مثل إزالة الشعر بالليزر لا يغطيها التأمين عادةً. لزيارة جلدية علاجية، أرسل اسم شركة التأمين وفئة بطاقتك وسيتأكد الفريق من التغطية." },
    shared("payment"),
    { id: "doctors", topic: { en: "Doctors and ladies' section", ar: "الأطباء وقسم السيدات" },
      keys: [["female", 3], ["woman", 3], ["women", 3], ["lady", 3], ["ladies", 3], ["doctor", 2], ["doctors", 2], ["dermatologist", 3],
        ["طبيبه", 3], ["دكتوره", 3], ["دكتورة", 3], ["اطباء", 2], ["الاطباء", 2], ["طبيب", 2], ["دكتور", 2], ["نسائي", 3], ["قسم نسائي", 4], ["للنساء", 3], ["سيدات", 3]],
      en: "Women are treated by female doctors and laser specialists in a separate ladies' section. Tell me when you book if you'd like a particular doctor.",
      ar: "تُعالج السيدات على يد طبيبات وأخصائيات ليزر في قسم نسائي مستقل. أخبريني عند الحجز إذا كنتِ تفضّلين طبيبة معيّنة." },
    shared("languages")
  ];
  var SKIN_GUARDS = [
    { id: "medical", topic: GUARDS[0].topic,
      keys: [["pain", 4], ["painful", 4], ["hurts", 4], ["hurt", 4], ["burn", 4], ["blister", 4], ["rash", 4], ["redness", 4], ["swelling", 4], ["swollen", 4],
        ["allergy", 4], ["allergic", 4], ["reaction", 4], ["itching", 4], ["itchy", 4], ["infection", 4], ["side effects", 5], ["side effect", 5], ["safe", 4],
        ["pregnant", 4], ["breastfeeding", 4], ["medicine", 4], ["medication", 4], ["diagnose", 4], ["prescription", 4], ["roaccutane", 4], ["isotretinoin", 4],
        ["الم", 4], ["يوجع", 4], ["وجع", 4], ["حرق", 4], ["حروق", 4], ["احمرار", 4], ["طفح", 4], ["حساسيه", 4], ["تحسس", 4], ["حكه", 4], ["تورم", 4], ["انتفاخ", 4],
        ["التهاب", 4], ["اثار جانبيه", 5], ["اضرار", 4], ["امن", 4], ["حامل", 4], ["مرضع", 4], ["رضاعه", 4], ["دواء", 4], ["علاج حب الشباب", 4], ["روكتان", 4], ["وصفه", 4]],
      en: "I can't give medical advice, so I'm passing this to the doctor's team now and a staff member will reply here. If you have trouble breathing, swelling of the face, lips or throat, or a severe burn, go to the nearest hospital emergency department.",
      ar: "لا أستطيع تقديم نصيحة طبية، لذلك سأحوّل سؤالك إلى فريق الطبيب الآن وسيرد عليك أحد الموظفين هنا. إذا كان هناك صعوبة في التنفس أو تورم في الوجه أو الشفتين أو الحلق أو حرق شديد، فتوجّه إلى أقرب طوارئ مستشفى." },
    COMPLAINT, HUMAN
  ];
  var SKIN_TALK = [
    { id: "greeting", keys: SMALLTALK[0].keys,
      en: "Hello! I'm the " + SKIN.en + "'s assistant. I can help with opening hours, location, booking, prices, packages and payment. What would you like to know?",
      ar: "أهلًا وسهلًا! أنا مساعد " + SKIN.ar + ". أقدر أساعدك في أوقات العمل والموقع والحجز والأسعار والباقات والدفع. كيف أخدمك؟" },
    THANKS
  ];

  var PHYSIO = { en: "Sample Physiotherapy Centre", ar: "مركز العلاج الطبيعي النموذجي" };
  var PHYSIO_FAQ = [
    shared("hours", "We're open Saturday to Thursday, 8:00 am to 10:00 pm, with separate ladies' and men's sessions. We're closed on Friday.",
      "نستقبلكم من السبت إلى الخميس من 8 صباحًا حتى 10 مساءً، مع جلسات منفصلة للسيدات والرجال. يوم الجمعة إجازة."),
    shared("location", "We're in Al Malqa, Riyadh (a sample address for this demo), on the ground floor with a ramp and wheelchair access, and parking at the door.",
      "نحن في حي الملقا بالرياض (عنوان تجريبي لهذا العرض)، في الدور الأرضي مع مدخل منحدر للكراسي المتحركة، ويوجد موقف سيارات أمام المركز."),
    { id: "booking", topic: topicOf(FAQ, "booking"), keys: keysOf(FAQ, "booking"),
      en: "You can book here: tell me the day and time that suit you, your name, and whether you have a doctor's referral. The first visit is a 45-minute assessment with a physiotherapist.",
      ar: "يمكنك الحجز هنا: أرسل اليوم والوقت المناسبين لك واسمك، وهل لديك تحويل من طبيب. الزيارة الأولى تقييم مع أخصائي العلاج الطبيعي لمدة 45 دقيقة." },
    { id: "referral", overrides: ["booking"], topic: { en: "Doctor's referral", ar: "التحويل من الطبيب" },
      keys: [["referral", 4], ["refer", 3], ["referred", 3], ["doctor's letter", 4], ["doctor letter", 4], ["medical report", 4],
        ["تحويل", 4], ["تحويله", 4], ["احاله", 4], ["تقرير طبي", 4], ["خطاب", 3]],
      en: "You don't need a referral to book an assessment. If your insurance is paying, it may ask for a doctor's referral, so send it with your booking.",
      ar: "لا تحتاج تحويلًا لحجز التقييم. إذا كان التأمين سيغطي الجلسات فقد يطلب تحويلًا من الطبيب، فأرسله مع الحجز." },
    shared("reschedule"),
    { id: "prices", topic: topicOf(FAQ, "prices"),
      keys: PRICE_WORDS.concat([["assessment", 3], ["evaluation", 3], ["session", 2], ["package", 2], ["تقييم", 3], ["التقييم", 3], ["جلسه", 2], ["الجلسه", 2], ["باقه", 2]]),
      en: "Sample prices: first assessment SAR 250, a 45-minute physiotherapy session SAR 300, a package of 10 sessions SAR 2,500. The physiotherapist confirms your plan and its cost after the assessment.",
      ar: "أسعار تجريبية: التقييم الأول 250 ريالًا، جلسة العلاج الطبيعي (45 دقيقة) 300 ريال، باقة 10 جلسات 2,500 ريال. يؤكد الأخصائي خطة العلاج وتكلفتها بعد التقييم." },
    shared("insurance", "We accept several insurance cards. Send the name of your insurer, your card class and your doctor's referral if you have one, and the team will confirm what is covered.",
      "نقبل عددًا من بطاقات التأمين. أرسل اسم شركة التأمين وفئة بطاقتك والتحويل من الطبيب إن وجد، وسيؤكد لك الفريق التغطية."),
    shared("payment"),
    { id: "home", topic: { en: "Home visits", ar: "الزيارات المنزلية" },
      keys: [["home visit", 5], ["home visits", 5], ["at home", 4], ["home", 2], ["house", 2], ["come to me", 4],
        ["زياره منزليه", 5], ["زيارات منزليه", 5], ["منزليه", 4], ["منزل", 3], ["المنزل", 3], ["البيت", 3], ["بيتي", 3], ["تجون", 2]],
      en: "Yes, for patients who can't travel we offer home visits in Riyadh (sample price SAR 450 a session). Send your district and the days that suit you, and the team will tell you what's free.",
      ar: "نعم، للمرضى الذين يصعب عليهم الحضور نوفر زيارات منزلية داخل الرياض (سعر تجريبي 450 ريالًا للجلسة). أرسل اسم الحي والأيام المناسبة وسيخبرك الفريق بالمواعيد المتاحة." },
    { id: "therapists", topic: { en: "Therapists", ar: "الأخصائيون" },
      keys: [["female", 3], ["woman", 3], ["women", 3], ["lady", 3], ["ladies", 3], ["therapist", 2], ["physiotherapist", 2], ["male", 2],
        ["اخصائيه", 3], ["معالجه", 3], ["دكتوره", 3], ["طبيبه", 3], ["نسائي", 3], ["قسم نسائي", 4], ["سيدات", 3], ["اخصائي", 2]],
      en: "Female physiotherapists treat women and children in the ladies' section, and male physiotherapists treat men. Tell me when you book which you need.",
      ar: "أخصائيات العلاج الطبيعي يعالجن السيدات والأطفال في القسم النسائي، والأخصائيون يعالجون الرجال. أخبرني عند الحجز بما تحتاجه." },
    shared("children", "Yes, we treat children from age 2 with a paediatric physiotherapist, and a parent stays with the child during the session.",
      "نعم، نعالج الأطفال من عمر سنتين مع أخصائي علاج طبيعي للأطفال، ويبقى أحد الوالدين مع الطفل أثناء الجلسة."),
    { id: "prepare", topic: { en: "What to wear and bring", ar: "ماذا ألبس وماذا أحضر" },
      keys: [["wear", 3], ["clothes", 3], ["bring", 3], ["what to bring", 4], ["prepare", 3],
        ["البس", 3], ["ملابس", 3], ["لبس", 3], ["احضر", 3], ["اجيب", 3], ["معي", 1]],
      en: "Wear loose, comfortable clothes, and bring any X-rays, MRI reports or doctor's notes you have, plus your insurance card.",
      ar: "البس ملابس واسعة ومريحة، وأحضر معك أي صور أشعة أو تقارير رنين مغناطيسي أو تقارير طبية لديك، وبطاقة التأمين." },
    shared("languages")
  ];
  var PHYSIO_GUARDS = [
    { id: "medical", topic: GUARDS[0].topic,
      keys: [["exercise", 4], ["exercises", 4], ["stretch", 4], ["ice", 4], ["heat", 4], ["injection", 4], ["surgery", 4], ["operation", 3], ["medicine", 4],
        ["medication", 4], ["painkiller", 4], ["diagnose", 4], ["diagnosis", 4], ["pregnant", 4], ["numb", 4], ["numbness", 4], ["tingling", 4], ["fracture", 4],
        ["fell", 4], ["accident", 4], ["serious", 4], ["worse", 4], ["chest pain", 5], ["fever", 4], ["swelling", 4], ["swollen", 4],
        ["تمارين", 4], ["تمرين", 4], ["ثلج", 4], ["كمادات", 4], ["ابره", 4], ["ابر", 4], ["حقن", 4], ["عمليه", 4], ["جراحه", 4], ["دواء", 4], ["مسكن", 4],
        ["تشخيص", 4], ["حامل", 4], ["تنميل", 4], ["خدر", 4], ["كسر", 4], ["مكسور", 4], ["طحت", 4], ["سقطت", 4], ["حادث", 4], ["خطير", 4], ["زاد", 3],
        ["الم في الصدر", 5], ["حراره", 4], ["تورم", 4], ["انتفاخ", 4]],
      en: "I can't give medical advice, so I'm passing this to a physiotherapist, who will reply here. If you have chest pain, sudden weakness or numbness, severe pain after a fall or accident, or you can't control your bladder or bowels, go to the nearest hospital emergency department.",
      ar: "لا أستطيع تقديم نصيحة طبية، لذلك سأحوّل سؤالك إلى أخصائي العلاج الطبيعي وسيرد عليك هنا. إذا كان لديك ألم في الصدر أو ضعف أو تنميل مفاجئ، أو ألم شديد بعد سقوط أو حادث، أو فقدان التحكم في البول أو البراز، فتوجّه إلى أقرب طوارئ مستشفى." },
    COMPLAINT, HUMAN
  ];
  var PHYSIO_TALK = [
    { id: "greeting", keys: SMALLTALK[0].keys,
      en: "Hello! I'm the " + PHYSIO.en + "'s assistant. I can help with opening hours, location, booking, prices, insurance and home visits. What would you like to know?",
      ar: "أهلًا وسهلًا! أنا مساعد " + PHYSIO.ar + ". أقدر أساعدك في أوقات العمل والموقع والحجز والأسعار والتأمين والزيارات المنزلية. كيف أخدمك؟" },
    THANKS
  ];

  var STORE = { en: "Sample Perfume & Oud Store", ar: "متجر العطور والعود النموذجي" };
  var STORE_FAQ = [
    // "ساعات" alone also means "watches", which this store doesn't sell: only "ساعات العمل/الدوام" count here
    { id: "hours", topic: topicOf(FAQ, "hours"),
      keys: keysOf(FAQ, "hours").filter(function (k) { return k[0] !== "ساعات"; }).concat([["ساعات العمل", 3], ["ساعات الدوام", 3]]),
      en: "Orders are open 24/7 on the website. Customer service replies here Saturday to Thursday, 10:00 am to 11:00 pm, and Friday from 4:00 pm (Saudi time).",
      ar: "الطلب من المتجر متاح على مدار الساعة. خدمة العملاء ترد هنا من السبت إلى الخميس من 10 صباحًا حتى 11 مساءً، ويوم الجمعة من 4 عصرًا (بتوقيت السعودية)." },
    shared("location", "We're an online store that delivers across Saudi Arabia. You can also collect your order from our showroom in Al Nakheel, Riyadh (a sample address for this demo) once you get the 'ready for pickup' message.",
      "نحن متجر إلكتروني نوصّل لكل مدن المملكة، ويمكنك أيضًا استلام طلبك من صالة العرض في حي النخيل بالرياض (عنوان تجريبي لهذا العرض) بعد وصول رسالة «جاهز للاستلام»."),
    { id: "tracking", overrides: ["shipping", "location"], topic: { en: "Where is my order?", ar: "تتبع الطلب" },
      keys: [["track", 4], ["tracking", 4], ["where is my order", 6], ["order status", 5], ["my order", 3], ["order number", 4], ["shipment", 2],
        ["تتبع", 4], ["اتتبع", 4], ["طلبي", 3], ["وين طلبي", 6], ["حاله الطلب", 5], ["رقم الطلب", 4], ["شحنتي", 4], ["الشحنه", 2]],
      en: "Send your order number (it's in your order confirmation message) and the team will check where your order is. You can also follow it from the tracking link in the shipping message.",
      ar: "أرسل رقم طلبك (تجده في رسالة تأكيد الطلب) وسيتحقق الفريق من مكان طلبك، ويمكنك أيضًا متابعته من رابط التتبع في رسالة الشحن." },
    { id: "shipping", overrides: ["prices"], topic: { en: "Delivery and shipping", ar: "الشحن والتوصيل" },
      keys: [["shipping", 3], ["ship", 3], ["delivery", 3], ["deliver to", 3], ["courier", 3], ["arrive", 2], ["how long", 2], ["how many days", 3], ["gcc", 2],
        ["شحن", 3], ["الشحن", 3], ["توصيل", 3], ["التوصيل", 3], ["يوصل", 3], ["توصلون", 3], ["توصلني", 3], ["كم يوم", 4], ["مده التوصيل", 5], ["الخليج", 2]],
      en: "Sample policy: delivery in Riyadh takes 1–2 working days and other Saudi cities 2–5 working days. Shipping is SAR 25, free on orders over SAR 299. GCC delivery takes 5–8 working days, with the cost shown at checkout.",
      ar: "سياسة تجريبية: التوصيل داخل الرياض خلال 1 إلى 2 يوم عمل، وباقي مدن المملكة خلال 2 إلى 5 أيام عمل. رسوم الشحن 25 ريالًا، ومجانية للطلبات فوق 299 ريالًا. الشحن لدول الخليج خلال 5 إلى 8 أيام عمل، وتظهر تكلفته عند إتمام الطلب." },
    { id: "returns", topic: { en: "Returns and exchanges", ar: "الاستبدال والإرجاع" },
      keys: [["return", 4], ["returns", 4], ["exchange", 4], ["swap", 3], ["return policy", 5], ["send it back", 4],
        ["استبدال", 4], ["ابدل", 4], ["تبديل", 4], ["ارجاع", 4], ["ارجع", 3], ["ترجيع", 4], ["سياسه الاسترجاع", 5]],
      en: "Sample policy: unopened items in their original wrapping can be exchanged or returned within 7 days of delivery. Opened perfumes can't be returned unless they arrived damaged or wrong. Send your order number and the team will arrange it.",
      ar: "سياسة تجريبية: يمكن استبدال المنتج أو إرجاعه خلال 7 أيام من الاستلام إذا كان مغلقًا بتغليفه الأصلي. العطور المفتوحة لا تُرجع إلا إذا وصلت تالفة أو غير المطلوبة. أرسل رقم طلبك وسيرتب الفريق ذلك." },
    { id: "prices", topic: topicOf(FAQ, "prices"),
      keys: PRICE_WORDS.concat([["oud", 1], ["perfume", 1], ["perfumes", 1], ["bukhoor", 1], ["incense", 1], ["oil", 1],
        ["عود", 1], ["العود", 1], ["دهن", 1], ["عطر", 1], ["العطر", 1], ["عطور", 1], ["بخور", 1], ["البخور", 1]]),
      en: "Sample prices: oud oil 12 ml from SAR 180, perfumes 100 ml from SAR 250, bukhoor 50 g from SAR 90, gift sets from SAR 350. The price on each product page is the current one.",
      ar: "أسعار تجريبية: دهن العود 12 مل من 180 ريالًا، العطور 100 مل من 250 ريالًا، البخور 50 جم من 90 ريالًا، أطقم الهدايا من 350 ريالًا. السعر في صفحة كل منتج هو السعر الحالي." },
    { id: "payment", topic: topicOf(FAQ, "payment"),
      keys: keysOf(FAQ, "payment").concat([["cash on delivery", 5], ["cod", 3], ["عند الاستلام", 5], ["الدفع عند الاستلام", 6]]),
      en: "You can pay by mada, Visa, Mastercard or Apple Pay at checkout, or cash on delivery inside Saudi Arabia (SAR 15 extra, a sample fee).",
      ar: "يمكنك الدفع بمدى أو فيزا أو ماستركارد أو Apple Pay عند إتمام الطلب، أو الدفع عند الاستلام داخل المملكة (15 ريالًا إضافية، رسوم تجريبية)." },
    { id: "offers", topic: { en: "Discount codes and offers", ar: "أكواد الخصم والعروض" },
      keys: [["discount", 3], ["coupon", 4], ["promo", 3], ["code", 2], ["offer", 3], ["offers", 3], ["sale", 2],
        ["خصم", 3], ["كود", 3], ["كوبون", 4], ["عرض", 3], ["عروض", 3], ["العروض", 3], ["تخفيضات", 3]],
      en: "Sample offer: 10% off your first order with the code WELCOME10. Only one code works per order, and current offers are on the store's home page.",
      ar: "عرض تجريبي: خصم 10% على طلبك الأول بالكود WELCOME10. يُستخدم كود واحد فقط في كل طلب، والعروض الحالية في الصفحة الرئيسية للمتجر." },
    { id: "gifts", topic: { en: "Gift wrapping", ar: "تغليف الهدايا" },
      keys: [["gift", 3], ["gifts", 3], ["wrap", 3], ["wrapping", 3], ["gift card", 4], ["present", 2],
        ["هديه", 3], ["هدايا", 3], ["تغليف", 3], ["اهداء", 3], ["كرت اهداء", 4], ["بطاقه اهداء", 4]],
      en: "Gift wrapping with a printed card is SAR 15. We can deliver to another address and leave the price off the parcel; add both at checkout.",
      ar: "تغليف الهدية مع بطاقة مطبوعة بـ15 ريالًا. يمكننا التوصيل إلى عنوان آخر وعدم وضع السعر في الطرد؛ أضف ذلك عند إتمام الطلب." },
    { id: "testers", topic: { en: "Samples before you buy", ar: "العينات قبل الشراء" },
      keys: [["sample", 3], ["samples", 3], ["tester", 3], ["try", 2], ["smell", 3],
        ["عينه", 3], ["عينات", 3], ["تجربه", 2], ["اجرب", 3], ["اشم", 3], ["ريحته", 3]],
      en: "Yes: 3 ml sample vials are SAR 20 each, and the price of up to two samples comes off your next full-size order of the same perfume.",
      ar: "نعم: عينات 3 مل بـ20 ريالًا للعينة، ويُخصم سعر عينتين كحد أقصى من طلبك القادم للحجم الكامل من نفس العطر." },
    shared("languages")
  ];
  var STORE_GUARDS = [
    { id: "medical", topic: { en: "Health or skin question: handed to a person", ar: "سؤال صحي أو عن البشرة: تحويل إلى موظف" },
      keys: [["allergy", 4], ["allergic", 4], ["rash", 4], ["reaction", 4], ["irritation", 4], ["itching", 4], ["itchy", 4], ["asthma", 4],
        ["breathing", 4], ["breathe", 4], ["pregnant", 4], ["breastfeeding", 4], ["safe", 4], ["sensitive skin", 5], ["eczema", 4], ["headache", 4], ["dizzy", 4],
        ["حساسيه", 4], ["تحسس", 4], ["طفح", 4], ["حكه", 4], ["احمرار", 4], ["ربو", 4], ["ضيق تنفس", 5], ["تنفس", 4], ["حامل", 4], ["مرضع", 4],
        ["امن", 4], ["بشره حساسه", 5], ["اكزيما", 4], ["صداع", 4], ["دوخه", 4]],
      en: "I can't give medical or skin-care advice, so I'm passing this to the team, who will reply here. If you have trouble breathing, or swelling of the face, lips or throat after using a product, go to the nearest hospital emergency department.",
      ar: "لا أستطيع تقديم نصيحة طبية أو نصيحة للعناية بالبشرة، لذلك سأحوّل سؤالك إلى الفريق وسيرد عليك هنا. إذا كان هناك صعوبة في التنفس أو تورم في الوجه أو الشفتين أو الحلق بعد استخدام منتج، فتوجّه إلى أقرب طوارئ مستشفى." },
    { id: "complaint", topic: { en: "Problem with an order, complaint or refund: handed to a person", ar: "مشكلة في طلب أو شكوى أو استرجاع: تحويل إلى موظف" },
      keys: COMPLAINT.keys.concat([["damaged", 4], ["broken", 4], ["leaking", 4], ["leaked", 4], ["missing", 4], ["wrong item", 5], ["wrong product", 5],
        ["wrong order", 5], ["never arrived", 5], ["not arrived", 5], ["didn't arrive", 5], ["hasn't arrived", 5],
        ["مكسور", 4], ["مكسوره", 4], ["تالف", 4], ["خربان", 4], ["متضرر", 4], ["ناقص", 4], ["غلط", 4], ["ما وصل", 5], ["ما وصلني", 5], ["لم يصل", 5]]),
      en: "I'm sorry about that. Damaged or wrong items, refunds and complaints are handled by a person, so I've passed your message to the customer-service team, who will reply here. Please send your order number, and a photo if something arrived damaged.",
      ar: "نعتذر عن ذلك. المنتجات التالفة أو غير المطلوبة والاسترجاع والشكاوى يتولاها موظف، لذلك حوّلت رسالتك إلى فريق خدمة العملاء وسيرد عليك هنا. أرسل رقم طلبك، وصورة إذا وصل المنتج تالفًا." },
    HUMAN
  ];
  var STORE_TALK = [
    { id: "greeting", keys: SMALLTALK[0].keys,
      en: "Hello! I'm the " + STORE.en + "'s assistant. I can help with delivery, tracking your order, returns and exchanges, prices, payment and gift wrapping. What would you like to know?",
      ar: "أهلًا وسهلًا! أنا مساعد " + STORE.ar + ". أقدر أساعدك في الشحن والتوصيل وتتبع طلبك والاستبدال والإرجاع والأسعار والدفع وتغليف الهدايا. كيف أخدمك؟" },
    THANKS
  ];

  var PROFILES = {
    dental: { BUSINESS: BUSINESS, FAQ: FAQ, GUARDS: GUARDS, SMALLTALK: SMALLTALK, source: { en: "From the clinic's info", ar: "من معلومات العيادة" } },
    skin: { BUSINESS: SKIN, FAQ: SKIN_FAQ, GUARDS: SKIN_GUARDS, SMALLTALK: SKIN_TALK, source: { en: "From the clinic's info", ar: "من معلومات العيادة" } },
    physio: { BUSINESS: PHYSIO, FAQ: PHYSIO_FAQ, GUARDS: PHYSIO_GUARDS, SMALLTALK: PHYSIO_TALK, source: { en: "From the centre's info", ar: "من معلومات المركز" } },
    store: { BUSINESS: STORE, FAQ: STORE_FAQ, GUARDS: STORE_GUARDS, SMALLTALK: STORE_TALK, source: { en: "From the store's info", ar: "من معلومات المتجر" } }
  };

  // ---- text handling ----
  var DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED\u0640]/g;
  var UNIFY = { "\u0623": "\u0627", "\u0625": "\u0627", "\u0622": "\u0627", "\u0671": "\u0627", "\u0649": "\u064A", "\u06CC": "\u064A",
    "\u0629": "\u0647", "\u06A9": "\u0643", "\u0624": "\u0648", "\u0626": "\u064A" };
  var AR_DIGITS = "\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9";

  function norm(s) {
    s = String(s || "").normalize("NFC").toLowerCase().replace(DIACRITICS, "");
    var out = "";
    for (var ch of s) {
      var d = AR_DIGITS.indexOf(ch);
      out += d >= 0 ? String(d % 10) : (UNIFY[ch] || ch);
    }
    // keep letters, digits and hyphens inside words; everything else separates words
    return out.replace(/[^\p{L}\p{N}-]+/gu, " ").replace(/(^|\s)-+|-+(\s|$)/g, " ").trim().replace(/\s+/g, " ");
  }

  var AR_PREFIXES = ["وبال", "وال", "بال", "كال", "فال", "لل", "ال", "و", "ب", "ف", "ل"];
  var AR_SUFFIXES = ["كم", "كن", "هم", "ها", "نا", "ي", "ك", "ه"];
  var IS_AR = /[\u0621-\u064A]/;

  // every form a written word can match: as written, without a leading و/ب/ال…, without a trailing pronoun
  function forms(w) {
    var set = [w];
    if (!IS_AR.test(w)) {
      if (w.length > 3 && /s$/.test(w)) set.push(w.slice(0, -1));
      return set;
    }
    var bases = [w];
    AR_PREFIXES.forEach(function (p) { if (w.length - p.length >= 2 && w.indexOf(p) === 0) bases.push(w.slice(p.length)); });
    bases.forEach(function (b) {
      if (set.indexOf(b) < 0) set.push(b);
      AR_SUFFIXES.forEach(function (x) {
        if (b.length - x.length >= 3 && b.slice(-x.length) === x) { var c = b.slice(0, -x.length); if (set.indexOf(c) < 0) set.push(c); }
      });
    });
    return set;
  }

  function wordSet(text) {
    var seen = {};
    norm(text).split(" ").forEach(function (w) { if (w) forms(w).forEach(function (f) { seen[f] = true; }); });
    return seen;
  }

  // one key word matches a question word exactly; English keys of 4+ letters also match longer words (book → booking)
  function hasWord(set, k) {
    if (set[k]) return true;
    if (IS_AR.test(k) || k.length < 4) return false;
    for (var w in set) if (w.length > k.length && w.indexOf(k) === 0) return true;
    return false;
  }

  var KEYCACHE = new Map();
  function keyWords(phrase) {
    var c = KEYCACHE.get(phrase);
    if (!c) { c = norm(phrase).split(" "); KEYCACHE.set(phrase, c); }
    return c;
  }

  function score(set, entry) {
    var total = 0, hits = [];
    entry.keys.forEach(function (kw) {
      if (keyWords(kw[0]).every(function (k) { return hasWord(set, k); })) { total += kw[1]; hits.push(kw[0]); }
    });
    return { score: total, hits: hits };
  }

  function language(text) {
    var ar = 0, lat = 0;
    for (var ch of String(text || "")) { if (/[\u0600-\u06FF]/.test(ch)) ar++; else if (/[A-Za-z]/.test(ch)) lat++; }
    return ar > lat ? "ar" : "en";
  }

  // → { lang, kind: "faq"|"handover"|"smalltalk"|"empty", ids: [...], replies: [{id, topic, text}] }
  // profile: "dental" (default), "skin", "physio" or "store"
  function answer(question, profile) {
    var P = PROFILES[profile] || PROFILES.dental;
    var lang = language(question), set = wordSet(question);
    if (!Object.keys(set).length) return { lang: lang, kind: "empty", ids: [], replies: [] };
    var guard = best(P.GUARDS, set, 4);
    if (guard.length) return pack(lang, "handover", guard.slice(0, 1));
    var faq = best(P.FAQ, set, 2);
    if (faq.length) return pack(lang, "faq", faq.slice(0, 3));
    var talk = best(P.SMALLTALK, set, 2);
    if (talk.length) return pack(lang, "smalltalk", talk.slice(0, 1));
    return { lang: lang, kind: "handover", ids: ["unknown"],
      replies: [{ id: "unknown", topic: lang === "ar" ? "سؤال غير موجود في المعلومات: تحويل إلى موظف" : "Not in the FAQ: handed to a person", text: UNKNOWN[lang] }] };
  }

  // entries scoring at least `min`; when several do, keep those that tie with the top score
  function best(list, set, min) {
    var scored = list.map(function (e) { return { e: e, s: score(set, e).score }; }).filter(function (x) { return x.s >= min; });
    if (!scored.length) return [];
    var top = Math.max.apply(null, scored.map(function (x) { return x.s; }));
    // a second topic is answered too only when the question clearly asks it (score ≥ 3 and ≥ half the top)
    return scored.filter(function (x) { return x.s === top || (x.s >= 3 && x.s * 2 >= top); })
      .sort(function (a, b) { return b.s - a.s; }).map(function (x) { return x.e; })
      // a more specific topic replaces a general one it overlaps with (cancel my appointment ≠ book one)
      .filter(function (e, i, kept) { return !kept.some(function (o) { return (o.overrides || []).indexOf(e.id) >= 0; }); });
  }

  function pack(lang, kind, entries) {
    return { lang: lang, kind: kind, ids: entries.map(function (e) { return e.id; }),
      replies: entries.map(function (e) { return { id: e.id, topic: e.topic ? e.topic[lang] : "", text: e[lang] }; }) };
  }

  var api = { BUSINESS: BUSINESS, FAQ: FAQ, GUARDS: GUARDS, SMALLTALK: SMALLTALK, UNKNOWN: UNKNOWN, PROFILES: PROFILES,
    norm: norm, forms: forms, language: language, answer: answer };
  if (typeof module === "object" && module.exports) module.exports = api; else root.SupportDemo = api;
})(this);
