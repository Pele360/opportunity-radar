// Demo clinic profile. Everything here is fictional sample data: a real clinic edits this
// file (or loads its own JSON via CLINIC_CONFIG) and the agent answers from it.
// The agent never invents facts outside this profile; anything else goes to a human.

const fs = require('fs');

const DEFAULT_CLINIC = {
  name: { en: 'Nakheel Family Clinic', ar: 'عيادة النخيل للعائلة' },
  timezoneOffsetMinutes: 180, // Riyadh, UTC+3, no daylight saving
  // 0 = Sunday ... 6 = Saturday
  hours: {
    0: [9, 21], 1: [9, 21], 2: [9, 21], 3: [9, 21], 4: [9, 21], 5: null, 6: [9, 21],
  },
  slotMinutes: 30,
  address: {
    en: 'King Fahd Road, Al Olaya, Riyadh (demo address)',
    ar: 'طريق الملك فهد، حي العليا، الرياض (عنوان تجريبي)',
  },
  services: [
    {
      id: 'general', price: 150, fallback: true,
      en: 'general consultation', ar: 'كشف عام',
      keywords: ['general', 'doctor', 'checkup', 'check up', 'consultation', 'كشف', 'دكتور', 'طبيب', 'عام', 'استشاره'],
    },
    {
      id: 'dental', price: 200,
      en: 'dental check-up', ar: 'كشف أسنان',
      keywords: ['dental', 'dentist', 'teeth', 'tooth', 'اسنان', 'سن', 'ضرس'],
    },
    {
      id: 'pediatrics', price: 180,
      en: 'children\'s consultation', ar: 'كشف أطفال',
      keywords: ['child', 'children', 'kid', 'baby', 'pediatric', 'paediatric', 'اطفال', 'طفل', 'ولدي', 'بنتي', 'رضيع'],
    },
    {
      id: 'derma', price: 250,
      en: 'dermatology consultation', ar: 'كشف جلدية',
      keywords: ['skin', 'derma', 'dermatology', 'rash', 'جلد', 'جلديه', 'بشره', 'حبوب'],
    },
  ],
  insurance: { en: 'Bupa, Tawuniya and MedGulf (demo list)', ar: 'بوبا والتعاونية وميدغلف (قائمة تجريبية)' },
  emergencyNumber: '997',
  // Extra facts the optional LLM may use for open questions (demo data).
  extraFacts: ['Parking: free parking behind the building (demo)', 'Languages spoken by doctors: Arabic and English (demo)'],
  currency: { en: 'riyals', ar: 'ريال' },
};

function loadClinic(path = process.env.CLINIC_CONFIG) {
  if (!path) return DEFAULT_CLINIC;
  const custom = JSON.parse(fs.readFileSync(path, 'utf8'));
  return { ...DEFAULT_CLINIC, ...custom };
}

module.exports = { DEFAULT_CLINIC, loadClinic };
