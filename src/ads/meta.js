// Meta Marketing API: Facebook + Instagram. No database in here, only calls to Meta.
import { sha, isoFromName, nameFromIso, num, round2 } from './util.js';
const E = () => process.env, V = () => E().META_API_VERSION || 'v23.0';
const act = () => 'act_' + String(E().META_AD_ACCOUNT_ID || '').replace(/^act_/, '');
export const configured = () => !!(E().META_ACCESS_TOKEN && E().META_AD_ACCOUNT_ID);
export const capiConfigured = () => !!(E().META_ACCESS_TOKEN && E().META_PIXEL_ID);

async function call(method, path, params = {}) {
  const url = new URL(`https://graph.facebook.com/${V()}/${path}`), p = { ...params, access_token: E().META_ACCESS_TOKEN };
  const enc = v => (v !== null && typeof v === 'object' ? JSON.stringify(v) : String(v));
  let opts = { method };
  if (method === 'GET') for (const [k, v] of Object.entries(p)) url.searchParams.set(k, enc(v));
  else opts = { method, body: new URLSearchParams(Object.entries(p).filter(([, v]) => v !== undefined).map(([k, v]) => [k, enc(v)])) };
  const r = await fetch(url, opts), j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(`Meta: ${j.error?.error_user_msg || j.error?.message || r.status} (code ${j.error?.code ?? '?'}${j.error?.error_subcode ? '/' + j.error.error_subcode : ''})`);
  return j;
}
async function all(path, params) { // follows Meta's paging links
  const out = []; let j = await call('GET', path, { limit: 200, ...params });
  for (let i = 0; i < 50; i++) {
    out.push(...(j.data || [])); if (!j.paging?.next) break;
    const r = await fetch(j.paging.next); j = await r.json(); if (j.error) throw new Error('Meta: ' + j.error.message);
  }
  return out;
}
export const normStatus = s => s === 'ACTIVE' ? 'ACTIVE' : /PAUSED/.test(s || '') ? 'PAUSED' : /DISAPPROVED|WITH_ISSUES/.test(s || '') ? 'ISSUE' : /ARCHIVED|DELETED/.test(s || '') ? 'GONE' : 'OTHER';
let FACTOR = 100, info = null; // smallest currency unit per 1 (cents for USD, none for JPY)
export async function accountInfo() {
  if (info) return info;
  const j = await call('GET', act(), { fields: 'currency,timezone_name,name' }); let d = 2;
  try { d = new Intl.NumberFormat('en', { style: 'currency', currency: j.currency }).resolvedOptions().maximumFractionDigits; } catch {}
  FACTOR = 10 ** d; info = { currency: j.currency, timezone: j.timezone_name, name: j.name }; return info;
}
const minor = v => (v === undefined || v === null || v === '' ? null : round2(num(v) / FACTOR));

export async function entities() {
  await accountInfo();
  const [camps, sets, ads] = await Promise.all([
    all(`${act()}/campaigns`, { fields: 'id,name,effective_status,daily_budget' }),
    all(`${act()}/adsets`, { fields: 'id,name,effective_status,daily_budget,campaign_id,targeting{geo_locations}' }),
    all(`${act()}/ads`, { fields: 'id,name,effective_status,adset_id,campaign_id,creative{id}' }),
  ]);
  const out = [], cbo = new Map(camps.map(c => [c.id, minor(c.daily_budget)])), setBy = new Map(sets.map(s => [s.id, s]));
  for (const c of camps) out.push({ platform: 'meta', kind: 'campaign', ext_id: c.id, name: c.name, status: normStatus(c.effective_status), campaign_ext: c.id, holder_ext: null, daily_budget: minor(c.daily_budget), countries: [], extra: {} });
  for (const s of sets) out.push({ platform: 'meta', kind: 'adset', ext_id: s.id, name: s.name, status: normStatus(s.effective_status), campaign_ext: s.campaign_id, holder_ext: null, daily_budget: minor(s.daily_budget), countries: (s.targeting?.geo_locations?.countries || []).map(nameFromIso), extra: {} });
  for (const a of ads) {
    const s = setBy.get(a.adset_id), holder = s && minor(s.daily_budget) ? s.id : cbo.get(a.campaign_id) ? a.campaign_id : a.adset_id;
    out.push({ platform: 'meta', kind: 'ad', ext_id: a.id, name: a.name, status: normStatus(a.effective_status), campaign_ext: a.campaign_id, holder_ext: holder, daily_budget: null, countries: (s?.targeting?.geo_locations?.countries || []).map(nameFromIso), extra: { adset: a.adset_id, creative: a.creative?.id || null } });
  }
  return out.filter(e => e.status !== 'GONE');
}

