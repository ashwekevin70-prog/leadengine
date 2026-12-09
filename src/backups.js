// Daily database backups made by the "backup" container (scripts/backup-loop.sh). Read only here:
// the admin can see them and download copies to keep somewhere safe (Google Drive, a laptop).
import fs from 'node:fs';
import path from 'node:path';
const NAME = /^leads-\d{4}-\d{2}-\d{2}\.sql\.gz$/;
export const backupDir = () => process.env.BACKUP_DIR || '';
export function listBackups(dir = backupDir()) {
  if (!dir || !fs.existsSync(dir)) return null; // not running in Docker, or the backups folder is not visible to this part
  return fs.readdirSync(dir).filter(f => NAME.test(f)).sort().reverse().map(f => {
    const st = fs.statSync(path.join(dir, f)); return { name: f, size: st.size, at: st.mtime };
  });
}
const readTime = (dir, f) => { try { return new Date(fs.readFileSync(path.join(dir, f), 'utf8').trim()); } catch { return null; } };
// ok: a backup from the last 2 days exists. failed: the last try failed after the last good one.
export function backupStatus(dir = backupDir(), now = Date.now()) {
  const list = listBackups(dir); if (!list) return { visible: false };
  const newest = list[0] || null, ageH = newest ? (now - new Date(newest.at).getTime()) / 3600e3 : null;
  const lastOk = readTime(dir, 'last-ok'), lastFail = readTime(dir, 'last-fail');
  const failed = !!(lastFail && (!lastOk || lastFail > lastOk));
  return { visible: true, count: list.length, newest, ageH, failed, ok: !!newest && ageH < 48 && !failed };
}
export const backupPath = (name, dir = backupDir()) => (dir && NAME.test(String(name)) ? path.join(dir, name) : null);
export const backupText = s => !s.visible ? '' : !s.newest ? (s.failed ? 'The last backup attempt failed and there is no backup yet.' : 'No backup yet. The first one is made within an hour of starting.')
  : `${s.count} daily backup(s). Newest: ${s.newest.name} (${Math.max(1, Math.round(s.newest.size / 1024))} KB, ${Math.round(s.ageH)} hours old).${s.failed ? ' The last attempt FAILED.' : ''}`;
