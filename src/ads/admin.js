// Admin screens for the ads agent, mounted at /admin/ads (already behind your admin login).
import express from 'express';
import { q } from '../db.js';
import { platforms } from './platforms.js';
import { getSettings, setSetting, typed, FIELDS, OVERSPEND_FLOOR } from './settings.js';
import * as engine from './engine.js';
import * as brain from './brain.js';
import { clearLandingCache } from './landing.js';
import { cardSvg, png, STYLE_COUNT } from './image.js';
import { checkCopy, preflightLaunch, preflightGoogle } from './rules.js';
import { READY_ADS, PICTURES, pictureUrl } from './ready-ads.js';
import { money, pct, num, isoFromName, trackingBlocked, cleanEmailList } from './util.js';
import { parseAddress } from '../brevo.js';
const parseFrom = v => parseAddress(v || '').email;
import { esc } from '../util.js';
import { remember, forget, restore } from './memory.js';
import { audienceInsights, angleBoard } from './insights.js';
import { upcoming, seasonLine } from './calendar.js';
import { setupSteps, formStats, formSpec, sweepLeads, QUALITY_MIN } from './leadforms.js';
import { selfTest } from './selftest.js';
import { missingRatesSQL, ratesWarning, accountCurrency, rateOf } from './sales.js';
import { setSetting as saveSetting } from './settings.js';

const CSS = `<style>.w{max-width:1000px!important}.t{width:100%;border-collapse:collapse;font:13px Arial}.t td,.t th{border-bottom:1px solid #ddd;padding:6px;text-align:left;vertical-align:top}@media (max-width:700px){.t{display:block;overflow-x:auto;white-space:nowrap}.t.acts,.t.acts tbody,.t.acts tr,.t.acts td{display:block;white-space:normal;overflow:visible}.t.acts tr{border-bottom:2px solid #ccc;padding:6px 0}.t.acts td{border:0;padding:4px 6px}.t.acts .b{font-size:15px!important;padding:10px 18px!important}}.b{width:auto!important;padding:6px 12px!important;font:600 13px Arial!important;margin:2px;cursor:pointer}.red{background:#a33!important}.grn{background:#2b7a3d!important}.gry{background:#667!important}.card{background:#fff;border-radius:10px;padding:14px 18px;margin:12px 0;font:14px Arial;line-height:1.5}.warn{color:#a33}.ok{color:#2b7a3d}textarea,select{width:100%;padding:10px;border:1px solid #cfd6de;border-radius:8px;box-sizing:border-box;font:14px Arial}h2,h3{font-family:Georgia,serif}.pill{display:inline-block;padding:2px 8px;border-radius:10px;background:#e8edf3;font:12px Arial}</style>`;
const SUB = '<p style="font:14px Arial"><a href=/admin/ads>Overview</a> | <a href=/admin/ads/ask>Ask the agent</a> | <a href=/admin/ads/intel>Intelligence</a> | <a href=/admin/ads/campaigns>Campaigns</a> | <a href=/admin/ads/forms>Lead forms</a> | <a href=/admin/ads/landing>Landing page</a> | <a href=/admin/ads/knowledge>Knowledge</a> | <a href=/admin/ads/audiences>Audiences</a> | <a href=/admin/ads/reports>Reports</a> | <a href=/admin/ads/settings>Settings</a></p>';
const inl = 'style="display:inline;padding:0;background:none"';
const btn = (action, label, cls = '', hidden = '') => `<form method=post action="${action}" ${inl}>${hidden}<button class="b ${cls}">${label}</button></form>`;
const KIND = { launch_google: 'Create Google campaign', declare_winner: 'Pick winning page', pause: 'Pause', enable: 'Start spending', increase_budget: 'Raise budget', decrease_budget: 'Lower budget', refresh_creative: 'Write fresh ads', launch_campaign: 'Create campaign', add_creatives: 'Add new ads', flag: 'Attention', set_bid: 'Cost cap' };

