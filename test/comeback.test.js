import test from 'node:test';
import assert from 'node:assert/strict';
process.env.SITE_URL = 'https://join.example.com';
const { slots, skipAddress, tooHigh, letterHtml, LETTERS, comebackFrom } = await import('../src/comeback.js');

test('300 sends spread over the day from 8am to 6pm Lagos', () => {
  const t = slots(300, new Date('2026-12-29T05:00:00Z'), 60, 8, 18);
  assert.equal(t.length, 300);
  assert.equal(t[0].toISOString(), '2026-12-29T07:00:00.000Z');
  assert.ok(t[299] < new Date('2026-12-29T17:00:00Z'));
  assert.equal(slots(10, new Date('2026-12-29T16:45:00Z'), 60).length, 0, 'not in the last half hour');
  assert.equal(slots(10, new Date('2026-12-29T12:00:00Z'), 60)[0].toISOString(), '2026-12-29T12:00:00.000Z', 'starts now when mid-day');
});
test('role and throwaway addresses are left out', () => {
  assert.ok(skipAddress('info@church.org')); assert.ok(skipAddress('x@mailinator.com'));
  assert.ok(!skipAddress('pastor.john@gmail.com'));
});
test('pauses on bounces or complaints, only after enough sends', () => {
  assert.equal(tooHigh({ written: 50, bounced: 20, complaints: 0 }), '');
  assert.match(tooHigh({ written: 200, bounced: 11, complaints: 0 }), /Bounces/);
  assert.match(tooHigh({ written: 1000, bounced: 0, complaints: 4 }), /Spam/);
  assert.equal(tooHigh({ written: 1000, bounced: 40, complaints: 2 }), '');
});
test('letters: personal, one download button, house rules', () => {
  for (const L of LETTERS) {
    const h = letterHtml(L, 'tok'); assert.match(h, /facebook.com\/theschoolofthelocalchurch/);
    assert.equal((h.match(/\/calendar\/tok/g) || []).length, 1);
    assert.ok(h.startsWith('Beloved {{FirstName}},'));
    assert.doesNotMatch(L.body + L.subject + L.preheader, /—|selar|price|buy|bundle/i);
    assert.doesNotMatch(L.body, /\bchurch\b|\bpastor\b/, 'Church and Pastor are capitalised');
  }
});
test('separate sending address on the news. subdomain', () => {
  assert.equal(comebackFrom({ FROM: 'Kevin <hello@kevinashwe.com>' }), '"Kevin Ashwe" <kevin@news.kevinashwe.com>');
  assert.equal(comebackFrom({ FROM: 'hello@kevinashwe.com', COMEBACK_FROM: 'a@b.com' }), 'a@b.com');
});
test('first email: introduction, the 2026 book, reply with CALENDAR', async () => {
  const { earlyLine } = await import('../src/comeback.js');
  const h = letterHtml(LETTERS[0], 't', 'https://join.example.com', new Date('2026-12-29T09:00:00Z'));
  assert.match(h, /My name is Kevin Ashwe, the founder of The School of the Local Church/);
  assert.match(h, /Early this year, 2026, I sent you the book How to Prepare Yourself and Your Church for a New Year/);
  assert.match(h, /another material to prepare you for 2027/);
  assert.match(h, /reply to this email with the word <b>CALENDAR<\/b>/);
  assert.doesNotMatch(h, /{{(EARLY|REPLY_LINE)}}/);
  assert.equal(earlyLine(new Date('2027-01-05T09:00:00Z')), 'Early in 2026,');
});
test('the 2026 book line includes what Pastors said', () => assert.match(LETTERS[0].body, /Many Pastors told me it helped them start the year with clarity\./));
