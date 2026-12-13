// One-time switch of the ads system from dollars to naira (Kevin's choice, Dec 13, 2026).
// Everything stored as money is multiplied by the rate once, inside one transaction, guarded by an app flag,
// so the agent behaves exactly as before: a $30 cap becomes ₦40,200, a $3 target becomes ₦4,020.
export const SWITCH_RATE = 1340;
const OLD_DEFAULTS = { daily_cap: 30, target_cpl: 3, target_cpa: 25, shift_ceiling: 0 };
const times = (v, r) => Math.round(Number(v) * r * 100) / 100;
export function convertParams(p = {}, r = SWITCH_RATE) { const o = { ...p }; for (const k of ['from', 'to', 'bid', 'freed']) if (o[k] != null && Number.isFinite(+o[k])) o[k] = times(o[k], r); return o; }
export function convertPlan(plan = {}, r = SWITCH_RATE) { return { ...plan, ...(Array.isArray(plan.adsets) ? { adsets: plan.adsets.map(a => a && a.daily_budget != null ? { ...a, daily_budget: times(a.daily_budget, r) } : a) } : {}) }; }
export function convertCountryTargets(text, r = SWITCH_RATE) { let o = {}; try { o = JSON.parse(text || '{}') || {}; } catch { return '{}'; } return JSON.stringify(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, times(v, r)]))); }

export async function switchToNaira(pool, r = SWITCH_RATE) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const f = await c.query(`INSERT INTO app_flags(name) VALUES('ads-naira-2026-12') ON CONFLICT DO NOTHING`);
    if (!f.rowCount) { await c.query('ROLLBACK'); return null; }
    const st = Object.fromEntries((await c.query('SELECT key, value FROM ad_settings')).rows.map(x => [x.key, x.value]));
    const set = (k, v) => c.query(`INSERT INTO ad_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=$2, updated_at=now()`, [k, String(v)]);
    for (const [k, d] of Object.entries(OLD_DEFAULTS)) { const v = st[k] ?? d; if (Number.isFinite(+v)) await set(k, times(v, r)); }
    await set('target_cpl_country', convertCountryTargets(st.target_cpl_country, r));
    if (!st.fx_rates) await set('fx_rates', JSON.stringify({ USD: r }));
    await c.query(`DELETE FROM ad_settings WHERE key='sales_rates'`);
    // Stored spend and budgets were in dollars (no ADS_FX_ was set). Synced numbers are rewritten in naira on the next sync anyway.
    const fxWasSet = +process.env.ADS_FX_META > 0 || +process.env.ADS_FX_GOOGLE > 0;
    const m = fxWasSet ? { rowCount: 0 } : await c.query('UPDATE ad_metrics SET spend = spend * $1', [r]);
    const e = fxWasSet ? { rowCount: 0 } : await c.query('UPDATE ad_entities SET daily_budget = daily_budget * $1 WHERE daily_budget IS NOT NULL', [r]);
    const camps = (await c.query('SELECT id, daily_budget, plan FROM ad_campaigns')).rows;
    for (const x of camps) await c.query('UPDATE ad_campaigns SET daily_budget=$2, plan=$3 WHERE id=$1', [x.id, times(x.daily_budget || 0, r), JSON.stringify(convertPlan(x.plan || {}, r))]);
    const acts = (await c.query(`SELECT id, params FROM ad_actions WHERE status='proposed'`)).rows;
    for (const x of acts) await c.query('UPDATE ad_actions SET params=$2 WHERE id=$1', [x.id, JSON.stringify(convertParams(x.params || {}, r))]);
    await c.query('COMMIT');
    return { metrics: m.rowCount, entities: e.rowCount, campaigns: camps.length, proposals: acts.length };
  } catch (err) { await c.query('ROLLBACK').catch(() => {}); throw err; } finally { c.release(); }
}
