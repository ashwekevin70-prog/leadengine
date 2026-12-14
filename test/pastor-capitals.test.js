import test from 'node:test';
import assert from 'node:assert/strict';
import { capitals, shippedTexts } from '../src/pastor-capitals.js';

test('capitals: Pastor and Bishop, not links, tags or verbs', () => {
  assert.equal(capitals('the pastor and his bishops, the pastor\'s wife'), 'the Pastor and his Bishops, the Pastor\'s wife');
  assert.equal(capitals('https://x.com/pastor-tools and church-pastor'), 'https://x.com/pastor-tools and church-pastor');
  assert.equal(capitals('who is pastoring you?'), 'who is pastoring you?');
  assert.equal(capitals(null), null);
});

test('every ready-made email text is known, so unedited emails can be found', () => {
  const k = shippedTexts();
  assert.ok(k.size > 50);
  assert.ok([...k].every(t => capitals(t) === t));
});

import { firstName, merge } from '../src/util.js';
test('greeting uses the title they typed, written out', () => {
  const cases = { 'Pst Dan Okoro': 'Pastor Dan', 'pst. dan': 'Pastor Dan', 'PST DAN': 'Pastor Dan', 'Rev Dr John Eze': 'Rev. Dr. John', 'Bishop': 'Bishop',
    'Mrs Grace Obi': 'Mrs Grace', 'Mrs': 'Mrs', 'Pastor (Mrs) Grace Okon': 'Pastor Grace', 'prophet elijah': 'Prophet Elijah', 'Apst. Paul': 'Apostle Paul',
    'Dan Okoro': 'Dan', '': '', 'Mr': '', 'Evang. Ruth': 'Evangelist Ruth', 'Bro Sam': 'Brother Sam' };
  for (const [n, want] of Object.entries(cases)) assert.equal(firstName(n), want, n);
  assert.equal(merge('Beloved {{FirstName}},', { name: 'Pst Dan Okoro' }, true), 'Beloved Pastor Dan,');
  assert.equal(merge('Beloved {{FirstName}},', { name: 'Mr' }, true), 'Dearly Beloved,');
});

import { readRole, audienceOf, ROLES, WORKER_STEPS, WORKER_WELCOME } from '../src/roles.js';
import { placeShareBox } from '../src/share.js';
test('roles: Pastors and workers, from our form and from Meta lead forms', () => {
  assert.equal(audienceOf('Senior/Resident Pastor'), 'pastor');
  assert.equal(audienceOf('Bishop or Overseer'), 'pastor');
  assert.equal(audienceOf('Church Worker'), 'worker');
  assert.equal(audienceOf('Assistant Pastor/Leader'), 'pastor');
  assert.equal(readRole('Church worker or leader'), 'Church Worker');
  assert.equal(readRole('Assistant Pastor'), 'Assistant Pastor/Leader');
  assert.equal(readRole('Department leader'), 'Assistant Pastor/Leader');
  assert.equal(audienceOf('Other'), 'worker');
  assert.equal(audienceOf(null), null);
  assert.equal(readRole('senior_pastor'), 'Senior/Resident Pastor');
  assert.equal(readRole('Resident Pastor'), 'Senior/Resident Pastor');
  assert.equal(readRole('assistant_pastor'), 'Assistant Pastor/Leader');
  assert.equal(readRole('General Overseer'), 'Bishop or Overseer');
  assert.equal(readRole('church_worker'), 'Church Worker');
  assert.equal(readRole('Lagos'), null);
  assert.equal(ROLES[0], 'Senior/Resident Pastor');
  for (const t of [WORKER_WELCOME, ...WORKER_STEPS]) { assert.match(t.body, /^Beloved \{\{FirstName\}\},/); assert.doesNotMatch(t.body + t.subject, /—|–/); }
  assert.match(WORKER_WELCOME.body, /\{\{BOOK_LINK\}\}/);
});
test("workers' early follow-ups keep their Pass it on box; Pastors' early ones do not", () => {
  const h = 'Hi {{SHARE_BOX}}';
  assert.match(placeShareBox(h, { kind: 'drip', day: 2, worker: true }), /SHARE_BOX/);
  assert.doesNotMatch(placeShareBox(h, { kind: 'drip', day: 2 }), /SHARE_BOX/);
});

import { WORKER_LETTERS } from '../src/worker-letters.js';
test('Church Worker letters: greeting, sign-off, no dashes, Pastor and Church with capitals, days in order', () => {
  let last = 9;
  for (const l of WORKER_LETTERS) {
    assert.match(l.body, /^Beloved \{\{FirstName\}\},\n\n/);
    assert.match(l.body, /\n\nBlessings,\nKevin Ashwe\nThe School of the Local Church$/);
    assert.doesNotMatch(l.body + l.subject + l.preheader, /[–—]/);
    assert.equal(capitals(l.body), l.body, l.subject);
    assert.doesNotMatch(l.body, /\b(?<![/.])church\b(?![a-z])/, l.subject);
    assert.ok(l.day > last, l.subject); last = l.day;
    assert.ok(l.subject.length <= 70 && l.preheader.length <= 120);
  }
});

import { shareBox } from '../src/share.js';
test('the Pass it on box: workers are asked to send it to their Pastor', () => {
  const s = { id: 5, token: '00000000-0000-0000-0000-000000000000', name: 'Sam' };
  assert.match(shareBox({ ...s, audience: 'worker' }), /Send this to your Pastor/);
  assert.match(shareBox(s), /Know a Pastor who needs this\?/);
});

import { givenName } from '../src/util.js';
test('given name for Meta matching has no title', () => {
  assert.equal(givenName('Pst. Dan Okoro'), 'Dan');
  assert.equal(givenName('Rev Dr John'), 'John');
  assert.equal(givenName('Pastor'), '');
  assert.equal(givenName('ada obi'), 'Ada');
});
