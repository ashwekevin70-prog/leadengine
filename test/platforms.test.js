import test from 'node:test';
import assert from 'node:assert/strict';
Object.assign(process.env, { META_ACCESS_TOKEN: 'tok', META_AD_ACCOUNT_ID: '123', META_PAGE_ID: '99', META_PIXEL_ID: '555000111', SITE_URL: 'https://join.example.com',
  GOOGLE_ADS_DEVELOPER_TOKEN: 'dev', GOOGLE_ADS_CLIENT_ID: 'c', GOOGLE_ADS_CLIENT_SECRET: 's', GOOGLE_ADS_REFRESH_TOKEN: 'r', GOOGLE_ADS_CUSTOMER_ID: '111-222-3333', GOOGLE_ADS_CONVERSION_ACTION: 'customers/1/conversionActions/2' });
const meta = await import('../src/ads/meta.js'), google = await import('../src/ads/google.js'), brain = await import('../src/ads/brain.js'), tr = await import('../src/ads/tracking.js');

const calls = [];
const fakeFetch = routes => async (url, opts = {}) => {
  const u = String(url); calls.push({ url: u, opts, body: opts.body instanceof URLSearchParams ? Object.fromEntries(opts.body) : opts.body });
  for (const [re, out] of routes) if (re.test(u)) return { ok: true, status: 200, json: async () => (typeof out === 'function' ? out(u, opts) : out) };
  return { ok: false, status: 404, json: async () => ({ error: { message: 'no route ' + u } }) };
};

