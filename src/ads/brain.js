// The thinking part of the agent: Claude plans campaigns, writes ad copy and explains results in plain English.
// Works without an API key too (built-in safe copy and templated reports), just less tailored.
import { checkCopy } from './rules.js';
import { money, round2 } from './util.js';
import { getSettings } from './settings.js';
import { CRAFT, PURPOSES, purposeOf, checkLetter } from '../letters.js';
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
// Everything the agent knows, in one place: the brand and niche, the owner's notes, its long-term memory, and what the numbers say now.
const OFFER = async () => {
  const k = await knowledge(); let niche = '', mem = '', intel = '';
  try { niche = (await writingProfile()).niche.slice(0, 3000); } catch {}
  try { mem = await (await import('./memory.js')).memoryText(30); } catch {}
  try { intel = String((await getSettings()).intel_text || '').slice(0, 5000); } catch {}
  return BASE() + (niche ? `\n\nABOUT KEVIN, THE MINISTRY AND THE READERS (use it to sound like him and to pick angles that fit):\n${niche}` : '')
    + (k ? `\n\nThe owner's own notes about the ministry, audience, tone and what has worked. Follow them closely, but they never override the ad rules below:\n${k}` : '')
    + (mem ? `\n\nWHAT YOU HAVE LEARNED ON THIS ACCOUNT (long-term memory; owner rules must always be followed, lessons are evidence to weigh):\n${mem}` : '')
    + (intel ? `\n\nWHAT THE NUMBERS SAY NOW:\n${intel}` : '');
};
export const offerText = OFFER;
const RULES = `Ad rules you must follow (Meta and Google reject ads that break them):
- Never state or imply who the viewer is or what they believe. No "Are you a pastor?", no "your faith", no "as a Christian". Talk about the resource and the work of the church instead ("church leaders" and "ministry teams" are fine as the subject of the offer).
- No guarantees, no promises of growth, money or healing, no fake urgency, no "100%", "overnight", "miracle".
- Do not describe the viewer negatively ("struggling", "failing"). Be hopeful and practical.
- Never address the viewer as a pastor or believer ("Dear Pastor", "pastors like you", "fellow believers").
- No engagement bait ("type Amen", "tag someone", "share this"), no money or growth claims.
- Never use em dashes or en dashes. Use commas or full stops.
- At most one exclamation mark. No ALL CAPS shouting. Plain, warm, respectful English a second-language reader can follow.
- Headline up to 40 characters. Main text up to 125 characters is ideal. Description up to 30 characters.
- Each ad takes a different angle (for example: can the church run two weeks without the pastor, a checklist of 23 signs, over 10,000 church leaders have downloaded it, sharing the work with a trained team, what pastors say about it).`;

