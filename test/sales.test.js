import test from 'node:test';
import assert from 'node:assert/strict';
import { salesSetup, saleValueSQL, missingRatesSQL, ratesWarning } from '../src/ads/sales.js';
import { typed } from '../src/ads/settings.js';
import { money } from '../src/ads/util.js';

test('report currency comes from the Meta account, rates are cleaned', () => {
  const s = salesSetup({ account_info: '{"meta":{"currency":"USD"}}', sales_rates: '{"ngn":1550,"usd":2,"bads":1,"GHS":-3,"x\');drop":5}' });
  assert.deepEqual(s, { cur: 'USD', rates: { NGN: 1550 } });
  assert.equal(salesSetup({ sales_rates: 'not json' }).cur, 'USD');
  assert.deepEqual(salesSetup({ account_info: '{"meta":{"currency":"NGN"}}' }), { cur: 'NGN', rates: {} });
});
test('sales SQL converts known currencies and drops unknown ones', () => {
  const sql = saleValueSQL({ cur: 'USD', rates: { NGN: 1550 } });
  assert.match(sql, /WHEN 'USD' THEN p\.amount WHEN 'NGN' THEN p\.amount \/ 1550 ELSE 0 END/);
  assert.match(missingRatesSQL({ cur: 'USD', rates: { NGN: 1550 } }), /NOT IN \('USD','NGN'\)/);
  assert.match(ratesWarning(['NGN'], { cur: 'USD' }), /\{"NGN":1550\} means 1,550 NGN make 1 USD/);
  assert.equal(ratesWarning([], { cur: 'USD' }), '');
});
test('settings carry the sales setup; losses show a minus sign', () => {
  assert.deepEqual(typed({ sales_rates: '{"NGN":1600}', account_info: '{"meta":{"currency":"USD"}}' }).sales, { cur: 'USD', rates: { NGN: 1600 } });
  assert.equal(money(-12.5), '-$12.50');
  assert.equal(money(3), '$3.00');
});
