import test from 'node:test';
import assert from 'node:assert/strict';
import { LETTERS } from '../src/sequence-v5.js';
import { MONTH_TWO } from '../src/sequence-v4.js';
import { SHARE_LETTERS } from '../src/sequence-upgrade.js';
const all = [...LETTERS, ...LETTERS.filter(s => s.buyer_body).map(s => ({ subject: s.subject, body: s.buyer_body }))];
test('Stronger letters: same days as the first version, short enough to read in two minutes', () => {
  assert.deepEqual(LETTERS.map(l => l.day), MONTH_TWO.map(l => l.day));
  for (const l of LETTERS) assert.ok(l.body.split(/\s+/).length <= 300, l.subject);
  for (const s of SHARE_LETTERS) assert.ok(LETTERS.some(l => l.subject === s), s);
});
test('Stronger letters: greeting, signature, no dashes, Church with a capital C, a P.S.', () => {
  for (const e of all) {
    assert.match(e.body, /^Beloved {{FirstName}},\n/, e.subject);
    assert.match(e.body, /\nBlessings,\nKevin Ashwe\nThe School of the Local Church(\n|$)/, e.subject);
    assert.ok(!/[—–]/.test(e.body + e.subject), e.subject);
    assert.ok(!/\{\{SIG\}\}/.test(e.body), e.subject);
    assert.ok(!/\b(your|the|a|our|my|his|their) church\b/.test(e.body.replace(/"[^"]*"/g, '')), e.subject);
  }
  for (const s of LETTERS) assert.match(s.body, /P\.S\./, s.subject);
});
test('Stronger letters: the first one sends the scorecard and the leaders link; few reply asks; sales letters have buyer versions', () => {
  assert.match(LETTERS[0].body, /{{SCORECARD_LINK}}[\s\S]*{{TEAM_SCORECARD_LINK}}/);
  const text = all.map(e => e.body).join('\n');
  assert.ok(!/reply with the word/i.test(text));
  assert.ok((text.match(/Reply and tell me|reply with (one|your)/gi) || []).length <= 2);
  for (const s of LETTERS.filter(s => /selar\.com/.test(s.body))) { assert.equal(s.skip_tag, 'bought-church-structure-bundle'); assert.ok(!s.buyer_body.includes('selar.com')); }
});
