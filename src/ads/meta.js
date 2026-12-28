// Meta Marketing API: Facebook + Instagram. No database in here, only calls to Meta.
import { sha, isoFromName, nameFromIso, num, round2 } from './util.js';
import { givenName } from '../util.js';
const E = () => process.env, V = () => E().META_API_VERSION || 'v23.0';
const act = () => 'act_' + String(E().META_AD_ACCOUNT_ID || '').replace(/^act_/, '');
export const configured = () => !!(E().META_ACCESS_TOKEN && E().META_AD_ACCOUNT_ID);
export const capiConfigured = () => !!(E().META_ACCESS_TOKEN && E().META_PIXEL_ID);

async function call(method, path, params = {}, token) {
  const url = new URL(`https://graph.facebook.com/${V()}/${path}`), p = { ...params, access_token: token || E().META_ACCESS_TOKEN };
  const enc = v => (v !== null && typeof v === 'object' ? JSON.stringify(v) : String(v));
  let opts = { method };
  if (method === 'GET') for (const [k, v] of Object.entries(p)) url.searchParams.set(k, enc(v));
  else opts = { method, body: new URLSearchParams(Object.entries(p).filter(([, v]) => v !== undefined).map(([k, v]) => [k, enc(v)])) };
  const r = await fetch(url, opts), j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(`Meta: ${j.error?.error_user_msg || j.error?.message || r.status} (code ${j.error?.code ?? '?'}${j.error?.error_subcode ? '/' + j.error.error_subcode : ''})`);
  return j;
}
async function all(path, params, token) { // follows Meta's paging links
  const out = []; let j = await call('GET', path, { limit: 200, ...params }, token);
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
    all(`${act()}/adsets`, { fields: 'id,name,effective_status,daily_budget,campaign_id,destination_type,targeting{geo_locations}' }),
    all(`${act()}/ads`, { fields: 'id,name,effective_status,adset_id,campaign_id,creative{id}' }),
  ]);
  const out = [], cbo = new Map(camps.map(c => [c.id, minor(c.daily_budget)])), setBy = new Map(sets.map(s => [s.id, s]));
  for (const c of camps) out.push({ platform: 'meta', kind: 'campaign', ext_id: c.id, name: c.name, status: normStatus(c.effective_status), campaign_ext: c.id, holder_ext: null, daily_budget: minor(c.daily_budget), countries: [], extra: {} });
  for (const s of sets) out.push({ platform: 'meta', kind: 'adset', ext_id: s.id, name: s.name, status: normStatus(s.effective_status), campaign_ext: s.campaign_id, holder_ext: null, daily_budget: minor(s.daily_budget), countries: (s.targeting?.geo_locations?.countries || []).map(nameFromIso), extra: {} });
  for (const a of ads) {
    const s = setBy.get(a.adset_id), holder = s && minor(s.daily_budget) ? s.id : cbo.get(a.campaign_id) ? a.campaign_id : a.adset_id;
    out.push({ platform: 'meta', kind: 'ad', ext_id: a.id, name: a.name, status: normStatus(a.effective_status), campaign_ext: a.campaign_id, holder_ext: holder, daily_budget: null, countries: (s?.targeting?.geo_locations?.countries || []).map(nameFromIso), extra: { adset: a.adset_id, creative: a.creative?.id || null, ...(s?.destination_type === 'ON_AD' ? { form: true } : {}) } });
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
// What the whole ad account spent on one day (YYYY-MM-DD, in the ad account's own time zone), read live from Meta.
export async function daySpend(day) {
  const j = await call('GET', `${act()}/insights`, { level: 'account', time_range: { since: day, until: day }, fields: 'spend,account_currency' });
  const r = j.data?.[0]; return { spend: +(r?.spend || 0), currency: r?.account_currency || (await accountInfo()).currency };
}
export async function setStatus(e, status) { await call('POST', e.ext_id, { status }); }
export async function setBudget(e, amount) { await accountInfo(); await call('POST', e.ext_id, { daily_budget: Math.round(amount * FACTOR) }); }
// Cost cap: Meta tries to keep the average cost per result near this amount (it may spend less of the budget to do so).
export async function setBid(e, amount) { await accountInfo(); await call('POST', e.ext_id, amount ? { bid_strategy: 'COST_CAP', bid_amount: Math.round(amount * FACTOR) } : { bid_strategy: 'LOWEST_COST_WITHOUT_CAP' }); }

// Conversions API: tells Meta about each CONFIRMED subscriber so it can find more people like them.
export async function sendLead(s, siteUrl) {
  const E_ = E(), ua = s.user_agent, ip = s.consent_ip, first = givenName(s.name).toLowerCase(), iso = isoFromName(s.country);
  const user = { em: [sha(s.email)], ...(first ? { fn: [sha(first)] } : {}), ...(iso ? { country: [sha(iso)] } : {}), ...(ip ? { client_ip_address: ip } : {}), ...(ua ? { client_user_agent: ua } : {}), ...(s.fbc ? { fbc: s.fbc } : {}), ...(s.fbp ? { fbp: s.fbp } : {}), external_id: [sha(s.id)] };
  // Meta limits what our site may share ("core setup"): no web address details after the domain and no custom details, so the page address is sent without them.
  const src = (String(s.landing_url || '').startsWith(siteUrl) ? s.landing_url : siteUrl).split(/[?#]/)[0];
  await call('POST', `${E_.META_PIXEL_ID}/events`, {
    data: [{ event_name: 'Lead', event_time: Math.floor(new Date(s.confirmed_at || Date.now()).getTime() / 1000), event_id: 'lead-' + s.id, action_source: 'website', event_source_url: src, user_data: user }],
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
// People who engaged with the Facebook Page or its ads (reacted, commented, saved, clicked) in the last `days` days.
export async function createPageEngagers(name, days = 90) {
  return (await call('POST', `${act()}/customaudiences`, { name, description: 'Created by the Lead Engine ads agent', prefill: true,
    rule: JSON.stringify({ inclusions: { operator: 'or', rules: [{ event_sources: [{ type: 'page', id: String(E().META_PAGE_ID) }], retention_seconds: days * 86400,
      filter: { operator: 'and', filters: [{ field: 'event', operator: 'eq', value: 'page_engaged' }] } }] } }) })).id;
}
export async function createLookalike(originId, country, ratio = 0.01) {
  const iso = isoFromName(country); if (!iso) throw new Error('Unknown country ' + country);
  return (await call('POST', `${act()}/customaudiences`, { name: `Lookalike ${iso} ${Math.round(ratio * 100)}% of ${originId}`, subtype: 'LOOKALIKE', origin_audience_id: originId, lookalike_spec: { type: 'custom_ratio', ratio } })).id; // since v27 Meta takes no country here: the ad set's own targeting sets where it shows
}

// One ad's creative on Meta. With a tall picture (story_image_url) Meta shows the 4:5 picture in feeds
// and the 9:16 picture in Stories and Reels (placement asset customization). If Meta refuses that,
// the ad is made with the single picture everywhere, so a launch never fails because of it.
const STORY_RULES = { feed: { publisher_platforms: ['facebook', 'instagram'], facebook_positions: ['feed', 'marketplace', 'video_feeds', 'search'], instagram_positions: ['stream', 'explore', 'explore_home', 'profile_feed'] },
  story: { publisher_platforms: ['facebook', 'instagram'], facebook_positions: ['story', 'facebook_reels'], instagram_positions: ['story', 'reels'] } };
// Instagram ads need an Instagram identity. In order: META_IG_USER_ID, the Instagram account linked to the Page,
// or the Page's own "page-backed" Instagram account (made if missing). null means none: the ads then run on Facebook only.
let igId;
export async function igIdentity() {
  if (E().META_IG_USER_ID) return E().META_IG_USER_ID;
  if (igId) return igId;
  const pg = E().META_PAGE_ID; if (!pg) return null; let id = null, pt;
  try { const p = await call('GET', pg, { fields: 'instagram_business_account,access_token' }); id = p.instagram_business_account?.id || null; pt = p.access_token; } catch {}
  if (!id) try { id = (await call('GET', `${pg}/page_backed_instagram_accounts`, {}, pt)).data?.[0]?.id || null; } catch {}
  if (!id) try { id = (await call('POST', `${pg}/page_backed_instagram_accounts`, {}, pt)).id || null; } catch (e) { console.error('No Instagram identity for ads:', e.message); }
  return (igId = id);
}
// Read-only: which Page and Instagram identity each ad of a campaign runs under, and where its delivery is allowed.
export async function adIdentities(campaignExt) {
  const ads = await all(`${campaignExt}/ads`, { fields: 'name,effective_status,creative{object_story_spec{page_id,instagram_user_id,instagram_actor_id},instagram_user_id,instagram_actor_id}' });
  const pg = await call('GET', E().META_PAGE_ID, { fields: 'name,instagram_business_account{id,username}' }).catch(e => ({ error: e.message }));
  const names = {};
  const out = ads.map(a => { const c = a.creative || {}, o = c.object_story_spec || {};
    return { ad: a.name, status: a.effective_status, page_id: o.page_id || null, instagram_id: o.instagram_user_id || c.instagram_user_id || o.instagram_actor_id || c.instagram_actor_id || null }; });
  for (const id of new Set(out.map(x => x.instagram_id).filter(Boolean)))
    names[id] = await call('GET', id, { fields: 'username' }).then(j => j.username || null).catch(() => null);
  const set = (await all(`${campaignExt}/adsets`, { fields: 'targeting{publisher_platforms}' }).catch(() => []))[0];
  return { page: pg.error ? { error: pg.error } : { name: pg.name, linked_instagram: pg.instagram_business_account || null },
    placements: set?.targeting?.publisher_platforms || 'Advantage+ (all)', ads: out.map(x => ({ ...x, instagram_username: x.instagram_id ? names[x.instagram_id] : null })) };
}
export const _resetIg = () => { igId = undefined; };
const fbOnly = r => ({ publisher_platforms: ['facebook'], facebook_positions: r.facebook_positions });
export function placementSpec({ cr, feedHash, storyHash, link, cta, ig = true }) {
  return { images: [{ hash: feedHash, adlabels: [{ name: 'feed' }] }, { hash: storyHash, adlabels: [{ name: 'story' }] }],
    bodies: [{ text: cr.primary_text }], titles: [{ text: cr.headline }], ...(cr.description ? { descriptions: [{ text: cr.description }] } : {}),
    link_urls: [{ website_url: link }], call_to_action_types: [cta], ad_formats: ['SINGLE_IMAGE'], optimization_type: 'PLACEMENT',
    asset_customization_rules: [{ customization_spec: ig ? STORY_RULES.story : fbOnly(STORY_RULES.story), image_label: { name: 'story' }, priority: 1 },
      { customization_spec: ig ? STORY_RULES.feed : fbOnly(STORY_RULES.feed), image_label: { name: 'feed' }, priority: 2 },
      { customization_spec: { age_min: 13, age_max: 65 }, image_label: { name: 'feed' }, priority: 3 }] }; // default rule for any other placement
}
async function uploadImage(bytes) { const up = await call('POST', `${act()}/adimages`, { bytes: bytes.toString('base64') }); const h = Object.values(up.images || {})[0]?.hash; if (!h) throw new Error('Meta did not return an image hash'); return h; }
async function storyHash(cr, image) { // null when the ad has no tall picture, or it could not be fetched
  if (!/^https:\/\//.test(cr.story_image_url || '')) return null;
  try { return await uploadImage(await image({ ...cr, image_url: cr.story_image_url })); } catch (e) { console.error('Tall picture skipped for ad', cr.id, e.message); return null; }
}
async function makeCreative({ name, tags, cr, feedHash, sHash, link_data, form, link, cta, ig }) {
  const page = { page_id: E().META_PAGE_ID, ...(ig ? { instagram_user_id: ig } : {}) };
  if (sHash && !form) {
    try { return (await call('POST', `${act()}/adcreatives`, { name, url_tags: tags, object_story_spec: page, asset_feed_spec: placementSpec({ cr, feedHash, storyHash: sHash, link, cta, ig: !!ig }) })).id; }
    catch (e) { console.error('Meta refused the feed + Stories pictures for ad', cr.id, '- using the single picture.', e.message); }
  }
  return (await call('POST', `${act()}/adcreatives`, { name, url_tags: tags, object_story_spec: { ...page, link_data } })).id;
}

// Creates a whole campaign. The campaign starts PAUSED, so nothing spends until you approve the "go live" step.
export async function launch({ campaign, creatives, siteUrl, image }) {
  const ctaFor = (cr, g) => (g === 'leads' ? cr.cta || 'DOWNLOAD' : cr.cta === 'SIGN_UP' ? 'SIGN_UP' : 'LEARN_MORE');
  const E_ = E(), plan = campaign.plan || {}, form = plan.destination === 'form' && plan.form_id, tags = 'utm_source=meta&utm_medium=paid&utm_campaign={{campaign.id}}&utm_content={{ad.id}}&utm_term={{placement}}';
  await accountInfo(); const goal = campaign.goal || 'leads', OBJ = { leads: 'OUTCOME_LEADS', sales: 'OUTCOME_SALES', awareness: 'OUTCOME_AWARENESS' }[goal] || 'OUTCOME_LEADS';
  const ig = await igIdentity();
  // A launch that failed half way leaves a paused, empty campaign with the same name on Meta. Remove those first.
  for (const old of await all(`${act()}/campaigns`, { fields: 'id,name,effective_status', filtering: [{ field: 'name', operator: 'EQUAL', value: campaign.name }] }).catch(() => []))
    if (old.name === campaign.name && old.effective_status === 'PAUSED') await call('DELETE', old.id).catch(() => {});
  const c = await call('POST', `${act()}/campaigns`, { name: campaign.name, objective: OBJ, status: 'PAUSED', special_ad_categories: [], buying_type: 'AUCTION', is_adset_budget_sharing_enabled: false });
  try { return await build(); } catch (e) { await call('DELETE', c.id).catch(() => {}); throw e; }
  async function build() {
  const hashes = new Map(), stories = new Map(), made = { campaign_id: c.id, adsets: [], ads: {}, creatives: {} };
  for (const cr of creatives) { // upload each picture once
    hashes.set(cr.id, await uploadImage(await image(cr))); stories.set(cr.id, form ? null : await storyHash(cr, image));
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
    // Advantage+ placements (plan.advantage_placements): no placement list, so Meta shows the ads wherever results are cheapest.
    const targeting = { geo_locations: { countries: geo, location_types: ['home', 'recent'] }, ...ages,
      ...(!ig ? { publisher_platforms: ['facebook'] } : plan.advantage_placements ? {} : { publisher_platforms: a.placements || ['facebook', 'instagram'] }), targeting_automation: { advantage_audience: adv ? 1 : 0 },
      ...(interests.length ? { flexible_spec: [{ interests }] } : {}), ...(a.audience_ids?.length ? { custom_audiences: a.audience_ids.map(id => ({ id })) } : {}) };
    // Instant form: people sign up inside Facebook or Instagram. QUALITY_LEAD ("conversion leads") once Meta has enough lead-stage events from us.
    const goalFields = form ? { optimization_goal: plan.quality_lead ? 'QUALITY_LEAD' : 'LEAD_GENERATION', destination_type: 'ON_AD', promoted_object: { page_id: E_.META_PAGE_ID } } : goal === 'awareness' ? { optimization_goal: 'REACH' } : { optimization_goal: 'OFFSITE_CONVERSIONS', destination_type: 'WEBSITE', promoted_object: { pixel_id: E_.META_PIXEL_ID, custom_event_type: goal === 'sales' ? 'PURCHASE' : 'LEAD' } };
    const s = await call('POST', `${act()}/adsets`, { name: a.name, campaign_id: c.id, daily_budget: Math.round(a.daily_budget * FACTOR), billing_event: 'IMPRESSIONS', ...goalFields,
      bid_strategy: 'LOWEST_COST_WITHOUT_CAP', targeting, status: 'ACTIVE' });
    made.adsets.push(s.id);
    for (const cr of creatives) {
      if (!made.creatives[cr.id]) { // one creative object per ad, reused across ad sets
        const link_data = { message: cr.primary_text, link: siteUrl, name: cr.headline, description: cr.description || undefined, image_hash: hashes.get(cr.id), call_to_action: form ? { type: cr.cta === 'DOWNLOAD' ? 'DOWNLOAD' : 'SIGN_UP', value: { lead_gen_form_id: plan.form_id } } : { type: ctaFor(cr, goal), value: { link: siteUrl } } };
        made.creatives[cr.id] = await makeCreative({ name: `${campaign.name} | ${cr.angle || cr.id}`, tags, cr, feedHash: hashes.get(cr.id), sHash: stories.get(cr.id), link_data, form, link: siteUrl, cta: ctaFor(cr, goal), ig });
      }
      const ad = await call('POST', `${act()}/ads`, { name: `${a.name} | ${cr.angle || cr.id}`, adset_id: s.id, creative: { creative_id: made.creatives[cr.id] }, status: 'ACTIVE' });
      (made.ads[cr.id] ||= []).push(ad.id);
    }
  }
  return made;
  }
}
export const name = 'meta';

// Adds new ads to ad sets that are already running (used when you approve fresh ad versions for a live campaign).
export async function addAds({ campaign, adsetIds, creatives, siteUrl, image }) {
  const ig = await igIdentity(), form = campaign.plan?.destination === 'form' && campaign.plan?.form_id, E_ = E(), tags = 'utm_source=meta&utm_medium=paid&utm_campaign={{campaign.id}}&utm_content={{ad.id}}&utm_term={{placement}}', made = {};
  for (const cr of creatives) {
    const hash = await uploadImage(await image(cr)), sHash = form ? null : await storyHash(cr, image);
    const link_data = { message: cr.primary_text, link: siteUrl, name: cr.headline, description: cr.description || undefined, image_hash: hash, call_to_action: form ? { type: cr.cta === 'DOWNLOAD' ? 'DOWNLOAD' : 'SIGN_UP', value: { lead_gen_form_id: campaign.plan.form_id } } : { type: (campaign.goal || 'leads') === 'leads' ? cr.cta || 'DOWNLOAD' : 'LEARN_MORE', value: { link: siteUrl } } };
    const creative = { id: await makeCreative({ name: `${campaign.name} | ${cr.angle || cr.id}`, tags, cr, feedHash: hash, sHash, link_data, form, link: siteUrl, cta: link_data.call_to_action.type, ig }) };
    for (const adset_id of adsetIds) (made[cr.id] ||= []).push((await call('POST', `${act()}/ads`, { name: `${campaign.name} | ${cr.angle || cr.id}`, adset_id, creative: { creative_id: creative.id }, status: 'ACTIVE' })).id);
  }
  return made;
}

// Tells Meta about a sale so it can match it to the ad that was clicked (needs value and currency).
export async function sendPurchase(s, p, siteUrl) {
  if (!(p.amount > 0) || !p.currency) return false;
  const first = givenName(s.name).toLowerCase(), iso = isoFromName(s.country);
  const user = { em: [sha(s.email)], ...(first ? { fn: [sha(first)] } : {}), ...(iso ? { country: [sha(iso)] } : {}), ...(s.fbc ? { fbc: s.fbc } : {}), ...(s.fbp ? { fbp: s.fbp } : {}), external_id: [sha(s.id)] };
  await call('POST', `${E().META_PIXEL_ID}/events`, { data: [{ event_name: 'Purchase', event_time: Math.floor(Date.now() / 1000), event_id: p.event_id || `purchase-${s.id}-${Date.now()}`, action_source: 'website', event_source_url: process.env.SALES_URL || siteUrl, user_data: user, custom_data: { value: p.amount, currency: String(p.currency).toUpperCase(), content_name: p.product || 'purchase' } }], ...(E().META_TEST_EVENT_CODE ? { test_event_code: E().META_TEST_EVENT_CODE } : {}) });
  return true;
}

// ---- Instant forms (lead ads): people sign up inside Facebook or Instagram ----
// Reading leads and managing forms needs a Page token. META_PAGE_TOKEN if you set one; otherwise it is asked from Meta with your main token.
let pageTok = null;
export const formsConfigured = () => !!(E().META_ACCESS_TOKEN && E().META_PAGE_ID);
export async function pageToken() {
  if (E().META_PAGE_TOKEN) return E().META_PAGE_TOKEN;
  if (pageTok && Date.now() - pageTok.t < 3600e3) return pageTok.v;
  const j = await call('GET', E().META_PAGE_ID, { fields: 'access_token' });
  if (!j.access_token) throw new Error('Meta gave no Page token. Make sure your token has the Page permissions (pages_show_list, pages_manage_metadata, leads_retrieval).');
  pageTok = { t: Date.now(), v: j.access_token }; return j.access_token;
}
export const LEAD_FIELDS = 'id,created_time,ad_id,adset_id,campaign_id,form_id,field_data,custom_disclaimer_responses,is_organic,platform';
export async function createForm(spec) { return call('POST', `${E().META_PAGE_ID}/leadgen_forms`, spec, await pageToken()); }
export async function listForms() { return all(`${E().META_PAGE_ID}/leadgen_forms`, { fields: 'id,name,status,leads_count,is_optimized_for_quality,created_time' }, await pageToken()); }
export async function getLead(id) { return call('GET', id, { fields: LEAD_FIELDS }, await pageToken()); }
export async function formLeads(formId, sinceSec) {
  return all(`${formId}/leads`, { fields: LEAD_FIELDS, ...(sinceSec ? { filtering: [{ field: 'time_created', operator: 'GREATER_THAN', value: Math.floor(sinceSec) }] } : {}) }, await pageToken());
}
// The Page must "subscribe" our app to its leadgen events, or Meta never tells the server about new leads.
export async function subscribePage() { return call('POST', `${E().META_PAGE_ID}/subscribed_apps`, { subscribed_fields: 'leadgen' }, await pageToken()); }
export async function pageSubscribed() {
  const j = await call('GET', `${E().META_PAGE_ID}/subscribed_apps`, {}, await pageToken());
  return (j.data || []).some(a => (a.subscribed_fields || []).includes('leadgen'));
}
// Conversions API for CRM: tells Meta what happened to a form lead later (confirmed the email, read the manual, bought),
// keyed by the Meta lead ID. This is what lets Meta optimise for quality leads, not just form fills.
export function stagePayload(s, stage, at = new Date()) {
  if (!/^\d{10,20}$/.test(String(s.meta_lead_id || ''))) throw new Error('No valid Meta lead ID');
  const ev = { event_name: stage, event_time: Math.floor(new Date(at).getTime() / 1000), action_source: 'system_generated',
    user_data: { lead_id: '__LEAD_ID__', em: [sha(s.email)] }, custom_data: { event_source: 'crm', lead_event_source: 'Lead Engine' } };
  // The lead ID must reach Meta as a number. It is longer than JavaScript numbers can hold exactly, so it is written into the JSON as digits.
  return JSON.stringify([ev]).replace('"__LEAD_ID__"', String(s.meta_lead_id));
}
export async function sendStage(s, stage, at) {
  const E_ = E(); if (!E_.META_PIXEL_ID) throw new Error('META_PIXEL_ID is not set');
  // data is already JSON text (see stagePayload), so it is sent as it is.
  await call('POST', `${E_.META_PIXEL_ID}/events`, { data: stagePayload(s, stage, at), ...(E_.META_TEST_EVENT_CODE ? { test_event_code: E_.META_TEST_EVENT_CODE } : {}) });
}

// Shows an ad set's ads only on the given apps (for example without Audience Network). Meta replaces the whole
// targeting on an update, so the current targeting is read first and only the placement part is changed.
export async function setPlacements(adsetId, apps) {
  const { targeting = {} } = await call('GET', adsetId, { fields: 'targeting' });
  const t = { ...targeting, publisher_platforms: apps };
  for (const k of Object.keys(t)) if (/_positions$/.test(k) && !apps.some(a => k.startsWith(a))) delete t[k];
  await call('POST', adsetId, { targeting: t });
  return t;
}
