import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { listBackups, backupStatus, backupPath, backupText } from '../src/backups.js';
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'bk-'));
const put = (d, f, txt = 'x'.repeat(500), hoursAgo = 0) => { const p = path.join(d, f); fs.writeFileSync(p, txt); const t = new Date(Date.now() - hoursAgo * 3600e3); fs.utimesSync(p, t, t); };
test('backups: newest first, only backup files listed', () => {
  const d = tmp(); put(d, 'leads-2026-12-01.sql.gz'); put(d, 'leads-2026-12-03.sql.gz'); put(d, 'notes.txt'); put(d, 'leads-2026-12-03.sql.gz.tmp');
  assert.deepEqual(listBackups(d).map(b => b.name), ['leads-2026-12-03.sql.gz', 'leads-2026-12-01.sql.gz']);
  assert.equal(listBackups(''), null); assert.equal(listBackups(path.join(d, 'missing')), null);
});
test('backups: status is ok only when recent and the last try did not fail', () => {
  const d = tmp(); assert.equal(backupStatus(d).ok, false); assert.match(backupText(backupStatus(d)), /No backup yet/);
  put(d, 'leads-2026-12-09.sql.gz', 'x'.repeat(500), 3); fs.writeFileSync(path.join(d, 'last-ok'), new Date().toISOString());
  assert.equal(backupStatus(d).ok, true); assert.match(backupText(backupStatus(d)), /1 daily backup\(s\).*3 hours old/);
  fs.writeFileSync(path.join(d, 'last-fail'), new Date(Date.now() + 1000).toISOString()); assert.equal(backupStatus(d).ok, false); assert.match(backupText(backupStatus(d)), /FAILED/);
  const old = tmp(); put(old, 'leads-2026-12-01.sql.gz', 'x', 60); assert.equal(backupStatus(old).ok, false);
  assert.equal(backupStatus('').visible, false);
});
test('backups: downloads only accept real backup names', () => {
  assert.equal(backupPath('leads-2026-12-09.sql.gz', '/b'), '/b/leads-2026-12-09.sql.gz');
  for (const bad of ['../.env', 'leads-2026-12-09.sql.gz/../../x', '.env', 'leads-x.sql.gz']) assert.equal(backupPath(bad, '/b'), null);
});
