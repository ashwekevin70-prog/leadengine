import test from 'node:test';
import assert from 'node:assert/strict';
import { totp, totpOk, sessionValue, sessionOk, makeRateLimit } from '../src/security.js';

test('authenticator codes match the RFC 6238 test value and expire', () => {
  // RFC 6238, SHA-1, secret "12345678901234567890" (base32 GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ), time 59s -> 94287082 (6 digits: 287082)
  assert.equal(totp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 59e3), '287082');
  const now = Date.now(), code = totp('JBSWY3DPEHPK3PXP', now);
  assert.ok(totpOk('JBSWY3DPEHPK3PXP', code, now));
  assert.ok(!totpOk('JBSWY3DPEHPK3PXP', code, now + 5 * 60e3));
  assert.ok(!totpOk('JBSWY3DPEHPK3PXP', 'abcdef', now));
});

test('admin sessions: valid, expired, forged, and signed out by a new password', () => {
  const env = { CLICK_SECRET: 'x'.repeat(24), ADMIN_USER: 'kevin', ADMIN_PASS: 'a long password here' };
  const v = sessionValue(env);
  assert.ok(sessionOk(`a=1; le_admin=${v}`, env));
  assert.ok(!sessionOk(`le_admin=${v.slice(0, -1)}0`, env));
  assert.ok(!sessionOk(`le_admin=${sessionValue(env, Date.now() - 1000)}`, env));
  assert.ok(!sessionOk(`le_admin=${sessionValue(env, Date.now() + 48 * 3600e3)}`, env));
  assert.ok(!sessionOk(`le_admin=${v}`, { ...env, ADMIN_PASS: 'a different password' }));
});

test('rate limit stops one address but never webhooks', () => {
  const rl = makeRateLimit({ perMinute: 3, postsPerMinute: 2 }); let code = 0;
  const res = { status(c) { code = c; return this; }, set() { return this; }, send() { return this; } };
  const go = (path, method = 'GET') => { code = 0; let passed = false; rl({ path, method, ip: '1.2.3.4' }, res, () => { passed = true; }); return passed; };
  assert.ok(go('/') && go('/') && go('/')); assert.ok(!go('/')); assert.equal(code, 429);
  assert.ok(go('/x', 'POST') && go('/x', 'POST')); assert.ok(!go('/x', 'POST'));
  for (let i = 0; i < 10; i++) assert.ok(go('/webhook/purchase', 'POST'));
});
