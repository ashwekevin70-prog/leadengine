// The thinking part of the agent: Claude plans campaigns, writes ad copy and explains results in plain English.
// Works without an API key too (built-in safe copy and templated reports), just less tailored.
import { checkCopy } from './rules.js';
import { money, round2 } from './util.js';
import { getSettings } from './settings.js';
const E = () => process.env;
export const aiConfigured = () => !!E().ANTHROPIC_API_KEY;

async function claude(system, user, max_tokens = 3500) {
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST',
    headers: { 'x-api-key': E().ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: E().ANTHROPIC_MODEL || 'claude-sonnet-5-5', max_tokens, system, messages: [{ role: 'user', content: user }] }), signal: AbortSignal.timeout(120000) }); // never hang a page for ever
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('Claude API: ' + (j.error?.message || r.status));
  return (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
}
export const parseJson = t => { const m = String(t).match(/[\[{][\s\S]*[\]}]/); if (!m) throw new Error('The AI reply had no data in it'); return JSON.parse(m[0]); };

const BASE = () => `Organization: ${E().BRAND}, a ministry training organization founded by Kevin Ashwe, a senior pastor in Abuja, Nigeria.
Free offer: "${E().LEAD_MAGNET_NAME}", emailed after the person confirms their address. Follow-up emails lead toward a paid bundle of church structures, templates, policies and systems.
Audience: ministry leaders worldwide (pastors, bishops, reverends, evangelists, apostles, prophets, church workers). Many read English as a second language.`;
const GOALS = {
  leads: () => `Campaign goal: get ministry leaders to download the free "${E().LEAD_MAGNET_NAME}" by confirming their email.`,
  sales: () => `Campaign goal: sell "${E().SALES_OFFER_NAME || 'the paid bundle of church structures, templates, policies and systems'}" to people who already know the organization. Be specific and honest about what is inside and who it is for. Never promise results. ${E().SALES_OFFER_NOTE || ''}`,
  awareness: () => `Campaign goal: brand awareness. Introduce ${E().BRAND} and its teaching to ministry leaders who have not heard of it. No hard sell; invite them to learn more.`,
};
const DEFAULT_COUNTRIES = ['Nigeria', 'Ghana', 'Kenya'];
const goalLine = g => (GOALS[g] || GOALS.leads)();
export async function knowledge() { // the owner's standing instructions (Admin > Ads agent > Knowledge)
  try { return String((await getSettings()).knowledge || '').trim().slice(0, 6000); } catch { return ''; }
}
const OFFER = async () => { const k = await knowledge(); return BASE() + (k ? `\n\nThe owner's own notes about the ministry, audience, tone and what has worked. Follow them closely, but they never override the ad rules below:\n${k}` : ''); };
const RULES = `Ad rules you must follow (Meta and Google reject ads that break them):
- Never state or imply who the viewer is or what they believe. No "Are you a pastor?", no "your faith", no "as a Christian". Talk about the resource and the work of the church instead ("church leaders" and "ministry teams" are fine as the subject of the offer).
- No guarantees, no promises of growth, money or healing, no fake urgency, no "100%", "overnight", "miracle".
- Do not describe the viewer negatively ("struggling", "failing"). Be hopeful and practical.
- At most one exclamation mark. No ALL CAPS shouting. Plain, warm, respectful English a second-language reader can follow.
- Headline up to 40 characters. Main text up to 125 characters is ideal. Description up to 30 characters.
- Each ad takes a different angle (for example: one-page structure map, sharing the work with a trained team, simple systems and policies, one step before this Sunday, what a church looks like when it runs without one person).`;

