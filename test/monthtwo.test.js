import test from 'node:test';
import assert from 'node:assert/strict';
import { MONTH_TWO, NEW_DAYS, MAKE_WAY } from '../src/sequence-v4.js';
import { SIX_ROOTS } from '../src/sequence-v3.js';
const all = [...MONTH_TWO, ...MONTH_TWO.filter(s => s.buyer_body).map(s => ({ subject: s.subject, body: s.buyer_body }))];
test('Month two: 28 letters, daily to day 14, then every 2 days to day 60', () => {
  assert.equal(MONTH_TWO.length, 28);
  const days = [...MONTH_TWO.map(s => s.day), ...NEW_DAYS.map(n => n[1])].sort((a, b) => a - b);
  const want = [...Array.from({ length: 14 }, (_, i) => i + 1), ...Array.from({ length: 23 }, (_, i) => 16 + i * 2)];
  assert.deepEqual(days, want);
});
test('Month two: greeting, signature, no dashes, Church with a capital C, a reply ask', () => {
  for (const e of all) {
    assert.match(e.body, /^Beloved {{FirstName}},\n/, e.subject);
    assert.match(e.body, /\nBlessings,\nKevin Ashwe\nThe School of the Local Church(\n|$)/, e.subject);
    assert.ok(!/[—–]/.test(e.body + e.subject), e.subject);
    assert.ok(!/\{\{SIG\}\}/.test(e.body), e.subject);
    assert.ok(!/\b(your|the|a|our|my|his|their) church\b/.test(e.body.replace(/"[^"]*"/g, '')), e.subject);
  }
  for (const s of MONTH_TWO) assert.match(s.body, /P\.S\./, s.subject);
});
test('Month two: letters that sell have a buyer version without the sales link', () => {
  for (const s of MONTH_TWO.filter(s => /selar\.com/.test(s.body))) {
    assert.equal(s.skip_tag, 'bought-church-structure-bundle', s.subject);
    assert.ok(s.buyer_body && !s.buyer_body.includes('selar.com'), s.subject);
  }
});
test('Month two: moved emails include all six roots, and only old emails make way', () => {
  for (const r of SIX_ROOTS) assert.ok(NEW_DAYS.some(([re]) => re.test(r.subject)), r.subject);
  for (const r of SIX_ROOTS) assert.ok(!MAKE_WAY.some(re => re.test(r.subject)), r.subject);
});
test('Month two: replies only where truly needed, no keyword asks', () => {
  const text = all.map(e => e.body).join('\n');
  assert.ok(!/reply with the word/i.test(text));
  const asks = text.match(/Reply and tell me|reply with (one|your)/gi) || [];
  assert.ok(asks.length <= 2, asks.join(' | '));
});