const salesOf = r => num(['omni_purchase', 'purchase', 'offsite_conversion.fb_pixel_purchase'].map(t => (r.actions || []).find(a => a.action_type === t)?.value).find(v => v !== undefined));
const leadsOf = r => num((r.actions || []).find(a => a.action_type === 'lead')?.value ?? (r.actions || []).find(a => a.action_type === 'offsite_conversion.fb_pixel_lead')?.value);
export async function metrics(since, until) {
  const base = { level: 'ad', time_increment: 1, time_range: { since, until }, fields: 'ad_id,campaign_id,spend,impressions,clicks,reach,frequency,actions' };
  const [plain, split] = await Promise.all([all(`${act()}/insights`, base), all(`${act()}/insights`, { ...base, breakdowns: 'publisher_platform' })]);
  const row = (dim, r, key) => ({ day: r.date_start, platform: 'meta', dim, campaign_ext: r.campaign_id, ad_ext: r.ad_id, key, spend: num(r.spend), impressions: num(r.impressions), clicks: num(r.clicks), platform_leads: leadsOf(r), platform_sales: salesOf(r), reach: num(r.reach), frequency: num(r.frequency) });
  // Audience breakdowns per ad set: country, and age with gender. If Meta refuses them, the main numbers still sync.
  const ab = { ...base, level: 'adset', fields: 'adset_id,campaign_id,spend,impressions,clicks,reach,frequency,actions' };
  const [geo, demo] = await Promise.all([all(`${act()}/insights`, { ...ab, breakdowns: 'country' }).catch(() => []), all(`${act()}/insights`, { ...ab, breakdowns: 'age,gender' }).catch(() => [])]);
  const arow = (dim, r, key) => ({ ...row(dim, { ...r, ad_id: r.adset_id }, key) });
  return [...plain.map(r => row('ad', r, '')), ...split.map(r => row('placement', r, r.publisher_platform || '')),
    ...geo.map(r => arow('country', r, r.country || '')), ...demo.map(r => arow('age_gender', r, `${r.age || '?'}|${r.gender || '?'}`))];
}
export async function setStatus(e, status) { await call('POST', e.ext_id, { status }); }
export async function setBudget(e, amount) { await accountInfo(); await call('POST', e.ext_id, { daily_budget: Math.round(amount * FACTOR) }); }
// Cost cap: Meta tries to keep the average cost per result near this amount (it may spend less of the budget to do so).
export async function setBid(e, amount) { await accountInfo(); await call('POST', e.ext_id, amount ? { bid_strategy: 'COST_CAP', bid_amount: Math.round(amount * FACTOR) } : { bid_strategy: 'LOWEST_COST_WITHOUT_CAP' }); }

// Conversions API: tells Meta about each CONFIRMED subscriber so it can find more people like them.
export async function sendLead(s, siteUrl) {
  const E_ = E(), ua = s.user_agent, ip = s.consent_ip, first = String(s.name || '').trim().split(/\s+/)[0], iso = isoFromName(s.country);
  const user = { em: [sha(s.email)], ...(first ? { fn: [sha(first)] } : {}), ...(iso ? { country: [sha(iso)] } : {}), ...(ip ? { client_ip_address: ip } : {}), ...(ua ? { client_user_agent: ua } : {}), ...(s.fbc ? { fbc: s.fbc } : {}), ...(s.fbp ? { fbp: s.fbp } : {}), external_id: [sha(s.id)] };
  const src = String(s.landing_url || '').startsWith(siteUrl) ? s.landing_url : siteUrl;
  await call('POST', `${E_.META_PIXEL_ID}/events`, {
    data: [{ event_name: 'Lead', event_time: Math.floor(new Date(s.confirmed_at || Date.now()).getTime() / 1000), event_id: 'lead-' + s.id, action_source: 'website', event_source_url: src, user_data: user, custom_data: { content_name: E_.LEAD_MAGNET_NAME || 'Lead magnet' } }],
    ...(E_.META_TEST_EVENT_CODE ? { test_event_code: E_.META_TEST_EVENT_CODE } : {}),
  });
}