export const FALLBACK = [
  { angle: 'Structure map', headline: 'Free Church Structures Starter Kit', primary_text: 'See your whole church on one page. Download the free starter kit and spot the gaps in your roles, team and systems.', description: 'Free download', image_brief: 'Clean one-page church structure diagram on a deep navy background, warm gold accent' },
  { angle: 'Trained team', headline: 'Share the Work of Ministry', primary_text: 'Practical steps for building a trained team around your church. Get the free starter kit by email.', description: 'Free starter kit', image_brief: 'Several hands joined around a simple church building outline, navy and cream' },
  { angle: 'Simple systems', headline: 'Simple Systems for Your Church', primary_text: 'Clear roles, written processes and leaders who know what is expected. Start with the free kit.', description: 'Get it free', image_brief: 'Neat checklist and organisation chart on a desk beside an open Bible' },
  { angle: 'This Sunday', headline: 'One Step Before This Sunday', primary_text: 'A short, practical exercise that shows which church roles depend on one person. It is inside the free kit.', description: 'Free download', image_brief: 'Sunrise over a small church with a simple checklist overlay' },
  { angle: 'Runs without one person', headline: 'A Church That Runs as a Team', primary_text: 'Learn how structure lets a church grow through many leaders. Download the free starter kit today.', description: 'Free starter kit', image_brief: 'Row of chairs and a pulpit, soft light, simple navy text space' },
];
const FALLBACK_OTHER = {
  sales: [
    { angle: 'The full bundle', headline: 'The Church Structures Bundle', primary_text: 'Roles, policies, templates and systems in one practical bundle for church leaders. See what is inside.', description: 'See the bundle', image_brief: 'Neat stack of church organisation documents and a laptop, navy and gold' },
    { angle: 'Next step', headline: 'Ready for the Next Step?', primary_text: 'You have seen the starter kit. The full bundle gives you every template and system to put it into practice.', description: 'Learn more', image_brief: 'Open folder with labelled church department sections' },
    { angle: 'Save time', headline: 'Stop Building From Scratch', primary_text: 'Ready-made job descriptions, policies and processes for your church team. Edit them and use them this month.', description: 'See what is included', image_brief: 'Hands signing a simple church policy document' },
  ],
  awareness: [
    { angle: 'Meet SLC', headline: 'Teaching for Church Leaders', primary_text: 'Practical, Bible-based training on structure, teams and systems for ministry leaders worldwide.', description: 'Learn more', image_brief: 'Open Bible and notebook on a desk, warm light' },
    { angle: 'Local church', headline: 'Strengthen the Local Church', primary_text: 'Resources that help pastors and church workers build healthy, well-ordered churches.', description: 'Learn more', image_brief: 'Small church building at sunrise, simple navy text space' },
    { angle: 'Free help', headline: 'Free Tools for Ministry Leaders', primary_text: 'Start with a free resource, then go as deep as you wish. Made for leaders who serve.', description: 'Learn more', image_brief: 'Group of church workers smiling around a table' },
  ],
};
const withFlags = c => ({ cta: 'DOWNLOAD', description: '', image_brief: '', ...c, policy_flags: checkCopy(c).flags });
const clean = list => { const ok = list.filter(c => !c.policy_flags.some(f => f.level === 'block')); return ok.length ? ok : list; };

export async function writeCreatives({ campaign, n = 5, history = '', angles = [] }) {
  const goal = campaign?.goal || 'leads';
  const builtIn = () => (goal === 'leads' ? FALLBACK : FALLBACK_OTHER[goal] || FALLBACK).slice(0, n).map(withFlags);
  if (!aiConfigured()) return builtIn();
  try {
  const t = await claude(`You are an expert direct-response ad copywriter for ministries.\n${await OFFER()}\n${RULES}\nReturn JSON only: an array of objects {"angle","headline","primary_text","description","image_brief","cta"}. cta is one of DOWNLOAD, LEARN_MORE, SIGN_UP. image_brief is one sentence describing a simple, reverent, text-free photo or illustration.`,
    `${goalLine(goal)}\nWrite ${n} different ads for the campaign "${campaign?.name || 'new'}" targeting: ${(campaign?.countries || []).join(', ') || 'worldwide'}.\n${angles.length ? 'Use these angles: ' + angles.join('; ') + '.\n' : ''}${history ? 'What the data says so far (copy winning ideas, avoid losing ones):\n' + history + '\n' : ''}`);
  const out = clean(parseJson(t).map(withFlags)).slice(0, n);
  return out.length ? out : builtIn();
  } catch (e) { console.error('AI copy failed, using built-in ads:', e.message); return builtIn(); } // the page still works if Claude is down
}

