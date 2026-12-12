import test from 'node:test';
import assert from 'node:assert/strict';
import { merge } from '../src/util.js';
import { refCode } from '../src/share.js';
test('Pass it on box: each reader gets their own link, never in subject lines', () => {
  const a = merge('Hi {{FirstName}}{{SHARE_BOX}}', { id: 7, name: 'Pst A' }), b = merge('{{SHARE_BOX}}', { id: 8, name: 'B' });
  assert.match(a, /Know a pastor who needs this\?/);
  assert.ok(a.includes(refCode(7)) && !a.includes(refCode(8)) && b.includes(refCode(8)));
  assert.equal(merge('Subject {{SHARE_BOX}}', { id: 7, name: 'A' }, true), 'Subject ');
});
