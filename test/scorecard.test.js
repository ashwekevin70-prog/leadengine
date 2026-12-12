import test from 'node:test';
import assert from 'node:assert/strict';
import { ROOTS, score, readAnswers, gaps } from '../src/scorecard.js';
import { merge } from '../src/util.js';
test('Scorecard: the 23 signs from the book, 46 points, the book\'s bands', () => {
  const nums = ROOTS.flatMap(([, s]) => s.map(([n]) => n)).sort((a, b) => a - b);
  assert.deepEqual(nums, Array.from({ length: 23 }, (_, i) => i + 1));
  const all = n => Array.from({ length: 24 }, () => n);
  assert.equal(score(all(2)).total, 46); assert.equal(score(all(2)).band[1], 'Urgent');
  assert.equal(score(all(0)).band[1], 'Healthy Foundation'); assert.equal(score(all(0)).top, '');
  const a = all(0); a[3] = a[4] = a[10] = 2; assert.equal(score(a).top, 'People Flow'); assert.equal(score(a).band[1], 'Healthy Foundation');
});
test('Scorecard: every sign must be answered; differences are found', () => {
  const b = Object.fromEntries(Array.from({ length: 23 }, (_, i) => ['s' + (i + 1), '1']));
  assert.ok(readAnswers(b)); assert.equal(readAnswers({ ...b, s7: '' }), null); assert.equal(readAnswers({ ...b, s7: '3' }), null);
  const x = readAnswers(b), y = readAnswers({ ...b, s2: '0', s9: '2' });
  assert.deepEqual(gaps([{ answers: x }, { answers: y }]).map(g => g.n), [2, 9]);
});
test('Scorecard links in emails: own link, leaders link by WhatsApp, plain in subjects', () => {
  const s = { id: 5, token: '11111111-1111-1111-1111-111111111111', name: 'Pst A' };
  assert.match(merge('{{SCORECARD_LINK}}', s), /scorecard\/11111111-1111-1111-1111-111111111111/);
  assert.match(merge('{{TEAM_SCORECARD_LINK}}', s), /wa\.me.*scorecard%2Ft%2F[0-9a-f]{10}/);
  assert.match(merge('{{SCORECARD_LINK}}', s, true), /^\S+\/scorecard\/1111/);
});
