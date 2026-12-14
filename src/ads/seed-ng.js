// Kevin's first campaign (Dec 14, 2026): Nigeria only, age 24 and above, ₦5,000 a day, his four ready ads.
// Made once as a DRAFT: nothing goes to Meta until he approves the ads, requests the launch and approves it on Overview.
import { READY_ADS, pictureUrl } from './ready-ads.js';
import { checkCopy } from './rules.js';
export const NG_PLAN = {
  adsets: [{ name: 'Nigeria', countries: ['Nigeria'], daily_budget: 5000, age_min: 24, age_max: 65, interests: ['Pastor', 'Church', 'Christian ministry', 'Bible study', 'Sermon'] }],
  advantage_audience: true, destination: 'page',
  rationale: 'One ad set for Nigeria with ₦5,000 a day, so all four ads compete for the same people and Meta can learn quickly. Your Prayer and Moses words both run with the black picture; Prayer also runs with the checklist picture and Moses with the yellow one.',
  tests: 'Which words (Prayer or Moses) and which picture (black, checklist or yellow) bring confirmed signups at the lowest cost.',
  risks: 'At ₦5,000 a day a clear winner takes about two to three weeks. Do not edit the ads while they learn.',
};
export async function seedNigeria(pool, site = process.env.SITE_URL) {
  const f = await pool.query(`INSERT INTO app_flags(name) VALUES('ng-ready-campaign-2026-12') ON CONFLICT DO NOTHING`); if (!f.rowCount) return 0;
  const { rows: [c] } = await pool.query(`INSERT INTO ad_campaigns(platform,name,countries,daily_budget,plan,goal) VALUES('meta',$1,$2,$3,$4,'leads') RETURNING id`,
    ['Nigeria: Prayer and Moses, black, checklist and yellow', ['Nigeria'], 5000, JSON.stringify(NG_PLAN)]);
  for (const x of READY_ADS) await pool.query(`INSERT INTO ad_creatives(campaign_id,angle,headline,primary_text,description,cta,image_url,story_image_url,image_brief,policy_flags) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [c.id, x.angle, x.headline, x.primary_text, x.description, x.cta, pictureUrl(x.picture, site), pictureUrl(x.picture, site, 'story'), 'Your own picture', JSON.stringify(checkCopy(x).flags)]);
  return c.id;
}

// Kevin's change (Dec 14, 2026): the Prayer ad with the yellow picture becomes the Prayer ad with the checklist picture.
// Only while the campaign is still a draft; the changed ad goes back to draft so it is approved again.
export async function swapToChecklist(pool, site = process.env.SITE_URL) {
  const f = await pool.query(`INSERT INTO app_flags(name) VALUES('ng-checklist-swap-2026-12') ON CONFLICT DO NOTHING`); if (!f.rowCount) return 0;
  const r = await pool.query(`UPDATE ad_creatives c SET angle=$1, image_url=$2, story_image_url=$3, status='draft' FROM ad_campaigns k
    WHERE c.campaign_id=k.id AND k.ext_id IS NULL AND k.name LIKE 'Nigeria: Prayer and Moses%' AND c.angle='Prayer and fasting, yellow picture (your own ad)' AND c.status<>'live'`,
    ['Prayer and fasting, checklist picture (your own ad)', pictureUrl('ad1-checklist', site), pictureUrl('ad1-checklist', site, 'story')]);
  await pool.query(`UPDATE ad_campaigns SET name='Nigeria: Prayer and Moses, black, checklist and yellow' WHERE ext_id IS NULL AND name='Nigeria: Prayer and Moses, black and yellow'`);
  return r.rowCount;
}
