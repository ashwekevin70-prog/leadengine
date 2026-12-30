// Kevin (Dec 30, 2026): "Launch when it's time. No need to wait for me." The Acts 6 draft goes live by itself:
//  - early, as soon as the yellow ads tire: the campaign's last 2 full days (Lagos) cost over ₦230 per confirmed
//    person, on at least ₦8,000 spent; or
//  - at the latest on 1 Jan 2027, 7:30 am Lagos (after the new-year words go in at 7 am), as fresh content.
// Only while the campaign is live and the ad is still a draft. Runs once (app flag), recorded in ad_actions.
import { q } from '../db.js';
import { executeAction } from './engine.js';
import { ANGLE } from './dec30-acts6-draft.js';

const CAMP = 'Nigeria: Prayer and Moses, black, checklist and yellow', LATEST = Date.parse('2027-01-01T06:30:00Z'), TIRED = 230, MIN_SPEND = 8000;
export function tired(spend, confirmed) { return spend >= MIN_SPEND && (confirmed === 0 || spend / confirmed > TIRED); }
const LAGOS_DAY = `(now() AT TIME ZONE 'Africa/Lagos')::date`;

async function check() {
  const { rows: [c] } = await q(`SELECT id, name, ext_id, status FROM ad_campaigns WHERE platform='meta' AND name=$1 AND ext_id IS NOT NULL`, [CAMP]);
  if (!c || c.status !== 'live') return false;
  const { rows: [cr] } = await q(`SELECT id FROM ad_creatives WHERE campaign_id=$1 AND angle=$2 AND status='draft'`, [c.id, ANGLE]);
  if (!cr) return true; // already launched, changed by hand, or not there: nothing more to do
  const { rows: [s] } = await q(`SELECT coalesce(sum(spend),0)::float spend FROM ad_metrics WHERE platform='meta' AND dim='ad' AND campaign_ext=$1 AND day >= ${LAGOS_DAY} - 2 AND day < ${LAGOS_DAY}`, [c.ext_id]);
  const { rows: [k] } = await q(`SELECT count(confirmed_at)::int confirmed FROM subscribers WHERE utm_campaign=$1 AND (created_at AT TIME ZONE 'Africa/Lagos')::date >= ${LAGOS_DAY} - 2 AND (created_at AT TIME ZONE 'Africa/Lagos')::date < ${LAGOS_DAY}`, [c.ext_id]);
  const isTired = tired(s.spend, k.confirmed), due = Date.now() >= LATEST;
  if (!isTired && !due) return false;
  const f = await q(`INSERT INTO app_flags(name) VALUES('ads-acts6-autolaunch') ON CONFLICT DO NOTHING`); if (!f.rowCount) return true;
  const why = isTired ? `the yellow ads cost ₦${Math.round(s.spend / Math.max(1, k.confirmed))} per confirmed over the last 2 days (over ₦${TIRED})` : 'it is January 1, time for fresh content';
  await q(`UPDATE ad_creatives SET status='approved' WHERE id=$1`, [cr.id]);
  const { rows: [a] } = await q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,params,reason,status,needs_approval,decided_at)
    VALUES('meta','add_creatives','campaign',$1,$2,$3,$4,'approved',true,now()) RETURNING id`,
    [String(c.id), c.name, JSON.stringify({ creative_ids: [cr.id] }), `Kevin said on Dec 30 to launch the Acts 6 ad when it is time. Launched because ${why}.`]);
  await executeAction(a.id);
  console.log('Acts 6 launch', JSON.stringify((await q('SELECT status, result FROM ad_actions WHERE id=$1', [a.id])).rows[0]));
  return true;
}
export function acts6AutoLaunch() {
  const tick = () => check().then(done => { if (!done) setTimeout(tick, 30 * 60000); }, e => { console.error('Acts 6 launch check failed', e); setTimeout(tick, 30 * 60000); });
  setTimeout(tick, 5 * 60000); // after the draft job has run
}
