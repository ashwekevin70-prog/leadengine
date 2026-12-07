// Circuit breaker: stops sending when bounces or complaints climb.
// It looks at the last 7 days, or only since you last pressed "Resume sending" on the dashboard, whichever is shorter.
// (Restarting the worker does not reset it. The resume button does.)
export const LIMITS = { minSent: 200, bounce: 0.02, complaint: 0.0005 };
export const shouldPause = r => +r.sent >= LIMITS.minSent && (r.b / r.sent > LIMITS.bounce || r.c / r.sent > LIMITS.complaint);

const q = async (...a) => (await import('./db.js')).q(...a); // loaded on first use, so shouldPause can be tested without a database
export async function breakerState() {
  const { rows: [r] } = await q(`WITH w AS (SELECT GREATEST(now() - interval '7 days',
      coalesce((SELECT value::timestamptz FROM ad_settings WHERE key='breaker_resumed_at'), '-infinity'::timestamptz)) AS since)
    SELECT w.since,
      (SELECT count(*) FROM email_queue WHERE status='sent' AND sent_at > w.since) sent,
      (SELECT count(*) FROM subscribers WHERE suppressed_reason='bounce' AND suppressed_at > w.since) b,
      (SELECT count(*) FROM subscribers WHERE suppressed_reason='complaint' AND suppressed_at > w.since) c
    FROM w`);
  const s = { since: r.since, sent: +r.sent, b: +r.b, c: +r.c };
  return { ...s, paused: shouldPause(s) };
}
export const resumeBreaker = () => q(`INSERT INTO ad_settings(key,value) VALUES('breaker_resumed_at',$1) ON CONFLICT(key) DO UPDATE SET value=$1, updated_at=now()`, [new Date().toISOString()]);