// Audiences: upload your best people (hashed) and let Meta find lookalikes.
export async function createAudience(name, emails) {
  const a = await call('POST', `${act()}/customaudiences`, { name, subtype: 'CUSTOM', description: 'Created by the Lead Engine ads agent', customer_file_source: 'USER_PROVIDED_ONLY' });
  for (let i = 0; i < emails.length; i += 10000)
    await call('POST', `${a.id}/users`, { payload: { schema: 'EMAIL_SHA256', data: emails.slice(i, i + 10000).map(sha) } });
  return a.id;
}
export async function createLookalike(originId, country, ratio = 0.01) {
  const iso = isoFromName(country); if (!iso) throw new Error('Unknown country ' + country);
  return (await call('POST', `${act()}/customaudiences`, { name: `Lookalike ${iso} ${Math.round(ratio * 100)}% of ${originId}`, subtype: 'LOOKALIKE', origin_audience_id: originId, lookalike_spec: { type: 'custom_ratio', ratio, country: iso } })).id;
}

// Creates a whole campaign. The campaign starts PAUSED, so nothing spends until you approve the "go live" step.
export async function launch({ campaign, creatives, siteUrl, image }) {
  const ctaFor = (cr, g) => (g === 'leads' ? cr.cta || 'DOWNLOAD' : cr.cta === 'SIGN_UP' ? 'SIGN_UP' : 'LEARN_MORE');
  const E_ = E(), plan = campaign.plan || {}, tags = 'utm_source=meta&utm_medium=paid&utm_campaign={{campaign.id}}&utm_content={{ad.id}}&utm_term={{placement}}';
  await accountInfo(); const goal = campaign.goal || 'leads', OBJ = { leads: 'OUTCOME_LEADS', sales: 'OUTCOME_SALES', awareness: 'OUTCOME_AWARENESS' }[goal] || 'OUTCOME_LEADS';
  const c = await call('POST', `${act()}/campaigns`, { name: campaign.name, objective: OBJ, status: 'PAUSED', special_ad_categories: [], buying_type: 'AUCTION', is_adset_budget_sharing_enabled: false });
  const hashes = new Map(), made = { campaign_id: c.id, adsets: [], ads: {}, creatives: {} };
  for (const cr of creatives) { // upload each picture once
    const bytes = await image(cr); const up = await call('POST', `${act()}/adimages`, { bytes: bytes.toString('base64') });
    hashes.set(cr.id, Object.values(up.images || {})[0]?.hash); if (!hashes.get(cr.id)) throw new Error('Meta did not return an image hash');
  }
  for (const a of plan.adsets) {
    const geo = a.countries.map(isoFromName).filter(Boolean); if (!geo.length) throw new Error(`Ad set "${a.name}" has no valid country`);
    const interests = [];
    for (const name of (a.interests || []).slice(0, 8)) {
      const r = await call('GET', 'search', { type: 'adinterest', q: name, limit: 1 }).catch(() => ({ data: [] }));
      if (r.data?.[0]) interests.push({ id: r.data[0].id, name: r.data[0].name });
    }
    const adv = plan.advantage_audience !== false, lo = a.age_min || 28, hi = a.age_max || 65;
    // With Advantage+ audience Meta only accepts a minimum age of 18 to 25 and fixes the maximum at 65.
    // Our real age range is then sent as a suggestion (age_range), and interests become suggestions too.
    const ages = adv ? { age_min: Math.min(25, lo), age_range: [lo, hi] } : { age_min: lo, age_max: hi };
    const targeting = { geo_locations: { countries: geo, location_types: ['home', 'recent'] }, ...ages,
      publisher_platforms: a.placements || ['facebook', 'instagram'], targeting_automation: { advantage_audience: adv ? 1 : 0 },
      ...(interests.length ? { flexible_spec: [{ interests }] } : {}), ...(a.audience_ids?.length ? { custom_audiences: a.audience_ids.map(id => ({ id })) } : {}) };
    const goalFields = goal === 'awareness' ? { optimization_goal: 'REACH' } : { optimization_goal: 'OFFSITE_CONVERSIONS', destination_type: 'WEBSITE', promoted_object: { pixel_id: E_.META_PIXEL_ID, custom_event_type: goal === 'sales' ? 'PURCHASE' : 'LEAD' } };
    const s = await call('POST', `${act()}/adsets`, { name: a.name, campaign_id: c.id, daily_budget: Math.round(a.daily_budget * FACTOR), billing_event: 'IMPRESSIONS', ...goalFields,
      bid_strategy: 'LOWEST_COST_WITHOUT_CAP', targeting, status: 'ACTIVE' });
    made.adsets.push(s.id);
    for (const cr of creatives) {
      if (!made.creatives[cr.id]) { // one creative object per ad, reused across ad sets
        const link_data = { message: cr.primary_text, link: siteUrl, name: cr.headline, description: cr.description || undefined, image_hash: hashes.get(cr.id), call_to_action: { type: ctaFor(cr, goal), value: { link: siteUrl } } };
        made.creatives[cr.id] = (await call('POST', `${act()}/adcreatives`, { name: `${campaign.name} | ${cr.angle || cr.id}`, url_tags: tags,
          object_story_spec: { page_id: E_.META_PAGE_ID, ...(E_.META_IG_USER_ID ? { instagram_user_id: E_.META_IG_USER_ID } : {}), link_data } })).id;
      }
      const ad = await call('POST', `${act()}/ads`, { name: `${a.name} | ${cr.angle || cr.id}`, adset_id: s.id, creative: { creative_id: made.creatives[cr.id] }, status: 'ACTIVE' });
      (made.ads[cr.id] ||= []).push(ad.id);
    }
  }
  return made;
}
export const name = 'meta';

