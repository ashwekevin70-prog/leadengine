// One "do you still want your manual?" email for people who signed up long ago but never got our confirmation email
// (for example because sending was not connected yet when they signed up).
// Only people who filled a form themselves (landing page, Facebook/Instagram form, blog, review page). Never imported contacts.
// Each person gets it at most once, newest signups first, with a daily cap so it can not hurt a warming-up sender.
// Off until you switch it on at Admin > Drip sequence.
import { reminderHtml, reminderSubject } from './reminder.js';

export const SOURCES = ['landing', 'leadform', 'blog', 'website', 'review'];
export const RESCUE = { minDays: 30, maxDaily: 500, defaultDaily: 100 };
export const SUBJECT = '{{FirstName}}, do you still want your free {{Magnet}}?';
export const BODY = `Beloved {{FirstName}},

Some time ago you asked for our free {{Magnet}}. Our email did not reach you then, and I am sorry about that.

If you still want it, click the button below to confirm and get your copy straight away.

If not, simply ignore this email and you will not hear from us again.

Blessings,
Kevin Ashwe
The School of the Local Church`;
export const clampDaily = n => Math.min(RESCUE.maxDaily, Math.max(1, Math.round(+n || RESCUE.defaultDaily)));
export const rescueHtml = ({ token, site, magnet }) => reminderHtml({ body: BODY, token, site, magnet });

const q = async (...a) => (await import('./db.js')).q(...a); // loaded on first use, so the parts above can be tested without a database

export async function getRescue() {
  const { rows } = await q(`SELECT key, value FROM ad_settings WHERE key IN ('rescue_on','rescue_daily')`);
  const r = Object.fromEntries(rows.map(x => [x.key, x.value]));
  return { on: r.rescue_on === '1', daily: clampDaily(r.rescue_daily) };
}
export async function saveRescue(v) {
  const vals = { rescue_on: v.on ? '1' : '0', rescue_daily: String(clampDaily(v.daily)) };
  for (const [k, x] of Object.entries(vals)) await q(`INSERT INTO ad_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=$2, updated_at=now()`, [k, x]);
  return { on: vals.rescue_on === '1', daily: +vals.rescue_daily };
}

// Who can get it: still unconfirmed, signed up themselves over 30 days ago, never rescued,
// and never actually received a confirmation email or a reminder.
const ELIGIBLE = `s.status='pending' AND s.rescued_at IS NULL AND s.source = ANY($1) AND s.created_at <= now() - make_interval(days => ${RESCUE.minDays})
  AND NOT EXISTS (SELECT 1 FROM email_queue e WHERE e.subscriber_id=s.id AND e.kind IN ('confirm','reminder','rescue') AND e.status IN ('sent','queued','sending'))`;

export async function queueRescues({ site = process.env.SITE_URL, magnet = process.env.LEAD_MAGNET_NAME } = {}) {
  const R = await getRescue(); if (!R.on) return 0;
  const { rows: [d] } = await q(`SELECT count(*) n FROM subscribers WHERE rescued_at > now() - interval '1 day'`);
  const room = R.daily - +d.n; if (room <= 0) return 0;
  const { rows } = await q(`SELECT s.id, s.token::text FROM subscribers s WHERE ${ELIGIBLE} ORDER BY s.created_at DESC LIMIT $2`, [SOURCES, room]);
  let n = 0;
  for (const s of rows) {
    const r = await q(`WITH m AS (UPDATE subscribers SET rescued_at=now() WHERE id=$1 AND status='pending' AND rescued_at IS NULL RETURNING id)
      INSERT INTO email_queue(subscriber_id,kind,subject,html) SELECT id,'rescue',$2,$3 FROM m`, [s.id, reminderSubject(SUBJECT, magnet), rescueHtml({ token: s.token, site, magnet })]);
    n += r.rowCount;
  }
  return n;
}

export async function rescueStats() {
  const { rows: [r] } = await q(`SELECT (SELECT count(*) FROM subscribers s WHERE ${ELIGIBLE}) waiting,
      count(*) FILTER (WHERE e.status='sent') sent, count(*) FILTER (WHERE e.status='sent' AND s.confirmed_at > e.sent_at) confirmed_after
    FROM email_queue e JOIN subscribers s ON s.id=e.subscriber_id WHERE e.kind='rescue'`, [SOURCES]);
  return { waiting: +r.waiting, sent: +r.sent, confirmed_after: +r.confirmed_after };
}
