// Google Ads API (Search, YouTube, Demand Gen, Display): reads results, pauses/enables, changes budgets, uploads conversions.
// Creating Google/YouTube campaigns is done in Google Ads using the launch pack the agent writes (video assets need uploading there).
import { num, round2, isoFromName } from './util.js';
const E = () => process.env, V = () => E().GOOGLE_ADS_API_VERSION || 'v23';
const cid = () => String(E().GOOGLE_ADS_CUSTOMER_ID || '').replace(/\D/g, '');
export const configured = () => !!(E().GOOGLE_ADS_DEVELOPER_TOKEN && E().GOOGLE_ADS_CLIENT_ID && E().GOOGLE_ADS_CLIENT_SECRET && E().GOOGLE_ADS_REFRESH_TOKEN && cid());
export const conversionsConfigured = () => configured() && !!E().GOOGLE_ADS_CONVERSION_ACTION;
let tok = { v: '', exp: 0 };
async function token() {
  if (Date.now() < tok.exp) return tok.v;
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: E().GOOGLE_ADS_CLIENT_ID, client_secret: E().GOOGLE_ADS_CLIENT_SECRET, refresh_token: E().GOOGLE_ADS_REFRESH_TOKEN, grant_type: 'refresh_token' }) });
  const j = await r.json(); if (!j.access_token) throw new Error('Google sign-in failed: ' + (j.error_description || j.error || r.status));
  tok = { v: j.access_token, exp: Date.now() + (j.expires_in - 120) * 1000 }; return tok.v;
}
async function api(path, body) {
  const r = await fetch(`https://googleads.googleapis.com/${V()}/customers/${cid()}${path}`, { method: 'POST',
    headers: { Authorization: 'Bearer ' + await token(), 'developer-token': E().GOOGLE_ADS_DEVELOPER_TOKEN, 'Content-Type': 'application/json', ...(E().GOOGLE_ADS_LOGIN_CUSTOMER_ID ? { 'login-customer-id': String(E().GOOGLE_ADS_LOGIN_CUSTOMER_ID).replace(/\D/g, '') } : {}) }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('Google Ads: ' + (j.error?.details?.[0]?.errors?.[0]?.message || j.error?.message || r.status));
  return j;
}
async function root(path, body) { // endpoints that are not under one customer
  const r = await fetch(`https://googleads.googleapis.com/${V()}${path}`, { method: 'POST', headers: { Authorization: 'Bearer ' + await token(), 'developer-token': E().GOOGLE_ADS_DEVELOPER_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error('Google Ads: ' + (j.error?.message || r.status)); return j;
}
async function gaql(query) { const out = []; let pageToken; do { const j = await api('/googleAds:search', { query, pageSize: 10000, ...(pageToken ? { pageToken } : {}) }); out.push(...(j.results || [])); pageToken = j.nextPageToken; } while (pageToken); return out; }
const st = s => s === 'ENABLED' ? 'ACTIVE' : s === 'PAUSED' ? 'PAUSED' : 'OTHER';

export async function accountInfo() {
  const r = (await gaql('SELECT customer.currency_code, customer.time_zone, customer.descriptive_name FROM customer LIMIT 1'))[0]?.customer || {};
  return { currency: r.currencyCode, timezone: r.timeZone, name: r.descriptiveName };
}
export async function entities() {
  const [camps, ads] = await Promise.all([
    gaql(`SELECT campaign.id, campaign.name, campaign.status, campaign_budget.amount_micros, campaign_budget.resource_name, campaign_budget.explicitly_shared FROM campaign WHERE campaign.status != 'REMOVED'`),
    gaql(`SELECT ad_group_ad.ad.id, ad_group_ad.ad.name, ad_group_ad.status, ad_group_ad.policy_summary.approval_status, ad_group.id, ad_group.name, campaign.id FROM ad_group_ad WHERE ad_group_ad.status != 'REMOVED'`),
  ]);
  const out = [];
  for (const r of camps) out.push({ platform: 'google', kind: 'campaign', ext_id: String(r.campaign.id), name: r.campaign.name, status: st(r.campaign.status), campaign_ext: String(r.campaign.id), holder_ext: null,
    daily_budget: round2(num(r.campaignBudget?.amountMicros) / 1e6), countries: [], extra: { budget: r.campaignBudget?.resourceName, shared: !!r.campaignBudget?.explicitlyShared } });
  for (const r of ads) {
    const a = r.adGroupAd, bad = a.policySummary?.approvalStatus === 'DISAPPROVED';
    out.push({ platform: 'google', kind: 'ad', ext_id: String(a.ad.id), name: a.ad.name || `${r.adGroup.name} #${a.ad.id}`, status: bad ? 'ISSUE' : st(a.status), campaign_ext: String(r.campaign.id), holder_ext: String(r.campaign.id),
      daily_budget: null, countries: [], extra: { ad_group: String(r.adGroup.id) } });
  }
  const withAds = new Set(ads.map(r => String(r.campaign.id)));
  for (const r of camps) if (!withAds.has(String(r.campaign.id))) // campaigns without ads of their own (for example Performance Max): the whole campaign counts as one item
    out.push({ platform: 'google', kind: 'ad', ext_id: `camp:${r.campaign.id}`, name: `${r.campaign.name} (whole campaign)`, status: st(r.campaign.status), campaign_ext: String(r.campaign.id), holder_ext: String(r.campaign.id), daily_budget: null, countries: [], extra: { pseudo: true, campaign: String(r.campaign.id) } });
  return out;
}
export async function metrics(since, until) {
  const f = 'segments.date, campaign.id, ad_group_ad.ad.id, metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions';
  const w = `WHERE segments.date BETWEEN '${since}' AND '${until}'`;
  const [plain, split] = await Promise.all([gaql(`SELECT ${f} FROM ad_group_ad ${w}`), gaql(`SELECT ${f}, segments.ad_network_type FROM ad_group_ad ${w}`)]);
  const row = (dim, r, key) => ({ day: r.segments.date, platform: 'google', dim, campaign_ext: String(r.campaign.id), ad_ext: String(r.adGroupAd.ad.id), key, spend: num(r.metrics.costMicros) / 1e6, impressions: num(r.metrics.impressions), clicks: num(r.metrics.clicks), platform_leads: num(r.metrics.conversions), platform_sales: 0, reach: 0, frequency: 0 });
  const have = new Set(plain.map(r => String(r.campaign.id)));
  const wc = await gaql(`SELECT segments.date, campaign.id, metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions FROM campaign ${w}`);
  const whole = wc.filter(r => !have.has(String(r.campaign.id))).map(r => ({ day: r.segments.date, platform: 'google', dim: 'ad', campaign_ext: String(r.campaign.id), ad_ext: `camp:${r.campaign.id}`, key: '', spend: num(r.metrics.costMicros) / 1e6, impressions: num(r.metrics.impressions), clicks: num(r.metrics.clicks), platform_leads: num(r.metrics.conversions), platform_sales: 0, reach: 0, frequency: 0 }));
  return [...plain.map(r => row('ad', r, '')), ...split.map(r => row('placement', r, r.segments.adNetworkType || '')), ...whole];
}
export async function setStatus(e, status) {
  const s = status === 'ACTIVE' ? 'ENABLED' : 'PAUSED';
  if (e.extra?.pseudo) e = { kind: 'campaign', ext_id: e.extra.campaign };
  if (e.kind === 'campaign') return api('/campaigns:mutate', { operations: [{ updateMask: 'status', update: { resourceName: `customers/${cid()}/campaigns/${e.ext_id}`, status: s } }] });
  if (e.kind === 'ad' && e.extra?.ad_group) return api('/adGroupAds:mutate', { operations: [{ updateMask: 'status', update: { resourceName: `customers/${cid()}/adGroupAds/${e.extra.ad_group}~${e.ext_id}`, status: s } }] });
  throw new Error(`Cannot change status of ${e.kind} ${e.ext_id} (missing details; run Sync first)`);
}
export async function setBudget(e, amount) {
  if (!e.extra?.budget) throw new Error('Budget details missing; run Sync first');
  if (e.extra.shared) throw new Error('This campaign uses a shared budget. Change it in Google Ads.');
  return api('/campaignBudgets:mutate', { operations: [{ updateMask: 'amount_micros', update: { resourceName: e.extra.budget, amountMicros: String(Math.round(amount * 1e6)) } }] });
}
// Offline conversion import: tells Google which clicks became confirmed subscribers (needs the gclid saved at signup).
export async function uploadConversion(s) {
  const d = new Date(s.confirmed_at || Date.now()), p = n => String(n).padStart(2, '0');
  const t = `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}+00:00`;
  const j = await api(':uploadClickConversions', { conversions: [{ gclid: s.gclid, conversionAction: E().GOOGLE_ADS_CONVERSION_ACTION, conversionDateTime: t }], partialFailure: true });
  if (j.partialFailureError) throw new Error('Google conversion upload: ' + (j.partialFailureError.message || 'rejected'));
}
export const name = 'google';

// Creates a Search campaign (paused) from a launch pack: budget, campaign, countries, English, negatives, one ad group with keywords and one responsive search ad.
async function geoIds(countries) {
  const out = [];
  for (const c of countries) {
    const iso = isoFromName(c); if (!iso) throw new Error('Unknown country ' + c);
    const j = await root('/geoTargetConstants:suggest', { locale: 'en', countryCode: iso, locationNames: { names: [c] } });
    const hit = (j.geoTargetConstantSuggestions || []).map(x => x.geoTargetConstant).find(g => g?.targetType === 'Country') || j.geoTargetConstantSuggestions?.[0]?.geoTargetConstant;
    if (!hit) throw new Error('Google could not find the country ' + c); out.push(hit.resourceName);
  }
  return out;
}
export async function launchSearch({ campaign, siteUrl, maxCpc }) {
  const plan = campaign.plan || {}, pack = plan.pack || {}, C = `customers/${cid()}`, budget = +plan.adsets?.[0]?.daily_budget, cpc = String(Math.round(Math.max(0.05, maxCpc || 0.5) * 1e6));
  const geo = await geoIds(campaign.countries || []), kw = (t, neg) => ({ text: String(t).slice(0, 80), matchType: 'PHRASE', ...(neg ? {} : {}) });
  const ops = [
    { campaignBudgetOperation: { create: { resourceName: `${C}/campaignBudgets/-1`, name: `${campaign.name} budget ${Date.now()}`, amountMicros: String(Math.round(budget * 1e6)), deliveryMethod: 'STANDARD', explicitlyShared: false } } },
    { campaignOperation: { create: { resourceName: `${C}/campaigns/-2`, name: campaign.name, status: 'PAUSED', advertisingChannelType: 'SEARCH', campaignBudget: `${C}/campaignBudgets/-1`, targetSpend: { cpcBidCeilingMicros: cpc },
      networkSettings: { targetGoogleSearch: true, targetSearchNetwork: false, targetContentNetwork: false }, containsEuPoliticalAdvertising: 'DOES_NOT_CONTAIN_EU_POLITICAL_ADVERTISING',
      finalUrlSuffix: 'utm_source=google&utm_medium=cpc&utm_campaign={campaignid}&utm_content={creative}&utm_term={network}' } } },
    ...geo.map(g => ({ campaignCriterionOperation: { create: { campaign: `${C}/campaigns/-2`, location: { geoTargetConstant: g } } } })),
    { campaignCriterionOperation: { create: { campaign: `${C}/campaigns/-2`, language: { languageConstant: 'languageConstants/1000' } } } },
    ...(pack.negatives || []).slice(0, 50).map(t => ({ campaignCriterionOperation: { create: { campaign: `${C}/campaigns/-2`, negative: true, keyword: kw(t) } } })),
    { adGroupOperation: { create: { resourceName: `${C}/adGroups/-3`, name: `${campaign.name} | keywords`, campaign: `${C}/campaigns/-2`, status: 'ENABLED', type: 'SEARCH_STANDARD', cpcBidMicros: cpc } } },
    ...(pack.keywords || []).slice(0, 30).map(t => ({ adGroupCriterionOperation: { create: { adGroup: `${C}/adGroups/-3`, status: 'ENABLED', keyword: kw(t) } } })),
    { adGroupAdOperation: { create: { adGroup: `${C}/adGroups/-3`, status: 'ENABLED', ad: { finalUrls: [siteUrl], responsiveSearchAd: { headlines: pack.headlines.slice(0, 15).map(text => ({ text })), descriptions: pack.descriptions.slice(0, 4).map(text => ({ text })) } } } } },
  ];
  const j = await api('/googleAds:mutate', { mutateOperations: ops }), rn = j.mutateOperationResponses?.[1]?.campaignResult?.resourceName || '';
  const id = rn.split('/').pop(); if (!id) throw new Error('Google did not return the new campaign id');
  return { campaign_id: id };
}
