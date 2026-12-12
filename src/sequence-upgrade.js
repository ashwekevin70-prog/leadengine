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

// One-time (Dec 2026): merge the Six Roots series (sequence-v3.js) for the updated book with the scorecard.
// Only emails still exactly as they were written are retired, moved or reworded. Anything you edited in
// Admin > Drip sequence stays as it is, and is listed on that page so you can decide. Runs once ever (app_flags).
// People already in the sequence get each new email only if its day is still ahead of them. Imported contacts
// (on hold until you switch them on) get the whole series, timed from the day you switch them on.
import { SIX_ROOTS, RETIRE_V2, MOVE_V2, FELIX } from './sequence-v3.js';
const same = (a, b) => norm(a).toLowerCase() === norm(b).toLowerCase();
export async function addSixRoots(pool) {
  const c = await pool.connect(); const report = { retired: [], moved: [], kept: [], added: 0 };
  try {
    await c.query('BEGIN');
    const { rowCount: first } = await c.query(`INSERT INTO app_flags(name) VALUES('six-roots-2026-12') ON CONFLICT DO NOTHING`);
    if (!first) { await c.query('ROLLBACK'); return null; }
    const { rows } = await c.query('SELECT id, day_offset, subject, body FROM sequence_steps FOR UPDATE');
    const find = v => rows.find(r => r.subject.trim().toLowerCase() === v.subject.trim().toLowerCase());
    for (const day of RETIRE_V2) {
      const v = STEPS_V2.find(x => x.day === day), r = v && find(v); if (!r) continue;
      if (!same(r.body, v.body)) { report.kept.push(r.subject); continue; }
      await c.query(`UPDATE email_queue SET status='skipped' WHERE step_id=$1 AND status='queued'`, [r.id]);
      await c.query('DELETE FROM sequence_steps WHERE id=$1', [r.id]); report.retired.push(r.subject);
    }
    for (const [from, to] of Object.entries(MOVE_V2)) {
      const v = STEPS_V2.find(x => x.day === +from), r = v && find(v); if (!r) continue;
      if (!same(r.body, v.body)) { report.kept.push(r.subject); continue; }
      const felix = +from === 5, subject = felix ? FELIX.subject : r.subject, body = felix ? FELIX.body : r.body;
      await c.query('UPDATE sequence_steps SET day_offset=$2, subject=$3, body=$4 WHERE id=$1', [r.id, to, subject, body]);
      await c.query(`UPDATE email_queue e SET subject=$2, html=$3, scheduled_at=s.confirmed_at+make_interval(days=>$4) FROM subscribers s
        WHERE e.subscriber_id=s.id AND e.step_id=$1 AND e.status='queued'`, [r.id, subject, body, to]);
      report.moved.push(`${subject} (now day ${to})`);
    }
    const have = new Set((await c.query('SELECT lower(trim(subject)) s FROM sequence_steps')).rows.map(r => r.s));
    for (const s of SIX_ROOTS) {
      if (have.has(s.subject.trim().toLowerCase())) continue;
      const { rows: [st] } = await c.query('INSERT INTO sequence_steps(day_offset,subject,body,skip_tag,buyer_subject,buyer_body,preheader) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id', [s.day, s.subject, s.body, s.skip_tag, s.buyer_subject, s.buyer_body, s.preheader]);
      await c.query(`INSERT INTO email_queue(subscriber_id,kind,subject,html,scheduled_at,step_id,preheader) SELECT id,'drip',$2,$3,confirmed_at+make_interval(days=>$4),$1,$5 FROM subscribers
        WHERE status='subscribed' AND confirmed_at IS NOT NULL AND (confirmed_at+make_interval(days=>$4) > now()
          OR (source='import' AND EXISTS (SELECT 1 FROM email_queue q WHERE q.subscriber_id=subscribers.id AND q.status='queued')))`, [st.id, s.subject, s.body, s.day, s.preheader]);
      report.added++;
    }
    const text = `Six Roots series added on ${new Date().toISOString().slice(0, 10)}: ${report.added} new emails.`
      + (report.moved.length ? ` Moved after the series: ${report.moved.join('; ')}.` : '')
      + (report.retired.length ? ` Retired because the Six Roots now teach the same thing: ${report.retired.join('; ')}.` : '')
      + (report.kept.length ? ` You had edited these, so they were left exactly as they are. Check whether you still want them: ${report.kept.join('; ')}.` : '');
    await c.query(`INSERT INTO ad_settings(key,value) VALUES('six_roots_report',$1) ON CONFLICT(key) DO UPDATE SET value=$1, updated_at=now()`, [text]);
    await c.query('COMMIT'); return report;
  } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
}

