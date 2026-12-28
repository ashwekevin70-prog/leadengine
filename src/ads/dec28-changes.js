// Kevin's approval (Dec 28, 2026), after two weeks of the Nigeria campaign at about ₦205 per confirmed:
// 1. daily spend cap ₦10,000 to ₦15,000, 2. Nigeria ad set ₦10,000 to ₦12,000 a day,
// 3. a small Facebook instant form test (₦2,000 a day) with the two yellow ads, to compare cost per confirmed Pastor,
// 4. the landing page test winner the agent proposed on Dec 25 (it only proposes at 99% certainty and 300+ visitors a page).
// Runs once in the ads worker (it can reach Meta), guarded by an app flag. Each step is recorded in ad_actions.
import { q } from '../db.js';
import { executeAction } from './engine.js';

const CAMP = 'Nigeria: Prayer and Moses, black, checklist and yellow';
const TEST = 'Nigeria: Facebook form test, yellow ads';
const WHY = 'Approved by Kevin on Dec 28';
const act = async (kind, target_kind, target_ext, target_name, params, reason) => (await q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,params,reason,status,needs_approval,decided_at)
  VALUES('meta',$1,$2,$3,$4,$5,$6,'approved',true,now()) RETURNING id`, [kind, target_kind, target_ext, target_name, JSON.stringify(params), reason])).rows[0].id;
const run = async id => { await executeAction(id); const { rows: [a] } = await q('SELECT kind, status, result FROM ad_actions WHERE id=$1', [id]); return a; };
const approve = async id => { await q(`UPDATE ad_actions SET status='approved', decided_at=now() WHERE id=$1`, [id]); return run(id); };

export async function dec28Changes() {
  const f = await q(`INSERT INTO app_flags(name) VALUES('ads-dec28-changes') ON CONFLICT DO NOTHING`); if (!f.rowCount) return null;
  const out = [];
  // 1. Cap
  await q(`INSERT INTO ad_settings(key,value,updated_at) VALUES('daily_cap','15000',now()) ON CONFLICT (key) DO UPDATE SET value='15000', updated_at=now()`);
  out.push({ kind: 'daily_cap', status: 'executed', result: 'Daily spend cap is now ₦15,000' });
  const { rows: [camp] } = await q(`SELECT * FROM ad_campaigns WHERE platform='meta' AND name=$1 AND ext_id IS NOT NULL`, [CAMP]);
  if (!camp) return [...out, 'campaign not found'];
  // 2. Budget
  const { rows: [set] } = await q(`SELECT * FROM ad_entities WHERE platform='meta' AND kind='adset' AND campaign_ext=$1 AND status='ACTIVE' ORDER BY updated_at DESC LIMIT 1`, [camp.ext_id]);
  if (set) {
    await q(`UPDATE ad_actions SET status='rejected', decided_at=now(), result='Replaced by Kevin''s approval of ₦12,000' WHERE kind='increase_budget' AND status='proposed'`);
    out.push(await run(await act('increase_budget', 'adset', set.ext_id, set.name, { from: +set.daily_budget, to: 12000 }, `${WHY}: ₦203 per confirmed over 7 days against a ₦400 target`)));
    await q(`UPDATE ad_campaigns SET daily_budget=12000, plan=jsonb_set(plan,'{adsets,0,daily_budget}','12000'), updated_at=now() WHERE id=$1`, [camp.id]);
  }
  // 3. Facebook form test with the two yellow ads (the cheapest per confirmed: Moses yellow ₦180, Prayer yellow ₦225)
  if (!(await q(`SELECT 1 FROM ad_campaigns WHERE name=$1`, [TEST])).rowCount) try {
    const base = (camp.plan?.adsets || [])[0] || { countries: ['Nigeria'], age_min: 24, age_max: 65 };
    const plan = { ...(camp.plan || {}), destination: 'form', advantage_placements: false,
      adsets: [{ ...base, name: 'Nigeria form test', daily_budget: 2000, placements: ['facebook', 'instagram', 'messenger'] }] };
    const { rows: [t] } = await q(`INSERT INTO ad_campaigns(platform,name,goal,countries,daily_budget,status,plan,notes) VALUES('meta',$1,'leads',$2,2000,'approved',$3,$4) RETURNING id`,
      [TEST, ['Nigeria'], JSON.stringify(plan), 'Small test: do Facebook instant forms bring confirmed Pastors cheaper than the signup page? Judge after about 7 days.']);
    for (const angle of ['Moses and Jethro, yellow picture (your own ad)', 'Prayer and fasting, yellow picture (your own ad)']) {
      await q(`INSERT INTO ad_creatives(campaign_id,angle,headline,primary_text,description,cta,image_url,story_image_url,image_brief,policy_flags,status)
        SELECT $1, angle, headline, primary_text, description, cta, image_url, story_image_url, image_brief, policy_flags, 'approved' FROM ad_creatives WHERE campaign_id=$2 AND angle=$3 LIMIT 1`, [t.id, camp.id, angle]);
    }
    const launched = await run(await act('launch_campaign', 'campaign', String(t.id), TEST, {}, `${WHY}: compare Facebook forms with the signup page`)); out.push(launched);
    if (launched?.status === 'executed') {
      const { rows: [en] } = await q(`SELECT id FROM ad_actions WHERE kind='enable' AND target_name=$1 AND status='proposed' ORDER BY id DESC LIMIT 1`, [TEST]);
      if (en) out.push(await approve(en.id));
    }
  } catch (e) { console.error('Form test', e); out.push({ kind: 'form_test', status: 'failed', result: e.message }); }
  // 4. Landing page winner
  const { rows: [w] } = await q(`SELECT id FROM ad_actions WHERE kind='declare_winner' AND status='proposed' ORDER BY id DESC LIMIT 1`);
  if (w) out.push(await approve(w.id));
  return out;
}
