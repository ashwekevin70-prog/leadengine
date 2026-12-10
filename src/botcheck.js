// Spam and robot protection for the signup form, built so that real people are never turned away:
// invisible checks for everyone, and a quick "I am human" box (Cloudflare Turnstile) only when a signup looks suspicious.
import crypto from 'node:crypto';
import { safeEqual } from './util.js';

const mac = (secret, t) => crypto.createHmac('sha256', String(secret || '')).update('form|' + t).digest('hex').slice(0, 16);
// A signed time stamp hidden in the form, so we know how long the person took to fill it in.
export const formStamp = (secret, now = Date.now()) => `${now}.${mac(secret, now)}`;
export function fillSeconds(stamp, secret, now = Date.now()) {
  const [t, s] = String(stamp || '').split('.');
  if (!/^\d{13}$/.test(t) || !safeEqual(s || '', mac(secret, t))) return null; // missing (an old page) or tampered: no signal
  return (now - +t) / 1000;
}
export const FAST_SECONDS = 2; // nobody types a name and email in under 2 seconds; robots do
export const SOFT_PER_IP = 30;  // above this many signups an hour from one address, ask for the human check

// What to do with a signup: 'ok', 'challenge' (show the human check) or 'refuse' (only a flood, and only when no human check is set up).
export function decide({ fill, ipCount, perIp, turnstile, human }) {
  if (human) return 'ok';
  const fast = fill !== null && fill !== undefined && fill < FAST_SECONDS, flood = ipCount > perIp, busy = ipCount > SOFT_PER_IP;
  if (!fast && !busy) return 'ok';
  if (turnstile) return 'challenge';
  return flood ? 'refuse' : 'ok'; // without the human check, a suspicious but small number still goes through: double opt-in keeps robots off the list
}
// Asks Cloudflare whether the human check was passed. If Cloudflare cannot be reached, let the person through rather than lose them.
export async function verifyTurnstile(token, secret, ip, fetchFn = fetch) {
  if (!token) return false;
  try {
    const r = await fetchFn('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: new URLSearchParams({ secret, response: token, remoteip: ip }), signal: AbortSignal.timeout(5000) });
    return !!(await r.json()).success;
  } catch (e) { console.error('Turnstile check unavailable, letting the signup through:', e.message); return true; }
}
