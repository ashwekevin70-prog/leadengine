import test from 'node:test';
import assert from 'node:assert/strict';
import { tidyName, toText, parseCsv, merge, TYPOS } from '../src/util.js';
test('tidyName fixes shouting and lowercase', () => {
  assert.equal(tidyName('SAMUEL OKORO'), 'Samuel Okoro'); assert.equal(tidyName('mary adeyemi'), 'Mary Adeyemi');
  assert.equal(tidyName('Kevin Ashwe'), 'Kevin Ashwe'); assert.equal(tidyName(''), '');
});
test('merge falls back to Friend', () => {
  assert.equal(merge('Hi {{FirstName}}', { name: '' }), 'Hi Friend'); assert.equal(merge('Hi {{FirstName}}', { name: 'Ada Obi' }), 'Hi Ada');
});
test('toText keeps link addresses', () => assert.match(toText('<p>Hi</p><p><a href="https://x.com">Go</a></p>'), /Go \(https:\/\/x\.com\)/));
test('parseCsv handles quoted commas', () => assert.deepEqual(parseCsv('Name,Email\n"Obi, Ada",a@b.com\n'), [['Name', 'Email'], ['Obi, Ada', 'a@b.com']]));
test('typo map', () => assert.equal(TYPOS['gmial.com'], 'gmail.com'));
