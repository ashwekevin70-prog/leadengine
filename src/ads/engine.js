// The loop: sync results from Meta and Google, join them with what actually happened in your funnel, decide, apply guardrails, act, report.
import { q, pool } from '../db.js';
import { platforms } from './platforms.js';
import { getSettings, setSetting, typed } from './settings.js';
import { decide, guard, enforceCap, safety, preflightLaunch, preflightGoogle, compareVariants } from './rules.js';
import { ymd, addDays, num, money, round2, hourIn, failedPlatforms, ATTR_AT, FROM_AD_CONFIRMED } from './util.js';
import * as brain from './brain.js';
import { imageFor } from './image.js';
import { buildReport, saveAndEmail } from './report.js';
import { retryConversions } from './conversions.js';
import { SITE, alertAdmin } from '../mail.js';

const fx = p => +process.env['ADS_FX_' + String(p).toUpperCase()] || 1; // report currency per 1 unit of the platform's account currency
const key = e => `${e.platform}:${e.ext_id ?? e.ext}`;

// 1. SYNC ------------------------------------------------------------------------------------------------------
export async function syncAll(days = 14) {
  const log = [], accounts = {};
  for (const p of Object.values(platforms)) {
    if (!p.configured()) continue;
    try {
      const k = fx(p.name), ents = await p.entities();
      try { accounts[p.name] = await p.accountInfo(); } catch (e) { log.push(`${p.name}: could not read account details (${e.message})`); }
      for (const e of ents) await q(`INSERT INTO ad_entities(platform,kind,ext_id,name,status,campaign_ext,holder_ext,daily_budget,countries,extra,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,now())
        ON CONFLICT(platform,kind,ext_id) DO UPDATE SET name=$4,status=$5,campaign_ext=$6,holder_ext=$7,daily_budget=$8,countries=$9,extra=$10,updated_at=now()`,
        [e.platform, e.kind, e.ext_id, e.name, e.status, e.campaign_ext, e.holder_ext, e.daily_budget == null ? null : e.daily_budget * k, e.countries || [], JSON.stringify(e.extra || {})]);
      await q(`UPDATE ad_entities SET status='GONE' WHERE platform=$1 AND NOT (kind||':'||ext_id = ANY($2))`, [p.name, ents.map(e => `${e.kind}:${e.ext_id}`)]);
      const rows = await p.metrics(ymd(addDays(new Date(), -days)), ymd(new Date()));
      for (let i = 0; i < rows.length; i += 350) {
        const chunk = rows.slice(i, i + 350), vals = [], ph = chunk.map((m, j) => { vals.push(m.day, m.platform, m.dim, m.campaign_ext, m.ad_ext || '', m.key || '', m.spend * k, m.impressions, m.clicks, m.platform_leads, m.platform_sales || 0, m.reach, m.frequency); return `(${Array.from({ length: 13 }, (_, c) => '$' + (j * 13 + c + 1)).join(',')})`; });
        await q(`INSERT INTO ad_metrics(day,platform,dim,campaign_ext,ad_ext,key,spend,impressions,clicks,platform_leads,platform_sales,reach,frequency) VALUES ${ph.join(',')}
          ON CONFLICT(day,platform,dim,campaign_ext,ad_ext,key) DO UPDATE SET spend=EXCLUDED.spend,impressions=EXCLUDED.impressions,clicks=EXCLUDED.clicks,platform_leads=EXCLUDED.platform_leads,platform_sales=EXCLUDED.platform_sales,reach=EXCLUDED.reach,frequency=EXCLUDED.frequency`, vals);
      }
      log.push(`${p.name}: ${ents.length} items, ${rows.length} result rows`);
    } catch (e) { log.push(`${p.name}: FAILED ${e.message}`); console.error('Sync failed', p.name, e); }
  }
  await setSetting('account_info', JSON.stringify(accounts));
  await setSetting('last_sync', new Date().toISOString() + ' | ' + (log.join('; ') || 'no platform connected'));
  return log;
}
export function accountWarnings(accounts) { // problems that make numbers wrong, shown on the Overview and in the report
  const w = [], list = Object.entries(accounts || {});
  for (const [p, a] of list) if (a?.timezone && a.timezone !== (process.env.TIMEZONE || 'Africa/Lagos')) w.push(`${p} account time zone is ${a.timezone} but TIMEZONE is ${process.env.TIMEZONE || 'Africa/Lagos'}. Set TIMEZONE=${a.timezone} so "yesterday" lines up.`);
  const cur = [...new Set(list.map(([, a]) => a?.currency).filter(Boolean))];
  if (cur.length > 1 && !process.env.ADS_FX_META && !process.env.ADS_FX_GOOGLE) w.push(`Your accounts use different currencies (${cur.join(', ')}). Set ADS_FX_META and ADS_FX_GOOGLE (value of 1 account unit in your report currency) or the totals will be wrong.`);
  return w;
}

