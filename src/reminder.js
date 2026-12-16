// Two reminders for people who signed up but never clicked the confirmation link.
// Many first emails land in spam or promotions, or get missed. One friendly reminder wins back a share of them.
// Each person gets at most TWO reminders (by default 3 hours and 20 hours after signing up), only while still unconfirmed. Edit it at Admin > Drip sequence.
import crypto from 'node:crypto';
import { esc, toHtml } from './util.js';

export const DEFAULTS = {
  on: '1',
  hours: '3', // a same-day nudge: most people who will confirm do it within a few hours
  hours2: '20', // a second nudge the next day; 0 switches it off
  subject: '{{FirstName}}, your free {{Magnet}} is waiting',
  body: `Beloved {{FirstName}},

You asked for the free {{Magnet}}, but your email address is not confirmed yet, so we cannot send it to you.

Tap the link below to confirm. Your copy will be on its way straight away.`,
};
export const LIMITS = { minHours: 1, maxHours: 72, extraHours: 48, maxAgeDays: 7 };
export const clampHours = h => Math.min(LIMITS.maxHours, Math.max(LIMITS.minHours, Math.round(+h || +DEFAULTS.hours)));
// The second reminder: 0 means off; otherwise it must come at least an hour after the first.
export const clampHours2 = (h2, h1) => { const v = h2 === undefined || h2 === null || h2 === '' ? +DEFAULTS.hours2 : Math.round(+h2) || 0; return v <= 0 ? 0 : Math.min(LIMITS.maxHours, Math.max(clampHours(h1) + 1, v)); };

// {{Magnet}} is filled now; {{FirstName}} and {{Name}} are filled by the worker for each person.
const withMagnet = (t, magnet) => String(t).replace(/{{\s*Magnet\s*}}/gi, esc(magnet || 'resource'));
export const reminderSubject = (subject, magnet) => String(subject).replace(/{{\s*Magnet\s*}}/gi, magnet || 'resource');
// The confirm link (a plain link, so Gmail is less likely to file it under Promotions) is always added, so editing the text can never remove the link.
// Like the confirm email: the 4 digit book code in big numbers (for people who will not tap links; it works on the page
// where they signed up, if it is still open), then the link, and a copy of the link for phones where tapping fails.
export function reminderHtml({ body, token, site, magnet, code = '' }) {
  const link = `${site}/confirm/${token}`;
  return `${withMagnet(toHtml(body), magnet).replace(/the button below/gi, 'the link below')}`
    + (code ? `<p>Your book code is:</p><p style="font-size:36px;letter-spacing:8px;margin:10px 0"><b>${code}</b></p><p><b>Careful about clicking links in emails? That is wise. You do not need to click anything. If the page where you signed up is still open, just type the code there.</b></p><p>Or, if you prefer, tap the link below:</p>` : '')
    + `<p style="font-size:22px;margin:20px 0"><a href="${link}"><b>Tap here to get your book</b></a></p>`
    + `<p style="font-size:14px;color:#555">This link opens ${(/^https?:\/\/([^/]+)/.exec(link) || [, link])[1]}, the website where you signed up a moment ago. <b style="color:#111">It is safe to click.</b></p>`
    + `<p style="font-size:14px;color:#555">If tapping does not work, copy this link into your browser:<br>${link}</p>`
    + `<p style="font-size:13px;color:#666">If you did not sign up, simply ignore this email. You will not hear from us again.</p>`;
}

const q = async (...a) => (await import('./db.js')).q(...a);
const bookCode = t => String(1000 + parseInt(crypto.createHmac('sha256', process.env.CLICK_SECRET || 'x').update('code|' + t).digest('hex').slice(0, 8), 16) % 9000); // same as mail.js // loaded on first use, so the parts above can be tested without a database
const KEYS = ['on', 'hours', 'hours2', 'subject', 'body'];
export async function getReminder() {
  const { rows } = await q(`SELECT key, value FROM ad_settings WHERE key = ANY($1)`, [KEYS.map(k => 'reminder_' + k)]);
  const r = { ...DEFAULTS }; for (const x of rows) r[x.key.slice(9)] = x.value;
  return { on: r.on !== '0', hours: clampHours(r.hours), hours2: clampHours2(r.hours2, r.hours), subject: r.subject || DEFAULTS.subject, body: r.body || DEFAULTS.body };
}
export async function saveReminder(v) {
  const vals = { on: v.on ? '1' : '0', hours: String(clampHours(v.hours)), hours2: String(clampHours2(v.hours2, v.hours)), subject: String(v.subject || '').trim().slice(0, 200) || DEFAULTS.subject, body: String(v.body || '').trim().slice(0, 5000) || DEFAULTS.body };
  for (const k of KEYS) await q(`INSERT INTO ad_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=$2, updated_at=now()`, ['reminder_' + k, vals[k]]);
  return vals;
}

// Queues reminders. First: people who signed up between `hours` and `hours + 48` hours ago and are still pending.
// Second: people who already had the first, are still pending, and signed up between `hours2` and `hours2 + 48` hours ago.
// Marking the person and queueing the email happen in one statement, so nobody can get the same reminder twice.
// The upper limit stops very old signups (and everyone pending on the day this is first switched on) being emailed.
export async function queueReminders({ site = process.env.SITE_URL, magnet = process.env.LEAD_MAGNET_NAME, limit = 500 } = {}) {
  const R = await getReminder(); if (!R.on) return 0;
  const subject = reminderSubject(R.subject, magnet);
  let n = 0;
  const round = async (col, hours, extra) => {
    const { rows } = await q(`SELECT id, token::text FROM subscribers WHERE status='pending' AND ${col} IS NULL ${extra}
        AND created_at <= now() - make_interval(hours => $1) AND created_at > now() - make_interval(hours => $2) ORDER BY id LIMIT $3`, [hours, hours + LIMITS.extraHours, limit]);
    for (const s of rows) {
      const r = await q(`WITH m AS (UPDATE subscribers SET ${col}=now() WHERE id=$1 AND status='pending' AND ${col} IS NULL ${extra} RETURNING id)
        INSERT INTO email_queue(subscriber_id,kind,subject,html) SELECT id,'reminder',$2,$3 FROM m`, [s.id, subject, reminderHtml({ body: R.body, token: s.token, site, magnet, code: process.env.BOOK_CODE === '1' ? bookCode(s.token) : '' })]);
      n += r.rowCount;
    }
  };
  await round('reminded_at', R.hours, '');
  if (R.hours2) await round('reminded2_at', R.hours2, `AND reminded_at IS NOT NULL AND reminded_at < now() - interval '1 hour'`);
  return n;
}

// How well it works: reminders actually SENT (not skipped or failed), and how many of those people confirmed after it arrived.
export async function reminderStats(days = 30) {
  const { rows: [r] } = await q(`SELECT count(*) reminded, count(*) FILTER (WHERE s.confirmed_at > e.sent_at) confirmed_after,
      (SELECT count(*) FROM subscribers WHERE status='pending' AND reminded_at IS NULL) waiting
    FROM email_queue e JOIN subscribers s ON s.id = e.subscriber_id
    WHERE e.kind='reminder' AND e.status='sent' AND e.sent_at > now() - make_interval(days => $1)`, [days]);
  return { reminded: +r.reminded, confirmed_after: +r.confirmed_after, waiting: +r.waiting };
}
