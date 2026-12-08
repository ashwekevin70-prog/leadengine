// Predictive counsel: before a budget is raised or a new audience is tried, the agent shows what will probably happen,
// as a range, so you approve with your eyes open. Nothing here changes anything on the platforms.
//
// The model, in plain words:
// - What an ad set costs per confirmed subscriber is uncertain. We draw many possible "true" costs from what it has done so far
//   (the same maths the pause and scale rules use), so the range is wide when there is little data and narrow when there is a lot.
// - More budget brings more results, but usually at a higher cost each (Meta and Google show your ad to less eager people first).
//   "Elasticity" says how much: 1 means results grow as fast as spend, 0.5 means doubling spend brings about 41% more results.
//   The agent learns this number from its own past budget changes; until then it uses 0.7, a common, careful value.
import { gamma } from './rules.js';
import { num, round2 } from './util.js';

export const DEFAULT_ELASTICITY = 0.7;
const rngFrom = (seed = 12345) => () => (seed = (seed * 16807) % 2147483647) / 2147483647; // steady numbers on every page load
const quant = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * s.length)))]; };

// Draws of "cost per result" from spend and results so far. `prior` = a fair guess (usually the target), worth one result.
export function costDraws(spend, results, prior, n = 2000, rng = rngFrom()) {
  return Array.from({ length: n }, () => (num(spend) + prior) / Math.max(1e-9, gamma(1 + Math.max(0, num(results)), rng)));
}
const range = xs => ({ low: round2(quant(xs, 0.1)), mid: round2(quant(xs, 0.5)), high: round2(quant(xs, 0.9)) });

/**
 * Raising (or lowering) one ad set's daily budget.
 * h = { spend, confirmed, days, daily_budget, downloaded, buyers, revenue }   results over the last `days` days
 * returns weekly confirmed and cost per confirmed now and after, each as { low, mid, high } (80% of outcomes fall between low and high)
 */
export function forecastBudget(h, newBudget, { target, elasticity = DEFAULT_ELASTICITY } = {}) {
  const days = Math.max(1, num(h.days) || 7), dailyNow = num(h.spend) / days || num(h.daily_budget), from = num(h.daily_budget) || dailyNow, to = num(newBudget);
  if (!(from > 0) || !(to > 0)) return null;
  const e = Math.min(1, Math.max(0.2, num(elasticity) || DEFAULT_ELASTICITY)), k = to / from;
  const now = costDraws(h.spend, h.confirmed, target), after = now.map(c => c * k ** (1 - e));
  const weekNow = now.map(c => (7 * from) / c), weekAfter = after.map(c => (7 * to) / c);
  const per = (n, d) => (num(h.confirmed) ? num(n) / num(h.confirmed) : null); // quality per confirmed subscriber, assumed to stay as it is
  return { from: round2(from), to: round2(to), elasticity: e, cplNow: range(now), cplAfter: range(after), weekNow: range(weekNow), weekAfter: range(weekAfter),
    extraSpendWeek: round2(7 * (to - from)), extraConfirmedWeek: range(weekAfter.map((x, i) => x - weekNow[i])),
    downloadRate: per(h.downloaded), revenuePerConfirmed: per(h.revenue), basis: `${m(num(h.spend))} spent and ${num(h.confirmed)} confirmed in ${days} days` };
}
const m = x => '$' + Number(x).toFixed(2), r1 = x => Math.max(0, Math.round(x));
export const forecastText = f => !f ? '' : `Forecast for ${m(f.from)} to ${m(f.to)} a day: about ${r1(f.weekAfter.low)} to ${r1(f.weekAfter.high)} confirmed a week (now ${r1(f.weekNow.low)} to ${r1(f.weekNow.high)}), costing ${m(f.cplAfter.low)} to ${m(f.cplAfter.high)} each (now ${m(f.cplNow.low)} to ${m(f.cplNow.high)}). That is ${m(f.extraSpendWeek)} more a week for about ${r1(f.extraConfirmedWeek.mid)} more confirmed${f.revenuePerConfirmed ? `, worth about ${m(f.revenuePerConfirmed * Math.max(0, f.extraConfirmedWeek.mid))} in sales at today's rate` : ''}. 8 in 10 outcomes fall in these ranges. Based on ${f.basis}.`;

/**
 * A new campaign or a new audience: what each ad set will probably bring in its first weeks.
 * adsets = [{ name, countries, daily_budget }], stats = Map(country name -> { spend, confirmed }), account = { spend, confirmed }
 * New audiences usually cost more while the platform learns, so the first week is shown 25% dearer.
 */
export function forecastLaunch(adsets, stats, account, { target, learningPenalty = 1.25 } = {}) {
  const rows = (adsets || []).map(a => {
    const known = (a.countries || []).map(c => stats.get(c)).filter(Boolean);
    const s = known.length ? known.reduce((t, x) => ({ spend: t.spend + num(x.spend), confirmed: t.confirmed + num(x.confirmed) }), { spend: 0, confirmed: 0 }) : { spend: num(account?.spend) * 0.25, confirmed: num(account?.confirmed) * 0.25 };
    const cost = costDraws(s.spend, s.confirmed, target).map(c => c * learningPenalty), b = num(a.daily_budget);
    return { name: a.name, budget: b, from: known.length ? 'these countries' : 'your account as a whole', cpl: range(cost), week: range(cost.map(c => (7 * b) / c)) };
  });
  return rows;
}
export const launchText = rows => rows.map(x => `"${x.name}" (${m(x.budget)} a day): about ${r1(x.week.low)} to ${r1(x.week.high)} confirmed in the first week at ${m(x.cpl.low)} to ${m(x.cpl.high)} each (judged from ${x.from}).`).join(' ');

// Learns elasticity from reviewed budget changes: how much results moved compared with how much spend moved.
export function learnElasticity(outcomes) {
  const es = outcomes.map(o => { const b = o.before || {}, a = o.after || {};
    if (!(num(b.spend) > 0 && num(a.spend) > 0 && num(b.confirmed) > 0 && num(a.confirmed) > 0)) return null;
    const ds = Math.log(num(a.spend) / num(b.spend)); if (Math.abs(ds) < 0.05) return null;
    return Math.log(num(a.confirmed) / num(b.confirmed)) / ds; }).filter(x => x !== null && Number.isFinite(x));
  if (es.length < 3) return { value: DEFAULT_ELASTICITY, n: es.length, learned: false };
  return { value: Math.min(1, Math.max(0.2, quant(es, 0.5))), n: es.length, learned: true };
}