// 2. CONTEXT: platform numbers + real funnel numbers, per ad and per budget holder ----------------------------
// Signups, confirmed, engaged, downloaded and buyers per platform, campaign and ad, for people who came from an ad in a date range.
const FUNNEL = `SELECT CASE WHEN lower(utm_source) IN ('google','youtube','yt','adwords') THEN 'google' ELSE 'meta' END platform, utm_campaign camp, utm_content ad,
         count(*) signups, count(*) FILTER (WHERE ${FROM_AD_CONFIRMED}) confirmed, count(*) FILTER (WHERE last_engaged_at IS NOT NULL) engaged, count(*) FILTER (WHERE downloaded_at IS NOT NULL) downloaded, count(*) FILTER (WHERE 'customer' = ANY(tags)) buyers
       FROM subscribers WHERE utm_campaign IS NOT NULL AND ${ATTR_AT} >= $1::date AND ${ATTR_AT} < $2::date + 1
         AND lower(coalesce(utm_source,'')) IN ('meta','facebook','fb','instagram','ig','google','youtube','yt','adwords') GROUP BY 1,2,3`;
export async function buildContext(S, now = new Date()) {
  const to = ymd(addDays(now, -1)), from = ymd(addDays(now, -S.lookback)), lfrom = ymd(addDays(now, -30)), pto = ymd(addDays(now, -S.lookback - 1)), pfrom = ymd(addDays(now, -2 * S.lookback)), today = ymd(now);
  const [ents, cur, prev, fun, life, lfun, td, gl] = await Promise.all([
    q(`SELECT * FROM ad_entities WHERE status <> 'GONE'`),
    q(`SELECT platform, ad_ext, sum(spend) spend, sum(impressions) imp, sum(clicks) clicks, sum(platform_leads) leads, sum(platform_sales) sales, max(frequency) freq FROM ad_metrics WHERE dim='ad' AND day BETWEEN $1 AND $2 GROUP BY 1,2`, [from, to]),
    q(`SELECT platform, ad_ext, sum(impressions) imp, sum(clicks) clicks FROM ad_metrics WHERE dim='ad' AND day BETWEEN $1 AND $2 GROUP BY 1,2`, [pfrom, pto]),
    q(FUNNEL, [from, to]),
    q(`SELECT platform, ad_ext, sum(spend) spend, sum(platform_sales) sales FROM ad_metrics WHERE dim='ad' AND day BETWEEN $1 AND $2 GROUP BY 1,2`, [lfrom, to]),
    q(FUNNEL, [lfrom, to]),
    q(`SELECT coalesce(sum(spend),0) s FROM ad_metrics WHERE dim='ad' AND day=$1`, [today]),
    q(`SELECT ext_id, goal FROM ad_campaigns WHERE ext_id IS NOT NULL`),
  ]);
  const goals = new Map(gl.rows.map(r => [r.ext_id, r.goal || 'leads']));
  const idx = (rows, f) => new Map(rows.map(r => [f(r), r]));
  const C = idx(cur.rows, r => `${r.platform}:${r.ad_ext}`), P = idx(prev.rows, r => `${r.platform}:${r.ad_ext}`);
  const fAd = new Map(), fCamp = new Map(), ftot = {};
  for (const r of fun.rows) {
    for (const [m, k] of [[fAd, `${r.platform}:${r.ad}`], [fCamp, `${r.platform}:${r.camp}`]]) { const o = m.get(k) || { signups: 0, confirmed: 0, engaged: 0, downloaded: 0, buyers: 0 }; for (const f of Object.keys(o)) o[f] += num(r[f]); m.set(k, o); }
    ftot[r.platform] = (ftot[r.platform] || 0) + num(r.signups);
  }
  const LM = idx(life.rows, r => `${r.platform}:${r.ad_ext}`), LF = new Map(), LC = new Map();
  for (const r of lfun.rows) for (const [m, k] of [[LF, `${r.platform}:${r.ad}`], [LC, `${r.platform}:${r.camp}`]]) { const o = m.get(k) || { confirmed: 0 }; o.confirmed += num(r.confirmed); m.set(k, o); }
  const ads = ents.rows.filter(e => e.kind === 'ad').map(e => {
    const m = C.get(key(e)) || {}, p = P.get(key(e)) || {}, f = fAd.get(key(e)) || {}, imp = num(m.imp), pimp = num(p.imp);
    return { platform: e.platform, ext: e.ext_id, name: e.name, status: e.status, campaign_ext: e.campaign_ext, holder_ext: e.holder_ext, countries: e.countries || [], spend: num(m.spend), impressions: imp, clicks: num(m.clicks), platform_leads: num(m.leads), sales: num(m.sales), goal: goals.get(e.campaign_ext) || 'leads',
      signups: num(f.signups), confirmed: num(f.confirmed), engaged: num(f.engaged), downloaded: num(f.downloaded), buyers: num(f.buyers),
      creative: e.extra?.creative || null, life: { spend: num(LM.get(key(e))?.spend), sales: num(LM.get(key(e))?.sales), confirmed: num(LF.get(key(e))?.confirmed) }, frequency: num(m.freq), ctr: imp ? num(m.clicks) / imp : 0, prev_ctr: pimp ? num(p.clicks) / pimp : 0 };
  });
  const holderKeys = new Set(ads.filter(a => a.holder_ext).map(a => `${a.platform}:${a.holder_ext}`));
  const holders = ents.rows.filter(e => e.kind !== 'ad' && holderKeys.has(key(e))).map(e => {
    const mine = ads.filter(a => a.platform === e.platform && a.holder_ext === e.ext_id), s = f => mine.reduce((t, a) => t + a[f], 0);
    const camp = e.platform === 'google' ? fCamp.get(`google:${e.ext_id}`) : null, h = { platform: e.platform, kind: e.kind, ext: e.ext_id, name: e.name, status: e.status, daily_budget: num(e.daily_budget), countries: e.countries || [], shared: !!e.extra?.shared, goal: goals.get(e.campaign_ext) || 'leads', sales: s('sales'),
      spend: s('spend'), signups: camp ? camp.signups : s('signups'), confirmed: camp ? camp.confirmed : s('confirmed'), downloaded: camp ? camp.downloaded : s('downloaded'), buyers: camp ? camp.buyers : s('buyers') };
    const lc = e.platform === 'google' ? LC.get(`google:${e.ext_id}`) : null;
    h.life = { spend: mine.reduce((t, a) => t + a.life.spend, 0), sales: mine.reduce((t, a) => t + a.life.sales, 0), confirmed: lc ? lc.confirmed : mine.reduce((t, a) => t + a.life.confirmed, 0) };
    const adSum = s('confirmed'); // if few signups can be matched to an individual ad, ad-level pauses are not trusted
    mine.forEach(a => { a.attributed = h.confirmed === 0 || adSum >= 0.6 * h.confirmed; });
    return h;
  });
  const tracking = {};
  for (const pf of Object.keys(platforms)) { const clicks = ads.filter(a => a.platform === pf && a.goal === 'leads').reduce((t, a) => t + a.clicks, 0), signups = ftot[pf] || 0; tracking[pf] = { clicks, signups, ok: signups > 0 || clicks < 100 }; }
  return { ads, holders, tracking, totals: { active_budget: round2(holders.filter(h => h.status === 'ACTIVE').reduce((t, h) => t + h.daily_budget, 0)), today_spend: num(td.rows[0].s) }, window: { from, to } };
}