export const FALLBACK = [
  { angle: 'Two weeks away', headline: 'Can a Church Run Without Its Pastor?', primary_text: 'Sign 1 of 23: the church cannot function without the pastor for two weeks. Get the free manual and see all 23.', description: 'Free manual', image_brief: 'The manual cover on a desk beside an open Bible and a calendar, warm light' },
  { angle: 'Checklist', headline: '23 Signs to Check in Any Church', primary_text: 'A free manual for pastors and church leaders. Go through 23 signs and see what to fix first.', description: 'Free download', image_brief: 'Hand ticking a printed checklist next to the manual cover, navy and gold' },
  { angle: 'Proof', headline: 'Downloaded by 10,000+ Church Leaders', primary_text: 'Pastors in Africa, Europe and Asia have used this free manual to find what holds a church back.', description: 'Free manual', image_brief: 'The manual cover with a simple map of Africa, Europe and Asia behind it' },
  { angle: 'Trained team', headline: 'From One Person to a Trained Team', primary_text: 'A church grows when the work is shared. This free manual shows where structure is missing.', description: 'Get it free', image_brief: 'Church workers around a table with notebooks, relaxed and organised' },
  { angle: 'Testimony', headline: 'What Pastors Say About This Manual', primary_text: '"Your manual gave language to silent burdens, clarity to hidden dysfunctions." Rev. Elisha, Kenya. Free download.', description: 'Free manual', image_brief: 'Quote card with the manual cover, navy background, gold quotation marks' },
];
const FALLBACK_OTHER = {
  sales: [
    { angle: 'The full bundle', headline: 'Efficient Church Structure Bundle', primary_text: 'Roles, policies, templates and systems in one practical bundle for church leaders. See what is inside.', description: 'See the bundle', image_brief: 'Neat stack of church organisation documents and a laptop, navy and gold' },
    { angle: 'Next step', headline: 'Ready for the Next Step?', primary_text: 'You have seen the 23 signs. The full bundle gives you the roles, systems and templates to fix them.', description: 'Learn more', image_brief: 'Open folder with labelled church department sections' },
    { angle: 'Save time', headline: 'Stop Building From Scratch', primary_text: 'Ready-made job descriptions, policies and processes for your church team. Edit them and use them this month.', description: 'See what is included', image_brief: 'Hands signing a simple church policy document' },
  ],
  awareness: [
    { angle: 'Meet SLC', headline: 'Teaching for Church Leaders', primary_text: 'Practical, Bible-based training on structure, teams and systems for ministry leaders worldwide.', description: 'Learn more', image_brief: 'Open Bible and notebook on a desk, warm light' },
    { angle: 'Local church', headline: 'Strengthen the Local Church', primary_text: 'Resources that help pastors and church workers build healthy, well-ordered churches.', description: 'Learn more', image_brief: 'Small church building at sunrise, simple navy text space' },
    { angle: 'Free help', headline: 'Free Tools for Ministry Leaders', primary_text: 'Start with a free resource, then go as deep as you wish. Made for leaders who serve.', description: 'Learn more', image_brief: 'Group of church workers smiling around a table' },
  ],
};
const dash = t => String(t ?? '').replace(/\s*[\u2014\u2013]\s*/g, ', ');
const withFlags = c0 => { const c = { cta: 'DOWNLOAD', description: '', image_brief: '', ...c0 }; for (const k of ['headline', 'primary_text', 'description']) c[k] = dash(c[k]); return { ...c, policy_flags: checkCopy(c).flags }; };
const clean = list => { const ok = list.filter(c => !c.policy_flags.some(f => f.level === 'block')); return ok.length ? ok : list; };

export async function writeCreatives({ campaign, n = 5, history = '', angles = [] }) {
  const goal = campaign?.goal || 'leads';
  const builtIn = () => (goal === 'leads' ? FALLBACK : FALLBACK_OTHER[goal] || FALLBACK).slice(0, n).map(withFlags);
  if (!aiConfigured()) return builtIn();
  try {
  const t = await claude(`You are an expert direct-response ad copywriter for ministries.\n${await OFFER()}\n${RULES}\nReturn JSON only: an array of objects {"angle","headline","primary_text","description","image_brief","cta","offer"}. cta is one of DOWNLOAD, LEARN_MORE, SIGN_UP. offer is one of: free manual, checklist, question, story, testimony (the main way the ad makes its case). image_brief is one sentence describing a simple, reverent, text-free photo or illustration.`,
    `${goalLine(goal)}\nWrite ${n} different ads for the campaign "${campaign?.name || 'new'}" targeting: ${(campaign?.countries || []).join(', ') || 'worldwide'}.\n${angles.length ? 'Use these angles: ' + angles.join('; ') + '.\n' : ''}${history ? 'What the data says so far (copy winning ideas, avoid losing ones):\n' + history + '\n' : ''}`);
  const out = clean(parseJson(t).map(withFlags)).slice(0, n);
  return out.length ? out : builtIn();
  } catch (e) { console.error('AI copy failed, using built-in ads:', e.message); return builtIn(); } // the page still works if Claude is down
}

