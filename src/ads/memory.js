// The agent's long-term memory. Lessons are kept in the database for good, with the evidence behind them and how sure the
// agent is. They come from four places: what the owner teaches it, reviews of its own past decisions 7 days later,
// what the numbers prove over time (best angles, best countries) and the owner's "Remember this" in Ask the agent.
// Every time Claude writes ads, plans a campaign or answers a question, the strongest lessons are given to it.
import { q } from '../db.js';
import { num, money, ymd, addDays, ATTR_AT, FROM_AD_CONFIRMED } from './util.js';

const tidy = t => String(t || '').replace(/\s*[—–]\s*/g, ', ').replace(/\s+/g, ' ').trim().slice(0, 600);
const clamp = c => Math.max(0.05, Math.min(0.99, num(c) || 0.6));

export async function remember({ text, evidence = '', confidence = 0.7, source = 'owner', tags = [], kind = 'lesson' }) {
  text = tidy(text); if (text.length < 8) return null;
  const { rows: [m] } = await q(`INSERT INTO ad_memory(kind,text,evidence,confidence,source,tags) VALUES($1,$2,$3,$4,$5,$6)
    ON CONFLICT ((md5(lower(text)))) DO UPDATE SET evidence=CASE WHEN EXCLUDED.evidence<>'' THEN EXCLUDED.evidence ELSE ad_memory.evidence END,
      confidence=GREATEST(ad_memory.confidence, EXCLUDED.confidence), active=true, updated_at=now() RETURNING *`,
    [kind, text, tidy(evidence), clamp(confidence), source, tags]);
  return m;
}
// A fact the numbers keep updating (for example "the best angle is ..."): one row per tag, replaced as the evidence changes.
// If the owner pressed Forget on it, it stays switched off.
export async function upsertFact(tag, text, evidence, confidence) {
  text = tidy(text);
  const u = await q(`UPDATE ad_memory SET text=$2, evidence=$3, confidence=$4, updated_at=now() WHERE $1=ANY(tags) AND source='learned' RETURNING id`, [tag, text, tidy(evidence), clamp(confidence)]).catch(() => ({ rowCount: 0 }));
  if (!u.rowCount) await q(`INSERT INTO ad_memory(kind,text,evidence,confidence,source,tags) VALUES('fact',$2,$3,$4,'learned',ARRAY[$1]) ON CONFLICT DO NOTHING`, [tag, text, tidy(evidence), clamp(confidence)]);
}
export const forget = id => q('UPDATE ad_memory SET active=false, updated_at=now() WHERE id=$1', [+id || 0]);
export const restore = id => q('UPDATE ad_memory SET active=true, updated_at=now() WHERE id=$1', [+id || 0]);

// Owner rules first, then the strongest and freshest lessons. Old lessons fade slowly (half weight after about 4 months).
export async function recall(limit = 30) {
  const { rows } = await q(`SELECT * FROM ad_memory WHERE active ORDER BY (kind='rule') DESC,
    confidence * exp(-extract(epoch FROM now()-updated_at)/86400/180) DESC LIMIT $1`, [limit]);
  if (rows.length) q('UPDATE ad_memory SET uses=uses+1 WHERE id = ANY($1)', [rows.map(r => r.id)]).catch(() => {});
  return rows;
}
export const memoryLines = rows => rows.map(r => `- ${r.kind === 'rule' ? '[OWNER RULE] ' : ''}${r.text}${r.evidence ? ` (evidence: ${r.evidence})` : ''}${r.kind !== 'rule' ? ` [${Math.round(r.confidence * 100)}% sure]` : ''}`).join('\n');
export async function memoryText(limit = 30) { try { return memoryLines(await recall(limit)); } catch { return ''; } }

