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
