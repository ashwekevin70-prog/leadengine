// Word of mouth. Each confirmed reader has a personal link to pass the free book to a fellow Pastor.
// Signups through it are tagged utm_source=referral (never counted as ad results); utm_content holds a short
// code for the person who shared, and the new person's referred_by is set to that sharer (Admin > Sharers).
import crypto from 'node:crypto';
import fs from 'node:fs';
export const GIFT_PATH = new URL('../files/gift.pdf', import.meta.url).pathname;
export const giftFile = () => fs.existsSync(GIFT_PATH);
const E = process.env;
export const refCode = id => crypto.createHash('sha256').update(String(E.CLICK_SECRET || '') + '|ref|' + id).digest('hex').slice(0, 10);
// No id (a test email): a plain link to the book, so nobody is wrongly credited.
export const shareLink = s => s.id ? `${E.SITE_URL}/?utm_source=referral&utm_medium=share&utm_content=${refCode(s.id)}` : `${E.SITE_URL}/`;
const shareText = s => `I found this free book helpful: "${E.LEAD_MAGNET_NAME || '23 Signs'}". It shows where a Church structure is quietly breaking and how to fix it. Get your free copy here: ${shareLink(s)}`;
export const shareBox = s => `<div style="margin-top:28px;padding:18px;border:1px solid #d9e2ec;border-radius:10px;background:#fff"><p style="font-size:17px;margin:0 0 6px"><b>${s.audience === 'worker' ? 'Send this to your Pastor' : 'Know a Pastor who needs this?'}</b></p>
<p style="margin:0 0 14px">${s.audience === 'worker' ? 'It is free for them too.' : 'Pass it on. It is free for them too.'}</p>${rewardLine()}<p style="margin:0"><a href="https://wa.me/?text=${encodeURIComponent(shareText(s))}" style="background:#1f8f4e;color:#fff;padding:11px 18px;border-radius:6px;text-decoration:none;display:inline-block;margin:0 8px 8px 0">Share on WhatsApp</a><a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareLink(s))}" style="background:#1a3a5c;color:#fff;padding:11px 18px;border-radius:6px;text-decoration:none;display:inline-block;margin:0 8px 8px 0">Share on Facebook</a></p></div>`;
// The SQL twin of refCode, so a code can be turned back into the person who shared it.
export const REF_SQL = `left(encode(sha256(convert_to($SECRET || '|ref|' || r.id, 'UTF8')), 'hex'), 10)`;
// Who owns this share code? null when the code is unknown.
export async function findSharer(q, code) {
  if (!/^[0-9a-f]{10}$/.test(String(code || ''))) return null;
  const { rows: [r] } = await q(`SELECT r.id FROM subscribers r WHERE ${REF_SQL.replace('$SECRET', '$2')} = $1 LIMIT 1`, [code, String(E.CLICK_SECRET || '')]);
  return r ? r.id : null;
}

