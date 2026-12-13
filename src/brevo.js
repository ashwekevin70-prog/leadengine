// Brevo (brevo.com): a third way to send email, next to Amazon SES and Resend.
// Pick the sender with EMAIL_PROVIDER=brevo in .env.
// Bounces and spam complaints come back to /webhook/brevo?key=BREVO_WEBHOOK_SECRET and stop further emails to that address.
import crypto from 'node:crypto';

export const brevoConfigured = (e = process.env) => !!(e.BREVO_API_KEY && e.FROM);

// "Kevin Ashwe <hello@kevinashwe.com>" -> { name: 'Kevin Ashwe', email: 'hello@kevinashwe.com' }
export function parseAddress(a) {
  const s = String(a || '').trim(), m = s.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return m[1].trim() ? { name: m[1].trim(), email: m[2].trim() } : { email: m[2].trim() };
  return { email: s };
}

// The JSON Brevo expects. headers carries the one-click unsubscribe headers Gmail and Yahoo require.
export function brevoBody({ from, to, replyTo, subject, html, text, headers }) {
  const b = { sender: parseAddress(from), to: [{ email: to }], subject };
  if (html) b.htmlContent = html;
  if (text) b.textContent = text;
  if (replyTo) b.replyTo = parseAddress(replyTo);
  if (headers && Object.keys(headers).length) b.headers = headers;
  return JSON.parse(JSON.stringify(b));
}

export async function brevoSend(msg, { key = process.env.BREVO_API_KEY, fetchFn = fetch } = {}) {
  const r = await fetchFn('https://api.brevo.com/v3/smtp/email', {
    method: 'POST', headers: { 'api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(brevoBody(msg)),
  });
  if (!r.ok) {
    let m = ''; try { const j = await r.json(); m = j.message || j.code || ''; } catch { /* not JSON */ }
    throw new Error(`Brevo ${r.status}${m ? ': ' + m : ''}`);
  }
  return r.json().catch(() => ({}));
}

// The webhook URL carries a secret (?key=...), or Brevo sends it as a Bearer token. Anything else is refused.
export function verifyBrevoWebhook({ key, authorization }, secret) {
  if (!secret || String(secret).length < 16) return false;
  const given = String(key || '') || String(authorization || '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(given), b = Buffer.from(String(secret));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Which addresses to stop emailing, and why. Soft bounces (full inbox, server busy) are ignored.
// Brevo may send one event or a list of them.
export function brevoSuppressions(body) {
  const out = [];
  for (const ev of [].concat(body || [])) {
    const t = String(ev?.event || '').toLowerCase(), email = String(ev?.email || '').toLowerCase().trim();
    if (!email) continue;
    // Brevo has used several names for the same events over time (spam/complaint, hard_bounce/hardBounce, invalid_email/invalid).
    const k = t.replace(/[^a-z]/g, '');
    if (k === 'spam' || k === 'complaint') out.push({ why: 'complaint', email });
    else if (['hardbounce', 'hardbounced', 'invalidemail', 'invalid'].includes(k)) out.push({ why: 'bounce', email });
  }
  return out;
}
