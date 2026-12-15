// One reminder for people who signed up but never clicked the confirmation link.
// Many first emails land in spam or promotions, or get missed. One friendly reminder wins back a share of them.
// Each person gets at most ONE reminder, only while still unconfirmed. Edit it at Admin > Drip sequence.
import { esc, toHtml } from './util.js';

export const DEFAULTS = {
  on: '1',
  hours: '20', // about the same time of day as they signed up, a day later, but a few hours earlier
  subject: '{{FirstName}}, your free {{Magnet}} is waiting',
  body: `Beloved {{FirstName}},

You asked for the free {{Magnet}}, but your email address is not confirmed yet, so we cannot send it to you.

Tap the link below to confirm. Your copy will be on its way straight away.`,
};
export const LIMITS = { minHours: 6, maxHours: 72, extraHours: 48, maxAgeDays: 7 };
export const clampHours = h => Math.min(LIMITS.maxHours, Math.max(LIMITS.minHours, Math.round(+h || +DEFAULTS.hours)));

// {{Magnet}} is filled now; {{FirstName}} and {{Name}} are filled by the worker for each person.
const withMagnet = (t, magnet) => String(t).replace(/{{\s*Magnet\s*}}/gi, esc(magnet || 'resource'));
export const reminderSubject = (subject, magnet) => String(subject).replace(/{{\s*Magnet\s*}}/gi, magnet || 'resource');
// The confirm link (a plain link, so Gmail is less likely to file it under Promotions) is always added, so editing the text can never remove the link.
export function reminderHtml({ body, token, site, magnet }) {
  const link = `${site}/confirm/${token}`;
  return `${withMagnet(toHtml(body), magnet).replace(/the button below/gi, 'the link below')}<p><a href="${link}">Tap here to confirm and get the book</a></p><p style="font-size:13px;color:#666">If you did not sign up, simply ignore this email. You will not hear from us again.</p>`;
}

const q = async (...a) => (await import('./db.js')).q(...a); // loaded on first use, so the parts above can be tested without a database
const KEYS = ['on', 'hours', 'subject', 'body'];
export async function getReminder() {
  const { rows } = await q(`SELECT key, value FROM ad_settings WHERE key = ANY($1)`, [KEYS.map(k => 'reminder_' + k)]);
  const r = { ...DEFAULTS }; for (const x of rows) r[x.key.slice(9)] = x.value;
  return { on: r.on !== '0', hours: clampHours(r.hours), subject: r.subject || DEFAULTS.subject, body: r.body || DEFAULTS.body };
}
export async function saveReminder(v) {
  const vals = { on: v.on ? '1' : '0', hours: String(clampHours(v.hours)), subject: String(v.subject || '').trim().slice(0, 200) || DEFAULTS.subject, body: String(v.body || '').trim().slice(0, 5000) || DEFAULTS.body };
  for (const k of KEYS) await q(`INSERT INTO ad_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=$2, updated_at=now()`, ['reminder_' + k, vals[k]]);
  return vals;
}

// Queues reminders for people who signed up between `hours` and `hours + 48` hours ago and are still pending.
// Marking reminded_at and queueing the email happen in one statement, so nobody can get two.
// The upper limit stops very old signups (and everyone pending on the day this is first switched on) being emailed.
export async function queueReminders({ site = process.env.SITE_URL, magnet = process.env.LEAD_MAGNET_NAME, limit = 500 } = {}) {
  const R = await getReminder(); if (!R.on) return 0;
  const { rows } = await q(`SELECT id, token::text FROM subscribers WHERE status='pending' AND reminded_at IS NULL
      AND created_at <= now() - make_interval(hours => $1) AND created_at > now() - make_interval(hours => $2) ORDER BY id LIMIT $3`, [R.hours, R.hours + LIMITS.extraHours, limit]);
  let n = 0;
  for (const s of rows) {
    const r = await q(`WITH m AS (UPDATE subscribers SET reminded_at=now() WHERE id=$1 AND status='pending' AND reminded_at IS NULL RETURNING id)
      INSERT INTO email_queue(subscriber_id,kind,subject,html) SELECT id,'reminder',$2,$3 FROM m`, [s.id, reminderSubject(R.subject, magnet), reminderHtml({ body: R.body, token: s.token, site, magnet })]);
    n += r.rowCount;
  }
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
