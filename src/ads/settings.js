const q = async (...a) => (await import('../db.js')).q(...a); // loaded on first use, so the pure parts can be tested without a database
// Every guardrail the agent obeys. Edit in Admin > Ads agent > Settings.
export const FIELDS = [
  ['daily_cap', 'Daily spend cap (all platforms together)', 'The agent never lets total daily budgets go above this. Account currency.'],
  ['target_cpl', 'Target cost per confirmed subscriber', 'What you are happy to pay for one person who confirmed their email. Used to judge every ad.'],
  ['target_cpl_country', 'Target per country (JSON)', 'Optional, e.g. {"Nigeria":1.2,"Ghana":1.5,"United States":8}. Countries not listed use the target above.'],
  ['target_cpa', 'Target cost per sale (sales campaigns)', 'What you are happy to pay to win one paying customer. Used only for sales campaigns.'],
  ['max_increase_pct', 'Biggest budget increase at once (%)', 'Small steps keep the platform learning stable. 20 is safe.'],
  ['auto_scale', 'Let the agent raise budgets without asking (1 = yes, 0 = ask me)', 'Even when 1, it never passes the daily cap or the increase limit.'],
  ['kill_x', 'Pause an ad after it spends this many times the target with no results', 'Example: 3 means pause after spending 3x your target with 0 confirmed subscribers.'],
  ['pause_x', 'Pause an ad if its cost is this many times the target', 'Checked only after the spend above.'],
  ['scale_x', 'Raise budget when cost is below this share of the target', 'Example: 0.7 means cost at or under 70% of target.'],
  ['min_conf', 'Confirmed subscribers needed before raising a budget', 'Stops the agent scaling on luck.'],
  ['judge_x', 'Spend (times target) before judging click-through rate', ''],
  ['low_ctr', 'Lowest acceptable click-through rate (%)', 'Ads below this after 2,000 views are paused.'],
  ['min_confirm_rate', 'Lowest healthy confirmation rate (0 to 1)', 'Below this the agent flags the traffic as poor quality.'],
  ['lookback', 'Days of results the agent looks at', 'It always ignores today, because confirmations arrive with a delay.'],
  ['cooldown_hours', 'Hours between budget changes on the same ad set', 'Protects the learning phase.'],
  ['max_actions_day', 'Most changes the agent may propose per day', 'Pauses are never blocked by this.'],
  ['overspend_x', 'Emergency stop if today spend passes this times the cap', 'Meta may spend up to 75% over a daily budget on one day (it evens out over the week), so anything under 1.75 would stop your ads on normal days. 1.8 is the default and the lowest allowed is 1.75.'],
  ['report_hour', 'Hour of the day to run and send the report (0 to 23)', 'In your timezone.'],
  ['report_to', 'Send reports to (email)', 'Leave empty to use REPLY_TO.'],
];
export const DEFAULTS = {
  mode: 'dry_run', paused: '0', daily_cap: '30', target_cpl: '3', target_cpa: '25', target_cpl_country: '{}', max_increase_pct: '20', auto_scale: '0',
  kill_x: '3', pause_x: '2.2', scale_x: '0.7', min_conf: '5', judge_x: '1.5', low_ctr: '0.5', min_confirm_rate: '0.35',
  lookback: '7', cooldown_hours: '72', max_actions_day: '10', overspend_x: '1.8', report_hour: '7', report_to: '', knowledge: '',
};
export async function getSettings() {
  const { rows } = await q('SELECT key,value FROM ad_settings'); const m = { ...DEFAULTS };
  for (const r of rows) m[r.key] = r.value; return m;
}
export const setSetting = (k, v) => q(`INSERT INTO ad_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=$2, updated_at=now()`, [k, String(v)]);
export const OVERSPEND_FLOOR = 1.75; // Meta's own allowance for one day
const n = (v, d) => (Number.isFinite(+v) && String(v).trim() !== '' ? +v : d);
export function typed(m) {
  let ct = {}; try { ct = JSON.parse(m.target_cpl_country || '{}') || {}; } catch {}
  return {
    mode: m.mode === 'live' ? 'live' : 'dry_run', paused: m.paused === '1', auto_scale: m.auto_scale === '1',
    daily_cap: n(m.daily_cap, 30), target_cpl: Math.max(0.01, n(m.target_cpl, 3)), target_cpa: Math.max(0.01, n(m.target_cpa, 25)), countryTargets: ct,
    max_increase_pct: Math.min(100, Math.max(1, n(m.max_increase_pct, 20))), kill_x: n(m.kill_x, 3), pause_x: n(m.pause_x, 2.2),
    scale_x: n(m.scale_x, 0.7), min_conf: n(m.min_conf, 5), judge_x: n(m.judge_x, 1.5), low_ctr: n(m.low_ctr, 0.5),
    min_confirm_rate: n(m.min_confirm_rate, 0.35), lookback: Math.min(30, Math.max(3, n(m.lookback, 7))), cooldown_hours: n(m.cooldown_hours, 72),
    max_actions_day: n(m.max_actions_day, 10), overspend_x: Math.max(OVERSPEND_FLOOR, n(m.overspend_x, 1.8)), report_hour: n(m.report_hour, 7), report_to: m.report_to || '',
  };
}
