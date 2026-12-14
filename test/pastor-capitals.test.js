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
