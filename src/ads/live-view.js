// A live page for Kevin: today's numbers, the Leads table, each ad today, the latest signups and email sending.
// Opened at /live/<report key>. It refreshes itself every 30 seconds. Names are shown in full, never an email address.
import { q } from '../db.js';
import { keyOk, leadsHtml } from './report-view.js';
import { leadsTable } from '../lead-insights.js';
import { tidyName } from '../util.js';

const TZ = () => process.env.TIMEZONE || 'Africa/Lagos';
const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const naira = v => (v == null ? '-' : '₦' + Math.round(+v).toLocaleString('en-US'));
const ago = m => (m < 1 ? 'under a minute' : m < 60 ? `${Math.round(m)} min` : m < 1440 ? `${Math.round(m / 6) / 10} h` : `${Math.round(m / 144) / 10} days`);
const day = d => new Intl.DateTimeFormat('en-CA', { timeZone: TZ() }).format(d);
const when = (d, now) => (day(d) === day(now) ? '' : new Intl.DateTimeFormat('en-GB', { timeZone: TZ(), weekday: 'short' }).format(d) + ' ') + clock(d);
const KINDS = { confirm: 'Confirmation emails', reminder: 'Reminders', welcome: 'Book emails (welcome)', drip: 'Follow-up lessons', already: 'Book sent again', notice: 'Notices', rescue: 'Rescue emails' };
const clock = d => new Intl.DateTimeFormat('en-GB', { timeZone: TZ(), hour: 'numeric', minute: '2-digit', hour12: true }).format(d);

