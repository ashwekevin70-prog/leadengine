import test from 'node:test';
import assert from 'node:assert/strict';
import { rescueHtml, clampDaily, SUBJECT, SOURCES } from '../src/rescue.js';
import { reminderSubject } from '../src/reminder.js';
import { merge } from '../src/util.js';

const T = '3f2c1d4e-0000-4000-8000-123456789abc';

test('rescue email carries the confirm button, greeting and signature', () => {
  const h = merge(rescueHtml({ token: T, site: 'https://join.example.com', magnet: 'Starter Kit' }), { name: 'Ada Obi' });
  assert.ok(h.includes(`href="https://join.example.com/confirm/${T}"`));
  assert.match(h, /Beloved Ada,/); assert.match(h, /free Starter Kit/); assert.match(h, /Kevin Ashwe/); assert.ok(!h.includes('{{'));
  assert.equal(merge(reminderSubject(SUBJECT, 'Starter Kit'), { name: 'Ada Obi' }), 'Ada, do you still want your free Starter Kit?');
});

test('daily cap stays between 1 and 500', () => {
  assert.equal(clampDaily('0'), 100); assert.equal(clampDaily('-5'), 1); assert.equal(clampDaily('9999'), 500); assert.equal(clampDaily('abc'), 100); assert.equal(clampDaily('250'), 250);
});

test('imported contacts never get the rescue email', () => {
  assert.ok(!SOURCES.includes('import')); assert.ok(!SOURCES.includes('owner')); assert.ok(SOURCES.includes('leadform') && SOURCES.includes('landing'));
});

import { importRoom, clampImportDaily, sendRoom, parseDaily } from '../src/imports.js';
test('daily limits: off sends nothing to imports, a number is a ceiling, "all" means no limit of your own', () => {
  assert.equal(importRoom({ on: false, daily: Infinity }, 0), 0);
  assert.equal(importRoom({ on: true, daily: 500 }, 120), 380);
  assert.equal(importRoom({ on: true, daily: 200 }, 250), 0);
  assert.equal(importRoom({ on: true, daily: Infinity }, 99999), Infinity);
  assert.equal(clampImportDaily('2000'), 2000); assert.equal(clampImportDaily('-3'), 1); assert.equal(clampImportDaily(''), 200); assert.equal(clampImportDaily('all'), Infinity);
  assert.equal(sendRoom(parseDaily('300', 100), 120), 180); assert.equal(sendRoom(parseDaily('ALL', 100), 5000), Infinity);
  assert.equal(Math.min(10, sendRoom(Infinity, 0)), 10); // the worker still sends in small batches
});

import { reserveFor, busyError } from '../src/imports.js';
test('part of the daily allowance is kept for new signups', () => {
  assert.equal(reserveFor(100), 30); assert.equal(reserveFor(50000), 15000); assert.equal(reserveFor(20), 10); assert.equal(reserveFor(5), 5);
});
test('limit errors are retried later, real errors are not', () => {
  assert.ok(busyError('Resend 429: You have reached your daily email sending quota'));
  assert.ok(busyError('Maximum sending rate exceeded.'));
  assert.ok(busyError('Throttling'));
  assert.ok(!busyError('Resend 422: Invalid `to` field'));
  assert.ok(!busyError(''));
});
