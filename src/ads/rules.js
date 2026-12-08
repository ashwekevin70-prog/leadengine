// The agent's judgment, as plain functions with no database or network, so every rule can be tested.
import { money, round2 } from './util.js';

export const targetFor = (countries, S) => {
  const o = S.countryTargets || {}, list = (countries || []).map(c => String(c).toLowerCase());
  const hits = list.map(c => +Object.entries(o).find(([k]) => k.toLowerCase() === c)?.[1]).filter(v => v > 0);
  return list.length && hits.length === list.length ? hits.reduce((a, b) => a + b, 0) / hits.length : S.target_cpl;
};
const act = (kind, platform, target_kind, t, reason, params = {}) => ({ kind, platform, target_kind, target_ext: t.ext, target_name: t.name, reason, params });
const x = (n, t) => (n / t).toFixed(1) + 'x';

// How sure can we be about an ad's real cost? Results per unit of spend follow a Gamma-Poisson model, starting from a
// mild belief worth one result at the target t. chanceAbove = the chance that the real cost per result is above `limit`.
// (Exact for whole numbers of results, computed in log space so large numbers stay accurate.)
export function chanceAbove(spend, res, limit, t = limit) {
  const a = 1 + Math.max(0, Math.floor(res)), x = (t + Math.max(0, spend)) / limit;
  let lt = -x, ls = lt; // log of each Poisson term, and log of their running sum
  for (let k = 1; k < a; k++) { lt += Math.log(x / k); ls = Math.max(ls, lt) + Math.log1p(Math.exp(-Math.abs(ls - lt))); }
  return Math.min(1, Math.max(0, 1 - Math.exp(ls)));
}
const pct = p => Math.min(99, Math.floor(p * 100)) + '%';

