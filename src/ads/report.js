import { q } from '../db.js';
import { ymd, addDays, money, pct, num, ATTR_AT, FROM_AD_CONFIRMED, failedPlatforms } from './util.js';
import { esc } from '../util.js';
import { SITE, emailAdmin } from '../mail.js';
import * as brain from './brain.js';
import { getSettings } from './settings.js';

const placeLabel = (p, k) => p === 'meta' ? ({ facebook: 'Facebook', instagram: 'Instagram', audience_network: 'Audience Network', messenger: 'Messenger' }[String(k).toLowerCase()] || 'Meta other')
  : /YOUTUBE/i.test(k) ? 'YouTube' : /SEARCH/i.test(k) ? 'Google Search' : /CONTENT|DISPLAY/i.test(k) ? 'Google Display' : 'Google other';
const termLabel = (src, term) => /instagram|^ig/.test(term) || src === 'instagram' || src === 'ig' ? 'Instagram' : /facebook|^fb/.test(term) || src === 'facebook' || src === 'fb' ? 'Facebook'
  : /ytv|youtube|video|^vp|gtv/.test(term) || /youtube|^yt/.test(src) ? 'YouTube' : /^(g|s)$/.test(term) ? 'Google Search' : term === 'd' ? 'Google Display' : src === 'meta' ? 'Meta (unspecified)' : /google|adwords/.test(src) ? 'Google other' : 'Unknown';

