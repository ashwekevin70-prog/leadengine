// One-time update (Dec 2026): "Pastor" and "Bishop" with capital letters in the follow-up emails.
// Only emails whose words match a ready-made email exactly (apart from these capitals) are changed, so an
// email edited in the admin is never touched. Edited emails are listed in a report on the Sequence page.
import * as V2 from './sequence-v2.js';
import * as V3 from './sequence-v3.js';
import * as V4 from './sequence-v4.js';
import * as V5 from './sequence-v5.js';
import * as FX from './sequence-fixes.js';

const RX = /(?<![A-Za-z0-9_'"`./\-])(pastor|bishop)(?=s?\b|'s\b|s'\B)/g;
export const capitals = t => (t == null ? t : String(t).replace(RX, w => w[0].toUpperCase() + w.slice(1)));
const BOX = '\n\n{{SHARE_BOX}}';
const norm = t => String(t ?? '').replace(/\r/g, '').split('\n').map(l => l.trimEnd()).join('\n').trim();
const key = t => norm(capitals(String(t ?? '').endsWith(BOX) ? String(t).slice(0, -BOX.length) : t));

// Every text the app has ever shipped for a follow-up email, with the later one-line fixes applied too.
export function shippedTexts() {
  const out = new Set(), fixes = [...(V4.PS_FIX || []), ...(V4.NEXT_LINE || []), ...(V5.LINE_FIX || [])];
  const add = s => { if (typeof s !== 'string' || s.length < 3) return; let t = s; out.add(key(t)); for (const [a, b] of fixes) if (t.includes(a)) { t = t.split(a).join(b); out.add(key(t)); } };
  const walk = (v, d = 0) => { if (d > 6 || v == null) return; if (typeof v === 'string') return add(v); if (typeof v === 'object') for (const x of Object.values(v)) walk(x, d + 1); };
  for (const m of [V2, V3, V4, V5, FX]) walk(m);
  return out;
}

export async function capitaliseEmails(pool) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const { rowCount: first } = await c.query(`INSERT INTO app_flags(name) VALUES('pastor-capitals-2026-12') ON CONFLICT DO NOTHING`);
    if (!first) { await c.query('ROLLBACK'); return null; }
    const known = shippedTexts(), fields = ['subject', 'preheader', 'body', 'buyer_subject', 'buyer_body'];
    const changed = [], kept = [];
    let queued = 0;
    for (const st of (await c.query('SELECT * FROM sequence_steps ORDER BY day_offset, id')).rows) {
      const need = fields.filter(f => st[f] && capitals(st[f]) !== st[f]);
      if (!need.length) continue;
      if (need.some(f => !known.has(key(st[f])))) { kept.push(`day ${st.day_offset}: ${st.subject}`); continue; }
      const nv = Object.fromEntries(fields.map(f => [f, capitals(st[f])]));
      await c.query('UPDATE sequence_steps SET subject=$2, preheader=$3, body=$4, buyer_subject=$5, buyer_body=$6 WHERE id=$1', [st.id, nv.subject, nv.preheader, nv.body, nv.buyer_subject, nv.buyer_body]);
      // Emails waiting to go out for this step: same change, only where their words still match.
      for (const e of (await c.query(`SELECT id, subject, preheader, html FROM email_queue WHERE step_id=$1 AND kind='drip' AND status IN ('queued','held')`, [st.id])).rows) {
        const ok = [e.subject, e.html].every(t => !t || known.has(key(t)) || capitals(t) === t);
        if (!ok) continue;
        const r = await c.query('UPDATE email_queue SET subject=$2, preheader=$3, html=$4 WHERE id=$1 AND (subject IS DISTINCT FROM $2 OR preheader IS DISTINCT FROM $3 OR html IS DISTINCT FROM $4)', [e.id, capitals(e.subject), capitals(e.preheader), capitals(e.html)]);
        queued += r.rowCount;
      }
      changed.push(st.subject);
    }
    const report = `Pastor and Bishop now have capital letters in ${changed.length} follow-up emails (${queued} waiting emails updated).`
      + (kept.length ? ` You had edited these, so they were left for you to change: ${kept.join('; ')}.` : '');
    await c.query(`INSERT INTO ad_settings(key,value) VALUES('pastor_caps_report',$1) ON CONFLICT(key) DO UPDATE SET value=$1, updated_at=now()`, [report]);
    // The published blog post Kevin asked for, "Can Your Church Run for Two Weeks Without You?".
    const blog = (await c.query(`SELECT id, title, excerpt, body FROM blog_posts WHERE title ILIKE 'Can Your Church Run for Two Weeks%'`)).rows;
    let posts = 0;
    for (const p of blog) posts += (await c.query('UPDATE blog_posts SET title=$2, excerpt=$3, body=$4 WHERE id=$1 AND (title<>$2 OR excerpt IS DISTINCT FROM $3 OR body<>$4)', [p.id, capitals(p.title), capitals(p.excerpt), capitals(p.body)])).rowCount;
    await c.query('COMMIT');
    return { changed: changed.length, queued, kept, posts, report };
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
}