// ctx = { ads, holders, tracking, totals }  (built by engine.buildContext)
// Each ad or budget holder has a goal: "leads" (judged by confirmed subscribers), "sales" (judged by the sales the platform reports) or "awareness" (no result rules, only safety and click-through).
// Ads are judged on everything since they started (up to 30 days, `life`), not only the last week: a week of bad luck
// would otherwise pause good ads. Copies of the same ad in several ad sets are judged together, so answers come sooner.
const goalOf = x => x.goal || 'leads';
const outcome = x => (goalOf(x) === 'sales' ? x.sales || 0 : x.confirmed);
const targetOf = (x, S) => (goalOf(x) === 'sales' ? S.target_cpa : targetFor(x.countries, S));
const unit = x => (goalOf(x) === 'sales' ? 'sales' : 'confirmed subscribers');
const perOne = x => (goalOf(x) === 'sales' ? 'sale' : 'confirmed subscriber');
const lifeOf = x => x.life || { spend: x.spend, confirmed: x.confirmed, sales: x.sales || 0 };
export function decide(ctx, S) {
  const out = [];
  for (const [platform, t] of Object.entries(ctx.tracking || {})) if (!t.ok)
    out.push(act('flag', platform, 'account', { ext: platform, name: platform }, `Tracking looks broken: ${t.clicks} clicks but no signups were matched to ${platform} ads. Check that the ad links carry the UTM tags. No pause decisions are made on this platform until this is fixed.`));
  const trustOf = x => { const g = goalOf(x); return g === 'awareness' ? false : g === 'sales' ? true : ctx.tracking?.[x.platform]?.ok !== false && x.attributed !== false; };

  // 1. Each ad, with its copies in other ad sets (same creative) judged as one.
  const groups = new Map();
  for (const a of ctx.ads) { const k = `${a.platform}:${a.creative || a.ext}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(a); }
  const paused = new Set();
  for (const g of groups.values()) {
    const live = g.filter(a => a.status === 'ACTIVE'); if (!live.length) continue;
    const a0 = live[0]; if (!g.every(trustOf)) continue;
    let spend = 0, res = 0, atTarget = 0;
    for (const a of g) { const L = lifeOf(a), t = targetOf(a, S); spend += L.spend; res += outcome({ ...a, ...L }); atTarget += L.spend / t; }
    if (!spend) continue;
    const t = spend / atTarget, sure = chanceAbove(spend, res, S.pause_margin * t, t), copies = g.length > 1 ? ` across ${g.length} ad sets` : '';
    if (spend >= S.min_judge_x * t && sure >= S.pause_conf)
      for (const a of live) {
        paused.add(a.ext);
        out.push(act('pause', a.platform, 'ad', a, (res === 0 ? `Spent ${money(spend)}${copies} (${x(spend, t)} the ${money(t)} target) with 0 ${unit(a0)}${goalOf(a0) === 'leads' && a.signups ? `; ${a.signups} signed up but none confirmed` : ''}.`
          : `Costs ${money(spend / res)} per ${perOne(a0)} (${res} from ${money(spend)}${copies}), ${x(spend / res, t)} the ${money(t)} target.`) + ` The agent is ${pct(sure)} sure the real cost is above ${S.pause_margin}x the target.`));
      }
  }
  for (const a of ctx.ads) {
    if (a.status !== 'ACTIVE' || paused.has(a.ext)) continue;
    const t = targetOf(a, S);
    if (a.impressions >= 2000 && a.spend >= S.judge_x * t && a.ctr * 100 < S.low_ctr)
      out.push(act('pause', a.platform, 'ad', a, `Click-through rate is only ${(a.ctr * 100).toFixed(2)}% after ${a.impressions} views. People are scrolling past it.`));
    else if (a.frequency >= 3.5 && a.prev_ctr > 0 && a.ctr < 0.7 * a.prev_ctr && a.impressions >= 1000)
      out.push(act('refresh_creative', a.platform, 'ad', a, `Ad fatigue: shown ${a.frequency.toFixed(1)} times per person and click-through fell from ${(a.prev_ctr * 100).toFixed(2)}% to ${(a.ctr * 100).toFixed(2)}%. Fresh versions are needed.`, { holder_ext: a.holder_ext }));
  }

  // 2. Budget holders (ad sets or campaigns). Scaling looks at the recent window, because the budget affects what happens next.
  for (const h of ctx.holders) {
    if (h.status !== 'ACTIVE') continue;
    const t = targetOf(h, S), trusted = trustOf(h), res = outcome(h), cp = res ? h.spend / res : Infinity, u = unit(h), per = perOne(h);
    const L = lifeOf(h), lres = outcome({ ...h, ...L });
    const below = 1 - chanceAbove(h.spend, res, t, t), above = chanceAbove(h.spend, res, t, t);
    if (trusted && lres === 0 && L.spend >= S.min_judge_x * 1.5 * t && chanceAbove(L.spend, 0, S.pause_margin * t, t) >= Math.max(S.pause_conf, 0.99))
      out.push(act('pause', h.platform, h.kind, h, `Whole ${h.kind === 'adset' ? 'ad set' : 'campaign'} spent ${money(L.spend)} with 0 ${u}.`, { freed: h.daily_budget || 0 }));
    else if (trusted && h.daily_budget > 0 && !h.shared && res >= S.min_conf && below >= S.scale_conf)
      out.push(act('increase_budget', h.platform, h.kind, h, `Working well: ${res} ${u} at ${money(cp)} each, ${x(cp, t)} the ${money(t)} target (${pct(below)} sure it is under target).`, { from: h.daily_budget, to: round2(h.daily_budget * (1 + S.max_increase_pct / 100)) }));
    else if (trusted && h.daily_budget > 0 && !h.shared && res > 0 && h.spend >= S.min_judge_x * t && above >= 0.9)
      out.push(act('decrease_budget', h.platform, h.kind, h, `Costs ${money(cp)} per ${per}, ${x(cp, t)} the target (${pct(above)} sure it is above target). Reducing budget 20% while it is watched.`, { from: h.daily_budget, to: round2(h.daily_budget * 0.8) }));
    if (goalOf(h) === 'leads' && h.signups >= 10 && h.confirmed / h.signups < S.min_confirm_rate)
      out.push(act('flag', h.platform, h.kind, h, `Only ${h.confirmed} of ${h.signups} signups confirmed their email (${Math.round(100 * h.confirmed / h.signups)}%). The traffic may be low quality. Check placements and the confirmation email.`));
    if (goalOf(h) === 'leads' && h.downloaded != null && h.confirmed >= 10 && h.downloaded / h.confirmed < S.min_download_rate)
      out.push(act('flag', h.platform, h.kind, h, `Only ${h.downloaded} of ${h.confirmed} confirmed subscribers downloaded the manual (${Math.round(100 * h.downloaded / h.confirmed)}%). They may not really want it. Check that the ad promises what the manual gives.`));
  }
  return out;
}

// Hard cap: if budgets add up to more than the cap, shrink them all in proportion.
export function enforceCap(ctx, S) {
  const live = ctx.holders.filter(h => h.status === 'ACTIVE' && h.daily_budget > 0 && !h.shared);
  const total = live.reduce((s, h) => s + h.daily_budget, 0);
  if (!S.daily_cap || total <= S.daily_cap || !total) return [];
  const f = S.daily_cap / total;
  return live.map(h => act('decrease_budget', h.platform, h.kind, h, `Daily budgets add up to ${money(total)}, above your ${money(S.daily_cap)} cap.`, { from: h.daily_budget, to: Math.floor(h.daily_budget * f * 100) / 100, hard: true }));
}
// Emergency brake: today's spend is far above the cap.
export function safety(ctx, S) {
  if (!S.daily_cap || ctx.totals.today_spend <= S.overspend_x * S.daily_cap) return [];
  return ctx.holders.filter(h => h.status === 'ACTIVE').map(h => act('pause', h.platform, h.kind, h, `EMERGENCY: today's spend ${money(ctx.totals.today_spend)} is above ${S.overspend_x}x your ${money(S.daily_cap)} cap. Everything is paused until you review.`, { freed: h.daily_budget || 0, emergency: true }));
}

const RANK = { pause: 0, decrease_budget: 1, flag: 2, increase_budget: 3 };
export const isAuto = (p, S) => ['pause', 'decrease_budget', 'flag'].includes(p.kind) || (p.kind === 'increase_budget' && S.auto_scale);

// Applies every guardrail to the proposed changes. state = { openKeys:Set, cooldown:Map(key -> hours), actionsToday:number }
export function guard(props, ctx, S, state = {}) {
  const accepted = [], dropped = [], open = state.openKeys || new Set(), cd = state.cooldown || new Map();
  let total = ctx.holders.filter(h => h.status === 'ACTIVE').reduce((s, h) => s + (h.daily_budget || 0), 0), n = state.actionsToday || 0;
  const seen = new Set();
  for (const p of [...props].sort((a, b) => (RANK[a.kind] ?? 4) - (RANK[b.kind] ?? 4))) {
    p.params = { ...(p.params || {}) };
    const key = `${p.platform}:${p.kind}:${p.target_ext}`, no = why => dropped.push({ ...p, dropped: why });
    if (open.has(key) || seen.has(key)) { no('already pending'); continue; }
    if (S.paused && !['pause', 'decrease_budget', 'flag'].includes(p.kind)) { no('kill switch is on'); continue; }
    if (p.kind === 'set_bid') { // cost caps: only between 0.3x and max_bid_x times the target, never automatic
      const t = targetFor(p.countries || [], S), b = +p.params.bid;
      if (p.params.bid !== 0 && !(b >= 0.3 * t && b <= S.max_bid_x * t)) { no(`cost cap must be between ${money(0.3 * t)} and ${money(S.max_bid_x * t)}`); continue; }
    }
    if (p.kind === 'increase_budget' || p.kind === 'decrease_budget' || p.kind === 'set_bid') {
      const since = cd.get(`${p.platform}:${p.target_ext}`);
      if (!p.params.hard && since !== undefined && since < S.cooldown_hours) { no(`budget changed ${Math.round(since)}h ago`); continue; }
    }
    if (p.kind === 'increase_budget') {
      const maxTo = p.params.from * (1 + S.max_increase_pct / 100);
      p.params.to = Math.min(p.params.to, round2(maxTo));
      const room = S.daily_cap - total;
      if (room <= 0) { no('daily cap reached'); continue; }
      p.params.to = Math.min(p.params.to, round2(p.params.from + room));
      if (p.params.to <= p.params.from) { no('no room under the cap'); continue; }
      total += p.params.to - p.params.from;
    } else if (p.kind === 'decrease_budget') total -= Math.max(0, p.params.from - p.params.to);
    else if (p.kind === 'pause' && p.params.freed) total -= p.params.freed;
    if (!['pause', 'flag'].includes(p.kind) && n >= S.max_actions_day) { no('daily limit of changes reached'); continue; }
    if (!['pause', 'flag'].includes(p.kind)) n++;
    p.auto = isAuto(p, S); seen.add(key); accepted.push(p);
  }
  return { accepted, dropped };
}

// Checks before a new campaign may be created on a platform. Returns a list of problems (empty = fine).
export function preflightLaunch(campaign, creatives, S, activeBudget, env = process.env) {
  const bad = [], plan = campaign.plan || {}, ad = (plan.adsets || []);
  if (!ad.length) bad.push('The plan has no ad sets.');
  const budget = ad.reduce((s, a) => s + (+a.daily_budget || 0), 0);
  if (activeBudget + budget > S.daily_cap) bad.push(`Starting this would raise total daily budgets to ${money(activeBudget + budget)}, above your ${money(S.daily_cap)} cap.`);
  if (ad.some(a => (+a.daily_budget || 0) < 1)) bad.push('Every ad set needs a daily budget of at least 1.');
  const ok = creatives.filter(c => c.status === 'approved');
  if (!ok.length) bad.push('No approved ads yet. Approve at least one.');
  if (ok.some(c => (c.policy_flags || []).some(f => f.level === 'block'))) bad.push('An approved ad has a policy problem. Edit it first.');
  const goal = campaign.goal || 'leads';
  if (campaign.platform === 'meta' && goal !== 'awareness' && !env.META_PIXEL_ID) bad.push('Add META_PIXEL_ID. Without it Meta cannot learn from your results.');
  if (goal === 'sales' && !env.SALES_URL) bad.push('Add SALES_URL: the page where your paid bundle is sold.');
  return bad;
}

// Ad policy self-check. "block" stops a launch. "warn" is shown in red but allowed.
export function checkCopy({ headline = '', primary_text = '', description = '' } = {}) {
  const all = `${headline}\n${primary_text}\n${description}`, flags = [], add = (level, msg) => flags.push({ level, msg });
  if (/\bguarantee[sd]?\b|\b100\s?%|\bget rich\b|\bovernight\b|\bmiracle\b|\binstantly\b/i.test(all)) add('block', 'Contains a guarantee or an unrealistic promise (guarantee, 100%, overnight, miracle, instantly).');
  if (/\bare you (a|an|the)\b|\byou(?:'| a)re (a|an) (pastor|bishop|reverend|minister|christian|believer|apostle|prophet|evangelist)/i.test(all)) add('block', 'Says or implies who the viewer is ("Are you a..."). Meta rejects ads that assert personal attributes such as religion.');
  if (/\byour (faith|religion|sins?|salvation|beliefs?)\b/i.test(all)) add('block', 'Refers to the viewer\'s beliefs. Describe the resource instead.');
  if (/\b(pastors?|bishops?|christians?|believers?|ministers?) like you\b|\bdear (pastor|bishop|reverend|man of god|woman of god)\b|\bfellow (pastors?|believers?|christians?)\b/i.test(all)) add('block', 'Speaks to the viewer as a pastor or a believer. Meta treats this as naming a personal attribute (religion).');
  if (/\b(earn|make)\s+(\$|£|€|₦)?\d|\bfree money\b|\bdouble your (income|offering|church)\b|\bguaranteed? (growth|results?)\b/i.test(all)) add('block', 'Money or growth claims. Not allowed in ads.');
  if (/[\u2014\u2013]/.test(all)) add('warn', 'Contains an em dash or en dash. Kevin never uses them: use a comma or a full stop.');
  if (/\bclick (here|now)\b|\bshare this\b|\btag (a|someone)\b|\bcomment (below|amen)\b|\btype amen\b/i.test(all)) add('block', 'Engagement bait ("type Amen", "tag someone", "share this"). Meta reduces or rejects these ads.');
  if (/\b(struggling|failing|broken|hopeless|desperate|depressed)\b/i.test(all)) add('warn', 'Negative framing of the viewer ("struggling", "failing"). Meta may reject it.');
  if (/\b(last chance|limited time|only \d+ left|expires)\b/i.test(all)) add('warn', 'Urgency wording. Only use it if it is true.');
  if (/\bheal(ing|s|ed)?\b|\bcure[sd]?\b/i.test(all)) add('warn', 'Health or healing claims are tightly restricted.');
  if ((all.match(/!/g) || []).length > 1) add('warn', 'More than one exclamation mark.');
  if (/\b[A-Z]{4,}\b.*\b[A-Z]{4,}\b/.test(all)) add('warn', 'Several ALL-CAPS words.');
  if (headline.length > 40) add('warn', `Headline is ${headline.length} characters. Over 40 is cut off.`);
  if (primary_text.length > 300) add('warn', 'Main text is long. Under 125 characters shows without "See more".');
  if (!headline.trim() || !primary_text.trim()) add('block', 'Headline and main text are both required.');
  return { ok: !flags.some(f => f.level === 'block'), flags };
}

// Checks before a Google Search campaign is created.
export function preflightGoogle(campaign, S, activeBudget) {
  const bad = [], p = campaign.plan?.pack || {}, budget = +campaign.plan?.adsets?.[0]?.daily_budget || 0;
  if ((p.headlines || []).length < 3) bad.push('Need at least 3 headlines.');
  if ((p.descriptions || []).length < 2) bad.push('Need at least 2 descriptions.');
  if (!(p.keywords || []).length) bad.push('Need at least 1 keyword.');
  if (!(campaign.countries || []).length) bad.push('Choose at least one country.');
  if (budget < 1) bad.push('Daily budget must be at least 1.');
  if (activeBudget + budget > S.daily_cap) bad.push(`Starting this would raise total daily budgets to ${money(activeBudget + budget)}, above your ${money(S.daily_cap)} cap.`);
  return bad;
}

// Landing-page test: is the best page really better than the runner-up? (two-proportion z-test on confirmed subscribers per visitor)
// Landing-page test, done the Bayesian way. Each page's real confirm rate is uncertain: Beta(1 + confirmed, 1 + views - confirmed).
// We draw from those many times and count how often each page comes out on top. That is "the chance this page is the best".
// It compares all pages at once (not just the top two), and it stays honest when you look at it every day.
const gauss = rng => { let u = 0; while (!u) u = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng()); };
export function gamma(k, rng = Math.random) { // Marsaglia and Tsang
  if (k < 1) return gamma(k + 1, rng) * Math.pow(rng() || 1e-12, 1 / k);
  const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) { let x, v; do { x = gauss(rng); v = 1 + c * x; } while (v <= 0); v = v * v * v; const u = rng();
    if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v; }
}
export const sampleBeta = (a, b, rng = Math.random) => { const x = gamma(a, rng); return x / (x + gamma(b, rng)); };
const post = v => [1 + Math.max(0, v.confirmed), 1 + Math.max(0, v.views - v.confirmed)];
// Chance each page is best, and the expected loss (in confirm rate) if we pick each one and it is not really the best.
export function probBest(rows, draws = 4000, rng = Math.random) {
  const ps = rows.map(post), wins = rows.map(() => 0), loss = rows.map(() => 0);
  for (let i = 0; i < draws; i++) {
    const x = ps.map(([a, b]) => sampleBeta(a, b, rng)), m = Math.max(...x), w = x.indexOf(m);
    wins[w]++; x.forEach((v, j) => { loss[j] += m - v; });
  }
  return rows.map((r, j) => ({ ...r, p: wins[j] / draws, loss: loss[j] / draws }));
}
// Thompson sampling: a new visitor gets the page that wins one random draw. Better pages get more visitors as evidence grows.
// Every page keeps at least floor/n of visitors, so a slow start or late confirmations never starve a page.
export function thompsonPick(rows, floor = 0.2, rng = Math.random) {
  if (!rows.length) return null;
  if (rng() < floor) return rows[Math.floor(rng() * rows.length)].id;
  let best = null, top = -1;
  for (const r of rows) { const [a, b] = post(r), x = sampleBeta(a, b, rng); if (x > top) { top = x; best = r.id; } }
  return best;
}
export function compareVariants(rows, minViews = 300, rng = Math.random) {
  const r = probBest(rows.filter(v => v.views > 0), 4000, rng).map(v => ({ ...v, rate: v.confirmed / v.views })).sort((a, b) => b.p - a.p || b.rate - a.rate);
  if (r.length < 2) return { leader: r[0] || null, runnerUp: null, confidence: 0, enough: false, all: r };
  const [a, b] = r;
  // A winner needs: every page seen by enough visitors, and choosing the leader costs almost nothing even if it is wrong
  // (expected loss under 10% of its own rate). This avoids calling a winner on a lucky streak.
  return { leader: a, runnerUp: b, confidence: a.p, enough: r.every(v => v.views >= minViews), safe: a.loss <= 0.1 * Math.max(a.rate, 1e-9), all: r };
}
