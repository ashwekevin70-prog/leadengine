// What every new lead gets once they are on the list: the welcome letter with the book link, then the follow-ups
// (Pastor or worker series, roles.js). Used when someone confirms, and when someone from your uploaded list asks for the book.
import { WELCOME } from './sequence-v3.js';
import { WORKER_WELCOME, isWorker } from './roles.js';
import { toHtml } from './util.js';

// A plain link, written like a personal letter: big coloured buttons make Gmail file the email under Promotions.
export const welcomeHtml = (s, W = WELCOME, site = process.env.SITE_URL) => toHtml(W.body).replace('{{BOOK_LINK}}', `Here is your copy: <a href="${site}/download/${s.token}">download the book here</a>`);

// c: a database client inside a transaction (or anything with .query).
export async function startNewLead(c, s) {
  const W = isWorker(s) ? WORKER_WELCOME : WELCOME;
  await c.query(`INSERT INTO email_queue(subscriber_id,kind,subject,html,preheader) VALUES($1,'welcome',$2,$3,$4)`, [s.id, W.subject, welcomeHtml(s, W), W.preheader]);
  await c.query(`INSERT INTO email_queue(subscriber_id,kind,subject,html,scheduled_at,step_id,preheader) SELECT $1,'drip',subject,body,now()+make_interval(days=>day_offset),id,nullif(preheader,'') FROM sequence_steps WHERE audience=$2`, [s.id, isWorker(s) ? 'worker' : 'pastor']);
}

// Someone from your uploaded list asks for the book themselves (signup page or Meta form).
// They stop being an uploaded lead and become a new lead: their waiting uploaded-list emails are cancelled,
// the book goes to them straight away, and they get the same follow-ups as every new lead. Meta is told, like any confirmed lead.
// Returns the updated person, or null if they were not an uploaded lead on the list.
export async function adoptImport(id, { source = 'landing', name = '', report = true } = {}) {
  const { pool } = await import('./db.js');
  const c = await pool.connect(); let s = null;
  try {
    await c.query('BEGIN');
    ({ rows: [s] } = await c.query(`UPDATE subscribers SET source=$2, status='subscribed', confirmed_at=now(), adopted_at=now(), name=CASE WHEN $3<>'' THEN $3 ELSE name END
      WHERE id=$1 AND source='import' AND status IN ('subscribed','inactive') RETURNING *`, [id, source, String(name || '').trim()]));
    if (s) {
      await c.query(`DELETE FROM email_queue WHERE subscriber_id=$1 AND status='queued' AND kind IN ('welcome','drip','broadcast','already','rescue')`, [id]);
      await startNewLead(c, s);
    }
    await c.query('COMMIT');
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  if (s && report) (await import('./ads/conversions.js')).onConfirmed(s.id).catch(console.error); // the hourly retry also catches it
  return s || null;
}
