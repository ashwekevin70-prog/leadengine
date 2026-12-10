import test from 'node:test';
import assert from 'node:assert/strict';
import { tidyName, toText, parseCsv, merge, TYPOS } from '../src/util.js';
test('tidyName fixes shouting and lowercase', () => {
  assert.equal(tidyName('SAMUEL OKORO'), 'Samuel Okoro'); assert.equal(tidyName('mary adeyemi'), 'Mary Adeyemi');
  assert.equal(tidyName('Kevin Ashwe'), 'Kevin Ashwe'); assert.equal(tidyName(''), '');
});
test('greeting: Beloved with the first word (titles kept), Dearly Beloved with no name', () => {
  assert.equal(merge('Beloved {{FirstName}},', { name: 'Pst Dan Grc' }), 'Beloved Pst,');
  assert.equal(merge('Beloved {{FirstName}},', { name: 'Ada Obi' }), 'Beloved Ada,');
  assert.equal(merge('<p>Beloved {{ FirstName }},</p>', { name: '' }), '<p>Dearly Beloved,</p>');
  assert.equal(merge('Thank you, {{FirstName}}.', { name: '  ' }), 'Thank you, Beloved.');
});
test('toText keeps link addresses', () => assert.match(toText('<p>Hi</p><p><a href="https://x.com">Go</a></p>'), /Go \(https:\/\/x\.com\)/));
test('parseCsv handles quoted commas', () => assert.deepEqual(parseCsv('Name,Email\n"Obi, Ada",a@b.com\n'), [['Name', 'Email'], ['Obi, Ada', 'a@b.com']]));
test('typo map', () => assert.equal(TYPOS['gmial.com'], 'gmail.com'));

test('signup limits allow many pastors behind one mobile network address, but not one inbox flooded', async () => {
  const { makeLimiter } = await import('../src/util.js');
  const limited = makeLimiter();
  for (let i = 0; i < 60; i++) assert.equal(limited('102.89.1.1', `pastor${i}@gmail.com`), false); // 60 different people, same address
  assert.equal(limited('102.89.1.1', 'next@gmail.com'), true); // a bot hammering one address is stopped
  const l2 = makeLimiter();
  for (let i = 0; i < 4; i++) assert.equal(l2(`10.0.0.${i}`, 'victim@gmail.com'), false);
  assert.equal(l2('10.0.0.9', 'Victim@gmail.com'), true); // the same inbox from anywhere, 5th time in an hour
  l2.reset(); assert.equal(l2('10.0.0.9', 'victim@gmail.com'), false);
});