// One-time (Dec 2026): the first two months (sequence-v4.js). Daily emails for the first 14 days, then every 2 days to day 60.
// Moves the Six Roots and three kept emails to their new days, makes way for four emails the new ones replace (their text
// is saved in ad_settings 'retired_emails' first), and adds the new letters. Only people who confirm from now on get the
// new letters: nobody already on the list is sent anything new, except imported contacts, who stay on hold until you
// switch them on. Runs once ever (app_flags).
import { MONTH_TWO, NEW_DAYS, MAKE_WAY, NEXT_LINE, PS_FIX } from './sequence-v4.js';
export async function addMonthTwo(pool) {
  const c = await pool.connect(); const report = { added: 0, moved: [], retired: [] };
  try {
    await c.query('BEGIN');
    const { rowCount: first } = await c.query(`INSERT INTO app_flags(name) VALUES('month-two-2026-12') ON CONFLICT DO NOTHING`);
    if (!first) { await c.query('ROLLBACK'); return null; }
    const { rows } = await c.query('SELECT * FROM sequence_steps FOR UPDATE');
    const gone = rows.filter(r => MAKE_WAY.some(rx => rx.test(r.subject.trim())));
    if (gone.length) {
      await c.query(`INSERT INTO ad_settings(key,value) VALUES('retired_emails',$1) ON CONFLICT(key) DO UPDATE SET value=$1, updated_at=now()`,
        [JSON.stringify(gone.map(r => ({ day: r.day_offset, subject: r.subject, body: r.body, skip_tag: r.skip_tag, buyer_subject: r.buyer_subject, buyer_body: r.buyer_body })))]);
      for (const r of gone) {
        await c.query(`UPDATE email_queue SET status='skipped' WHERE step_id=$1 AND status IN ('queued','held')`, [r.id]);
        await c.query('DELETE FROM sequence_steps WHERE id=$1', [r.id]); report.retired.push(r.subject);
      }
    }
    for (const r of rows.filter(x => !gone.includes(x))) {
      const hit = NEW_DAYS.find(([rx]) => rx.test(r.subject.trim()));
      let body = r.body, buyer = r.buyer_body;
      for (const [a, b] of NEXT_LINE) { body = body.split(a).join(b); if (buyer) buyer = buyer.split(a).join(b); }
      const day = hit ? hit[1] : r.day_offset;
      if (day === r.day_offset && body === r.body && buyer === r.buyer_body) continue;
      await c.query('UPDATE sequence_steps SET day_offset=$2, body=$3, buyer_body=$4 WHERE id=$1', [r.id, day, body, buyer]);
      await c.query(`UPDATE email_queue e SET html=CASE WHEN e.html=$4 THEN $3 ELSE e.html END, scheduled_at=s.confirmed_at+make_interval(days=>$2)
        FROM subscribers s WHERE e.subscriber_id=s.id AND e.step_id=$1 AND e.status IN ('queued','held')`, [r.id, day, body, r.body]);
      if (day !== r.day_offset) report.moved.push(`${r.subject} (day ${day})`);
    }
    const have = new Set((await c.query('SELECT lower(trim(subject)) s FROM sequence_steps')).rows.map(r => r.s));
    for (const s of MONTH_TWO) {
      if (have.has(s.subject.trim().toLowerCase())) continue;
      const { rows: [st] } = await c.query('INSERT INTO sequence_steps(day_offset,subject,body,skip_tag,buyer_subject,buyer_body,preheader) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id', [s.day, s.subject, s.body, s.skip_tag, s.buyer_subject, s.buyer_body, s.preheader]);
      await c.query(`INSERT INTO email_queue(subscriber_id,kind,subject,html,scheduled_at,step_id,preheader) SELECT id,'drip',$2,$3,confirmed_at+make_interval(days=>$4),$1,$5 FROM subscribers
        WHERE status='subscribed' AND source='import' AND EXISTS (SELECT 1 FROM email_queue q WHERE q.subscriber_id=subscribers.id AND q.status='queued')`, [st.id, s.subject, s.body, s.day, s.preheader]);
      report.added++;
    }
    const text = `Two-month follow-ups set up on ${new Date().toISOString().slice(0, 10)}: ${report.added} new letters (daily to day 14, then every 2 days to day 60). They go only to people who confirm from now on.`
      + (report.moved.length ? ` New days: ${report.moved.join('; ')}.` : '')
      + (report.retired.length ? ` Made way for the new letters (their text is saved and can be restored): ${report.retired.join('; ')}.` : '');
    await c.query(`INSERT INTO ad_settings(key,value) VALUES('month_two_report',$1) ON CONFLICT(key) DO UPDATE SET value=$1, updated_at=now()`, [text]);
    await c.query('COMMIT'); return report;
  } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
}

