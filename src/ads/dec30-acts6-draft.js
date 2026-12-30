// Kevin asked (Dec 30, 2026) for a fresh yellow ad, kept until the right time to run it. It goes into the live
// Nigeria landing page campaign as a DRAFT: nothing is sent to Meta until it is approved on the campaign page.
// New Bible story (Acts 6), same yellow look as the winning ads, and words for the new year.
import { q } from '../db.js';

const CAMP = 'Nigeria: Prayer and Moses, black, checklist and yellow';
export const ANGLE = 'Acts 6 seven deacons, yellow picture (your own ad)';
export const ACTS6 = {
  headline: 'The Early Church Had a Structure Problem',
  description: 'Free checklist: 23 signs your Church structure is broken',
  cta: 'DOWNLOAD',
  primary_text: `The early Church was growing fast. Thousands were being added.

Then a complaint arose, because some "widows were neglected in the daily ministration." (Acts 6:1)

The apostles were not lazy. They were not prayerless. They were carrying more than a few leaders could ever carry.

So they did not just pray harder about it. They set things in order:

"Look ye out among you seven men of honest report, full of the Holy Ghost and wisdom, whom we may appoint over this business. But we will give ourselves continually to prayer, and to the ministry of the word." (Acts 6:3-4)

Clear roles. The right people over the right task. Leaders set free to pray and teach.

And then: "the word of God increased; and the number of the disciples multiplied in Jerusalem greatly." (Acts 6:7)

Many Churches today are where Jerusalem was in Acts 6:1. God is sending people, but some slip through the cracks. Workers are stretched thin. The same complaints come up every month.

God sends the people. A broken system loses them.

That is why I put together 23 Signs Your Church Structure or System Is Broken. It is a simple, honest checklist that shows exactly where a Church is leaking, and what to set in order first.

Read it alone. Then go through it with your leaders.

It is free. Start 2027 with order, not chaos.

Tap the button below to download your copy now.`,
};
export async function dec30Acts6Draft() {
  const f = await q(`INSERT INTO app_flags(name) VALUES('ads-dec30-acts6-draft') ON CONFLICT DO NOTHING`); if (!f.rowCount) return null;
  const { rows: [c] } = await q(`SELECT id FROM ad_campaigns WHERE platform='meta' AND name=$1`, [CAMP]); if (!c) return 'campaign not found';
  const { rows: [m] } = await q(`SELECT image_url, story_image_url, policy_flags FROM ad_creatives WHERE campaign_id=$1 AND angle='Moses and Jethro, yellow picture (your own ad)'`, [c.id]);
  if (!m) return 'yellow Moses ad not found';
  if ((await q(`SELECT 1 FROM ad_creatives WHERE campaign_id=$1 AND angle=$2`, [c.id, ANGLE])).rowCount) return 'already there';
  const pic = u => String(u || '').replace('ad4-yellow', 'ad5-yellow');
  const { rows: [n] } = await q(`INSERT INTO ad_creatives(campaign_id,angle,headline,primary_text,description,cta,image_url,story_image_url,image_brief,policy_flags,status)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,'Your own picture',$9,'draft') RETURNING id`,
    [c.id, ANGLE, ACTS6.headline, ACTS6.primary_text, ACTS6.description, ACTS6.cta, pic(m.image_url), pic(m.story_image_url), JSON.stringify(m.policy_flags || [])]);
  return `Draft ad ${n.id} saved in "${CAMP}" (not sent to Meta)`;
}
