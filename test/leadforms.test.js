import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
Object.assign(process.env, { META_ACCESS_TOKEN: 'tok', META_AD_ACCOUNT_ID: '123', META_PAGE_ID: '99', META_PIXEL_ID: '555000111', META_PAGE_TOKEN: 'ptok', SITE_URL: 'https://join.example.com', BRAND: 'Kevin Ashwe', LEAD_MAGNET_NAME: 'Church Structure Manual' });
const lf = await import('../src/ads/leadforms.js'), meta = await import('../src/ads/meta.js');

const calls = [];
const fakeFetch = routes => async (url, opts = {}) => {
  const u = String(url); calls.push({ url: u, opts, body: opts.body instanceof URLSearchParams ? Object.fromEntries(opts.body) : opts.body });
  for (const [re, out] of routes) if (re.test(u)) return { ok: true, status: 200, json: async () => (typeof out === 'function' ? out(u, opts) : out) };
  return { ok: false, status: 404, json: async () => ({ error: { message: 'no route ' + u } }) };
};

test('lead form: higher intent, targeted only, three questions, required unticked consent, privacy link', () => {
  const f = lf.formSpec();
  assert.equal(f.is_optimized_for_quality, true); assert.equal(f.block_display_for_non_targeted_viewer, true);
  assert.deepEqual(f.questions.map(x => x.type), ['FIRST_NAME', 'EMAIL', 'COUNTRY']);
  assert.equal(f.privacy_policy.url, 'https://join.example.com/privacy');
  const box = f.custom_disclaimer.checkboxes[0]; assert.equal(box.key, lf.CONSENT_KEY); assert.equal(box.is_required, true); assert.equal(box.is_checked_by_default, false);
  assert.match(box.text, /Kevin Ashwe.*unsubscribe/); assert.match(f.context_card.title, /Church Structure Manual/); assert.match(f.thank_you_page.title, /Check your email/);
  assert.doesNotMatch(JSON.stringify(f), /[—–]/);
});
test('webhook: signature must match the app secret', () => {
  const raw = Buffer.from('{"object":"page"}'), sig = 'sha256=' + crypto.createHmac('sha256', 'shh').update(raw).digest('hex');
  assert.equal(lf.verifySignature(raw, sig, 'shh'), true);
  assert.equal(lf.verifySignature(raw, sig, 'other'), false);
  assert.equal(lf.verifySignature(raw, 'sha256=abc', 'shh'), false);
  assert.equal(lf.verifySignature(raw, sig, ''), false);
  assert.equal(lf.verifySignature(Buffer.from('{"object":"page","x":1}'), sig, 'shh'), false);
});
test('webhook: only leadgen changes on a page are read', () => {
  const body = { object: 'page', entry: [{ changes: [{ field: 'leadgen', value: { leadgen_id: 444555666777, form_id: 1, ad_id: 2, created_time: 1700000000 } }, { field: 'feed', value: { leadgen_id: 1 } }] }] };
  assert.deepEqual(lf.webhookLeads(body), [{ id: '444555666777', form_id: '1', ad_id: '2', created_time: 1700000000 }]);
  assert.deepEqual(lf.webhookLeads({ object: 'user', entry: body.entry }), []);
});
test('emails: typos fixed, throwaway and broken rejected', () => {
  assert.deepEqual(lf.cleanEmail(' Pastor@GMIAL.com '), { ok: true, email: 'pastor@gmail.com', fixed: true });
  assert.equal(lf.cleanEmail('a@mailinator.com').ok, false); assert.equal(lf.cleanEmail('nope').ok, false);
});
const lead = (over = {}) => ({ id: '120000000000001', created_time: '2026-12-01T10:00:00+0000', ad_id: '7', adset_id: '6', campaign_id: '5', form_id: '4', is_organic: false, platform: 'fb',
  field_data: [{ name: 'email', values: ['john@gmail.com'] }, { name: 'first_name', values: ['john'] }, { name: 'country', values: ['NG'] }],
  custom_disclaimer_responses: [{ checkbox_key: 'email_consent', is_checked: '1' }], ...over });
