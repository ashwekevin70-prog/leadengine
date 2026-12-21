// Site-wide protection: security headers, request limits per address, and the admin login.
import crypto from 'node:crypto';
import { safeEqual } from './util.js';

// ---------- security headers on every answer ----------
// No content policy for scripts (the pages use small inline scripts); these stop framing by other sites,
// content-type guessing, leaking full addresses to other sites, and plugins.
export function securityHeaders(req, res, next) {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Strict-Transport-Security': 'max-age=31536000',
    'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=(), payment=()',
    'Content-Security-Policy': "base-uri 'self'; object-src 'none'; frame-ancestors 'self'",
  });
  next();
}

// ---------- limits per address ----------
// Generous on purpose: many people in Nigeria share one mobile network address. Webhooks are not limited
// (Amazon, Brevo, Resend, Paystack and Meta send in bursts from a few addresses and are checked by signature).
export function makeRateLimit({ perMinute = 240, postsPerMinute = 40, ipOf = req => req.ip } = {}) {
  let hits = new Map(), at = Date.now();
  return (req, res, next) => {
    if (/^\/(webhook\/|sns$|health$|static\/)/.test(req.path)) return next();
    if (Date.now() - at > 60e3) { hits = new Map(); at = Date.now(); }
    const ip = ipOf(req), k = ip + (req.method === 'POST' ? ':p' : ''), n = (hits.get(k) || 0) + 1; hits.set(k, n);
    if (n > (req.method === 'POST' ? postsPerMinute : perMinute)) return res.status(429).set('Retry-After', '60').send('Too many requests. Please wait a minute and try again.');
    next();
  };
}

// ---------- admin login ----------
// A login page instead of the browser's password box. After signing in, a session cookie (12 hours, HttpOnly, Secure)
// lets you through. Changing ADMIN_PASS signs everyone out. With ADMIN_TOTP_SECRET set, a 6-digit code from an
// authenticator app is also needed (two-step login).
const b32 = s => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = '', out = []; for (const c of String(s).toUpperCase().replace(/[^A-Z2-7]/g, '')) bits += A.indexOf(c).toString(2).padStart(5, '0');
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out); };
export function totp(secret, t = Date.now(), step = 30) {
  const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(Math.floor(t / 1000 / step)));
  const h = crypto.createHmac('sha1', b32(secret)).update(c).digest(), o = h[h.length - 1] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0');
}
export const totpOk = (secret, code, t = Date.now()) => /^\d{6}$/.test(String(code || '')) && [-1, 0, 1].some(d => safeEqual(totp(secret, t + d * 30e3), String(code)));

const HOURS = 12, COOKIE = 'le_admin';
const keyOf = env => crypto.createHash('sha256').update(`${env.CLICK_SECRET}|${env.ADMIN_USER}|${env.ADMIN_PASS}|${env.ADMIN_TOTP_SECRET || ''}`).digest();
export const sessionValue = (env, exp = Date.now() + HOURS * 3600e3) => { const e = String(exp); return e + '.' + crypto.createHmac('sha256', keyOf(env)).update('admin:' + e).digest('hex'); };
export function sessionOk(cookieHeader, env, now = Date.now()) {
  const m = String(cookieHeader || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d{13})\\.([0-9a-f]{64})`)); if (!m || +m[1] < now || +m[1] > now + HOURS * 3600e3 + 60e3) return false;
  return safeEqual(sessionValue(env, +m[1]), `${m[1]}.${m[2]}`);
}
const cookie = (v, maxAge) => `${COOKIE}=${v}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

export function makeAdminAuth({ env = process.env, ipOf = req => req.ip, page, esc }) {
  const fails = new Map(); let allFails = 0; setInterval(() => { fails.clear(); allFails = 0; }, 900e3).unref?.();
  const form = (err = '', next = '/admin') => page(`<h2>Admin sign in</h2>${err ? `<p style="color:#a33">${esc(err)}</p>` : ''}
<form method=post action=/admin/login><input type=hidden name=next value="${esc(next)}"><label for=u>Username</label><input id=u name=u autocomplete=username required>
<label for=p>Password</label><input id=p name=p type=password autocomplete=current-password required>
${env.ADMIN_TOTP_SECRET ? '<label for=c>6-digit code from your authenticator app</label><input id=c name=c inputmode=numeric autocomplete=one-time-code pattern="[0-9]{6}" maxlength=6 required>' : ''}
<button>Sign in</button></form>`, 'Admin sign in');
  const guard = (req, res, next) => {
    if (req.path === '/login' || req.path === '/logout') return next();
    if (sessionOk(req.headers.cookie, env)) return next();
    if (req.method === 'GET') return res.redirect(303, '/admin/login?next=' + encodeURIComponent(req.originalUrl.slice(0, 300)));
    res.status(401).send(form('Please sign in again.'));
  };
  const showLogin = (req, res) => { res.set('Cache-Control', 'no-store'); res.send(form('', safeNext(req.query.next))); };
  const doLogin = (req, res) => {
    const ip = ipOf(req), n = fails.get(ip) || 0, b = req.body || {}, next = safeNext(b.next);
    res.set('Cache-Control', 'no-store');
    if (n >= 10 || allFails >= 1000) return res.status(429).send(form('Too many wrong attempts. Please wait 15 minutes and try again.', next));
    const ok = safeEqual(String(b.u || ''), env.ADMIN_USER) && safeEqual(String(b.p || ''), env.ADMIN_PASS) && (!env.ADMIN_TOTP_SECRET || totpOk(env.ADMIN_TOTP_SECRET, String(b.c || '').trim()));
    if (!ok) { fails.set(ip, n + 1); allFails++; if (n + 1 === 10) console.error('Admin login: 10 wrong attempts from', ip); return res.status(401).send(form('Wrong username, password or code.', next)); }
    fails.delete(ip); res.set('Set-Cookie', cookie(sessionValue(env), HOURS * 3600)).redirect(303, next);
  };
  const logout = (req, res) => res.set('Set-Cookie', cookie('', 0)).redirect(303, '/admin/login');
  return { guard, showLogin, doLogin, logout };
}
// Only our own admin pages after signing in (never another website).
const safeNext = v => { const s = String(v || ''); return /^\/admin(\/|\?|$)/.test(s) && !/[\\\r\n]/.test(s) && !s.startsWith('//') ? s : '/admin'; };
