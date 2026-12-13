import test from 'node:test';
import assert from 'node:assert/strict';
import { decide, chanceAbove, guard, enforceCap, safety, checkCopy, targetFor, preflightLaunch, preflightGoogle, compareVariants, probBest, thompsonPick, sampleBeta } from '../src/ads/rules.js';
import { FALLBACK, parseJson, maxAdSets, mergeAdSets, planCampaign } from '../src/ads/brain.js';
import { typed, DEFAULTS } from '../src/ads/settings.js';
import { isoFromName, nameFromIso, trackingBlocked, sha } from '../src/ads/util.js';
import { cardSvg } from '../src/ads/image.js';

const S = typed({ ...DEFAULTS, daily_cap: '30', target_cpl: '3' });
const ad = o => ({ platform: 'meta', ext: 'a1', name: 'Ad 1', status: 'ACTIVE', holder_ext: 's1', countries: [], spend: 0, impressions: 5000, clicks: 100, signups: 0, confirmed: 0, frequency: 1, ctr: 0.02, prev_ctr: 0.02, attributed: true, ...o });
const hold = o => ({ platform: 'meta', kind: 'adset', ext: 's1', name: 'Set 1', status: 'ACTIVE', daily_budget: 10, countries: [], shared: false, spend: 0, signups: 0, confirmed: 0, ...o });
const ctx = (ads, holders, extra = {}) => ({ ads, holders, tracking: { meta: { ok: true }, google: { ok: true } }, totals: { active_budget: holders.reduce((t, h) => t + h.daily_budget, 0), today_spend: 0 }, ...extra });

test('does not judge an ad before it has spent enough', () => {
  assert.equal(decide(ctx([ad({ spend: 5 })], [hold()]), S).length, 0);
});
test('pauses an ad that spent 4x target with zero confirmed subscribers', () => {
  const p = decide(ctx([ad({ spend: 12, signups: 4 })], [hold()]), S);
  assert.equal(p[0].kind, 'pause'); assert.match(p[0].reason, /0 confirmed/);
});
test('pauses an ad whose cost per confirmed is too high', () => {
  const p = decide(ctx([ad({ spend: 30, confirmed: 2 })], [hold()]), S); // $15 each vs $3 target
  assert.equal(p.filter(x => x.kind === 'pause').length, 1);
});
test('keeps a good ad', () => assert.equal(decide(ctx([ad({ spend: 20, confirmed: 8 })], [hold({ spend: 20, confirmed: 3 })]), S).filter(x => x.kind === 'pause').length, 0));
test('does not pause on confirmed-based rules when tracking is broken, and flags it', () => {
  const p = decide(ctx([ad({ spend: 50 })], [hold({ spend: 50 })], { tracking: { meta: { ok: false, clicks: 500 }, google: { ok: true } } }), S);
  assert.deepEqual(p.map(x => x.kind), ['flag']);
});
test('ignores ad-level pauses when attribution to the ad is unreliable', () => {
  assert.equal(decide(ctx([ad({ spend: 50, attributed: false })], [hold()]), S).filter(x => x.kind === 'pause').length, 0);
});
test('proposes a budget increase for a winner, capped by max increase', () => {
  const p = decide(ctx([], [hold({ spend: 20, confirmed: 10 })]), S).find(x => x.kind === 'increase_budget');
  assert.equal(p.params.to, 12);
});
test('does not scale on too few results', () => assert.equal(decide(ctx([], [hold({ spend: 4, confirmed: 3 })]), S).filter(x => x.kind === 'increase_budget').length, 0));
test('flags poor confirmation rate', () => assert.ok(decide(ctx([], [hold({ spend: 10, signups: 20, confirmed: 2 })]), S).some(x => x.kind === 'flag')));
test('detects ad fatigue', () => assert.ok(decide(ctx([ad({ spend: 20, confirmed: 8, frequency: 4, ctr: 0.008, prev_ctr: 0.02 })], [hold()]), S).some(x => x.kind === 'refresh_creative')));
test('country targets override the default', () => {
  const T = typed({ ...DEFAULTS, target_cpl: '3', target_cpl_country: '{"Nigeria":1}' });
  assert.equal(targetFor(['Nigeria'], T), 1); assert.equal(targetFor(['Ghana'], T), 3); assert.equal(targetFor(['Nigeria', 'Ghana'], T), 3);
});

