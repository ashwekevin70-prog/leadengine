import test from 'node:test';
import assert from 'node:assert/strict';
import { SIX_ROOTS, WELCOME, FELIX, RETIRE_V2, MOVE_V2 } from '../src/sequence-v3.js';
import { STEPS_V2 } from '../src/sequence-v2.js';
const all = [WELCOME, FELIX, ...SIX_ROOTS, ...SIX_ROOTS.map(s => ({ subject: s.subject, body: s.buyer_body }))];
test('Six Roots: six emails, in order, two to three days apart', () => {
  assert.equal(SIX_ROOTS.length, 6);
  assert.deepEqual(SIX_ROOTS.map(s => s.day), [2, 5, 7, 10, 12, 15]);
  SIX_ROOTS.forEach((s, i) => assert.match(s.body, new RegExp(`Root ${i + 1}`)));
});
test('Six Roots: Kevin\'s greeting and signature, no dashes, Church with a capital C', () => {
  for (const e of all) {
    assert.match(e.body, /^Beloved {{FirstName}},\n/, e.subject);
    assert.match(e.body, /\nBlessings,\nKevin Ashwe\nThe School of the Local Church(\n|$)/, e.subject);
    assert.ok(!/[—–]/.test(e.body + e.subject), e.subject);
    assert.ok(!/Hello Pastor|\{\{BOOK_LINK\}\}.+\{\{BOOK_LINK\}\}/.test(e.body), e.subject);
    assert.ok(!/\byour church\b/.test(e.body), e.subject);
  }
  assert.ok(WELCOME.body.includes('{{BOOK_LINK}}'));
});
test('Six Roots: sales part only for people who have not bought; buyers get a lesson without the sales link', () => {
  for (const s of SIX_ROOTS) {
    assert.equal(s.skip_tag, 'bought-church-structure-bundle');
    assert.match(s.body, /https:\/\/kevinashwe\.selar\.com\/016120o510/);
    assert.ok(!s.buyer_body.includes('selar.com'), s.subject);
    assert.match(s.buyer_body, /You already have/);
    assert.ok(s.preheader.length > 10 && s.preheader.length < 100);
  }
});
test('Six Roots: the merge plan names real version 2 emails and leaves no clashes', () => {
  const days = STEPS_V2.map(s => s.day);
  for (const d of [...RETIRE_V2, ...Object.keys(MOVE_V2).map(Number)]) assert.ok(days.includes(d), String(d));
  const kept = STEPS_V2.filter(s => !RETIRE_V2.includes(s.day)).map(s => MOVE_V2[s.day] || s.day);
  const final = [...kept, ...SIX_ROOTS.map(s => s.day)].sort((a, b) => a - b);
  assert.equal(new Set(final).size, final.length, 'two emails on the same day: ' + final);
});
