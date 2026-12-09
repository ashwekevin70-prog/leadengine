// Runs with every database update (src/migrate.js). Replaces the original 5 follow-up emails with version 2,
// but only if the server still has exactly the original 5, unedited. Anything you changed in Admin > Drip sequence is left alone.
import crypto from 'node:crypto';
import { ORIGINAL_FINGERPRINTS, STEPS_V2, LIBRARY_OLD } from './sequence-v2.js';
const md5 = s => crypto.createHash('md5').update(s).digest('hex');
export const isOriginal = rows => rows.length >= 3 && rows.length <= 6 && rows.every(r => ORIGINAL_FINGERPRINTS.includes(md5(r.body)));
export async function upgradeSequence(pool) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const { rows } = await c.query('SELECT id, day_offset, subject, body FROM sequence_steps ORDER BY id FOR UPDATE');
    if (!isOriginal(rows)) { await c.query('ROLLBACK'); return 0; }
    const oldIds = rows.map(r => r.id);
    // Emails still waiting from the old steps are replaced. Emails already sent stay as they are.
    await c.query(`DELETE FROM email_queue WHERE status='queued' AND kind='drip' AND step_id = ANY($1)`, [oldIds]);
    await c.query('DELETE FROM sequence_steps WHERE id = ANY($1)', [oldIds]);
    for (const s of STEPS_V2) await c.query('INSERT INTO sequence_steps(day_offset,subject,body,skip_tag,buyer_subject,buyer_body) VALUES($1,$2,$3,$4,$5,$6)', [s.day, s.subject, s.body, s.skip_tag, s.buyer_subject || null, s.buyer_body || null]);
    // People in the middle of the old sequence get the new emails whose day has not come yet. Nothing is sent twice or late.
    await c.query(`INSERT INTO email_queue(subscriber_id,kind,subject,html,scheduled_at,step_id)
      SELECT sb.id,'drip',st.subject,st.body,sb.confirmed_at+make_interval(days=>st.day_offset),st.id FROM subscribers sb CROSS JOIN sequence_steps st
      WHERE sb.status='subscribed' AND sb.confirmed_at IS NOT NULL AND sb.confirmed_at+make_interval(days=>st.day_offset) > now()`);
    await c.query('COMMIT'); return STEPS_V2.length;
  } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
}

// Refresh ready-made emails that were added from the library and never edited (body still matches an older wording).
// Emails waiting in the queue for those steps get the new text too. Returns how many emails were refreshed.
export async function refreshLibrary(pool) {
  let n = 0;
  for (const s of STEPS_V2) {
    const old = LIBRARY_OLD[s.day]; if (!s.isNew || !old) continue;
    const { rows } = await pool.query('UPDATE sequence_steps SET body=$1 WHERE md5(body)=ANY($2) AND lower(trim(subject))=lower(trim($3)) RETURNING id', [s.body, old, s.subject]);
    if (!rows.length) continue; n += rows.length;
    await pool.query(`UPDATE email_queue SET html=$1 WHERE status='queued' AND kind='drip' AND step_id=ANY($2) AND md5(html)=ANY($3)`, [s.body, rows.map(r => r.id), old]);
  }
  return n;
}

// One-time review fixes (src/sequence-fixes.js). Matches each email by subject, day and exact text, so an email
// changed in the admin since the review is never touched. Emails waiting in the queue for it get the new
// subject, text and day too. Returns how many emails were fixed.
import { FIXES_2026_12 } from './sequence-fixes.js';
const norm = t => String(t).replace(/\r/g, '').split('\n').map(l => l.trimEnd()).join('\n').trim();
export async function applyReviewFixes(pool) {
  let n = 0;
  const { rows } = await pool.query('SELECT id, day_offset, subject, body FROM sequence_steps');
  for (const f of FIXES_2026_12) {
    const hit = rows.filter(r => r.day_offset === f.day && r.subject.trim() === f.subject && norm(r.body) === norm(f.before));
    for (const r of hit) {
      const t = f.to;
      await pool.query('UPDATE sequence_steps SET day_offset=$2, subject=$3, body=$4, skip_tag=$5 WHERE id=$1', [r.id, t.day, t.subject, t.body, t.skip_tag]);
      await pool.query(`UPDATE email_queue e SET subject=$2, html=$3, scheduled_at=s.confirmed_at+make_interval(days=>$4)
        FROM subscribers s WHERE e.subscriber_id=s.id AND e.step_id=$1 AND e.status='queued'`, [r.id, t.subject, t.body, t.day]);
      n++;
    }
  }
  return n;
}