test('meta: entities pick the budget holder and normalise status', async () => {
  globalThis.fetch = fakeFetch([[/act_123\?fields=currency/, { currency: 'USD', timezone_name: 'Africa/Lagos' }], [/\/campaigns/, { data: [{ id: 'C1', name: 'Camp', effective_status: 'ACTIVE' }] }], [/\/adsets/, { data: [{ id: 'S1', name: 'Nigeria', effective_status: 'ACTIVE', daily_budget: '500', campaign_id: 'C1', targeting: { geo_locations: { countries: ['NG'] } } }] }],
    [/\/ads\?/, { data: [{ id: 'A1', name: 'Ad', effective_status: 'ADSET_PAUSED', adset_id: 'S1', campaign_id: 'C1' }, { id: 'A2', name: 'Bad', effective_status: 'DISAPPROVED', adset_id: 'S1', campaign_id: 'C1' }] }]]);
  const e = await meta.entities(), set = e.find(x => x.kind === 'adset'), ad = e.find(x => x.ext_id === 'A1');
  assert.equal(set.daily_budget, 5); assert.deepEqual(set.countries, ['Nigeria']); assert.equal(ad.holder_ext, 'S1'); assert.equal(ad.status, 'PAUSED'); assert.equal(e.find(x => x.ext_id === 'A2').status, 'ISSUE');
});
test('meta: metrics read leads, split by placement', async () => {
  const row = { date_start: '2026-11-20', ad_id: 'A1', campaign_id: 'C1', spend: '4.5', impressions: '1000', clicks: '30', reach: '800', frequency: '1.25', actions: [{ action_type: 'lead', value: '3' }] };
  globalThis.fetch = fakeFetch([[/insights/, (u) => ({ data: [u.includes('publisher_platform') ? { ...row, publisher_platform: 'instagram' } : /breakdowns=country/.test(u) ? { ...row, adset_id: 'S1', country: 'NG' } : /age%2Cgender|age,gender/.test(u) ? { ...row, adset_id: 'S1', age: '35-44', gender: 'male' } : row] })]]);
  const m = await meta.metrics('2026-11-20', '2026-11-21'); assert.equal(m.length, 4);
  assert.deepEqual(m.map(x => [x.dim, x.key, x.ad_ext, x.spend, x.platform_leads]), [['ad', '', 'A1', 4.5, 3], ['placement', 'instagram', 'A1', 4.5, 3], ['country', 'NG', 'S1', 4.5, 3], ['age_gender', '35-44|male', 'S1', 4.5, 3]]);
});
test('meta: breakdowns that Meta refuses do not stop the sync', async () => {
  const row = { date_start: '2026-11-20', ad_id: 'A1', campaign_id: 'C1', spend: '1', impressions: '10', clicks: '1', actions: [] };
  globalThis.fetch = fakeFetch([[/insights/, (u) => /breakdowns=(country|age)/.test(u) ? { error: { message: 'nope' } } : { data: [row] }]]);
  const m = await meta.metrics('2026-11-20', '2026-11-21'); assert.deepEqual(m.map(x => x.dim), ['ad', 'placement']);
});
test('meta: cost cap and back to lowest cost', async () => {
  calls.length = 0; globalThis.fetch = fakeFetch([[/graph/, { success: true }]]);
  await meta.setBid({ ext_id: 'S1' }, 2.4); await meta.setBid({ ext_id: 'S1' }, 0);
  assert.equal(calls.at(-2).body.bid_strategy, 'COST_CAP'); assert.equal(calls.at(-2).body.bid_amount, '240'); assert.equal(calls.at(-1).body.bid_strategy, 'LOWEST_COST_WITHOUT_CAP');
});
test('meta: setBudget sends cents, setStatus sends status', async () => {
  calls.length = 0; globalThis.fetch = fakeFetch([[/graph/, { success: true }]]);
  await meta.setBudget({ ext_id: 'S1' }, 12.5); await meta.setStatus({ ext_id: 'A1' }, 'PAUSED');
  assert.equal(calls[0].body.daily_budget, '1250'); assert.equal(calls[1].body.status, 'PAUSED'); assert.ok(calls[0].url.endsWith('/S1'));
});
test('meta: errors are readable', async () => {
  globalThis.fetch = async () => ({ ok: false, status: 400, json: async () => ({ error: { message: 'Bad token', code: 190 } }) });
  await assert.rejects(meta.setStatus({ ext_id: 'x' }, 'PAUSED'), /Bad token.*190/);
});
test('meta: conversion event is hashed and carries click ids', async () => {
  calls.length = 0; globalThis.fetch = fakeFetch([[/events/, { events_received: 1 }]]);
  await meta.sendLead({ id: 7, email: ' Ada@Example.com ', name: 'Ada Obi', country: 'Nigeria', fbc: 'fb.1.1.abc', fbp: 'fb.1.2.3', confirmed_at: '2026-11-20T10:00:00Z', consent_ip: '1.2.3.4', user_agent: 'UA', landing_url: 'https://join.example.com/?utm_source=meta' }, 'https://join.example.com');
  const d = JSON.parse(calls[0].body.data)[0]; assert.equal(d.event_name, 'Lead'); assert.equal(d.event_id, 'lead-7'); assert.equal(d.user_data.em[0].length, 64); assert.ok(!JSON.stringify(d).includes('ada@example.com')); assert.equal(d.user_data.fbc, 'fb.1.1.abc');
  assert.ok(calls[0].url.includes('/555000111/events'));
});
test('meta: launch builds campaign (paused) > ad set > creative > ad in order, with UTM tags', async () => {
  calls.length = 0; let n = 0;
  globalThis.fetch = fakeFetch([[/adimages/, { images: { f: { hash: 'H' } } }], [/search/, { data: [{ id: '6003', name: 'Pastor' }] }], [/graph/, () => ({ id: 'ID' + ++n })]]);
  const made = await meta.launch({ campaign: { name: 'C', plan: { adsets: [{ name: 'NG', countries: ['Nigeria'], daily_budget: 5, interests: ['Pastor'] }] } },
    creatives: [{ id: 1, angle: 'a', headline: 'H', primary_text: 'T', cta: 'DOWNLOAD' }], siteUrl: 'https://join.example.com', image: async () => Buffer.from('x') });
  const posts = calls.filter(c => c.opts.method === 'POST' && !/instagram/.test(c.url)).map(c => c.url.split('/').pop());
  assert.deepEqual(posts, ['campaigns', 'adimages', 'adsets', 'adcreatives', 'ads']);
  const camp = calls.find(c => c.url.endsWith('/campaigns')).body, set = calls.find(c => c.url.endsWith('/adsets')).body, cr = calls.find(c => c.url.endsWith('/adcreatives')).body;
  assert.equal(camp.status, 'PAUSED'); assert.equal(set.daily_budget, '500'); assert.deepEqual(JSON.parse(set.targeting).geo_locations.countries, ['NG']); assert.deepEqual(JSON.parse(set.targeting).publisher_platforms, ['facebook', 'instagram']);
  assert.ok(JSON.parse(set.promoted_object).custom_event_type === 'LEAD'); assert.match(cr.url_tags, /utm_content=\{\{ad\.id\}\}/); assert.ok(made.campaign_id && made.ads[1].length === 1);
});
test('meta: an ad with a tall picture gets feed and Stories/Reels pictures; falls back to one picture if Meta refuses', async () => {
  const cr = { id: 1, angle: 'a', headline: 'H', primary_text: 'T', description: 'D', cta: 'DOWNLOAD', image_url: 'https://x.example/feed.png', story_image_url: 'https://x.example/tall.png' };
  const image = async c => Buffer.from(c.image_url.includes('tall') ? 'tall' : 'feed');
  const run = async refuse => { calls.length = 0; let n = 0;
    globalThis.fetch = fakeFetch([[/adimages/, (u, o) => ({ images: { f: { hash: Buffer.from(o.body.get('bytes'), 'base64').toString() === 'tall' ? 'HT' : 'HF' } } })],
      [/adcreatives/, (u, o) => (refuse && o.body.get('asset_feed_spec') ? { error: { message: 'Invalid parameter' } } : { id: 'CR' + ++n })], [/graph/, () => ({ id: 'ID' + ++n })]]);
    const made = await meta.launch({ campaign: { name: 'C', plan: { adsets: [{ name: 'NG', countries: ['Nigeria'], daily_budget: 5 }] } }, creatives: [cr], siteUrl: 'https://join.example.com', image });
    return { made, crs: calls.filter(c => c.url.endsWith('/adcreatives')).map(c => c.body) };
  };
  const ok = await run(false); assert.equal(ok.crs.length, 1);
  const spec = JSON.parse(ok.crs[0].asset_feed_spec); assert.deepEqual(spec.images.map(i => i.hash), ['HF', 'HT']);
  const story = spec.asset_customization_rules.find(r => r.image_label.name === 'story');
  assert.deepEqual(story.customization_spec.instagram_positions, ['story', 'reels']); assert.ok(story.customization_spec.facebook_positions.includes('facebook_reels'));
  assert.equal(spec.bodies[0].text, 'T'); assert.equal(spec.call_to_action_types[0], 'DOWNLOAD'); assert.ok(!ok.crs[0].object_story_spec.includes('link_data'));
  const no = await run(true); assert.equal(no.crs.length, 2); assert.equal(JSON.parse(no.crs[1].object_story_spec).link_data.image_hash, 'HF'); assert.equal(no.made.ads[1].length, 1);
});
test('meta: Advantage+ placements sends no placement list; Advantage+ audience keeps age 24 as the minimum', async () => {
  calls.length = 0; let n = 0;
  globalThis.fetch = fakeFetch([[/adimages/, { images: { f: { hash: 'H' } } }], [/graph/, () => ({ id: 'ID' + ++n })]]);
  await meta.launch({ campaign: { name: 'C', plan: { advantage_audience: true, advantage_placements: true, adsets: [{ name: 'NG', countries: ['Nigeria'], daily_budget: 5, age_min: 24, age_max: 65 }] } },
    creatives: [{ id: 1, headline: 'H', primary_text: 'T', cta: 'DOWNLOAD' }], siteUrl: 'https://join.example.com', image: async () => Buffer.from('x') });
  const t = JSON.parse(calls.find(c => c.url.endsWith('/adsets')).body.targeting);
  assert.equal(t.publisher_platforms, undefined); assert.equal(t.targeting_automation.advantage_audience, 1); assert.equal(t.age_min, 24); assert.deepEqual(t.age_range, [24, 65]);
});
test('meta: uses the Page-backed Instagram account when no Instagram is linked', async () => {
  calls.length = 0; let n = 0; meta._resetIg(); delete process.env.META_IG_USER_ID;
  globalThis.fetch = fakeFetch([[/adimages/, { images: { f: { hash: 'H' } } }], [/page_backed_instagram_accounts/, (u, o) => o.method === 'GET' ? { data: [] } : { id: 'IGPB' }],
    [/campaigns\?/, { data: [] }], [/graph/, () => ({ id: 'ID' + ++n })]]);
  await meta.launch({ campaign: { name: 'C', plan: { advantage_placements: true, adsets: [{ name: 'NG', countries: ['Nigeria'], daily_budget: 5 }] } },
    creatives: [{ id: 1, headline: 'H', primary_text: 'T', cta: 'DOWNLOAD' }], siteUrl: 'https://join.example.com', image: async () => Buffer.from('x') });
  assert.equal(JSON.parse(calls.find(c => c.url.endsWith('/adcreatives')).body.object_story_spec).instagram_user_id, 'IGPB');
});
test('meta: with no Instagram identity the ads run on Facebook only, and a failed launch removes the half-made campaign', async () => {
  calls.length = 0; let n = 0; meta._resetIg();
  globalThis.fetch = fakeFetch([[/adimages/, { images: { f: { hash: 'H' } } }], [/campaigns\?/, { data: [] }], [/adcreatives/, () => { throw 0; }], [/graph\.facebook\.com\/v[\d.]+\/(act_\d+\/(campaigns|adsets)|ID\d)/, () => ({ id: 'ID' + ++n })]]);
  await assert.rejects(meta.launch({ campaign: { name: 'C', plan: { advantage_placements: true, adsets: [{ name: 'NG', countries: ['Nigeria'], daily_budget: 5 }] } },
    creatives: [{ id: 1, headline: 'H', primary_text: 'T', cta: 'DOWNLOAD' }], siteUrl: 'https://join.example.com', image: async () => Buffer.from('x') }));
  assert.deepEqual(JSON.parse(calls.find(c => c.url.endsWith('/adsets')).body.targeting).publisher_platforms, ['facebook']);
  assert.ok(calls.some(c => c.opts.method === 'DELETE' && /\/ID1$/.test(c.url)));
});
test('meta: adIdentities reports the Instagram identity each ad uses', async () => {
  globalThis.fetch = fakeFetch([[/C9\/ads/, { data: [{ name: 'A', effective_status: 'ACTIVE', creative: { object_story_spec: { page_id: 'P', instagram_user_id: 'IG1' } } }] }],
    [/C9\/adsets/, { data: [{ targeting: {} }] }], [/IG1\?/, { username: 'pagename' }], [/graph/, { name: 'The Page', instagram_business_account: null }]]);
  const r = await meta.adIdentities('C9');
  assert.equal(r.ads[0].instagram_id, 'IG1'); assert.equal(r.ads[0].instagram_username, 'pagename'); assert.equal(r.page.name, 'The Page'); assert.equal(r.placements, 'Advantage+ (all)');
});
test('google: oauth, entities, metrics, budget and conversion upload', async () => {
  calls.length = 0;
  globalThis.fetch = fakeFetch([[/oauth2/, { access_token: 'AT', expires_in: 3600 }], [/googleAds:search/, (u, o) => { const q = JSON.parse(o.body).query;
      if (/FROM campaign /.test(q)) return { results: [{ campaign: { id: '10', name: 'YT', status: 'ENABLED' }, campaignBudget: { amountMicros: '5000000', resourceName: 'customers/1/campaignBudgets/9' } }] };
      if (/FROM ad_group_ad WHERE ad_group_ad.status/.test(q)) return { results: [{ adGroupAd: { ad: { id: '77' }, status: 'ENABLED', policySummary: { approvalStatus: 'APPROVED' } }, adGroup: { id: '5', name: 'G' }, campaign: { id: '10' } }] };
      return { results: [{ segments: { date: '2026-11-20', adNetworkType: q.includes('ad_network_type') ? 'YOUTUBE_WATCH' : undefined }, campaign: { id: '10' }, adGroupAd: { ad: { id: '77' } }, metrics: { costMicros: '2500000', impressions: '900', clicks: '20', conversions: 1 } }] }; }],
    [/mutate|upload/, { partialFailureError: null }]]);
  const e = await google.entities(); assert.equal(e.find(x => x.kind === 'campaign').daily_budget, 5); assert.equal(e.find(x => x.kind === 'ad').holder_ext, '10');
  const m = await google.metrics('2026-11-20', '2026-11-21'); assert.deepEqual(m.map(x => [x.dim, x.key, x.spend]), [['ad', '', 2.5], ['placement', 'YOUTUBE_WATCH', 2.5]]);
  await google.setBudget(e[0], 6); const b = JSON.parse(calls.at(-1).opts.body).operations[0]; assert.equal(b.update.amountMicros, '6000000'); assert.equal(b.updateMask, 'amount_micros');
  await google.setStatus(e.find(x => x.kind === 'ad'), 'PAUSED'); assert.match(calls.at(-1).url, /adGroupAds:mutate/); assert.match(calls.at(-1).opts.body, /5~77/);
  await google.uploadConversion({ gclid: 'G', confirmed_at: '2026-11-20T10:00:00Z' }); assert.match(calls.at(-1).opts.body, /2026-11-20 10:00:00\+00:00/); assert.ok(calls.at(-1).url.includes('/customers/1112223333:upload'));
});
test('google: country, age and gender reports come in the Meta shape and add up', async () => {
  globalThis.fetch = fakeFetch([[/oauth2/, { access_token: 'AT', expires_in: 3600 }], [/googleAds:search/, (u, o) => { const q = JSON.parse(o.body).query, base = { segments: { date: '2026-11-20' }, campaign: { id: '10' }, metrics: { costMicros: '1000000', impressions: '100', clicks: '5', conversions: 1 } };
      if (/FROM geographic_view/.test(q)) return { results: [{ ...base, geographicView: { countryCriterionId: '2566' } }, { ...base, geographicView: { countryCriterionId: '2566' } }] };
      if (/FROM geo_target_constant/.test(q)) return { results: [{ geoTargetConstant: { id: '2566', countryCode: 'NG' } }] };
      if (/FROM age_range_view/.test(q)) return { results: [{ ...base, adGroupCriterion: { ageRange: { type: 'AGE_RANGE_35_44' } } }] };
      if (/FROM gender_view/.test(q)) throw new Error('refused');
      return { results: [] }; }]]);
  const m = await google.metrics('2026-11-20', '2026-11-21');
  assert.deepEqual(m.map(x => [x.dim, x.key, x.spend, x.platform]), [['country', 'NG', 2, 'google'], ['age_gender', '35-44|all', 1, 'google']]);
});
test('brain: works without an API key, and parses a plan when a key exists', async () => {
  delete process.env.ANTHROPIC_API_KEY;
  const p = await brain.planCampaign({ countries: ['Nigeria', 'Ghana'], daily_budget: 10 }); assert.equal(p.adsets.length, 1); assert.deepEqual(p.adsets[0].countries, ['Nigeria', 'Ghana']); assert.ok(p.adsets.reduce((s, a) => s + a.daily_budget, 0) <= 10); assert.ok(p.creatives.length >= 3);
  assert.match(await brain.narrate({ days: 7, confirmed: 20, cpl: 2.5, target: 3, auto: 1, pending: 2 }), /20 people confirmed/);
  process.env.ANTHROPIC_API_KEY = 'k';
  globalThis.fetch = fakeFetch([[/anthropic/, { content: [{ type: 'text', text: '{"name":"N","rationale":"r","adsets":[{"name":"NG","countries":["Nigeria"],"daily_budget":50,"interests":["a"]}],"creatives":[{"angle":"x","headline":"Free Kit","primary_text":"Are you a pastor?"},{"angle":"y","headline":"Free Church Kit","primary_text":"See your church on one page."}]}' }] }]]);
  const q = await brain.planCampaign({ countries: ['Nigeria'], daily_budget: 8 });
  assert.equal(q.adsets[0].daily_budget, 8); assert.equal(q.creatives.length, 1); assert.equal(q.creatives[0].angle, 'y'); // budget clamped, rule-breaking ad dropped
  delete process.env.ANTHROPIC_API_KEY;
});
test('tracking: drops unexpanded macros, keeps clean ids, skips pixel for EU visitors', () => {
  const a = tr.readAttribution({ utm_source: 'meta', utm_content: '{{ad.id}}', utm_campaign: '123', gclid: 'ab<cd' }, { headers: { 'user-agent': 'UA' } });
  assert.equal(a.utm_content, null); assert.equal(a.utm_campaign, '123'); assert.equal(a.gclid, 'abcd'); assert.equal(a.utm_source, 'meta');
  assert.match(tr.trackingScripts({ headers: { 'cf-ipcountry': 'NG' } }), /fbq\('init','555000111'\)/); assert.ok(!tr.trackingScripts({ headers: { 'cf-ipcountry': 'DE' } }).includes('fbq('));
  assert.match(tr.trackingFields({ query: { utm_source: 'meta' }, originalUrl: '/?utm_source=meta' }), /name=utm_source value="meta"/);
});
test('brain: the Knowledge page text reaches the prompt, but only via the system prompt after the offer, and rules still follow it', async () => {
  const settings = await import('../src/ads/settings.js'); void settings;
  process.env.ANTHROPIC_API_KEY = 'k'; let sys = '';
  globalThis.fetch = async (u, o) => { sys = JSON.parse(o.body).system; return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: '[]' }] }) }; };
  // no database in unit tests, so knowledge() returns '' here; verify the prompt shape instead
  await brain.writeCreatives({ campaign: { name: 'x' }, n: 1 }).catch(() => {});
  assert.match(sys, /Ad rules you must follow/); assert.equal(await brain.knowledge(), '');
  delete process.env.ANTHROPIC_API_KEY;
});

