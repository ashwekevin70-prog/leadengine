import test from 'node:test';
import assert from 'node:assert/strict';
import { merge } from '../src/util.js';
import { refCode } from '../src/share.js';
test('Pass it on box: each reader gets their own link, never in subject lines', () => {
  const a = merge('Hi {{FirstName}}{{SHARE_BOX}}', { id: 7, name: 'Pst A' }), b = merge('{{SHARE_BOX}}', { id: 8, name: 'B' });
  assert.match(a, /Know a Pastor who needs this\?/);
  assert.ok(a.includes(refCode(7)) && !a.includes(refCode(8)) && b.includes(refCode(8)));
  assert.equal(merge('Subject {{SHARE_BOX}}', { id: 7, name: 'A' }, true), 'Subject ');
});
import { placeShareBox } from '../src/share.js';
test('Pass it on box: only after readers settle in (day 14), then on every follow-up and newsletter', () => {
  const now = Date.parse('2026-12-30T12:00:00Z'), daysAgo = d => new Date(now - d * 864e5);
  assert.equal(placeShareBox('Hi<br><br>{{SHARE_BOX}}', { kind: 'welcome', confirmedAt: daysAgo(0), now }), 'Hi');
  assert.equal(placeShareBox('Day 2<br><br>{{SHARE_BOX}}', { kind: 'drip', day: 2, confirmedAt: daysAgo(2), now }), 'Day 2');
  assert.equal(placeShareBox('Day 7', { kind: 'drip', day: 7, confirmedAt: daysAgo(7), now }), 'Day 7{{SHARE_BOX}}');
  assert.equal(placeShareBox('Day 16', { kind: 'drip', day: 16, now }), 'Day 16{{SHARE_BOX}}');
  assert.equal(placeShareBox('Day 30<br><br>{{SHARE_BOX}}', { kind: 'drip', day: 30, now }), 'Day 30<br><br>{{SHARE_BOX}}');
  assert.equal(placeShareBox('News', { kind: 'broadcast', confirmedAt: daysAgo(1), now }), 'News');
  assert.equal(placeShareBox('News', { kind: 'broadcast', confirmedAt: daysAgo(20), now }), 'News{{SHARE_BOX}}');
  assert.equal(placeShareBox('Thanks {{SHARE_BOX}}', { kind: 'notice', now }), 'Thanks {{SHARE_BOX}}');
});

import { placeScorecardNudge } from '../src/share.js';
test('Pastors without a scorecard get a P.S. with their link every third follow-up from day 2', () => {
  assert.match(placeScorecardNudge('Hi', { kind: 'drip', day: 2 }), /^Hi.*P\.S\..*{{SCORECARD_LINK}}$/s);
  assert.match(placeScorecardNudge('Hi', { kind: 'drip', day: 5 }), /SCORECARD_LINK/);
  assert.equal(placeScorecardNudge('Hi', { kind: 'drip', day: 3 }), 'Hi');
  assert.equal(placeScorecardNudge('Hi', { kind: 'drip', day: 1 }), 'Hi');
  assert.equal(placeScorecardNudge('Hi', { kind: 'drip', day: 5, hasScorecard: true }), 'Hi');
  assert.equal(placeScorecardNudge('Hi', { kind: 'drip', day: 5, worker: true }), 'Hi');
  assert.equal(placeScorecardNudge('Hi', { kind: 'broadcast', day: 5 }), 'Hi');
  assert.equal(placeScorecardNudge('See {{SCORECARD_LINK}}', { kind: 'drip', day: 5 }), 'See {{SCORECARD_LINK}}');
  const h = placeScorecardNudge('Hi<br><br>{{SHARE_BOX}}', { kind: 'drip', day: 8 });
  assert.ok(h.indexOf('SCORECARD_LINK') < h.indexOf('SHARE_BOX'), 'the P.S. comes before the share box');
});