async function loadState(today) {
  const openKeys = new Set(), cooldown = new Map();
  (await q(`SELECT platform, kind, target_ext FROM ad_actions WHERE status IN ('proposed','approved') OR (kind='flag' AND created_at > now() - interval '3 days') OR (status='dry_run' AND created_at > now() - interval '20 hours')`)).rows.forEach(r => openKeys.add(`${r.platform}:${r.kind}:${r.target_ext}`));
  (await q(`SELECT platform, target_ext, extract(epoch FROM now() - max(coalesce(executed_at, created_at))) / 3600 h FROM ad_actions WHERE kind IN ('increase_budget','decrease_budget') AND status IN ('executed','dry_run') GROUP BY 1,2`)).rows.forEach(r => cooldown.set(`${r.platform}:${r.target_ext}`, +r.h));
  const { rows: [c] } = await q(`SELECT count(*) n FROM ad_actions WHERE kind NOT IN ('pause','flag') AND created_at >= $1::date`, [today]);
  return { openKeys, cooldown, actionsToday: num(c.n) };
}
async function saveAction(p) {
  const flag = p.kind === 'flag';
  const { rows: [a] } = await q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,params,reason,status,needs_approval) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [p.platform, p.kind, p.target_kind, p.target_ext, p.target_name, JSON.stringify(p.params || {}), p.reason, flag ? 'info' : 'proposed', !flag && !p.auto]);
  return { ...a, auto: p.auto };
}

