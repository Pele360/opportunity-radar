// Words, deeds and labels for the Ramadan activity pack, one block per language. No logic here.
// Rules checked by tools/ramadan-pack/test.mjs: 5 themes x 8 words, 5 messages, 30 deeds, the same keys everywhere.
(function (root) {
  "use strict";
  var C = {};
  C.en = {
    dir: "ltr", title: function (n) { return n + "’s Ramadan"; },
    alphabet: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    themes: [
      ["Ramadan", ["RAMADAN", "MOON", "FASTING", "SUHOOR", "IFTAR", "LANTERN", "FAMILY", "NIGHT"]],
      ["At the iftar table", ["DATES", "WATER", "SOUP", "BREAD", "RICE", "MILK", "HONEY", "FRUIT"]],
      ["At the mosque", ["MOSQUE", "PRAYER", "MINARET", "DOME", "QURAN", "IMAM", "CARPET", "FRIDAY"]],
      ["Being kind", ["SHARE", "HELP", "SMILE", "THANKS", "PATIENCE", "CHARITY", "KIND", "FRIEND"]],
      ["Eid is coming", ["GIFT", "SWEETS", "CLOTHES", "VISIT", "JOY", "PARTY", "CARD", "EID"]]],
    messages: ["BE KIND", "SHARE YOUR FOOD", "SAY THANK YOU", "HELP YOUR FAMILY", "EID MUBARAK"],
    deeds: ["Smile at everyone at home today.", "Help set the table for iftar.", "Say thank you to the person who cooks.", "Give away a toy you no longer use.", "Call or message a grandparent or older relative.", "Make your bed without being asked.", "Share your favourite snack.", "Water a plant or feed the birds.", "Make dua for someone who is ill.", "Read a story to someone younger.", "Put a coin in a charity jar.", "Tidy up five things at home.", "Let someone else go first.", "Draw a card for a neighbour.", "Tell a friend something good about them.", "Learn a new word in another language.", "Help carry the shopping.", "Use only kind words all day.", "Say sorry to someone, or forgive someone.", "Help wash the dishes.", "Name three things you are thankful for.", "Offer someone a glass of water at iftar.", "Be quiet while someone rests or prays.", "Fold some clean clothes.", "Learn a short dua with your family.", "Ask someone about their day, and listen.", "Thank your teacher.", "Choose clothes to give to charity.", "Make a card for Eid.", "Thank Allah for your best memory of this Ramadan."],
    p: { day: "Day", of: "of 30", deed: "Today’s good deed", thankful: "Today I am thankful for", tracker: "My 30 nights", trackerHow: "Colour one moon each night and tick the box when you have done your good deed.",
      ws: "Word search", wsHow: "Find these words in the grid.", maze: "Maze", mazeHow: "Find the way to the mosque.", sudoku: "Sudoku", sudokuHowIcons: "Draw the missing pictures. Each row, column and box has each picture once.", sudokuHow: "Fill in the numbers. Each row, column and box has each number once.",
      pattern: "Colour the pattern", patternHow: "Choose your colours and fill in every shape.", code: "Secret message", codeHow: "Each number stands for a letter. Use the key to read the message.", maths: "Fill the lanterns", mathsHow: "Write the answer in each lantern.", count: "Count them", countHow: "How many can you find of each?",
      answers: "Answers", answersNote: "For grown-ups", cert: "Certificate", certText: "completed 30 days of Ramadan activities and good deeds.", certSign: "Signed with love by", cover: "30 days of puzzles, patterns and good deeds", nights: "nights" }
  };
  C.fr = {
    dir: "ltr", title: function (n) { return (/^[aeiouyàâäéèêëîïôöûü]/i.test(n) ? "Le Ramadan d’" : "Le Ramadan de ") + n; },
    alphabet: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    themes: [
      ["Ramadan", ["RAMADAN", "LUNE", "JEÛNE", "SOUHOUR", "IFTAR", "LANTERNE", "FAMILLE", "NUIT"]],
      ["À la table de l’iftar", ["DATTES", "EAU", "SOUPE", "PAIN", "RIZ", "LAIT", "MIEL", "FRUIT"]],
      ["À la mosquée", ["MOSQUÉE", "PRIÈRE", "MINARET", "DÔME", "CORAN", "IMAM", "TAPIS", "VENDREDI"]],
      ["La gentillesse", ["PARTAGE", "AIDE", "SOURIRE", "MERCI", "PATIENCE", "AUMÔNE", "DOUCEUR", "AMI"]],
      ["Bientôt l’Aïd", ["CADEAU", "BONBONS", "HABITS", "VISITE", "JOIE", "FÊTE", "CARTE", "AÏD"]]],
    messages: ["AIDE TA FAMILLE", "PARTAGE TON REPAS", "DIS MERCI", "FAIS UN SOURIRE", "AÏD MOUBARAK"],
    deeds: ["Souris à toute la maison aujourd’hui.", "Aide à mettre la table pour l’iftar.", "Dis merci à la personne qui cuisine.", "Donne un jouet que tu n’utilises plus.", "Appelle un grand-parent ou une personne âgée de ta famille.", "Fais ton lit sans qu’on te le demande.", "Partage ton goûter préféré.", "Arrose une plante ou nourris les oiseaux.", "Fais une invocation pour une personne malade.", "Lis une histoire à un plus petit que toi.", "Mets une pièce dans la boîte à dons.", "Range cinq choses à la maison.", "Laisse quelqu’un passer avant toi.", "Dessine une carte pour un voisin.", "Dis à un ami ce que tu aimes chez lui.", "Apprends un mot nouveau dans une autre langue.", "Aide à porter les courses.", "N’utilise que des mots gentils toute la journée.", "Demande pardon à quelqu’un, ou pardonne.", "Aide à faire la vaisselle.", "Trouve trois choses pour lesquelles dire merci.", "Offre un verre d’eau à quelqu’un à l’iftar.", "Reste calme quand quelqu’un se repose ou prie.", "Plie du linge propre.", "Apprends une courte invocation en famille.", "Demande à quelqu’un comment va sa journée, et écoute.", "Remercie ton maître ou ta maîtresse.", "Choisis des vêtements à donner.", "Fabrique une carte pour l’Aïd.", "Remercie Allah pour ton plus beau souvenir de ce Ramadan."],
    p: { day: "Jour", of: "sur 30", deed: "La bonne action du jour", thankful: "Aujourd’hui, je dis merci pour", tracker: "Mes 30 nuits", trackerHow: "Colorie une lune chaque soir et coche la case quand tu as fait ta bonne action.",
      ws: "Mots mêlés", wsHow: "Retrouve ces mots dans la grille.", maze: "Labyrinthe", mazeHow: "Trouve le chemin jusqu’à la mosquée.", sudoku: "Sudoku", sudokuHowIcons: "Dessine les images manquantes. Chaque ligne, colonne et carré contient chaque image une seule fois.", sudokuHow: "Complète les nombres. Chaque ligne, colonne et carré contient chaque nombre une seule fois.",
      pattern: "Colorie le motif", patternHow: "Choisis tes couleurs et remplis chaque forme.", code: "Message secret", codeHow: "Chaque nombre remplace une lettre. Sers-toi de la clé pour lire le message.", maths: "Remplis les lanternes", mathsHow: "Écris la réponse dans chaque lanterne.", count: "Compte", countHow: "Combien en vois-tu de chaque sorte ?",
      answers: "Solutions", answersNote: "Pour les parents", cert: "Diplôme", certText: "a terminé 30 jours d’activités et de bonnes actions pendant le Ramadan.", certSign: "Signé avec amour par", cover: "30 jours de jeux, de motifs et de bonnes actions", nights: "nuits" }
  };
  C.de = {
    dir: "ltr", title: function (n) { return n + (/[sxzß]$/i.test(n) ? "’" : "s") + " Ramadan"; },
    alphabet: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    themes: [
      ["Ramadan", ["RAMADAN", "MOND", "FASTEN", "SUHUR", "IFTAR", "LATERNE", "FAMILIE", "NACHT"]],
      ["Am Iftar-Tisch", ["DATTELN", "WASSER", "SUPPE", "BROT", "REIS", "MILCH", "HONIG", "OBST"]],
      ["In der Moschee", ["MOSCHEE", "GEBET", "MINARETT", "KUPPEL", "KORAN", "IMAM", "TEPPICH", "FREITAG"]],
      ["Nett sein", ["TEILEN", "HELFEN", "LACHEN", "DANKE", "GEDULD", "SPENDE", "NETT", "FREUND"]],
      ["Bald ist Eid", ["GESCHENK", "BONBON", "KUCHEN", "BESUCH", "FREUDE", "FEIER", "KARTE", "EID"]]],
    messages: ["SAG DANKE", "TEILE DEIN ESSEN", "SEI GEDULDIG", "HILF DEINER FAMILIE", "EID MUBARAK"],
    deeds: ["Lächle heute alle zu Hause an.", "Hilf beim Tischdecken für das Iftar.", "Sag Danke zu der Person, die kocht.", "Verschenke ein Spielzeug, das du nicht mehr brauchst.", "Ruf deine Großeltern oder ältere Verwandte an.", "Mach dein Bett, ohne dass dich jemand bittet.", "Teile deinen Lieblingssnack.", "Gieße eine Pflanze oder füttere die Vögel.", "Sprich ein Bittgebet für jemanden, der krank ist.", "Lies jemandem, der jünger ist, eine Geschichte vor.", "Wirf eine Münze in die Spendendose.", "Räume fünf Dinge auf.", "Lass jemand anderem den Vortritt.", "Male eine Karte für die Nachbarn.", "Sag einer Freundin oder einem Freund etwas Nettes.", "Lerne ein neues Wort in einer anderen Sprache.", "Hilf, den Einkauf zu tragen.", "Benutze den ganzen Tag nur freundliche Worte.", "Entschuldige dich bei jemandem oder verzeihe jemandem.", "Hilf beim Abwaschen.", "Nenne drei Dinge, für die du dankbar bist.", "Biete jemandem beim Iftar ein Glas Wasser an.", "Sei leise, wenn jemand ruht oder betet.", "Falte saubere Wäsche.", "Lerne mit deiner Familie ein kurzes Bittgebet.", "Frag jemanden, wie der Tag war, und hör zu.", "Bedanke dich bei deiner Lehrerin oder deinem Lehrer.", "Suche Kleidung zum Spenden aus.", "Bastle eine Karte für Eid.", "Danke Allah für deine schönste Erinnerung an diesen Ramadan."],
    p: { day: "Tag", of: "von 30", deed: "Die gute Tat für heute", thankful: "Heute bin ich dankbar für", tracker: "Meine 30 Nächte", trackerHow: "Male jeden Abend einen Mond aus und hake das Kästchen ab, wenn du deine gute Tat geschafft hast.",
      ws: "Wortsuche", wsHow: "Finde diese Wörter im Gitter.", maze: "Labyrinth", mazeHow: "Finde den Weg zur Moschee.", sudoku: "Sudoku", sudokuHowIcons: "Male die fehlenden Bilder. In jeder Reihe, Spalte und jedem Kasten kommt jedes Bild einmal vor.", sudokuHow: "Trage die Zahlen ein. In jeder Reihe, Spalte und jedem Kasten kommt jede Zahl einmal vor.",
      pattern: "Male das Muster aus", patternHow: "Wähle deine Farben und fülle jede Form aus.", code: "Geheime Nachricht", codeHow: "Jede Zahl steht für einen Buchstaben. Lies die Nachricht mit dem Schlüssel.", maths: "Fülle die Laternen", mathsHow: "Schreibe die Lösung in jede Laterne.", count: "Zähle nach", countHow: "Wie viele findest du von jeder Sorte?",
      answers: "Lösungen", answersNote: "Für Erwachsene", cert: "Urkunde", certText: "hat 30 Tage voller Ramadan-Rätsel und guter Taten geschafft.", certSign: "Mit Liebe unterschrieben von", cover: "30 Tage Rätsel, Muster und gute Taten", nights: "Nächte" }
  };
  C.nl = {
    dir: "ltr", title: function (n) { return "De Ramadan van " + n; },
    alphabet: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    themes: [
      ["Ramadan", ["RAMADAN", "MAAN", "VASTEN", "SUHOOR", "IFTAR", "LANTAARN", "FAMILIE", "NACHT"]],
      ["Aan de iftartafel", ["DADELS", "WATER", "SOEP", "BROOD", "RIJST", "MELK", "HONING", "FRUIT"]],
      ["In de moskee", ["MOSKEE", "GEBED", "MINARET", "KOEPEL", "KORAN", "IMAM", "TAPIJT", "VRIJDAG"]],
      ["Lief zijn", ["DELEN", "HELPEN", "LACHEN", "BEDANKT", "GEDULD", "GEVEN", "LIEF", "VRIEND"]],
      ["Bijna Eid", ["CADEAU", "SNOEP", "KLEDING", "BEZOEK", "VREUGDE", "FEEST", "KAART", "EID"]]],
    messages: ["WEES LIEF", "DEEL JE ETEN", "ZEG DANK JE WEL", "HELP JE FAMILIE", "EID MUBARAK"],
    deeds: ["Lach vandaag naar iedereen thuis.", "Help de tafel dekken voor de iftar.", "Zeg dank je wel tegen wie er kookt.", "Geef speelgoed weg dat je niet meer gebruikt.", "Bel je opa, oma of een ouder familielid.", "Maak je bed op zonder dat iemand het vraagt.", "Deel je lievelingssnack.", "Geef een plant water of voer de vogels.", "Doe een smeekbede voor iemand die ziek is.", "Lees een verhaal voor aan iemand die jonger is.", "Doe een munt in de spaarpot voor het goede doel.", "Ruim thuis vijf dingen op.", "Laat iemand anders voorgaan.", "Teken een kaart voor de buren.", "Vertel een vriend of vriendin iets aardigs.", "Leer een nieuw woord in een andere taal.", "Help de boodschappen dragen.", "Gebruik de hele dag alleen lieve woorden.", "Zeg sorry tegen iemand, of vergeef iemand.", "Help met de afwas.", "Noem drie dingen waar je dankbaar voor bent.", "Geef iemand een glas water bij de iftar.", "Wees stil als iemand rust of bidt.", "Vouw schone kleren op.", "Leer een korte smeekbede met je familie.", "Vraag iemand hoe de dag was, en luister.", "Bedank je juf of meester.", "Zoek kleren uit om weg te geven.", "Maak een kaart voor Eid.", "Dank Allah voor je mooiste herinnering aan deze Ramadan."],
    p: { day: "Dag", of: "van 30", deed: "De goede daad van vandaag", thankful: "Vandaag ben ik dankbaar voor", tracker: "Mijn 30 nachten", trackerHow: "Kleur elke avond een maan en vink het vakje aan als je je goede daad hebt gedaan.",
      ws: "Woordzoeker", wsHow: "Zoek deze woorden in het raster.", maze: "Doolhof", mazeHow: "Zoek de weg naar de moskee.", sudoku: "Sudoku", sudokuHowIcons: "Teken de plaatjes die ontbreken. In elke rij, kolom en elk vak staat elk plaatje één keer.", sudokuHow: "Vul de getallen in. In elke rij, kolom en elk vak staat elk getal één keer.",
      pattern: "Kleur het patroon", patternHow: "Kies je kleuren en vul elke vorm in.", code: "Geheime boodschap", codeHow: "Elk getal staat voor een letter. Lees de boodschap met de sleutel.", maths: "Vul de lantaarns", mathsHow: "Schrijf het antwoord in elke lantaarn.", count: "Tel mee", countHow: "Hoeveel vind je er van elke soort?",
      answers: "Antwoorden", answersNote: "Voor volwassenen", cert: "Diploma", certText: "heeft 30 dagen Ramadan-puzzels en goede daden volbracht.", certSign: "Met liefde ondertekend door", cover: "30 dagen puzzels, patronen en goede daden", nights: "nachten" }
  };
  C.ar = {
    dir: "rtl", title: function (n) { return "رمضان " + n; },
    alphabet: "ابتثجحخدذرزسشصضطظعغفقكلمنهوي",
    themes: [
      ["رمضان", ["رمضان", "هلال", "صيام", "سحور", "إفطار", "فانوس", "عائلة", "ليل"]],
      ["على مائدة الإفطار", ["تمر", "ماء", "حساء", "خبز", "أرز", "حليب", "عسل", "فاكهة"]],
      ["في المسجد", ["مسجد", "صلاة", "مئذنة", "قبة", "قرآن", "إمام", "سجادة", "جمعة"]],
      ["اللطف", ["مشاركة", "مساعدة", "ابتسامة", "شكر", "صبر", "صدقة", "لطف", "صديق"]],
      ["اقترب العيد", ["هدية", "حلوى", "ملابس", "زيارة", "فرح", "حفلة", "بطاقة", "عيد"]]],
    messages: ["ابتسامتك صدقة", "الصبر جميل", "شكرا لك", "رمضان كريم", "عيد مبارك"],
    deeds: ["ابتسامة لكل من في البيت اليوم.", "المساعدة في ترتيب مائدة الإفطار.", "كلمة شكر لمن يطبخ.", "التبرع بلعبة لم نعد نستخدمها.", "الاتصال بالجد أو الجدة أو قريب كبير في السن.", "ترتيب السرير دون أن يطلب أحد ذلك.", "مشاركة الحلوى المفضلة مع الآخرين.", "سقي نبتة أو إطعام الطيور.", "الدعاء لشخص مريض.", "قراءة قصة لطفل أصغر.", "وضع قطعة نقود في صندوق الصدقة.", "ترتيب خمسة أشياء في البيت.", "تقديم الآخرين على النفس.", "رسم بطاقة للجيران.", "كلمة طيبة لصديق.", "تعلم كلمة جديدة بلغة أخرى.", "المساعدة في حمل المشتريات.", "كلام لطيف طوال اليوم.", "الاعتذار لشخص أو مسامحته.", "المساعدة في غسل الأطباق.", "ذكر ثلاث نعم نشكر الله عليها.", "تقديم كأس ماء لأحد عند الإفطار.", "الهدوء عندما يستريح أحد أو يصلي.", "طي الملابس النظيفة.", "تعلم دعاء قصير مع العائلة.", "سؤال شخص عن يومه والاستماع إليه.", "كلمة شكر للمعلم أو المعلمة.", "اختيار ملابس للتبرع بها.", "صنع بطاقة للعيد.", "شكر الله على أجمل ذكرى في رمضان هذا العام."],
    p: { day: "اليوم", of: "من 30", deed: "عمل اليوم الطيب", thankful: "اليوم أشكر الله على", tracker: "لياليّ الثلاثون", trackerHow: "لوّن قمرًا كل ليلة، وضع علامة في المربع بعد إنجاز العمل الطيب.",
      ws: "الكلمات المخفية", wsHow: "ابحث عن هذه الكلمات في الشبكة.", maze: "المتاهة", mazeHow: "ابحث عن الطريق إلى المسجد.", sudoku: "سودوكو", sudokuHowIcons: "ارسم الصور الناقصة. تظهر كل صورة مرة واحدة في كل صف وعمود ومربع.", sudokuHow: "أكمل الأرقام. يظهر كل رقم مرة واحدة في كل صف وعمود ومربع.",
      pattern: "لوّن الزخرفة", patternHow: "اختر ألوانك ولوّن كل شكل.", code: "الرسالة السرية", codeHow: "كل رقم يدل على حرف. استخدم المفتاح لقراءة الرسالة.", maths: "املأ الفوانيس", mathsHow: "اكتب الجواب في كل فانوس.", count: "عدّ الصور", countHow: "كم صورة تجد من كل نوع؟",
      answers: "الحلول", answersNote: "للكبار", cert: "شهادة تقدير", certText: "أتمّ ثلاثين يومًا من ألغاز رمضان والأعمال الطيبة.", certSign: "التوقيع بكل حب", cover: "ثلاثون يومًا من الألغاز والزخارف والأعمال الطيبة", nights: "ليلة" }
  };
  if (typeof module === "object" && module.exports) module.exports = C; else root.PACK_CONTENT = C;
})(typeof self !== "undefined" ? self : this);