export async function buildReport(ctx, S, { syncLog = [], now = new Date() } = {}) {
  const yday = ymd(addDays(now, -1)), from = ymd(addDays(now, -S.lookback)), days = S.lookback;
  const [{ rows: [y] }, { rows: [ys] }, sp, cf, acts, pend] = await Promise.all([
    q(`SELECT coalesce(sum(spend),0) spend, coalesce(sum(clicks),0) clicks FROM ad_metrics WHERE dim='ad' AND day=$1`, [yday]),
    q(`SELECT count(*) signups, count(*) FILTER (WHERE ${FROM_AD_CONFIRMED}) confirmed FROM subscribers WHERE utm_campaign IS NOT NULL AND ${ATTR_AT} >= $1::date AND ${ATTR_AT} < $1::date + 1`, [yday]),
    q(`SELECT platform, key, sum(spend) spend FROM ad_metrics WHERE dim='placement' AND day BETWEEN $1 AND $2 GROUP BY 1,2`, [from, yday]),
    q(`SELECT lower(coalesce(utm_source,'')) src, lower(coalesce(utm_term,'')) term, count(*) signups, count(*) FILTER (WHERE ${FROM_AD_CONFIRMED}) confirmed FROM subscribers WHERE utm_campaign IS NOT NULL AND ${ATTR_AT} >= $1::date AND ${ATTR_AT} < $2::date + 1 GROUP BY 1,2`, [from, yday]),
    q(`SELECT * FROM ad_actions WHERE created_at > now() - interval '26 hours' AND status <> 'proposed' ORDER BY id`),
    q(`SELECT * FROM ad_actions WHERE status='proposed' AND kind <> 'flag' ORDER BY id`),
  ]);
  const sum = k => ctx.ads.reduce((s, a) => s + num(a[k]), 0), W = { spend: sum('spend'), signups: sum('signups'), confirmed: sum('confirmed'), engaged: sum('engaged'), buyers: sum('buyers'), revenue: sum('revenue') };
  const cpl = W.confirmed ? W.spend / W.confirmed : NaN;
  const plat = new Map(); // label -> {spend, signups, confirmed}
  const slot = l => plat.get(l) || plat.set(l, { spend: 0, signups: 0, confirmed: 0 }).get(l);
  sp.rows.forEach(r => { slot(placeLabel(r.platform, r.key)).spend += num(r.spend); });
  cf.rows.forEach(r => { const s = slot(termLabel(r.src, r.term)); s.signups += num(r.signups); s.confirmed += num(r.confirmed); });
  const judged = ctx.ads.filter(a => a.spend > 0).map(a => ({ ...a, cpl: a.confirmed ? a.spend / a.confirmed : Infinity })).sort((a, b) => a.cpl - b.cpl);
  const best = judged.filter(a => a.confirmed > 0).slice(0, 3), worst = judged.slice(-3).reverse().filter(a => !best.includes(a));
  const auto = acts.rows.filter(a => a.kind !== 'flag' && !a.needs_approval), flags = acts.rows.filter(a => a.kind === 'flag');
  const issues = ctx.ads.filter(a => a.status === 'ISSUE');
  let warns = []; try { const { accountWarnings } = await import('./engine.js'); warns = accountWarnings(JSON.parse((await getSettings()).account_info || '{}')); } catch {}
  const data = { days, confirmed: W.confirmed, cpl: Number.isFinite(cpl) ? cpl : 0, target: S.target_cpl, spend: +W.spend.toFixed(2), signups: W.signups, confirm_rate: W.signups ? +(W.confirmed / W.signups).toFixed(2) : 0, engaged: W.engaged, buyers: W.buyers,
    auto: auto.length, pending: pend.rows.length, mode: S.mode, budget_total: ctx.totals.active_budget, cap: S.daily_cap, yesterday: { spend: num(y.spend), signups: num(ys.signups), confirmed: num(ys.confirmed) } };
  const [anom, lessons] = await Promise.all([q(`SELECT severity, message FROM ad_anomalies WHERE resolved_at IS NULL ORDER BY (severity='high') DESC, id DESC LIMIT 8`).catch(() => ({ rows: [] })),
    q(`SELECT text, evidence FROM ad_memory WHERE active AND kind<>'rule' AND updated_at > now() - interval '26 hours' ORDER BY confidence DESC LIMIT 6`).catch(() => ({ rows: [] }))]);
  data.open_problems = anom.rows.map(x => x.message); data.new_lessons = lessons.rows.map(x => x.text);
  const goalLine = String((await getSettings()).goal_text || ''); data.lead_goal = goalLine;
  const story = await brain.narrate(data);
  const row = (c) => `<tr>${c.map(x => `<td style="padding:6px 8px;border-bottom:1px solid #e5e5e5">${x}</td>`).join('')}</tr>`;
  const tbl = (head, rows) => `<table style="border-collapse:collapse;width:100%;font-size:14px"><tr>${head.map(h => `<th style="text-align:left;padding:6px 8px;background:#f1f1f1">${h}</th>`).join('')}</tr>${rows.join('')}</table>`;
  const link = `<a href="${SITE}/admin/ads">Open the ads agent</a>`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:680px;color:#222;line-height:1.5"><h2 style="margin:0 0 4px">Ads report</h2><p style="color:#777;margin:0 0 14px">${yday} &middot; ${S.mode === 'live' ? 'LIVE mode' : 'DRY RUN: changes are only simulated'}${S.paused ? ' &middot; <b style="color:#b00">KILL SWITCH ON</b>' : ''}</p>
<p>${esc(story)}</p>
${goalLine ? `<p style="background:#eef4ea;padding:10px 12px;border-radius:6px"><b>${esc(goalLine)}</b></p>` : ''}
${tbl(['Last ' + days + ' days', ''], [row(['Spent', money(W.spend)]), row(['Signups from ads', W.signups]), row(['Confirmed subscribers', `<b>${W.confirmed}</b> (${pct(W.signups ? W.confirmed / W.signups : NaN)} confirm)`]), row(['Cost per confirmed', `<b>${money(cpl)}</b> (target ${money(S.target_cpl)})`]), row(['Clicked a link in an email', W.engaged]), row(['Became customers', W.buyers]), row(['Sales from these ads', money(W.revenue)]), row(['Profit after ad spend', `<b>${money(W.revenue - W.spend)}</b>`]), row(['Yesterday', `${money(num(y.spend))} spent, ${num(ys.confirmed)} confirmed`]), row(['Daily budgets now', `${money(ctx.totals.active_budget)} of ${money(S.daily_cap)} cap`])])}
<h3>By platform</h3>${plat.size ? tbl(['Where', 'Spent', 'Confirmed', 'Cost each'], [...plat.entries()].map(([l, v]) => row([esc(l), money(v.spend), v.confirmed, v.confirmed && v.spend ? money(v.spend / v.confirmed) : '–']))) : '<p>No data yet.</p>'}
${best.length ? `<h3>Best ads</h3>${tbl(['Ad', 'Spent', 'Confirmed', 'Cost each'], best.map(a => row([esc(a.name), money(a.spend), a.confirmed, money(a.cpl)])))}` : ''}
${worst.length ? `<h3>Weakest ads</h3>${tbl(['Ad', 'Spent', 'Confirmed', 'Cost each'], worst.map(a => row([esc(a.name), money(a.spend), a.confirmed, Number.isFinite(a.cpl) ? money(a.cpl) : 'none yet'])))}` : ''}
${auto.length ? `<h3>What the agent did</h3><ul>${auto.map(a => `<li><b>${esc(a.kind.replace('_', ' '))}</b> ${esc(a.target_name || '')}: ${esc(a.reason)} <i>(${esc(a.status === 'dry_run' ? 'simulated' : a.status)})</i></li>`).join('')}</ul>` : ''}
${pend.rows.length ? `<h3>Waiting for your decision (${pend.rows.length})</h3><ul>${pend.rows.map(a => `<li><b>${esc(a.kind.replace('_', ' '))}</b> ${esc(a.target_name || '')}: ${esc(a.reason)}</li>`).join('')}</ul><p>${link} to approve or reject.</p>` : ''}
${anom.rows.length ? `<h3>Problems the agent is watching</h3><ul>${anom.rows.map(x => `<li>${x.severity === 'high' ? '<b>' : ''}${esc(x.message)}${x.severity === 'high' ? '</b>' : ''}</li>`).join('')}</ul>` : ''}
${lessons.rows.length ? `<h3>What the agent learned</h3><ul>${lessons.rows.map(x => `<li>${esc(x.text)}${x.evidence ? ` <span style="color:#777">(${esc(x.evidence)})</span>` : ''}</li>`).join('')}</ul>` : ''}
${flags.length || issues.length || warns.length || syncLog.some(l => /FAILED/.test(l)) ? `<h3>Needs attention</h3><ul>${warns.map(w => `<li>${esc(w)}</li>`).join('')}${flags.map(a => `<li>${esc(a.reason)}</li>`).join('')}${issues.map(a => `<li>Ad "${esc(a.name)}" on ${esc(a.platform)} has a policy or delivery issue.</li>`).join('')}${syncLog.filter(l => /FAILED/.test(l)).map(l => `<li>${esc(l)}</li>`).join('')}${[...failedPlatforms(syncLog)].map(p => `<li>No decisions were made for ${esc(p)} today because its results could not be read.</li>`).join('')}</ul>` : ''}
<p style="color:#777;font-size:12px;margin-top:20px">Cost per confirmed counts only people who clicked the confirmation link. Today is left out of decisions because confirmations arrive with a delay. ${link}</p></div>`;
  const text = [`Ads report ${yday} (${S.mode === 'live' ? 'LIVE' : 'DRY RUN'})`, '', story, ...(goalLine ? ['', goalLine] : []), '', `Last ${days} days: spent ${money(W.spend)}, ${W.signups} signups, ${W.confirmed} confirmed, ${money(cpl)} each (target ${money(S.target_cpl)}). Sales ${money(W.revenue)}, profit after ad spend ${money(W.revenue - W.spend)}.`,
    ...[...plat.entries()].map(([l, v]) => `  ${l}: ${money(v.spend)}, ${v.confirmed} confirmed`), pend.rows.length ? `\n${pend.rows.length} waiting for your decision: ${SITE}/admin/ads` : ''].join('\n');
  return { subject: `Ads: ${num(ys.confirmed)} confirmed yesterday, ${Number.isFinite(cpl) ? money(cpl) : 'no'} per subscriber (${days}d)${pend.rows.length ? ` | ${pend.rows.length} to approve` : ''}`, html, text, data };
}
export async function saveAndEmail(r, to) {
  await q('INSERT INTO ad_reports(subject,html,text) VALUES($1,$2,$3)', [r.subject, r.html, r.text]);
  try { await emailAdmin(r.subject, r.html, r.text, to); return true; } catch (e) { console.error('Report email failed:', e.message); return false; }
}
