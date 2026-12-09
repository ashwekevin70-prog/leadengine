import test from 'node:test';
import assert from 'node:assert/strict';
import { FIXES_2026_12 } from '../src/sequence-fixes.js';
test('review fixes: full signature, no dashes, teaching emails go to buyers too', () => {
  for (const f of FIXES_2026_12) {
    assert.ok(f.to.body.endsWith('Blessings,\nKevin Ashwe\nThe School of the Local Church'), f.subject);
    assert.ok(!/[–—]/.test(f.to.body + f.to.subject), f.subject);
    assert.equal(!!f.to.skip_tag, f.to.day >= 12, f.subject);
  }
  assert.deepEqual(FIXES_2026_12.map(f => f.to.day), [3, 5, 8, 12, 18]);
  assert.ok(!FIXES_2026_12.find(f => f.to.day === 18).to.body.includes('biggest church challenge'));
});
import { STEPS_V2 } from '../src/sequence-v2.js';
test('buyer versions: on every bundle email but day 15, no sales link, full signature, no dashes', () => {
  const b = STEPS_V2.filter(s => s.buyer_body);
  assert.deepEqual(b.map(s => s.day), [12, 13, 14, 16, 17, 18]);
  for (const s of b) {
    assert.ok(s.skip_tag, s.day); assert.ok(!s.buyer_body.includes('selar.com'), s.day);
    assert.ok(s.buyer_body.startsWith('Beloved {{FirstName}},') && s.buyer_body.endsWith('Blessings,\nKevin Ashwe\nThe School of the Local Church'), s.day);
    assert.ok(!/[–—]/.test(s.buyer_body + (s.buyer_subject || '')), s.day);
  }
});
