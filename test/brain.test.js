import test from 'node:test';
import assert from 'node:assert/strict';
import { detect } from '../src/ads/anomaly.js';
import { judgeCountries, angleOdds, angleOf, angleBoard, anglePlan, audienceText } from '../src/ads/insights.js';
import { verdict, lessonFor, memoryLines } from '../src/ads/memory.js';
import { checkCopy, guard } from '../src/ads/rules.js';
import { typed, DEFAULTS } from '../src/ads/settings.js';
import { sanitizeSuggestion } from '../src/ads/engine.js';

const S = typed({ ...DEFAULTS, daily_cap: '30', target_cpl: '2' });
let seed = 7; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const holder = { platform: 'meta', kind: 'adset', ext: 'S1', name: 'Nigeria', status: 'ACTIVE', daily_budget: 10, countries: ['Nigeria'], spend: 50, confirmed: 20 };
const ad = { platform: 'meta', ext: 'A1', name: 'Nigeria | two weeks test', status: 'ACTIVE', holder_ext: 'S1', campaign_ext: 'C1', spend: 50, confirmed: 20, clicks: 400, impressions: 20000, frequency: 4.2, ctr: 0.01, prev_ctr: 0.02, countries: ['Nigeria'] };
const ctx = { ads: [ad], holders: [holder], totals: { active_budget: 10, today_spend: 2 }, tracking: {} };
const codes = r => r.map(x => x.code).sort();

