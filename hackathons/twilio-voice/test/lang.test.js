const test = require('node:test');
const assert = require('node:assert/strict');
const { detectLang, toAsciiDigits, normalize } = require('../src/lang');

test('detects Arabic and English', () => {
  assert.equal(detectLang('ابي احجز موعد'), 'ar');
  assert.equal(detectLang('I want to book'), 'en');
  assert.equal(detectLang('123', 'ar'), 'ar');
});

test('converts Arabic-Indic digits and normalises letters', () => {
  assert.equal(toAsciiDigits('الساعة ٤:٣٠'), 'الساعة 4:30');
  assert.equal(normalize('أُريدُ موعداً؟'), 'اريد موعدا');
  assert.equal(normalize('الساعة'), 'الساعه');
});