export async function liveData() {
  const tz = TZ().replace(/'/g, ''), today = `(now() AT TIME ZONE '${tz}')::date`, sday = `(s.created_at AT TIME ZONE '${tz}')::date`;
  const leads = await leadsTable();
  const ads = (await q(`SELECT c.angle, c.status, c.ext_id,
      (SELECT round(coalesce(sum(m.spend),0))::int FROM ad_metrics m WHERE m.platform='meta' AND m.dim='ad' AND m.ad_ext=c.ext_id AND m.day=${today}) spend,
      (SELECT count(*)::int FROM subscribers s WHERE s.utm_content=c.ext_id AND ${sday}=${today}) signups,
      (SELECT count(s.confirmed_at)::int FROM subscribers s WHERE s.utm_content=c.ext_id AND ${sday}=${today}) confirmed
    FROM ad_creatives c JOIN ad_campaigns k ON k.id=c.campaign_id WHERE c.ext_id IS NOT NULL AND k.status='live' ORDER BY c.id`).catch(() => ({ rows: [] }))).rows;
  const recent = (await q(`SELECT s.source, coalesce(s.adopted_at, s.created_at) at, s.name full_name, s.role, s.country, s.status, s.confirmed_at, s.adopted_at IS NOT NULL uploaded,
      s.user_agent ~* 'FBAN|FBAV|FB_IAB|Instagram' in_app, extract(epoch FROM (now() - coalesce(s.adopted_at, s.created_at)))/60 age_min,
      greatest(0, extract(epoch FROM (s.confirmed_at - s.created_at))/60) took_min,
      (SELECT r.name FROM subscribers r WHERE r.id=s.referred_by) invited_by
    FROM subscribers s WHERE (s.source IN ('landing','leadform') OR s.adopted_at IS NOT NULL) AND s.suppressed_reason IS DISTINCT FROM 'replaced by corrected address'
    ORDER BY coalesce(s.adopted_at, s.created_at) DESC LIMIT 15`)).rows;
  // New leads only: emails to your uploaded list wait on purpose until you start them, so they are not "late".
  const mail = (await q(`SELECT coalesce(m.kind,'other') kind, count(*) FILTER (WHERE m.status='sent')::int sent, count(*) FILTER (WHERE m.status='failed')::int failed,
      count(*) FILTER (WHERE m.status IN ('queued','sending'))::int still_to_go
    FROM email_queue m JOIN subscribers s ON s.id=m.subscriber_id AND s.source <> 'import'
    WHERE coalesce(m.sent_at, m.scheduled_at) >= (${today})::timestamp AT TIME ZONE '${tz}' AND coalesce(m.sent_at, m.scheduled_at) < (${today} + 1)::timestamp AT TIME ZONE '${tz}' GROUP BY 1 ORDER BY 2 DESC`)).rows;
  const late = (await q(`SELECT count(*)::int n FROM email_queue m JOIN subscribers s ON s.id=m.subscriber_id AND s.source <> 'import'
    WHERE m.status IN ('queued','sending') AND m.scheduled_at < now() - interval '30 minutes'`)).rows[0].n;
  const retrying = (await q(`SELECT coalesce(m.kind,'other') kind, count(*)::int n, min(left(m.error, 120)) error FROM email_queue m JOIN subscribers s ON s.id=m.subscriber_id AND s.source <> 'import'
    WHERE m.status IN ('queued','failed') AND m.error IS NOT NULL AND m.error <> '' AND m.scheduled_at > now() - interval '2 days' GROUP BY 1`)).rows
    .map(r => ({ ...r, error: String(r.error).replace(/[^\s<>"'()]+@[^\s<>"'()]+/g, '[email]') }));
  // People who joined through someone's share link (share.js), and who invited them. Names only, never emails.
  const referred = (await q(`SELECT s.created_at at, s.name full_name, s.role, s.country, s.confirmed_at, r.name invited_by
    FROM subscribers s JOIN subscribers r ON r.id=s.referred_by WHERE s.suppressed_reason IS DISTINCT FROM 'replaced by corrected address'
    ORDER BY s.created_at DESC LIMIT 20`)).rows;
  const sharers = (await q(`SELECT r.name, count(*)::int invited, count(s.confirmed_at)::int confirmed, max(s.created_at) last_at
    FROM subscribers s JOIN subscribers r ON r.id=s.referred_by GROUP BY r.id, r.name ORDER BY confirmed DESC, invited DESC, last_at DESC LIMIT 10`)).rows;
  const refTotals = (await q(`SELECT count(*)::int total, count(confirmed_at)::int confirmed,
      count(*) FILTER (WHERE (created_at AT TIME ZONE '${tz}')::date = ${today})::int today FROM subscribers WHERE referred_by IS NOT NULL`)).rows[0];
  const sync = (await q(`SELECT value FROM ad_settings WHERE key='last_sync'`).catch(() => ({ rows: [] }))).rows[0]?.value || '';
  const comeback = await (await import('../comeback.js')).comebackStats().catch(e => ({ error: e.message }));
  return { comeback, at: new Date(), leads, ads, recent, referred, sharers, refTotals, mail, late, retrying, sync: sync.split(' |')[0], sender: process.env.EMAIL_PROVIDER || 'default' };
}

export function liveInner(d) {
  const T = d.leads.today, tile = (n, l) => `<div class=tile><b>${e(n)}</b><span>${e(l)}</span></div>`;
  const role = r => ({ 'Senior/Resident Pastor': 'Senior Pastor', 'Assistant Pastor/Leader': 'Assistant Pastor', 'Bishop or Overseer': 'Bishop', 'Church Worker': 'Church Worker' })[r] || r || '';
  const state = r => r.uploaded ? `<span class=ok>From your list, ${r.source === 'comeback' ? 'downloaded the 2027 calendar' : 'book sent'}</span>` : r.confirmed_at ? `<span class=ok>Confirmed in ${e(ago(r.took_min))}</span>` : `<span class=wait>Waiting ${e(ago(r.age_min))}</span>`;
  const syncAt = d.sync && !isNaN(new Date(d.sync)) ? clock(new Date(d.sync)) : 'not yet';
  return `<p class=top>Updated ${e(clock(d.at))}, Lagos time. This page refreshes itself every 30 seconds.</p>
<div class=tiles>${tile(T.everyone, 'Signups today')}${tile(T.everyone_c, 'Confirmed today')}${tile(T.rate == null ? '-' : T.rate + '%', 'Confirm rate')}${tile(naira(T.spend), 'Spent today')}${tile(naira(T.per_confirmed), 'Per confirmed')}${tile(T.pastors_c + ' / ' + T.workers_c, 'Pastors / Workers')}</div>
<h2>Latest signups</h2><table>${d.recent.map(r => `<tr><td class=t>${e(when(new Date(r.at), d.at))}</td><td><b>${e(tidyName(r.full_name || ''))}</b><br><small>${e([role(r.role), r.country, r.in_app ? 'from Facebook' : ''].filter(Boolean).join(', '))}</small>${r.invited_by ? `<br><small class=ok>Invited by ${e(tidyName(r.invited_by))}</small>` : ''}</td><td>${state(r)}</td></tr>`).join('')}</table>
<h2>Joined through a friend's link</h2>${d.referred?.length ? `<p class=top>${d.refTotals.total} people in all, ${d.refTotals.confirmed} confirmed${d.refTotals.today ? `, ${d.refTotals.today} today` : ''}.</p><table>${d.referred.map(r => `<tr><td class=t>${e(when(new Date(r.at), d.at))}</td><td><b>${e(tidyName(r.full_name || ''))}</b><br><small>${e([role(r.role), r.country].filter(Boolean).join(', '))}</small><br><small class=ok>Invited by ${e(tidyName(r.invited_by || ''))}</small></td><td>${r.confirmed_at ? '<span class=ok>Confirmed</span>' : '<span class=wait>Not confirmed yet</span>'}</td></tr>`).join('')}</table>
<h2>Who is sharing</h2><table><tr><th>Name</th><th>Invited</th><th>Confirmed</th></tr>${d.sharers.map(x => `<tr><td>${e(tidyName(x.name || ''))}</td><td>${x.invited}</td><td>${x.confirmed}</td></tr>`).join('')}</table>` : '<p>Nobody has joined through a friend\'s link yet.</p>'}
<h2>Emails to new leads today</h2><table>${d.mail.map(m => `<tr><td>${e(KINDS[m.kind] || m.kind)}</td><td>${m.sent} sent${m.still_to_go ? `, ${m.still_to_go} still to go today` : ''}${m.failed ? `, <span class=bad>${m.failed} failed</span>` : ''}</td></tr>`).join('') || '<tr><td>None yet today</td></tr>'}
${(d.retrying || []).map(r => `<tr><td><span class=bad>${e(KINDS[r.kind] || r.kind)}: problem</span></td><td><span class=bad>${r.n} not sent yet, retrying. ${e(r.error)}</span></td></tr>`).join('')}<tr><td>Overdue</td><td>${d.late ? `<span class=bad>${d.late} waiting over 30 minutes</span>` : 'Nothing overdue'}</td></tr><tr><td>Sending with</td><td>${e(d.sender === 'ses' ? 'Amazon SES' : d.sender)}</td></tr></table>
${comebackHtml(d.comeback)}
${leadsHtml(d.leads)}
<h2>Each ad today</h2>${d.ads.length ? `<table><tr><th>Ad</th><th>Spent</th><th>Signups</th><th>Confirmed</th><th>Per confirmed</th></tr>${d.ads.map(a => `<tr><td>${e(String(a.angle).replace(/ \(your own ad\)$/, ''))}</td><td>${naira(a.spend)}</td><td>${a.signups}</td><td>${a.confirmed}</td><td>${a.confirmed ? naira(a.spend / a.confirmed) : '-'}</td></tr>`).join('')}</table>` : '<p>No ads running.</p>'}
<p class=note>Meta spend last updated at ${e(syncAt)}. Meta sends its numbers every few minutes, so spend can be a little behind.</p>`;
}

function comebackHtml(c) {
  if (!c || c.error) return `<h2>Your uploaded list</h2><p class=bad>Could not read the numbers: ${e(c?.error || '')}</p>`;
  const H = c.health, pct = (a, b) => b ? Math.round(1000 * a / b) / 10 + '%' : '-', S = c.state;
  const status = S.paused ? `<span class=bad>${e(S.paused)}</span>` : !S.on ? 'Off' : c.note ? `<span class=wait>Waiting: ${e(c.note)}</span>`
    : S.start && new Date(S.start) > new Date() ? `<span class=wait>Starts ${e(when(new Date(S.start), new Date()))}</span>` : `<span class=ok>Running: ${S.daily} new people a day</span>`;
  return `<h2>Your uploaded list: the 2027 calendar</h2><table>
<tr><td>Status</td><td>${status}</td></tr>
<tr><td>Today</td><td>${c.sent_today} emails sent${c.to_go_today ? `, ${c.to_go_today} still to go today` : ''}. ${c.downloads_today} downloaded the calendar.</td></tr>
<tr><td>So far</td><td>${c.people_written} people written to, ${c.sent_all} emails sent. <b>${c.downloads_all} downloaded</b> (${pct(c.downloads_all, c.people_written)}) and joined your main list. ${c.replied} replied CALENDAR. ${c.no_reply} did not respond and will not be written to again.</td></tr>
<tr><td>Health, last 7 days</td><td>${H.bounced} bounced (${pct(H.bounced, H.written)}), ${H.complaints} marked as spam (${pct(H.complaints, H.written)}), ${H.unsubscribed} unsubscribed. Sending stops by itself above 5% bounces or 0.3% spam.</td></tr>
<tr><td>Still to reach</td><td>${Number(c.still_to_reach).toLocaleString('en-US')} people</td></tr>
<tr><td>Sent from</td><td>${e(c.from)}</td></tr></table>
${c.recent.length ? `<table>${c.recent.map(r => `<tr><td class=t>${e(when(new Date(r.at), new Date()))}</td><td><b>${e(tidyName(r.full_name || ''))}</b>${r.country ? `<br><small>${e(r.country)}</small>` : ''}</td><td><span class=ok>Downloaded</span></td></tr>`).join('')}</table>` : ''}`;
}

export function livePage(inner) {
  return `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><meta name=robots content=noindex><title>Live</title>
<style>body{font:15px/1.45 Arial,sans-serif;margin:14px;color:#1b2430;max-width:760px}h1{font-size:21px;margin:0 0 4px}h2{font-size:17px;margin:24px 0 6px}
table{border-collapse:collapse;width:100%;margin:6px 0}td,th{border-bottom:1px solid #e1e6ec;padding:7px 4px;text-align:left;vertical-align:top}th{font-size:13px;color:#556}
.top{color:#556;font-size:13px;margin:0 0 12px}.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px}.tile{border:1px solid #d5dde7;border-radius:10px;padding:10px}
.tile b{display:block;font-size:24px;line-height:1.2}.tile span{font-size:13px;color:#556}.ok{color:#17733f}.wait{color:#8a5a00}.bad{color:#b3261e;font-weight:700}.note{font-size:13px;color:#667}td.t{white-space:nowrap;color:#556}small{color:#667}</style>
<h1>Live</h1><main id=live>${inner}</main>
<script>(function(){var busy=0;function go(){if(busy||document.hidden)return;busy=1;fetch(location.pathname+'?part=1',{cache:'no-store'}).then(function(r){return r.ok?r.text():null}).then(function(h){if(h)document.getElementById('live').innerHTML=h}).catch(function(){}).then(function(){busy=0})}
setInterval(go,30000);document.addEventListener('visibilitychange',go)})();</script>`;
}

export function mount(app) {
  app.get('/live/:key', async (req, res) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' });
    const off = (await q(`SELECT value FROM ad_settings WHERE key='report_view'`)).rows[0]?.value === '0';
    if (off || !keyOk(req.params.key)) return res.status(404).send('Not found');
    const inner = liveInner(await liveData());
    req.query.part ? res.type('html').send(inner) : res.type('html').send(livePage(inner));
  });
}
