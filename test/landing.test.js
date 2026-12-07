import test from 'node:test';
import assert from 'node:assert/strict';
import { renderLanding, renderThanks, proofNumber, mailApp, fromAddress } from '../src/landing-page.js';
import { CONTENT } from '../src/landing-content.js';

const base = { lp: { id: 0, headline: CONTENT.headline, subhead: CONTENT.subhead, button: CONTENT.button, forced: false }, content: CONTENT, brand: 'The School', proofCount: 10437, country: 'Nigeria', eu: false };

test('landing page: two boxes, country pre-filled but changeable, no tick box outside Europe', () => {
  const h = renderLanding(base);
  assert.match(h, /name=name /); assert.match(h, /name=email type=email/);
  assert.match(h, /Country: <b>Nigeria<\/b> <u>change<\/u>/); assert.match(h, /name=country autocomplete=country-name value="Nigeria"/);
  assert.ok(!h.includes('type=checkbox')); assert.match(h, /Unsubscribe at any time/);
  assert.match(h, /Downloaded by over 10,400 pastors/);
  assert.match(h, /\/static\/cover\.webp/); assert.match(h, /Rev\. Elisha Nehemiah, Hope Assembly, KAG Church, Kenya/); assert.match(h, /About Kevin Ashwe/);
});

test('landing page: Europe gets the tick box and no "under the button" note', () => {
  const h = renderLanding({ ...base, country: 'Germany', eu: true });
  assert.match(h, /type=checkbox id=consent name=consent value=1 required/); assert.ok(!h.includes('Unsubscribe at any time.</p>'));
});

test('landing page: unknown country shows the box; errors keep what was typed and are escaped', () => {
  const h = renderLanding({ ...base, country: '', values: { name: 'Ada <b>', email: 'ada@gmail.com' }, error: 'Did you mean <x>?' });
  assert.match(h, /<label for=country>Country<\/label><input id=country name=country required/);
  assert.match(h, /value="Ada &lt;b&gt;"/); assert.match(h, /value="ada@gmail.com"/); assert.match(h, /role=alert>Did you mean &lt;x&gt;\?/);
});

test('landing page: a version linked from an ad is not counted in the test', () => {
  const h = renderLanding({ ...base, lp: { ...base.lp, id: 4, forced: true } });
  assert.match(h, /name=lpv value=""/); assert.match(h, /name=lpf value="4"/);
  assert.match(renderLanding(base), /name=lpv value="0"/);
});

test('the download count never claims more than is true', () => {
  assert.equal(proofNumber(10437), '10,400'); assert.equal(proofNumber(10000), '10,000'); assert.equal(proofNumber(99), '0'); assert.equal(proofNumber('x'), '0');
});

test('check-your-inbox page: right mail app button, sender, resend form', () => {
  assert.equal(mailApp('a@gmail.com', 'hello@x.com').name, 'Gmail'); assert.equal(mailApp('a@yahoo.co.uk', '').name, 'Yahoo Mail');
  assert.equal(mailApp('a@hotmail.com', '').name, 'Outlook'); assert.equal(mailApp('a@church.org', ''), null);
  assert.equal(fromAddress('Kevin Ashwe <hello@x.com>'), 'hello@x.com');
  const h = renderThanks({ email: 'a@gmail.com', from: 'Kevin <hello@x.com>', subject: 'Confirm', brand: 'B', resend: { ts: '1', sig: 'abc' } });
  assert.match(h, /Open Gmail/); assert.match(h, /from%3Ahello%40x\.com/); assert.match(h, /name=sig value="abc"/); assert.match(h, /Promotions/);
  assert.ok(!renderThanks({ email: 'a@church.org', from: 'h@x.com', subject: 'S', brand: 'B', resend: { ts: '1', sig: 's' } }).includes('Open '));
});