// 3. ACT -------------------------------------------------------------------------------------------------------
const describe = a => ({ pause: `Pause ${a.target_kind} "${a.target_name}"`, enable: `Start ${a.target_kind} "${a.target_name}"`,
  increase_budget: `Raise daily budget of "${a.target_name}" from ${money(a.params.from)} to ${money(a.params.to)}`, decrease_budget: `Lower daily budget of "${a.target_name}" from ${money(a.params.from)} to ${money(a.params.to)}`,
  refresh_creative: `Write fresh ad versions to replace "${a.target_name}"`, launch_campaign: `Create campaign "${a.target_name}" on Meta (paused until you start it)`, add_creatives: `Add new ads to live campaign "${a.target_name}"`, launch_google: `Create Search campaign "${a.target_name}" in Google Ads (paused until you start it)`, declare_winner: `Make landing page "${a.target_name}" the one everyone sees` }[a.kind] || a.kind);
const entityFor = async a => (await q('SELECT * FROM ad_entities WHERE platform=$1 AND kind=$2 AND ext_id=$3', [a.platform, a.target_kind, a.target_ext])).rows[0] || { platform: a.platform, kind: a.target_kind, ext_id: a.target_ext, extra: {} };
const setEnt = (a, status) => q('UPDATE ad_entities SET status=$4 WHERE platform=$1 AND kind=$2 AND ext_id=$3', [a.platform, a.target_kind, a.target_ext, status]);
async function activeBudget() { return num((await q(`SELECT coalesce(sum(h.daily_budget),0) s FROM ad_entities h WHERE h.status='ACTIVE' AND h.daily_budget > 0 AND EXISTS (SELECT 1 FROM ad_entities x WHERE x.kind='ad' AND x.platform=h.platform AND x.holder_ext=h.ext_id)`)).rows[0].s); }