test('guard: increases never push total budget past the cap', () => {
  const c = ctx([], [hold({ daily_budget: 28 })]), p = [{ platform: 'meta', kind: 'increase_budget', target_ext: 's1', params: { from: 28, to: 40 } }];
  const { accepted } = guard(p, c, S, {}); assert.equal(accepted[0].params.to, 30);
});
test('guard: drops increase when cap is already reached', () => {
  const c = ctx([], [hold({ daily_budget: 30 })]); assert.equal(guard([{ platform: 'meta', kind: 'increase_budget', target_ext: 's1', params: { from: 30, to: 36 } }], c, S, {}).accepted.length, 0);
});
test('guard: kill switch allows pauses only', () => {
  const K = { ...S, paused: true }, c = ctx([], [hold()]);
  const { accepted } = guard([{ platform: 'meta', kind: 'pause', target_ext: 'a1', params: {} }, { platform: 'meta', kind: 'increase_budget', target_ext: 's1', params: { from: 10, to: 12 } }], c, K, {});
  assert.deepEqual(accepted.map(x => x.kind), ['pause']);
});
test('guard: cooldown blocks repeated budget changes', () => {
  const c = ctx([], [hold()]), cd = new Map([['meta:s1', 10]]);
  assert.equal(guard([{ platform: 'meta', kind: 'increase_budget', target_ext: 's1', params: { from: 10, to: 12 } }], c, S, { cooldown: cd }).accepted.length, 0);
});
test('guard: auto only for safe actions unless auto_scale is on', () => {
  const c = ctx([], [hold()]), up = { platform: 'meta', kind: 'increase_budget', target_ext: 's1', params: { from: 10, to: 12 } }, pz = { platform: 'meta', kind: 'pause', target_ext: 'a1', params: {} };
  assert.deepEqual(guard([{ ...up, params: { ...up.params } }, pz], c, S, {}).accepted.map(x => [x.kind, x.auto]), [['pause', true], ['increase_budget', false]]);
  assert.equal(guard([{ ...up, params: { ...up.params } }], c, { ...S, auto_scale: true }, {}).accepted[0].auto, true);
});
test('guard: skips what is already pending', () => {
  assert.equal(guard([{ platform: 'meta', kind: 'pause', target_ext: 'a1', params: {} }], ctx([], [hold()]), S, { openKeys: new Set(['meta:pause:a1']) }).accepted.length, 0);
});
test('guard: limits non-pause changes per day but never pauses', () => {
  const c = ctx([], [hold({ daily_budget: 1 })]), many = Array.from({ length: 5 }, (_, i) => ({ platform: 'meta', kind: 'decrease_budget', target_ext: 'h' + i, params: { from: 5, to: 4 } })).concat([{ platform: 'meta', kind: 'pause', target_ext: 'z', params: {} }]);
  const { accepted } = guard(many, c, { ...S, max_actions_day: 2 }, {}); assert.equal(accepted.filter(x => x.kind === 'decrease_budget').length, 2); assert.ok(accepted.some(x => x.kind === 'pause'));
});
test('enforceCap shrinks budgets in proportion', () => {
  const out = enforceCap(ctx([], [hold({ ext: 'a', daily_budget: 30 }), hold({ ext: 'b', daily_budget: 30 })]), S);
  assert.deepEqual(out.map(o => o.params.to), [15, 15]);
});
test('safety pauses everything on a large overspend', () => { // the cap is 30 and the stop is at 1.8x (54); Meta may spend up to 1.75x on a normal day
  const c = ctx([], [hold(), hold({ ext: 's2' })], { totals: { active_budget: 20, today_spend: 60 } });
  assert.equal(safety(c, S).length, 2); assert.equal(safety({ ...c, totals: { active_budget: 20, today_spend: 20 } }, S).length, 0);
});
test('preflight blocks a launch with no approved ads, missing pixel or over-cap budget', () => {
  const camp = { platform: 'meta', plan: { adsets: [{ name: 'x', daily_budget: 40 }] } };
  const bad = preflightLaunch(camp, [], S, 0, {}); assert.equal(bad.length, 3);
  assert.equal(preflightLaunch({ platform: 'meta', plan: { adsets: [{ daily_budget: 10 }] } }, [{ status: 'approved', policy_flags: [] }], S, 0, { META_PIXEL_ID: '1' }).length, 0);
});