// One-time (Dec 2026): fill the gap between day 12 and day 18 with the bundle week (days 13 to 17).
// Each email is added only if no email with the same subject exists. Runs once ever (app_flags), so an email
// you delete later does not come back. People already in the sequence get each one only if that day is still ahead.
export async function addBundleWeek(pool) {
  const c = await pool.connect(); let n = 0;
  try {
    await c.query('BEGIN');
    const { rowCount: first } = await c.query(`INSERT INTO app_flags(name) VALUES('bundle-week-2026-12') ON CONFLICT DO NOTHING`);
    const { rows } = await c.query('SELECT lower(trim(subject)) s FROM sequence_steps');
    if (first && rows.length) {
      const have = new Set(rows.map(r => r.s));
      for (const s of STEPS_V2.filter(x => x.day >= 13 && x.day <= 17)) {
        if (have.has(s.subject.trim().toLowerCase())) continue;
        const { rows: [st] } = await c.query('INSERT INTO sequence_steps(day_offset,subject,body,skip_tag,buyer_subject,buyer_body) VALUES($1,$2,$3,$4,$5,$6) RETURNING id', [s.day, s.subject, s.body, s.skip_tag, s.buyer_subject || null, s.buyer_body || null]);
        await c.query(`INSERT INTO email_queue(subscriber_id,kind,subject,html,scheduled_at,step_id) SELECT id,'drip',$2,$3,confirmed_at+make_interval(days=>$4),$1 FROM subscribers
          WHERE status='subscribed' AND confirmed_at IS NOT NULL AND confirmed_at+make_interval(days=>$4) > now()`, [st.id, s.subject, s.body, s.day]);
        n++;
      }
      // Kevin writes "Church" with a capital C: undo the small c from the review fixes.
      for (const t of ['sequence_steps SET body', `email_queue SET html`]) {
        const col = t.endsWith('body') ? 'body' : 'html';
        await c.query(`UPDATE ${t}=replace(${col},'your church become stable','your Church become stable') WHERE ${col} LIKE '%your church become stable%'`);
      }
    }
    await c.query('COMMIT'); return n;
  } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
}

// One-time (Dec 2026): give the bundle emails a version for people who already bought, so buyers get a lesson
// that fits them on those days instead of nothing. Matched by subject; only fills an empty buyer version.
export async function addBuyerVersions(pool) {
  const { rowCount: first } = await pool.query(`INSERT INTO app_flags(name) VALUES('buyer-versions-2026-12') ON CONFLICT DO NOTHING`);
  if (!first) return 0;
  let n = 0;
  for (const s of STEPS_V2.filter(x => x.buyer_body)) n += (await pool.query(`UPDATE sequence_steps SET buyer_subject=$2, buyer_body=$3
    WHERE lower(trim(subject))=lower(trim($1)) AND coalesce(trim(buyer_body),'')=''`, [s.subject, s.buyer_subject || null, s.buyer_body])).rowCount;
  return n;
}

// Bring unedited buyer versions up to the current wording (BUYER_OLD holds fingerprints of earlier wording).
import { BUYER_OLD } from './sequence-v2.js';
export async function refreshBuyerVersions(pool) {
  let n = 0;
  for (const s of STEPS_V2) {
    const old = BUYER_OLD[s.day]; if (!old || !s.buyer_body) continue;
    n += (await pool.query('UPDATE sequence_steps SET buyer_body=$1 WHERE md5(buyer_body)=ANY($2) AND lower(trim(subject))=lower(trim($3))', [s.buyer_body, old, s.subject])).rowCount;
  }
  return n;
}