test('watchman: a healthy account raises nothing', () => {
  assert.deepEqual(detect({ ctx: { ads: [{ ...ad, frequency: 1.5, ctr: 0.02 }], holders: [holder] }, today: { spend: 3, clicks: 40, signups: 5, dayFrac: 0.5 }, recent: { spend: 30, signups: 30, confirmed: 15 }, base: { spend: 140, signups: 140, confirmed: 70 }, site: { ok: true } }, S), []);
});
test('watchman: site down pauses only after 2 failed checks, and only once the page was ever reachable', () => {
  const run = site => detect({ ctx, site }, S);
  assert.deepEqual(codes(run({ ok: false, fails: 1 })).filter(c => c === 'site_down'), []);
  assert.equal(run({ ok: false, fails: 2 }).find(x => x.code === 'site_down').fix, 'pause_all');
  assert.equal(run({ ok: false, fails: 5, trusted: false }).find(x => x.code === 'site_down'), undefined);
});
test('watchman: tracking break, fast spending, confirm drop, cost spike, tired and rejected ads', () => {
  const r = detect({ ctx: { ads: [ad, { ...ad, ext: 'A2', name: 'Bad', status: 'ISSUE' }], holders: [holder] }, today: { spend: 25, clicks: 120, signups: 0, dayFrac: 0.4 },
    recent: { spend: 60, signups: 40, confirmed: 4 }, base: { spend: 100, signups: 100, confirmed: 60 }, site: { ok: true }, syncFails: 3 }, S);
  assert.deepEqual(codes(r), ['ad_fatigue', 'confirm_drop', 'cpl_spike', 'rejected_ad', 'spend_pace', 'sync_failing', 'tracking_break']);
  assert.equal(r.find(x => x.code === 'ad_fatigue').fix, 'refresh');
});
test('watchman: an active ad set that spends nothing is reported', () => {
  assert.deepEqual(codes(detect({ ctx: { ads: [ad], holders: [{ ...holder, spend: 0 }] }, site: { ok: true } }, S)), ['ad_fatigue', 'no_delivery']);
});
test('countries: scale the cheap one, cut the expensive one, wait on the small one', () => {
  const r = judgeCountries([{ country: 'Nigeria', spend: 60, confirmed: 60, signups: 90 }, { country: 'Kenya', spend: 60, confirmed: 3, signups: 40 }, { country: 'Ghana', spend: 2, confirmed: 1, signups: 2 }], S);
  const by = Object.fromEntries(r.map(x => [x.country, x.advice]));
  assert.deepEqual(by, { Nigeria: 'scale', Kenya: 'cut', Ghana: 'learning' });
  assert.equal(r.find(x => x.country === 'Kenya').lowQuality, true);
  assert.match(audienceText({ countries: r }), /Nigeria: spent \$60\.00, 60 confirmed/);
});
test('angles: names split, the clear winner gets the odds, the plan keeps exploring', () => {
  assert.equal(angleOf('Nigeria | Two Weeks Test'), 'two weeks test'); assert.equal(angleOf('Plain'), 'plain');
  const b = angleOdds([{ angle: 'a', spend: 100, confirmed: 80 }, { angle: 'b', spend: 100, confirmed: 20 }, { angle: 'c', spend: 0, confirmed: 0 }], 2, 3000, rng);
  assert.equal(b[0].angle, 'a'); assert.ok(b[0].pBest > 0.99); assert.equal(b.find(x => x.angle === 'c').pBest, 0);
  const board = angleBoard([{ ...ad, name: 'x | a', spend: 100, confirmed: 80 }, { ...ad, name: 'y | a', spend: 10, confirmed: 5 }, { ...ad, name: 'x | b', spend: 100, confirmed: 2 }], S);
  assert.equal(board[0].ads, 2);
  assert.deepEqual(anglePlan(board, 5), { exploit: 3, explore: 2, winners: ['a'], avoid: ['b'] });
  assert.deepEqual(anglePlan([], 3), { exploit: 0, explore: 3, winners: [], avoid: [] });
});
test('memory: reviews say better, worse or the same, with evidence', () => {
  assert.equal(verdict({ spend: 100, confirmed: 50 }, { spend: 100, confirmed: 70 }).v, 'better');
  assert.equal(verdict({ spend: 100, confirmed: 50 }, { spend: 100, confirmed: 30 }).v, 'worse');
  assert.equal(verdict({ spend: 0, confirmed: 0 }, { spend: 0, confirmed: 0 }).v, 'unclear');
  const L = lessonFor({ kind: 'increase_budget', target_name: 'Nigeria', params: { from: 10, to: 12 }, executed_at: '2026-11-01T10:00:00Z' }, { spend: 70, confirmed: 35 }, { spend: 84, confirmed: 30 });
  assert.match(L.text, /Raising the budget of "Nigeria" \(\$10\.00 to \$12\.00 a day\).*from \$2\.00 to \$2\.80.*\(worse\)/); assert.doesNotMatch(L.text, /[—–]/);
  assert.match(memoryLines([{ kind: 'rule', text: 'Never mention tithes', confidence: 0.9 }, { kind: 'lesson', text: 'X works', evidence: 'e', confidence: 0.7 }]), /\[OWNER RULE\] Never mention tithes\n- X works \(evidence: e\) \[70% sure\]/);
});
test('compliance: new checks for addressing believers, money claims, engagement bait and dashes', () => {
  const lvl = t => checkCopy({ headline: 'Free manual', primary_text: t }).flags.map(f => f.level);
  assert.ok(lvl('Dear Pastor, get the free manual').includes('block'));
  assert.ok(lvl('Pastors like you love this').includes('block'));
  assert.ok(lvl('Type Amen to receive it').includes('block'));
  assert.ok(lvl('Double your offering this year').includes('block'));
  assert.deepEqual(lvl('See the 23 signs — free'), ['warn']);
  assert.deepEqual(lvl('See the 23 signs your Church structure needs work. Free for Church leaders.'), []);
});
test('cost caps: within limits, never automatic, cooldown applies', () => {
  const p = b => ({ kind: 'set_bid', platform: 'meta', target_kind: 'adset', target_ext: 'S1', target_name: 'N', countries: ['Nigeria'], params: { bid: b } });
  const g = (props, st) => guard(props, ctx, S, st);
  assert.equal(g([p(2.5)]).accepted[0].auto, false);
  assert.match(g([p(9)]).dropped[0].dropped, /between/); assert.match(g([p(0.1)]).dropped[0].dropped, /between/);
  assert.equal(g([p(0)]).accepted.length, 1);
  assert.match(g([p(2.5)], { cooldown: new Map([['meta:S1', 5]]) }).dropped[0].dropped, /changed 5h ago/);
});
test('analyst suggestions: only real targets and sane numbers get through', () => {
  assert.equal(sanitizeSuggestion({ kind: 'delete_account', target_ext: 'S1' }, ctx), null);
  assert.equal(sanitizeSuggestion({ kind: 'pause', target_ext: 'NOPE' }, ctx), null);
  assert.equal(sanitizeSuggestion({ kind: 'increase_budget', target_ext: 'S1', params: { to: 8 } }, ctx), null);
  assert.deepEqual(sanitizeSuggestion({ kind: 'increase_budget', platform: 'meta', target_ext: 'S1', params: { to: 12 }, reason: 'cheap' }, ctx).params, { from: 10, to: 12 });
  assert.equal(sanitizeSuggestion({ kind: 'refresh_creative', target_ext: 'A1' }, ctx).params.campaign_ext, 'C1');
  assert.equal(sanitizeSuggestion({ kind: 'pause', target_ext: 'A1' }, ctx).target_kind, 'ad');
});