// Adds new ads to ad sets that are already running (used when you approve fresh ad versions for a live campaign).
export async function addAds({ campaign, adsetIds, creatives, siteUrl, image }) {
  const E_ = E(), tags = 'utm_source=meta&utm_medium=paid&utm_campaign={{campaign.id}}&utm_content={{ad.id}}&utm_term={{placement}}', made = {};
  for (const cr of creatives) {
    const up = await call('POST', `${act()}/adimages`, { bytes: (await image(cr)).toString('base64') }), hash = Object.values(up.images || {})[0]?.hash;
    if (!hash) throw new Error('Meta did not return an image hash');
    const link_data = { message: cr.primary_text, link: siteUrl, name: cr.headline, description: cr.description || undefined, image_hash: hash, call_to_action: { type: (campaign.goal || 'leads') === 'leads' ? cr.cta || 'DOWNLOAD' : 'LEARN_MORE', value: { link: siteUrl } } };
    const creative = await call('POST', `${act()}/adcreatives`, { name: `${campaign.name} | ${cr.angle || cr.id}`, url_tags: tags, object_story_spec: { page_id: E_.META_PAGE_ID, ...(E_.META_IG_USER_ID ? { instagram_user_id: E_.META_IG_USER_ID } : {}), link_data } });
    for (const adset_id of adsetIds) (made[cr.id] ||= []).push((await call('POST', `${act()}/ads`, { name: `${campaign.name} | ${cr.angle || cr.id}`, adset_id, creative: { creative_id: creative.id }, status: 'ACTIVE' })).id);
  }
  return made;
}

// Tells Meta about a sale so it can match it to the ad that was clicked (needs value and currency).
export async function sendPurchase(s, p, siteUrl) {
  if (!(p.amount > 0) || !p.currency) return false;
  const first = String(s.name || '').trim().split(/\s+/)[0], iso = isoFromName(s.country);
  const user = { em: [sha(s.email)], ...(first ? { fn: [sha(first)] } : {}), ...(iso ? { country: [sha(iso)] } : {}), ...(s.fbc ? { fbc: s.fbc } : {}), ...(s.fbp ? { fbp: s.fbp } : {}), external_id: [sha(s.id)] };
  await call('POST', `${E().META_PIXEL_ID}/events`, { data: [{ event_name: 'Purchase', event_time: Math.floor(Date.now() / 1000), event_id: p.event_id || `purchase-${s.id}-${Date.now()}`, action_source: 'website', event_source_url: process.env.SALES_URL || siteUrl, user_data: user, custom_data: { value: p.amount, currency: String(p.currency).toUpperCase(), content_name: p.product || 'purchase' } }], ...(E().META_TEST_EVENT_CODE ? { test_event_code: E().META_TEST_EVENT_CODE } : {}) });
  return true;
}
