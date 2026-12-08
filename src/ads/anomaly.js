// The watchman. Every intraday run looks for things going wrong and either fixes them (within the guardrails) or tells you.
// detect() is pure, so every rule can be tested. The engine gathers the numbers, stores what it finds and acts on it.
import { chanceAbove } from './rules.js';
import { money, pct, num } from './util.js';

/**
 * input = {
 *   ctx: the engine context (ads, holders, tracking, totals),
 *   today: { spend, clicks, signups, dayFrac },              dayFrac = share of the day gone (0 to 1) in your time zone
 *   recent: { spend, signups, confirmed }, base: { spend, signups, confirmed },   last 3 full days, and the 14 days before
 *   site: { ok, fails, status },  syncFails: number of failed syncs in a row
 * }
 * returns [{ code, severity: 'high'|'medium', platform, target, target_name, message, fix }]
 *   fix: 'pause_all' (site down), 'refresh' (tired or rejected ad), or '' (tell the owner only)
 */
export function detect(input, S) {
  const { ctx = { ads: [], holders: [] }, today = {}, recent = {}, base = {}, site = { ok: true }, syncFails = 0 } = input, out = [];
  const add = (code, severity, message, extra = {}) => out.push({ code, severity, platform: '', target: '', target_name: '', fix: '', message, ...extra });
  const spending = (ctx.holders || []).some(h => h.status === 'ACTIVE' && h.daily_budget > 0);

  if (site.ok === false && site.fails >= 2 && site.trusted !== false) add('site_down', 'high', `Your signup page is not loading (${site.status || 'no answer'}) on ${site.fails} checks in a row. Every click is wasted money.`, { fix: spending ? 'pause_all' : '' });
  if (syncFails >= 3) add('sync_failing', 'high', `Results could not be read from the ad platforms ${syncFails} times in a row. The agent is not making decisions on old numbers until this works again. Usually an expired access token.`);

  if (site.ok !== false && num(today.clicks) >= 80 && num(today.signups) === 0) add('tracking_break', 'high', `${num(today.clicks)} ad clicks today but not one signup. The form, the confirmation step or the tracking tags may be broken. Try a signup yourself now.`);

  const frac = Math.max(0.2, Math.min(1, num(today.dayFrac) || 1)), pace = S.daily_cap * frac;
  if (num(today.spend) > S.daily_cap * 0.3 && num(today.spend) > pace * 1.5) add('spend_pace', 'medium', `Spending is running fast today: ${money(num(today.spend))} so far, against about ${money(pace)} expected by now. The emergency stop takes over at ${S.overspend_x}x the cap.`);

  if (num(recent.signups) >= 20 && num(base.signups) >= 30) {
    const r = num(recent.confirmed) / num(recent.signups), b = num(base.confirmed) / num(base.signups);
    if (b > 0 && r < b * 0.6) add('confirm_drop', 'high', `Only ${pct(r)} of new signups confirmed in the last 3 days, against ${pct(b)} before. Confirmation emails may not be arriving (check sending and spam), or the ads are bringing the wrong people.`);
  }
  if (num(base.confirmed) >= 10 && num(recent.spend) > 2 * S.target_cpl) {
    const baseCpl = num(base.spend) / num(base.confirmed), p = chanceAbove(num(recent.spend), num(recent.confirmed), baseCpl * 1.6, S.target_cpl);
    if (p >= 0.9) add('cpl_spike', 'medium', `Cost per confirmed jumped in the last 3 days: ${num(recent.confirmed) ? money(num(recent.spend) / num(recent.confirmed)) : 'no results'} against ${money(baseCpl)} before (${Math.round(p * 100)}% sure it is a real change, not luck).`);
  }
  // A sudden cost jump today, per ad set: 95% sure it costs over twice the usual per signup (with none at all, that is about five usual signups' worth of money). Checked every few minutes. It only halves the budget, so a false alarm costs little.
  const cps = num(base.signups) >= 30 ? num(base.spend) / num(base.signups) : 0;
  if (cps) for (const h of input.todayHolders || []) if (h.spend >= 2 * S.target_cpl && chanceAbove(h.spend, h.signups, 2 * cps, cps) >= 0.95)
    add('cost_jump_today', 'high', `"${h.name}" spent ${money(h.spend)} today for ${h.signups} signup${h.signups === 1 ? '' : 's'}, against about ${money(cps)} per signup normally. Its budget is being cut in half for now to stop the loss.`, { platform: h.platform, target: h.ext, target_name: h.name, fix: 'cut_half' });
  for (const h of ctx.holders || []) if (h.status === 'ACTIVE' && h.daily_budget > 0 && h.spend === 0 && ctx.ads?.some(a => a.platform === h.platform && a.holder_ext === h.ext && a.status === 'ACTIVE'))
    add('no_delivery', 'medium', `"${h.name}" is switched on with ${money(h.daily_budget)} a day but spent nothing in the last ${S.lookback} days. Check its payment method, audience size or review status.`, { platform: h.platform, target: h.ext, target_name: h.name });
  for (const a of ctx.ads || []) {
    if (a.status === 'ISSUE') add('rejected_ad', 'high', `Ad "${a.name}" was rejected or has a policy issue. Fresh versions that follow the ad rules are being written for your approval.`, { platform: a.platform, target: a.ext, target_name: a.name, fix: 'refresh' });
    else if (a.status === 'ACTIVE' && a.frequency >= 3.5 && a.impressions >= 3000 && a.prev_ctr > 0 && a.ctr < a.prev_ctr * 0.65)
      add('ad_fatigue', 'medium', `Ad "${a.name}" is getting tired: people have seen it ${a.frequency.toFixed(1)} times on average and its click rate fell from ${pct(a.prev_ctr)} to ${pct(a.ctr)}. Fresh versions are being written for your approval.`, { platform: a.platform, target: a.ext, target_name: a.name, fix: 'refresh' });
  }
  return out;
}
