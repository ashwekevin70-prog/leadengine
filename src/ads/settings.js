const q = async (...a) => (await import('../db.js')).q(...a); // loaded on first use, so the pure parts can be tested without a database
import { salesSetup, DEFAULT_RATES } from './sales.js';
// Every guardrail the agent obeys. Edit in Admin > Ads agent > Settings.
export const FIELDS = [
  ['daily_cap', 'Daily spend cap in naira (all platforms together)', 'The agent never lets total daily budgets go above this.'],
  ['target_cpl', 'Target cost per confirmed subscriber (naira)', 'What you are happy to pay for one person who confirmed their email. Used to judge every ad.'],
  ['target_cpl_country', 'Target per country (JSON)', 'Optional, in naira, e.g. {"Nigeria":1600,"Ghana":2000,"United States":10700}. Countries not listed use the target above.'],
  ['target_cpa', 'Target cost per sale in naira (sales campaigns)', 'What you are happy to pay to win one paying customer. Used only for sales campaigns.'],
  ['max_increase_pct', 'Biggest budget increase at once (%)', 'Small steps keep the platform learning stable. 20 is safe.'],
  ['advantage_audience', 'Use Meta Advantage+ audience in new campaigns (1 = yes, 0 = no)', 'Recommended. Meta treats your countries as fixed, and ages and interests as hints, and finds the people most likely to sign up.'],
  ['report_view', 'Let the view-only ads report open (1 = on, 0 = off)', 'The page your helper uses to check campaigns and ads. It shows no names or emails and cannot change anything.'],
  ['auto_scale', 'Let the agent raise budgets without asking (1 = yes, 0 = ask me)', 'Even when 1, it never passes the daily cap or the increase limit.'],
  ['min_judge_x', 'Spend before judging an ad (times the target)', 'Example: 2 means an ad is never paused before it has spent 2x your target. Copies of the same ad in different ad sets count together.'],
  ['pause_margin', 'Pause an ad when its real cost is likely above this many times the target', '1.2 means: pause ads that cost at least 20% more than the target. The agent judges each ad on everything since it started (up to 30 days).'],
  ['pause_conf', 'How sure the agent must be before pausing (0.9 to 0.999)', '0.98 means 98% sure. Higher pauses fewer good ads by mistake but takes longer to stop bad ones. Tested: with 0.98, about 1 in 25 ads that are exactly on target gets paused, against more than half with the old fixed rule.'],
  ['scale_conf', 'How sure the agent must be before raising a budget (0.5 to 0.99)', '0.8 means 80% sure the ad set costs less than the target.'],
  ['weekly_lead_goal', 'Weekly lead goal (confirmed subscribers, 0 = none)', 'The agent measures every week against it and tells you the daily budget the goal needs. It never raises budgets by itself to reach it.'],
  ['min_conf', 'Confirmed subscribers needed before raising a budget', 'Stops the agent scaling on luck.'],
  ['judge_x', 'Spend (times target) before judging click-through rate', ''],
  ['low_ctr', 'Lowest acceptable click-through rate (%)', 'Ads below this after 2,000 views are paused.'],
  ['min_download_rate', 'Lowest healthy download rate (0 to 1)', 'Share of confirmed subscribers who download the manual. Below this the agent flags the ad set.'],
  ['min_confirm_rate', 'Lowest healthy confirmation rate (0 to 1)', 'Below this the agent flags the traffic as poor quality.'],
  ['lookback', 'Days of results the agent looks at', 'It always ignores today, because confirmations arrive with a delay.'],
  ['cooldown_hours', 'Hours between budget changes on the same ad set', 'Protects the learning phase.'],
  ['max_actions_day', 'Most changes the agent may propose per day', 'Pauses are never blocked by this.'],
  ['overspend_x', 'Emergency stop if today spend passes this times the cap', 'Meta may spend up to 75% over a daily budget on one day (it evens out over the week), so anything under 1.75 would stop your ads on normal days. 1.8 is the default and the lowest allowed is 1.75.'],
  ['intraday_minutes', 'Minutes between quick checks during the day (15 to 120)', 'Each check reads fresh results, looks for problems (site down, broken tracking, tired or rejected ads, fast spending) and fixes or reports them. 30 is a good balance.'],
  ['critical_minutes', 'Minutes between urgent checks (5 to 30)', 'A fast, light check of today only: overspending, a sudden cost jump in one ad set (its budget is cut in half at once), and the page going down. 10 is a good balance.'],
  ['shift_ceiling', 'Most daily budget the agent may move to winners by itself (0 = never)', 'When it pauses or cuts weak ad sets, it may move up to this much per day to proven winners without asking. Total budgets never rise, the cap still holds, and you get an email at once. 0 keeps every raise waiting for you.'],
  ['max_bid_x', 'Highest cost cap the agent may propose (times the target)', 'A cost cap tells Meta the most you want to pay per result on average. 1.5 means never more than 1.5x your target. Always needs your approval.'],
  ['fx_rates', 'Exchange rates (naira for 1 unit of each currency)', 'Example: {"USD":1340,"GBP":1700,"GHS":110}. Used to show your dollar ad spend in naira, to send budgets to Meta in dollars, and to count sales made in other currencies. Add any currency people pay you in.'],
  ['fx_auto', 'Update the rates by themselves every day (1 = yes, 0 = no)', 'Uses open.er-api.com once a day. A new rate more than 25% away from the old one is not used until you check it. Set 0 to keep the rates you type.'],
  ['report_hour', 'Hour of the day to run and send the report (0 to 23)', 'In your timezone.'],
  ['report_to', 'Send reports to (email)', 'Leave empty to use REPLY_TO.'],
];
export const DEFAULTS = {
  mode: 'dry_run', paused: '0', daily_cap: '40000', target_cpl: '4000', target_cpa: '33500', target_cpl_country: '{}', max_increase_pct: '20', auto_scale: '0', advantage_audience: '1', report_view: '1',
  min_judge_x: '2', pause_margin: '1.2', pause_conf: '0.98', scale_conf: '0.8', min_download_rate: '0.3', min_conf: '5', judge_x: '1.5', low_ctr: '0.5', min_confirm_rate: '0.35',
  lookback: '7', cooldown_hours: '72', max_actions_day: '10', overspend_x: '1.8', report_hour: '7', report_to: '', knowledge: '', intraday_minutes: '30', max_bid_x: '1.5', critical_minutes: '10', shift_ceiling: '0', calendar_custom: '', weekly_lead_goal: '0', fx_rates: DEFAULT_RATES, fx_auto: '1',
};
export async function getSettings() {
  const { rows } = await q('SELECT key,value FROM ad_settings'); const m = { ...DEFAULTS };
  for (const r of rows) m[r.key] = r.value; salesSetup(m); return m;
}
export const setSetting = (k, v) => q(`INSERT INTO ad_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=$2, updated_at=now()`, [k, String(v)]);
export const OVERSPEND_FLOOR = 1.75; // Meta's own allowance for one day
const n = (v, d) => (Number.isFinite(+v) && String(v).trim() !== '' ? +v : d);
export function typed(m) {
  let ct = {}; try { ct = JSON.parse(m.target_cpl_country || '{}') || {}; } catch {}
  return {
    mode: m.mode === 'live' ? 'live' : 'dry_run', paused: m.paused === '1', auto_scale: m.auto_scale === '1', advantage_audience: m.advantage_audience !== '0',
    daily_cap: n(m.daily_cap, 40000), target_cpl: Math.max(0.01, n(m.target_cpl, 4000)), target_cpa: Math.max(0.01, n(m.target_cpa, 33500)), countryTargets: ct,
    max_increase_pct: Math.min(100, Math.max(1, n(m.max_increase_pct, 20))),
    min_judge_x: Math.min(10, Math.max(0.5, n(m.min_judge_x, 2))), pause_margin: Math.min(5, Math.max(1, n(m.pause_margin, 1.2))),
    pause_conf: Math.min(0.999, Math.max(0.9, n(m.pause_conf, 0.98))), scale_conf: Math.min(0.99, Math.max(0.5, n(m.scale_conf, 0.8))),
    min_download_rate: Math.min(1, Math.max(0, n(m.min_download_rate, 0.3))), min_conf: n(m.min_conf, 5), judge_x: n(m.judge_x, 1.5), low_ctr: n(m.low_ctr, 0.5),
    min_confirm_rate: n(m.min_confirm_rate, 0.35), lookback: Math.min(30, Math.max(3, n(m.lookback, 7))), cooldown_hours: n(m.cooldown_hours, 72),
    max_actions_day: n(m.max_actions_day, 10), overspend_x: Math.max(OVERSPEND_FLOOR, n(m.overspend_x, 1.8)), report_hour: n(m.report_hour, 7), report_to: m.report_to || '', intraday_minutes: Math.min(120, Math.max(15, n(m.intraday_minutes, 30))), max_bid_x: Math.min(3, Math.max(0.5, n(m.max_bid_x, 1.5))), critical_minutes: Math.min(30, Math.max(5, n(m.critical_minutes, 10))), shift_ceiling: Math.max(0, n(m.shift_ceiling, 0)), weekly_lead_goal: Math.max(0, Math.round(n(m.weekly_lead_goal, 0))), sales: salesSetup(m),
  };
}
