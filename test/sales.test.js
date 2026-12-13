import test from 'node:test';
import assert from 'node:assert/strict';
import { salesSetup, saleValueSQL, missingRatesSQL, ratesWarning, parseRates, rateOf, platformRate, freshRates, homeCurrency } from '../src/ads/sales.js';
import { typed } from '../src/ads/settings.js';
import { money } from '../src/ads/util.js';
import { convertParams, convertPlan, convertCountryTargets } from '../src/ads/naira-switch.js';

test('naira is home; rates are cleaned; dollars default to 1340', () => {
  assert.deepEqual(parseRates('{"usd":1340,"GBP":1700,"bads":1,"GHS":-3,"NGN":5}'), { NGN: 1, USD: 1340, GBP: 1700 });
  assert.deepEqual(parseRates('not json'), { NGN: 1, USD: 1340 });
  salesSetup({ fx_rates: '{"USD":1400}', account_info: '{"meta":{"currency":"USD"}}' });
  assert.equal(homeCurrency(), 'NGN'); assert.equal(rateOf('USD'), 1400); assert.ok(Number.isNaN(rateOf('KES')));
  assert.equal(platformRate('meta'), 1400); assert.equal(platformRate('google'), 1400); // Google account currency unknown: dollars assumed
  salesSetup({ fx_rates: '{"USD":1400}', account_info: '{"meta":{"currency":"NGN"}}' });
  assert.equal(platformRate('meta'), 1);
});
test('sales SQL turns every known currency into naira and drops unknown ones', () => {
  const s = salesSetup({ fx_rates: '{"USD":1340,"GBP":1700}' });
  assert.equal(saleValueSQL(s), "(CASE upper(coalesce(p.currency, 'NGN')) WHEN 'NGN' THEN p.amount * 1 WHEN 'USD' THEN p.amount * 1340 WHEN 'GBP' THEN p.amount * 1700 ELSE 0 END)");
  assert.match(missingRatesSQL(s), /NOT IN \('NGN','USD','GBP'\)/);
  assert.match(ratesWarning(['GHS']), /"GHS":100 means 100 naira make 1 GHS/);
  assert.equal(ratesWarning([]), '');
});
test('daily rates: naira per unit, big jumps refused', () => {
  const old = { NGN: 1, USD: 1340, GBP: 1700, KES: 10 };
  const r = freshRates(old, { result: 'success', rates: { USD: 1, NGN: 1380, GBP: 0.8 } });
  assert.equal(r.rates.USD, 1380); assert.equal(r.rates.GBP, 1725); assert.deepEqual(r.skipped, ['KES']); assert.equal(r.changed, true);
  const j = freshRates(old, { result: 'success', rates: { USD: 1, NGN: 3000, GBP: 0.8 } });
  assert.equal(j.rates.USD, 1340); assert.ok(j.skipped.includes('USD'));
  assert.deepEqual(freshRates(old, { result: 'error' }), { rates: old, changed: false, skipped: ['all'] });
});
test('settings and money are in naira', () => {
  salesSetup({});
  assert.deepEqual(typed({ fx_rates: '{"USD":1600}' }).sales, { cur: 'NGN', rates: { NGN: 1, USD: 1600 } });
  assert.equal(money(-12.5), '-₦12.50'); assert.equal(money(40200), '₦40,200.00');
});
test('one-time switch multiplies every stored amount by the rate', () => {
  assert.deepEqual(convertParams({ from: 30, to: 36, bid: 0, other: 'x' }, 1340), { from: 40200, to: 48240, bid: 0, other: 'x' });
  assert.deepEqual(convertPlan({ adsets: [{ name: 'a', daily_budget: 10 }], x: 1 }, 1340), { adsets: [{ name: 'a', daily_budget: 13400 }], x: 1 });
  assert.equal(convertCountryTargets('{"Nigeria":1.2}', 1340), '{"Nigeria":1608}');
  assert.equal(convertCountryTargets('{bad', 1340), '{}');
});
