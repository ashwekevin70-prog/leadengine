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