export function makeAdsRouter({ page, NAV }) {
  const r = express.Router(), form = express.urlencoded({ extended: false, limit: '1mb' });
  const wrap = f => (req, res, next) => Promise.resolve(f(req, res, next)).catch(next);
  const get = (p, ...h) => r.get(p, ...h.map(wrap)), post = (p, ...h) => r.post(p, form, ...h.map(wrap));
  const view = (req, b, t = 'Ads agent') => page(`${CSS}${NAV}${SUB}${req.query.m ? `<div class=card><b>${esc(req.query.m)}</b></div>` : ''}${b}`, t);
  const back = (res, to, m) => res.redirect(`/admin/ads${to}${m ? (to.includes('?') ? '&' : '?') + 'm=' + encodeURIComponent(m) : ''}`);
  const settings = async () => typed(await getSettings());

  const actRow = (a, buttons) => `<tr><td>${esc(KIND[a.kind] || a.kind)}<br><span class=pill>${esc(a.platform || '')}</span></td><td><b>${esc(a.target_name || a.target_ext || '')}</b><br>${esc(a.reason || '')}${a.params?.from !== undefined ? `<br>${money(a.params.from)} to <b>${money(a.params.to)}</b> a day` : ''}${a.result ? `<br><i>${esc(a.result)}</i>` : ''}</td>
    <td>${esc(a.status === 'dry_run' ? 'simulated' : a.status)}<br><small>${new Date(a.created_at).toLocaleString('en-GB')}</small></td>${buttons ? `<td>${btn(`/admin/ads/actions/${a.id}/approve`, a.kind === 'launch_campaign' || a.kind === 'enable' ? 'Approve' : 'Approve', 'grn')}${btn(`/admin/ads/actions/${a.id}/reject`, 'Reject', 'red')}</td>` : ''}</tr>`;

  get('/', async (req, res) => {
    const S = await settings(), st = await getSettings(), ctx = await engine.buildContext(S);
    const sum = k => ctx.ads.reduce((t, a) => t + a[k], 0), spend = sum('spend'), conf = sum('confirmed'), sign = sum('signups'), sales = sum('revenue');
    const { rows: pend } = await q(`SELECT * FROM ad_actions WHERE status='proposed' AND kind<>'flag' ORDER BY id`);
    const { rows: recent } = await q(`SELECT * FROM ad_actions WHERE status<>'proposed' ORDER BY id DESC LIMIT 25`);
    const conn = [['Facebook and Instagram ads', platforms.meta.configured(), 'META_ACCESS_TOKEN, META_AD_ACCOUNT_ID'], ['Page for new ads', !!process.env.META_PAGE_ID, 'META_PAGE_ID'], ['Meta pixel and confirmed-subscriber signal', platforms.meta.capiConfigured(), 'META_PIXEL_ID'],
      ['Google and YouTube ads', platforms.google.configured(), 'the 5 GOOGLE_ADS_ values'], ['Google conversion upload', platforms.google.conversionsConfigured(), 'GOOGLE_ADS_CONVERSION_ACTION'], ['AI strategist (Claude)', brain.aiConfigured(), 'ANTHROPIC_API_KEY']];
    const missing = (await q(missingRatesSQL(S.sales))).rows.map(r => r.c), rw = ratesWarning(missing, S.sales);
    const warns = [...engine.accountWarnings(JSON.parse(st.account_info || '{}')), ...(rw ? [rw] : []), ...(st.fx_error ? [st.fx_error] : [])], hb = st.heartbeat ? Math.round((Date.now() - new Date(st.heartbeat).getTime()) / 60000) : null;
    const top = [...ctx.ads].sort((a, b) => b.spend - a.spend).slice(0, 12);
    res.send(view(req, `<h2>Ads agent</h2>
<div class=card>${S.mode === 'live' ? '<b class=warn>LIVE</b>: approved changes are made on Meta and Google with real money.' : '<b>DRY RUN</b>: the agent thinks and proposes, but changes nothing on Meta or Google. Switch to live in Settings when you are ready.'}
${S.paused ? '<br><b class=warn>KILL SWITCH IS ON</b>: only pauses and budget cuts are allowed.' : ''}<br>Daily budgets running: <b>${money(ctx.totals.active_budget)}</b> of your ${money(S.daily_cap)} cap. Spent so far today: ${money(ctx.totals.today_spend)}.<br><small>Last sync: ${esc(st.last_sync || 'never')}</small>${hb === null ? '<br><b class=warn>The ads worker has never run. Start it with: npm run ads</b>' : hb > 180 ? `<br><b class=warn>The ads worker last checked in ${Math.round(hb / 60)} hours ago. It may have stopped.</b>` : ''}${warns.map(w => `<br><b class=warn>${esc(w)}</b>`).join('')}<br>
<br>Exchange rate: <b>₦${Math.round(rateOf('USD')).toLocaleString('en-US')} to $1</b>, ${st.fx_auto === '0' ? 'typed by you' : 'updated every day'}${st.fx_updated ? `, last on ${new Date(st.fx_updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}. <a href=/admin/ads/settings>Change</a><br>
${btn('/admin/ads/run', 'Run the agent now', 'grn')}${btn('/admin/ads/rates', 'Update rate now', 'gry')}${btn('/admin/ads/sync', 'Sync results', 'gry')}${btn('/admin/ads/kill', S.paused ? 'Turn kill switch off' : 'KILL SWITCH: pause all spending', S.paused ? 'gry' : 'red')}</div>
<div class=card><b>Last ${S.lookback} days</b> (today left out): spent ${money(spend)} | ${sign} signups | <b>${conf} confirmed</b> | cost per confirmed <b>${conf ? money(spend / conf) : '–'}</b> (target ${money(S.target_cpl)}) | confirm rate ${pct(sign ? conf / sign : NaN)}<br>Sales from these ads ${money(sales)} | profit after ad spend <b class="${sales - spend < 0 ? 'warn' : 'ok'}">${money(sales - spend)}</b>
${Object.entries(ctx.tracking).filter(([, t]) => !t.ok).map(([p]) => `<br><b class=warn>${esc(p)}: clicks but no matching signups. Check the UTM tags on your ad links.</b>`).join('')}</div>
<h3>Waiting for your decision (${pend.length})</h3>${pend.length ? `<table class="t acts">${pend.map(a => actRow(a, true)).join('')}</table>` : '<p>Nothing waiting.</p>'}
<h3>Ads by spend</h3>${top.length ? `<table class=t><tr><th>Ad<th>Status<th>Spent<th>Signups<th>Confirmed<th>Cost each<th>Click rate</tr>${top.map(a => { const c = a.confirmed ? a.spend / a.confirmed : NaN; return `<tr><td>${esc(a.name)}<br><span class=pill>${esc(a.platform)}</span><td>${esc(a.status)}<td>${money(a.spend)}<td>${a.signups}<td>${a.confirmed}<td class="${c > S.target_cpl ? 'warn' : 'ok'}">${money(c)}<td>${(a.ctr * 100).toFixed(2)}%</tr>`; }).join('')}</table>` : '<p>No ads synced yet. Connect a platform (below), then press Sync.</p>'}
<h3>Recent activity</h3>${recent.length ? `<table class=t>${recent.map(a => actRow(a, false)).join('')}</table>` : '<p>Nothing yet.</p>'}
<h3>Tracking tags for campaigns you make by hand</h3><div class=card style="font-size:13px">Without these the agent cannot tell which of your own ads brought a signup.<br><b>Meta</b>: in each ad, under Tracking > URL parameters, paste:<br><code>utm_source=meta&amp;utm_medium=paid&amp;utm_campaign={{campaign.id}}&amp;utm_content={{ad.id}}&amp;utm_term={{placement}}</code><br><b>Google</b>: on the campaign, Final URL suffix:<br><code>utm_source=google&amp;utm_medium=cpc&amp;utm_campaign={campaignid}&amp;utm_content={creative}&amp;utm_term={network}</code></div><h3>Connections</h3><table class=t>${conn.map(c => `<tr><td>${esc(c[0])}<td class="${c[1] ? 'ok' : 'warn'}">${c[1] ? 'Connected' : 'Not set: ' + esc(c[2])}</tr>`).join('')}</table>`));
  });
  post('/run', async (req, res) => { const o = await engine.runDaily(); back(res, '', o.busy ? 'The agent is already running (the ads worker started a run). Try again in a minute or two.' : `Done. ${o.saved} item(s) proposed or applied. The report was emailed and saved under Reports.`); });
  post('/sync', async (req, res) => back(res, '', (await engine.syncAll(14)).join(' | ') || 'No platform is connected yet.'));
  post('/kill', async (req, res) => {
    const on = (await settings()).paused; await setSetting('paused', on ? '0' : '1');
    if (!on) { const ctx = await engine.buildContext(await settings()); for (const h of ctx.holders.filter(h => h.status === 'ACTIVE')) { const id = await engine.requestAction({ platform: h.platform, kind: 'pause', target_kind: h.kind, target_ext: h.ext, target_name: h.name, reason: 'Kill switch pressed.' }); await engine.executeAction(id).catch(console.error); } }
    back(res, '', on ? 'Kill switch off.' : 'Kill switch ON. Everything that was spending has been paused (or simulated, in dry run).');
  });
  post('/actions/:id/:d', async (req, res) => { await engine.resolveAction(+req.params.id, req.params.d === 'approve'); const { rows: [a] } = await q('SELECT status,result FROM ad_actions WHERE id=$1', [req.params.id]); back(res, '', a ? `${a.status === 'dry_run' ? 'Simulated (dry run)' : a.status}: ${a.result || ''}` : ''); });

  // ---- Campaigns ----
  get('/campaigns', async (req, res) => {
    const { rows } = await q('SELECT * FROM ad_campaigns ORDER BY id DESC');
    res.send(view(req, `<h2>Campaigns</h2>${rows.length ? `<table class=t><tr><th>Name<th>Status<th>Countries<th>Daily budget</tr>${rows.map(c => `<tr><td><a href=/admin/ads/campaigns/${c.id}>${esc(c.name)}</a> <span class=pill>${esc(c.platform)} ${esc(c.goal || 'leads')}${c.plan?.destination === 'form' ? ' (form)' : ''}</span><td>${esc(c.status)}<td>${esc((c.countries || []).join(', '))}<td>${money(num(c.daily_budget))}</tr>`).join('')}</table>` : '<p>No campaigns yet.</p>'}
<form method=post action=/admin/ads/campaigns/plan><h3>Ask the agent to plan a new Facebook and Instagram campaign</h3>
<label>Countries (comma separated, or leave empty and let the agent choose)</label><input name=countries placeholder="Nigeria, Ghana, Kenya, United States">
<label>Goal</label><select name=goal><option value=leads>Leads: free kit signups (judged on confirmed subscribers)</option><option value=sales>Sales: sell the paid bundle (needs SALES_URL and the Meta pixel on the sales page)</option><option value=awareness>Awareness: introduce the ministry (no result rules)</option></select><label>Where people sign up (for leads)</label><select name=destination><option value=page>On your signup page (website)</option><option value=form>On a Meta instant form, without leaving Facebook or Instagram (often cheaper; still confirmed by email)</option></select><label>Total daily budget</label><input name=budget type=number step=0.01 min=1 value=10 required><label>Anything the agent should know (optional)</label><textarea name=notes rows=3 placeholder="For example: focus on church planters, or avoid Sundays"></textarea><button>Draft the plan and ads</button></form>
<p style="font:13px Arial">Nothing is created on Meta until you review the plan, approve the ads, request the launch and then approve it again on the Overview page. For Google and YouTube, open a campaign and use the launch pack.</p>`));
  });
  post('/campaigns/plan', async (req, res) => {
    const S = await settings(), b = req.body, countries = String(b.countries || '').split(',').map(s => s.trim()).filter(Boolean), budget = Math.max(1, Math.min(num(b.budget), S.daily_cap));
    const bad = countries.filter(c => !isoFromName(c)); if (bad.length) return back(res, '/campaigns', `Country not recognised: ${bad.join(', ')}`);
    const goal = ['leads', 'sales', 'awareness'].includes(b.goal) ? b.goal : 'leads';
    const p = await brain.planCampaign({ goal, countries, daily_budget: budget, target: goal === 'sales' ? S.target_cpa : S.target_cpl, advantage: S.advantage_audience, notes: String(b.notes || '').slice(0, 1000), history: await engine.historyText(S) });
    const names = [...new Set(p.adsets.flatMap(a => a.countries))];
    const { rows: [c] } = await q(`INSERT INTO ad_campaigns(platform,name,countries,daily_budget,plan,notes,goal) VALUES('meta',$1,$2,$3,$4,$5,$6) RETURNING id`, [String(p.name || 'New campaign').slice(0, 120), names, p.adsets.reduce((s, a) => s + a.daily_budget, 0), JSON.stringify({ adsets: p.adsets, advantage_audience: p.advantage_audience, rationale: p.rationale, tests: p.tests, risks: p.risks, destination: goal === 'leads' && b.destination === 'form' ? 'form' : 'page' }), b.notes || null, goal]);
    for (const x of p.creatives) await q(`INSERT INTO ad_creatives(campaign_id,angle,headline,primary_text,description,cta,image_brief,policy_flags) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`, [c.id, x.angle, x.headline, x.primary_text, x.description, x.cta, x.image_brief, JSON.stringify(x.policy_flags)]);
    back(res, `/campaigns/${c.id}`, 'Plan drafted. Review every ad before approving.');
  });
  const load = async id => { const { rows: [c] } = await q('SELECT * FROM ad_campaigns WHERE id=$1', [id]); if (!c) return {}; return { c, cr: (await q('SELECT * FROM ad_creatives WHERE campaign_id=$1 ORDER BY id', [id])).rows }; };
  get('/campaigns/:id', async (req, res) => {
    const { c, cr } = await load(req.params.id); if (!c) return res.status(404).send('Not found');
    const plan = c.plan || {}, sets = plan.adsets || [];
    if (c.platform === 'google') return res.send(view(req, `<h2>${esc(c.name)}</h2><p><span class=pill>${esc(c.status)}</span> ${c.ext_id ? 'In Google Ads as ' + esc(c.ext_id) : 'Not created yet'}</p><div class=card>Countries: ${esc((c.countries || []).join(', '))}<br>Daily budget: ${money(num(c.daily_budget))}<br>Headlines: ${(plan.pack?.headlines || []).length}, descriptions: ${(plan.pack?.descriptions || []).length}, keywords: ${(plan.pack?.keywords || []).length}</div>${!c.ext_id ? `<form method=post action=/admin/ads/campaigns/${c.id}/launch-google style="padding:0;background:none"><label>Daily budget</label><input name=budget type=number step=0.01 min=1 value="${num(c.daily_budget)}" style="width:140px"><button class="b grn">Request creation in Google Ads</button></form>` : ''}`));
    res.send(view(req, `<h2>${esc(c.name)}</h2><p><span class=pill>${esc(c.status)}</span> <span class=pill>goal: ${esc(c.goal || 'leads')}</span> ${c.ext_id ? 'On Meta as ' + esc(c.ext_id) : 'Not on Meta yet'}</p>
${plan.rationale ? `<div class=card><b>Why this plan</b><br>${esc(plan.rationale)}${plan.tests ? `<br><b>What it tests:</b> ${esc(plan.tests)}` : ''}${plan.risks ? `<br><b>Watch out for:</b> ${esc(plan.risks)}` : ''}</div>` : ''}
${!c.ext_id ? `<form method=post action=/admin/ads/campaigns/${c.id}/budgets><h3>Ad sets</h3><table class=t><tr><th>Ad set<th>Countries<th>Daily budget<th>Audience IDs (optional, from Audiences)</tr>${sets.map((a, i) => `<tr><td>${esc(a.name)}<br><small>${esc((a.interests || []).join(', '))}</small><td>${esc((a.countries || []).join(', '))}<td><input name=b${i} type=number step=0.01 min=1 value="${a.daily_budget}"><td><input name=a${i} value="${esc((a.audience_ids || []).join(','))}"></tr>`).join('')}</table><button class="b" style="margin-top:8px">Save ad sets</button></form>` : ''}
<h3>Ads</h3>${cr.map(x => `<div class=card><div style="display:flex;gap:16px;flex-wrap:wrap"><div style="width:180px"><img src="${/^https:\/\//.test(x.image_url || '') ? esc(x.image_url) : `/admin/ads/creative/${x.id}.svg`}" style="width:180px;border-radius:8px"><br><small>${esc(x.image_brief || '')}</small><br><small><a href=/admin/ads/creative/${x.id}.png>Square PNG</a> | <a href="/admin/ads/creative/${x.id}.png?story=1">Story PNG</a></small><br>${btn(`/admin/ads/campaigns/${c.id}/creative/${x.id}/style`, 'Next look', 'gry')}</div>
<form method=post action=/admin/ads/campaigns/${c.id}/creative/${x.id} style="flex:1;min-width:260px;padding:0;background:none"><b>${esc(x.angle || 'Ad')}</b> <span class=pill>${esc(x.status)}</span>
<label>Headline</label><input name=headline value="${esc(x.headline)}" maxlength=60><label>Main text</label><textarea name=primary_text rows=10>${esc(x.primary_text)}</textarea><label>Short description</label><input name=description value="${esc(x.description || '')}" maxlength=60>
<label>Button</label><select name=cta>${['DOWNLOAD', 'LEARN_MORE', 'SIGN_UP'].map(o => `<option ${o === x.cta ? 'selected' : ''}>${o}</option>`).join('')}</select><label>Your own picture (recommended: square 1080 x 1080, PNG or JPG, under 3 MB)</label><input type=file accept="image/png,image/jpeg,image/webp" onchange="upAd(this)" style="padding:6px 0"><small class=upst></small>
<div style="font:13px Arial;margin:6px 0">Or use one of your ad pictures: ${PICTURES.map(p => `<a href="#" onclick="usePic(this,'${pictureUrl(p)}','${pictureUrl(p, undefined, 'story')}');return false">${p.replace(/^ad\d-/, '')}</a>`).join(' | ')}</div>
<label>Picture link (filled in for you after an upload; otherwise a text card is made)</label><input name=image_url value="${esc(x.image_url || '')}">
<label>Tall picture link for Stories and Reels (optional, 1080 x 1920; feeds keep the picture above)</label><input name=story_image_url value="${esc(x.story_image_url || '')}">${x.story_image_url ? `<div style="font:13px Arial;margin:4px 0"><a href="${esc(x.story_image_url)}" target=_blank>See the tall picture</a></div>` : ''}
${(x.policy_flags || []).map(f => `<div class="${f.level === 'block' ? 'warn' : ''}">${f.level === 'block' ? 'BLOCKS LAUNCH: ' : 'Careful: '}${esc(f.msg)}</div>`).join('')}<button class="b gry" style="margin-top:8px">Save changes</button></form></div>
<div>${x.status !== 'live' ? btn(`/admin/ads/campaigns/${c.id}/creative/${x.id}/status`, c.ext_id ? 'Approve and add to live campaign' : 'Approve', 'grn', '<input type=hidden name=s value=approved>') + btn(`/admin/ads/campaigns/${c.id}/creative/${x.id}/status`, 'Reject', 'red', '<input type=hidden name=s value=rejected>') : '<small>Running</small>'}</div></div>`).join('')}
<p>${!c.ext_id ? btn(`/admin/ads/campaigns/${c.id}/ready`, 'Add my ready ads (Prayer and Moses: black, checklist, yellow)', 'grn') : ''}${btn(`/admin/ads/campaigns/${c.id}/more`, 'Write 3 more ad versions', 'gry')}${!c.ext_id ? btn(`/admin/ads/campaigns/${c.id}/launch`, 'Request launch on Facebook and Instagram', 'grn') : ''}${!c.ext_id ? btn(`/admin/ads/campaigns/${c.id}/delete`, 'Delete this draft', 'red') : ''}</p>
<form method=post action=/admin/ads/campaigns/${c.id}/google><button class="b gry">Make the Google and YouTube launch pack</button></form>
<script>function usePic(a,u,t){var fm=a.closest('form');fm.querySelector('[name=image_url]').value=u;fm.querySelector('[name=story_image_url]').value=t;var im=fm.parentNode.querySelector('img');if(im)im.src=u;fm.querySelector('.upst').textContent='Picture chosen. Now tap "Save changes".'}
async function upAd(i){var f=i.files[0];if(!f)return;var fm=i.closest('form'),st=fm.querySelector('.upst');if(f.size>3*1024*1024){st.textContent='Please use a picture under 3 MB.';return}st.textContent='Uploading...';
try{var r=await fetch('/admin/blog/img',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:f});var j=await r.json();if(!r.ok)throw new Error(j.error||'Upload failed');
var u=location.origin+j.url;fm.querySelector('[name=image_url]').value=u;var im=fm.parentNode.querySelector('img');if(im)im.src=u;st.textContent='Uploaded. Now tap "Save changes", then approve this ad again.'}catch(e){st.textContent=e.message}finally{i.value=''}}</script>`));
  });
  post('/campaigns/:id/budgets', async (req, res) => {
    const { c } = await load(req.params.id); if (!c || c.ext_id) return back(res, '/campaigns', 'Cannot edit');
    const plan = c.plan || {}; (plan.adsets || []).forEach((a, i) => { const v = num(req.body['b' + i]); if (v >= 1) a.daily_budget = v; a.audience_ids = String(req.body['a' + i] || '').split(',').map(s => s.trim()).filter(s => /^\d+$/.test(s)); });
    await q('UPDATE ad_campaigns SET plan=$2, daily_budget=$3, updated_at=now() WHERE id=$1', [c.id, JSON.stringify(plan), plan.adsets.reduce((s, a) => s + a.daily_budget, 0)]); back(res, `/campaigns/${c.id}`, 'Saved.');
  });
  post('/campaigns/:id/creative/:cid', async (req, res) => {
    const b = req.body, v = { headline: String(b.headline || '').trim().slice(0, 60), primary_text: String(b.primary_text || '').trim().slice(0, 3000), description: String(b.description || '').trim().slice(0, 60) };
    const img = String(b.image_url || '').trim(), tall = String(b.story_image_url || '').trim(); const flags = checkCopy(v).flags;
    await q(`UPDATE ad_creatives SET headline=$3, primary_text=$4, description=$5, cta=$6, image_url=$7, policy_flags=$8, story_image_url=$9, status=CASE WHEN status IN ('approved','rejected') THEN 'draft' ELSE status END WHERE id=$1 AND campaign_id=$2 AND status<>'live'`,
      [req.params.cid, req.params.id, v.headline, v.primary_text, v.description, ['DOWNLOAD', 'LEARN_MORE', 'SIGN_UP'].includes(b.cta) ? b.cta : 'DOWNLOAD', /^https:\/\//.test(img) ? img : null, JSON.stringify(flags), /^https:\/\//.test(tall) ? tall : null]);
    back(res, `/campaigns/${req.params.id}`, 'Saved. Edited ads go back to draft, so approve them again.');
  });
  post('/campaigns/:id/creative/:cid/status', async (req, res) => {
    const { c, cr } = await load(req.params.id), x = cr?.find(k => k.id === +req.params.cid); if (!x) return back(res, '/campaigns', 'Not found');
    const to = req.body.s === 'approved' ? 'approved' : 'rejected';
    if (to === 'approved' && !checkCopy(x).ok) return back(res, `/campaigns/${c.id}`, 'This ad breaks an ad rule (shown in red). Edit it first.');
    await q('UPDATE ad_creatives SET status=$2, policy_flags=$3 WHERE id=$1', [x.id, to, JSON.stringify(checkCopy(x).flags)]);
    if (to === 'approved' && c.ext_id) { const id = await engine.requestAction({ platform: 'meta', kind: 'add_creatives', target_kind: 'campaign', target_ext: String(c.id), target_name: c.name, params: { creative_ids: [x.id] }, reason: 'You approved a new ad for a live campaign.' }, 'approved'); await engine.executeAction(id); const { rows: [a] } = await q('SELECT status,result FROM ad_actions WHERE id=$1', [id]); return back(res, `/campaigns/${c.id}`, `${a.status === 'dry_run' ? 'Simulated (dry run)' : a.status}: ${a.result}`); }
    back(res, `/campaigns/${c.id}`, to === 'approved' ? 'Approved.' : 'Rejected.');
  });
  post('/campaigns/:id/ready', async (req, res) => {
    const { c, cr } = await load(req.params.id); if (!c || c.ext_id) return back(res, '/campaigns', 'Ready ads can be added to a draft campaign only.');
    let n = 0;
    for (const x of READY_ADS) {
      if (cr.some(k => k.angle === x.angle && k.status !== 'rejected')) continue;
      await q(`INSERT INTO ad_creatives(campaign_id,angle,headline,primary_text,description,cta,image_url,story_image_url,image_brief,policy_flags) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [c.id, x.angle, x.headline, x.primary_text, x.description, x.cta, pictureUrl(x.picture), pictureUrl(x.picture, undefined, 'story'), 'Your own picture', JSON.stringify(checkCopy(x).flags)]); n++;
    }
    back(res, `/campaigns/${c.id}`, n ? `${n} ready ad(s) added as drafts. Check them, then approve.` : 'Your ready ads are already in this campaign.');
  });
  post('/campaigns/:id/more', async (req, res) => {
    const { c } = await load(req.params.id), S = await settings(); const list = await brain.writeCreatives({ campaign: c, n: 3, history: await engine.historyText(S) });
    for (const x of list) await q(`INSERT INTO ad_creatives(campaign_id,angle,headline,primary_text,description,cta,image_brief,policy_flags) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`, [c.id, x.angle, x.headline, x.primary_text, x.description, x.cta, x.image_brief, JSON.stringify(x.policy_flags)]);
    back(res, `/campaigns/${c.id}`, `${list.length} new ad versions added.`);
  });
  post('/campaigns/:id/launch', async (req, res) => {
    const { c, cr } = await load(req.params.id), S = await settings(), bad = preflightLaunch(c, cr, S, (await engine.buildContext(S)).totals.active_budget);
    if (bad.length) return back(res, `/campaigns/${c.id}`, 'Not ready: ' + bad.join(' '));
    await engine.requestAction({ platform: 'meta', kind: 'launch_campaign', target_kind: 'campaign', target_ext: String(c.id), target_name: c.name, reason: `Create this campaign on Meta. It is created paused, then you approve the start.` });
    back(res, '', 'Launch requested. Approve it below.');
  });
  post('/campaigns/:id/delete', async (req, res) => { await q(`DELETE FROM ad_campaigns WHERE id=$1 AND ext_id IS NULL`, [req.params.id]); back(res, '/campaigns', 'Deleted.'); });
  r.post('/campaigns/:id/google', form, wrap(async (req, res) => {
    const { c } = await load(req.params.id), p = await brain.writeGooglePack({ campaign: c }), li = (a, n) => a.map(t => `<li>${esc(t)} <small>(${t.length}${n ? '/' + n : ''})</small></li>`).join('');
    const S = await settings(), name = `${c.name} (Google Search)`.slice(0, 120), budget = Math.max(1, Math.min(num(c.daily_budget) || 5, S.daily_cap));
    const plan = { pack: p, adsets: [{ name, countries: c.countries || [], daily_budget: budget }] };
    let g = (await q(`SELECT * FROM ad_campaigns WHERE platform='google' AND name=$1 AND ext_id IS NULL`, [name])).rows[0];
    g = g ? (await q('UPDATE ad_campaigns SET plan=$2, countries=$3, daily_budget=$4, updated_at=now() WHERE id=$1 RETURNING *', [g.id, JSON.stringify(plan), c.countries || [], budget])).rows[0]
      : (await q(`INSERT INTO ad_campaigns(platform,name,goal,countries,daily_budget,plan) VALUES('google',$1,'leads',$2,$3,$4) RETURNING *`, [name, c.countries || [], budget, JSON.stringify(plan)])).rows[0];
    res.send(view(req, `<h2>Google and YouTube launch pack</h2><p>${esc(c.name)}.</p>
<div class=card><b>Create the Search campaign for you (paused)</b><br>The agent can build this Search campaign in Google Ads: countries, English, keywords, negatives and a responsive search ad. It starts paused and needs your approval twice (create, then start).<form method=post action=/admin/ads/campaigns/${g.id}/launch-google style="padding:0;background:none"><label>Daily budget</label><input name=budget type=number step=0.01 min=1 value="${budget}" style="width:140px"><button class="b grn" ${platforms.google.configured() ? '' : 'disabled'}>Request creation in Google Ads</button></form>${platforms.google.configured() ? '' : '<small>Connect Google Ads first (see the Overview).</small>'}</div>
<div class=card><b>Final URL</b><br><code>${esc(process.env.SITE_URL)}</code><br><b>Final URL suffix (the agent adds this itself to campaigns it creates; add it by hand otherwise)</b><br><code>utm_source=google&amp;utm_medium=cpc&amp;utm_campaign={campaignid}&amp;utm_content={creative}&amp;utm_term={network}</code></div>
<div class=card><b>Headlines (30 characters each)</b><ol>${li(p.headlines, 30)}</ol><b>Descriptions (90 characters each)</b><ol>${li(p.descriptions, 90)}</ol></div>
<div class=card><b>Search keywords (phrase match)</b><ul>${li(p.keywords)}</ul><b>Negative keywords</b><ul>${li(p.negatives)}</ul></div>
<div class=card><b>YouTube video ad</b> (made in Google Ads: upload the video to YouTube first)<br>Hook: ${esc(p.youtube.hook || '')}<br>Title: ${esc(p.youtube.title || '')}<br>Button: ${esc(p.youtube.cta || '')}<br><br><b>Script</b><br>${esc(p.youtube.script || '')}${(p.youtube.shots || []).length ? `<br><br><b>Shot list (easy to film on a phone)</b><ol>${li(p.youtube.shots)}</ol>` : ''}</div>
<div class=card><b>Set up once in Google Ads</b><ol><li>Create a conversion action of type "Import: Website" (offline click conversions), name it "Confirmed subscriber", and put its resource name in GOOGLE_ADS_CONVERSION_ACTION.</li><li>Turn on auto-tagging so each click carries a gclid.</li><li>Start with the low click-price cap the agent sets and review after about 30 confirmed subscribers.</li></ol></div>`));
  }));
  post('/campaigns/:id/launch-google', async (req, res) => {
    const { c } = await load(req.params.id), S = await settings(); if (!c || c.platform !== 'google' || c.ext_id) return back(res, '/campaigns', 'Not available');
    const budget = Math.max(0, num(req.body.budget)), plan = { ...c.plan, adsets: [{ ...c.plan.adsets[0], daily_budget: budget }] }, probe = { ...c, plan };
    const bad = preflightGoogle(probe, S, (await engine.buildContext(S)).totals.active_budget); if (bad.length) return back(res, `/campaigns/${c.id}`, 'Not ready: ' + bad.join(' '));
    await q('UPDATE ad_campaigns SET plan=$2, daily_budget=$3 WHERE id=$1', [c.id, JSON.stringify(plan), budget]);
    await engine.requestAction({ platform: 'google', kind: 'launch_google', target_kind: 'campaign', target_ext: String(c.id), target_name: c.name, reason: 'Create this Search campaign in Google Ads. It is created paused, then you approve the start.', params: { from: 0, to: budget } });
    back(res, '', 'Creation requested. Approve it on this page.');
  });
  get('/creative/:cid.svg', async (req, res) => { const { rows: [x] } = await q('SELECT * FROM ad_creatives WHERE id=$1', [req.params.cid]); if (!x) return res.sendStatus(404); res.type('image/svg+xml').send(cardSvg({ ...x, id: x.id + num(x.style_n) }, { story: !!req.query.story })); });
  post('/campaigns/:id/creative/:cid/style', async (req, res) => { await q('UPDATE ad_creatives SET style_n = (coalesce(style_n,0) + 1) % $2 WHERE id=$1 AND campaign_id=$3', [req.params.cid, STYLE_COUNT, req.params.id]); back(res, `/campaigns/${req.params.id}`, 'Look changed.'); });
  get('/creative/:cid.png', async (req, res) => { const { rows: [x] } = await q('SELECT * FROM ad_creatives WHERE id=$1', [req.params.cid]); if (!x) return res.sendStatus(404); try { res.type('image/png').send(await png({ ...x, id: x.id + num(x.style_n) }, { story: !!req.query.story })); } catch { res.sendStatus(501); } });

  // ---- Audiences ----
  const SEG = { warm: ['Warm: engaged but not yet customers (for sales ads)', `status='subscribed' AND last_engaged_at > now() - interval '90 days' AND NOT ('customer' = ANY(tags))`], engaged: ["Engaged subscribers (clicked a link in the last 90 days)", `status='subscribed' AND last_engaged_at > now() - interval '90 days'`], customers: ['Customers (bought something)', `'customer' = ANY(tags)`], ads: ['Everyone who confirmed from your ads', `confirmed_at IS NOT NULL AND utm_campaign IS NOT NULL AND status IN ('subscribed','inactive')`] };
  // ---- Lead forms (Meta instant forms) ----
  get('/forms', async (req, res) => {
    const st = await getSettings(), steps = setupSteps(process.env, st), fs = await formStats().catch(() => null), ready = platforms.meta.formsConfigured();
    const rate = (a, b) => b ? Math.round(100 * a / b) + '%' : '–';
    const OUT = { added: 'Added, confirmation email sent', 'already subscribed': 'Already on your list (sent their manual again)', 'uploaded lead, now a new lead': 'From your uploaded list: now a new lead, book sent', 'already waiting to confirm': 'Already waiting to confirm (confirmation email sent again, 4 at most)', rejoined: 'Came back after leaving (must confirm again)', skipped: 'Not added (see reasons)', failed: 'Could not be read from Meta', waiting: 'Waiting to be read' };
    res.send(view(req, `<h2>Lead forms</h2><p>People sign up inside Facebook or Instagram without leaving the app. Each lead still gets your confirmation email, and only people who confirm receive your newsletters. The agent judges form ads and page ads on the same thing: confirmed subscribers for the money spent.</p>
<div class=card><b>Setup</b><ol style="margin:8px 0 0;padding-left:20px">${steps.map(x => `<li class=${x.ok ? 'ok' : 'warn'}>${x.ok ? 'Done: ' : ''}${esc(x.text)}</li>`).join('')}</ol>
<p class=mini style="font:12px Arial;color:#667">Webhook address for the Meta app (Webhooks, Page, field "leadgen"): <b>${esc(process.env.SITE_URL)}/webhook/meta-leads</b></p>
<p>${ready ? btn('/admin/ads/forms/connect', 'Connect the Page', st.lead_page_subscribed === '1' ? 'gry' : 'grn') + btn('/admin/ads/forms/create', st.leadform_id ? 'Create a new form' : 'Create the form', st.leadform_id ? 'gry' : 'grn') + btn('/admin/ads/forms/sweep', 'Collect leads now', 'gry') : 'Add META_ACCESS_TOKEN and META_PAGE_ID to .env first.'}</p>
${st.lead_sweep_error ? `<p class=warn>Last collection problem: ${esc(st.lead_sweep_error)}</p>` : ''}</div>
<div class=card><b>The form the agent creates</b><ul style="margin:6px 0 0;padding-left:20px"><li>Higher intent: people see their details once more before sending, so fewer sign up by accident.</li><li>Only shown to the people your ads target.</li><li>Three questions: first name, email, country.</li><li>A consent box they must tick, your privacy policy, and a thank-you screen telling them to confirm by email.</li><li>Every email is checked before anything is sent: typos fixed, throwaway and dead addresses left out.</li></ul></div>
${fs ? `<h3>Form leads against page leads (last 30 days)</h3><table class=t><tr><th>Where they signed up<th>Leads<th>Confirmed<th>Read the manual</tr>
<tr><td>Meta instant form<td>${fs.form.leads}<td>${fs.form.confirmed} (${rate(fs.form.confirmed, fs.form.leads)})<td>${fs.form.downloaded} (${rate(fs.form.downloaded, fs.form.leads)})</tr>
<tr><td>Your signup page (from Meta ads)<td>${fs.page.leads}<td>${fs.page.confirmed} (${rate(fs.page.confirmed, fs.page.leads)})<td>${fs.page.downloaded} (${rate(fs.page.downloaded, fs.page.leads)})</tr></table>
<p style="font:13px Arial">Cost per confirmed lead for each is on the <a href=/admin/ads/intel>Intelligence</a> page ("meta form" and "meta page").</p>
<h3>What happened to each lead (last 30 days)</h3>${fs.outcomes.length ? `<table class=t>${fs.outcomes.map(o => `<tr><td>${esc(OUT[o.outcome] || o.outcome)}<td>${o.n}</tr>`).join('')}</table>` : '<p>No form leads yet.</p>'}
${fs.reasons.length ? `<p><b>Why some were not added</b></p><table class=t>${fs.reasons.map(r => `<tr><td>${esc(r.detail)}<td>${r.n}</tr>`).join('')}</table>` : ''}
${fs.forms.length ? `<h3>Forms</h3><table class=t><tr><th>Form<th>Higher intent<th>Leads<th>Added<th>Confirmed</tr>${fs.forms.map(f => `<tr><td>${esc(f.name)}${f.form_id === st.leadform_id ? ' <span class=pill>used for new campaigns</span>' : ''}<td>${f.quality ? 'yes' : 'no'}<td>${f.leads}<td>${f.added}<td>${f.confirmed}</tr>`).join('')}</table>` : ''}
<div class=card><b>Teaching Meta what a good lead is</b><p>${fs.qualityReady ? `Meta has received ${fs.qualityEvents} confirmed form leads from us in 30 days. New form campaigns now use Meta's "conversion leads" goal: Meta looks for people who confirm, not just people who tap.` : `${fs.qualityEvents} of ${QUALITY_MIN} confirmed form leads reported to Meta in the last 30 days. Until then, new form campaigns aim for form fills, and every confirmation, download and sale is still sent back to Meta. Once there are enough, new campaigns switch to "conversion leads" by themselves.`}</p>
<p class=mini style="font:12px Arial;color:#667">In Meta Events Manager, set up the lead stages "Lead", "Confirmed email", "Read manual" and "Bought" for your dataset, and choose "Confirmed email" as the quality stage (the step Meta should find more of).</p></div>` : ''}`, 'Lead forms'));
  });
  post('/forms/connect', async (req, res) => {
    try { await platforms.meta.subscribePage(); const ok = await platforms.meta.pageSubscribed(); await saveSetting('lead_page_subscribed', ok ? '1' : '0');
      back(res, '/forms', ok ? 'Connected. Your Page now tells this server about every new lead.' : 'Meta accepted the request but the Page does not show the connection yet. Check the app\'s permissions.'); }
    catch (e) { back(res, '/forms', 'Could not connect the Page: ' + e.message); }
  });
  post('/forms/create', async (req, res) => {
    try { const f = await platforms.meta.createForm(formSpec()); await q(`INSERT INTO meta_forms(form_id,name,quality) VALUES($1,$2,true) ON CONFLICT(form_id) DO NOTHING`, [String(f.id), formSpec().name]);
      await saveSetting('leadform_id', String(f.id)); back(res, '/forms', 'Form created. New lead form campaigns will use it. Send a test lead with Meta\'s Lead Ads Testing Tool before spending money.'); }
    catch (e) { back(res, '/forms', 'Meta did not create the form: ' + e.message); }
  });
  post('/forms/sweep', async (req, res) => {
    try { const r = await sweepLeads(); await saveSetting('lead_sweep_error', ''); back(res, '/forms', r.skipped ? 'Not connected yet.' : `Checked ${r.forms} form(s): ${r.seen} recent lead(s), ${r.added} new.`); }
    catch (e) { await saveSetting('lead_sweep_error', String(e.message).slice(0, 300)); back(res, '/forms', 'Could not collect leads: ' + e.message); }
  });
  get('/audiences', async (req, res) => {
    const counts = {}; for (const [k, [, w]] of Object.entries(SEG)) counts[k] = num((await q(`SELECT count(*) n FROM subscribers WHERE ${w}`)).rows[0].n);
    const made = JSON.parse((await getSettings()).audiences || '[]');
    res.send(view(req, `<h2>Audiences</h2><p>Give Meta a list of your best people. It finds lookalikes, people similar to them, which is usually the cheapest way to reach more church leaders. Hashed emails only. People in the EU, UK and Switzerland are left out.</p>
<form method=post action=/admin/ads/audiences><label>Who to upload</label><select name=seg>${Object.entries(SEG).map(([k, [l]]) => `<option value=${k}>${esc(l)} (${counts[k]})</option>`).join('')}</select>
<label>Lookalike countries (comma separated)</label><input name=countries placeholder="Nigeria, Ghana, Kenya"><label>Lookalike size</label><select name=ratio><option value=0.01>1% (most similar)</option><option value=0.02>2%</option><option value=0.05>5% (widest)</option></select>
<div class=c><input type=checkbox name=ok value=1 required style="width:auto"><span>I confirm my privacy policy tells subscribers their email may be used to show them ads, and I have the right to upload this list.</span></div>
<button ${platforms.meta.configured() ? '' : 'disabled'}>Create audience and lookalikes</button></form>
<h3>Paste a list, for example your buyers</h3><p>For people who are not on your email list. The list goes to Meta only, hashed. It is not saved here, nobody is emailed and your running ads do not change.</p>
<form method=post action=/admin/ads/audiences/paste><label>Name</label><input name=name value="Buyers" maxlength=60><label>Emails (paste them in any form, one per line is fine)</label><textarea name=list rows=8 required></textarea>
<label>Lookalike countries (comma separated, optional)</label><input name=countries placeholder="Nigeria, Ghana, Kenya, South Africa"><label>Lookalike size</label><select name=ratio><option value=0.01>1% (most similar)</option><option value=0.02>2%</option><option value=0.05>5% (widest)</option></select>
<div class=c><input type=checkbox name=ok value=1 required style="width:auto"><span>I confirm these people gave me their email and I have the right to upload this list.</span></div>
<button ${platforms.meta.configured() ? '' : 'disabled'}>Send list to Meta</button></form>
${made.length ? `<h3>Created</h3><table class=t><tr><th>ID<th>What<th>Date</tr>${made.map(m => `<tr><td>${esc(m.id)}<td>${esc(m.name)}<td>${esc(m.at.slice(0, 10))}</tr>`).join('')}</table><p style="font:13px Arial">Paste a lookalike ID into an ad set (Campaigns, before launch).</p>` : ''}`));
  });
  post('/audiences', async (req, res) => {
    const b = req.body, seg = SEG[b.seg]; if (!seg || !b.ok) return back(res, '/audiences', 'Please tick the confirmation box.');
    const emails = (await q(`SELECT email, country FROM subscribers WHERE ${seg[1]}`)).rows.filter(r => !trackingBlocked(r.country)).map(r => r.email);
    if (emails.length < 100) return back(res, '/audiences', `Only ${emails.length} people qualify. Meta needs at least 100.`);
    const made = JSON.parse((await getSettings()).audiences || '[]'), at = new Date().toISOString();
    const id = await platforms.meta.createAudience(`${seg[0].split(' (')[0]} ${at.slice(0, 10)}`, emails); made.unshift({ id, name: `${seg[0].split(' (')[0]} (${emails.length} people)`, at });
    for (const c of String(b.countries || '').split(',').map(s => s.trim()).filter(Boolean)) { try { made.unshift({ id: await platforms.meta.createLookalike(id, c, +b.ratio || 0.01), name: `Lookalike ${Math.round((+b.ratio || 0.01) * 100)}% in ${c}`, at }); } catch (e) { made.unshift({ id: '-', name: `Lookalike ${c} failed: ${e.message}`.slice(0, 160), at }); } }
    await setSetting('audiences', JSON.stringify(made.slice(0, 30))); back(res, '/audiences', 'Audience created.');
  });
  post('/audiences/paste', async (req, res) => {
    const b = req.body; if (!b.ok) return back(res, '/audiences', 'Please tick the confirmation box.');
    const own = [parseFrom(process.env.FROM), process.env.ALERT_EMAIL, process.env.ADMIN_EMAIL, 'localchurchschool@gmail.com', 'ashwekevin70@gmail.com', 'pastorkevinashwe@gmail.com'];
    const L = cleanEmailList(b.list, own), title = String(b.name || 'Buyers').replace(/[^\w .-]/g, '').trim().slice(0, 60) || 'Buyers';
    const sum = `${L.emails.length} different people (${L.repeats} repeats removed, ${L.fixed} typos fixed, ${L.skipped} left out: yours or European)`;
    if (L.emails.length < 100) return back(res, '/audiences', `Only ${sum}. Meta needs at least 100.`);
    const made = JSON.parse((await getSettings()).audiences || '[]'), at = new Date().toISOString(), ratio = +b.ratio || 0.01;
    let id; try { id = await platforms.meta.createAudience(`${title} ${at.slice(0, 10)}`, L.emails); }
    catch (e) { return back(res, '/audiences', 'Meta did not take the list: ' + e.message + (/terms/i.test(e.message) ? ' Accept the Custom Audience terms in Meta Business settings, then try again.' : '')); }
    made.unshift({ id, name: `${title} (${L.emails.length} people)`, at });
    for (const c of String(b.countries || '').split(',').map(s => s.trim()).filter(Boolean)) { try { made.unshift({ id: await platforms.meta.createLookalike(id, c, ratio), name: `Lookalike ${Math.round(ratio * 100)}% of ${title} in ${c}`, at }); } catch (e) { made.unshift({ id: '-', name: `Lookalike ${c} failed: ${e.message}`.slice(0, 160), at }); } }
    await setSetting('audiences', JSON.stringify(made.slice(0, 30)));
    back(res, '/audiences', `Sent to Meta: ${sum}. Meta takes up to a few hours to match them and fill the lookalikes. Your running ads were not changed.`);
  });

  // ---- Knowledge: standing instructions the agent reads before every plan, ad and pack ----
  const STARTER = `WHO WE SERVE\n(Who your best subscribers are: roles, countries, church sizes, what keeps them up at night.)\n\nOUR MESSAGE AND TONE\n(How you want to sound: warm, plain, reverent, practical. Any scripture or doctrine the ads must respect.)\n\nWORDS TO USE\n\nWORDS AND IDEAS TO AVOID\n\nWHAT HAS WORKED\n(Messages, offers or countries that brought good subscribers.)\n\nWHAT HAS NOT WORKED\n\nOFFERS AND PRODUCTS\n(What the free kit is, what the paid bundle contains, prices, who it is for.)`;
  get('/knowledge', async (req, res) => {
    const k = (await getSettings()).knowledge || '';
    res.send(view(req, `<h2>Knowledge</h2><p>Write what the agent should know about your ministry. It reads this before it plans a campaign, writes an ad or makes a Google pack, so its work sounds like you. It cannot override the ad-policy rules, so it will never write wording that Meta rejects. Update it whenever you learn something.</p>
<form method=post action=/admin/ads/knowledge><textarea name=k rows=22 maxlength=6000>${esc(k || STARTER)}</textarea><div style="font:12px Arial;color:#667;margin:6px 0 10px">Up to 6,000 characters. Do not put passwords or private details of people here.</div><button>Save</button></form>`));
  });
  post('/knowledge', async (req, res) => { const k = String(req.body.k || '').trim().slice(0, 6000); await setSetting('knowledge', k === STARTER.trim() ? '' : k); back(res, '/knowledge', 'Saved. The agent will use this from the next plan or ad it writes.'); });

  // ---- Landing page tests ----
  get('/landing', async (req, res) => {
    const L = await engine.landingStats(), c = L.cmp, rate = v => (v.views ? (100 * v.confirmed / v.views).toFixed(1) + '%' : '–');
    res.send(view(req, `<h2>Landing page tests</h2><p>Visitors are shown one version of your signup page at random. The agent compares how many visitors end up confirming their email and proposes a winner when the difference is real (95% sure, at least 300 visitors each). Counting since ${esc(String(L.since).slice(0, 10))}.</p>
<table class=t><tr><th>Page<th>Showing<th>Visitors<th>Signups<th>Confirmed<th>Confirmed per visitor<th></tr>${L.list.map(v => `<tr><td><b>${esc(v.name)}</b>${v.headline ? `<br>${esc(v.headline)}<br><small>${esc(v.subhead || '')} [${esc(v.button || '')}]</small>` : '<br><small>The page as it is now</small>'}<br><small>Ad link: <code>${esc(process.env.SITE_URL || '')}/?v=${v.id}</code></small><td>${v.active ? '<b class=ok>Yes</b>' : 'No'}<td>${v.views}<td>${v.signups}<td>${v.confirmed}<td><b>${rate(v)}</b><td>${v.id === 0 ? btn('/admin/ads/landing/control', v.active ? 'Stop showing' : 'Show again', 'gry') : btn(`/admin/ads/landing/${v.id}/toggle`, v.active ? 'Stop showing' : 'Start showing', v.active ? 'gry' : 'grn') + btn(`/admin/ads/landing/${v.id}/delete`, 'Delete', 'red')}</tr>`).join('')}</table>
${c ? `<div class=card>${c.leader ? `Best so far: <b>${esc(c.leader.name)}</b>, ${Math.min(99, Math.round(c.confidence * 100))}% chance it is the best page. ` : ''}${!c.enough ? 'Not enough visitors yet for a fair verdict (300 per page). ' : c.confidence >= 0.99 && c.safe ? 'The agent will propose it as the winner in the next run. ' : 'Not sure enough yet. Keep it running. '}Pages doing better get more new visitors as the test goes on, and every page keeps at least a fair share.</div>` : '<div class=card>Switch on at least two pages (the original counts as one) to start a test.</div>'}
<p>${btn('/admin/ads/landing/ai', 'Ask the agent for 3 new ideas', 'grn')}${btn('/admin/ads/landing/fresh', 'Start counting fresh from today', 'gry')}</p>
<form method=post action=/admin/ads/landing/new><h3>Add a version yourself</h3><label>Name</label><input name=name required maxlength=40><label>Headline</label><input name=headline required maxlength=80><label>Line under it</label><textarea name=subhead rows=2 maxlength=200></textarea><label>Button words</label><input name=button maxlength=30><button>Add (not shown until you start it)</button></form>
<p style="font:13px Arial"><b>Matching a page to an ad:</b> use a version's "Ad link" as the ad's website address, so people land on a page that says what the ad said. Those visitors always see that version and are not counted in the test above, so the test stays fair. The agent writes ideas using your Knowledge page and the ad rules. Keep the promise honest: visitors confirm their email, then get the free kit. Visitors from a Facebook or Google ad keep seeing the same version on repeat visits.</p>`));
  });
  const lpDone = (res, m) => { clearLandingCache(); back(res, '/landing', m); };
  post('/landing/new', async (req, res) => { const b = req.body; await q('INSERT INTO lp_variants(name,headline,subhead,button) VALUES($1,$2,$3,$4)', [String(b.name).slice(0, 40), String(b.headline).slice(0, 80), String(b.subhead || '').slice(0, 200), String(b.button || '').slice(0, 30)]); lpDone(res, 'Added. Start showing it when ready.'); });
  post('/landing/ai', async (req, res) => { for (const v of await brain.writeLandingVariants(3)) await q('INSERT INTO lp_variants(name,headline,subhead,button) VALUES($1,$2,$3,$4)', [v.name, v.headline, v.subhead, v.button]); lpDone(res, '3 ideas added below. Read them, then start showing the ones you like.'); });
  post('/landing/fresh', async (req, res) => { await setSetting('lp_test_started', new Date().toISOString().slice(0, 10)); lpDone(res, 'Counting fresh from today.'); });
  post('/landing/control', async (req, res) => { const on = (await getSettings()).lp_control !== '0'; await setSetting('lp_control', on ? '0' : '1'); lpDone(res, on ? 'The original page is no longer shown.' : 'The original page is shown again.'); });
  post('/landing/:id/toggle', async (req, res) => { await q('UPDATE lp_variants SET active = NOT active WHERE id=$1', [req.params.id]); lpDone(res, 'Updated.'); });
  post('/landing/:id/delete', async (req, res) => { await q('DELETE FROM lp_variants WHERE id=$1', [req.params.id]); lpDone(res, 'Deleted.'); });

  // ---- Reports and settings ----
  get('/reports', async (req, res) => { const { rows } = await q('SELECT id, at, subject FROM ad_reports ORDER BY id DESC LIMIT 40'); res.send(view(req, `<h2>Reports</h2>${rows.length ? `<table class=t>${rows.map(x => `<tr><td>${new Date(x.at).toLocaleString('en-GB')}<td><a href=/admin/ads/reports/${x.id}>${esc(x.subject)}</a></tr>`).join('')}</table>` : '<p>No reports yet. They are created by the daily run.</p>'}`)); });
  get('/reports/:id', async (req, res) => { const { rows: [x] } = await q('SELECT * FROM ad_reports WHERE id=$1', [req.params.id]); if (!x) return res.sendStatus(404); res.send(view(req, x.html)); });
  get('/settings', async (req, res) => {
    const st = await getSettings();
    res.send(view(req, `<h2>Guardrails</h2><p>The agent can never go past these. Amounts are in naira. The agent changes them into your ad account currency (${esc(accountCurrency('meta'))}) when it sends them to Meta.</p><form method=post action=/admin/ads/settings>
<label><b>Mode</b></label><select name=mode><option value=dry_run ${st.mode !== 'live' ? 'selected' : ''}>Dry run (safe: proposes and simulates only)</option><option value=live ${st.mode === 'live' ? 'selected' : ''}>Live (real changes, real money)</option></select>
<div class=c><input type=checkbox name=confirm_live value=1 style="width:auto"><span>I understand Live mode changes real campaigns and spends real money, up to my daily cap.</span></div>
${FIELDS.map(([k, l, h]) => `<label>${esc(l)}</label><input name=${k} value="${esc(st[k])}"><input type=hidden name=o_${k} value="${esc(st[k])}"><div style="font:12px Arial;color:#667;margin:-8px 0 10px">${esc(h)}</div>`).join('')}<input type=hidden name=o_mode value="${esc(st.mode)}"><input type=hidden name=form_v value=2><button>Save settings</button></form>`));
  });
  post('/rates', async (req, res) => {
    const r = await engine.updateRates({ force: true });
    back(res, '', r.skipped?.[0] === 'all' ? 'Could not get a fresh rate. The old rate is kept.' : r.skipped?.length ? `Updated, except ${r.skipped.join(', ')} (see the note on the Overview).` : r.changed ? 'Exchange rates updated.' : 'Rates checked: no change.');
  });
  // Money settings above these are almost certainly a typo or a double conversion (naira).
  const TOO_HIGH = { daily_cap: 1000000, target_cpl: 100000, target_cpa: 1000000, shift_ceiling: 1000000 };
  post('/settings', async (req, res) => {
    const b = req.body, st = await getSettings(), errs = [];
    // Only the boxes you changed are saved, so a Settings page opened earlier cannot put old numbers back.
    if (b.form_v !== '2') return back(res, '/settings', 'This Settings page is out of date. Nothing was saved. Please reload the page and make your change again.');
    if (b.mode === 'live' && st.mode !== 'live' && !b.confirm_live) errs.push('Tick the box to switch to Live.');
    for (const [k, l] of FIELDS) {
      const v = String(b[k] ?? '').trim();
      if (k === 'report_to') { if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) errs.push(`${l}: not an email`); }
      else if (k === 'fx_rates') { try { const o = JSON.parse(v || '{}'); if (!o || typeof o !== 'object' || Array.isArray(o) || Object.entries(o).some(([c, n]) => !/^[A-Za-z]{3}$/.test(c) || !(+n > 0)) || !(+(o.USD ?? o.usd) > 0)) throw 0; } catch { errs.push(`${l}: must look like {"USD":1340} and include USD`); } }
      else if (k === 'fx_auto') { if (!['0', '1'].includes(v)) errs.push(`${l}: must be 1 or 0`); }
      else if (k === 'target_cpl_country') { try { const o = JSON.parse(v || '{}'); if (typeof o !== 'object' || Object.values(o).some(n => !(+n > 0))) throw 0; } catch { errs.push(`${l}: must look like {"Nigeria":1.5}`); } }
      else if (!(v !== '' && Number.isFinite(+v) && +v >= 0)) errs.push(`${l}: must be a number`);
      else if (TOO_HIGH[k] && +v > TOO_HIGH[k]) errs.push(`${l}: ₦${(+v).toLocaleString('en')} looks far too high (the most allowed is ₦${TOO_HIGH[k].toLocaleString('en')}). Nothing was saved.`);
      else if (k === 'overspend_x' && +v < OVERSPEND_FLOOR) errs.push(`${l}: must be at least ${OVERSPEND_FLOOR}. Meta can spend 75% over a daily budget on a normal day.`);
    }
    if (errs.length) return back(res, '/settings', errs.join(' | '));
    const changed = FIELDS.map(([k]) => k).filter(k => String(b[k] ?? '').trim() !== String(b['o_' + k] ?? '').trim());
    for (const k of changed) await setSetting(k, String(b[k]).trim());
    const mode = b.mode === 'live' ? 'live' : 'dry_run'; if (mode !== (b.o_mode === 'live' ? 'live' : 'dry_run')) { await setSetting('mode', mode); changed.push('mode'); }
    back(res, '/settings', changed.length ? `Saved: ${changed.length} change(s).` : 'Nothing changed.');
  });

  // ---- Ask the agent ----
  get('/ask', async (req, res) => {
    const { rows } = await q(`SELECT * FROM ad_chats ORDER BY id DESC LIMIT 15`);
    const chat = c => `<div class=card><b>You asked:</b> ${esc(c.question)}<p style="white-space:pre-wrap;margin:8px 0">${esc(c.answer)}</p>
${(c.actions || []).length ? `<p><b>Suggested changes</b> (waiting on the Overview for your approval):</p><ul>${c.actions.map(a => `<li>${esc(KIND[a.kind] || a.kind)} "${esc(a.target_name)}": ${esc(a.reason)}</li>`).join('')}</ul>` : ''}
${(c.lessons || []).map(l => `<form method=post action=/admin/ads/memory/add style="margin:4px 0"><input type=hidden name=text value="${esc(l)}"><input type=hidden name=source value=analyst><span style="font-size:13px">${esc(l)}</span> <button class="b gry">Remember this</button></form>`).join('')}
<small>${new Date(c.at).toLocaleString('en-GB')}</small></div>`;
    res.send(view(req, `<h2>Ask the agent</h2><p style="font:14px Arial">Ask anything about your ads in plain words. It knows your numbers, your ministry, your rules and everything it has learned. If it suggests a change, the change waits for your approval and still obeys every limit in Settings.</p>
<form method=post action=/admin/ads/ask class=card><label>Your question</label><textarea name=question rows=3 required maxlength=2000 style="width:100%" placeholder="e.g. Why did cost per subscriber go up this week? Where should I put another $10 a day? Which message works best in Ghana?"></textarea><button class=b onclick="this.textContent='Thinking... up to a minute'">Ask</button></form>
${brain.aiConfigured() ? '' : '<p class=warn>The AI analyst starts once ANTHROPIC_API_KEY is in .env.</p>'}${rows.map(chat).join('')}`, 'Ask the agent'));
  });
  post('/ask', async (req, res) => {
    const qn = String(req.body.question || '').trim(); if (!qn) return back(res, '/ask', 'Please type a question.');
    try { const r0 = await engine.ask(qn); back(res, '/ask', r0.ai === false ? r0.answer : r0.proposed.length ? `${r0.proposed.length} suggested change(s) are waiting for your approval on the Overview.` : ''); }
    catch (e) { back(res, '/ask', 'The agent could not answer just now: ' + e.message); }
  });

  // ---- Intelligence: problems, memory, angles, audiences ----
  get('/intel', async (req, res) => {
    const { rows: [refs] } = await q(`SELECT count(*) n, count(confirmed_at) c FROM subscribers WHERE lower(utm_source)='referral' AND created_at > now() - interval '30 days'`);
    const S = await settings(), st = await getSettings(), [an, mem, aud, ctx30, cm] = await Promise.all([q(`SELECT * FROM ad_anomalies WHERE resolved_at IS NULL OR resolved_at > now() - interval '7 days' ORDER BY resolved_at IS NULL DESC, id DESC LIMIT 40`),
      q(`SELECT * FROM ad_memory ORDER BY active DESC, (kind='rule') DESC, confidence DESC, updated_at DESC LIMIT 200`), audienceInsights(S), engine.buildContext({ ...S, lookback: 30 }), engine.creativeMemory(S)]);
    const ch = engine.channelBoard(ctx30.ads, S), cal = upcoming(new Date(), st.calendar_custom), DL = { style: 'Picture style', headline: 'Headline length', text: 'Main text length', button: 'Button', offer: 'Offer type' };
    let test = null; try { test = JSON.parse(st.selftest_last || 'null'); } catch {}
    const board = angleBoard(ctx30.ads, S), adv = { scale: '<b style="color:#2b7a3d">spend more</b>', cut: '<b class=warn>spend less</b>', hold: 'keep as is', learning: 'still learning' };
    const { rows: rev } = await q(`SELECT * FROM ad_actions WHERE reviewed_at IS NOT NULL ORDER BY reviewed_at DESC LIMIT 10`);
    res.send(view(req, `<h2>Intelligence</h2><p style="font:14px Arial">What the agent watches, what it has learned and what the numbers say. It checks every ${S.intraday_minutes} minutes and learns once a day.</p>
<div class=card><b>Self test</b> ${test ? `(last run ${new Date(test.at).toLocaleString('en-GB')}): <b class="${test.problems ? 'warn' : ''}">${esc(test.verdict)}</b>` : ': checks every part of the brain against the latest numbers. It changes nothing.'}
${btn('/admin/ads/selftest', 'Run self test now', 'grn')}${test ? `<table class=t style="margin-top:8px">${test.lines.map(l => `<tr><td><span class=pill style="background:${{ ok: '#d8f0dd', warn: '#fde9b5', problem: '#f4caca' }[l.level]}">${{ ok: 'OK', warn: 'note', problem: 'problem' }[l.level]}</span></td><td><b>${esc(l.name)}</b></td><td>${esc(l.detail)}</td></tr>`).join('')}</table>` : ''}</div>
<h3>Problems (${an.rows.filter(x => !x.resolved_at).length} open)</h3>${an.rows.length ? `<table class=t>${an.rows.map(x => `<tr><td>${x.resolved_at ? '<span class=pill>fixed</span>' : `<span class=pill style="background:${x.severity === 'high' ? '#f4caca' : '#fde9b5'}">${esc(x.severity)}</span>`}</td><td>${esc(x.message)}</td><td><small>first ${new Date(x.first_seen).toLocaleString('en-GB')}${x.resolved_at ? `<br>cleared ${new Date(x.resolved_at).toLocaleString('en-GB')}` : `<br>seen ${x.seen}x`}</small></td></tr>`).join('')}</table>` : '<p>Nothing wrong found.</p>'}
<h3>Long-term memory (${mem.rows.filter(m => m.active).length})</h3><p style="font:13px Arial">Rules you give here are always followed when it writes ads, plans campaigns and answers questions. Lessons come from its own reviews and the numbers; you can forget any of them.</p>
<form method=post action=/admin/ads/memory/add class=card><label>Teach the agent a rule or a lesson</label><input name=text required maxlength=600 placeholder="e.g. Never mention tithes in ads. Francophone countries respond better to French ads."><label style="display:flex;gap:8px;align-items:center;font-weight:normal"><input type=checkbox name=rule value=1 checked style="width:auto;margin:0"> This is a rule it must always follow</label><button class=b>Save</button></form>
${mem.rows.length ? `<table class=t>${mem.rows.map(m => `<tr style="${m.active ? '' : 'opacity:.5'}"><td><span class=pill>${esc(m.kind === 'rule' ? 'your rule' : m.source === 'review' ? 'review' : m.source === 'learned' ? 'from numbers' : m.source === 'analyst' ? 'from a chat' : 'lesson')}</span></td><td>${esc(m.text)}${m.evidence ? `<br><small>${esc(m.evidence)}</small>` : ''}</td><td>${m.kind === 'rule' ? '' : Math.round(m.confidence * 100) + '% sure'}</td><td>${btn(`/admin/ads/memory/${m.id}/${m.active ? 'forget' : 'restore'}`, m.active ? 'Forget' : 'Bring back', 'gry')}</td></tr>`).join('')}</table>` : '<p>Nothing learned yet. Lessons appear as results come in.</p>'}
<div class=card><b>Word of mouth</b><p>${+refs.n} signed up through a reader's share link in the last 30 days (${+refs.c} confirmed). These cost nothing. Every confirmed reader is invited to share, on the thank-you page and in the welcome email.</p></div>
${st.goal_text ? `<div class=card><b>Lead goal</b><p>${esc(st.goal_text)}</p></div>` : `<div class=card><b>Lead goal</b><p>Set a weekly lead goal in <a href=/admin/ads/settings>Settings</a>. The agent then tells you each day how far you are and what budget it needs.</p></div>`}
<h3>Meta and Google side by side (last 30 days)</h3>${ch.length ? `<table class=t><tr><th>Channel<th>Spent<th>Confirmed<th>Cost each<th>Read the manual<th>Bought<th>Sales<th>Profit<th>More money does more good here</tr>${ch.map(r => `<tr><td>${esc(r.platform)}<td>${money(r.spend)}<td>${r.confirmed}<td>${Number.isFinite(r.cpl) ? money(r.cpl) : '–'}<td>${pct(r.dl)}<td>${r.buyers}<td>${money(r.revenue)}<td class="${r.profit < 0 ? 'warn' : 'ok'}"><b>${money(r.profit)}</b><td><b>${ch.length > 1 ? Math.round(r.pBest * 100) + '%' : '–'}</b></tr>`).join('')}</table><p style="font:13px Arial">Judged on confirmed leads first, with a small extra for people who read the manual or buy. Profit is sales minus ad spend, before the cost of making or delivering what was sold.</p>` : '<p>No spend yet.</p>'}
<h3>Which messages work (angles, last 30 days)</h3>${board.length ? `<table class=t><tr><th>Angle<th>Ads<th>Spent<th>Confirmed<th>Cost each<th>Click rate<th>Chance it is the best</tr>${board.map(r => `<tr><td>${esc(r.angle)}<td>${r.ads}<td>${money(r.spend)}<td>${r.confirmed}<td>${Number.isFinite(r.cpl) ? money(r.cpl) : '–'}<td>${pct(r.ctr)}<td><b>${Math.round(r.pBest * 100)}%</b></tr>`).join('')}</table><p style="font:13px Arial">New ad versions build on the winners and keep testing one or two new ideas.</p>` : '<p>No ad results yet.</p>'}
<h3>Creative memory (last 90 days)</h3>${Object.values(cm.board).some(r => r.length) ? Object.entries(cm.board).filter(([, r]) => r.length).map(([d, rows]) => `<p style="font:13px Arial;margin:8px 0 2px"><b>${DL[d]}</b></p><table class=t>${rows.map(r => `<tr><td style="width:40%">${esc(r.value)}<td>${money(r.spend)}<td>${r.confirmed} confirmed<td>${Number.isFinite(r.cpl) ? money(r.cpl) + ' each' : '–'}<td>${r.confirmed ? Math.round(100 * r.downloaded / r.confirmed) + '% read it' : ''}<td><b>${rows.length > 1 ? Math.round(r.pBest * 100) + '%' : ''}</b></tr>`).join('')}</table>`).join('') : '<p>Appears once ads made by the agent have results.</p>'}
<h3>Calendar (now and the next 3 weeks)</h3>${cal.length ? `<ul style="font:14px Arial">${cal.map(c => `<li><span class=pill style="background:${c.kind === 'caution' ? '#fde9b5' : c.kind === 'opportunity' ? '#d8f0dd' : '#eee'}">${esc(c.kind)}</span> ${esc(seasonLine(c))}</li>`).join('')}</ul>` : '<p>Nothing special coming up.</p>'}
<form method=post action=/admin/ads/calendar class=card><label>Your own dates (a launch, a conference, a holiday where your readers live), one per line</label><textarea name=cal rows=4 style="width:100%" placeholder="2027-03-10 | Pastors conference in Lagos | good time to advertise&#10;2027-04-01 to 2027-04-03 | Easter retreat | busy, hold budgets">${esc(st.calendar_custom || '')}</textarea><small>Write "busy", "hold" or "caution" in the note for dates when ads should be judged gently.</small><br><button class=b>Save dates</button></form>
<h3>Countries (last 30 days)</h3>${aud.countries.length ? `<table class=t><tr><th>Country<th>Channel<th>Spent<th>Signups<th>Confirmed<th>Cost each<th>Downloaded<th>Bought<th>Advice</tr>${aud.countries.map(c => `<tr><td>${esc(c.country)}${c.lowQuality ? '<br><small class=warn>many never confirm</small>' : ''}<td>${esc(c.platform)}<td>${money(c.spend)}<td>${c.signups}<td>${c.confirmed}<td>${Number.isFinite(c.cpl) ? money(c.cpl) : '–'} <small>(target ${money(c.target)})</small><td>${c.downloaded}<td>${c.buyers}<td>${adv[c.advice]}</tr>`).join('')}</table>` : '<p>No country results yet. They appear after the first sync with Meta.</p>'}
<h3>Age and gender (each platform's own numbers)</h3>${aud.ages.length ? `<table class=t><tr><th>Who<th>Channel<th>Spent<th>Click rate<th>Platform leads<th>Cost per platform lead</tr>${aud.ages.slice(0, 20).map(a => `<tr><td>${esc(a.gender)} ${esc(a.age)}<td>${esc(a.platform)}<td>${money(a.spend)}<td>${pct(a.ctr)}<td>${a.leads}<td>${Number.isFinite(a.cpl) ? money(a.cpl) : '–'}</tr>`).join('')}</table>` : '<p>No age data yet.</p>'}
<h3>Where your list lives</h3>${aud.lists.length ? `<table class=t><tr><th>Country<th>Subscribed<th>Downloaded<th>Bought</tr>${aud.lists.map(l => `<tr><td>${esc(l.country)}<td>${l.n}<td>${l.downloaded}<td>${l.buyers}</tr>`).join('')}</table>` : ''}
<h3>How its past decisions turned out</h3>${rev.length ? `<table class=t>${rev.map(a => `<tr><td>${esc(KIND[a.kind] || a.kind)} "${esc(a.target_name || '')}"<td>${esc(a.outcome?.v || '')}<td><small>${a.outcome?.before ? `before: ${money(+a.outcome.before.spend)}, ${a.outcome.before.confirmed} confirmed. after: ${money(+a.outcome.after.spend)}, ${a.outcome.after.confirmed} confirmed` : ''}</small></tr>`).join('')}</table>` : '<p>Each change is reviewed 7 days after it was made.</p>'}`, 'Intelligence'));
  });
  post('/selftest', async (req, res) => { const r0 = await selfTest(); await saveSetting('selftest_last', JSON.stringify(r0)); back(res, '/intel', 'Self test: ' + r0.verdict); });
  post('/calendar', async (req, res) => { await saveSetting('calendar_custom', String(req.body.cal || '').slice(0, 5000)); back(res, '/intel', 'Dates saved. The agent reads them on every run.'); });
  post('/memory/add', async (req, res) => { const m = await remember({ text: req.body.text, kind: req.body.rule ? 'rule' : 'lesson', source: req.body.source === 'analyst' ? 'analyst' : 'owner', confidence: 0.9 });
    back(res, req.body.source === 'analyst' ? '/ask' : '/intel', m ? 'Saved to the agent\'s memory.' : 'That is too short to remember.'); });
  post('/memory/:id/:op', async (req, res) => { await (req.params.op === 'forget' ? forget : restore)(req.params.id); back(res, '/intel', req.params.op === 'forget' ? 'Forgotten. It will not be used any more.' : 'Brought back.'); });
  return r;
}