export async function historyText(S) {
  const ctx = await buildContext({ ...S, lookback: 30 }), rows = ctx.ads.filter(a => a.spend >= S.target_cpl).map(a => ({ ...a, cpl: a.confirmed ? a.spend / a.confirmed : Infinity })).sort((a, b) => a.cpl - b.cpl);
  const line = a => `- "${a.name}" (${a.countries.join('/') || a.platform}): spent ${money(a.spend)}, ${a.confirmed} confirmed, ${Number.isFinite(a.cpl) ? money(a.cpl) + ' each' : 'no results'}, click rate ${(a.ctr * 100).toFixed(2)}%`;
  return rows.length ? `Best:\n${rows.slice(0, 6).map(line).join('\n')}\nWorst:\n${rows.slice(-3).map(line).join('\n')}` : '';
}
async function perform(a, S) {
  const pf = platforms[a.platform];
  if (a.kind === 'pause' || a.kind === 'enable') {
    const to = a.kind === 'pause' ? 'PAUSED' : 'ACTIVE'; await pf.setStatus(await entityFor(a), to); await setEnt(a, to);
    if (a.target_kind === 'campaign') await q(`UPDATE ad_campaigns SET status=$3, updated_at=now() WHERE platform=$1 AND ext_id=$2`, [a.platform, a.target_ext, a.kind === 'pause' ? 'paused' : 'live']);
    return `${a.kind === 'pause' ? 'Paused' : 'Started'} ${a.target_kind} "${a.target_name}"`;
  }
  if (a.kind === 'increase_budget' || a.kind === 'decrease_budget') {
    const e = await entityFor(a), from = num(e.daily_budget ?? a.params.from); let to = num(a.params.to);
    if (a.kind === 'increase_budget') { // re-check against the cap at the moment of acting
      to = Math.min(to, round2(from * (1 + S.max_increase_pct / 100)), round2(from + S.daily_cap - await activeBudget()));
      if (to <= from) throw new Error('No room under the daily cap any more');
    }
    await pf.setBudget(e, to / fx(a.platform)); await q('UPDATE ad_entities SET daily_budget=$4 WHERE platform=$1 AND kind=$2 AND ext_id=$3', [a.platform, a.target_kind, a.target_ext, to]);
    return `Daily budget of "${a.target_name}" changed from ${money(from)} to ${money(to)}`;
  }
  if (a.kind === 'refresh_creative') {
    const camp = (await q('SELECT * FROM ad_campaigns WHERE platform=$1 AND ext_id=$2', [a.platform, a.params.campaign_ext || ''])).rows[0]
      || (await q(`INSERT INTO ad_campaigns(platform,name,status,ext_id,notes) VALUES($1,$2,'live',$3,'Created to hold fresh ad versions') RETURNING *`, [a.platform, `Fresh versions for ${a.target_name}`.slice(0, 120), a.params.campaign_ext || null])).rows[0];
    const list = await brain.writeCreatives({ campaign: camp, n: 3, history: await historyText(S) });
    for (const c of list) await q(`INSERT INTO ad_creatives(campaign_id,angle,headline,primary_text,description,cta,image_brief,policy_flags) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`, [camp.id, c.angle, c.headline, c.primary_text, c.description, c.cta, c.image_brief, JSON.stringify(c.policy_flags)]);
    return `${list.length} fresh ad versions are waiting for your approval in Campaigns`;
  }
  if (a.kind === 'launch_campaign') {
    const camp = (await q('SELECT * FROM ad_campaigns WHERE id=$1', [a.target_ext])).rows[0]; if (!camp) throw new Error('Campaign plan not found');
    const crs = (await q(`SELECT * FROM ad_creatives WHERE campaign_id=$1 AND status='approved' ORDER BY id`, [camp.id])).rows;
    const bad = preflightLaunch(camp, crs, S, await activeBudget()); if (bad.length) throw new Error(bad.join(' '));
    const goalUrl = camp.goal === 'sales' ? process.env.SALES_URL : SITE, k = fx('meta');
    const scaled = { ...camp, plan: { ...camp.plan, adsets: (camp.plan.adsets || []).map(x => ({ ...x, daily_budget: x.daily_budget / k })) } }; // budgets are kept in report currency, Meta wants account currency
    const made = await platforms.meta.launch({ campaign: scaled, creatives: crs, siteUrl: goalUrl, image: imageFor });
    await q(`UPDATE ad_campaigns SET ext_id=$2, status='ready', updated_at=now() WHERE id=$1`, [camp.id, made.campaign_id]);
    for (const c of crs) await q(`UPDATE ad_creatives SET status='live', ext_id=$2 WHERE id=$1`, [c.id, (made.ads[c.id] || [])[0] || null]);
    await q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,reason,status,needs_approval) VALUES('meta','enable','campaign',$1,$2,'The campaign was created but is paused. Approve to start spending.','proposed',true)`, [made.campaign_id, camp.name]);
    await syncAll(2).catch(() => {});
    return `Created "${camp.name}" on Meta with ${made.adsets.length} ad set(s) and ${crs.length} ad(s). It is PAUSED. Approve the "start" step to go live.`;
  }
  if (a.kind === 'launch_google') {
    const camp = (await q('SELECT * FROM ad_campaigns WHERE id=$1', [a.target_ext])).rows[0]; if (!camp) throw new Error('Campaign plan not found');
    const bad = preflightGoogle(camp, S, await activeBudget()); if (bad.length) throw new Error(bad.join(' '));
    const k = fx('google'), scaled = { ...camp, plan: { ...camp.plan, adsets: [{ ...camp.plan.adsets[0], daily_budget: camp.plan.adsets[0].daily_budget / k }] } };
    const made = await platforms.google.launchSearch({ campaign: scaled, siteUrl: SITE, maxCpc: Math.max(0.1, S.target_cpl * 0.25) / k });
    await q(`UPDATE ad_campaigns SET ext_id=$2, status='ready', updated_at=now() WHERE id=$1`, [camp.id, made.campaign_id]);
    await q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,reason,status,needs_approval) VALUES('google','enable','campaign',$1,$2,'The Search campaign was created but is paused. Approve to start spending.','proposed',true)`, [made.campaign_id, camp.name]);
    await syncAll(2).catch(() => {});
    return `Created Search campaign "${camp.name}" in Google Ads. It is PAUSED. Approve the "start" step to go live.`;
  }
  if (a.kind === 'declare_winner') {
    const id = +a.params.variant_id;
    if (id === 0) { await q('UPDATE lp_variants SET active=false'); await setSetting('lp_control', '1'); } else { await q('UPDATE lp_variants SET active = (id=$1)', [id]); await setSetting('lp_control', '0'); }
    await setSetting('lp_test_started', ymd(new Date())); return `"${a.target_name}" is now the landing page everyone sees. A fresh test can be started on the Landing page tab.`;
  }
  if (a.kind === 'add_creatives') {
    const camp = (await q('SELECT * FROM ad_campaigns WHERE id=$1', [a.target_ext])).rows[0]; if (!camp?.ext_id) throw new Error('This campaign is not on Meta yet');
    const crs = (await q(`SELECT * FROM ad_creatives WHERE id = ANY($1)`, [a.params.creative_ids])).rows;
    const sets = (await q(`SELECT ext_id FROM ad_entities WHERE platform='meta' AND kind='adset' AND campaign_ext=$1 AND status IN ('ACTIVE','PAUSED')`, [camp.ext_id])).rows.map(r => r.ext_id);
    if (!sets.length) throw new Error('No ad sets found for this campaign. Run Sync first.');
    const made = await platforms.meta.addAds({ campaign: camp, adsetIds: sets, creatives: crs, siteUrl: SITE, image: imageFor });
    for (const c of crs) await q(`UPDATE ad_creatives SET status='live', ext_id=$2 WHERE id=$1`, [c.id, (made[c.id] || [])[0] || null]);
    return `Added ${crs.length} new ad(s) to ${sets.length} ad set(s)`;
  }
  throw new Error('Unknown action ' + a.kind);
}
export async function executeAction(id) {
  const { rows: [a] } = await q('SELECT * FROM ad_actions WHERE id=$1', [id]);
  if (!a || !['proposed', 'approved'].includes(a.status)) return a;
  const S = typed(await getSettings()), done = (status, result) => q('UPDATE ad_actions SET status=$2, result=$3, executed_at=now() WHERE id=$1', [id, status, String(result).slice(0, 500)]);
  if (S.paused && !['pause', 'decrease_budget'].includes(a.kind)) return done('rejected', 'Blocked: the kill switch is on.');
  if (S.mode !== 'live' && a.kind !== 'declare_winner') return done('dry_run', `DRY RUN, nothing changed on the platform. Would: ${describe(a)}`);
  try { return done('executed', await perform(a, S)); }
  catch (e) { console.error('Action failed', id, e); await done('failed', e.message); alertAdmin('Ads agent action failed', `${describe(a)}\n\n${e.message}`).catch(() => {}); }
}
export async function resolveAction(id, ok) {
  if (!ok) return q(`UPDATE ad_actions SET status='rejected', decided_at=now() WHERE id=$1 AND status='proposed'`, [id]);
  const u = await q(`UPDATE ad_actions SET status='approved', decided_at=now() WHERE id=$1 AND status='proposed' RETURNING id`, [id]);
  if (u.rowCount) await executeAction(id);
}
export async function requestAction(p, status = 'proposed') { // used by the admin screens (launch, add ads)
  const { rows: [a] } = await q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,params,reason,status,needs_approval) VALUES($1,$2,$3,$4,$5,$6,$7,$8,true) RETURNING id`,
    [p.platform, p.kind, p.target_kind, p.target_ext, p.target_name, JSON.stringify(p.params || {}), p.reason, status]);
  return a.id;
}

// 4. THE DAILY AND HOURLY RUNS ---------------------------------------------------------------------------------
async function plan(S, ctx, today, failed = new Set()) {
  // A platform whose sync failed has stale numbers: make no decisions about it this time (it is listed under "Needs attention").
  const props = [...enforceCap(ctx, S), ...safety(ctx, S), ...decide(ctx, S)].filter(p => !failed.has(p.platform));
  const { accepted, dropped } = guard(props, ctx, S, await loadState(today));
  const saved = []; for (const p of accepted) saved.push(await saveAction(p));
  for (const a of saved.filter(x => x.auto && x.kind !== 'flag')) await executeAction(a.id);
  return { saved, dropped, emergency: props.some(p => p.params?.emergency) };
}
// Only one run at a time, across every process ("Run the agent now" in the admin and the ads worker could otherwise overlap and act twice).
const LOCK = 7311001;
async function exclusive(fn) {
  const c = await pool.connect();
  try {
    if (!(await c.query('SELECT pg_try_advisory_lock($1) ok', [LOCK])).rows[0].ok) return { busy: true };
    try { return await fn(); } finally { await c.query('SELECT pg_advisory_unlock($1)', [LOCK]).catch(() => {}); }
  } finally { c.release(); }
}
export const runDaily = () => exclusive(dailyRun);
export const runHourly = () => exclusive(hourlyRun);
async function dailyRun() {
  const S = typed(await getSettings()), now = new Date(), today = ymd(now);
  const syncLog = await syncAll(14), ctx = await buildContext(S, now), failed = failedPlatforms(syncLog);
  const { saved, emergency } = await plan(S, ctx, today, failed); await checkLanding().catch(e => console.error('Landing check failed', e));
  if (emergency) alertAdmin('EMERGENCY: all ads paused', `Today's spend passed ${S.overspend_x}x your daily cap of ${money(S.daily_cap)}. Everything was paused. Review in ${SITE}/admin/ads before turning anything back on.`).catch(() => {});
  const report = await buildReport(ctx, S, { syncLog, now }); await saveAndEmail(report, S.report_to || undefined);
  await setSetting('last_daily', today); await setSetting('last_hourly', now.toISOString()); return { saved: saved.length, report };
}
async function hourlyRun() {
  const S = typed(await getSettings()), now = new Date();
  await setSetting('last_hourly', now.toISOString()); // set first so a failing platform is retried in an hour, not every minute
  const syncLog = await syncAll(2); const conv = await retryConversions().catch(() => 0);
  if (syncLog.some(l => /FAILED/.test(l))) return { syncLog, conv };
  const ctx = await buildContext(S, now), props = [...enforceCap(ctx, S), ...safety(ctx, S)];
  const { accepted } = guard(props, ctx, S, await loadState(ymd(now))), saved = [];
  for (const p of accepted) saved.push(await saveAction(p));
  for (const a of saved.filter(x => x.auto)) await executeAction(a.id);
  if (props.some(p => p.params?.emergency)) alertAdmin('EMERGENCY: all ads paused', `Today's spend passed ${S.overspend_x}x your daily cap of ${money(S.daily_cap)}. Everything was paused.`).catch(() => {});
  return { syncLog, conv, saved: saved.length };
}
export async function tickSchedule() { // called every minute by the worker
  await setSetting('heartbeat', new Date().toISOString());
  const S = typed(await getSettings()), now = new Date(), st = await getSettings();
  if (hourIn(now) === S.report_hour && st.last_daily !== ymd(now)) return runDaily();
  if (!st.last_hourly || Date.now() - new Date(st.last_hourly).getTime() > 3600e3) return runHourly();
}