// Softer P.S. lines for the two-month letters: fewer "reply" asks. Swaps a line only where the old line is
// still there word for word (so your own edits stay), in the letters and in emails already waiting to send.
export async function fixMonthTwoPs(pool) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const { rowCount: first } = await c.query(`INSERT INTO app_flags(name) VALUES('month-two-ps-2026-12') ON CONFLICT DO NOTHING`);
    if (!first) { await c.query('ROLLBACK'); return null; }
    const ids = (await c.query(`SELECT id FROM sequence_steps WHERE subject=ANY($1)`, [MONTH_TWO.map(s => s.subject)])).rows.map(r => r.id);
    let steps = 0, queued = 0;
    for (const [a, b] of PS_FIX) {
      steps += (await c.query(`UPDATE sequence_steps SET body=replace(body,$1,$2), buyer_body=replace(buyer_body,$1,$2)
        WHERE id=ANY($3) AND (strpos(body,$1)>0 OR strpos(coalesce(buyer_body,''),$1)>0)`, [a, b, ids])).rowCount;
      queued += (await c.query(`UPDATE email_queue SET html=replace(html,$1,$2)
        WHERE step_id=ANY($3) AND status IN ('queued','held') AND kind='drip' AND strpos(html,$1)>0`, [a, b, ids])).rowCount;
    }
    await c.query('COMMIT');
    return { steps, queued };
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
}

// "Pass it on" box ({{SHARE_BOX}}) at the end of three follow-ups spread over the two months, and the welcome email
// (app.js). Also links people who already joined through a share to the pastor who shared. Runs once ever.
import { REF_SQL } from './share.js';
export const SHARE_LETTERS = ['Pastor, who is pastoring you?', 'Build a praying team', 'What comes next from me'];
export async function addShareBox(pool) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const { rowCount: first } = await c.query(`INSERT INTO app_flags(name) VALUES('share-box-2026-12') ON CONFLICT DO NOTHING`);
    if (!first) { await c.query('ROLLBACK'); return null; }
    const BOX = '\n\n{{SHARE_BOX}}';
    const ids = (await c.query(`UPDATE sequence_steps SET body=body||$1, buyer_body=CASE WHEN buyer_body IS NULL OR buyer_body='' THEN buyer_body ELSE buyer_body||$1 END
      WHERE subject=ANY($2) AND strpos(body,'{{SHARE_BOX}}')=0 RETURNING id`, [BOX, SHARE_LETTERS])).rows.map(r => r.id);
    const queued = (await c.query(`UPDATE email_queue SET html=html||$1 WHERE step_id=ANY($2) AND kind='drip' AND status IN ('queued','held') AND strpos(html,'{{SHARE_BOX}}')=0`, [BOX, ids])).rowCount;
    const linked = (await c.query(`UPDATE subscribers s SET referred_by=r.id FROM subscribers r
      WHERE lower(s.utm_source)='referral' AND s.referred_by IS NULL AND s.utm_content ~ '^[0-9a-f]{10}$' AND r.id<>s.id
        AND ${REF_SQL.replace('$SECRET', '$1')} = s.utm_content`, [String(process.env.CLICK_SECRET || '')])).rowCount;
    await c.query('COMMIT');
    return { letters: ids.length, queued, linked };
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
}