test('policy check blocks personal attribute and guarantee wording', () => {
  assert.equal(checkCopy({ headline: 'Are you a pastor?', primary_text: 'Get the kit' }).ok, false);
  assert.equal(checkCopy({ headline: 'Grow overnight', primary_text: 'Guaranteed growth' }).ok, false);
  assert.equal(checkCopy({ headline: 'Free kit', primary_text: 'Your faith will grow' }).ok, false);
  assert.ok(checkCopy({ headline: 'Free Starter Kit', primary_text: 'See your church on one page.' }).ok);
  assert.ok(checkCopy({ headline: 'Help for struggling churches', primary_text: 'Free kit' }).flags.some(f => f.level === 'warn'));
});
test('all built-in fallback ads pass the policy check', () => FALLBACK.forEach(c => assert.ok(checkCopy(c).ok && !checkCopy(c).flags.length, c.headline)));
test('parseJson finds JSON inside chatter and fences', () => assert.deepEqual(parseJson('Sure!\n```json\n[{"a":1}]\n```'), [{ a: 1 }]));
test('settings fall back to safe numbers on garbage', () => { const t = typed({ ...DEFAULTS, daily_cap: 'abc', target_cpl_country: '{bad', max_increase_pct: '999' }); assert.equal(t.daily_cap, 40000); assert.equal(t.max_increase_pct, 100); assert.deepEqual(t.countryTargets, {}); assert.equal(t.mode, 'dry_run'); });
test('country helpers', () => { assert.equal(isoFromName('Nigeria'), 'NG'); assert.equal(isoFromName('united states'), 'US'); assert.equal(nameFromIso('GH'), 'Ghana'); assert.equal(trackingBlocked('Germany'), true); assert.equal(trackingBlocked('Nigeria'), false); });
test('email hash matches the platform rule (trim, lowercase, sha256)', () => assert.equal(sha(' A@B.com '), sha('a@b.com')));
test('text card escapes markup', () => assert.ok(!cardSvg({ headline: '<script>', primary_text: 'a & b' }).includes('<script>')));

test('sales campaigns are judged on sales and the sales target', () => {
  const Sx = { ...S, target_cpa: 25 };
  assert.equal(decide(ctx([ad({ goal: 'sales', spend: 40, confirmed: 9, sales: 0 })], [hold()]), Sx).filter(x => x.kind === 'pause').length, 0); // below 3x25
  assert.match(decide(ctx([ad({ goal: 'sales', spend: 100, confirmed: 9, sales: 0 })], [hold()]), Sx)[0].reason, /0 sales/);
  const up = decide(ctx([], [hold({ goal: 'sales', spend: 100, sales: 8 })]), Sx).find(x => x.kind === 'increase_budget'); assert.ok(up); assert.match(up.reason, /sales/);
});
test('awareness campaigns are never paused for lack of results, but fatigue and safety still apply', () => {
  const c = ctx([ad({ goal: 'awareness', spend: 500, confirmed: 0 })], [hold({ goal: 'awareness', spend: 500 })]);
  assert.equal(decide(c, S).length, 0);
  assert.ok(decide(ctx([ad({ goal: 'awareness', spend: 20, frequency: 4, ctr: 0.005, prev_ctr: 0.02 })], [hold({ goal: 'awareness' })]), S).some(x => x.kind === 'refresh_creative'));
});
test('preflight: sales needs SALES_URL, awareness needs no pixel', () => {
  const camp = g => ({ platform: 'meta', goal: g, plan: { adsets: [{ daily_budget: 5 }] } }), ok = [{ status: 'approved', policy_flags: [] }];
  assert.match(preflightLaunch(camp('sales'), ok, S, 0, { META_PIXEL_ID: '1' }).join(), /SALES_URL/);
  assert.equal(preflightLaunch(camp('awareness'), ok, S, 0, {}).length, 0);
});
test('preflight google', () => {
  const c = { countries: ['Nigeria'], plan: { adsets: [{ daily_budget: 5 }], pack: { headlines: ['a', 'b', 'c'], descriptions: ['x', 'y'], keywords: ['k'] } } };
  assert.equal(preflightGoogle(c, S, 0).length, 0); assert.ok(preflightGoogle({ ...c, plan: { ...c.plan, pack: { headlines: ['a'] } } }, S, 0).length >= 3); assert.match(preflightGoogle(c, S, 28).join(), /cap/);
});
test('landing test: needs enough visitors and a real difference', () => {
  const rows = [{ id: 0, name: 'Original', views: 1000, confirmed: 40 }, { id: 1, name: 'B', views: 1000, confirmed: 70 }];
  const r = compareVariants(rows); assert.equal(r.leader.id, 1); assert.ok(r.confidence > 0.99 && r.enough);
  assert.ok(compareVariants([{ id: 0, views: 1000, confirmed: 40 }, { id: 1, views: 1000, confirmed: 43 }]).confidence < 0.7);
  assert.equal(compareVariants([{ id: 0, views: 100, confirmed: 2 }, { id: 1, views: 100, confirmed: 9 }]).enough, false);
  assert.equal(compareVariants([{ id: 0, views: 100, confirmed: 2 }]).enough, false);
});
test('ad pictures: five looks, tall Story size, still escaped', () => {
  const look = i => cardSvg({ id: i, headline: 'Free Kit', primary_text: 'See your church' });
  assert.equal(new Set([0, 1, 2, 3, 4].map(look)).size, 5);
  assert.match(cardSvg({ id: 0, headline: 'A', primary_text: 'B' }, { story: true }), /height="1920"/);
  assert.ok(!cardSvg({ id: 2, headline: '<img onerror=x>', primary_text: '"q"' }, { story: true }).includes('<img'));
});