test('lead: read fields, ISO country becomes a name, consent box must be ticked', () => {
  const p = lf.parseLead(lead());
  assert.equal(p.ok, true); assert.equal(p.email, 'john@gmail.com'); assert.equal(p.country, 'Nigeria'); assert.equal(p.consented, true); assert.equal(p.campaign_id, '5');
  assert.match(p.name, /^John$/);
  assert.deepEqual(lf.parseLead(lead({ custom_disclaimer_responses: [{ checkbox_key: 'email_consent', is_checked: '' }] })), { ok: false, reason: 'consent box not ticked' });
  assert.equal(lf.parseLead(lead({ field_data: [{ name: 'email', values: ['x@yopmail.com'] }] })).reason, 'throwaway email address');
  assert.equal(lf.parseLead(lead({ field_data: [{ name: 'email', values: ['a@b.com'] }, { name: 'country', values: ['Ghana'] }] })).country, 'Ghana');
});
test('quality goal waits for enough lead-stage events', () => {
  assert.equal(lf.qualityLeadReady(199), false); assert.equal(lf.qualityLeadReady(200), true);
});
test('setup checklist follows .env and settings', () => {
  const s = lf.setupSteps({ META_ACCESS_TOKEN: 'x', META_PAGE_ID: '1' }, { leadform_id: '9' });
  assert.deepEqual(s.map(x => x.ok), [true, false, false, false, true, false]);
});
test('CRM stage: the lead ID reaches Meta as a number, not text', () => {
  const j = meta.stagePayload({ meta_lead_id: '1234567890123456789', email: 'A@b.com' }, 'Confirmed email', new Date(1700000000000));
  assert.match(j, /"lead_id":1234567890123456789[,}]/); const e = JSON.parse(j)[0];
  assert.equal(e.event_name, 'Confirmed email'); assert.equal(e.action_source, 'system_generated'); assert.equal(e.event_time, 1700000000); assert.equal(e.custom_data.event_source, 'crm');
  assert.throws(() => meta.stagePayload({ meta_lead_id: null, email: 'a@b.com' }, 'Lead'));
});
test('meta: forms use the Page token; leads since a time are filtered', async () => {
  calls.length = 0;
  globalThis.fetch = fakeFetch([[/99\/leadgen_forms/, { id: 'F1' }], [/F1\/leads/, { data: [{ id: 'L1' }] }]]);
  assert.equal((await meta.createForm(lf.formSpec())).id, 'F1');
  assert.equal(calls[0].body.access_token, 'ptok'); assert.equal(JSON.parse(calls[0].body.questions).length, 3);
  assert.deepEqual(await meta.formLeads('F1', 1700000000), [{ id: 'L1' }]);
  const u = new URL(calls[1].url); assert.deepEqual(JSON.parse(u.searchParams.get('filtering')), [{ field: 'time_created', operator: 'GREATER_THAN', value: 1700000000 }]);
});
test('meta: a form campaign sends people to the instant form', async () => {
  calls.length = 0;
  globalThis.fetch = fakeFetch([[/act_123\?fields=currency/, { currency: 'USD', timezone_name: 'UTC' }], [/act_123\/campaigns/, { id: 'C1' }], [/adimages/, { images: { a: { hash: 'H' } } }],
    [/search/, { data: [] }], [/adsets/, { id: 'S1' }], [/adcreatives/, { id: 'CR1' }], [/act_123\/ads/, { id: 'A1' }]]);
  const run = quality_lead => meta.launch({ campaign: { name: 'Form test', goal: 'leads', plan: { destination: 'form', form_id: 'F9', quality_lead, adsets: [{ name: 'NG', countries: ['Nigeria'], daily_budget: 10 }] } },
    creatives: [{ id: 1, primary_text: 'p', headline: 'h', cta: 'DOWNLOAD' }], siteUrl: 'https://join.example.com', image: async () => Buffer.from('x') });
  await run(false);
  const set = calls.find(c => /\/adsets$/.test(new URL(c.url).pathname)).body, cr = calls.find(c => /adcreatives/.test(c.url)).body;
  assert.equal(set.optimization_goal, 'LEAD_GENERATION'); assert.equal(set.destination_type, 'ON_AD'); assert.deepEqual(JSON.parse(set.promoted_object), { page_id: '99' });
  assert.deepEqual(JSON.parse(cr.object_story_spec).link_data.call_to_action, { type: 'DOWNLOAD', value: { lead_gen_form_id: 'F9' } });
  calls.length = 0; await run(true);
  assert.equal(calls.find(c => /\/adsets$/.test(new URL(c.url).pathname)).body.optimization_goal, 'QUALITY_LEAD');
});
