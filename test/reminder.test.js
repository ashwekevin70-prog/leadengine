import test from 'node:test';
import assert from 'node:assert/strict';
import { reminderHtml, reminderSubject, clampHours, clampHours2, DEFAULTS } from '../src/reminder.js';
import { merge } from '../src/util.js';

const T = '3f2c1d4e-0000-4000-8000-123456789abc';

test('reminder always carries the confirm button, even if the text is edited', () => {
  const h = reminderHtml({ body: 'Just a short note.', token: T, site: 'https://join.example.com', magnet: 'Starter Kit' });
  assert.ok(h.includes(`href="https://join.example.com/confirm/${T}"`));
  assert.match(h, /ignore this email/);
  assert.ok(reminderHtml({ body: '', token: T, site: 'https://s', magnet: 'K' }).includes('/confirm/' + T));
});

test('reminder fills the magnet name, and the worker fills the first name', () => {
  const h = merge(reminderHtml({ body: DEFAULTS.body, token: T, site: 'https://s', magnet: 'Church Structures Starter Kit' }), { name: 'Ada Obi' });
  assert.match(h, /Beloved Ada,/); assert.match(h, /free Church Structures Starter Kit/); assert.ok(!h.includes('{{'));
  assert.equal(merge(reminderSubject(DEFAULTS.subject, 'Starter Kit'), { name: 'Ada Obi' }), 'Ada, your free Starter Kit is waiting');
});

test('reminder text is escaped, so a name or magnet cannot break the email', () => {
  const h = reminderHtml({ body: 'Plain text: 5 < 6 & {{Magnet}}', token: T, site: 'https://s', magnet: 'Kit <script>' });
  assert.ok(!h.includes('<script>')); assert.ok(h.includes('5 &lt; 6 &amp; Kit &lt;script&gt;'));
  assert.ok(reminderHtml({ body: '<p>Hi <b>there</b></p>', token: T, site: 'https://s', magnet: 'K' }).includes('<b>there</b>')); // HTML is allowed, like the drip editor
});

test('hours are kept between 1 and 72; 3 by default', () => {
  assert.equal(clampHours('0.2'), 1); assert.equal(clampHours('200'), 72); assert.equal(clampHours('20'), 20); assert.equal(clampHours('abc'), 3); assert.equal(clampHours('2.6'), 3);
});

test('second reminder: 20 hours by default, 0 switches it off, always after the first', () => {
  assert.equal(clampHours2(undefined, 3), 20); assert.equal(clampHours2('', 3), 20);
  assert.equal(clampHours2('0', 3), 0); assert.equal(clampHours2('20', 3), 20);
  assert.equal(clampHours2('2', 3), 4); assert.equal(clampHours2('500', 3), 72);
});
