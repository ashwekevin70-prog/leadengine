// Kevin's approval (Dec 29, 2026), "if it's the best thing to do based on verifiable data": favour the yellow ads.
// 14 days in the Nigeria landing page ad set, cost per confirmed: yellow Moses ₦192, yellow prayer ₦218, black prayer ₦250,
// checklist prayer ₦250. Gamma-Poisson check: 99% chance yellow Moses beats black per confirmed (92% per reported Pastor),
// 92% for yellow prayer; checklist no better than black (54%). So black and checklist are paused and the ad set's
// budget goes to the two yellow ads. Runs once in the ads worker, guarded by an app flag; each pause is in ad_actions.
import { q } from '../db.js';
import { executeAction } from './engine.js';

const CAMP = 'Nigeria: Prayer and Moses, black, checklist and yellow';
const PAUSE = ['Prayer and fasting, black picture (your own ad)', 'Prayer and fasting, checklist picture (your own ad)'];
export async function dec29bFavourYellow() {
  const f = await q(`INSERT INTO app_flags(name) VALUES('ads-dec29b-favour-yellow') ON CONFLICT DO NOTHING`); if (!f.rowCount) return null;
  const { rows: [c] } = await q(`SELECT id, ext_id FROM ad_campaigns WHERE platform='meta' AND name=$1 AND ext_id IS NOT NULL`, [CAMP]);
  if (!c) return 'campaign not found';
  // Only if the yellow ads are live to take the budget.
  const { rows: live } = await q(`SELECT name FROM ad_entities WHERE platform='meta' AND kind='ad' AND campaign_ext=$1 AND status='ACTIVE' AND name LIKE '%yellow picture%'`, [c.ext_id]);
  if (!live.some(r => /Moses and Jethro, yellow/.test(r.name))) return 'yellow Moses ad is not live, nothing paused';
  const out = [];
  for (const angle of PAUSE) {
    const { rows: ads } = await q(`SELECT ext_id, name FROM ad_entities WHERE platform='meta' AND kind='ad' AND campaign_ext=$1 AND status='ACTIVE' AND name LIKE $2`, [c.ext_id, `%${angle}`]);
    for (const ad of ads) {
      const { rows: [a] } = await q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,params,reason,status,needs_approval,decided_at)
        VALUES('meta','pause','ad',$1,$2,'{}',$3,'approved',true,now()) RETURNING id`,
        [ad.ext_id, ad.name, 'Approved by Kevin on Dec 29: favour the yellow ads. This ad cost about ₦250 per confirmed; yellow Moses ₦192 (99% sure it is better), yellow prayer ₦218']);
      await executeAction(a.id);
      out.push((await q('SELECT status, result FROM ad_actions WHERE id=$1', [a.id])).rows[0]);
    }
    await q(`UPDATE ad_creatives SET status='paused' WHERE campaign_id=$1 AND angle=$2`, [c.id, angle]);
  }
  return out;
}