test('money shows thousands separators', async () => {
  const { money } = await import('../src/ads/util.js');
  process.env.ADS_CURRENCY_SYMBOL = '₦';
  assert.equal(money(1500), '₦1,500.00');
  assert.equal(money(1234567.891), '₦1,234,567.89');
  assert.equal(money(0.5), '₦0.50');
  assert.equal(money(NaN), '₦–');
  delete process.env.ADS_CURRENCY_SYMBOL;
});

test('chance that the real cost is above a limit', () => {
  assert.ok(chanceAbove(12, 0, 3.6, 3) > 0.98);         // $12 spent, nothing back
  assert.ok(chanceAbove(9.5, 0, 3.6, 3) < 0.98);        // not sure yet
  assert.ok(chanceAbove(30, 15, 3.6, 3) < 0.05);        // $2 each, clearly fine
  assert.ok(chanceAbove(3000, 1500, 3.6, 3) < 1e-6);    // big numbers stay stable
  const a = chanceAbove(20, 4, 4, 3), b = chanceAbove(40, 4, 4, 3); assert.ok(b > a); // more spend, same results: worse
});
test('one unlucky ad set does not pause a good ad that runs in other ad sets', () => {
  const same = { creative: 'c1' };
  const p = decide(ctx([ad({ ...same, ext: 'a1', holder_ext: 's1', spend: 12, confirmed: 0 }), ad({ ...same, ext: 'a2', holder_ext: 's2', spend: 20, confirmed: 10 })], [hold(), hold({ ext: 's2' })]), S);
  assert.equal(p.filter(x => x.kind === 'pause').length, 0);
});
test('a bad ad is paused in every ad set it runs in', () => {
  const same = { creative: 'c1' };
  const p = decide(ctx([ad({ ...same, ext: 'a1', holder_ext: 's1', spend: 8 }), ad({ ...same, ext: 'a2', holder_ext: 's2', spend: 8 })], [hold(), hold({ ext: 's2' })]), S).filter(x => x.kind === 'pause');
  assert.equal(p.length, 2); assert.match(p[0].reason, /across 2 ad sets/);
});
test('judges on 30-day numbers when they are there', () => {
  assert.equal(decide(ctx([ad({ spend: 2, life: { spend: 30, confirmed: 15, sales: 0 } })], [hold()]), S).filter(x => x.kind === 'pause').length, 0);
  assert.equal(decide(ctx([ad({ spend: 2, life: { spend: 15, confirmed: 0, sales: 0 } })], [hold()]), S)[0].kind, 'pause');
});
test('flags when few people download the manual', () => {
  assert.ok(decide(ctx([], [hold({ spend: 20, signups: 22, confirmed: 20, downloaded: 3 })]), S).some(x => x.kind === 'flag' && /download/i.test(x.reason)));
  assert.ok(!decide(ctx([], [hold({ spend: 20, signups: 22, confirmed: 20, downloaded: 15 })]), S).some(x => x.kind === 'flag' && /download/i.test(x.reason)));
});
test('new settings are clamped to safe ranges', () => {
  const t = typed({ ...DEFAULTS, pause_conf: '5', scale_conf: '0', pause_margin: 'x', min_download_rate: '2' });
  assert.equal(t.pause_conf, 0.999); assert.equal(t.scale_conf, 0.5); assert.equal(t.pause_margin, 1.2); assert.equal(t.min_download_rate, 1);
});

