// Writes docs/ramadan-activity-pack/index.html (English) and fr/, de/, nl/, ar/ from the texts below.
//   node tools/ramadan-pack/build.mjs            write
//   node tools/ramadan-pack/build.mjs --check    fail if a page is stale (CI)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
const DOCS = new URL("../../docs/ramadan-activity-pack/", import.meta.url), SITE = "https://pele360.github.io/opportunity-radar/ramadan-activity-pack/";
const C = createRequire(import.meta.url)("../../docs/ramadan-activity-pack/content.js");
const T = {
  en: { lang: "English", sample: "Maryam", title: "Ramadan Activity Pack with Your Child’s Name (Printable, 2027)", desc: "Make a printable 30-day Ramadan activity pack with your child’s name and age: word searches, mazes, patterns to colour and a good deed a day. Print the first 3 days free.",
    h1: "A Ramadan activity pack with your child’s name on it", sub: "Thirty days of puzzles, patterns to colour and good deeds, made for their age. Print the first 3 days free.",
    name: "Child’s name", age: "Age", years: "years", paper: "Paper size", a4: "A4", letter: "US Letter", print: "Print the free pages", privacy: "The name stays on this device. It is never sent to us.", again: "Make different puzzles", share: "Share with another family", copied: "Link copied",
    fullH: "Get all 30 days", list: ["A new puzzle or pattern for every day of Ramadan", "A certificate with your child’s name, and the answers for grown-ups", "Make a pack for each child in your home, in 5 languages, as often as you like"], off: "The full pack isn’t on sale yet. The first 3 days are free to print now.", buy: "Get the full pack", once: "One payment. No subscription.", have: "Already bought? Enter your licence key", keyPh: "Licence key from your receipt", unlock: "Unlock", owned: "The full pack is unlocked on this device.", printAll: "Print all 30 days",
    gal: "Every page of the pack", galSub: "Each pack is made fresh, so brothers and sisters get different puzzles.", badKey: "That key wasn’t recognised. Copy it exactly from your receipt.", checking: "Checking the key…",
    faq: [["How do I print it?", "Press the print button. To keep a copy, choose “Save as PDF” as the printer. The pages are black lines on white, so they use little ink."], ["Which ages is it for?", "4–6: counting, picture sudoku and short words. 7–9: bigger mazes and number puzzles. 10–12: harder grids, times tables and full sudoku."], ["Does my child need to be fasting?", "No. The daily good deeds are small, kind things any child can do."], ["When does Ramadan 2027 start?", "It is expected around 8 February 2027 and depends on the moon sighting where you live. Pages are numbered Day 1 to Day 30, so they fit whichever day you begin."]], made: "Made in Riyadh by Pele360" },
  fr: { lang: "Français", sample: "Maryam", title: "Cahier d’activités Ramadan avec le prénom de votre enfant (à imprimer, 2027)", desc: "Créez un cahier d’activités Ramadan de 30 jours à imprimer, avec le prénom et l’âge de votre enfant : mots mêlés, labyrinthes, motifs à colorier et une bonne action par jour. Les 3 premiers jours sont gratuits.",
    h1: "Un cahier de Ramadan au prénom de votre enfant", sub: "Trente jours de jeux, de motifs à colorier et de bonnes actions, adaptés à son âge. Imprimez les 3 premiers jours gratuitement.",
    name: "Prénom de l’enfant", age: "Âge", years: "ans", paper: "Format du papier", a4: "A4", letter: "US Letter", print: "Imprimer les pages gratuites", privacy: "Le prénom reste sur cet appareil. Il ne nous est jamais envoyé.", again: "Créer d’autres jeux", share: "Partager avec une autre famille", copied: "Lien copié",
    fullH: "Obtenez les 30 jours", list: ["Un nouveau jeu ou motif pour chaque jour du Ramadan", "Un diplôme au prénom de votre enfant et les solutions pour les parents", "Un cahier pour chaque enfant de la maison, en 5 langues, autant de fois que vous voulez"], off: "Le cahier complet n’est pas encore en vente. Les 3 premiers jours s’impriment gratuitement dès maintenant.", buy: "Obtenir le cahier complet", once: "Un seul paiement. Sans abonnement.", have: "Déjà acheté ? Saisissez votre clé de licence", keyPh: "Clé de licence de votre reçu", unlock: "Débloquer", owned: "Le cahier complet est débloqué sur cet appareil.", printAll: "Imprimer les 30 jours",
    gal: "Toutes les pages du cahier", galSub: "Chaque cahier est unique : frères et sœurs ont des jeux différents.", badKey: "Cette clé n’a pas été reconnue. Copiez-la exactement depuis votre reçu.", checking: "Vérification de la clé…",
    faq: [["Comment l’imprimer ?", "Appuyez sur le bouton d’impression. Pour garder une copie, choisissez « Enregistrer au format PDF » comme imprimante. Les pages sont en traits noirs sur fond blanc et consomment peu d’encre."], ["Pour quels âges ?", "4–6 ans : compter, sudoku en images et mots courts. 7–9 ans : labyrinthes plus grands et jeux de nombres. 10–12 ans : grilles plus difficiles, tables de multiplication et sudoku complet."], ["Mon enfant doit-il jeûner ?", "Non. Les bonnes actions sont de petits gestes gentils que tout enfant peut faire."], ["Quand commence le Ramadan 2027 ?", "Il est attendu autour du 8 février 2027, selon l’observation de la lune là où vous vivez. Les pages sont numérotées de Jour 1 à Jour 30 et conviennent quel que soit le jour où vous commencez."]], made: "Créé à Riyad par Pele360" },
  de: { lang: "Deutsch", sample: "Maryam", title: "Ramadan-Rätselheft mit dem Namen deines Kindes (zum Ausdrucken, 2027)", desc: "Erstelle ein Ramadan-Heft für 30 Tage zum Ausdrucken, mit Name und Alter deines Kindes: Wortsuche, Labyrinthe, Muster zum Ausmalen und jeden Tag eine gute Tat. Die ersten 3 Tage sind kostenlos.",
    h1: "Ein Ramadan-Heft mit dem Namen deines Kindes", sub: "Dreißig Tage Rätsel, Muster zum Ausmalen und gute Taten, passend zum Alter. Die ersten 3 Tage kannst du kostenlos ausdrucken.",
    name: "Name des Kindes", age: "Alter", years: "Jahre", paper: "Papierformat", a4: "A4", letter: "US Letter", print: "Kostenlose Seiten drucken", privacy: "Der Name bleibt auf diesem Gerät. Er wird nie an uns gesendet.", again: "Andere Rätsel erstellen", share: "Mit einer anderen Familie teilen", copied: "Link kopiert",
    fullH: "Hol dir alle 30 Tage", list: ["Ein neues Rätsel oder Muster für jeden Tag im Ramadan", "Eine Urkunde mit dem Namen deines Kindes und die Lösungen für Erwachsene", "Ein Heft für jedes Kind im Haushalt, in 5 Sprachen, so oft du möchtest"], off: "Das ganze Heft ist noch nicht im Verkauf. Die ersten 3 Tage kannst du jetzt kostenlos drucken.", buy: "Ganzes Heft kaufen", once: "Einmal zahlen. Kein Abo.", have: "Schon gekauft? Gib deinen Lizenzschlüssel ein", keyPh: "Lizenzschlüssel aus deiner Quittung", unlock: "Freischalten", owned: "Das ganze Heft ist auf diesem Gerät freigeschaltet.", printAll: "Alle 30 Tage drucken",
    gal: "Alle Seiten des Hefts", galSub: "Jedes Heft wird neu erstellt, Geschwister bekommen also verschiedene Rätsel.", badKey: "Dieser Schlüssel wurde nicht erkannt. Kopiere ihn genau aus deiner Quittung.", checking: "Schlüssel wird geprüft…",
    faq: [["Wie drucke ich es aus?", "Tippe auf den Druckknopf. Für eine Kopie wähle „Als PDF speichern“ als Drucker. Die Seiten bestehen aus schwarzen Linien auf Weiß und brauchen wenig Tinte."], ["Für welches Alter ist es?", "4–6: Zählen, Bilder-Sudoku und kurze Wörter. 7–9: größere Labyrinthe und Zahlenrätsel. 10–12: schwierigere Gitter, Einmaleins und ganzes Sudoku."], ["Muss mein Kind fasten?", "Nein. Die guten Taten sind kleine, nette Dinge, die jedes Kind tun kann."], ["Wann beginnt der Ramadan 2027?", "Voraussichtlich um den 8. Februar 2027, je nach Mondsichtung an deinem Ort. Die Seiten heißen Tag 1 bis Tag 30 und passen, egal wann ihr beginnt."]], made: "Gemacht in Riad von Pele360" },
  nl: { lang: "Nederlands", sample: "Maryam", title: "Ramadan-doeboek met de naam van je kind (printbaar, 2027)", desc: "Maak een printbaar Ramadan-doeboek voor 30 dagen met de naam en leeftijd van je kind: woordzoekers, doolhoven, patronen om te kleuren en elke dag een goede daad. De eerste 3 dagen zijn gratis.",
    h1: "Een Ramadan-doeboek met de naam van je kind", sub: "Dertig dagen puzzels, patronen om te kleuren en goede daden, passend bij de leeftijd. Print de eerste 3 dagen gratis.",
    name: "Naam van het kind", age: "Leeftijd", years: "jaar", paper: "Papierformaat", a4: "A4", letter: "US Letter", print: "Print de gratis pagina’s", privacy: "De naam blijft op dit apparaat. Hij wordt nooit naar ons gestuurd.", again: "Maak andere puzzels", share: "Deel met een ander gezin", copied: "Link gekopieerd",
    fullH: "Krijg alle 30 dagen", list: ["Een nieuwe puzzel of een nieuw patroon voor elke dag van de Ramadan", "Een diploma met de naam van je kind, en de antwoorden voor volwassenen", "Een doeboek voor elk kind in huis, in 5 talen, zo vaak je wilt"], off: "Het volledige doeboek is nog niet te koop. De eerste 3 dagen kun je nu gratis printen.", buy: "Koop het hele doeboek", once: "Eén betaling. Geen abonnement.", have: "Al gekocht? Vul je licentiesleutel in", keyPh: "Licentiesleutel van je bon", unlock: "Ontgrendel", owned: "Het hele doeboek is op dit apparaat ontgrendeld.", printAll: "Print alle 30 dagen",
    gal: "Alle pagina’s van het doeboek", galSub: "Elk doeboek wordt nieuw gemaakt, dus broers en zussen krijgen andere puzzels.", badKey: "Deze sleutel is niet herkend. Kopieer hem precies van je bon.", checking: "Sleutel controleren…",
    faq: [["Hoe print ik het?", "Druk op de printknop. Wil je een kopie bewaren, kies dan ‘Opslaan als PDF’ als printer. De pagina’s zijn zwarte lijnen op wit en gebruiken weinig inkt."], ["Voor welke leeftijd is het?", "4–6: tellen, plaatjessudoku en korte woorden. 7–9: grotere doolhoven en getallenpuzzels. 10–12: moeilijkere rasters, tafels en volledige sudoku."], ["Moet mijn kind vasten?", "Nee. De goede daden zijn kleine, lieve dingen die elk kind kan doen."], ["Wanneer begint de Ramadan in 2027?", "Naar verwachting rond 8 februari 2027, afhankelijk van de maanwaarneming waar je woont. De pagina’s heten Dag 1 tot en met Dag 30 en passen dus altijd."]], made: "Gemaakt in Riyad door Pele360" },
  ar: { lang: "العربية", sample: "مريم", title: "كتيّب أنشطة رمضان باسم طفلك (للطباعة، 1448 هـ / 2027)", desc: "اصنع كتيّب أنشطة رمضان لثلاثين يومًا باسم طفلك وعمره: كلمات مخفية ومتاهات وزخارف للتلوين وعمل طيب كل يوم. اطبع أول 3 أيام مجانًا.",
    h1: "كتيّب أنشطة رمضان باسم طفلك", sub: "ثلاثون يومًا من الألغاز والزخارف والأعمال الطيبة، بما يناسب عمره. اطبع أول 3 أيام مجانًا.",
    name: "اسم الطفل", age: "العمر", years: "سنوات", paper: "حجم الورق", a4: "A4", letter: "US Letter", print: "اطبع الصفحات المجانية", privacy: "يبقى الاسم على هذا الجهاز ولا يُرسل إلينا أبدًا.", again: "ألغاز مختلفة", share: "شاركه مع عائلة أخرى", copied: "تم نسخ الرابط",
    fullH: "احصل على الأيام الثلاثين كاملة", list: ["لغز أو زخرفة جديدة لكل يوم من رمضان", "شهادة باسم طفلك، والحلول للكبار", "كتيّب لكل طفل في بيتك، بخمس لغات، وبأي عدد تريده"], off: "الكتيّب الكامل غير معروض للبيع بعد. يمكنك الآن طباعة أول 3 أيام مجانًا.", buy: "احصل على الكتيّب الكامل", once: "دفعة واحدة، بلا اشتراك.", have: "اشتريته من قبل؟ أدخل مفتاح الترخيص", keyPh: "مفتاح الترخيص من إيصالك", unlock: "فتح", owned: "الكتيّب الكامل مفتوح على هذا الجهاز.", printAll: "اطبع الأيام الثلاثين",
    gal: "كل صفحات الكتيّب", galSub: "يُصنع كل كتيّب من جديد، فيحصل الإخوة على ألغاز مختلفة.", badKey: "لم نتعرف على هذا المفتاح. انسخه كما هو من إيصالك.", checking: "جارٍ التحقق من المفتاح…",
    faq: [["كيف أطبعه؟", "اضغط زر الطباعة. وللاحتفاظ بنسخة اختر «حفظ بتنسيق PDF» بدل الطابعة. الصفحات خطوط سوداء على ورق أبيض، فلا تستهلك حبرًا كثيرًا."], ["ما الأعمار المناسبة؟", "4–6: العدّ وسودوكو الصور وكلمات قصيرة. 7–9: متاهات أكبر وألغاز أرقام. 10–12: شبكات أصعب وجدول الضرب وسودوكو كامل."], ["هل يجب أن يكون طفلي صائمًا؟", "لا. الأعمال الطيبة أشياء صغيرة ولطيفة يستطيعها كل طفل."], ["متى يبدأ رمضان 2027؟", "من المتوقع أن يبدأ نحو 8 فبراير 2027، بحسب رؤية الهلال في بلدك. الصفحات مرقمة من اليوم 1 إلى اليوم 30، فتناسب أي يوم تبدؤون فيه."]], made: "صُنع في الرياض، Pele360" }
};
const e = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const path = (l) => (l === "en" ? "" : l + "/");
function page(l) {
  const t = T[l], up = l === "en" ? "" : "../", dir = C[l].dir;
  const ui = { sample: t.sample, badKey: t.badKey, checking: t.checking, copied: t.copied, printFree: t.print, printAll: t.printAll };
  return `<!doctype html>
<html lang="${l}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(t.title)}</title>
<meta name="description" content="${e(t.desc)}">
<link rel="canonical" href="${SITE}${path(l)}">
${Object.keys(T).map((k) => `<link rel="alternate" hreflang="${k}" href="${SITE}${path(k)}">`).join("\n")}
<link rel="alternate" hreflang="x-default" href="${SITE}">
<meta property="og:title" content="${e(t.h1)}">
<meta property="og:description" content="${e(t.sub)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${SITE}${path(l)}">
<meta property="og:image" content="${SITE}share.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${up}icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${up}pack.css">
<style id="pageSize">@page{size:A4 portrait;margin:0}</style>
</head>
<body data-paper="a4">
<div class="screen">
<div class="wrap top"><a href="${up}../">Pele360</a><nav aria-label="Language">${Object.keys(T).map((k) => `<a href="${up}${path(k) || "./"}" lang="${k}" hreflang="${k}"${k === l ? ' aria-current="page"' : ""}>${T[k].lang}</a>`).join("")}</nav></div>
<main>
<section class="wrap lead">
<div>
<h1>${e(t.h1)}</h1>
<p>${e(t.sub)}</p>
<form id="form" autocomplete="off">
<div><label for="name">${e(t.name)}</label><input type="text" id="name" maxlength="24" dir="auto" placeholder="${e(t.sample)}"></div>
<fieldset><legend>${e(t.age)}</legend><div class="ages">${[["a", "4–6"], ["b", "7–9"], ["c", "10–12"]].map(([k, v]) => `<label><input type="radio" name="age" id="age-${k}" value="${k}"${k === "b" ? " checked" : ""}><span dir="${dir}">${v}</span></label>`).join("")}</div></fieldset>
<div><label for="paper">${e(t.paper)}</label><select id="paper"><option value="a4">${t.a4}</option><option value="letter">${t.letter}</option></select></div>
<div class="row"><button class="btn" type="submit" id="printBtn">${e(t.print)}</button><button class="link" type="button" id="again">${e(t.again)}</button></div>
<div class="note">${e(t.privacy)}</div>
</form>
</div>
<div id="hero" aria-hidden="true"></div>
</section>
<section class="full"><div class="wrap">
<div><h2>${e(t.fullH)}</h2><ul>${t.list.map((x) => `<li>${e(x)}</li>`).join("")}</ul></div>
<div>
<p id="offsale">${e(t.off)}</p>
<div id="buy" hidden><p class="price" id="price"></p><a class="btn" id="buyLink" href="#" target="_blank" rel="noopener">${e(t.buy)}</a><p class="note">${e(t.once)}</p>
<form id="keyForm"><input type="text" id="key" aria-label="${e(t.have)}" placeholder="${e(t.keyPh)}" autocomplete="off" spellcheck="false" dir="ltr"><button class="btn" type="submit">${e(t.unlock)}</button></form><p id="keyMsg" role="status">${e(t.have)}</p></div>
<div id="owned" hidden><p>${e(t.owned)}</p><button class="btn" type="button" id="printAll">${e(t.printAll)}</button></div>
</div>
</div></section>
<section class="wrap gallery"><h2>${e(t.gal)}</h2><div class="row"><span>${e(t.galSub)}</span><button class="link" type="button" id="share">${e(t.share)}</button></div><div id="pages" aria-hidden="true"></div></section>
<section class="wrap faq">${t.faq.map(([q, a]) => `<h3>${e(q)}</h3><p>${e(a)}</p>`).join("")}</section>
</main>
<footer class="site"><div class="wrap">${e(t.made)} · <a href="mailto:premiumproducts.me@gmail.com">premiumproducts.me@gmail.com</a></div></footer>
</div>
<div id="print"></div>
<script type="application/json" id="ui">${JSON.stringify(ui).replace(/</g, "\\u003c")}</script>
<script src="${up}../assets/pro-core.js"></script><script src="${up}content.js"></script><script src="${up}pack.js"></script><script src="${up}render.js"></script><script src="${up}app.js"></script>
</body>
</html>
`;
}
const shape = JSON.stringify(Object.keys(T.en));
let stale = 0;
for (const l of Object.keys(T)) {
  if (JSON.stringify(Object.keys(T[l])) !== shape || T[l].faq.length !== 4 || T[l].list.length !== 3 || !C[l]) throw new Error("texts differ in " + l);
  const f = new URL(path(l) + "index.html", DOCS), h = page(l);
  if (process.argv.includes("--check")) { if (!existsSync(f) || readFileSync(f, "utf8") !== h) { console.log("stale:", path(l) || "en"); stale++; } }
  else { mkdirSync(new URL(path(l) || ".", DOCS), { recursive: true }); writeFileSync(f, h); }
}
console.log(stale ? "run node tools/ramadan-pack/build.mjs" : Object.keys(T).length + " pages OK");
process.exit(stale ? 1 : 0);
