// A view-only ads report for Kevin's helper: campaigns, ads, settings and results, nothing personal and no buttons.
// Opened at /ads-report/<key>. Only the key's SHA-256 hash is stored here. Switch it off in Admin > Ads agent > Settings (report_view = 0).
import crypto from 'node:crypto';
import { q } from '../db.js';
import { scorecardStats } from '../scorecard.js';
import { leadInsights, leadsTable, mins, TAP_NAMES } from '../lead-insights.js';
import { SESv2Client, GetAccountCommand } from '@aws-sdk/client-sesv2';

// Amazon SES readiness, without showing any key: are the keys there, and does Amazon accept them? Checked at most every 10 minutes.
let sesCache = { t: 0, v: null };
async function sesStatus(e = process.env) {
  const keys = !!(e.AWS_ACCESS_KEY_ID && e.AWS_SECRET_ACCESS_KEY && e.AWS_REGION);
  const base = { keys_saved: keys, region: e.AWS_REGION || '', bounce_channel_set: !!e.SNS_TOPIC_ARN, sending_now_with: e.EMAIL_PROVIDER || 'default' };
  if (!keys) return { ...base, amazon_check: 'no keys yet' };
  if (Date.now() - sesCache.t < 600000 && sesCache.v) return { ...base, ...sesCache.v };
  let v;
  try {
    const a = await new SESv2Client({ region: e.AWS_REGION }).send(new GetAccountCommand({}));
    v = { amazon_check: 'key works', out_of_sandbox: !!a.ProductionAccessEnabled, sending_enabled: !!a.SendingEnabled, daily_limit: a.SendQuota?.Max24HourSend ?? null, per_second: a.SendQuota?.MaxSendRate ?? null, sent_last_24h: a.SendQuota?.SentLast24Hours ?? null };
  } catch (err) { v = { amazon_check: 'failed: ' + String(err.name || err.message).slice(0, 80) }; }
  sesCache = { t: Date.now(), v }; return { ...base, ...v };
}
const HASHES = ['f82ce2d318e5f25a006d8788bed35a4bbd07b840c0be5b37fe5d9c6f32c8f009', ...String(process.env.REPORT_KEY_HASH || '').split(',').map(s => s.trim()).filter(Boolean)];
const sha = s => crypto.createHash('sha256').update(String(s)).digest();
export function keyOk(key) {
  if (!/^[0-9a-f]{32,128}$/i.test(key || '')) return false; const h = sha(key);
  return HASHES.some(x => /^[0-9a-f]{64}$/.test(x) && crypto.timingSafeEqual(h, Buffer.from(x, 'hex')));
}
const pic = u => { const m = /\/static\/ads\/([^/]+)\.png$/.exec(u || ''); return m ? m[1] : u ? 'other picture' : 'text card'; };
export async function gather() {
  const set = Object.fromEntries((await q(`SELECT key, value FROM ad_settings WHERE key = ANY($1)`, [['mode', 'paused', 'daily_cap', 'target_cpl', 'target_cpa', 'shift_ceiling', 'target_cpl_country', 'advantage_audience', 'auto_scale', 'leadform_id', 'imports_on', 'imports_daily', 'send_daily', 'account_info', 'heartbeat', 'fx_rates', 'fx_error', 'last_sync', 'sync_fail_streak']])).rows.map(r => [r.key, r.key === 'leadform_id' ? (r.value ? 'set' : '') : r.value]));
  const camps = (await q(`SELECT * FROM ad_campaigns ORDER BY id DESC LIMIT 20`)).rows, crs = (await q(`SELECT * FROM ad_creatives WHERE campaign_id = ANY($1) ORDER BY id`, [camps.map(c => c.id)])).rows;
  const spend = (await q(`SELECT campaign_ext, sum(spend) spend, sum(impressions) imp, sum(clicks) clicks, sum(platform_leads) leads FROM ad_metrics WHERE dim='ad' AND day > current_date - 14 GROUP BY 1`).catch(() => ({ rows: [] }))).rows;
  const byAd = (await q(`SELECT ad_ext, sum(spend)::float spend, sum(impressions)::int imp, sum(clicks)::int clicks FROM ad_metrics WHERE dim='ad' AND day > current_date - 14 GROUP BY 1`).catch(() => ({ rows: [] }))).rows;
  const sAd = (await q(`SELECT utm_content ad, count(*)::int signups, count(confirmed_at)::int confirmed, count(*) FILTER (WHERE capi_sent_at > '2001-01-01')::int reported FROM subscribers WHERE created_at > now() - interval '14 days' AND utm_content ~ '^[0-9]+$' GROUP BY 1`).catch(() => ({ rows: [] }))).rows;
  const adNums = ext => { const m = byAd.find(r => r.ad_ext === ext), t = sAd.find(r => r.ad === ext); return ext ? { spend: m?.spend || 0, impressions: m?.imp || 0, clicks: m?.clicks || 0, signups: t?.signups || 0, confirmed: t?.confirmed || 0, reported_pastors: t?.reported || 0 } : null; };
  const campaigns = camps.map(c => ({ id: c.id, name: c.name, platform: c.platform, goal: c.goal, status: c.status, on_meta: !!c.ext_id, countries: c.countries, daily_budget: +c.daily_budget, created: c.created_at,
    destination: c.plan?.destination, advantage_audience: c.plan?.advantage_audience, advantage_placements: !!c.plan?.advantage_placements,
    adsets: (c.plan?.adsets || []).map(a => ({ name: a.name, countries: a.countries, daily_budget: a.daily_budget, age_min: a.age_min, age_max: a.age_max, interests: a.interests, audiences: (a.audience_ids || []).length })),
    last_14_days: spend.find(s => s.campaign_ext === c.ext_id) || null,
    ads: crs.filter(x => x.campaign_id === c.id).map(x => ({ id: x.id, angle: x.angle, status: x.status, on_meta: !!x.ext_id, headline: x.headline, description: x.description, button: x.cta,
      text_start: String(x.primary_text || '').slice(0, 90), text_length: String(x.primary_text || '').length, picture: pic(x.image_url), tall_picture: x.story_image_url ? pic(x.story_image_url) : null,
      checks: (x.policy_flags || []).map(f => `${f.level}: ${f.msg}`), last_14_days: adNums(x.ext_id) })) }));
  const actions = (await q(`SELECT created_at, kind, target_name, status, left(coalesce(result,''),160) result FROM ad_actions ORDER BY id DESC LIMIT 15`)).rows;
  const s = (await q(`SELECT count(*) FILTER (WHERE created_at > now() - interval '1 day') last_day, count(*) FILTER (WHERE created_at > now() - interval '7 days') week,
    count(*) FILTER (WHERE confirmed_at > now() - interval '7 days') confirmed_week, count(*) FILTER (WHERE created_at > now() - interval '7 days' AND (fbclid IS NOT NULL OR fbc IS NOT NULL OR lower(coalesce(utm_source,'')) IN ('meta','facebook','fb','instagram','ig'))) from_meta_week,
    count(*) FILTER (WHERE confirmed_at > now() - interval '7 days' AND (fbclid IS NOT NULL OR fbc IS NOT NULL OR lower(coalesce(utm_source,'')) IN ('meta','facebook','fb','instagram','ig'))) from_meta_confirmed_week,
    count(*) FILTER (WHERE confirmed_at > now() - interval '7 days' AND capi_sent_at > '2001-01-01') reported_to_meta_week,
    count(*) FILTER (WHERE confirmed_at > now() - interval '7 days' AND audience = 'worker') workers_confirmed_week,
    count(*) FILTER (WHERE confirmed_at > now() - interval '7 days' AND coalesce(audience,'pastor') <> 'worker') pastors_confirmed_week,
    count(*) FILTER (WHERE confirmed_at > now() - interval '7 days' AND confirmed_by = 'code') confirmed_by_code_week, count(*) FILTER (WHERE confirmed_at > now() - interval '7 days' AND confirmed_by = 'link') confirmed_by_link_week
    FROM subscribers WHERE coalesce(source,'') <> 'import'`)).rows[0];
  const updates = (await q(`SELECT name, at FROM app_flags ORDER BY at DESC LIMIT 8`)).rows;
  const email = await emailHealth();
  // Launch readiness: yes/no only, never the values.
  const has = k => !!String(process.env[k] || '').trim();
  const meta_setup = Object.fromEntries(['META_ACCESS_TOKEN', 'META_AD_ACCOUNT_ID', 'META_PAGE_ID', 'META_PIXEL_ID', 'META_IG_USER_ID', 'META_PAGE_TOKEN', 'ANTHROPIC_API_KEY'].map(k => [k, has(k)]));
  meta_setup.META_TEST_EVENT_CODE_on = has('META_TEST_EVENT_CODE');
  meta_setup.synced = (await q(`SELECT count(*)::int n, max(updated_at) last FROM ad_entities WHERE platform='meta'`)).rows[0];
  // Church Structure Scorecard use: counts, weakest roots, and the latest Pastors by name (no emails here; Admin > Scorecards has them).
  const sc = await scorecardStats(q, { limit: 20 }).catch(() => null);
  const scorecards = sc && { ...sc, list: sc.list.map(x => ({ name: x.name, role: x.role, score: x.total, band: x.band, weakest_root: x.top_root, leaders_answered: x.leaders, taken: x.created_at, times: x.times })) };
  // Every signup attempt in the last 24 hours and what happened (emails masked), to explain any "I got nothing".
  const attempts = await q(`SELECT outcome, count(*)::int n FROM signup_log WHERE at > now() - interval '24 hours' GROUP BY 1 ORDER BY 2 DESC`).then(r => r.rows).catch(() => []);
  const recent_attempts = await q(`SELECT at, outcome, email_mask, detail FROM signup_log ORDER BY id DESC LIMIT 25`).then(r => r.rows).catch(() => []);
  const leads = await leadsTable().catch(err => ({ error: String(err.message).slice(0, 160) }));
  // Paystack readiness: yes/no and live or test only, never the key. Paystack is asked once (a list of one transaction) to prove the key works.
  const pk = String(process.env.PAYSTACK_SECRET || '').trim();
  const paystack = { key_set: !!pk, mode: /^sk_live_/.test(pk) ? 'live' : /^sk_test_/.test(pk) ? 'test' : pk ? 'unknown' : null, key_works: null,
    on_sale: await q(`SELECT count(*) FILTER (WHERE active AND price_ngn IS NOT NULL)::int n, count(*)::int total FROM products`).then(r => r.rows[0]).catch(() => null) };
  if (pk) try { const r = await fetch((process.env.PAYSTACK_API || 'https://api.paystack.co') + '/transaction?perPage=1', { headers: { Authorization: 'Bearer ' + pk }, signal: AbortSignal.timeout(8000) }); paystack.key_works = r.ok; if (!r.ok) paystack.status = r.status; } catch (e) { paystack.key_works = false; paystack.status = String(e.message).slice(0, 80); }
  const lead_behaviour = await leadInsights(7).catch(err => ({ error: String(err.message).slice(0, 160) }));
  // What became of each Facebook form lead: added, already on the list, skipped (and why), and how many confirmed.
  const lead_forms = await import('./leadforms.js').then(m => m.formStats(7)).catch(e => ({ error: e.message }));
  // Form leads by day and by ad, with Meta's own count beside them.
  const lead_forms_daily = (await q(`SELECT to_char(l.received_at AT TIME ZONE 'Africa/Lagos','YYYY-MM-DD') day, coalesce(l.outcome,'waiting') outcome, l.ad_id, count(*)::int n,
      count(s.confirmed_at)::int confirmed, count(s.downloaded_at)::int downloaded, string_agg(DISTINCT coalesce(s.role,''), ', ') roles
    FROM meta_leads l LEFT JOIN subscribers s ON s.id=l.subscriber_id WHERE l.received_at > now() - interval '7 days' GROUP BY 1,2,3 ORDER BY 1 DESC, 4 DESC`).catch(() => ({ rows: [] }))).rows;
  return { at: new Date().toISOString(), leads, lead_behaviour, signup_attempts_24h: attempts, recent_attempts, settings: set, signups: Object.fromEntries(Object.entries(s).map(([k, v]) => [k, +v])), campaigns, recent_actions: actions, recent_updates: updates, email, scorecards, meta_setup, paystack, lead_forms, lead_forms_daily };
}
// Email delivery, counts only. Error texts have email addresses removed.
const noMail = t => String(t || '').replace(/[^\s<>"'()]+@[^\s<>"'()]+/g, '[email]').slice(0, 160);
async function emailHealth() {
  const queue = (await q(`SELECT coalesce(kind,'other') kind, status, count(*)::int n FROM email_queue WHERE coalesce(sent_at, scheduled_at) > now() - interval '7 days' GROUP BY 1,2 ORDER BY 1,2`)).rows;
  const errors = (await q(`SELECT coalesce(kind,'other') kind, error, count(*)::int n, max(coalesce(sent_at, scheduled_at)) last FROM email_queue
    WHERE error IS NOT NULL AND error <> '' AND coalesce(sent_at, scheduled_at) > now() - interval '7 days' GROUP BY 1,2 ORDER BY 3 DESC LIMIT 8`)).rows.map(r => ({ ...r, error: noMail(r.error) }));
  const confirm = (await q(`SELECT count(*) FILTER (WHERE status='sent')::int sent, count(*) FILTER (WHERE status='failed')::int failed,
    count(*) FILTER (WHERE status NOT IN ('sent','failed','skipped'))::int waiting, min(scheduled_at) FILTER (WHERE status NOT IN ('sent','failed','skipped')) oldest_waiting,
    max(sent_at) last_sent FROM email_queue WHERE kind='confirm' AND scheduled_at > now() - interval '7 days'`)).rows[0];
  const people = (await q(`SELECT to_char(created_at AT TIME ZONE 'Africa/Lagos', 'YYYY-MM-DD') signup_day, coalesce(source,'') source, status, count(*)::int n, count(confirmed_at)::int confirmed
    FROM subscribers WHERE created_at > now() - interval '7 days' AND coalesce(source,'') <> 'import' GROUP BY 1,2,3 ORDER BY 1 DESC, 2, 3`)).rows;
  const stopped = (await q(`SELECT coalesce(suppressed_reason,'') reason, count(*)::int n FROM subscribers WHERE status='suppressed' AND suppressed_at > now() - interval '30 days' GROUP BY 1`)).rows;
  const last = (await q(`SELECT max(sent_at) last_sent_any FROM email_queue WHERE status='sent'`)).rows[0];
  // Follow-ups for new leads only (uploaded leads left out): sent today, overdue, and what is coming next, by Lagos day.
  const nl = `JOIN subscribers s ON s.id=e.subscriber_id WHERE coalesce(s.source,'') <> 'import'`;
  const followups = {
    sent_today: (await q(`SELECT e.kind, count(*)::int n FROM email_queue e ${nl} AND e.status='sent' AND (e.sent_at AT TIME ZONE 'Africa/Lagos')::date = (now() AT TIME ZONE 'Africa/Lagos')::date GROUP BY 1 ORDER BY 1`)).rows,
    overdue: (await q(`SELECT e.kind, count(*)::int n, min(e.scheduled_at) oldest FROM email_queue e ${nl} AND e.status IN ('queued','sending') AND e.scheduled_at < now() - interval '30 minutes' GROUP BY 1 ORDER BY 1`)).rows,
    coming: (await q(`SELECT to_char(e.scheduled_at AT TIME ZONE 'Africa/Lagos','YYYY-MM-DD') on_day, e.kind, count(*)::int n, to_char(min(e.scheduled_at) AT TIME ZONE 'Africa/Lagos','HH24:MI') first_at
      FROM email_queue e ${nl} AND e.status='queued' AND e.scheduled_at >= now() - interval '30 minutes' GROUP BY 1,2 ORDER BY 1,2 LIMIT 20`)).rows,
  };
  // Pastors and Church workers get different follow-ups (welcome.js, roles.js): check each group is getting its own, on time.
  followups.by_audience = (await q(`SELECT CASE WHEN s.audience='worker' THEN 'Church workers' ELSE 'Pastors and leaders' END who,
      count(DISTINCT s.id)::int people,
      count(DISTINCT s.id) FILTER (WHERE e.kind='welcome' AND e.status='sent')::int got_book,
      count(*) FILTER (WHERE e.kind='drip' AND e.status='sent')::int followups_sent,
      count(DISTINCT s.id) FILTER (WHERE e.kind='drip' AND e.status='sent')::int people_with_a_followup,
      count(*) FILTER (WHERE e.kind='drip' AND e.status='queued')::int still_to_come,
      count(*) FILTER (WHERE e.kind='drip' AND e.status IN ('queued','sending') AND e.scheduled_at < now() - interval '30 minutes')::int overdue,
      count(*) FILTER (WHERE e.kind='drip' AND e.status='failed')::int failed,
      count(*) FILTER (WHERE e.kind='drip' AND st.audience IS NOT NULL AND st.audience <> CASE WHEN s.audience='worker' THEN 'worker' ELSE 'pastor' END)::int wrong_series,
      max(e.sent_at) FILTER (WHERE e.kind='drip' AND e.status='sent') last_followup_at
    FROM subscribers s LEFT JOIN email_queue e ON e.subscriber_id=s.id LEFT JOIN sequence_steps st ON st.id=e.step_id
    WHERE s.status='subscribed' AND s.confirmed_at IS NOT NULL AND coalesce(s.source,'') <> 'import' GROUP BY 1 ORDER BY 1`)).rows;
  // Uploaded leads who asked for the book themselves and became new leads (welcome.js), and whether the book went out.
  const adopted = (await q(`SELECT s.name, s.email, s.source, s.role, s.adopted_at, (SELECT e.status FROM email_queue e WHERE e.subscriber_id=s.id AND e.kind='welcome' ORDER BY e.id DESC LIMIT 1) book_email
    FROM subscribers s WHERE s.adopted_at > now() - interval '30 days' ORDER BY s.adopted_at DESC LIMIT 100`)).rows;
  return { provider: process.env.EMAIL_PROVIDER || 'default', confirm, queue_7_days: queue, errors_7_days: errors, signups_7_days: people, stopped_30_days: stopped, uploaded_leads_now_new: adopted, new_lead_followups: followups, amazon_ses: await sesStatus(), ...last };
}
const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function leadsHtml(T) {
  if (!T || T.error) return `<h2>Leads</h2><p>Could not be worked out${T ? ': ' + e(T.error) : ''}</p>`;
  const K = ['today', 'yesterday', 'd7', 'd30'], naira = v => (v == null ? '-' : '₦' + Number(v).toLocaleString('en-US'));
  const tr = (label, f, bold) => `<tr${bold ? ' style="font-weight:700"' : ''}><td>${e(label)}</td>${K.map(k => `<td style="white-space:nowrap">${e(f(T[k]))}</td>`).join('')}</tr>`;
  const sub = t => `<tr><td colspan=5 style="background:#f3f6fa;font-weight:700">${e(t)}</td></tr>`;
  return `<h2>Leads</h2><div style="overflow-x:auto"><table style="font-size:14px"><tr><th></th><th>Today</th><th>Yester&shy;day</th><th>7 days</th><th>30 days</th></tr>
${sub('Signups')}${tr('Landing page', x => x.landing)}${tr('FB forms', x => x.forms)}${tr('Uploaded list*', x => x.uploaded)}${tr('Everyone', x => x.everyone, 1)}
${sub('Confirmed')}${tr('Landing page', x => x.landing_c)}${tr('FB forms', x => x.forms_c)}${tr('Uploaded list*', x => x.uploaded_c)}${tr('Everyone', x => x.everyone_c, 1)}
${tr('Confirm rate', x => (x.rate == null ? '-' : x.rate + '%'))}${tr('Pastors', x => x.pastors_c)}${tr('Church Workers', x => x.workers_c)}
${sub('Ads')}${tr('Spend', x => naira(x.spend))}${tr('Per confirmed', x => naira(x.per_confirmed), 1)}</table></div>
<p><small>*People from your uploaded list who asked for the book themselves. Days are Lagos time. Today is so far. Confirmed means people who signed up in that period and have confirmed, so today's and yesterday's numbers still grow as people confirm.</small></p>`;
}
function behaviour(L) {
  if (!L) return ''; if (L.error) return `<h2>Lead behaviour</h2><p>Could not be worked out: ${e(L.error)}</p>`;
  const row = (k, v) => `<tr><td>${e(k)}</td><td>${e(v)}</td></tr>`, pc = (a, b) => (b ? Math.round(100 * a / b) + '%' : '-');
  const grp = (t, rows) => `<h3>${e(t)}</h3><table><tr><th></th><th>Signups</th><th>Confirm rate*</th><th>Half confirmed within</th></tr>${rows.map(r => `<tr><td>${e(r.k)}</td><td>${r.signups}</td><td>${r.confirm_rate == null ? '-' : r.confirm_rate + '%'}</td><td>${mins(r.median_min)}</td></tr>`).join('')}</table>`;
  const t = L.timing, R = L.reminders;
  return `<div id=lb><h2>Lead behaviour (last ${L.days} days, new leads from the signup page)</h2>
<div style="overflow-x:auto"><table style="font-size:13px;white-space:nowrap"><tr><th>Day</th><th>Signups</th><th>Confirmed</th><th>Before reminder</th><th>After 3h</th><th>After 20h</th><th>Not yet</th><th>Half within</th><th>Spend</th><th>Per confirmed</th></tr>
${L.daily.map(r => `<tr><td>${e(r.on_day)}</td><td>${r.signups}</td><td>${r.confirmed} (${r.confirm_rate}%)</td><td>${r.before_reminder}</td><td>${r.after_3h_reminder}</td><td>${r.after_20h_reminder}</td><td>${r.not_yet}</td><td>${mins(r.median_min)}</td><td>${r.spend == null ? '-' : '₦' + r.spend}</td><td>${r.cost_per_confirmed == null ? '-' : '₦' + r.cost_per_confirmed}</td></tr>`).join('')}</table></div>
<h3>Reminders</h3><table>${row('3-hour reminder', `sent to ${R.got_3h}, ${R.confirmed_after_3h} confirmed after it (${R.rate_3h ?? '-'}%)`)}${row('20-hour reminder', `sent to ${R.got_20h}, ${R.confirmed_after_20h} confirmed after it (${R.rate_20h ?? '-'}%)`)}</table>
<h3>How long confirming takes</h3><table>${row('Half confirmed within', mins(t.median_min))}${row('A quarter within', mins(t.quarter_within_min))}${row('Three quarters within', mins(t.three_quarters_within_min))}
${row('Under 5 minutes', t.under_5_min)}${row('5 to 30 minutes', t.min_5_to_30)}${row('30 minutes to 3 hours', t.min_30_to_3h)}${row('3 to 20 hours', t.h3_to_20h)}${row('Over 20 hours', t.over_20h)}</table>
<h3>The book</h3><table>${row('Confirmed', L.book.confirmed)}${row('Downloaded the book', `${L.book.downloaded} (${pc(L.book.downloaded, L.book.confirmed)})`)}${row('Half downloaded within', mins(L.book.median_min_after_confirm) + ' of confirming')}
${row('People who clicked a link in a later email', `${L.follow_up_clicks.people} (${L.follow_up_clicks.clicks} clicks)`)}${row('Bounced / marked spam / unsubscribed', `${L.lost.bounced} / ${L.lost.marked_spam} / ${L.lost.unsubscribed}`)}</table>
${grp('By inbox', L.by_inbox)}${grp('By where they saw the page', L.by_app)}${grp('By phone', L.by_phone)}${grp('By time of signup (Lagos)', L.by_signup_time)}${grp('By role', L.by_role)}${grp('By sender', L.by_sender)}
<p><small>*Confirm rate counts only signups at least 24 hours old, so every group has had both reminders.</small></p>
<h3>On the Check your email page</h3>${L.check_email_page && L.check_email_page.taps.length ? `<table><tr><th></th><th>People</th><th>Of them confirmed</th></tr>${L.check_email_page.taps.map(x => `<tr><td>${e(TAP_NAMES[x.what] || x.what)}</td><td>${x.people}</td><td>${x.confirmed} (${pc(x.confirmed, x.people)})</td></tr>`).join('')}</table>` : '<p><small>No taps counted yet.</small></p>'}
${L.check_email_page ? `<p><small>Addresses corrected with "Fix it": ${L.check_email_page.emails_fixed}</small></p>` : ''}
<h3>On the form</h3><table>${L.form.map(x => row(x.outcome, x.n)).join('')}</table>${L.form_messages.length ? `<table>${L.form_messages.map(x => row(x.message, x.n)).join('')}</table>` : ''}
<p><small>${e(L.not_measurable)}</small></p></div>`;
}
export function html(d) {
  const row = (k, v) => `<tr><td>${e(k)}</td><td>${e(v)}</td></tr>`;
  return `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><meta name=robots content=noindex><title>Ads report (view only)</title>
<style>body{font:15px/1.45 Arial,sans-serif;margin:16px;color:#222;max-width:760px}h1{font-size:20px}h2{font-size:17px;margin-top:26px}table{border-collapse:collapse;width:100%;margin:6px 0}td,th{border-bottom:1px solid #ddd;padding:6px 4px;text-align:left;vertical-align:top}.ad{border:1px solid #ddd;border-radius:8px;padding:10px;margin:8px 0}small{color:#666}</style>
<h1>Ads report (view only)</h1><p><small>${e(d.at)}. Nothing can be changed from this page.</small></p>
<h2>Settings</h2><table>${Object.entries(d.settings).map(([k, v]) => row(k, v)).join('')}</table>
${leadsHtml(d.leads)}
${d.campaigns.map(c => `<h2>${e(c.name)}</h2><table>${row('Status', c.status + (c.on_meta ? ' (on Meta)' : ' (not on Meta yet)'))}${row('Goal', `${c.goal}, ${c.destination === 'form' ? 'instant form' : 'signup page'}`)}${row('Daily budget', '₦' + c.daily_budget)}
${c.adsets.map(a => row('Ad set ' + a.name, `${(a.countries || []).join(', ')}, age ${a.age_min} to ${a.age_max}, ₦${a.daily_budget} a day`)).join('')}${c.last_14_days ? row('Last 14 days', `₦${Math.round(c.last_14_days.spend)} spent, ${c.last_14_days.imp} views, ${c.last_14_days.clicks} clicks`) : ''}</table>
${c.ads.map(x => `<div class=ad><b>${e(x.angle)}</b> <small>(${e(x.status)})</small><br>${e(x.headline)}<br><small>Picture: ${e(x.picture)}${x.tall_picture ? ', tall: ' + e(x.tall_picture) : ''}. Text: ${x.text_length} letters.</small>${x.checks.map(f => `<br><small>${e(f)}</small>`).join('')}</div>`).join('')}`).join('')}
<h2>Email delivery (last 7 days)</h2><table>${row('Sender', d.email.provider)}${row('Confirmation emails sent', d.email.confirm.sent)}${row('Confirmation emails failed', d.email.confirm.failed)}${row('Confirmation emails still waiting', d.email.confirm.waiting)}${row('Last email of any kind sent', d.email.last_sent_any || 'never')}</table>
${d.email.new_lead_followups ? `<h2>Follow-up emails to new leads</h2><table>${row('Sent today', d.email.new_lead_followups.sent_today.map(r => `${r.kind} ${r.n}`).join(', ') || 'none yet')}${row('Overdue', d.email.new_lead_followups.overdue.map(r => `${r.kind} ${r.n}`).join(', ') || 'none')}${d.email.new_lead_followups.coming.map(r => row(`${r.on_day} from ${r.first_at}`, `${r.kind} ${r.n}`)).join('')}</table>` : ''}
${(d.email.new_lead_followups?.by_audience || []).length ? `<h2>Follow-ups by group</h2><table>${d.email.new_lead_followups.by_audience.map(a => row(a.who, `${a.people} people, ${a.got_book} got the book, ${a.followups_sent} follow-ups sent (${a.people_with_a_followup} people), ${a.still_to_come} to come, ${a.overdue} overdue, ${a.failed} failed${a.wrong_series ? `, ${a.wrong_series} from the wrong series` : ''}`)).join('')}</table>` : ''}
${d.email.errors_7_days.length ? `<table>${d.email.errors_7_days.map(r => row(`${r.kind} (${r.n})`, r.error)).join('')}</table>` : '<p><small>No errors.</small></p>'}
${d.scorecards ? `<h2>Church Structure Scorecard</h2><table>${row('Pastors who took it', `${d.scorecards.pastors} (${d.scorecards.pastors_week} in the last 7 days)`)}${row('Leaders who answered for their Pastor', `${d.scorecards.leaders} (${d.scorecards.leaders_week} in the last 7 days)`)}${row('Public page, not named', `${d.scorecards.public} (${d.scorecards.public_week} in the last 7 days)`)}${row('Average Pastor score', d.scorecards.avg_score == null ? 'none yet' : d.scorecards.avg_score + ' / 46')}${d.scorecards.weakest_roots.map(x => row('Weakest root: ' + x.root, x.n)).join('')}</table>${d.scorecards.list.length ? `<table>${d.scorecards.list.map(x => row(new Date(x.taken).toISOString().slice(0, 10) + ' ' + (x.name || ''), `${x.score} / 46, ${x.band}. Weakest: ${x.weakest_root || 'none'}. Leaders answered: ${x.leaders_answered}`)).join('')}</table>` : ''}` : ''}
${behaviour(d.lead_behaviour)}
<h2>Signup attempts (last 24 hours)</h2><table>${(d.signup_attempts_24h || []).map(x => row(x.outcome, x.n)).join('') || row('None yet', '')}</table>
<table>${(d.recent_attempts || []).map(x => row(new Date(x.at).toISOString().slice(0, 16).replace('T', ' ') + ' ' + (x.email_mask || ''), x.outcome + (x.detail ? ': ' + x.detail : ''))).join('')}</table>
<h2>Recent agent actions</h2><table>${d.recent_actions.map(a => row(new Date(a.created_at).toISOString().slice(0, 16).replace('T', ' '), `${a.kind} ${a.target_name || ''}: ${a.status}`)).join('')}</table>`;
}
export function mount(app) {
  app.get('/ads-report/:key', async (req, res) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' });
    const off = (await q(`SELECT value FROM ad_settings WHERE key='report_view'`)).rows[0]?.value === '0';
    if (off || !keyOk(req.params.key)) return res.status(404).send('Not found');
    const d = await gather();
    if (req.query.meta) { // live, read-only look at Meta: which identity the ads use, and spend per platform
      const { adIdentities } = await import('./meta.js');
      d.meta_identity = {};
      for (const c of (await q(`SELECT name, ext_id FROM ad_campaigns WHERE platform='meta' AND ext_id IS NOT NULL ORDER BY id DESC LIMIT 3`)).rows)
        d.meta_identity[c.name] = await Promise.race([adIdentities(c.ext_id), new Promise(r => setTimeout(() => r({ error: 'Meta took too long' }), 15000))]).catch(e => ({ error: String(e.message).replace(/[^\s@]+@[^\s@]+/g, '[email]') }));
      d.placement_spend = (await q(`SELECT key, sum(spend)::float spend, sum(impressions)::int imp FROM ad_metrics WHERE dim='placement' AND day > current_date - 14 GROUP BY 1`)).rows;
    }
    req.query.json ? res.json(d) : res.type('html').send(html(d));
  });
}
