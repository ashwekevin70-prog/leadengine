// Kevin, Dec 28: start today instead of tomorrow. People are still only emailed from 7am in their own time zone.
import { q } from './db.js';
export async function startNow() {
  const f = await q(`INSERT INTO app_flags(name) VALUES('comeback-start-now') ON CONFLICT DO NOTHING`); if (!f.rowCount) return null;
  await q(`INSERT INTO ad_settings(key,value) VALUES('comeback_start','2026-12-28T05:00:00Z') ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`);
  return 'Comeback emails start today';
}
