// Event reminders, run by the worker every minute: the day before, one hour before, and the replay when it is ready.
// Each person gets each email once (the reminded_ and replay_sent columns), in their own time zone wording.
import { q } from './db.js';
import { SITE } from './mail.js';
import { fmtTime, emailReminder, emailReplay } from './event-logic.js';

const link = r => `${SITE}/e/${r.token}`;
async function claim(sql, build) {
  const { rows } = await q(sql);
  for (const r of rows) { const m = build(r); await q(`INSERT INTO email_queue(registration_id,kind,subject,html) VALUES($1,'event',$2,$3)`, [r.id, m.subject, m.body]); }
  return rows.length;
}
const EV_COLS = `r.id, r.token, r.tz, e.title, e.kind, e.starts_at, e.tz AS etz`;
export async function queueEventEmails() {
  // Day before: anyone who registered at least 12 hours before the reminder would go out.
  const a = await claim(`WITH c AS (UPDATE event_registrations r SET reminded_24h=now() FROM events e WHERE e.id=r.event_id AND r.reminded_24h IS NULL AND NOT r.emails_off
      AND e.starts_at BETWEEN now()+interval '2 hours' AND now()+interval '24 hours' AND r.created_at < e.starts_at - interval '36 hours' RETURNING ${EV_COLS}) SELECT * FROM c`,
  r => emailReminder(r, link(r), fmtTime(r.starts_at, r.tz || r.etz), '24h'));
  // One hour before: anyone who registered more than 30 minutes earlier.
  const b = await claim(`WITH c AS (UPDATE event_registrations r SET reminded_1h=now() FROM events e WHERE e.id=r.event_id AND r.reminded_1h IS NULL AND NOT r.emails_off
      AND e.starts_at BETWEEN now()+interval '5 minutes' AND now()+interval '65 minutes' AND r.created_at < now() - interval '30 minutes' RETURNING ${EV_COLS}) SELECT * FROM c`,
  r => emailReminder(r, link(r), fmtTime(r.starts_at, r.tz || r.etz), '1h'));
  // Replay: once it exists, to everyone who registered before the end (people who register later get their link straight away).
  const c = await claim(`WITH c AS (UPDATE event_registrations r SET replay_sent=now() FROM events e WHERE e.id=r.event_id AND r.replay_sent IS NULL AND NOT r.emails_off AND e.replay_on
      AND (e.replay_url IS NOT NULL OR (e.kind='prerecorded' AND e.video_url IS NOT NULL)) AND now() > e.starts_at + make_interval(mins=>e.duration_min) + interval '30 minutes'
      AND now() < e.starts_at + interval '21 days' AND r.created_at < e.starts_at + make_interval(mins=>e.duration_min) RETURNING ${EV_COLS}) SELECT * FROM c`,
  r => emailReplay(r, link(r)));
  return a + b + c;
}
