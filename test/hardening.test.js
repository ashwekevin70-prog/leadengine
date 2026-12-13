// Tests for the fixes in sections 1 to 4 of the review (IPs, origins, tokens, secrets, purchases, breaker, overspend, failed syncs).
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { clientIp, sameOrigin, isUuid, safeEqual, secretProblems } from '../src/util.js';
import { readPurchase, slugOf } from '../src/purchase.js';
import { shouldPause } from '../src/breaker.js';
import { typed, DEFAULTS, OVERSPEND_FLOOR } from '../src/ads/settings.js';
import { safety } from '../src/ads/rules.js';
import { failedPlatforms } from '../src/ads/util.js';

test('clientIp uses the Cloudflare header, not the shared edge IP', () => {
  const req = { ip: '172.70.1.1', headers: { 'cf-connecting-ip': '102.89.4.5' } };
  assert.equal(clientIp(req, {}), '102.89.4.5');
  assert.equal(clientIp(req, { TRUST_CF_HEADER: '0' }), '172.70.1.1');
  assert.equal(clientIp({ ip: '1.2.3.4', headers: {} }, {}), '1.2.3.4');
  assert.equal(clientIp({ ip: '1.2.3.4', headers: { 'cf-connecting-ip': '<script>' } }, {}), '1.2.3.4');
  assert.equal(clientIp({ ip: '1.2.3.4', headers: { 'cf-connecting-ip': '2c0f:f4c0::1' } }, {}), '2c0f:f4c0::1');
});

test('sameOrigin only accepts exactly our site', () => {
  const site = 'https://join.example.com';
  assert.equal(sameOrigin({ headers: { origin: 'https://join.example.com' } }, site), true);
  assert.equal(sameOrigin({ headers: { referer: 'https://join.example.com/admin/ads' } }, site), true);
  assert.equal(sameOrigin({ headers: { origin: 'https://join.example.com.evil.com' } }, site), false); // passed the old startsWith check
  assert.equal(sameOrigin({ headers: { referer: 'https://join.example.com@evil.com/' } }, site), false);
  assert.equal(sameOrigin({ headers: { origin: 'http://join.example.com' } }, site), false);
  assert.equal(sameOrigin({ headers: {} }, site), false);
  assert.equal(sameOrigin({ headers: { origin: 'https://join.example.com' } }, ''), false);
});

test('isUuid and safeEqual', () => {
  assert.ok(isUuid(crypto.randomUUID())); assert.ok(!isUuid('abc')); assert.ok(!isUuid("x' OR 1=1")); assert.ok(!isUuid(undefined));
  assert.ok(safeEqual('abc', 'abc')); assert.ok(!safeEqual('abc', 'abd')); assert.ok(!safeEqual('abc', 'abcd')); assert.ok(!safeEqual(undefined, 'x'));
});

test('secretProblems refuses missing and example secrets', () => {
  assert.equal(secretProblems({}).length, 2);
  assert.equal(secretProblems({ CLICK_SECRET: 'change-this-random-text', ADMIN_PASS: 'change-this-long-password' }).length, 2);
  assert.equal(secretProblems({ CLICK_SECRET: 'dev-secret', ADMIN_PASS: 'a-real-long-password' }).length, 1);
  assert.equal(secretProblems({ CLICK_SECRET: 'f'.repeat(32), ADMIN_PASS: 'a-real-long-password' }).length, 0);
});

test('Paystack webhook: signature checked, reference kept, other events ignored', () => {
  const env = { PAYSTACK_SECRET: 'sk_test' };
  const body = Buffer.from(JSON.stringify({ event: 'charge.success', data: { reference: 'T123', amount: 500000, currency: 'NGN', customer: { email: 'Ada@Example.com' }, metadata: { product: 'Church Bundle' } } }));
  const sig = crypto.createHmac('sha512', 'sk_test').update(body).digest('hex');
  assert.deepEqual(readPurchase(body, { 'x-paystack-signature': sig }, env).purchase, { email: 'Ada@Example.com', product: 'church-bundle', amount: 5000, currency: 'NGN', ref: 'paystack:T123' });
  assert.equal(readPurchase(body, { 'x-paystack-signature': 'bad' }, env).status, 403);
  const other = Buffer.from(JSON.stringify({ event: 'transfer.success', data: {} }));
  assert.equal(readPurchase(other, { 'x-paystack-signature': crypto.createHmac('sha512', 'sk_test').update(other).digest('hex') }, env).status, 200);
});

