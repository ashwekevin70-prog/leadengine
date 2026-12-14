// A view-only ads report for Kevin's helper: campaigns, ads, settings and results, nothing personal and no buttons.
// Opened at /ads-report/<key>. Only the key's SHA-256 hash is stored here. Switch it off in Admin > Ads agent > Settings (report_view = 0).
import crypto from 'node:crypto';
import { q } from '../db.js';
const HASHES = ['f82ce2d318e5f25a006d8788bed35a4bbd07b840c0be5b37fe5d9c6f32c8f009', ...String(process.env.REPORT_KEY_HASH || '').split(',').map(s => s.trim()).filter(Boolean)];
const sha = s => crypto.createHash('sha256').update(String(s)).digest();
export function keyOk(key) {
  if (!/^[0-9a-f]{32,128}$/i.test(key || '')) return false; const h = sha(key);
  return HASHES.some(x => /^[0-9a-f]{64}$/.test(x) && crypto.timingSafeEqual(h, Buffer.from(x, 'hex')));
}
const pic = u => { const m = /\/static\/ads\/([^/]+)\.png$/.exec(u || ''); return m ? m[1] : u ? 'other picture' : 'text card'; };
export async function gather() {
  const set = Object.fromEntries((await q(`SELECT key, value FROM ad_settings WHERE key = ANY($1)`, [['mode', 'paused', 'daily_cap', 'target_cpl', 'target_cpa', 'shift_ceiling', 'target_cpl_country', 'advantage_audience', 'auto_scale', 'leadform_id']])).rows.map(r => [r.key, r.key === 'leadform_id' ? (r.value ? 'set' : '') : r.value]));
  const camps = (await q(`SELECT * FROM ad_campaigns ORDER BY id DESC LIMIT 20`)).rows, crs = (await q(`SELECT * FROM ad_creatives WHERE campaign_id = ANY($1) ORDER BY id`, [camps.map(c => c.id)])).rows;
  const spend = (await q(`SELECT campaign_ext, sum(spend) spend, sum(impressions) imp, sum(clicks) clicks, sum(platform_leads) leads FROM ad_metrics WHERE dim='ad' AND day > current_date - 14 GROUP BY 1`).catch(() => ({ rows: [] }))).rows;
  const campaigns = camps.map(c => ({ id: c.id, name: c.name, platform: c.platform, goal: c.goal, status: c.status, on_meta: !!c.ext_id, countries: c.countries, daily_budget: +c.daily_budget, created: c.created_at,
    destination: c.plan?.destination, advantage_audience: c.plan?.advantage_audience,
    adsets: (c.plan?.adsets || []).map(a => ({ name: a.name, countries: a.countries, daily_budget: a.daily_budget, age_min: a.age_min, age_max: a.age_max, interests: a.interests, audiences: (a.audience_ids || []).length })),
    last_14_days: spend.find(s => s.campaign_ext === c.ext_id) || null,
    ads: crs.filter(x => x.campaign_id === c.id).map(x => ({ id: x.id, angle: x.angle, status: x.status, on_meta: !!x.ext_id, headline: x.headline, description: x.description, button: x.cta,
      text_start: String(x.primary_text || '').slice(0, 90), text_length: String(x.primary_text || '').length, picture: pic(x.image_url), tall_picture: x.story_image_url ? pic(x.story_image_url) : null,
      checks: (x.policy_flags || []).map(f => `${f.level}: ${f.msg}`) })) }));
  const actions = (await q(`SELECT created_at, kind, target_name, status, left(coalesce(result,''),160) result FROM ad_actions ORDER BY id DESC LIMIT 15`)).rows;
  const s = (await q(`SELECT count(*) FILTER (WHERE created_at > now() - interval '1 day') last_day, count(*) FILTER (WHERE created_at > now() - interval '7 days') week,
    count(*) FILTER (WHERE confirmed_at > now() - interval '7 days') confirmed_week, count(*) FILTER (WHERE created_at > now() - interval '7 days' AND source ILIKE '%meta%') from_meta_week
    FROM subscribers WHERE coalesce(source,'') <> 'import'`)).rows[0];
  const updates = (await q(`SELECT name, at FROM app_flags ORDER BY at DESC LIMIT 8`)).rows;
  return { at: new Date().toISOString(), settings: set, signups: Object.fromEntries(Object.entries(s).map(([k, v]) => [k, +v])), campaigns, recent_actions: actions, recent_updates: updates };
}
const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function html(d) {
  const row = (k, v) => `<tr><td>${e(k)}</td><td>${e(v)}</td></tr>`;
  return `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><meta name=robots content=noindex><title>Ads report (view only)</title>
<style>body{font:15px/1.45 Arial,sans-serif;margin:16px;color:#222;max-width:760px}h1{font-size:20px}h2{font-size:17px;margin-top:26px}table{border-collapse:collapse;width:100%;margin:6px 0}td,th{border-bottom:1px solid #ddd;padding:6px 4px;text-align:left;vertical-align:top}.ad{border:1px solid #ddd;border-radius:8px;padding:10px;margin:8px 0}small{color:#666}</style>
<h1>Ads report (view only)</h1><p><small>${e(d.at)}. Nothing can be changed from this page.</small></p>
<h2>Settings</h2><table>${Object.entries(d.settings).map(([k, v]) => row(k, v)).join('')}</table>
<h2>Signups (not counting uploaded leads)</h2><table>${row('Last 24 hours', d.signups.last_day)}${row('Last 7 days', d.signups.week)}${row('Confirmed, last 7 days', d.signups.confirmed_week)}</table>
${d.campaigns.map(c => `<h2>${e(c.name)}</h2><table>${row('Status', c.status + (c.on_meta ? ' (on Meta)' : ' (not on Meta yet)'))}${row('Goal', `${c.goal}, ${c.destination === 'form' ? 'instant form' : 'signup page'}`)}${row('Daily budget', '₦' + c.daily_budget)}
${c.adsets.map(a => row('Ad set ' + a.name, `${(a.countries || []).join(', ')}, age ${a.age_min} to ${a.age_max}, ₦${a.daily_budget} a day`)).join('')}${c.last_14_days ? row('Last 14 days', `₦${Math.round(c.last_14_days.spend)} spent, ${c.last_14_days.imp} views, ${c.last_14_days.clicks} clicks`) : ''}</table>
${c.ads.map(x => `<div class=ad><b>${e(x.angle)}</b> <small>(${e(x.status)})</small><br>${e(x.headline)}<br><small>Picture: ${e(x.picture)}${x.tall_picture ? ', tall: ' + e(x.tall_picture) : ''}. Text: ${x.text_length} letters.</small>${x.checks.map(f => `<br><small>${e(f)}</small>`).join('')}</div>`).join('')}`).join('')}
<h2>Recent agent actions</h2><table>${d.recent_actions.map(a => row(new Date(a.created_at).toISOString().slice(0, 16).replace('T', ' '), `${a.kind} ${a.target_name || ''}: ${a.status}`)).join('')}</table>`;
}
export function mount(app) {
  app.get('/ads-report/:key', async (req, res) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' });
    const off = (await q(`SELECT value FROM ad_settings WHERE key='report_view'`)).rows[0]?.value === '0';
    if (off || !keyOk(req.params.key)) return res.status(404).send('Not found');
    const d = await gather(); req.query.json ? res.json(d) : res.type('html').send(html(d));
  });
}