export async function planCampaign({ goal = 'leads', countries = [], daily_budget = 10, notes = '', history = '' }) {
  goal = GOALS[goal] ? goal : 'leads';
  const fix = p => { // never trust a plan's maths
    const sets = (p.adsets || []).filter(a => a.countries?.length); const sum = sets.reduce((s, a) => s + (+a.daily_budget || 0), 0) || 1, f = Math.min(1, daily_budget / sum);
    sets.forEach(a => { a.daily_budget = Math.max(1, round2((+a.daily_budget || 1) * f)); a.age_min = Math.max(18, +a.age_min || 28); a.age_max = Math.min(65, +a.age_max || 65); a.interests = (a.interests || []).slice(0, 8); });
    return { ...p, adsets: sets, creatives: clean((p.creatives || []).map(withFlags)) };
  };
  const builtIn = why => {
    const list = countries.length ? countries : DEFAULT_COUNTRIES, each = Math.max(1, round2(daily_budget / list.length));
    return fix({ name: `${goal[0].toUpperCase() + goal.slice(1)} ${new Date().toISOString().slice(0, 10)}`, rationale: `Built-in plan (${why}): one ad set per country${countries.length ? '' : ' (you gave no countries, so it uses ' + list.join(', ') + ')'}, broad ministry interests, Facebook and Instagram feeds.`,
      adsets: list.map(c => ({ name: c, countries: [c], daily_budget: each, age_min: 28, age_max: 65, interests: ['Pastor', 'Church', 'Christian ministry', 'Bible study', 'Sermon'] })), creatives: goal === 'leads' ? FALLBACK : FALLBACK_OTHER[goal], tests: 'Different angles compete. The agent pauses the weakest after enough spend.', risks: 'None found.' });
  };
  if (!aiConfigured()) return builtIn('add ANTHROPIC_API_KEY for a tailored plan');
  try {
  const t = await claude(`You are a senior paid-social strategist for a ministry.\n${await OFFER()}\n${RULES}\nPlatform: Meta (Facebook and Instagram feeds). Optimization target depends on the goal: a CONFIRMED subscriber for leads (quality matters more than cheap clicks), a purchase for sales, reach for awareness. For sales the audience is usually people who already follow the ministry, so use their lookalikes and warm audiences rather than cold interests.
Plan rules: one ad set per country, or one for a group of countries with very similar cost. Cheaper regions (for example Nigeria, Ghana, Kenya) can take a smaller share of budget than expensive ones only if the data supports it. Interests must be broad, professional or topical (church leadership, Bible study, preaching, nonprofit management). Never target religion itself. Ages 28 to 65. Total of ad set budgets must not exceed the daily budget.
Return JSON only: {"name","rationale","adsets":[{"name","countries":[],"daily_budget","age_min","age_max","interests":[]}],"creatives":[{"angle","headline","primary_text","description","image_brief","cta"}],"tests","risks"} with 4 to 6 creatives and rationale in 2 to 3 plain sentences.`,
    `${goalLine(goal)}\nGoal: ${goal}. Countries: ${countries.join(', ') || 'choose the best 3 to 5 for English-speaking church leaders'}. Total daily budget: ${money(daily_budget)}.\nNotes from the owner: ${notes || 'none'}\nWhat the data says so far:\n${history || 'No history yet. This is the first campaign.'}`, 5000);
  const p = fix(parseJson(t));
  return p.adsets.length && p.creatives.length ? p : builtIn('the AI plan came back incomplete');
  } catch (e) { console.error('AI plan failed, using built-in plan:', e.message); return builtIn('the AI strategist could not be reached: ' + String(e.message).slice(0, 80)); }
}