// ---- Reviewing past decisions ----
// 7 days after a change was made on the platform, compare the 7 days before with the 7 days after for the ad set it touched.
const REVIEW_KINDS = ['pause', 'enable', 'increase_budget', 'decrease_budget', 'set_bid', 'add_creatives'];
export function verdict(before, after) {
  const cb = before.confirmed ? before.spend / before.confirmed : Infinity, ca = after.confirmed ? after.spend / after.confirmed : Infinity;
  if (!Number.isFinite(cb) && !Number.isFinite(ca)) return { cb, ca, v: 'unclear' };
  if (ca < cb * 0.9) return { cb, ca, v: 'better' };
  if (ca > cb * 1.1) return { cb, ca, v: 'worse' };
  return { cb, ca, v: 'about the same' };
}
const VERB = { pause: 'Pausing', enable: 'Starting', increase_budget: 'Raising the budget of', decrease_budget: 'Lowering the budget of', set_bid: 'Setting a cost cap on', add_creatives: 'Adding new ads to' };
export function lessonFor(a, before, after) {
  const { cb, ca, v } = verdict(before, after), m = x => (Number.isFinite(x) ? money(x) : 'no result');
  const change = a.params?.from !== undefined ? ` (${money(num(a.params.from))} to ${money(num(a.params.to))} a day)` : a.params?.bid ? ` (cap ${money(num(a.params.bid))})` : '';
  return { v, cb, ca, text: `${VERB[a.kind] || a.kind} "${a.target_name}"${change} on ${ymd(new Date(a.executed_at))}: cost per confirmed went from ${m(cb)} to ${m(ca)} in the next 7 days (${v}).`,
    evidence: `7 days before: ${money(before.spend)} spent, ${before.confirmed} confirmed. 7 days after: ${money(after.spend)} spent, ${after.confirmed} confirmed.`,
    confidence: Math.min(0.9, 0.3 + (before.confirmed + after.confirmed) / 80) };
}
async function windowStats(platform, holder, from, to) {
  const { rows: [m] } = await q(`SELECT coalesce(sum(m.spend),0) spend FROM ad_metrics m JOIN ad_entities e ON e.platform=m.platform AND e.kind='ad' AND e.ext_id=m.ad_ext
    WHERE m.dim='ad' AND m.platform=$1 AND e.holder_ext=$2 AND m.day BETWEEN $3 AND $4`, [platform, holder, from, to]);
  const { rows: [f] } = await q(`SELECT count(*) FILTER (WHERE ${FROM_AD_CONFIRMED}) c FROM subscribers s WHERE s.utm_content IN (SELECT ext_id FROM ad_entities WHERE platform=$1 AND kind='ad' AND holder_ext=$2)
    AND ${ATTR_AT} >= $3::date AND ${ATTR_AT} < $4::date + 1`, [platform, holder, from, to]);
  return { spend: num(m.spend), confirmed: num(f.c) };
}
export async function reviewOutcomes() {
  const { rows } = await q(`SELECT * FROM ad_actions WHERE status='executed' AND reviewed_at IS NULL AND kind = ANY($1) AND executed_at < now() - interval '8 days' ORDER BY id LIMIT 30`, [REVIEW_KINDS]);
  let n = 0;
  for (const a of rows) {
    let holder = a.target_ext;
    if (a.target_kind === 'ad') holder = (await q(`SELECT holder_ext FROM ad_entities WHERE platform=$1 AND kind='ad' AND ext_id=$2`, [a.platform, a.target_ext])).rows[0]?.holder_ext || a.target_ext;
    if (a.kind === 'add_creatives') holder = null;
    const t = new Date(a.executed_at);
    if (!holder) { await q(`UPDATE ad_actions SET reviewed_at=now(), outcome=$2 WHERE id=$1`, [a.id, JSON.stringify({ v: 'unclear' })]); continue; }
    const before = await windowStats(a.platform, holder, ymd(addDays(t, -7)), ymd(addDays(t, -1))), after = await windowStats(a.platform, holder, ymd(addDays(t, 1)), ymd(addDays(t, 7)));
    const L = lessonFor(a, before, after);
    await q(`UPDATE ad_actions SET reviewed_at=now(), outcome=$2 WHERE id=$1`, [a.id, JSON.stringify({ before, after, v: L.v })]);
    if (L.v !== 'unclear' && before.spend + after.spend > 0) { await remember({ text: L.text, evidence: L.evidence, confidence: L.confidence, source: 'review', tags: ['review:' + a.kind] }); n++; }
  }
  // What kind of decision has worked for this account so far (last 6 months).
  const { rows: st } = await q(`SELECT kind, count(*) n, count(*) FILTER (WHERE outcome->>'v' IN ('better','about the same')) ok FROM ad_actions WHERE reviewed_at > now() - interval '180 days' AND outcome->>'v' <> 'unclear' GROUP BY 1`);
  for (const s of st) if (num(s.n) >= 3) await upsertFact('track:' + s.kind, `${VERB[s.kind] || s.kind} an ad set has kept or lowered the cost per confirmed in ${s.ok} of ${s.n} cases on this account.`, 'Reviews of past decisions, 7 days before and after', Math.min(0.9, 0.4 + num(s.n) / 40));
  return n;
}
