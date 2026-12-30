// Ads Kevin wrote himself. "Add my ready ads" on a draft campaign puts them in as drafts.
const DESC = 'Free checklist: 23 signs your Church structure is broken';
const COPIES = [
  { angle: 'Prayer and fasting', headline: 'Is Your Church Losing the People God Sends?', description: DESC, cta: 'DOWNLOAD',
    primary_text: `Prayer. Fasting. Preaching with everything in you.

And still, in many Churches, the same thing happens Sunday after Sunday.

The worker who promised to be there does not show up.
The new member everyone was excited about quietly stops coming.
The leader who was poured into for three years walks out and joins the Church down the road.
The same fires. The same meetings. The same chaos.

Here is a hard truth many Pastors never hear:

Not every problem in the Church is a spiritual attack. Some of it is a structure problem.

God sends the people. A broken system loses them.

When roles are unclear, people drift.
When nobody follows up, visitors vanish.
When there is no system for raising leaders, the best hands burn out or walk away.
And the Pastor ends up carrying everything alone.

That is why I put together 23 Signs Your Church Structure or System Is Broken.

It is a simple, honest checklist. Go through it and you will see exactly where a Church is leaking: the gaps behind breakaways, weak commitment, stalled growth and confusion in the team.

You cannot fix what you cannot see.

Download it free today. Go through it with your leaders. Fix it before the new year starts, so 2027 does not look like 2026.

Tap the button below to get your free copy.` },
  { angle: 'Moses and Jethro', headline: 'Even Moses Needed Structure', description: DESC, cta: 'DOWNLOAD',
    primary_text: `Moses was anointed. He saw God face to face. He parted the Red Sea.

Yet one day his father in law watched him from morning till evening, surrounded by people who all needed him, and said:

"The thing that thou doest is not good. Thou wilt surely wear away, both thou, and this people that is with thee." (Exodus 18:17-18)

Moses did not have an anointing problem. He had a structure problem.

Many Pastors are living the same story today:

Opening the gate in the morning and locking it at night.
Chasing the workers who did not show up.
Settling the same quarrel between the same two departments.
Noticing the new family stopped coming, weeks after they left.
Losing the strongest leader without seeing it coming.

The prayers for growth continue. But every new soul God sends falls through the same holes.

God sends the people. A broken system loses them.

Jethro did not tell Moses to pray harder. He showed him how to set things in order: clear roles, capable leaders, the right people over the right tasks. Then he said, "If thou shalt do this thing... thou shalt be able to endure."

That is what 23 Signs Your Church Structure or System Is Broken does. It holds up a mirror to a Church and shows, plainly, where the weight is sitting on the wrong shoulders and where people are slipping away.

Read it alone. Then read it with your leaders. At last there will be words for what has been wearing everyone out.

It is free. Get it today, and fix it before the new year starts.

Tap the button below to download your copy now.` },
];
// Kevin's test (Dec 14, 2026): both copies with the black picture, Prayer with the checklist picture, Moses with the yellow one.
const PICS = { black: 'ad2-black', checklist: 'ad1-checklist', yellow: 'ad4-yellow' };
const PAIRS = [['Prayer and fasting', 'black'], ['Prayer and fasting', 'checklist'], ['Moses and Jethro', 'black'], ['Moses and Jethro', 'yellow']];
export const READY_ADS = PAIRS.map(([angle, look]) => ({ ...COPIES.find(c => c.angle === angle), picture: PICS[look], angle: `${angle}, ${look} picture (your own ad)` }));
export const PICTURES = ['ad1-checklist', 'ad2-black', 'ad3-navy', 'ad4-yellow', 'ad5-yellow'];
export const pictureUrl = (name, site = process.env.SITE_URL || '', shape = 'feed') => `${site.replace(/\/$/, '')}/static/ads/${name}-${shape === 'story' ? 'story-9x16' : 'feed-4x5'}.png`;