// Landing-page test results: visitors and confirmed subscribers per page since the test started.
export async function landingStats() {
  const st = await getSettings(), since = st.lp_test_started || '2000-01-01', control = st.lp_control !== '0';
  const { rows } = await q(`SELECT v.id, v.name, v.active, v.headline, v.subhead, v.button,
      coalesce((SELECT sum(views) FROM lp_views w WHERE w.variant_id = v.id AND w.day >= $1::date), 0) views,
      (SELECT count(*) FROM subscribers s WHERE s.lp_variant = v.id AND s.created_at >= $1::date) signups,
      (SELECT count(confirmed_at) FROM subscribers s WHERE s.lp_variant = v.id AND s.created_at >= $1::date) confirmed
    FROM (SELECT id, name, active, headline, subhead, button FROM lp_variants UNION ALL SELECT 0, 'Original page', true, NULL, NULL, NULL) v ORDER BY v.id`, [since]);
  const list = rows.map(r => ({ ...r, views: num(r.views), signups: num(r.signups), confirmed: num(r.confirmed), active: r.id === 0 ? control : r.active }));
  const live = list.filter(v => v.active);
  return { list, since, control, cmp: live.length > 1 ? compareVariants(live) : null };
}
export async function checkLanding() { // proposes a winner once it is 99% likely the best, picking it risks almost nothing, and each page has 300+ visitors
  const { cmp } = await landingStats();
  if (!cmp?.enough || !cmp.safe || cmp.confidence < 0.99) return null;
  const open = await q(`SELECT 1 FROM ad_actions WHERE kind='declare_winner' AND status='proposed'`); if (open.rowCount) return null;
  return saveAction({ platform: 'local', kind: 'declare_winner', target_kind: 'landing', target_ext: String(cmp.leader.id), target_name: cmp.leader.name, params: { variant_id: cmp.leader.id },
    reason: `"${cmp.leader.name}" brings ${(100 * cmp.leader.confirmed / cmp.leader.views).toFixed(1)}% of visitors to confirm, against ${(100 * cmp.runnerUp.confirmed / cmp.runnerUp.views).toFixed(1)}% for "${cmp.runnerUp.name}" (${Math.min(99.9, Math.round(cmp.confidence * 1000) / 10)}% sure it is the best of the ${cmp.all.length} pages).`, auto: false });
}
