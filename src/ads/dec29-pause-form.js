// Kevin's approval (Dec 29, 2026): pause the Facebook form test. Its leads confirmed at 11% (2 of 18) against 56% from the
// landing page, about ₦1,030 per confirmed Pastor against about ₦190. The yellow Moses ad already runs in the landing page
// campaign, so nothing is added. Runs once in the ads worker, guarded by an app flag, and recorded in ad_actions.
import { q } from '../db.js';
import { executeAction } from './engine.js';

const TEST = 'Nigeria: Facebook form test, yellow ads';
export async function dec29PauseForm() {
  const f = await q(`INSERT INTO app_flags(name) VALUES('ads-dec29-pause-form') ON CONFLICT DO NOTHING`); if (!f.rowCount) return null;
  const { rows: [c] } = await q(`SELECT ext_id FROM ad_campaigns WHERE platform='meta' AND name=$1 AND ext_id IS NOT NULL`, [TEST]);
  if (!c) return 'form test campaign not found';
  const { rows: [a] } = await q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,params,reason,status,needs_approval,decided_at)
    VALUES('meta','pause','campaign',$1,$2,'{}',$3,'approved',true,now()) RETURNING id`,
    [c.ext_id, TEST, 'Approved by Kevin on Dec 29: 2 of 18 form leads confirmed (11%), about ₦1,030 per confirmed against about ₦190 on the landing page']);
  await executeAction(a.id);
  const { rows: [r] } = await q('SELECT status, result FROM ad_actions WHERE id=$1', [a.id]);
  return r;
}
