// Kevin approved (Dec 30, 2026): on January 1, swap the two live yellow ads for copies whose words are right for
// the new year. Their text said "Fix it before the new year starts" (picture and words). The new copies say
// "early in the new year" and keep everything else. The new ads are added first; only if Meta accepts them
// are the old two paused. Waits until 1 Jan 2027, 7 am Lagos time; runs once (app flag), every step in ad_actions.
import { q } from '../db.js';
import { executeAction } from './engine.js';

const CAMP = 'Nigeria: Prayer and Moses, black, checklist and yellow', WHEN = Date.parse('2027-01-01T06:00:00Z');
const SWAPS = [
  ['Moses and Jethro, yellow picture (your own ad)', 'It is free. Get it today, and fix it before the new year starts.', 'It is free. Get it today, and fix it early in the new year.'],
  ['Prayer and fasting, yellow picture (your own ad)', 'Fix it before the new year starts, so 2027 does not look like 2026.', 'Fix it early in the new year, so 2027 does not look like 2026.'],
];
export const newAngle = a => a.replace(' (your own ad)', ', 2027 words (your own ad)');
export const newPic = u => String(u || '').replace('ad4-yellow-', 'ad4-yellow-2027-');
const act = async (kind, target_kind, target_ext, target_name, params, reason) => (await q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,params,reason,status,needs_approval,decided_at)
  VALUES('meta',$1,$2,$3,$4,$5,$6,'approved',true,now()) RETURNING id`, [kind, target_kind, target_ext, target_name, JSON.stringify(params), reason])).rows[0].id;
const run = async id => { await executeAction(id); return (await q('SELECT status, result FROM ad_actions WHERE id=$1', [id])).rows[0]; };

async function once() {
  if (Date.now() < WHEN) return false;
  const f = await q(`INSERT INTO app_flags(name) VALUES('ads-jan1-2027-words') ON CONFLICT DO NOTHING`); if (!f.rowCount) return true;
  const { rows: [c] } = await q(`SELECT id, name, ext_id FROM ad_campaigns WHERE platform='meta' AND name=$1 AND ext_id IS NOT NULL`, [CAMP]);
  if (!c) { console.log('Jan 1 words: campaign not found'); return true; }
  const out = [];
  for (const [angle, from, to] of SWAPS) {
    const { rows: [old] } = await q(`SELECT * FROM ad_creatives WHERE campaign_id=$1 AND angle=$2`, [c.id, angle]);
    if (!old || !old.primary_text.includes(from)) { out.push(`${angle}: skipped (not found or words already changed)`); continue; }
    const { rows: ads } = await q(`SELECT ext_id, name FROM ad_entities WHERE platform='meta' AND kind='ad' AND campaign_ext=$1 AND status='ACTIVE' AND name LIKE $2`, [c.ext_id, `%${angle}`]);
    if (!ads.length) { out.push(`${angle}: skipped (not running)`); continue; }
    const { rows: [n] } = await q(`INSERT INTO ad_creatives(campaign_id,angle,headline,primary_text,description,cta,image_url,story_image_url,image_brief,policy_flags,status)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'approved') RETURNING id`,
      [c.id, newAngle(angle), old.headline, old.primary_text.replace(from, to), old.description, old.cta, newPic(old.image_url), newPic(old.story_image_url), old.image_brief, JSON.stringify(old.policy_flags || [])]);
    const add = await run(await act('add_creatives', 'campaign', String(c.id), c.name, { creative_ids: [n.id] }, `Approved by Kevin on Dec 30: new-year words for "${angle}"`));
    out.push(add);
    if (add?.status !== 'executed') continue; // keep the old ad running if the new one did not go in
    for (const ad of ads) out.push(await run(await act('pause', 'ad', ad.ext_id, ad.name, {}, 'Approved by Kevin on Dec 30: replaced by the same ad with new-year words')));
    await q(`UPDATE ad_creatives SET status='paused' WHERE id=$1`, [old.id]);
  }
  console.log('Jan 1 2027 words', JSON.stringify(out));
  return true;
}
export function jan1Words() {
  const tick = () => once().then(done => { if (!done) setTimeout(tick, 10 * 60000); }, e => { console.error('Jan 1 words failed', e); });
  tick();
}