const seeded = (n = 7) => () => { n = (n * 16807) % 2147483647; return (n - 1) / 2147483646; };
test('beta draws average to the right rate', () => {
  const r = seeded(); let t = 0; for (let i = 0; i < 4000; i++) t += sampleBeta(41, 961, r);
  assert.ok(Math.abs(t / 4000 - 41 / 1002) < 0.002);
});
test('chance of being best: a clear winner, and a coin toss', () => {
  const r = seeded();
  const clear = probBest([{ id: 0, views: 1000, confirmed: 40 }, { id: 1, views: 1000, confirmed: 70 }], 4000, r);
  assert.ok(clear[1].p > 0.99);
  const close = probBest([{ id: 0, views: 1000, confirmed: 40 }, { id: 1, views: 1000, confirmed: 41 }], 4000, r);
  assert.ok(close[0].p > 0.3 && close[0].p < 0.7);
});
test('landing test looks at all pages, not just the top two', () => {
  const r = seeded(), c = compareVariants([{ id: 0, views: 900, confirmed: 45 }, { id: 1, views: 900, confirmed: 46 }, { id: 2, views: 900, confirmed: 47 }], 300, r);
  assert.ok(c.confidence < 0.6); assert.equal(c.all.length, 3);
});
test('thompson sampling sends most new visitors to the better page, but never all', () => {
  const r = seeded(), rows = [{ id: 0, views: 600, confirmed: 18 }, { id: 1, views: 600, confirmed: 42 }], n = { 0: 0, 1: 0 };
  for (let i = 0; i < 2000; i++) n[thompsonPick(rows, 0.2, r)]++;
  assert.ok(n[1] > 1600 && n[0] >= 150, JSON.stringify(n));
  const fresh = { 0: 0, 1: 0 }; for (let i = 0; i < 2000; i++) fresh[thompsonPick([{ id: 0, views: 0, confirmed: 0 }, { id: 1, views: 0, confirmed: 0 }], 0.2, r)]++;
  assert.ok(fresh[0] > 850 && fresh[1] > 850, JSON.stringify(fresh)); // no data yet: an even split
});

test('small budgets get one ad set, bigger budgets may get more', () => {
  assert.equal(maxAdSets(10, 3), 1); assert.equal(maxAdSets(30, 3), 1); assert.equal(maxAdSets(45, 3), 2); assert.equal(maxAdSets(1000, 3), 5);
});
test('extra ad sets are merged, budget and countries kept', () => {
  const sets = [{ name: 'NG', countries: ['Nigeria'], daily_budget: 5, interests: ['Church'] }, { name: 'GH', countries: ['Ghana'], daily_budget: 3, interests: ['Pastor'] }, { name: 'KE', countries: ['Kenya'], daily_budget: 2, interests: ['Church'] }];
  const one = mergeAdSets(sets, 1); assert.equal(one.length, 1); assert.deepEqual(one[0].countries.sort(), ['Ghana', 'Kenya', 'Nigeria']); assert.equal(one[0].daily_budget, 10); assert.deepEqual(one[0].interests.sort(), ['Church', 'Pastor']);
  const two = mergeAdSets(sets, 2); assert.equal(two.length, 2); assert.equal(two[0].name, 'NG'); assert.deepEqual(two[1].countries.sort(), ['Ghana', 'Kenya']);
});
test('built-in plan: one ad set for a small budget, Advantage+ on', async () => {
  const p = await planCampaign({ countries: ['Nigeria', 'Ghana', 'Kenya'], daily_budget: 10, target: 3 });
  assert.equal(p.adsets.length, 1); assert.equal(p.adsets[0].daily_budget, 10); assert.equal(p.advantage_audience, true);
  assert.equal((await planCampaign({ countries: ['Nigeria'], daily_budget: 10, advantage: false })).advantage_audience, false);
});
