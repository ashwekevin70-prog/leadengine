import test from 'node:test';
import assert from 'node:assert/strict';
process.env.STORE_URL = 'https://kevinashwe.com';
const { checkContact, assessmentPage, consultingPage, homePage, aboutPage, churchPage, trainingPage, contactPage, academyPage, mainHost } = await import('../src/site.js');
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

test('assessment: consulting page links to it; the form page, errors and thanks', () => {
  const page = consultingPage();
  assert.ok(page.includes('Request a Church Structure Assessment') && page.includes('id=request') && page.includes('href="/consulting/assessment"'));
  assert.ok(!/[–—]/.test(page));
  const form = assessmentPage();
  assert.ok(form.includes('action="/consulting/assessment"') && form.includes('name=pipeline') && form.includes('name=leader_curr') && form.includes('Send the assessment'));
  assert.equal((form.match(/<fieldset class=step>/g) || []).length, 11);
  assert.ok(!/[–—]/.test(form) && !/ church\b/.test(form.replace(/local Church/g, '')));
  const err = assessmentPage({ answers: { church: '<b>x</b>', pipeline: 'none' }, error: 'Please answer: X.', section: 'workforce', field: 'pipeline' });
  assert.ok(err.includes('data-start=5') && err.includes('&lt;b&gt;x&lt;/b&gt;') && /value="none" checked/.test(err) && err.includes('role=alert'));
  assert.ok(assessmentPage({ sent: true }).includes('role=status') && assessmentPage({ sent: true }).includes("removeItem('cs-assessment-v1')"));
});

test('no page links to [object Object]; the Academy buttons go to churchworkersacademy.com', () => {
  const a = academyPage();
  assert.match(a, /href="https:\/\/churchworkersacademy\.com\/"/);
  assert.match(a, /href="https:\/\/churchworkersacademy\.com\/#free"/);
  for (const html of [a, homePage(), aboutPage(), churchPage(), trainingPage(), consultingPage(), contactPage()]) assert.doesNotMatch(html, /object Object/);
});