test('generic webhook: secret checked, broken JSON refused, reference optional', () => {
  const env = { WEBHOOK_SECRET: 'hook-secret' };
  assert.equal(readPurchase(Buffer.from('{"email":"a@b.com"}'), { 'x-webhook-secret': 'wrong' }, env).status, 403);
  assert.equal(readPurchase(Buffer.from('not json'), { 'x-webhook-secret': 'hook-secret' }, env).status, 400);
  assert.equal(readPurchase(Buffer.from('{"email":"a@b.com","reference":"R9"}'), { 'x-webhook-secret': 'hook-secret' }, env).purchase.ref, 'hook:R9');
  assert.equal(readPurchase(Buffer.from('{"email":"a@b.com"}'), { 'x-webhook-secret': 'hook-secret' }, env).purchase.ref, null);
  assert.equal(readPurchase(Buffer.from('{}'), {}, {}).status, 403);
  assert.equal(slugOf('  The FULL Bundle! '), 'the-full-bundle'); assert.equal(slugOf(''), 'purchase');
});

test('circuit breaker limits', () => {
  assert.equal(shouldPause({ sent: 150, b: 50, c: 5 }), false); // too few sends to judge
  assert.equal(shouldPause({ sent: 1000, b: 21, c: 0 }), true);  // over 2% bounces
  assert.equal(shouldPause({ sent: 1000, b: 20, c: 0 }), false);
  assert.equal(shouldPause({ sent: 10000, b: 0, c: 6 }), true);  // over 0.05% complaints
});

test('overspend: default 1.8, never below Meta\'s 1.75 allowance', () => {
  assert.equal(typed(DEFAULTS).overspend_x, 1.8);
  assert.equal(typed({ ...DEFAULTS, overspend_x: '1.5' }).overspend_x, OVERSPEND_FLOOR);
  assert.equal(typed({ ...DEFAULTS, overspend_x: '2.5' }).overspend_x, 2.5);
  const S = typed({ ...DEFAULTS, daily_cap: '30' }), holders = [{ platform: 'meta', kind: 'adset', ext: 'h', name: 'h', status: 'ACTIVE', daily_budget: 30 }];
  // A normal Meta day at 1.7x the cap no longer stops everything; a real runaway does.
  assert.equal(safety({ holders, totals: { today_spend: 51 } }, S).length, 0);
  assert.equal(safety({ holders, totals: { today_spend: 55 } }, S).length, 1);
});

test('failedPlatforms reads the sync log', () => {
  assert.deepEqual([...failedPlatforms(['meta: 12 items, 40 result rows', 'google: FAILED Google Ads: version sunset'])], ['google']);
  assert.equal(failedPlatforms([]).size, 0); assert.equal(failedPlatforms(undefined).size, 0);
});

test('plain-text emails turn web addresses into links, and keep text safe', async () => {
  const { toHtml } = await import('../src/util.js');
  assert.equal(toHtml('See it here:\nhttps://example.com/a.'), 'See it here:<br><a href="https://example.com/a">https://example.com/a</a>.');
  assert.equal(toHtml('5 < 6 & ok'), '5 &lt; 6 &amp; ok');
  assert.equal(toHtml('<p>Already HTML https://x.com</p>'), '<p>Already HTML https://x.com</p>');
});

test('email waits in the queue until Amazon is connected', async () => {
  const { sesConfigured } = await import('../src/mail.js');
  assert.equal(sesConfigured({ AWS_REGION: 'us-east-1', AWS_ACCESS_KEY_ID: '', AWS_SECRET_ACCESS_KEY: '', FROM: 'a@b.c' }), false);
  assert.equal(sesConfigured({ AWS_REGION: 'us-east-1', AWS_ACCESS_KEY_ID: 'AKIA', AWS_SECRET_ACCESS_KEY: 'x', FROM: 'a@b.c' }), true);
  assert.ok(process.env.LEAD_MAGNET_NAME);
});
