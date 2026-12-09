import test from 'node:test';
import assert from 'node:assert/strict';
import { phase, simOffset, ics, grantsFor, slugify, fmtTime, emailConfirm, emailReminder, emailReplay } from '../src/event-logic.js';
const ev = { id: 7, title: 'Structure, Systems; and You', kind: 'broadcast', starts_at: '2026-12-20T09:00:00Z', duration_min: 90 };
const t = s => Date.parse(s);
test('phase: upcoming, doors open, live, overrun, ended', () => {
  assert.equal(phase(ev, t('2026-12-20T08:30:00Z')), 'upcoming');
  assert.equal(phase(ev, t('2026-12-20T08:50:00Z')), 'open');
  assert.equal(phase(ev, t('2026-12-20T09:10:00Z')), 'live');
  assert.equal(phase(ev, t('2026-12-20T11:00:00Z')), 'live'); // overran a little
  assert.equal(phase(ev, t('2026-12-20T11:31:00Z')), 'ended');
  assert.equal(phase({ ...ev, kind: 'prerecorded' }, t('2026-12-20T10:31:00Z')), 'ended'); // a recording ends on time
});
test('pre-recorded: everyone at the same point', () => {
  assert.equal(simOffset(ev, t('2026-12-20T08:59:00Z')), null);
  assert.equal(simOffset(ev, t('2026-12-20T09:10:30Z')), 630);
});
test('calendar file', () => {
  const c = ics(ev, 'https://join.kevinashwe.com/e/abc', new Date('2026-12-01T00:00:00Z'));
  assert.match(c, /DTSTART:20261220T090000Z/); assert.match(c, /DTEND:20261220T103000Z/);
  assert.match(c, /SUMMARY:Structure\\, Systems\\; and You/); assert.ok(c.includes('\r\n'));
});
test('who may speak', () => {
  assert.equal(grantsFor('guest', 'broadcast', 'r').canPublish, false);
  assert.equal(grantsFor('guest', 'meeting', 'r').canPublish, true);
  assert.equal(grantsFor('host', 'broadcast', 'r').roomAdmin, true);
  assert.equal(grantsFor('guest', 'broadcast', 'r').roomAdmin, false);
});
test('slugs and local times', () => {
  assert.equal(slugify('Pastors\' Summit 2027: Structure & Growth!'), 'pastors-summit-2027-structure-growth');
  assert.equal(slugify('***'), 'event');
  assert.match(fmtTime('2026-12-20T09:00:00Z', 'Africa/Nairobi'), /12:00\s?pm \(Africa\/Nairobi time\)/);
  assert.match(fmtTime('2026-12-20T09:00:00Z', 'Bad/Zone'), /Lagos/);
});
test('event emails: voice, signature, no dashes', () => {
  for (const e of [emailConfirm(ev, 'L', 'W'), emailReminder(ev, 'L', 'W', '24h'), emailReminder(ev, 'L', 'W', '1h'), emailReplay(ev, 'L')]) {
    assert.ok(e.body.startsWith('Beloved {{FirstName}},')); assert.ok(e.body.endsWith('Blessings,\nKevin Ashwe\nThe School of the Local Church'));
    assert.ok(!/[\u2013\u2014]/.test(e.subject + e.body)); assert.ok(e.body.includes('L'));
  }
});

test('admin time in a chosen zone', async () => {
  const { zonedToUtc, localInput } = await import('../src/event-logic.js');
  assert.equal(zonedToUtc('2026-12-20T19:00', 'Africa/Lagos').toISOString(), '2026-12-20T18:00:00.000Z');
  assert.equal(zonedToUtc('2026-07-01T09:30', 'America/New_York').toISOString(), '2026-07-01T13:30:00.000Z');
  assert.equal(localInput('2026-12-20T18:00:00Z', 'Africa/Lagos'), '2026-12-20T19:00');
  assert.equal(zonedToUtc('nonsense'), null);
});
