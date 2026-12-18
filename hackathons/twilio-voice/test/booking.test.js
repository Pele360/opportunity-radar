const test = require('node:test');
const assert = require('node:assert/strict');
const { parseDay, parseTime, fmtTime } = require('../src/booking');
const { NOW, now, Book, DEFAULT_CLINIC } = require('./helpers');

const R = 180;

test('parses relative and named days in both languages', () => {
  assert.equal(parseDay('tomorrow please', NOW, R), '2027-01-11');
  assert.equal(parseDay('بكرة', NOW, R), '2027-01-11');
  assert.equal(parseDay('بعد بكرة', NOW, R), '2027-01-12');
  assert.equal(parseDay('يوم الخميس', NOW, R), '2027-01-14');
  assert.equal(parseDay('on Friday', NOW, R), '2027-01-15');
  assert.equal(parseDay('Sunday', NOW, R), '2027-01-17', 'same weekday means next week');
  assert.equal(parseDay('اليوم', NOW, R), '2027-01-10');
});

test('the number "two" in Arabic is not Monday', () => {
  assert.equal(parseDay('الساعه اثنين', NOW, R), null);
  assert.equal(parseDay('يوم الاثنين', NOW, R), '2027-01-11');
});

test('parses times, reading bare 1-8 as afternoon', () => {
  assert.equal(parseTime('4 pm'), 16 * 60);
  assert.equal(parseTime('at 4'), 16 * 60);
  assert.equal(parseTime('الساعة ٤ العصر'), 16 * 60);
  assert.equal(parseTime('10:30 am'), 10 * 60 + 30);
  assert.equal(parseTime('الساعه عشر الصباح'), 10 * 60);
  assert.equal(parseTime('الساعه اربع ونص'), 16 * 60 + 30);
  assert.equal(parseTime('no time here'), null);
  assert.equal(fmtTime(16 * 60 + 30, 'en'), '4:30 PM');
  assert.equal(fmtTime(18 * 60, 'ar'), '6 مساءً');
});

test('free slots skip the past, closed days and taken slots', () => {
  const book = new Book(DEFAULT_CLINIC, { file: null, now });
  const today = book.freeSlots('2027-01-10');
  assert.ok(today[0] > 10 * 60, 'nothing before now + 15 min');
  assert.deepEqual(book.freeSlots('2027-01-15'), [], 'Friday closed');
  assert.equal(book.nextOpenDay('2027-01-15'), '2027-01-16');
  const r = book.book({ date: '2027-01-11', minutes: 960, serviceId: 'dental', name: 'Sara', phone: '+1', lang: 'en' });
  assert.equal(r.ok, true);
  assert.equal(book.book({ date: '2027-01-11', minutes: 960, serviceId: 'dental', name: 'Ali', lang: 'en' }).ok, false);
  assert.deepEqual(book.nearestSlots('2027-01-11', 960), [930, 990]);
});
