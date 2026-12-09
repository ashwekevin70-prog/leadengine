import test from 'node:test';
import assert from 'node:assert/strict';
import { planSpacing, GAP_H } from '../src/spacing.js';
const now = Date.parse('2026-12-09T12:00:00Z'), h = x => new Date(now + x * 3600e3);
const d = (id, sid, at, last = null, kind = 'drip') => ({ id, kind, subscriber_id: sid, scheduled_at: at, last_sent: last });

test('a single follow-up with nothing recent goes out', () => {
  assert.deepEqual(planSpacing([d(1, 7, h(-1))], now), []);
});
test('after a pause, overdue follow-ups go one per day in order', () => {
  const p = planSpacing([d(3, 7, h(-24)), d(1, 7, h(-96)), d(2, 7, h(-48))], now);
  assert.equal(p.length, 1); assert.deepEqual(p[0].ids, [2, 3]);
  assert.deepEqual(p[0].from, h(-48)); assert.deepEqual(p[0].to, h(GAP_H));
});
test('a follow-up waits if they got an email a few hours ago', () => {
  const p = planSpacing([d(5, 8, h(-1), h(-3))], now);
  assert.deepEqual(p[0].ids, [5]); assert.deepEqual(p[0].to, h(GAP_H - 3));
});
test('a follow-up waits when a newsletter goes to them now, the newsletter is not held', () => {
  const p = planSpacing([d(5, 8, h(-1)), d(6, 8, h(-1), null, 'broadcast')], now);
  assert.deepEqual(p[0].ids, [5]);
});
test('different people do not hold each other back', () => {
  assert.deepEqual(planSpacing([d(1, 1, h(-1)), d(2, 2, h(-1)), d(3, 3, h(-1))], now), []);
});
