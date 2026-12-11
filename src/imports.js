// Imported contacts (people you uploaded, not people who signed up themselves) get NO emails until you switch it on,
// and then at most your chosen number a day (1 to 500). Their emails wait safely in the queue meanwhile.
// New signups from your form and Facebook are never held back by this. Settings: Admin > Drip sequence.
export const IMPORTS = { maxDaily: 500, defaultDaily: 200 };
export const clampImportDaily = n => Math.min(IMPORTS.maxDaily, Math.max(1, Math.round(+n || IMPORTS.defaultDaily)));
// How many imported contacts may still be emailed today.
export const importRoom = (g, sentToday) => g.on ? Math.max(0, g.daily - sentToday) : 0;

const q = async (...a) => (await import('./db.js')).q(...a); // loaded on first use, so the parts above can be tested without a database

export async function getImports() {
  const { rows } = await q(`SELECT key, value FROM ad_settings WHERE key IN ('imports_on','imports_daily')`);
  const r = Object.fromEntries(rows.map(x => [x.key, x.value]));
  return { on: r.imports_on === '1', daily: clampImportDaily(r.imports_daily) };
}
export async function saveImports(v) {
  const vals = { imports_on: v.on ? '1' : '0', imports_daily: String(clampImportDaily(v.daily)) };
  for (const [k, x] of Object.entries(vals)) await q(`INSERT INTO ad_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=$2, updated_at=now()`, [k, x]);
  return { on: vals.imports_on === '1', daily: +vals.imports_daily };
}
export async function importStats() {
  const { rows: [r] } = await q(`SELECT count(*) FILTER (WHERE e.status='queued') waiting,
      count(*) FILTER (WHERE e.status='sent' AND e.sent_at > now() - interval '1 day') today
    FROM email_queue e JOIN subscribers s ON s.id=e.subscriber_id WHERE s.source='import'`);
  return { waiting: +r.waiting, today: +r.today };
}
// Checked by the worker, cached for 30 seconds so it does not count every second.
let cache = { t: 0, room: 0 };
export async function importRoomNow() {
  if (Date.now() - cache.t < 30000) return cache.room;
  try { const [g, s] = await Promise.all([getImports(), importStats()]); cache = { t: Date.now(), room: importRoom(g, s.today) }; }
  catch { cache = { t: Date.now(), room: 0 }; } // if in doubt, hold imported contacts
  return cache.room;
}
// Each imported email the worker is about to send uses one place, so the daily number is never passed.
export function takeImport() { if (cache.room > 0) { cache.room--; return true; } return false; }
