import { q } from './db.js';
import { send, merge, toHtml, getQuota, alertAdmin } from './mail.js';
const RATE = +process.env.SES_RATE || 10;
let lastAlert = 0, lastFail = 0;
process.on('unhandledRejection', e => console.error('Unhandled', e));
async function paused() { // circuit breaker: pause if bounce or complaint rates climb
  const { rows: [r] } = await q(`SELECT (SELECT count(*) FROM email_queue WHERE status='sent' AND sent_at>now()-interval '7 days') sent,
   (SELECT count(*) FROM subscribers WHERE suppressed_reason='bounce' AND suppressed_at>now()-interval '7 days') b,
   (SELECT count(*) FROM subscribers WHERE suppressed_reason='complaint' AND suppressed_at>now()-interval '7 days') c`);
  if (+r.sent < 200) return false;
  const stop = r.b / r.sent > 0.02 || r.c / r.sent > 0.0005;
  if (stop) { console.error('CIRCUIT BREAKER: sending paused. Bounces', r.b, 'Complaints', r.c, 'Sent', r.sent);
    if (Date.now() - lastAlert > 6 * 3600e3) { lastAlert = Date.now(); alertAdmin('Sending paused by circuit breaker', `In the last 7 days: ${r.sent} sent, ${r.b} bounces, ${r.c} complaints. Check your list quality, then restart the worker.`); } }
  return stop;
}
async function tick() {
  await q(`UPDATE email_queue SET status='queued' WHERE status='sending' AND picked_at<now()-interval '10 minutes'`); // recover crashed jobs
  if (await paused()) return;
  const qt = await getQuota(); let n = RATE; // never exceed the real SES limits
  if (qt) { n = Math.min(RATE, Math.floor(qt.rate), Math.floor(qt.max - qt.sent)); if (n <= 0) return; }
  const { rows } = await q(`UPDATE email_queue SET status='sending', picked_at=now() WHERE id IN (SELECT id FROM email_queue WHERE status='queued'
   AND scheduled_at<=now() ORDER BY scheduled_at LIMIT $1 FOR UPDATE SKIP LOCKED) RETURNING *`, [n]);
  await Promise.all(rows.map(async j => {
    const { rows: [s] } = await q('SELECT * FROM subscribers WHERE id=$1', [j.subscriber_id]);
    if (!s || s.status !== 'subscribed') return q(`UPDATE email_queue SET status='skipped' WHERE id=$1`, [j.id]);
    try { await send(s.email, merge(j.subject, s), merge(toHtml(j.html), s), s.token); await q(`UPDATE email_queue SET status='sent', sent_at=now() WHERE id=$1`, [j.id]); }
    catch (e) { await q(`UPDATE email_queue SET attempts=attempts+1, status=CASE WHEN attempts+1>=3 THEN 'failed' ELSE 'queued' END, scheduled_at=now()+(attempts+1)*interval '10 minutes', error=$2 WHERE id=$1`, [j.id, String(e.message).slice(0, 300)]); }
  }));
}
setInterval(() => tick().catch(console.error), 1000);
console.log('Worker running at', RATE, 'emails/second');
setInterval(async () => { // alert if many sends are failing
  const { rows: [r] } = await q(`SELECT count(*) c FROM email_queue WHERE status='failed' AND picked_at>now()-interval '1 hour'`);
  if (+r.c > 20 && Date.now() - lastFail > 6 * 3600e3) { lastFail = Date.now(); alertAdmin('Many emails are failing', `${r.c} emails failed in the last hour. Check AWS credentials, SES status and your sending limits.`); }
}, 600000);
