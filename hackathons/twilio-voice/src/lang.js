// Language helpers: detect Arabic vs English and normalise Arabic speech-to-text output
// so simple keyword matching works on Gulf/MSA phrasing.

const ARABIC_CHARS = /[\u0600-\u06FF]/g;
const LATIN_CHARS = /[A-Za-z]/g;

function detectLang(text, fallback = 'en') {
  if (!text) return fallback;
  const ar = (text.match(ARABIC_CHARS) || []).length;
  const en = (text.match(LATIN_CHARS) || []).length;
  if (ar === 0 && en === 0) return fallback;
  return ar >= en ? 'ar' : 'en';
}

// Arabic-Indic (٠-٩) and Eastern Arabic-Indic (۰-۹) digits to ASCII.
function toAsciiDigits(text) {
  return String(text)
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
}

function normalizeArabic(text) {
  return toAsciiDigits(text)
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '') // tashkeel + tatweel
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة(?=\s|$)/g, 'ه')
    .replace(/[؟?!.,،؛]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalize(text) {
  return normalizeArabic(String(text || '')).toLowerCase();
}

module.exports = { detectLang, toAsciiDigits, normalizeArabic, normalize };
