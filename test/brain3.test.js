import test from 'node:test';
import assert from 'node:assert/strict';
import { forecastBudget, forecastText, forecastLaunch, launchText, learnElasticity, costDraws, goalPlan, goalText } from '../src/ads/forecast.js';
import { seasons, upcoming, parseCustom, weekdayPattern, cautionNow } from '../src/ads/calendar.js';
import { featuresOf, guessOffer, creativeBoard, creativeText, pickStyle, comboFindings } from '../src/ads/insights.js';
import { verdict } from '../src/ads/memory.js';
import { detect } from '../src/ads/anomaly.js';
import { ageKey, genderKey } from '../src/ads/google.js';
import { channelBoard, channelText } from '../src/ads/engine.js';
import { typed, DEFAULTS } from '../src/ads/settings.js';

const S = typed({ ...DEFAULTS, daily_cap: '30', target_cpl: '2' });
let seed = 11; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test('forecast: more budget, more results, dearer each; range narrows with data; no em dashes', () => {
  const f = forecastBudget({ spend: 70, confirmed: 35, days: 7, daily_budget: 10, downloaded: 21, revenue: 70 }, 12, { target: 2 });
  assert.ok(f.weekAfter.mid > f.weekNow.mid && f.cplAfter.mid > f.cplNow.mid);
  assert.ok(f.cplNow.low < 2 && f.cplNow.high > 2 && Math.abs(f.cplNow.mid - 2) < 0.4);
  const big = forecastBudget({ spend: 700, confirmed: 350, days: 7, daily_budget: 100 }, 120, { target: 2 }), small = forecastBudget({ spend: 14, confirmed: 7, days: 7, daily_budget: 2 }, 2.4, { target: 2 });
  assert.ok((big.cplNow.high - big.cplNow.low) / big.cplNow.mid < (small.cplNow.high - small.cplNow.low) / small.cplNow.mid);
  assert.ok(forecastBudget({ spend: 70, confirmed: 35, days: 7, daily_budget: 10 }, 12, { target: 2, elasticity: 1 }).cplAfter.mid <= f.cplNow.mid + 0.01);
  const t = forecastText(f); assert.match(t, /Forecast for \$10\.00 to \$12\.00 a day: about \d+ to \d+ confirmed a week/); assert.match(t, /in sales/); assert.doesNotMatch(t, /[—–]/);
  assert.equal(forecastBudget({ spend: 0, confirmed: 0, daily_budget: 0 }, 5, { target: 2 }), null);
  assert.equal(costDraws(10, 5, 2, 10, rng).length, 10);
});
test('forecast: new campaign uses country history, else the account, with a learning premium', () => {
  const rows = forecastLaunch([{ name: 'NG', countries: ['Nigeria'], daily_budget: 10 }, { name: 'New', countries: ['Peru'], daily_budget: 10 }], new Map([['Nigeria', { spend: 100, confirmed: 100 }]]), { spend: 400, confirmed: 100 }, { target: 2 });
  assert.equal(rows[0].from, 'these countries'); assert.equal(rows[1].from, 'your account as a whole');
  assert.ok(rows[0].cpl.mid > 1.1 && rows[0].cpl.mid < 1.5); assert.ok(rows[1].cpl.mid > rows[0].cpl.mid);
  assert.match(launchText(rows), /"NG" \(\$10\.00 a day\): about \d+ to \d+ confirmed in the first week/);
});
test('forecast: elasticity is learned only from enough real budget changes', () => {
  assert.deepEqual(learnElasticity([]), { value: 0.7, n: 0, learned: false });
  const o = (bs, bc, as, ac) => ({ before: { spend: bs, confirmed: bc }, after: { spend: as, confirmed: ac } });
  const e = learnElasticity([o(70, 35, 84, 40), o(100, 50, 120, 57), o(50, 20, 60, 23), o(70, 35, 71, 50)]);
  assert.equal(e.learned, true); assert.equal(e.n, 3); assert.ok(e.value > 0.6 && e.value < 0.85);
});
test('calendar: only ad-price seasons and own dates, caution now', () => {
  assert.ok(!seasons(2026).some(s => /Easter|Lent|Pentecost|Pastor/.test(s.name)));
  assert.equal(seasons(2026).find(s => s.name === 'Black Friday ad prices').start.toISOString().slice(0, 10), '2026-11-24');
  assert.deepEqual(parseCustom('2027-03-10 | Lagos | busy\nbad line\n2027-04-01 to 2027-04-03 | Retreat').map(x => [x.name, x.kind]), [['Lagos', 'caution'], ['Retreat', 'opportunity']]);
  const u = upcoming(new Date('2026-12-08T09:00:00Z')); assert.deepEqual(u.map(x => x.name), ['Pre-Christmas ad prices', 'Cheap ads after Christmas']);
  assert.equal(u[0].inDays, 2); assert.equal(cautionNow(new Date('2026-12-20T09:00:00Z')), true); assert.equal(cautionNow(new Date('2026-12-08T09:00:00Z')), false);
});
test('calendar: weekday pattern only with enough data', () => {
  const rows = [0, 1, 2, 3, 4, 5, 6].map(d => ({ dow: d, spend: 20, confirmed: d === 0 ? 20 : 10 }));
  assert.deepEqual(weekdayPattern(rows).map(x => x.day), ['Sundays']); assert.match(weekdayPattern(rows)[0].text, /Sundays are cheaper/);
  assert.deepEqual(weekdayPattern(rows.map(r => ({ ...r, confirmed: 2 }))), []);
});
test('creative memory: features, offer guess, board by ad match, style pick', () => {
  assert.equal(guessOffer('23 signs your Church structure is broken'), 'checklist'); assert.equal(guessOffer('Can your Church run without you? Get it free'), 'question');
  const f = featuresOf({ id: 3, style_n: 0, headline: 'Free manual', primary_text: 'x'.repeat(200), cta: 'SIGN_UP' });
  assert.deepEqual(f, { style: 'gold', headline: 'short headline (up to 25 letters)', text: 'long main text', button: 'sign up', offer: 'free manual' });
  assert.equal(featuresOf({ image_url: 'https://x/y.jpg', headline: '', primary_text: '' }).style, 'own photo');
  const crs = [{ id: 0, style_n: 0, campaign_ext: 'C1', angle: 'A', headline: 'Short', primary_text: 'p' }, { id: 1, style_n: 0, campaign_ext: 'C1', angle: 'B', headline: 'A much longer headline here ok', primary_text: 'p' }];
  const ads = [{ name: 'NG | a', campaign_ext: 'C1', spend: 60, confirmed: 60, downloaded: 30, clicks: 1, impressions: 1 }, { name: 'NG | b', campaign_ext: 'C1', spend: 60, confirmed: 10, clicks: 1, impressions: 1 }, { name: 'x | zzz', campaign_ext: 'C1', spend: 5, confirmed: 1, clicks: 1, impressions: 1 }];
  const b = creativeBoard(ads, crs, S);
  assert.equal(b.style[0].value, 'navy and gold'); assert.ok(b.style[0].pBest > 0.95); assert.equal(b.style.length, 2);
  assert.match(creativeText(b), /Picture style: navy and gold 100% \(60 confirmed at \$1\.00, 50% downloaded\)/);
  let n = 0; for (let i = 0; i < 200; i++) if (pickStyle(b, rng) === 0) n++; assert.ok(n > 120 && n < 190);
});
test('joined lessons: message x country x downloads', () => {
  const r = comboFindings([{ angle: 'a', country: 'Nigeria', confirmed: 50, downloaded: 40, buyers: 2, revenue: 40 }, { angle: 'b', country: 'Ghana', confirmed: 50, downloaded: 10, buyers: 0 }, { angle: 'c', country: 'Kenya', confirmed: 5, downloaded: 0 }], { rng });
  assert.deepEqual(r.map(x => [x.angle, x.good]), [['a', true], ['b', false]]); assert.match(r[0].text, /80% download it, against 48% on average\. 2 of them bought \(\$40\.00\)/);
  assert.deepEqual(comboFindings([{ angle: 'a', country: 'x', confirmed: 10, downloaded: 5 }]), []);
});
test('reviews judge real fruit: cheaper but poorer is mixed, dearer but richer is mixed', () => {
  assert.equal(verdict({ spend: 100, confirmed: 50, downloaded: 30 }, { spend: 100, confirmed: 70, downloaded: 20 }).v, 'mixed: cheaper, but fewer read the manual');
  assert.equal(verdict({ spend: 100, confirmed: 50, buyers: 1, revenue: 20 }, { spend: 100, confirmed: 30, buyers: 3, revenue: 90 }).v, 'mixed: dearer, but more sales per dollar');
  assert.equal(verdict({ spend: 100, confirmed: 50, downloaded: 30 }, { spend: 100, confirmed: 70, downloaded: 42 }).v, 'better');
});
test('urgent check: a sudden cost jump in one ad set halves its budget', () => {
  const h = { platform: 'meta', ext: 'S1', name: 'NG', spend: 12, signups: 0 };
  const r = detect({ ctx: { ads: [], holders: [] }, todayHolders: [h, { ...h, ext: 'S2', spend: 12, signups: 10 }], base: { spend: 100, signups: 100, confirmed: 50 }, site: { ok: true } }, S);
  assert.deepEqual(r.map(x => [x.code, x.target, x.fix]), [['cost_jump_today', 'S1', 'cut_half']]);
});
test('google: age and gender keys match the Meta shape', () => {
  assert.equal(ageKey('AGE_RANGE_25_34'), '25-34'); assert.equal(ageKey('AGE_RANGE_65_UP'), '65+'); assert.equal(ageKey('AGE_RANGE_UNDETERMINED'), 'unknown');
  assert.equal(genderKey('FEMALE'), 'female'); assert.equal(genderKey('UNDETERMINED'), 'unknown');
});
test('channels: leads decide; reading and sales only tip a close call', () => {
  const ads = [{ platform: 'meta', spend: 100, signups: 90, confirmed: 70, downloaded: 20, buyers: 0, revenue: 0 }, { platform: 'google', spend: 100, signups: 50, confirmed: 40, downloaded: 36, buyers: 3, revenue: 90 }];
  const b = channelBoard(ads, S); assert.equal(b[0].platform, 'meta page'); assert.ok(b[0].pBest > 0.9);
  assert.match(channelText(b), /google: spent \$100\.00, 40 confirmed at \$2\.50, 90% downloaded, 3 bought, \$90\.00 in sales/);
  const even = channelBoard([{ ...ads[0], confirmed: 60, downloaded: 6 }, { ...ads[1], confirmed: 60, downloaded: 54, buyers: 0 }], S);
  assert.equal(even[0].platform, 'google');
});
test('lead goal: pace, budget needed, and the cap', () => {
  assert.equal(goalPlan({ goal: 0, weekConfirmed: 10, weekSpend: 70 }), null);
  const g = goalPlan({ goal: 200, weekConfirmed: 100, weekSpend: 210, cap: 40, elasticity: 0.7 });
  assert.ok(Math.abs(g.needDaily - 30 * Math.pow(2, 1 / 0.7)) < 0.01); assert.ok(g.needDaily > 60); assert.ok(g.atCap > 100 && g.atCap < 200);
  assert.match(goalText(g), /Lead goal: 200 confirmed a week\. Last 7 days: 100 \(50% of the goal\).*about \$80\.\d\d a day is needed \(now \$30\.00\).*cap of \$40\.00 allows about 122 a week/);
  assert.match(goalText(goalPlan({ goal: 100, weekConfirmed: 98, weekSpend: 200, cap: 40 })), /On pace/);
  assert.match(goalText(goalPlan({ goal: 100, weekConfirmed: 2, weekSpend: 20, cap: 40 })), /Too few results/);
  assert.doesNotMatch(goalText(g), /[\u2014\u2013]/);
});
test('settings: new limits are bounded', () => {
  const t = typed({ ...DEFAULTS, critical_minutes: '1', shift_ceiling: '-5' }); assert.equal(t.critical_minutes, 5); assert.equal(t.shift_ceiling, 0);
  assert.equal(typed(DEFAULTS).shift_ceiling, 0); assert.equal(typed({ ...DEFAULTS, weekly_lead_goal: '-3' }).weekly_lead_goal, 0); assert.equal(typed({ ...DEFAULTS, weekly_lead_goal: '250' }).weekly_lead_goal, 250);
});
