import test from 'node:test';
import assert from 'node:assert/strict';
import { zoneFor, nextDaytime, sendWindow, validZone } from '../src/sendtime.js';
const W = { start: 7, end: 20 };
test('time zone from browser, then country, then the default', () => {
  assert.equal(zoneFor({ tz: 'Europe/Dublin', country: 'Nigeria' }), 'Europe/Dublin');
  assert.equal(zoneFor({ tz: 'Not/AZone', country: 'Kenya' }), 'Africa/Nairobi');
  assert.equal(zoneFor({ country: 'United Kingdom' }), 'Europe/London');
  assert.equal(zoneFor({ country: 'USA' }), 'America/Chicago');
  assert.equal(zoneFor({ country: 'Atlantis' }, 'Africa/Lagos'), 'Africa/Lagos');
  assert.ok(!validZone('x'.repeat(80)));
});
test('daytime sends now, night waits for 7am local', () => {
  assert.equal(nextDaytime(new Date('2026-12-09T13:00:00Z'), 'Africa/Lagos', W), null); // 2pm Lagos
  assert.equal(nextDaytime(new Date('2026-12-09T22:30:00Z'), 'Africa/Lagos', W, 12).toISOString(), '2026-12-10T06:12:00.000Z'); // 11:30pm -> 7:12am next day
  assert.equal(nextDaytime(new Date('2026-12-09T02:00:00Z'), 'Africa/Lagos', W).toISOString(), '2026-12-09T06:00:00.000Z'); // 3am -> 7am same day
  assert.equal(nextDaytime(new Date('2026-12-09T13:00:00Z'), 'America/Chicago', W), null); // 7am Chicago is 13:00Z
  assert.equal(nextDaytime(new Date('2026-12-09T12:00:00Z'), 'America/Chicago', W).toISOString(), '2026-12-09T13:00:00.000Z'); // 6am -> 7am
  assert.equal(nextDaytime(new Date('2026-12-09T10:00:00Z'), 'Pacific/Auckland', W).toISOString(), '2026-12-09T18:00:00.000Z'); // 11pm NZ -> 7am NZ
});
test('summer time is handled', () => {
  assert.equal(nextDaytime(new Date('2026-07-01T03:00:00Z'), 'Europe/London', W).toISOString(), '2026-07-01T06:00:00.000Z'); // 4am BST -> 7am BST
});
test('send window setting', () => {
  assert.deepEqual(sendWindow('8-21'), { start: 8, end: 21 }); assert.deepEqual(sendWindow('nonsense'), W); assert.deepEqual(sendWindow('20-7'), W);
});
