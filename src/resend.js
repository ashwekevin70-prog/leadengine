// Resend (resend.com): a second way to send email, used when Amazon SES is not ready.
// Pick the sender with EMAIL_PROVIDER=resend or EMAIL_PROVIDER=ses in .env.
// Bounces and complaints come back to /webhook/resend and stop further emails to that address.
import crypto from 'node:crypto';

export const resendConfigured = (e = process.env) => !!(e.RESEND_API_KEY && e.FROM);

// The JSON Resend expects. headers carries the one-click unsubscribe headers Gmail and Yahoo require.
export function resendBody({ from, to, replyTo, subject, html, text, headers }) {
  const b = { from, to: [to], subject };
  if (html) b.html = html;
  if (text) b.text = text;
  if (replyTo) b.reply_to = replyTo;
  if (headers && Object.keys(headers).length) b.headers = headers;
  return b;
}

export async function resendSend(msg, { key = process.env.RESEND_API_KEY, fetchFn = fetch } = {}) {
  const r = await fetchFn('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(resendBody(msg)),
  });
  if (!r.ok) {
    let m = ''; try { const j = await r.json(); m = j.message || j.name || ''; } catch { /* not JSON */ }
    throw new Error(`Resend ${r.status}${m ? ': ' + m : ''}`);
  }
  return r.json().catch(() => ({}));
}

// Webhook signature check (Resend signs webhooks the Svix way).
// The secret starts with whsec_; the rest is base64. The signature header holds one or more "v1,<base64>" values.
export function verifyResendWebhook(raw, h, secret, now = Date.now()) {
  if (!secret || !h.id || !h.timestamp || !h.signature) return false;
  const ts = +h.timestamp; if (!ts || Math.abs(now / 1000 - ts) > 300) return false; // older than 5 minutes: refuse (stops replays)
  let key; try { key = Buffer.from(String(secret).replace(/^whsec_/, ''), 'base64'); } catch { return false; }
  const want = crypto.createHmac('sha256', key).update(`${h.id}.${h.timestamp}.${raw}`).digest();
  return String(h.signature).split(' ').some(p => {
    const [v, s] = p.split(','); if (v !== 'v1' || !s) return false;
    const got = Buffer.from(s, 'base64'); return got.length === want.length && crypto.timingSafeEqual(got, want);
  });
}

// Which addresses to stop emailing, and why. Temporary bounces (full inbox, server busy) are ignored.
export function resendSuppressions(ev) {
  const to = [].concat(ev?.data?.to || []).map(x => String(x).toLowerCase().replace(/^.*<([^>]+)>.*$/, '$1').trim()).filter(Boolean);
  if (ev?.type === 'email.complained') return { why: 'complaint', emails: to };
  if (ev?.type === 'email.bounced') {
    const t = String(ev.data?.bounce?.type || 'Permanent').toLowerCase();
    if (t.startsWith('temp') || t === 'transient') return { why: '', emails: [] };
    return { why: 'bounce', emails: to };
  }
  return { why: '', emails: [] };
}