// Stronger two-month letters (sequence-v5.js). Each replaces its first version only where that letter is still word
// for word as first sent (a "Pass it on" box at the end is kept). Edited letters stay as they are and are listed.
import { LETTERS } from './sequence-v5.js';
export async function upgradeLetters(pool) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const { rowCount: first } = await c.query(`INSERT INTO app_flags(name) VALUES('letters-v5-2026-12') ON CONFLICT DO NOTHING`);
    if (!first) { await c.query('ROLLBACK'); return null; }
    const BOX = '\n\n{{SHARE_BOX}}', strip = t => String(t ?? '').endsWith(BOX) ? [String(t).slice(0, -BOX.length), BOX] : [String(t ?? ''), ''];
    const upgraded = [], kept = [];
    for (const n of LETTERS) {
      const o = MONTH_TWO.find(x => x.day === n.day); if (!o) continue;
      for (const st of (await c.query(`SELECT * FROM sequence_steps WHERE subject=$1`, [o.subject])).rows) {
        const [body, box] = strip(st.body);
        if (body !== o.body) { kept.push(st.subject); continue; }
        const [bb, bbox] = strip(st.buyer_body), buyer = n.buyer_body && (!st.buyer_body || bb === o.buyer_body) ? n.buyer_body + bbox : st.buyer_body;
        await c.query(`UPDATE sequence_steps SET subject=$2, preheader=$3, body=$4, buyer_body=$5 WHERE id=$1`, [st.id, n.subject, n.preheader, n.body + box, buyer]);
        await c.query(`UPDATE email_queue SET subject=$2, preheader=$3, html=CASE WHEN html=$4 THEN $5 ELSE $6 END
          WHERE step_id=$1 AND kind='drip' AND status IN ('queued','held') AND html IN ($4, $7)`, [st.id, n.subject, n.preheader, o.body, n.body, n.body + BOX, o.body + BOX]);
        upgraded.push(n.subject);
      }
    }
    const report = `Stronger follow-up letters set up on ${new Date().toISOString().slice(0, 10)}: ${upgraded.length} letters rewritten with deeper teaching, and the first letter now sends the online scorecard.`
      + (kept.length ? ` Left as you edited them: ${kept.join('; ')}.` : '');
    await c.query(`INSERT INTO ad_settings(key,value) VALUES('letters_v5_report',$1) ON CONFLICT(key) DO UPDATE SET value=$1, updated_at=now()`, [report]);
    await c.query('COMMIT');
    return { upgraded: upgraded.length, kept };
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
}

// Small wording changes to the stronger letters (LINE_FIX in sequence-v5.js): a line is swapped only where it is
// still word for word, in the letters and in emails waiting to send. Runs once.
import { LINE_FIX } from './sequence-v5.js';
export async function fixLetterLines(pool) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const { rowCount: first } = await c.query(`INSERT INTO app_flags(name) VALUES('letters-v5-lines-1') ON CONFLICT DO NOTHING`);
    if (!first) { await c.query('ROLLBACK'); return null; }
    const ids = (await c.query(`SELECT id FROM sequence_steps WHERE subject=ANY($1)`, [LETTERS.map(l => l.subject)])).rows.map(r => r.id);
    let steps = 0, queued = 0;
    for (const [a, b] of LINE_FIX) {
      steps += (await c.query(`UPDATE sequence_steps SET body=replace(body,$1,$2) WHERE id=ANY($3) AND strpos(body,$1)>0`, [a, b, ids])).rowCount;
      queued += (await c.query(`UPDATE email_queue SET html=replace(html,$1,$2) WHERE step_id=ANY($3) AND kind='drip' AND status IN ('queued','held') AND strpos(html,$1)>0`, [a, b, ids])).rowCount;
    }
    await c.query('COMMIT');
    return { steps, queued };
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
}