// ---- Referral reward ----
// Admin > Sharers: on/off, how many confirmed friends earn the gift (goal), the gift's name and its link.
// Off until switched on with a gift link. Each time a friend confirms, the sharer gets a short "thank you, n of goal"
// email; on reaching the goal, the gift. Cached here so emails can mention it (both web and worker load it).
const plain = x => String(x ?? '').replace(/[{}<>]/g, '').replace(/\s+/g, ' ').trim();
const escH = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let REWARD = { on: false, goal: 3, gift: '', url: '' };
export const reward = () => REWARD;
export async function loadReward(q) {
  const { rows } = await q(`SELECT key, value FROM ad_settings WHERE key LIKE 'referral_%'`), v = Object.fromEntries(rows.map(r => [r.key, r.value]));
  // No link set: the gift file built into the system (files/gift.pdf), sent as a personal link only the sharer can open.
  const goal = Math.min(20, Math.max(1, parseInt(v.referral_goal) || 3)), url = /^https:\/\/\S+$/.test(v.referral_gift_url || '') ? v.referral_gift_url : giftFile() ? 'file' : '';
  REWARD = { on: v.referral_on === '1' && !!url && !!plain(v.referral_gift), goal, gift: plain(v.referral_gift), url };
  return REWARD;
}
export const rewardLine = () => REWARD.on ? `<p style="margin:0 0 14px;font-size:15px">When ${REWARD.goal} Pastors or leaders get their copy through your link, I will send you <b>${escH(REWARD.gift)}</b> free, as my thank you.</p>` : '';
// Called once when someone confirms. Returns what was queued (for tests): 'progress', 'gift', 'thanks' or null.
export async function rewardSharer(q, friendId) {
  const R = await loadReward(q);
  if (!R.on) return null;
  const { rows: [f] } = await q(`SELECT f.name, f.country, p.id pid, p.status, p.token ptoken FROM subscribers f JOIN subscribers p ON p.id=f.referred_by WHERE f.id=$1`, [friendId]);
  if (!f || f.status !== 'subscribed') return null;
  const { rows: [c] } = await q(`SELECT count(*)::int n FROM subscribers WHERE referred_by=$1 AND confirmed_at IS NOT NULL`, [f.pid]);
  const who = plain(f.name) || 'A Pastor', from = plain(f.country), n = c.n, SIG = '\n\nBlessings,\nKevin Ashwe\nThe School of the Local Church';
  const queue = (subject, body) => q(`INSERT INTO email_queue(subscriber_id,kind,subject,html) VALUES($1,'notice',$2,$3)`, [f.pid, subject, `Beloved {{FirstName}},\n\n${body}${SIG}`]);
  if (n >= R.goal) {
    const { rowCount } = await q(`INSERT INTO referral_rewards(sharer_id, gift) VALUES($1,$2) ON CONFLICT DO NOTHING`, [f.pid, R.gift]);
    if (rowCount) { await queue(`Your gift: ${R.gift}`, `${R.goal} Pastors and leaders now have "23 Signs" because you passed it on. The latest is ${who}${from ? ' from ' + from : ''}.\n\nThank you. As I promised, here is your gift, ${R.gift}:\n${R.url === 'file' ? `${E.SITE_URL}/gift/${f.ptoken}` : R.url}\n\nEvery Church that gets stronger through your sharing is fruit on your account.`); return 'gift'; }
    const { rows: [recent] } = await q(`SELECT 1 FROM email_queue WHERE subscriber_id=$1 AND kind='notice' AND subject LIKE '%through you%' AND scheduled_at > now()-interval '1 day' LIMIT 1`, [f.pid]);
    if (recent) return null; // at most one thank-you a day after the gift
    await queue(`${who} got the book through you`, `${who}${from ? ' from ' + from : ''} has just received "23 Signs" because you passed it on. That makes ${n} so far.\n\nThank you for helping another Church get stronger.`); return 'thanks';
  }
  await queue(`${who} got the book through you`, `Good news. ${who}${from ? ' from ' + from : ''} has just received "23 Signs" because you passed it on.\n\nThat is ${n} of ${R.goal}. When ${R.goal} Pastors or leaders get their copy through your link, I will send you ${R.gift} free, as my thank you.\n\n{{SHARE_BOX}}`);
  return 'progress';
}

// ---- When the "Pass it on" box appears ----
// Once readers have had a few days with the book: follow-ups from day 3, and newsletters to people who joined 3 or more days ago
// (Dec 28: moved from day 14, because readers are most grateful in the first days and 36 people had already joined by word of mouth).
// From then on every such email gets the box at the bottom (unless it already has {{SHARE_BOX}} in it). Before that,
// the welcome email and the first follow-ups never show it, even if {{SHARE_BOX}} was typed into them.
export const SETTLED_DAYS = 3;
const TAG_RE = /(?:<br\s*\/?>\s*)*{{\s*SHARE_BOX\s*}}/gi;
// Workers' follow-ups exist to pass the book on to their Pastor, so a box typed into them shows from the first day.
export function placeShareBox(html, { kind, day, confirmedAt, now = Date.now(), worker = false }) {
  if (!['welcome', 'drip', 'broadcast'].includes(kind)) return html;
  if (worker && kind === 'drip' && /{{\s*SHARE_BOX\s*}}/i.test(html)) return html;
  const age = confirmedAt ? (now - new Date(confirmedAt).getTime()) / 864e5 : 0;
  const settled = kind === 'drip' ? (day ?? age) >= SETTLED_DAYS : kind === 'broadcast' ? age >= SETTLED_DAYS : false;
  if (!settled) return html.replace(TAG_RE, '');
  return /{{\s*SHARE_BOX\s*}}/i.test(html) ? html : html + '{{SHARE_BOX}}';
}

// ---- Scorecard reminder ----
// Pastors who have not taken their own scorecard get a short P.S. with their link on follow-ups from day 2, every third
// day (2, 5, 8, 11 ...), until they take it. Not for Church workers (their letters point them to their Pastor), and not
// when the letter already has the scorecard link in it.
export const SCORECARD_PS = '<p style="margin-top:24px"><b>P.S.</b> Have you scored your Church yet? The free scorecard takes about 10 minutes. It shows which of the six roots to fix first, and you can ask your leaders to score the Church too and compare.</p>{{SCORECARD_LINK}}';
export function placeScorecardNudge(html, { kind, day, worker = false, hasScorecard = false }) {
  if (kind !== 'drip' || worker || hasScorecard || day == null || day < 2 || (day - 2) % 3 !== 0) return html;
  if (/{{\s*(TEAM_)?SCORECARD_LINK\s*}}/i.test(html)) return html;
  const m = html.match(/(?:<br\s*\/?>\s*)*{{\s*SHARE_BOX\s*}}/i);
  return m ? html.slice(0, m.index) + SCORECARD_PS + html.slice(m.index) : html + SCORECARD_PS;
}
