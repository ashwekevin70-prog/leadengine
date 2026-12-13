import test from 'node:test';
import assert from 'node:assert/strict';
process.env.STORE_URL = 'https://kevinashwe.com';
const { checkContact, checkAssessment, consultingPage, homePage, aboutPage, churchPage, trainingPage, contactPage, mainHost } = await import('../src/site.js');
const { SITE_CONTENT } = await import('../src/site-content.js');

test('the main address comes from STORE_URL', () => assert.equal(mainHost(), 'kevinashwe.com'));

test('contact form: checks name, email and message, and catches the bot field', () => {
  assert.match(checkContact({ name: '', email: 'a@b.co', message: 'hello' }).error, /name/);
  assert.match(checkContact({ name: 'Ade', email: 'nope', message: 'hello' }).error, /email/);
  assert.match(checkContact({ name: 'Ade', email: 'a@b.co', message: '' }).error, /message/);
  assert.equal(checkContact({ name: 'Ade', email: 'a@b.co', message: 'hello', website: 'x' }).spam, true);
  const ok = checkContact({ name: ' Ade ', email: 'A@B.co', message: 'Please train our ushers', topic: 'nonsense' });
  assert.equal(ok.error, undefined); assert.equal(ok.values.email, 'a@b.co'); assert.equal(ok.values.topic, 'other');
});

test('pages: no dashes, no pen name, Church capitalised, escaped values', () => {
  const all = [homePage(), aboutPage(), churchPage(), trainingPage(), contactPage({ values: { name: '<b>x</b>' }, error: 'e' })].join('');
  assert.ok(!/[–—]/.test(all), 'no em or en dashes');
  assert.ok(!/croyle/i.test(all + JSON.stringify(SITE_CONTENT)), 'pen name never shown');
  assert.ok(!/ church\b/.test(JSON.stringify(SITE_CONTENT).replace(/Gracedale Church|local Church/g, '')), 'Church has a capital C');
  assert.ok(all.includes('&lt;b&gt;x&lt;/b&gt;'));
  for (const p of ['/about', '/church', '/training', '/consulting', '/contact', 'https://kevinashwe.selar.com', 'https://kevinashwe.selar.com/016120o510']) assert.ok(homePage().includes(`href="${p}"`));
});

test('assessment request: checks and page', () => {
  const ok = { name: 'Ade', email: 'a@b.co', phone: '+234 803 000 0000', church: 'Grace Chapel', message: 'Our departments need structure', size: '100 to 300 members' };
  assert.equal(checkAssessment(ok).error, undefined);
  assert.equal(checkAssessment(ok).values.size, '100 to 300 members');
  assert.equal(checkAssessment({ ...ok, size: 'huge' }).values.size, 'Under 100 members');
  assert.match(checkAssessment({ ...ok, phone: '12' }).error, /phone/);
  assert.match(checkAssessment({ ...ok, church: '' }).error, /Church/);
  assert.match(checkAssessment({ ...ok, message: '' }).error, /help/);
  assert.equal(checkAssessment({ ...ok, website: 'x' }).spam, true);
  const page = consultingPage();
  assert.ok(page.includes('Request a Church Structure Assessment') && page.includes('id=request') && page.includes('action="/consulting#request"'));
  assert.ok(consultingPage({ sent: true }).includes('role=status'));
  assert.ok(!/[–—]/.test(page));
});
