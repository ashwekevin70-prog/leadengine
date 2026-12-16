import test from 'node:test';
import assert from 'node:assert/strict';
import { tidyName, toText, parseCsv, merge, TYPOS } from '../src/util.js';
test('tidyName fixes shouting and lowercase', () => {
  assert.equal(tidyName('SAMUEL OKORO'), 'Samuel Okoro'); assert.equal(tidyName('mary adeyemi'), 'Mary Adeyemi');
  assert.equal(tidyName('Kevin Ashwe'), 'Kevin Ashwe'); assert.equal(tidyName(''), '');
});
test('greeting: Beloved with their title and first name, Dearly Beloved with no name', () => {
  assert.equal(merge('Beloved {{FirstName}},', { name: 'Pst Dan Grc' }), 'Beloved Pastor Dan,');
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

test('robot checks: fast or flooding signups get the human check, real people pass', async () => {
  const { formStamp, fillSeconds, decide, verifyTurnstile } = await import('../src/botcheck.js');
  const st = formStamp('k', 1_000_000_000_000);
  assert.equal(fillSeconds(st, 'k', 1_000_000_009_000), 9);
  assert.equal(fillSeconds(st, 'other', 1_000_000_009_000), null); // forged
  assert.equal(fillSeconds('', 'k'), null);
  const base = { perIp: 120, turnstile: true, human: false };
  assert.equal(decide({ ...base, fill: 9, ipCount: 3 }), 'ok');
  assert.equal(decide({ ...base, fill: null, ipCount: 3 }), 'ok'); // old page without a stamp
  assert.equal(decide({ ...base, fill: 0.4, ipCount: 3 }), 'challenge');
  assert.equal(decide({ ...base, fill: 9, ipCount: 31 }), 'challenge');
  assert.equal(decide({ ...base, fill: 0.4, ipCount: 500, human: true }), 'ok');
  assert.equal(decide({ ...base, turnstile: false, fill: 0.4, ipCount: 3 }), 'ok'); // no human check set up: never lose them
  assert.equal(decide({ ...base, turnstile: false, fill: 9, ipCount: 121 }), 'refuse');
  assert.equal(await verifyTurnstile('tok', 's', '1.1.1.1', async () => { throw new Error('down'); }), true); // Cloudflare down: let them in
  assert.equal(await verifyTurnstile('tok', 's', '1.1.1.1', async () => ({ json: async () => ({ success: false }) })), false);
  assert.equal(await verifyTurnstile('', 's', '1.1.1.1'), false);
});

import { cleanEmailList } from '../src/ads/util.js';
test('cleanEmailList: repeats, typos, own and European addresses', () => {
  const r = cleanEmailList('Customer Email\nA@gmail.com\na@gmail.com\nb@gmail.co\nb@gmail.com\nc@gmaol.com\nme@x.com\nx@church.co.uk\nd@site.london\ne@yahoo.com, f@school.edu.gh', ['ME@x.com']);
  assert.deepEqual(r.emails.sort(), ['a@gmail.com', 'b@gmail.com', 'c@gmail.com', 'e@yahoo.com', 'f@school.edu.gh']);
  assert.equal(r.found, 10); assert.equal(r.fixed, 2); assert.equal(r.skipped, 3); assert.equal(r.repeats, 2);
});
