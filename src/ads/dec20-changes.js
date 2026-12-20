// Kevin's approval (Dec 20, 2026), after the first week of the Nigeria campaign:
// 1. daily budget ₦8,400 to ₦10,000, 2. pause the Moses black ad (worst cost per confirmed),
// 3. add the Prayer words with the yellow picture (yellow had the lowest cost per confirmed), 4. no Audience Network.
// Runs once in the ads worker (it can reach Meta), guarded by an app flag. Each step is recorded in ad_actions, so the report shows it.
import { q } from '../db.js';
import { executeAction } from './engine.js';
import * as meta from './meta.js';

const CAMP = 'Nigeria: Prayer and Moses, black, checklist and yellow';
const act = async (kind, target_kind, target_ext, target_name, params, reason) => (await q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,params,reason,status,needs_approval,decided_at)
  VALUES('meta',$1,$2,$3,$4,$5,$6,'approved',true,now()) RETURNING id`, [kind, target_kind, target_ext, target_name, JSON.stringify(params), reason])).rows[0].id;
const note = (kind, name, status, result) => q(`INSERT INTO ad_actions(platform,kind,target_kind,target_name,reason,status,needs_approval,decided_at,executed_at,result)
  VALUES('meta',$1,'adset',$2,'Approved by Kevin on Dec 20',$3,true,now(),now(),$4)`, [kind, name, status, String(result).slice(0, 500)]);

const run = async id => { await executeAction(id); const { rows: [a] } = await q('SELECT kind, status, result FROM ad_actions WHERE id=$1', [id]); return a; };

export async function dec20Changes() {
  const f = await q(`INSERT INTO app_flags(name) VALUES('ads-dec20-changes') ON CONFLICT DO NOTHING`); if (!f.rowCount) return null;
  const { rows: [camp] } = await q(`SELECT * FROM ad_campaigns WHERE platform='meta' AND name=$1 AND ext_id IS NOT NULL`, [CAMP]); if (!camp) return 'campaign not found';
  const { rows: [set] } = await q(`SELECT * FROM ad_entities WHERE platform='meta' AND kind='adset' AND campaign_ext=$1 AND status='ACTIVE' ORDER BY updated_at DESC LIMIT 1`, [camp.ext_id]);
  const crs = (await q(`SELECT * FROM ad_creatives WHERE campaign_id=$1`, [camp.id])).rows, by = a => crs.find(c => c.angle === a);
  const out = [];
  // 1. Budget (the brain's own waiting suggestion is replaced by this one)
  if (set) {
    await q(`UPDATE ad_actions SET status='rejected', decided_at=now(), result='Replaced by Kevin''s approval of ₦10,000' WHERE kind='increase_budget' AND status='proposed'`);
    out.push(await run(await act('increase_budget', 'adset', set.ext_id, set.name, { from: +set.daily_budget, to: 10000 }, 'Approved by Kevin on Dec 20: 65% confirmed at ₦181 each on Dec 19')));
  }
  // 2. Pause Moses black
  const moses = by('Moses and Jethro, black picture (your own ad)');
  if (moses?.ext_id) { const r = await run(await act('pause', 'ad', moses.ext_id, `${set?.name || 'Nigeria'} | ${moses.angle}`, {}, 'Approved by Kevin on Dec 20: highest cost per confirmed (₦262)')); out.push(r);
    if (r?.status === 'executed') await q(`UPDATE ad_creatives SET status='paused' WHERE id=$1`, [moses.id]); }
  // 3. Prayer words with the yellow picture
  const prayer = by('Prayer and fasting, black picture (your own ad)');
  if (prayer && !by('Prayer and fasting, yellow picture (your own ad)')) {
    const yellow = u => String(u || '').replace('ad2-black', 'ad4-yellow');
    const { rows: [n] } = await q(`INSERT INTO ad_creatives(campaign_id,angle,headline,primary_text,description,cta,image_url,story_image_url,image_brief,policy_flags,status)
      VALUES($1,'Prayer and fasting, yellow picture (your own ad)',$2,$3,$4,$5,$6,$7,'Your own picture',$8,'approved') RETURNING id`,
      [camp.id, prayer.headline, prayer.primary_text, prayer.description, prayer.cta, yellow(prayer.image_url), yellow(prayer.story_image_url), JSON.stringify(prayer.policy_flags || [])]);
    out.push(await run(await act('add_creatives', 'campaign', String(camp.id), camp.name, { creative_ids: [n.id] }, 'Approved by Kevin on Dec 20: the yellow picture had the lowest cost per confirmed (₦111)')));
  }
  // 4. Facebook, Instagram and Messenger only (no Audience Network)
  if (set) try {
    await meta.setPlacements(set.ext_id, ['facebook', 'instagram', 'messenger']);
    const plan = { ...(camp.plan || {}), advantage_placements: false, adsets: (camp.plan?.adsets || []).map(a => ({ ...a, placements: ['facebook', 'instagram', 'messenger'] })) };
    await q(`UPDATE ad_campaigns SET plan=$2, daily_budget=10000, updated_at=now() WHERE id=$1`, [camp.id, JSON.stringify(plan)]);
    await note('placements', set.name, 'executed', 'Ads now show on Facebook, Instagram and Messenger only (Audience Network off)');
  } catch (e) { console.error('Placements', e); await note('placements', set.name, 'failed', e.message); }
  return out;
}