// Meta needs about 50 results a week per ad set to learn (roughly 7 a day). Splitting a small budget into many ad sets means none of them learns.
// So the number of ad sets is limited by budget: each one should be able to afford about 7 results a day at the target cost.
export const maxAdSets = (daily_budget, target) => Math.max(1, Math.min(5, Math.floor(daily_budget / (7 * Math.max(0.01, target || 3)))));
export function mergeAdSets(sets, max) {
  if (sets.length <= max) return sets;
  const byBudget = [...sets].sort((a, b) => (+b.daily_budget || 0) - (+a.daily_budget || 0)), keep = byBudget.slice(0, max - 1), rest = byBudget.slice(max - 1);
  const merged = { name: keep.length ? 'Other countries' : 'All countries', countries: [...new Set(rest.flatMap(a => a.countries))],
    daily_budget: rest.reduce((t, a) => t + (+a.daily_budget || 0), 0), age_min: Math.min(...rest.map(a => +a.age_min || 28)), age_max: Math.max(...rest.map(a => +a.age_max || 65)),
    interests: [...new Set(rest.flatMap(a => a.interests || []))].slice(0, 8), ...(rest.some(a => a.audience_ids?.length) ? { audience_ids: [...new Set(rest.flatMap(a => a.audience_ids || []))] } : {}) };
  return [...keep, merged];
}
export async function planCampaign({ goal = 'leads', countries = [], daily_budget = 10, notes = '', history = '', target = 3, advantage = true }) {
  goal = GOALS[goal] ? goal : 'leads';
  const most = maxAdSets(daily_budget, target);
  const fix = p => { // never trust a plan's maths
    const sets = mergeAdSets((p.adsets || []).filter(a => a.countries?.length), most); const sum = sets.reduce((s, a) => s + (+a.daily_budget || 0), 0) || 1, f = Math.min(1, daily_budget / sum);
    sets.forEach(a => { a.daily_budget = Math.max(1, round2((+a.daily_budget || 1) * f)); a.age_min = Math.max(18, +a.age_min || 28); a.age_max = Math.min(65, +a.age_max || 65); a.interests = (a.interests || []).slice(0, 8); });
    return { ...p, adsets: sets, advantage_audience: advantage, creatives: clean((p.creatives || []).map(withFlags)) };
  };
  const builtIn = why => {
    const list = countries.length ? countries : DEFAULT_COUNTRIES, each = daily_budget / list.length; // rounded after merging, below
    return fix({ name: `${goal[0].toUpperCase() + goal.slice(1)} ${new Date().toISOString().slice(0, 10)}`, rationale: `Built-in plan (${why}): ${most === 1 ? 'one ad set for all countries, so the budget is not split too thin' : 'up to ' + most + ' ad sets'}${countries.length ? '' : ' (you gave no countries, so it uses ' + list.join(', ') + ')'}, broad ministry interests${advantage ? ' used as hints for Meta\'s Advantage+ audience' : ''}, Facebook and Instagram feeds.`,
      adsets: list.map(c => ({ name: c, countries: [c], daily_budget: each, age_min: 28, age_max: 65, interests: ['Pastor', 'Church', 'Christian ministry', 'Bible study', 'Sermon'] })), creatives: goal === 'leads' ? FALLBACK : FALLBACK_OTHER[goal], tests: 'Different angles compete. The agent pauses the weakest after enough spend.', risks: 'None found.' });
  };
  if (!aiConfigured()) return builtIn('add ANTHROPIC_API_KEY for a tailored plan');
  try {
  const t = await claude(`You are a senior paid-social strategist for a ministry.\n${await OFFER()}\n${RULES}\nPlatform: Meta (Facebook and Instagram feeds). Optimization target depends on the goal: a CONFIRMED subscriber for leads (quality matters more than cheap clicks), a purchase for sales, reach for awareness. For sales the audience is usually people who already follow the ministry, so use their lookalikes and warm audiences rather than cold interests.
Plan rules: use as FEW ad sets as possible. Each ad set needs about 50 results a week to learn, so with this budget use at most ${most} ad set(s); one ad set with all countries is usually best. Split only countries whose cost is clearly very different. Meta's Advantage+ audience ${advantage ? 'is ON: interests and ages are hints, Meta finds the people' : 'is OFF'}. Cheaper regions (for example Nigeria, Ghana, Kenya) can take a smaller share of budget than expensive ones only if the data supports it. Interests must be broad, professional or topical (church leadership, Bible study, preaching, nonprofit management). Never target religion itself. Ages 28 to 65. Total of ad set budgets must not exceed the daily budget.
Return JSON only: {"name","rationale","adsets":[{"name","countries":[],"daily_budget","age_min","age_max","interests":[]}],"creatives":[{"angle","headline","primary_text","description","image_brief","cta"}],"tests","risks"} with 4 to 6 creatives and rationale in 2 to 3 plain sentences.`,
    `${goalLine(goal)}\nGoal: ${goal}. Countries: ${countries.join(', ') || 'choose the best 3 to 5 for English-speaking church leaders'}. Total daily budget: ${money(daily_budget)}.\nNotes from the owner: ${notes || 'none'}\nWhat the data says so far:\n${history || 'No history yet. This is the first campaign.'}`, 5000);
  const p = fix(parseJson(t));
  return p.adsets.length && p.creatives.length ? p : builtIn('the AI plan came back incomplete');
  } catch (e) { console.error('AI plan failed, using built-in plan:', e.message); return builtIn('the AI strategist could not be reached: ' + String(e.message).slice(0, 80)); }
}

