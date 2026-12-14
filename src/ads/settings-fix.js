// Kevin's request (Dec 14, 2026): fix the money settings that the dollar-to-naira switch multiplied a second time
// (they were already in naira), and delete the two old agent drafts. Once, guarded by an app flag.
export async function fixSettingsAndDrafts(pool) {
  const f = await pool.query(`INSERT INTO app_flags(name) VALUES('ads-settings-fix-2026-12-14') ON CONFLICT DO NOTHING`); if (!f.rowCount) return null;
  const st = Object.fromEntries((await pool.query('SELECT key, value FROM ad_settings')).rows.map(r => [r.key, r.value]));
  const set = (k, v) => pool.query(`INSERT INTO ad_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=$2, updated_at=now()`, [k, String(v)]);
  const done = [];
  await set('daily_cap', 10000); done.push(`daily spend cap ₦${st.daily_cap ?? '?'} to ₦10,000`);
  await set('target_cpl', 4000); done.push(`target per confirmed signup ₦${st.target_cpl ?? '?'} to ₦4,000`);
  if (+st.target_cpa > 500000) { await set('target_cpa', 33500); done.push(`target per sale ₦${st.target_cpa} to ₦33,500`); }
  if (+st.shift_ceiling > 100000) { await set('shift_ceiling', 0); done.push(`automatic budget moves (₦${st.shift_ceiling} a day) switched off`); }
  let ct = {}; try { ct = JSON.parse(st.target_cpl_country || '{}') || {}; } catch {}
  const bad = Object.keys(ct).filter(k => +ct[k] > 100000); if (bad.length) { bad.forEach(k => delete ct[k]); await set('target_cpl_country', JSON.stringify(ct)); done.push(`country targets removed: ${bad.join(', ')}`); }
  const del = await pool.query(`DELETE FROM ad_campaigns WHERE ext_id IS NULL AND status='draft' AND name IN ('Leads 2026-12-12','Leads 2026-12-14') RETURNING name`);
  if (del.rowCount) done.push(`deleted drafts: ${del.rows.map(r => r.name).join(', ')}`);
  return done;
}

// Dec 14, 2026: a Settings page opened before the fix put the old numbers back. Fix them again, once.
// The Settings page now saves only the boxes that were changed, so this cannot happen again.
export async function fixSettingsAgain(pool) {
  const f = await pool.query(`INSERT INTO app_flags(name) VALUES('ads-settings-fix-2') ON CONFLICT DO NOTHING`); if (!f.rowCount) return null;
  const st = Object.fromEntries((await pool.query('SELECT key, value FROM ad_settings')).rows.map(r => [r.key, r.value]));
  const set = (k, v) => pool.query(`INSERT INTO ad_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=$2, updated_at=now()`, [k, String(v)]);
  const done = [];
  if (!(+st.daily_cap <= 1000000)) { await set('daily_cap', 10000); done.push(`daily spend cap ₦${st.daily_cap} to ₦10,000`); }
  if (!(+st.target_cpl <= 100000)) { await set('target_cpl', 4000); done.push(`target per confirmed signup ₦${st.target_cpl} to ₦4,000`); }
  if (+st.target_cpa > 1000000) { await set('target_cpa', 33500); done.push(`target per sale to ₦33,500`); }
  if (+st.shift_ceiling > 1000000) { await set('shift_ceiling', 0); done.push('automatic budget moves off'); }
  return done;
}
