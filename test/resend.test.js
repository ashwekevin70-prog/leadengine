import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { resendBody, resendSend, verifyResendWebhook, resendSuppressions } from '../src/resend.js';
import { provider, sesConfigured } from '../src/mail.js';

const SES = { AWS_REGION: 'us-east-1', AWS_ACCESS_KEY_ID: 'AKIA', AWS_SECRET_ACCESS_KEY: 'x', FROM: 'Kevin <hello@kevinashwe.com>' };
const RS = { RESEND_API_KEY: 're_test', FROM: 'Kevin <hello@kevinashwe.com>' };

test('provider: EMAIL_PROVIDER decides, otherwise whichever has keys (Amazon first)', () => {
  assert.equal(provider({}), ''); assert.equal(sesConfigured({}), false);
  assert.equal(provider(RS), 'resend'); assert.equal(provider(SES), 'ses'); assert.equal(provider({ ...SES, ...RS }), 'ses');
  assert.equal(provider({ ...SES, ...RS, EMAIL_PROVIDER: 'resend' }), 'resend');
  assert.equal(provider({ ...RS, EMAIL_PROVIDER: 'ses' }), ''); // asked for Amazon but no Amazon keys: send nothing rather than the wrong way
  assert.equal(provider({ RESEND_API_KEY: 're_x' }), ''); // FROM is required
});

test('Resend message carries reply-to and the one-click unsubscribe headers', async () => {
  let sent;
  const fetchFn = async (url, o) => { sent = { url, o }; return { ok: true, json: async () => ({ id: 'abc' }) }; };
  const r = await resendSend({ from: 'K <h@k.com>', to: 'ada@x.com', replyTo: 'r@k.com', subject: 'Hi', html: '<p>Hi</p>', text: 'Hi',
    headers: { 'List-Unsubscribe': '<https://s/u/t>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }, { key: 're_k', fetchFn });
  assert.equal(r.id, 'abc'); assert.equal(sent.url, 'https://api.resend.com/emails'); assert.equal(sent.o.headers.Authorization, 'Bearer re_k');
  const b = JSON.parse(sent.o.body);
  assert.deepEqual(b.to, ['ada@x.com']); assert.equal(b.reply_to, 'r@k.com'); assert.equal(b.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  assert.deepEqual(Object.keys(resendBody({ from: 'a', to: 'b', subject: 's', text: 't' })).sort(), ['from', 'subject', 'text', 'to']);
});

test('Resend errors are reported, so the worker retries later', async () => {
  const fetchFn = async () => ({ ok: false, status: 429, json: async () => ({ message: 'Too many requests' }) });
  await assert.rejects(resendSend({ from: 'a', to: 'b', subject: 's', text: 't' }, { key: 'k', fetchFn }), /Resend 429: Too many requests/);
});

const secret = 'whsec_' + Buffer.from('supersecretkey-0123456789').toString('base64');
const sign = (raw, id, ts, s = secret) => 'v1,' + crypto.createHmac('sha256', Buffer.from(s.slice(6), 'base64')).update(`${id}.${ts}.${raw}`).digest('base64');

test('webhook signature: real ones pass, fakes, old ones and a missing secret fail', () => {
  const raw = '{"type":"email.bounced"}', ts = String(Math.floor(Date.now() / 1000));
  assert.equal(verifyResendWebhook(raw, { id: 'msg_1', timestamp: ts, signature: sign(raw, 'msg_1', ts) }, secret), true);
  assert.equal(verifyResendWebhook(raw, { id: 'msg_1', timestamp: ts, signature: 'v1,bad v1,' + sign(raw, 'msg_1', ts).slice(3) }, secret), true); // any matching signature
  assert.equal(verifyResendWebhook(raw + ' ', { id: 'msg_1', timestamp: ts, signature: sign(raw, 'msg_1', ts) }, secret), false);
  const old = String(Math.floor(Date.now() / 1000) - 600);
  assert.equal(verifyResendWebhook(raw, { id: 'msg_1', timestamp: old, signature: sign(raw, 'msg_1', old) }, secret), false);
  assert.equal(verifyResendWebhook(raw, { id: 'msg_1', timestamp: ts, signature: sign(raw, 'msg_1', ts) }, ''), false);
});

test('only permanent bounces and complaints stop emails', () => {
  assert.deepEqual(resendSuppressions({ type: 'email.bounced', data: { to: ['Ada@X.com'], bounce: { type: 'Permanent' } } }), { why: 'bounce', emails: ['ada@x.com'] });
  assert.deepEqual(resendSuppressions({ type: 'email.bounced', data: { to: ['ada@x.com'], bounce: { type: 'Temporary' } } }).emails, []);
  assert.deepEqual(resendSuppressions({ type: 'email.complained', data: { to: ['Ada Obi <ada@x.com>'] } }), { why: 'complaint', emails: ['ada@x.com'] });
  assert.deepEqual(resendSuppressions({ type: 'email.delivered', data: { to: ['ada@x.com'] } }).emails, []);
});
