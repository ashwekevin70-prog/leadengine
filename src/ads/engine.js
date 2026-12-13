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
import { remember, upsertFact, reviewOutcomes } from './memory.js';
import { detect } from './anomaly.js';
import { saleValueSQL, platformRate, accountCurrency, rateOf, salesSetup, freshRates, parseRates, RATE_URL } from './sales.js';
import { audienceInsights, angleBoard, angleOdds, angleText, anglePlan, creativeBoard, creativeText, pickStyle, comboFindings, angleOf } from './insights.js';
import { forecastBudget, forecastText, forecastLaunch, launchText, goalPlan, goalText } from './forecast.js';
import { upcoming, calendarText, weekdayPattern, cautionNow } from './calendar.js';
import { sweepLeads, formStats } from './leadforms.js';

const fx = p => platformRate(p); // naira per 1 unit of the platform's account currency (dollars for Meta)
const key = e => `${e.platform}:${e.ext_id ?? e.ext}`;

// 1. SYNC ------------------------------------------------------------------------------------------------------
export async function syncAll(days = 14) {
  const log = [], accounts = {};
  for (const p of Object.values(platforms)) {
    if (!p.configured()) continue;
    try {
      try { accounts[p.name] = await p.accountInfo(); } catch (e) { log.push(`${p.name}: could not read account details (${e.message})`); }
      { const st0 = await getSettings(); salesSetup({ ...st0, account_info: JSON.stringify({ ...JSON.parse(st0.account_info || '{}'), ...accounts }) }); } // the real account currency before anything is converted
      const k = fx(p.name), ents = await p.entities();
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
  for (const [p, a] of list) if (a?.currency && !process.env['ADS_FX_' + p.toUpperCase()] && !Number.isFinite(rateOf(a.currency))) w.push(`Your ${p} account is in ${a.currency} but there is no exchange rate for it. Add "${a.currency}" in Settings under "Exchange rates", or the amounts will be wrong.`);
  return w;
}

// 2. CONTEXT: platform numbers + real funnel numbers, per ad and per budget holder ----------------------------
// Signups, confirmed, engaged, downloaded and buyers per platform, campaign and ad, for people who came from an ad in a date range.
const FUNNEL = sales => `SELECT CASE WHEN lower(utm_source) IN ('google','youtube','yt','adwords') THEN 'google' ELSE 'meta' END platform, utm_campaign camp, utm_content ad,
         count(*) signups, count(*) FILTER (WHERE ${FROM_AD_CONFIRMED}) confirmed, count(*) FILTER (WHERE last_engaged_at IS NOT NULL) engaged, count(*) FILTER (WHERE downloaded_at IS NOT NULL) downloaded,
         count(*) FILTER (WHERE 'customer' = ANY(tags) OR EXISTS (SELECT 1 FROM purchases p WHERE p.subscriber_id=subscribers.id)) buyers,
         coalesce(sum((SELECT sum(${saleValueSQL(sales)}) FROM purchases p WHERE p.subscriber_id=subscribers.id)),0) revenue
       FROM subscribers WHERE utm_campaign IS NOT NULL AND ${ATTR_AT} >= $1::date AND ${ATTR_AT} < $2::date + 1
         AND lower(coalesce(utm_source,'')) IN ('meta','facebook','fb','instagram','ig','google','youtube','yt','adwords') GROUP BY 1,2,3`;
export async function buildContext(S, now = new Date()) {
  const to = ymd(addDays(now, -1)), from = ymd(addDays(now, -S.lookback)), lfrom = ymd(addDays(now, -30)), pto = ymd(addDays(now, -S.lookback - 1)), pfrom = ymd(addDays(now, -2 * S.lookback)), today = ymd(now);
  const [ents, cur, prev, fun, life, lfun, td, gl] = await Promise.all([
    q(`SELECT * FROM ad_entities WHERE status <> 'GONE'`),
    q(`SELECT platform, ad_ext, sum(spend) spend, sum(impressions) imp, sum(clicks) clicks, sum(platform_leads) leads, sum(platform_sales) sales, max(frequency) freq FROM ad_metrics WHERE dim='ad' AND day BETWEEN $1 AND $2 GROUP BY 1,2`, [from, to]),
    q(`SELECT platform, ad_ext, sum(impressions) imp, sum(clicks) clicks FROM ad_metrics WHERE dim='ad' AND day BETWEEN $1 AND $2 GROUP BY 1,2`, [pfrom, pto]),
    q(FUNNEL(S.sales), [from, to]),
    q(`SELECT platform, ad_ext, sum(spend) spend, sum(platform_sales) sales FROM ad_metrics WHERE dim='ad' AND day BETWEEN $1 AND $2 GROUP BY 1,2`, [lfrom, to]),
    q(FUNNEL(S.sales), [lfrom, to]),
    q(`SELECT coalesce(sum(spend),0) s FROM ad_metrics WHERE dim='ad' AND day=$1`, [today]),
    q(`SELECT ext_id, goal FROM ad_campaigns WHERE ext_id IS NOT NULL`),
  ]);
  const goals = new Map(gl.rows.map(r => [r.ext_id, r.goal || 'leads']));
  const idx = (rows, f) => new Map(rows.map(r => [f(r), r]));
  const C = idx(cur.rows, r => `${r.platform}:${r.ad_ext}`), P = idx(prev.rows, r => `${r.platform}:${r.ad_ext}`);
  const fAd = new Map(), fCamp = new Map(), ftot = {};
  for (const r of fun.rows) {
    for (const [m, k] of [[fAd, `${r.platform}:${r.ad}`], [fCamp, `${r.platform}:${r.camp}`]]) { const o = m.get(k) || { signups: 0, confirmed: 0, engaged: 0, downloaded: 0, buyers: 0, revenue: 0 }; for (const f of Object.keys(o)) o[f] += num(r[f]); m.set(k, o); }
    ftot[r.platform] = (ftot[r.platform] || 0) + num(r.signups);
  }
  const LM = idx(life.rows, r => `${r.platform}:${r.ad_ext}`), LF = new Map(), LC = new Map();
  for (const r of lfun.rows) for (const [m, k] of [[LF, `${r.platform}:${r.ad}`], [LC, `${r.platform}:${r.camp}`]]) { const o = m.get(k) || { confirmed: 0 }; o.confirmed += num(r.confirmed); m.set(k, o); }
  const ads = ents.rows.filter(e => e.kind === 'ad').map(e => {
    const m = C.get(key(e)) || {}, p = P.get(key(e)) || {}, f = fAd.get(key(e)) || {}, imp = num(m.imp), pimp = num(p.imp);
    return { platform: e.platform, form: !!e.extra?.form, ext: e.ext_id, name: e.name, status: e.status, campaign_ext: e.campaign_ext, holder_ext: e.holder_ext, countries: e.countries || [], spend: num(m.spend), impressions: imp, clicks: num(m.clicks), platform_leads: num(m.leads), sales: num(m.sales), goal: goals.get(e.campaign_ext) || 'leads',
      signups: num(f.signups), confirmed: num(f.confirmed), engaged: num(f.engaged), downloaded: num(f.downloaded), buyers: num(f.buyers), revenue: num(f.revenue),
      creative: e.extra?.creative || null, life: { spend: num(LM.get(key(e))?.spend), sales: num(LM.get(key(e))?.sales), confirmed: num(LF.get(key(e))?.confirmed) }, frequency: num(m.freq), ctr: imp ? num(m.clicks) / imp : 0, prev_ctr: pimp ? num(p.clicks) / pimp : 0 };
  });
  const holderKeys = new Set(ads.filter(a => a.holder_ext).map(a => `${a.platform}:${a.holder_ext}`));
  const holders = ents.rows.filter(e => e.kind !== 'ad' && holderKeys.has(key(e))).map(e => {
    const mine = ads.filter(a => a.platform === e.platform && a.holder_ext === e.ext_id), s = f => mine.reduce((t, a) => t + a[f], 0);
    const camp = e.platform === 'google' ? fCamp.get(`google:${e.ext_id}`) : null, h = { platform: e.platform, kind: e.kind, ext: e.ext_id, name: e.name, status: e.status, daily_budget: num(e.daily_budget), countries: e.countries || [], shared: !!e.extra?.shared, goal: goals.get(e.campaign_ext) || 'leads', sales: s('sales'),
      spend: s('spend'), signups: camp ? camp.signups : s('signups'), confirmed: camp ? camp.confirmed : s('confirmed'), downloaded: camp ? camp.downloaded : s('downloaded'), buyers: camp ? camp.buyers : s('buyers'), revenue: camp ? camp.revenue : s('revenue') };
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
export async function saveAction(p) {
  const flag = p.kind === 'flag';
  const { rows: [a] } = await q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,params,reason,status,needs_approval) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [p.platform, p.kind, p.target_kind, p.target_ext, p.target_name, JSON.stringify(p.params || {}), p.reason, flag ? 'info' : 'proposed', !flag && !p.auto]);
  return { ...a, auto: p.auto };
}

// 3. ACT -------------------------------------------------------------------------------------------------------
const describe = a => ({ pause: `Pause ${a.target_kind} "${a.target_name}"`, enable: `Start ${a.target_kind} "${a.target_name}"`,
  increase_budget: `Raise daily budget of "${a.target_name}" from ${money(a.params.from)} to ${money(a.params.to)}`, decrease_budget: `Lower daily budget of "${a.target_name}" from ${money(a.params.from)} to ${money(a.params.to)}`,
  refresh_creative: `Write fresh ad versions to replace "${a.target_name}"`, launch_campaign: `Create campaign "${a.target_name}" on Meta (paused until you start it)`, add_creatives: `Add new ads to live campaign "${a.target_name}"`, launch_google: `Create Search campaign "${a.target_name}" in Google Ads (paused until you start it)`, declare_winner: `Make landing page "${a.target_name}" the one everyone sees`, set_bid: +a.params.bid ? `Set a cost cap of ${money(+a.params.bid)} per result on "${a.target_name}"` : `Remove the cost cap on "${a.target_name}"` }[a.kind] || a.kind);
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
    // Most new versions build on the angles that are proven to work; one or two try something new, so the agent keeps learning.
    const board = angleBoard((await buildContext({ ...S, lookback: 30 })).ads, S), pl = anglePlan(board, 3);
    const angles = [...(pl.winners.length ? [`${pl.exploit} fresh variation(s) of the proven angle(s): ${pl.winners.map(w => `"${w}"`).join(', ')} (new words and picture, same idea)`] : []),
      `${pl.explore} brand-new angle(s) not tried before${pl.avoid.length ? `; avoid these, they did not work: ${pl.avoid.map(w => `"${w}"`).join(', ')}` : ''}`];
    const cb = await creativeMemory(S), list = await brain.writeCreatives({ campaign: camp, n: 3, history: await historyText(S) + (cb.text ? '\n' + cb.text : ''), angles });
    for (const c of list) { const { rows: [x] } = await q(`INSERT INTO ad_creatives(campaign_id,angle,headline,primary_text,description,cta,image_brief,policy_flags,offer) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`, [camp.id, c.angle, c.headline, c.primary_text, c.description, c.cta, c.image_brief, JSON.stringify(c.policy_flags), c.offer || null]);
      const want = pickStyle(cb.board); await q('UPDATE ad_creatives SET style_n=$2 WHERE id=$1', [x.id, ((want - x.id) % 5 + 5) % 5]); }
    return `${list.length} fresh ad versions are waiting for your approval in Campaigns`;
  }
  if (a.kind === 'launch_campaign') {
    const camp = (await q('SELECT * FROM ad_campaigns WHERE id=$1', [a.target_ext])).rows[0]; if (!camp) throw new Error('Campaign plan not found');
    const crs = (await q(`SELECT * FROM ad_creatives WHERE campaign_id=$1 AND status='approved' ORDER BY id`, [camp.id])).rows;
    const bad = preflightLaunch(camp, crs, S, await activeBudget()); if (bad.length) throw new Error(bad.join(' '));
    const goalUrl = camp.goal === 'sales' ? process.env.SALES_URL : SITE, k = fx('meta');
    // A lead form campaign needs the form, and uses Meta's "conversion leads" goal once Meta has enough lead-stage events from us.
    let formPlan = {};
    if (camp.plan?.destination === 'form') { const st = await getSettings(); if (!st.leadform_id) throw new Error('Create the lead form first (Ads agent > Lead forms).');
      formPlan = { form_id: st.leadform_id, quality_lead: (await formStats().catch(() => ({}))).qualityReady === true }; }
    const scaled = { ...camp, plan: { ...camp.plan, ...formPlan, adsets: (camp.plan.adsets || []).map(x => ({ ...x, daily_budget: x.daily_budget / k })) } }; // budgets are kept in report currency, Meta wants account currency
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
  if (a.kind === 'set_bid') {
    if (!pf.setBid) throw new Error('Cost caps can only be set on Meta from here');
    const bid = num(a.params.bid); await pf.setBid(await entityFor(a), bid / fx(a.platform));
    return bid ? `Cost cap of ${money(bid)} per result set on "${a.target_name}"` : `Cost cap removed from "${a.target_name}"`;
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
    const st = await getSettings(), formCamp = camp.plan?.destination === 'form' ? { ...camp, plan: { ...camp.plan, form_id: camp.plan.form_id || st.leadform_id } } : camp;
    const made = await platforms.meta.addAds({ campaign: formCamp, adsetIds: sets, creatives: crs, siteUrl: SITE, image: imageFor });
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
  if (p.kind === 'launch_campaign' || p.kind === 'launch_google') try { // what the new campaign will probably bring, shown before approval
    const S = typed(await getSettings()), camp = (await q('SELECT * FROM ad_campaigns WHERE id=$1', [p.target_ext])).rows[0], aud = await audienceInsights(S);
    const stats = new Map(); for (const c of aud.countries.filter(c => c.platform === (p.kind === 'launch_google' ? 'google' : 'meta'))) stats.set(c.country, c); const acc = aud.countries.reduce((t, c) => ({ spend: t.spend + c.spend, confirmed: t.confirmed + c.confirmed }), { spend: 0, confirmed: 0 });
    const t = launchText(forecastLaunch(camp?.plan?.adsets || [], stats, acc, { target: S.target_cpl }));
    if (t) p = { ...p, reason: `${p.reason || ''} Forecast: ${t}`.trim(), params: { ...(p.params || {}), forecast: t } };
  } catch (e) { console.error('Launch forecast failed', e.message); }
  const { rows: [a] } = await q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,params,reason,status,needs_approval) VALUES($1,$2,$3,$4,$5,$6,$7,$8,true) RETURNING id`,
    [p.platform, p.kind, p.target_kind, p.target_ext, p.target_name, JSON.stringify(p.params || {}), p.reason, status]);
  return a.id;
}

// 4. THE DAILY AND HOURLY RUNS ---------------------------------------------------------------------------------
async function plan(S, ctx, today, failed = new Set()) {
  // In a caution season (Christmas, Holy Week, Black Friday) costs rise for everyone, so ads are judged more gently.
  const st = await getSettings(), gentle = cautionNow(new Date(), st.calendar_custom), SD = gentle ? { ...S, pause_margin: Math.min(5, S.pause_margin * 1.25) } : S;
  // A platform whose sync failed has stale numbers: make no decisions about it this time (it is listed under "Needs attention").
  const props = [...enforceCap(ctx, S), ...safety(ctx, S), ...decide(ctx, SD)].filter(p => !failed.has(p.platform));
  const { accepted, dropped } = guard(props, ctx, S, await loadState(today));
  await allowShifts(accepted, S, today); await withForecasts(accepted, ctx, S);
  const saved = []; for (const p of accepted) saved.push(await saveAction(p));
  for (const a of saved.filter(x => x.auto && x.kind !== 'flag')) await executeAction(a.id);
  await notifyAuto(saved);
  return { saved, dropped, emergency: props.some(p => p.params?.emergency) };
}
// Every budget raise carries a forecast, so it is approved (or not) with the likely result in view.
async function withForecasts(props, ctx, S) {
  const elasticity = num((await getSettings()).elasticity) || undefined;
  for (const p of props.filter(p => p.kind === 'increase_budget')) { const h = ctx.holders.find(x => x.platform === p.platform && x.ext === p.target_ext); if (!h) continue;
    const f = forecastBudget({ ...h, days: S.lookback }, p.params.to, { target: S.target_cpl, elasticity }); if (f) { p.params.forecast = forecastText(f); p.reason = `${p.reason} ${p.params.forecast}`.slice(0, 1500); } }
}
// Controlled autonomy: money freed by pausing or cutting weak ad sets may be moved to proven winners without waiting,
// but never more than your daily ceiling (Settings: shift_ceiling), never above the cap, and you are told at once.
async function allowShifts(props, S, today) {
  if (!S.shift_ceiling) return;
  const { rows: [u] } = await q(`SELECT coalesce(sum((params->>'to')::numeric - (params->>'from')::numeric),0) used FROM ad_actions WHERE kind='increase_budget' AND params->>'shift'='true' AND status IN ('executed','dry_run') AND created_at >= $1::date`, [today]);
  let left = Math.max(0, S.shift_ceiling - num(u.used)), freed = props.filter(p => p.auto && p.kind === 'pause').reduce((t, p) => t + num(p.params.freed), 0)
    + props.filter(p => p.auto && p.kind === 'decrease_budget').reduce((t, p) => t + Math.max(0, num(p.params.from) - num(p.params.to)), 0);
  for (const p of props.filter(p => p.kind === 'increase_budget' && !p.auto && !p.params.hard)) {
    const room = Math.min(left, freed); if (room < 1) break;
    const to = round2(Math.min(num(p.params.to), num(p.params.from) + room)); if (to - num(p.params.from) < 1) continue;
    p.params.to = to; p.params.shift = true; p.auto = true; left -= to - num(p.params.from); freed -= to - num(p.params.from);
    p.reason = `Moved ${money(to - num(p.params.from))} a day here from weaker ad sets (within your ${money(S.shift_ceiling)} daily ceiling). ${p.reason}`;
  }
}
// "Report the action at once": an email as soon as the agent changes something on its own.
async function notifyAuto(saved) {
  const done = saved.filter(a => a.auto && a.kind !== 'flag'); if (!done.length) return;
  const { rows } = await q(`SELECT * FROM ad_actions WHERE id = ANY($1)`, [done.map(a => a.id)]);
  alertAdmin(`Ads agent acted on its own (${rows.length})`, rows.map(a => `- ${describe(a)} (${a.status === 'dry_run' ? 'simulated, dry run' : a.status}): ${a.reason}`).join('\n') + `\n\n${SITE}/admin/ads`).catch(() => {});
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
export const runCritical = () => exclusive(criticalRun);
// The quick cycle (every few minutes): only today's numbers, only the checks where minutes cost money: overspending,
// a sudden cost jump, the page going down. Everything else waits for the 30-minute and daily runs.
async function criticalRun() {
  const S = typed(await getSettings()), now = new Date(); await setSetting('last_critical', now.toISOString());
  if (!Object.values(platforms).some(p => p.configured())) return { skipped: true };
  const log = await syncAll(0); if (log.some(l => /FAILED/.test(l))) return { log };
  const ctx = await buildContext(S, now), props = [...enforceCap(ctx, S), ...safety(ctx, S)];
  const { accepted } = guard(props, ctx, S, await loadState(ymd(now))), saved = [];
  for (const p of accepted) saved.push(await saveAction(p));
  for (const a of saved.filter(x => x.auto)) await executeAction(a.id);
  await notifyAuto(saved);
  const w = await watch(S, ctx, { critical: true }); return { saved: saved.length + w.saved };
}
// Once a day: fresh exchange rates (if switched on), so naira amounts follow the market.
export async function updateRates({ force = false, fetchFn = fetch } = {}) {
  const st = await getSettings(); if (st.fx_auto === '0' && !force) return { changed: false, skipped: [], off: true };
  const old = parseRates(st.fx_rates);
  let data; try { const r = await fetchFn(RATE_URL, { signal: AbortSignal.timeout(15000) }); data = await r.json(); } catch (e) { await setSetting('fx_error', `Could not reach the rate service: ${e.message}`.slice(0, 200)); return { changed: false, skipped: ['all'] }; }
  const res = freshRates(old, data), keep = Object.fromEntries(Object.entries(res.rates).filter(([c]) => c !== 'NGN'));
  await setSetting('fx_rates', JSON.stringify(keep)); await setSetting('fx_updated', new Date().toISOString());
  await setSetting('fx_error', res.skipped.length ? (res.skipped[0] === 'all' ? 'The rate service sent nothing usable, so the old rates were kept.' : `Kept the old rate for ${res.skipped.join(', ')}: the new one was missing or more than 25% different. Check it and type it in Settings if it is right.`) : '');
  return res;
}
async function dailyRun() {
  await updateRates().catch(e => console.error('Rate update failed', e.message));
  const S = typed(await getSettings()), now = new Date(), today = ymd(now);
  const syncLog = await syncAll(14), ctx = await buildContext(S, now), failed = failedPlatforms(syncLog);
  const { saved, emergency } = await plan(S, ctx, today, failed); await checkLanding().catch(e => console.error('Landing check failed', e));
  await learn(S).catch(e => console.error('Learning failed', e)); await watch(S, ctx, { syncFails: failed.size ? 1 : 0 }).catch(e => console.error('Watch failed', e));
  if (emergency) alertAdmin('EMERGENCY: all ads paused', `Today's spend passed ${S.overspend_x}x your daily cap of ${money(S.daily_cap)}. Everything was paused. Review in ${SITE}/admin/ads before turning anything back on.`).catch(() => {});
  const report = await buildReport(ctx, S, { syncLog, now }); await saveAndEmail(report, S.report_to || undefined);
  await setSetting('last_daily', today); await setSetting('last_hourly', now.toISOString()); return { saved: saved.length, report };
}
async function hourlyRun() {
  const S = typed(await getSettings()), now = new Date();
  await setSetting('last_hourly', now.toISOString()); // set first so a failing platform is retried in an hour, not every minute
  const syncLog = await syncAll(2); const conv = await retryConversions().catch(() => 0);
  const st = await getSettings(), fails = syncLog.some(l => /FAILED/.test(l)) ? num(st.sync_fail_streak) + 1 : 0; await setSetting('sync_fail_streak', fails);
  if (fails) { await watch(S, await buildContext(S, now), { syncFails: fails, stale: true }).catch(e => console.error('Watch failed', e)); return { syncLog, conv }; }
  const ctx = await buildContext(S, now); await watch(S, ctx, { syncFails: 0 }).catch(e => console.error('Watch failed', e));
  const props = [...enforceCap(ctx, S), ...safety(ctx, S)];
  const { accepted } = guard(props, ctx, S, await loadState(ymd(now))), saved = [];
  for (const p of accepted) saved.push(await saveAction(p));
  for (const a of saved.filter(x => x.auto)) await executeAction(a.id);
  await notifyAuto(saved);
  if (props.some(p => p.params?.emergency)) alertAdmin('EMERGENCY: all ads paused', `Today's spend passed ${S.overspend_x}x your daily cap of ${money(S.daily_cap)}. Everything was paused.`).catch(() => {});
  return { syncLog, conv, saved: saved.length };
}
export async function tickSchedule() { // called every minute by the worker
  await setSetting('heartbeat', new Date().toISOString());
  const S = typed(await getSettings()), now = new Date(), st = await getSettings();
  // Lead form safety net: every 15 minutes, collect any form lead the webhook missed.
  if (platforms.meta.formsConfigured() && Date.now() - (+st.lead_sweep_at || 0) > 15 * 60e3)
    await sweepLeads().catch(async e => { console.error('Lead sweep failed:', e.message); await setSetting('lead_sweep_error', String(e.message).slice(0, 300)); await setSetting('lead_sweep_at', String(Date.now())); });
  if (hourIn(now) === S.report_hour && st.last_daily !== ymd(now)) return runDaily();
  if (!st.last_hourly || Date.now() - new Date(st.last_hourly).getTime() > S.intraday_minutes * 60e3) return runHourly();
  if (!st.last_critical || Date.now() - new Date(st.last_critical).getTime() > S.critical_minutes * 60e3) return runCritical();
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

// 5. LEARNING, WATCHING AND ASKING --------------------------------------------------------------------------------
// Once a day: score the angles and the countries, review past decisions, and keep what is proven in long-term memory.
export async function learn(S) {
  const ctx30 = await buildContext({ ...S, lookback: 30 }), board = angleBoard(ctx30.ads, S), aud = await audienceInsights(S);
  const best = board[0];
  if (best && best.confirmed >= 10 && best.pBest >= 0.8) await upsertFact('angle-best', `The ad angle "${best.angle}" is the most reliable way to get confirmed subscribers on this account so far (${money(best.cpl)} each).`, `${best.confirmed} confirmed from ${money(best.spend)} in 30 days, ${Math.round(best.pBest * 100)}% chance it is the best of ${board.length} angles`, best.pBest);
  for (const c of aud.countries) {
    if (c.advice === 'scale' && c.confirmed >= 10) await upsertFact(`country:${c.platform}:${c.iso}`, `On ${c.platform}, ${c.country} brings confirmed subscribers below the target (${money(c.cpl)} each against ${money(c.target)}). It is a good place to spend more.`, `${c.confirmed} confirmed from ${money(c.spend)} in 30 days, ${Math.round(c.pUnder * 100)}% sure it is under target`, c.pUnder);
    else if (c.advice === 'cut') await upsertFact(`country:${c.platform}:${c.iso}`, `On ${c.platform}, ${c.country} costs well above the target (${Number.isFinite(c.cpl) ? money(c.cpl) + ' each' : 'no confirmed subscribers yet'} against ${money(c.target)}). Spend less there or try a different message.`, `${money(c.spend)} spent and ${c.confirmed} confirmed in 30 days, ${Math.round(c.pOver * 100)}% sure it costs over 1.5x the target`, c.pOver);
    if (c.lowQuality) await upsertFact(`quality:${c.platform}:${c.iso}`, `Many signups from ${c.country} never confirm their email (${Math.round(100 * c.confirmed / c.signups)}%). Treat cheap signups from there with care.`, `${c.signups} signups, ${c.confirmed} confirmed in 30 days`, Math.min(0.9, 0.4 + c.signups / 200));
  }
  const reviewed = await reviewOutcomes();
  // Creative memory: picture style, headline length, offer type. Strong winners are kept as lessons.
  const cm = await creativeMemory(S);
  for (const [d, rows] of Object.entries(cm.board)) { const w = rows[0]; if (rows.length > 1 && w.confirmed >= 15 && w.pBest >= 0.85)
    await upsertFact('creative:' + d, `For ${({ style: 'the picture', headline: 'the headline', text: 'the main text', button: 'the button', offer: 'the offer' })[d]}, "${w.value}" works best on this account so far (${money(w.cpl)} per confirmed).`, `${w.confirmed} confirmed from ${money(w.spend)} in 90 days, ${Math.round(w.pBest * 100)}% chance it is the best choice`, w.pBest); }
  // Message x country x what people really did after signing up.
  const combos = new Map();
  for (const a of cm.ads) { const k = `${angleOf(a.name)}|${a.countries.join('/') || '?'}`, o = combos.get(k) || { angle: angleOf(a.name), country: a.countries.join('/') || 'unknown', spend: 0, confirmed: 0, downloaded: 0, buyers: 0, revenue: 0 };
    for (const f of ['spend', 'confirmed', 'downloaded', 'buyers', 'revenue']) o[f] += num(a[f]); combos.set(k, o); }
  for (const f of comboFindings([...combos.values()])) await upsertFact(`combo:${f.angle}|${f.country}`, f.text, `${f.confirmed} confirmed, ${f.downloaded} downloaded, ${f.buyers} bought in 90 days, ${Math.round(f.p * 100)}% sure`, f.p);
  // Channels side by side, judged on real fruit.
  const ch = channelBoard(ctx30.ads, S);
  // Calendar and weekday patterns.
  const st = await getSettings(), cal = upcoming(new Date(), st.calendar_custom), wk = weekdayPattern(await weekdayRows());
  for (const w of wk) await upsertFact('weekday:' + w.day, w.text, 'Last 90 days', 0.7);
  // Lead goal: where the week stands and what budget the goal would need.
  const ctx7 = await buildContext({ ...S, lookback: 7 }), wk7 = ctx7.ads.reduce((t, a) => ({ spend: t.spend + num(a.spend), confirmed: t.confirmed + num(a.confirmed) }), { spend: 0, confirmed: 0 });
  const goal = goalPlan({ goal: S.weekly_lead_goal, weekConfirmed: wk7.confirmed, weekSpend: wk7.spend, cap: S.daily_cap, elasticity: num(st.elasticity) || undefined }), gText = goalText(goal);
  await setSetting('goal_text', gText);
  const supply = await creativeSupply(S, ctx30);
  await setSetting('intel_text', [gText, channelText(ch), angleText(board), cm.text, aud.text, calendarText(cal, wk)].filter(Boolean).join('\n\n'));
  return { board, aud, reviewed, creative: cm, channels: ch, calendar: cal, goal, supply };
}
// Steady creative supply: lead volume dies when ads tire. Every campaign that is spending gets fresh versions proposed
// every 14 days (built on its winners, plus one or two new ideas), before tiredness shows. Always waits for your approval.
export async function creativeSupply(S, ctx30) {
  const by = new Map();
  for (const a of ctx30.ads) { if (a.status !== 'ACTIVE' || !a.campaign_ext) continue; const k = a.platform + '|' + a.campaign_ext, o = by.get(k) || { spend: 0, best: null };
    o.spend += num(a.spend); if (!o.best || num(a.confirmed) > num(o.best.confirmed)) o.best = a; by.set(k, o); }
  let made = 0;
  for (const [k, o] of by) {
    if (o.spend < 20 * S.target_cpl || o.best.platform !== 'meta') continue;
    const { rows: [r] } = await q(`SELECT count(*) n FROM ad_actions WHERE kind='refresh_creative' AND (params->>'campaign_ext')=$1 AND created_at > now() - interval '14 days'`, [o.best.campaign_ext]);
    if (+r.n) continue;
    await saveAction({ kind: 'refresh_creative', platform: o.best.platform, target_kind: 'ad', target_ext: o.best.ext, target_name: o.best.name,
      reason: `Steady supply: this campaign spent ${money(o.spend)} in 30 days. Fresh ads every two weeks keep leads coming before the current ones tire. New versions build on what works and test one or two new ideas.`,
      params: { campaign_ext: o.best.campaign_ext, supply: true } });
    made++;
  }
  return made;
}
export async function creativeMemory(S) {
  const ads = (await buildContext({ ...S, lookback: 90 })).ads;
  const { rows } = await q(`SELECT c.*, k.ext_id campaign_ext FROM ad_creatives c JOIN ad_campaigns k ON k.id=c.campaign_id WHERE k.ext_id IS NOT NULL`);
  const board = creativeBoard(ads, rows, S); return { board, text: creativeText(board), ads };
}
const weekdayRows = async () => (await q(`WITH s AS (SELECT extract(dow FROM day)::int dow, sum(spend) spend FROM ad_metrics WHERE dim='ad' AND day >= current_date - 90 AND day < current_date GROUP BY 1),
  c AS (SELECT extract(dow FROM ${ATTR_AT})::int dow, count(*) FILTER (WHERE ${FROM_AD_CONFIRMED}) confirmed FROM subscribers WHERE utm_campaign IS NOT NULL AND ${ATTR_AT} >= current_date - 90 AND ${ATTR_AT} < current_date GROUP BY 1)
  SELECT s.dow, s.spend, coalesce(c.confirmed,0) confirmed FROM s LEFT JOIN c USING (dow)`)).rows;
// Meta and Google side by side: cost per confirmed, how many read the manual, buyers and sales per dollar, and the chance each is the better place for the next dollar.
export function channelBoard(ads, S) {
  // Meta lead forms and Meta ads to the signup page are shown as two channels, so you see which brings more confirmed leads per dollar.
  const by = new Map(); for (const a of ads) { const ch = a.platform === 'meta' ? (a.form ? 'meta form' : 'meta page') : a.platform, o = by.get(ch) || { angle: ch, platform: ch, spend: 0, signups: 0, confirmed: 0, downloaded: 0, buyers: 0, revenue: 0 };
    for (const f of ['spend', 'signups', 'confirmed', 'downloaded', 'buyers', 'revenue']) o[f] += num(a[f]); by.set(ch, o); }
  const rows = [...by.values()].filter(r => r.spend > 0).map(r => ({ ...r, cpl: r.confirmed ? r.spend / r.confirmed : Infinity, dl: r.confirmed ? r.downloaded / r.confirmed : 0, roas: r.spend ? r.revenue / r.spend : 0, profit: r.revenue - r.spend }));
  // Leads come first: each confirmed subscriber counts fully, with a small extra for one who reads the manual and for a sale.
  // So a channel with cheap people who never read is a little less favoured, but lead volume decides.
  const fruit = rows.map(r => ({ ...r, confirmed: Math.round(r.confirmed * (0.8 + 0.2 * (r.dl || 0)) + r.buyers) }));
  const odds = new Map(angleOdds(fruit, S.target_cpl).map(r => [r.platform, r.pBest]));
  return rows.map(r => ({ ...r, pBest: odds.get(r.platform) || 0 })).sort((a, b) => b.pBest - a.pBest);
}
export const channelText = rows => rows.length > 1 ? 'Channels side by side (last 30 days, judged on real results):\n' + rows.map(r => `- ${r.platform}: spent ${money(r.spend)}, ${r.confirmed} confirmed${Number.isFinite(r.cpl) ? ` at ${money(r.cpl)}` : ''}, ${Math.round(r.dl * 100)}% downloaded, ${r.buyers} bought${r.revenue ? `, ${money(r.revenue)} in sales` : ''}. ${Math.round(r.pBest * 100)}% chance more money does more good here.`).join('\n') : '';

// Every intraday run: look for problems, fix what is safe to fix, tell the owner about the rest. Problems are stored until they clear.
const sumMetrics = (from, to) => q(`SELECT coalesce(sum(spend),0) spend, coalesce(sum(clicks),0) clicks FROM ad_metrics WHERE dim='ad' AND day BETWEEN $1 AND $2`, [from, to]).then(r => r.rows[0]);
const sumFunnel = (from, to) => q(`SELECT count(*) signups, count(*) FILTER (WHERE ${FROM_AD_CONFIRMED}) confirmed FROM subscribers WHERE utm_campaign IS NOT NULL
  AND lower(coalesce(utm_source,'')) IN ('meta','facebook','fb','instagram','ig','google','youtube','yt','adwords') AND ${ATTR_AT} >= $1::date AND ${ATTR_AT} < $2::date + 1`, [from, to]).then(r => r.rows[0]);
async function checkSite() {
  try { const r = await fetch(SITE + '/blog', { signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'LeadEngine-watch' } }); return { ok: r.status < 500, status: 'error ' + r.status }; }
  catch (e) { return { ok: false, status: e.name === 'TimeoutError' ? 'timed out' : 'no answer' }; }
}
export async function watch(S, ctx, { syncFails = 0, stale = false, site } = {}) {
  const now = new Date(), today = ymd(now), st = await getSettings();
  site = site || await checkSite(); site.fails = site.ok ? 0 : num(st.site_fails) + 1; await setSetting('site_fails', site.fails);
  // Only trusted once this server has reached the page at least once, so a network quirk on the server never pauses your ads.
  if (site.ok && st.site_seen_ok !== '1') await setSetting('site_seen_ok', '1'); site.trusted = site.ok || st.site_seen_ok === '1';
  const [td, tf, r, rf, b, bf] = await Promise.all([sumMetrics(today, today), sumFunnel(today, today), sumMetrics(ymd(addDays(now, -3)), ymd(addDays(now, -1))), sumFunnel(ymd(addDays(now, -3)), ymd(addDays(now, -1))),
    sumMetrics(ymd(addDays(now, -17)), ymd(addDays(now, -4))), sumFunnel(ymd(addDays(now, -17)), ymd(addDays(now, -4)))]);
  const mins = hourIn(now) * 60 + now.getMinutes();
  const { rows: th } = await q(`SELECT e.platform, e.holder_ext ext, sum(m.spend) spend, (SELECT count(*) FROM subscribers s WHERE s.utm_content = ANY(array_agg(e.ext_id)) AND ${ATTR_AT} >= $1::date) signups
    FROM ad_metrics m JOIN ad_entities e ON e.platform=m.platform AND e.kind='ad' AND e.ext_id=m.ad_ext WHERE m.dim='ad' AND m.day=$1 GROUP BY 1,2`, [today]);
  const todayHolders = stale ? [] : th.map(r => { const h = ctx.holders.find(x => x.platform === r.platform && x.ext === r.ext); return h && h.status === 'ACTIVE' ? { platform: r.platform, ext: r.ext, name: h.name, daily_budget: h.daily_budget, kind: h.kind, spend: num(r.spend), signups: num(r.signups) } : null; }).filter(Boolean);
  const found = detect({ ctx: stale ? { ads: [], holders: [] } : ctx, todayHolders, today: { spend: num(td.spend), clicks: num(td.clicks), signups: num(tf.signups), dayFrac: mins / 1440 },
    recent: { spend: num(r.spend), signups: num(rf.signups), confirmed: num(rf.confirmed) }, base: { spend: num(b.spend), signups: num(bf.signups), confirmed: num(bf.confirmed) }, site, syncFails }, S);
  const k = x => `${x.code}|${x.platform || ''}|${x.target || ''}`, open = new Map((await q(`SELECT * FROM ad_anomalies WHERE resolved_at IS NULL`)).rows.map(x => [k(x), x]));
  const fresh = [];
  for (const f of found) {
    const o = open.get(k(f));
    if (o) { await q(`UPDATE ad_anomalies SET last_seen=now(), seen=seen+1, message=$2 WHERE id=$1`, [o.id, f.message]); open.delete(k(f)); }
    else { await q(`INSERT INTO ad_anomalies(code,platform,target,target_name,severity,message,fix) VALUES($1,$2,$3,$4,$5,$6,$7)`, [f.code, f.platform, f.target, f.target_name, f.severity, f.message, f.fix]); fresh.push(f); }
  }
  // Problems that went away are closed. While results cannot be read, ad-level problems are left open (we cannot see them).
  for (const o of open.values()) if (!(stale && o.target)) await q(`UPDATE ad_anomalies SET resolved_at=now() WHERE id=$1`, [o.id]);
  const high = fresh.filter(f => f.severity === 'high');
  if (high.length) alertAdmin('Ads agent: something needs your attention', high.map(f => '- ' + f.message).join('\n') + `\n\n${SITE}/admin/ads/intel`).catch(() => {});

  // Self-correction, always inside the guardrails.
  const props = [];
  if (found.some(f => f.fix === 'pause_all')) for (const h of ctx.holders.filter(h => h.status === 'ACTIVE'))
    props.push({ kind: 'pause', platform: h.platform, target_kind: h.kind, target_ext: h.ext, target_name: h.name, reason: `Your signup page is down (${site.status}). Paused so no money is wasted. It will be offered back to you when the page works again.`, params: { freed: h.daily_budget || 0, site_down: true } });
  for (const f of fresh.filter(f => f.fix === 'cut_half')) { const h = todayHolders.find(x => x.platform === f.platform && x.ext === f.target);
    if (h && h.daily_budget >= 2) props.push({ kind: 'decrease_budget', platform: h.platform, target_kind: h.kind, target_ext: h.ext, target_name: h.name, reason: f.message, params: { from: h.daily_budget, to: round2(h.daily_budget / 2), hard: true } }); }
  for (const f of fresh.filter(f => f.fix === 'refresh')) { const a = ctx.ads.find(x => x.platform === f.platform && x.ext === f.target);
    if (a) props.push({ kind: 'refresh_creative', platform: a.platform, target_kind: 'ad', target_ext: a.ext, target_name: a.name, reason: f.message, params: { campaign_ext: a.campaign_ext } }); }
  let saved = [];
  if (props.length) {
    const { accepted } = guard(props, ctx, S, await loadState(today));
    for (const p of accepted) saved.push(await saveAction({ ...p, auto: p.kind === 'pause' || p.kind === 'decrease_budget' }));
    for (const a of saved.filter(x => x.auto)) await executeAction(a.id);
    await notifyAuto(saved);
    const done = new Set((await q(`SELECT id FROM ad_actions WHERE id = ANY($1) AND status='executed'`, [saved.map(a => a.id)])).rows.map(r => r.id));
    const paused = saved.filter(a => a.kind === 'pause' && done.has(a.id)).map(a => ({ platform: a.platform, kind: a.target_kind, ext: a.target_ext, name: a.target_name }));
    if (paused.length) await setSetting('site_paused', JSON.stringify([...JSON.parse(st.site_paused || '[]'), ...paused]));
  }
  if (site.ok && st.site_paused && st.site_paused !== '[]') { // the page is back: offer to restart what the watchman paused
    for (const h of JSON.parse(st.site_paused)) await requestAction({ platform: h.platform, kind: 'enable', target_kind: h.kind, target_ext: h.ext, target_name: h.name, reason: 'Your signup page is working again. This was paused automatically while it was down. Approve to start it again.' });
    await setSetting('site_paused', '[]');
  }
  return { found, fresh, saved: saved.length };
}

// The facts given to the analyst: the current account in compact form, with the ids it may act on.
export async function analystData(S, ctx) {
  const st = await getSettings(), cpl = x => (x.confirmed ? money(x.spend / x.confirmed) : 'none');
  const [an, pend] = await Promise.all([q(`SELECT severity, message FROM ad_anomalies WHERE resolved_at IS NULL ORDER BY id DESC LIMIT 10`), q(`SELECT kind, target_name, reason FROM ad_actions WHERE status='proposed' ORDER BY id DESC LIMIT 10`)]);
  const H = ctx.holders.map(h => `- ${h.platform} ${h.kind} ext=${h.ext} "${h.name}" ${h.status}, budget ${money(h.daily_budget)}/day, countries ${h.countries.join('/') || '?'}, spent ${money(h.spend)}, ${h.signups} signups, ${h.confirmed} confirmed (${cpl(h)} each), ${h.downloaded} downloaded`);
  const A = [...ctx.ads].sort((a, b) => b.spend - a.spend).slice(0, 20).map(a => `- ${a.platform} ad ext=${a.ext} "${a.name}" ${a.status}, in ${a.holder_ext}, campaign ${a.campaign_ext}, spent ${money(a.spend)}, ${a.confirmed} confirmed (${cpl(a)}), click rate ${(a.ctr * 100).toFixed(2)}% (before ${(a.prev_ctr * 100).toFixed(2)}%), frequency ${a.frequency.toFixed(1)}`);
  return [`Settings: ${S.mode === 'live' ? 'LIVE' : 'DRY RUN'}, daily cap ${money(S.daily_cap)}, target ${money(S.target_cpl)} per confirmed subscriber, target ${money(S.target_cpa)} per sale, budgets running ${money(ctx.totals.active_budget)}/day, spent today ${money(ctx.totals.today_spend)}. Window ${ctx.window.from} to ${ctx.window.to} (today left out).`,
    `Budget holders (ad sets or campaigns):\n${H.join('\n') || 'none'}`, `Ads (top 20 by spend):\n${A.join('\n') || 'none'}`,
    `Open problems:\n${an.rows.map(x => `- [${x.severity}] ${x.message}`).join('\n') || 'none'}`, `Changes waiting for approval:\n${pend.rows.map(x => `- ${x.kind} "${x.target_name}": ${x.reason}`).join('\n') || 'none'}`,
    st.intel_text || ''].filter(Boolean).join('\n\n');
}
// Turns the analyst's suggestions into normal proposals: real targets only, numbers checked, guardrails applied, and always waiting for approval.
export function sanitizeSuggestion(a, ctx) {
  if (!a || !brain.ASK_KINDS.includes(a.kind)) return null;
  const h = ctx.holders.find(x => x.ext === String(a.target_ext) && (!a.platform || x.platform === a.platform)), ad = ctx.ads.find(x => x.ext === String(a.target_ext) && (!a.platform || x.platform === a.platform));
  const base = t => ({ kind: a.kind, platform: t.platform, target_kind: t.kind || 'ad', target_ext: t.ext, target_name: t.name, countries: t.countries || [], reason: String(a.reason || '').slice(0, 400) });
  if (a.kind === 'increase_budget' || a.kind === 'decrease_budget') {
    if (!h) return null; const from = h.daily_budget, to = round2(num(a.params?.to));
    if (!(to >= 1) || (a.kind === 'increase_budget' ? to <= from : to >= from)) return null;
    return { ...base(h), params: { from, to } };
  }
  if (a.kind === 'set_bid') { if (!h || h.platform !== 'meta') return null; const bid = round2(num(a.params?.bid)); return bid < 0 ? null : { ...base(h), params: { bid } }; }
  if (a.kind === 'refresh_creative') return ad ? { ...base(ad), target_kind: 'ad', params: { campaign_ext: ad.campaign_ext } } : null;
  const t = h || ad; return t ? { ...base(t), target_kind: h ? h.kind : 'ad', params: a.kind === 'pause' ? { freed: h?.daily_budget || 0 } : {} } : null;
}
export async function ask(question) {
  const S = typed(await getSettings()), ctx = await buildContext(S), r = await brain.askAgent({ question, data: await analystData(S, ctx) });
  const { accepted, dropped } = guard(r.actions.map(a => sanitizeSuggestion(a, ctx)).filter(Boolean), ctx, S, await loadState(ymd(new Date())));
  accepted.forEach(p => { p.auto = false; }); await withForecasts(accepted, ctx, S);
  const ids = []; for (const p of accepted) ids.push((await saveAction({ ...p, auto: false, reason: 'Suggested in Ask the agent: ' + p.reason })).id);
  const { rows: [c] } = await q(`INSERT INTO ad_chats(question,answer,actions,lessons) VALUES($1,$2,$3,$4) RETURNING id`, [String(question).slice(0, 2000), r.answer, JSON.stringify(accepted.map((p, i) => ({ ...p, id: ids[i] }))), JSON.stringify(r.lessons)]);
  return { ...r, proposed: accepted, dropped, chat: c.id };
}
