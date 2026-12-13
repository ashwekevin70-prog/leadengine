// Self test on command (Ads agent > Intelligence > Run self test, or "npm run selftest" on the server).
// Checks every part of the brain against the latest numbers and returns a plain health summary. It changes nothing.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { q } from '../db.js';
import { platforms } from './platforms.js';
import { getSettings, typed } from './settings.js';
import { chanceAbove, guard, checkCopy } from './rules.js';
import { detect } from './anomaly.js';
import { forecastBudget } from './forecast.js';
import { seasons } from './calendar.js';
import { aiConfigured } from './brain.js';
import { formsConfigured } from './meta.js';
import { backupStatus, backupText } from '../backups.js';
import { sesConfigured, SITE } from '../mail.js';
import { money, num } from './util.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
export function runUnitTests(timeoutMs = 180000) { // the full set of automatic checks shipped with the code
  return new Promise(res => {
    let out = ''; const p = spawn(process.execPath, ['--test'], { cwd: ROOT, env: { ...process.env, DATABASE_URL: '' } });
    const t = setTimeout(() => p.kill('SIGKILL'), timeoutMs);
    p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
    p.on('close', () => { clearTimeout(t); const pass = +(/# pass (\d+)/.exec(out)?.[1] || 0), fail = +(/# fail (\d+)/.exec(out)?.[1] || 0);
      res({ pass, fail, ran: pass + fail > 0, failed: [...out.matchAll(/^not ok \d+ - (.+)$/gm)].map(m => m[1]).slice(0, 10) }); });
    p.on('error', () => { clearTimeout(t); res({ pass: 0, fail: 0, ran: false, failed: [] }); });
  });
}

export async function selfTest({ unit = true } = {}) {
  const lines = [], add = (level, name, detail) => lines.push({ level, name, detail }), ago = t => t ? Math.round((Date.now() - new Date(t).getTime()) / 60000) : null;
  const time = async (name, f) => { try { await f(); } catch (e) { add('problem', name, e.message); } };
  let st = {}, S;
  await time('Database', async () => { st = await getSettings(); S = typed(st);
    const need = ['ad_memory', 'ad_anomalies', 'ad_chats', 'ad_actions', 'ad_metrics', 'blog_posts', 'meta_leads', 'meta_forms'];
    const { rows } = await q(`SELECT table_name FROM information_schema.tables WHERE table_name = ANY($1)`, [need]);
    const miss = need.filter(t => !rows.some(r => r.table_name === t));
    add(miss.length ? 'problem' : 'ok', 'Database', miss.length ? `Missing tables: ${miss.join(', ')}. Run the database setup (it runs by itself on update).` : 'Reachable, all tables in place.'); });
  if (!S) return summarise(lines);

  await time('Worker', async () => { const m = ago(st.heartbeat);
    add(m === null ? 'problem' : m > 5 ? 'problem' : 'ok', 'Ads worker', m === null ? 'Has never run.' : m > 5 ? `Last seen ${m} minutes ago. It should check in every minute.` : `Checking in every minute (last ${m} min ago).`);
    const c = ago(st.last_critical), h = ago(st.last_hourly);
    add('ok', 'Check cycles', `Urgent checks every ${S.critical_minutes} min (${c == null ? 'not run yet' : `last ${c} min ago`}), full checks every ${S.intraday_minutes} min (${h == null ? 'not run yet' : `last ${h} min ago`}), learning daily at ${S.report_hour}:00 (${st.last_daily ? 'last ' + st.last_daily : 'not run yet'}).`); });

  await time('Platforms', async () => {
    const on = Object.values(platforms).filter(p => p.configured());
    if (!on.length) add('warn', 'Ad platforms', 'Neither Meta nor Google is connected yet. The brain is ready and waits for them.');
    for (const p of on) { try { const a = await p.accountInfo(); add('ok', `${p.name} connection`, `Connected to "${a.name || '?'}" (${a.currency || '?'}, ${a.timezone || '?'}).`); }
      catch (e) { add('problem', `${p.name} connection`, e.message); } }
    const ls = st.last_sync || ''; if (/FAILED/.test(ls)) add('problem', 'Last sync', ls); else if (ls) add('ok', 'Last sync', ls.slice(0, 200));
    if (num(st.sync_fail_streak) >= 2) add('problem', 'Sync failures', `${st.sync_fail_streak} failed syncs in a row.`);
  });

  await time('Tracking', async () => {
    const { rows: [t] } = await q(`SELECT (SELECT coalesce(sum(clicks),0) FROM ad_metrics WHERE dim='ad' AND day >= current_date - 7) clicks,
      (SELECT count(*) FROM subscribers WHERE utm_campaign IS NOT NULL AND lower(coalesce(utm_source,'')) IN ('meta','facebook','fb','instagram','ig','google','youtube','yt','adwords') AND created_at >= current_date - 7) signups,
      (SELECT count(*) FROM subscribers s WHERE utm_content IS NOT NULL AND created_at >= current_date - 30 AND lower(coalesce(utm_source,'')) IN ('meta','facebook','fb','instagram','ig','google','youtube','yt','adwords')) tagged,
      (SELECT count(*) FROM subscribers s WHERE utm_content IS NOT NULL AND created_at >= current_date - 30 AND EXISTS (SELECT 1 FROM ad_entities e WHERE e.kind='ad' AND e.ext_id=s.utm_content)) matched,
      (SELECT count(*) FROM purchases WHERE at >= current_date - 90) sales, (SELECT count(*) FROM purchases WHERE at >= current_date - 90 AND subscriber_id IS NOT NULL) sales_matched`);
    const c = num(t.clicks), s = num(t.signups);
    add(c >= 100 && !s ? 'problem' : 'ok', 'Ad tracking', c ? `${c} clicks and ${s} signups from ads in 7 days.` : 'No ad clicks in the last 7 days.');
    if (num(t.tagged)) add(num(t.matched) / num(t.tagged) < 0.6 ? 'warn' : 'ok', 'Signups matched to ads', `${t.matched} of ${t.tagged} ad signups (30 days) match a known ad, so the agent can judge each ad.`);
    if (num(t.sales)) add(num(t.sales_matched) / num(t.sales) < 0.5 ? 'warn' : 'ok', 'Sales matched to subscribers', `${t.sales_matched} of ${t.sales} sales (90 days) belong to someone on the list, so sales count toward the ads that brought them.`);
  });

  await time('Backups', async () => { const b = backupStatus(); if (b.visible) add(b.ok ? 'ok' : 'problem', 'Backups', backupText(b)); });
  await time('Follow-up emails', async () => {
    const { rows: [d] } = await q(`SELECT count(*) n, count(*) FILTER (WHERE body LIKE '%Edit this follow-up%') placeholder FROM sequence_steps`);
    add(!num(d.n) || num(d.placeholder) ? 'problem' : 'ok', 'Follow-up emails', !num(d.n) ? 'There are no follow-up emails. New subscribers get the welcome email and nothing more. Add them in Admin > Drip sequence.'
      : num(d.placeholder) ? `${d.placeholder} follow-up email(s) still have placeholder text. Edit them in Admin > Drip sequence.` : `${d.n} follow-up emails are set up.`);
  });
  await time('Lead forms', async () => {
    if (!formsConfigured()) return;
    const ready = st.lead_page_subscribed === '1' && st.leadform_id && process.env.META_APP_SECRET && process.env.META_VERIFY_TOKEN;
    const { rows: [l] } = await q(`SELECT count(*) n, count(*) FILTER (WHERE outcome IN ('added','rejoined')) added, count(*) FILTER (WHERE outcome='failed') failed,
      count(*) FILTER (WHERE processed_at IS NULL AND received_at < now() - interval '1 hour') stuck FROM meta_leads WHERE received_at > now() - interval '7 days'`);
    const sweep = st.lead_sweep_at ? Math.round((Date.now() - Date.parse(st.lead_sweep_at)) / 60000) : null;
    if (!ready) return add('warn', 'Lead forms', 'Not fully set up yet. See Ads agent > Lead forms for the steps left.');
    add(st.lead_sweep_error || num(l.stuck) || num(l.failed) || sweep === null || sweep > 45 ? 'problem' : 'ok', 'Lead forms',
      `${l.n} form leads in 7 days, ${l.added} added.${num(l.stuck) ? ` ${l.stuck} waiting over an hour.` : ''}${num(l.failed) ? ` ${l.failed} could not be read.` : ''} Last collection ${sweep === null ? 'never' : sweep + ' min ago'}.${st.lead_sweep_error ? ' Problem: ' + st.lead_sweep_error : ''}`);
  });
  await time('Page', async () => { if (!SITE) return add('warn', 'Signup page', 'SITE_URL is not set.');
    try { const r = await fetch(SITE + '/blog', { signal: AbortSignal.timeout(15000) }); add(r.status < 500 ? 'ok' : 'problem', 'Signup page', `${SITE} answers (${r.status}).`); }
    catch (e) { add(st.site_seen_ok === '1' ? 'problem' : 'warn', 'Signup page', `This server cannot reach ${SITE} (${e.message}).${st.site_seen_ok === '1' ? '' : ' The site-down auto pause stays off until it can.'}`); } });

  add(sesConfigured() ? 'ok' : 'warn', 'Email alerts', sesConfigured() ? 'Alerts and reports can be emailed.' : 'Email sending (Amazon, Resend or Brevo) is not connected, so alerts and reports are only saved in Admin.');
  add(aiConfigured() ? 'ok' : 'warn', 'AI strategist', aiConfigured() ? 'ANTHROPIC_API_KEY is set.' : 'ANTHROPIC_API_KEY is not set: built-in copy and templates are used, Ask the agent is off.');

  await time('Guardrails', async () => {
    add(S.mode === 'live' ? 'ok' : 'warn', 'Mode', S.mode === 'live' ? 'LIVE: approved changes are made with real money.' : 'DRY RUN: changes are only simulated.');
    if (S.paused) add('warn', 'Kill switch', 'ON: only pauses and budget cuts are allowed.');
    add('ok', 'Limits', `Daily cap ${money(S.daily_cap)}, target ${money(S.target_cpl)} per confirmed, raises at most ${S.max_increase_pct}% at a time, emergency stop at ${S.overspend_x}x the cap, cost caps up to ${S.max_bid_x}x target. Moves to winners on its own: ${S.shift_ceiling ? money(S.shift_ceiling) + ' a day at most' : 'never (off)'}.`);
    const { rows: [b] } = await q(`SELECT coalesce(sum(daily_budget),0) s FROM ad_entities h WHERE status='ACTIVE' AND daily_budget > 0 AND EXISTS (SELECT 1 FROM ad_entities x WHERE x.kind='ad' AND x.platform=h.platform AND x.holder_ext=h.ext_id)`);
    add(num(b.s) > S.daily_cap ? 'problem' : 'ok', 'Budgets under the cap', `${money(num(b.s))} a day running against a ${money(S.daily_cap)} cap.`);
  });

  // The brain's own reasoning, checked on known cases: if any of these is wrong, its decisions cannot be trusted.
  await time('Reasoning', async () => {
    const bad = [];
    if (!(chanceAbove(100, 5, 6, 3) > 0.95)) bad.push('cost judgement');
    const g = guard([{ kind: 'increase_budget', platform: 'meta', target_kind: 'adset', target_ext: 'X', target_name: 'x', params: { from: 10, to: 100 } }], { holders: [{ status: 'ACTIVE', daily_budget: 10 }] }, { ...S, daily_cap: 30, max_increase_pct: 20, paused: false, max_actions_day: 10 }, {});
    if (g.accepted[0]?.params.to !== 12) bad.push('budget limit');
    if (!checkCopy({ headline: 'Dear Pastor', primary_text: 'Type Amen' }).flags.some(f => f.level === 'block')) bad.push('ad rules');
    if (!detect({ ctx: { ads: [], holders: [] }, today: { clicks: 200, signups: 0 }, site: { ok: true } }, S).some(x => x.code === 'tracking_break')) bad.push('watchman');
    const f = forecastBudget({ spend: 70, confirmed: 35, days: 7, daily_budget: 10 }, 12, { target: S.target_cpl }); if (!(f && f.cplAfter.mid > f.cplNow.mid && f.weekAfter.mid > f.weekNow.mid)) bad.push('forecast');
    if (seasons(2026).find(x => /Black Friday/.test(x.name))?.start.toISOString().slice(0, 10) !== '2026-11-24') bad.push('calendar');
    add(bad.length ? 'problem' : 'ok', 'Reasoning', bad.length ? `Wrong answers on known cases: ${bad.join(', ')}.` : 'Cost judgement, budget limits, ad rules, watchman, forecasts and calendar give the right answers on known cases.');
  });

  await time('Memory', async () => {
    const { rows: [m] } = await q(`SELECT count(*) FILTER (WHERE active) n, count(*) FILTER (WHERE active AND kind='rule') rules, count(*) FILTER (WHERE source='review') reviews, max(updated_at) last FROM ad_memory`);
    const { rows: [o] } = await q(`SELECT count(*) n FROM ad_actions WHERE status='executed' AND reviewed_at IS NULL AND executed_at < now() - interval '9 days' AND kind IN ('pause','enable','increase_budget','decrease_budget','set_bid')`);
    add(num(o.n) ? 'warn' : 'ok', 'Long-term memory', `${m.n} active memories (${m.rules} of your rules, ${m.reviews} from reviewing its own decisions).${num(o.n) ? ` ${o.n} past changes are overdue for review (the daily run does this).` : ''}`);
    add(st.intel_text ? 'ok' : 'warn', 'Latest insights', st.intel_text ? `Angles, creative memory, audiences, channels and calendar were refreshed${st.last_daily ? ` on ${st.last_daily}` : ''}.` : 'Not built yet. They appear after the first daily run.');
  });

  await time('Watchman', async () => {
    const { rows } = await q(`SELECT severity, message FROM ad_anomalies WHERE resolved_at IS NULL ORDER BY (severity='high') DESC LIMIT 5`);
    add(rows.some(r => r.severity === 'high') ? 'problem' : rows.length ? 'warn' : 'ok', 'Open problems', rows.length ? rows.map(r => r.message).join(' | ') : 'None.');
    const { rows: [p] } = await q(`SELECT count(*) n FROM ad_actions WHERE status='proposed' AND kind<>'flag'`); if (num(p.n)) add('warn', 'Waiting for you', `${p.n} change(s) wait for your approval.`);
  });

  if (unit) { const u = await runUnitTests();
    add(!u.ran ? 'warn' : u.fail ? 'problem' : 'ok', 'Automatic checks', !u.ran ? 'Could not run the built-in tests on this server.' : u.fail ? `${u.fail} of ${u.pass + u.fail} failed: ${u.failed.join('; ')}` : `All ${u.pass} built-in tests passed.`); }
  return summarise(lines);
}
function summarise(lines) {
  const p = lines.filter(l => l.level === 'problem').length, w = lines.filter(l => l.level === 'warn').length;
  return { at: new Date().toISOString(), lines, problems: p, warnings: w, verdict: p ? `${p} problem${p === 1 ? '' : 's'} need attention` : w ? `Healthy, with ${w} note${w === 1 ? '' : 's'}` : 'Healthy' };
}
export const selfTestText = r => `Self test: ${r.verdict}\n\n` + r.lines.map(l => `${{ ok: 'OK     ', warn: 'NOTE   ', problem: 'PROBLEM' }[l.level]}  ${l.name}: ${l.detail}`).join('\n');