const trunc = (a, n) => [...new Set(a.map(s => String(s).trim()).filter(s => s && s.length <= n))];
export async function writeGooglePack({ campaign }) {
  const fb = { headlines: ['Free Church Structures Kit', 'Church Leadership Templates', 'Build a Church Team', 'Simple Church Systems', 'Free Starter Kit for Pastors', 'Structure Your Church', 'Download the Free Kit', 'Roles, Policies and Systems', 'Training for Church Leaders', 'Church Admin Made Simple'],
    descriptions: ['Download the free starter kit and see your church structure on one page.', 'Practical roles, policies and systems for church leaders. Free to download.', 'Share the work of ministry with a trained team. Get the free kit by email.'],
    keywords: ['church structure template', 'church leadership training', 'church organizational chart', 'church policies and procedures', 'how to structure a church', 'church ministry team training'],
    negatives: ['jobs', 'salary', 'free movie', 'hymn lyrics', 'sermon download free', 'church near me'],
    youtube: { shots: ['Close-up: a church leader looks at a blank page on a desk', 'Cut to the one-page structure map filling in', 'A team meeting around a table, relaxed and organised', 'End card with the offer name and web address'], hook: 'What if your church could run well even when you are not in the room?', script: 'Open on a church leader at a desk with a blank page. Voice: "Most churches depend on one person. A simple structure changes that." Show the one-page structure map. Voice: "Our free starter kit gives you the map, the roles and the first steps." End card: the offer name and the web address.', title: 'Free Church Structures Starter Kit', cta: 'Download' } };
  if (!aiConfigured()) return fb;
  try {
    const p = parseJson(await claude(`You write Google Ads and YouTube ad assets for a ministry.\n${await OFFER()}\n${RULES}\nReturn JSON only: {"headlines":[12 to 15 items, each at most 30 characters],"descriptions":[4 items, each at most 90 characters],"keywords":[10 to 15 search phrases a church leader would type],"negatives":[8 to 12 negative keywords],"youtube":{"hook":"first 5 seconds, one sentence","script":"a 30 second skippable in-stream script","shots":["4 to 6 shots, one line each, simple enough to film on a phone"],"title":"video title","cta":"button text"}}`,
      `Campaign: ${campaign?.name || 'Free starter kit'}. Countries: ${(campaign?.countries || []).join(', ') || 'worldwide'}.`));
    const h = trunc(p.headlines || [], 30), d = trunc(p.descriptions || [], 90);
    return { headlines: h.length >= 3 ? h : fb.headlines, descriptions: d.length >= 2 ? d : fb.descriptions, keywords: p.keywords?.length ? p.keywords : fb.keywords, negatives: p.negatives?.length ? p.negatives : fb.negatives, youtube: p.youtube?.script ? p.youtube : fb.youtube };
  } catch { return fb; }
}

// A short plain-English summary for the daily report. d = numbers already worked out in code (never invented by the AI).
export async function narrate(d) {
  const plain = () => `${d.confirmed} people confirmed their email from your ads in the last ${d.days} days, at ${money(d.cpl)} each (your target is ${money(d.target)}). ${d.cpl <= d.target ? 'That is on target.' : 'That is above target, so the agent is watching it closely.'} ${d.auto} change(s) were made automatically and ${d.pending} are waiting for your approval.`;
  if (!aiConfigured()) return plain();
  try {
    return (await claude('You write the opening paragraph of a daily ads report for a busy senior pastor who is not a marketer. 90 to 140 words, warm and plain, no jargon, no bullet points, no headings. Start with the one-sentence verdict. Use ONLY the numbers given. Say what the agent did and what needs the pastor\'s decision. Do not invent anything.', JSON.stringify(d), 600)).trim() || plain();
  } catch { return plain(); }
}

const LP_FALLBACK = [
  { name: 'Question', headline: 'Can Your Church Run Without You for Two Weeks?', subhead: 'A free manual with 23 clear signs that a church structure or system needs attention. We email it to you.', button: 'Send Me The Free Manual' },
  { name: 'Team focus', headline: 'Build a Church That Runs as a Team', subhead: 'Start with a free manual: 23 signs that show where your structure and systems need work.', button: 'Get The Free Manual' },
  { name: 'Short and plain', headline: `Free: ${process.env.LEAD_MAGNET_NAME || '23 Signs Your Church Structure or System Is Broken'}`, subhead: 'Enter your name and email. Click the link we send you. Download your copy.', button: 'Send It To Me' },
];
export async function writeLandingVariants(n = 3) {
  const fb = LP_FALLBACK.slice(0, n);
  if (!aiConfigured()) return fb;
  try {
    const r = parseJson(await claude(`You write landing-page copy that turns ad clicks into confirmed email signups for a ministry.\n${await OFFER()}\n${RULES}\nReturn JSON only: an array of {"name":"2 to 3 words describing the idea","headline":"max 60 characters","subhead":"max 160 characters, explains what happens next (a confirmation email, then the free kit)","button":"max 25 characters"}. Each variant tests a different idea (benefit, team, simplicity, curiosity). The page must stay honest: the visitor gets a free kit after confirming their email.`, `Write ${n} variants.`, 1500));
    const ok = r.filter(v => v.headline && v.subhead && v.button && checkCopy({ headline: v.headline, primary_text: v.subhead }).ok).map(v => ({ name: String(v.name || 'Variant').slice(0, 40), headline: String(v.headline).slice(0, 80), subhead: String(v.subhead).slice(0, 200), button: String(v.button).slice(0, 30) }));
    return ok.length ? ok.slice(0, n) : fb;
  } catch { return fb; }
}
