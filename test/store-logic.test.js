import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTiers, priceCart, money, currencyFor, subunits, couponProblem, normCode, paidEnough, receiptEmail, cartReminderEmail, CATALOG, compareIn } from '../src/store-logic.js';
const p = (id, ngn, usd = null, extra = {}) => ({ id, title: 'Book ' + id, slug: 'book-' + id, price_ngn: ngn, price_usd: usd, ...extra });

test('volume discounts grow as people add books', () => {
  const tiers = parseTiers('3:10,5:20');
  let c = priceCart([p(1, 5000), p(2, 5000)], { tiers });
  assert.equal(c.total, 10000); assert.deepEqual(c.next, { need: 1, pct: 10 });
  c = priceCart([p(1, 5000), p(2, 5000), p(3, 5000)], { tiers });
  assert.equal(c.discount, 1500); assert.equal(c.total, 13500); assert.equal(c.source, 'tier'); assert.deepEqual(c.next, { need: 2, pct: 20 });
  c = priceCart([1, 2, 3, 4, 5].map(i => p(i, 3000)), { tiers });
  assert.equal(c.total, 12000); assert.equal(c.next, null);
});
test('the same book twice counts once, and drafts without a price are left out', () => {
  const c = priceCart([p(1, 5000), p(1, 5000), p(2, null)]);
  assert.equal(c.count, 1); assert.equal(c.total, 5000);
});
test('coupon or volume discount, whichever is bigger', () => {
  const tiers = parseTiers('3:10');
  const coupon = { code: 'EVENT20', percent: 20, min_items: 1 };
  assert.equal(priceCart([p(1, 10000)], { tiers, coupon }).total, 8000);
  const c = priceCart([p(1, 1000), p(2, 1000), p(3, 1000)], { tiers: parseTiers('3:25'), coupon });
  assert.equal(c.pct, 25); assert.equal(c.source, 'tier'); assert.equal(c.coupon, null);
  assert.equal(priceCart([p(1, 10000)], { coupon: { code: 'X', percent: 50, min_items: 2 } }).total, 10000);
});
test('dollars only when every item has a dollar price', () => {
  assert.equal(currencyFor('NG', true), 'NGN'); assert.equal(currencyFor('GH', true), 'USD'); assert.equal(currencyFor('GH', false), 'NGN');
  assert.equal(priceCart([p(1, 5000, 10), p(2, 5000, 12.5)], { currency: 'USD' }).total, 22.5);
  assert.equal(priceCart([p(1, 5000, 10), p(2, 5000)], { currency: 'USD' }).currency, 'NGN');
  assert.equal(money(12500, 'NGN'), '₦12,500'); assert.equal(money(22.5, 'USD'), '$22.50'); assert.equal(money(10, 'USD'), '$10');
  assert.equal(subunits(13500), 1350000); assert.equal(subunits(22.5), 2250);
  assert.equal(compareIn({ price_ngn: 5000, compare_ngn: 8000 }, 'NGN'), 8000); assert.equal(compareIn({ price_ngn: 5000, compare_ngn: 4000 }, 'NGN'), null);
});
test('coupons and payments are checked', () => {
  assert.equal(normCode(' event-20 !'), 'EVENT-20');
  assert.equal(couponProblem(null), 'That code was not found.');
  assert.equal(couponProblem({ active: true, expires_at: '2000-01-01' }), 'That code has expired.');
  assert.equal(couponProblem({ active: true }), '');
  const o = { total: 13500, currency: 'NGN' };
  assert.ok(paidEnough(o, { amount: 13500, currency: 'NGN' })); assert.ok(!paidEnough(o, { amount: 100, currency: 'NGN' })); assert.ok(!paidEnough(o, { amount: 13500, currency: 'USD' }));
});
test('emails are in Kevin\'s voice, with no dashes', () => {
  const order = { ref: 'ord_ab12cd34ef', currency: 'NGN', total: 13500, items: [{ title: 'The Efficient Church Structure and System Bundle', tag: 'church-structure-bundle' }, { title: 'The Ministry of Helps', tag: 'x' }] };
  for (const m of [receiptEmail(order, 'https://x/store/order/1'), cartReminderEmail(order, 'https://x/store/resume/1')]) {
    assert.match(m.body, /^Beloved \{\{FirstName\}\},/); assert.match(m.body, /Blessings,\nKevin Ashwe\nThe School of the Local Church$/); assert.doesNotMatch(m.body + m.subject, /[–—]/);
  }
  assert.match(receiptEmail(order, 'L').body, /Implementation Guide/); assert.match(receiptEmail(order, 'L').subject, /AB12CD34/);
  assert.equal(CATALOG.length, 33); assert.equal(new Set(CATALOG.map(c => c[0])).size, 33);
});