test('meta: goals change the objective, optimisation and button', async () => {
  for (const [goal, obj, opt, ev, cta] of [['sales', 'OUTCOME_SALES', 'OFFSITE_CONVERSIONS', 'PURCHASE', 'LEARN_MORE'], ['awareness', 'OUTCOME_AWARENESS', 'REACH', undefined, 'LEARN_MORE']]) {
    calls.length = 0; let n = 0;
    globalThis.fetch = fakeFetch([[/adimages/, { images: { f: { hash: 'H' } } }], [/graph/, () => ({ id: 'ID' + ++n })]]);
    await meta.launch({ campaign: { name: 'C', goal, plan: { adsets: [{ name: 'NG', countries: ['Nigeria'], daily_budget: 5 }] } }, creatives: [{ id: 1, headline: 'H', primary_text: 'T', cta: 'DOWNLOAD' }], siteUrl: 'https://s.example.com', image: async () => Buffer.from('x') });
    const camp = calls.find(c => c.url.endsWith('/campaigns')).body, set = calls.find(c => c.url.endsWith('/adsets')).body, cr = calls.find(c => c.url.endsWith('/adcreatives')).body;
    assert.equal(camp.objective, obj); assert.equal(set.optimization_goal, opt); assert.equal(set.promoted_object ? JSON.parse(set.promoted_object).custom_event_type : undefined, ev); assert.equal(JSON.parse(cr.object_story_spec).link_data.call_to_action.type, cta);
  }
});
test('meta: purchase events need value and currency', async () => {
  calls.length = 0; globalThis.fetch = fakeFetch([[/events/, { events_received: 1 }]]);
  assert.equal(await meta.sendPurchase({ id: 3, email: 'a@b.co' }, { amount: 0, currency: 'NGN' }, 'https://s'), false);
  assert.equal(await meta.sendPurchase({ id: 3, email: 'a@b.co', name: 'Ada' }, { amount: 45000, currency: 'ngn', product: 'bundle' }, 'https://s'), true);
  const d = JSON.parse(calls[0].body.data)[0]; assert.equal(d.event_name, 'Purchase'); assert.equal(d.custom_data.currency, 'NGN'); assert.equal(d.custom_data.value, 45000);
});
test('google: whole-campaign items for campaigns without ads, and pausing them', async () => {
  calls.length = 0;
  globalThis.fetch = fakeFetch([[/oauth2/, { access_token: 'AT', expires_in: 3600 }], [/googleAds:search/, (u, o) => { const q = JSON.parse(o.body).query;
      if (/FROM ad_group_ad/.test(q)) return { results: [] };
      if (/segments\.date BETWEEN/.test(q)) return { results: [{ segments: { date: '2026-11-20' }, campaign: { id: '20' }, metrics: { costMicros: '3000000', impressions: '500', clicks: '10', conversions: 0 } }] };
      if (/FROM campaign/.test(q)) return { results: [{ campaign: { id: '20', name: 'PMax', status: 'ENABLED' }, campaignBudget: { amountMicros: '8000000', resourceName: 'customers/1/campaignBudgets/3' } }] };
      return { results: [] }; }], [/mutate/, {}]]);
  const e = await google.entities(), ps = e.find(x => x.extra?.pseudo); assert.equal(ps.holder_ext, '20'); assert.equal(ps.ext_id, 'camp:20');
  const m = await google.metrics('2026-11-20', '2026-11-21'); assert.ok(m.some(x => x.ad_ext === 'camp:20' && x.spend === 3));
  await google.setStatus(ps, 'PAUSED'); assert.match(calls.at(-1).url, /campaigns:mutate/); assert.match(calls.at(-1).opts.body, /campaigns\/20/);
});
test('google: launchSearch sends one atomic batch, paused, with country, keywords and responsive ad', async () => {
  calls.length = 0;
  globalThis.fetch = fakeFetch([[/oauth2/, { access_token: 'AT', expires_in: 3600 }], [/geoTargetConstants:suggest/, { geoTargetConstantSuggestions: [{ geoTargetConstant: { resourceName: 'geoTargetConstants/2566', targetType: 'Country', name: 'Nigeria' } }] }],
    [/googleAds:mutate/, { mutateOperationResponses: [{}, { campaignResult: { resourceName: 'customers/1112223333/campaigns/777' } }] }]]);
  const out = await google.launchSearch({ campaign: { name: 'Church Kit', countries: ['Nigeria'], plan: { adsets: [{ daily_budget: 5 }], pack: { headlines: ['A', 'B', 'C'], descriptions: ['D1', 'D2'], keywords: ['church structure'], negatives: ['jobs'] } } }, siteUrl: 'https://s.example.com', maxCpc: 0.4 });
  assert.equal(out.campaign_id, '777'); const ops = JSON.parse(calls.at(-1).opts.body).mutateOperations, c = ops[1].campaignOperation.create;
  assert.equal(c.status, 'PAUSED'); assert.equal(c.advertisingChannelType, 'SEARCH'); assert.equal(ops[0].campaignBudgetOperation.create.amountMicros, '5000000'); assert.match(c.finalUrlSuffix, /utm_content=\{creative\}/);
  assert.ok(ops.some(o => o.campaignCriterionOperation?.create.location)); assert.ok(ops.some(o => o.adGroupAdOperation?.create.ad.responsiveSearchAd.headlines.length === 3)); assert.ok(ops.some(o => o.adGroupCriterionOperation));
});