const trunc = (a, n) => [...new Set(a.map(s => String(s).trim()).filter(s => s && s.length <= n))];
export async function writeGooglePack({ campaign }) {
  const fb = { headlines: ['Free Manual for Pastors', '23 Signs to Check in a Church', 'Church Structure Checklist', 'Free Church Leadership Manual', 'Build a Trained Church Team', 'Simple Church Systems', 'Downloaded by 10,000+ Leaders', 'Download the Free Manual', 'Church Structure and Systems', 'Training for Church Leaders'],
    descriptions: ['23 signs that show what holds a church back, and what to fix first. Free manual.', 'A free manual for pastors and church leaders. Downloaded by over 10,000 leaders.', 'Share the work of ministry with a trained team. Get the free manual by email.'],
    keywords: ['church structure template', 'church leadership training', 'church organizational chart', 'church policies and procedures', 'how to structure a church', 'church ministry team training'],
    negatives: ['jobs', 'salary', 'free movie', 'hymn lyrics', 'sermon download free', 'church near me'],
    youtube: { shots: ['A pastor packs a small travel bag and looks back at the church', 'Close-up of the manual cover on a desk', 'A finger moving down a printed list of signs, ticking some', 'A team meeting around a table, relaxed and organised', 'End card with the manual name and web address'], hook: 'Could a church keep running if the pastor was away for two weeks?', script: 'Open on a pastor packing for a trip. Voice: "Could the church keep running for two weeks without the pastor? For many churches, the honest answer is no." Show the manual cover. Voice: "That is sign number 1 of 23 in this free manual. Over 10,000 church leaders have used it to find what to fix." Show the checklist being ticked. End card: the manual name and the web address.', title: '23 Signs Every Church Leader Should Check', cta: 'Download' } };
  if (!aiConfigured()) return fb;
  try {
    const p = parseJson(await claude(`You write Google Ads and YouTube ad assets for a ministry.\n${await OFFER()}\n${RULES}\nReturn JSON only: {"headlines":[12 to 15 items, each at most 30 characters],"descriptions":[4 items, each at most 90 characters],"keywords":[10 to 15 search phrases a church leader would type],"negatives":[8 to 12 negative keywords],"youtube":{"hook":"first 5 seconds, one sentence","script":"a 30 second skippable in-stream script","shots":["4 to 6 shots, one line each, simple enough to film on a phone"],"title":"video title","cta":"button text"}}`,
      `Campaign: ${campaign?.name || 'Free manual'}. Countries: ${(campaign?.countries || []).join(', ') || 'worldwide'}.`));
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

// ---- Newsletter writing helper (Admin > Newsletters) ----
// Kevin's style: plain, warm, short sentences, practical. Never em dashes. Plain text, so it reads well in every inbox.
export const cleanLetter = t => String(t || '')
  .replace(/<[^>]*>/g, '')                       // no HTML from the AI
  .replace(/\s*[—–]\s*/g, ', ')         // no em or en dashes
  .replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#+\s*/gm, '') // no markdown
  .replace(/,\s*,/g, ',').replace(/\n{3,}/g, '\n\n').trim();
export const letterTemplate = (topic, link = '') => ({
  subject: String(topic || 'A short note for you').slice(0, 80),
  body: `Beloved {{FirstName}},

[One or two sentences about the problem pastors face with: ${topic}]

[The main idea in plain words. One idea only.]

Here are three simple steps:
1. [First step]
2. [Second step]
3. [Third step]
${link ? `\nYou can read more here: ${link}\n` : ''}
[A short question that invites them to reply.]

Blessings,
Kevin Ashwe`,
});
// Kevin's style guide, his own writing samples and his niche: the built-in versions from his manual, plus what he adds or changes
// in Admin > Newsletters > Writing style. His own added samples come first, because they are the best teacher.
export async function writingProfile() {
  const { STYLE_GUIDE, SAMPLES, NICHE } = await import('../writing-style.js');
  let st = {}; try { st = await getSettings(); } catch {}
  const mine = String(st.style_samples || '').trim().slice(0, 12000);
  return { guide: String(st.style_guide || '').trim() || STYLE_GUIDE, niche: String(st.style_niche || '').trim() || NICHE,
    samples: (mine ? `Kevin's own emails and articles (the best guide to his voice):\n${mine}\n\n` : '') + SAMPLES, notes: await knowledge() };
}
export const letterSystem = (p, link = '', purpose = 'teach', results = '') => `You are two people at once: Kevin Ashwe, writing in his exact voice, and a seasoned email marketer who has written for large ministry lists for years and knows what makes people open, read, click and reply. Study the style guide and the samples closely. Match Kevin's rhythm, pictures and words. Do not copy sentences from the samples; write new ones in the same way.

STYLE GUIDE
${p.guide}

ABOUT KEVIN, HIS READERS AND HIS RESOURCES
${p.niche}

SAMPLES OF KEVIN'S WRITING
${p.samples}
${p.notes ? `\nKEVIN'S OWN NOTES ABOUT HIS MINISTRY AND TONE\n${p.notes}\n` : ''}
${CRAFT}

THE JOB OF THIS EMAIL: ${PURPOSES[purposeOf(purpose)].label}
${PURPOSES[purposeOf(purpose)].play}
${results ? `\n${results}\nLean toward what drew clicks here. Do not copy those subjects.\n` : ''}
RULES THAT ALWAYS APPLY
- Start with "Beloved {{FirstName}}," exactly.
- NEVER use em dashes or en dashes. Use commas or full stops instead.
- Plain text only. No HTML, no markdown (no ** or #), no emojis.
- ${purpose === 'reengage' || purpose === 'reply' ? '100 to 200 words.' : '250 to 450 words.'} One main idea.
- End with one short question that invites a reply, then "Blessings," and "Kevin Ashwe" on its own line. A P.S. may follow the name.
- Quote scripture only if you are certain of the exact words, with the reference.
- Never promise results.${link ? `\n- Use this link, on its own line, once in the body and once in a P.S.: ${link}` : ''}
Return JSON only: {"subjects":["best","second","third"],"preheader":"...","body":"..."} with line breaks in the body as \\n.`;
export const editorSystem = p => `You are a senior email editor for a ministry list of thousands of pastors. Kevin Ashwe wrote this newsletter draft. Make it the best email it can be before it goes out, while keeping it unmistakably Kevin.

STYLE GUIDE (his voice, which you must keep)
${p.guide}

${CRAFT}

How to edit
- Check every point of the craft list and the style guide. Fix what is weak: a slow opening, a vague subject, preview text that repeats the subject, a buried link, long paragraphs, more than one idea, a missing reply question.
- Keep every fact, story, scripture and link exactly as given. Do not add new claims.
- Keep "Beloved {{FirstName}}," at the start and "Blessings," and "Kevin Ashwe" at the end. Plain text.
- NEVER use em dashes or en dashes. Use commas or full stops instead.
- If a part is already strong, leave it.
Return JSON only: {"subjects":["best","second","third"],"preheader":"...","body":"...","notes":["up to three short plain sentences: what you changed, or what Kevin should check"]}.`;
const cleanSubject = t => cleanLetter(t).replace(/\s+/g, ' ').replace(/!+/g, '').slice(0, 120);
const shapeLetter = j => {
  const subjects = [...new Set((Array.isArray(j.subjects) ? j.subjects : [j.subject]).map(cleanSubject).filter(Boolean))].slice(0, 3);
  return { subjects, subject: subjects[0] || '', subject_b: subjects[1] || '', preheader: cleanSubject(j.preheader || '').slice(0, 140), body: cleanLetter(j.body),
    notes: (Array.isArray(j.notes) ? j.notes : []).map(n => cleanLetter(n).slice(0, 300)).filter(Boolean).slice(0, 3) };
};
export async function writeNewsletter({ topic, notes = '', link = '', draft = '', purpose = 'teach', results = '', edit = true }) {
  topic = String(topic || '').trim().slice(0, 300); notes = String(notes || '').slice(0, 3000); link = String(link || '').trim().slice(0, 500); draft = String(draft || '').slice(0, 8000); purpose = purposeOf(purpose);
  if (!aiConfigured()) return { ...letterTemplate(topic, link), subjects: [], subject_b: '', preheader: '', notes: [], ai: false };
  const ask = draft.trim()
    ? `Rewrite this draft in Kevin's voice, using the craft above. Keep every point, fact, story and scripture it contains, and do not add new claims. Make the rhythm, words and structure his.${topic ? `\nSubject or topic: ${topic}` : ''}\n\nDRAFT:\n${draft}`
    : `Topic: ${topic}${notes ? `\nPoints, stories or scriptures to use:\n${notes}` : ''}`;
  const p = await writingProfile();
  let out = shapeLetter(parseJson(await claude(letterSystem(p, link, purpose, results), ask, 3000)));
  if (!out.subject || !out.body) throw new Error('The AI reply was incomplete');
  // Second pass: an editor checks the draft against the full craft list and the checklist, and improves it.
  if (edit) {
    const issues = checkLetter({ ...out, purpose }).filter(x => x.level !== 'ok').map(x => '- ' + x.text).join('\n');
    try {
      const e = shapeLetter(parseJson(await claude(editorSystem(p), `Purpose: ${PURPOSES[purpose].label}${link ? `\nThe link: ${link}` : ''}${issues ? `\nThe automatic checklist found:\n${issues}` : ''}\n\nDRAFT JSON:\n${JSON.stringify({ subjects: out.subjects, preheader: out.preheader, body: out.body })}`, 3000)));
      if (e.subject && e.body && e.body.length > out.body.length * 0.5) out = e;
    } catch { /* the first draft stands */ }
  }
  return { ...out, ai: true };
}

// Blog articles in Kevin's voice (Admin > Blog > Write a draft). Markdown, because the blog shows headings, lists and quotes.
export const articleSystem = p => `You write blog articles as Kevin Ashwe, in his exact voice, for his website. Study the style guide and the samples closely. Do not copy sentences from the samples; write new ones in the same way.

STYLE GUIDE
${p.guide}

ABOUT KEVIN, HIS READERS AND HIS RESOURCES
${p.niche}

SAMPLES OF KEVIN'S WRITING
${p.samples}
${p.notes ? `\nKEVIN'S OWN NOTES ABOUT HIS MINISTRY AND TONE\n${p.notes}\n` : ''}
RULES THAT ALWAYS APPLY
- NEVER use em dashes or en dashes. Use commas or full stops instead.
- Write "Church" with a capital C.
- 800 to 1,300 words. Short paragraphs, often one or two lines. Plain English a second-language reader can follow.
- Markdown only: "## " for 3 to 6 section headings, "- " for lists, "1. " for steps, "> " for one strong line or a scripture, **bold** sparingly. No "# " title, no HTML, no emojis, no tables.
- Open with a picture of the problem a pastor will recognise. Explain what it reveals. Then give practical steps a Church can take this month.
- Quote scripture only if you are certain of the exact words, with the reference.
- Never promise results. Never shame the reader.
- End with a short closing section that invites the reader to get the free manual "${process.env.LEAD_MAGNET_NAME}" at [this link](/).
- Title: under 70 characters, clear and specific, no clickbait. Excerpt: one or two sentences, under 155 characters.
Return JSON only: {"title":"...","excerpt":"...","body":"..."} with line breaks in the body as \\n.`;
export const cleanArticle = s => String(s || '').replace(/\s*[—–]\s*/g, ', ').replace(/\r/g, '').replace(/^# .*\n+/, '').trim();
export function articleTemplate(topic) {
  const t = String(topic || 'A new article').trim();
  return { title: t.slice(0, 90), excerpt: '', body: `Start with a picture of the problem a pastor will recognise.\n\n## What this reveals\n\nExplain the root cause in a few short lines.\n\n## The hidden cost\n\n- Point one\n- Point two\n\n## What to do this month\n\n1. First step\n2. Second step\n3. Third step\n\n## Go deeper\n\nThis is one of the signs in my free manual, **${process.env.LEAD_MAGNET_NAME}**. [Get your free copy here](/).` };
}
export async function writeArticle({ topic, notes = '' }) {
  topic = String(topic || '').trim().slice(0, 300); notes = String(notes || '').slice(0, 4000);
  if (!aiConfigured()) return { ...articleTemplate(topic), ai: false };
  const j = parseJson(await claude(articleSystem(await writingProfile()), `Topic: ${topic}${notes ? `\nPoints, stories or scriptures to use:\n${notes}` : ''}`, 5000));
  const out = { title: cleanArticle(j.title).replace(/\s+/g, ' ').slice(0, 120), excerpt: cleanArticle(j.excerpt).replace(/\s+/g, ' ').slice(0, 300), body: cleanArticle(j.body), ai: true };
  if (!out.title || !out.body) throw new Error('The AI reply was incomplete');
  return out;
}

// "Ask the agent": a senior media buyer who knows the account, its memory and the numbers, and answers in plain English.
// Any change it suggests is only a proposal: it goes through the same guardrails and waits for the owner's approval.
export const ASK_KINDS = ['pause', 'enable', 'increase_budget', 'decrease_budget', 'set_bid', 'refresh_creative'];
export async function askAgent({ question, data }) {
  question = String(question || '').trim().slice(0, 2000);
  if (!aiConfigured()) return { answer: 'The AI analyst starts working once ANTHROPIC_API_KEY is in .env. Until then, the Intelligence page shows the numbers, problems and lessons it would use.', actions: [], lessons: [], ai: false };
  const sys = `You are the ads strategist for this ministry: a senior Meta and Google media buyer who is careful with money and honest about uncertainty.
${await OFFER()}
${RULES}

How to answer:
- Use ONLY the numbers in the data below. Never invent a number. If the data cannot answer, say what is missing.
- Small numbers are noisy. Say how sure you are, and prefer waiting for more data over acting on luck.
- Plain, short sentences a busy pastor can read. No jargon without a short explanation. Never use em dashes or en dashes.
- Suggest at most 3 changes, only when the data clearly supports them. Allowed kinds: ${ASK_KINDS.join(', ')}.
  Each change targets an item from the data by its id (ext) and platform. increase_budget/decrease_budget need params {"from":current,"to":new}. set_bid needs params {"bid":amount} (0 removes the cap). refresh_creative writes new ad versions for that ad's campaign, params {"campaign_ext":"..."}.
- Offer at most 3 short lessons worth remembering for the long term, only if the data proves them.
Return JSON only: {"answer":"...","actions":[{"kind","platform","target_kind","target_ext","target_name","params":{},"reason"}],"lessons":["..."]}`;
  const j = parseJson(await claude(sys, `DATA\n${data}\n\nQUESTION\n${question}`, 3000));
  const clean = t => String(t || '').replace(/\s*[—–]\s*/g, ', ').trim();
  return { answer: clean(j.answer), actions: Array.isArray(j.actions) ? j.actions.slice(0, 3) : [], lessons: (Array.isArray(j.lessons) ? j.lessons : []).map(clean).filter(Boolean).slice(0, 3), ai: true };
}
