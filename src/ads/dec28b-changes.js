// Kevin, Dec 28 (later the same morning): keep the total at ₦12,000 a day for this week:
// ₦10,000 for the website (signup page) ad set and ₦2,000 for the Facebook form test. The cap stays ₦15,000.
import { q } from '../db.js';
import { executeAction } from './engine.js';

const CAMP = 'Nigeria: Prayer and Moses, black, checklist and yellow';
export async function dec28bChanges() {
  const f = await q(`INSERT INTO app_flags(name) VALUES('ads-dec28b-changes') ON CONFLICT DO NOTHING`); if (!f.rowCount) return null;
  const { rows: [camp] } = await q(`SELECT * FROM ad_campaigns WHERE platform='meta' AND name=$1 AND ext_id IS NOT NULL`, [CAMP]); if (!camp) return 'campaign not found';
  const { rows: [set] } = await q(`SELECT * FROM ad_entities WHERE platform='meta' AND kind='adset' AND campaign_ext=$1 AND status='ACTIVE' ORDER BY updated_at DESC LIMIT 1`, [camp.ext_id]); if (!set) return 'ad set not found';
  await q(`UPDATE ad_actions SET status='rejected', decided_at=now(), result='Kevin set the total to ₦12,000 for this week' WHERE kind IN ('increase_budget','decrease_budget') AND status='proposed'`);
  const { rows: [a] } = await q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,params,reason,status,needs_approval,decided_at)
    VALUES('meta','decrease_budget','adset',$1,$2,$3,'Kevin on Dec 28: ₦12,000 a day in total this week, ₦10,000 here and ₦2,000 for the Facebook form test','approved',true,now()) RETURNING id`,
    [set.ext_id, set.name, JSON.stringify({ from: 12000, to: 10000 })]);
  await executeAction(a.id);
  await q(`UPDATE ad_campaigns SET daily_budget=10000, plan=jsonb_set(plan,'{adsets,0,daily_budget}','10000'), updated_at=now() WHERE id=$1`, [camp.id]);
  return (await q('SELECT kind, status, result FROM ad_actions WHERE id=$1', [a.id])).rows[0];
}
