import test from 'node:test';
import assert from 'node:assert/strict';
import { brevoBody, brevoSend, parseAddress, verifyBrevoWebhook, brevoSuppressions } from '../src/brevo.js';
import { provider } from '../src/mail.js';

const BV = { BREVO_API_KEY: 'xkeysib-test', FROM: 'Kevin Ashwe <hello@kevinashwe.com>' };
const RS = { RESEND_API_KEY: 're_test', FROM: BV.FROM };

test('provider: Brevo when chosen, or when it is the only one with keys', () => {
  assert.equal(provider(BV), 'brevo');
  assert.equal(provider({ ...BV, ...RS }), 'resend');
  assert.equal(provider({ ...BV, ...RS, EMAIL_PROVIDER: 'brevo' }), 'brevo');
  assert.equal(provider({ ...RS, EMAIL_PROVIDER: 'brevo' }), ''); // asked for Brevo but no key: send nothing rather than the wrong way
  assert.equal(provider({ BREVO_API_KEY: 'x' }), ''); // FROM is required
});

test('addresses are split into name and email', () => {
  assert.deepEqual(parseAddress('Kevin Ashwe <hello@kevinashwe.com>'), { name: 'Kevin Ashwe', email: 'hello@kevinashwe.com' });
  assert.deepEqual(parseAddress('"Kevin" <h@k.com>'), { name: 'Kevin', email: 'h@k.com' });
  assert.deepEqual(parseAddress('h@k.com'), { email: 'h@k.com' });
});

test('Brevo message carries sender, reply-to and the one-click unsubscribe headers', async () => {
  let sent;
  const fetchFn = async (url, o) => { sent = { url, o }; return { ok: true, json: async () => ({ messageId: '<m1>' }) }; };
  const r = await brevoSend({ from: BV.FROM, to: 'ada@x.com', replyTo: 'r@k.com', subject: 'Hi', html: '<p>Hi</p>', text: 'Hi',
    headers: { 'List-Unsubscribe': '<https://s/u/t>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }, { key: 'xkeysib-k', fetchFn });
  assert.equal(r.messageId, '<m1>'); assert.equal(sent.url, 'https://api.brevo.com/v3/smtp/email'); assert.equal(sent.o.headers['api-key'], 'xkeysib-k');
  const b = JSON.parse(sent.o.body);
  assert.deepEqual(b.sender, { name: 'Kevin Ashwe', email: 'hello@kevinashwe.com' }); assert.deepEqual(b.to, [{ email: 'ada@x.com' }]);
  assert.deepEqual(b.replyTo, { email: 'r@k.com' }); assert.equal(b.htmlContent, '<p>Hi</p>'); assert.equal(b.textContent, 'Hi');
  assert.equal(b.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  assert.deepEqual(Object.keys(brevoBody({ from: 'a@b.c', to: 'b', subject: 's', text: 't' })).sort(), ['sender', 'subject', 'textContent', 'to']);
});

test('Brevo errors are reported, and 429 counts as busy so the worker retries later', async () => {
  const fetchFn = async () => ({ ok: false, status: 429, json: async () => ({ message: 'Too many requests' }) });
  await assert.rejects(brevoSend({ from: 'a@b.c', to: 'b', subject: 's', text: 't' }, { key: 'k', fetchFn }), /Brevo 429: Too many requests/);
  const { busyError } = await import('../src/imports.js');
  assert.equal(busyError('Brevo 429: Too many requests'), true);
  // Out of credits: wait and retry, never give up on the email.
  assert.equal(busyError('Brevo 402: You do not have enough credits'), true);
  assert.equal(busyError('Brevo 400: invalid email'), false);
});

test('webhook: only the right secret passes', () => {
  const s = 'a-long-random-secret-123';
  assert.equal(verifyBrevoWebhook({ key: s }, s), true);
  assert.equal(verifyBrevoWebhook({ authorization: 'Bearer ' + s }, s), true);
  assert.equal(verifyBrevoWebhook({ key: s + 'x' }, s), false);
  assert.equal(verifyBrevoWebhook({}, s), false);
  assert.equal(verifyBrevoWebhook({ key: 'short' }, 'short'), false); // a short or missing secret refuses everything
  assert.equal(verifyBrevoWebhook({ key: '' }, ''), false);
});

test('hard bounces, invalid addresses and spam complaints stop emails; soft bounces do not', () => {
  assert.deepEqual(brevoSuppressions({ event: 'hard_bounce', email: 'A@X.com' }), [{ why: 'bounce', email: 'a@x.com' }]);
  assert.deepEqual(brevoSuppressions({ event: 'invalid_email', email: 'b@x.com' }), [{ why: 'bounce', email: 'b@x.com' }]);
  assert.deepEqual(brevoSuppressions({ event: 'spam', email: 'c@x.com' }), [{ why: 'complaint', email: 'c@x.com' }]);
  assert.deepEqual(brevoSuppressions({ event: 'soft_bounce', email: 'd@x.com' }), []);
  assert.deepEqual(brevoSuppressions([{ event: 'delivered', email: 'e@x.com' }, { event: 'spam', email: 'f@x.com' }]), [{ why: 'complaint', email: 'f@x.com' }]);
  assert.deepEqual(brevoSuppressions(null), []);
  assert.deepEqual(brevoSuppressions({ event: 'complaint', email: 'g@x.com' }), [{ why: 'complaint', email: 'g@x.com' }]);
  assert.deepEqual(brevoSuppressions({ event: 'hardBounce', email: 'h@x.com' }), [{ why: 'bounce', email: 'h@x.com' }]);
  assert.deepEqual(brevoSuppressions({ event: 'invalid', email: 'i@x.com' }), [{ why: 'bounce', email: 'i@x.com' }]);
  assert.deepEqual(brevoSuppressions({ event: 'softBounce', email: 'j@x.com' }), []);
});

test('every email shows the sender name Kevin Ashwe (The School of the Local Church)', async () => {
  const { fromHeader } = await import('../src/mail.js');
  const { parseAddress } = await import('../src/brevo.js');
  const f = fromHeader({ FROM: 'Kevin Ashwe <hello@kevinashwe.com>' });
  assert.equal(f, '"Kevin Ashwe (The School of the Local Church)" <hello@kevinashwe.com>');
  assert.deepEqual(parseAddress(f), { name: 'Kevin Ashwe (The School of the Local Church)', email: 'hello@kevinashwe.com' });
  assert.equal(fromHeader({ FROM: 'hello@kevinashwe.com', FROM_NAME: 'Kevin' }), '"Kevin" <hello@kevinashwe.com>');
});

test('confirmVia: fair split only while Amazon sends and Brevo is connected', async () => {
  const { confirmVia } = await import('../src/mail.js');
  const on = { EMAIL_PROVIDER: 'ses', AWS_ACCESS_KEY_ID: 'a', AWS_SECRET_ACCESS_KEY: 'b', AWS_REGION: 'us-east-1', BREVO_API_KEY: 'x', FROM: 'K <k@kevinashwe.com>' };
  assert.equal(confirmVia(10, on), 'brevo'); assert.equal(confirmVia(11, on), 'ses');
  assert.equal(confirmVia(10, { ...on, CONFIRM_SPLIT: '0' }), 'ses');
  assert.equal(confirmVia(10, { ...on, BREVO_API_KEY: '' }), 'ses');
});
