// Meta instant forms (lead ads): people sign up inside Facebook or Instagram without visiting the page.
// Quality and the law come first:
// - "Higher intent" form (a review screen before sending), shown only to the people the ads target.
// - Only name, email and country. A required consent box, the privacy policy, and the double opt-in email: nobody gets
//   newsletters until they click the link in their inbox, exactly like the signup page.
// - Each email is checked (format, common typos, throwaway addresses, a working mail server) before anything is sent.
// - Every lead Meta reports is recorded once. A resent webhook or the 15-minute sweep never adds anyone twice.
// - What happens next (confirmed, read the manual, bought) goes back to Meta by lead ID, so Meta learns to find people who confirm.
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import { q } from '../db.js';
import * as meta from './meta.js';
import { TYPOS, DISPOSABLE, tidyName, firstName } from '../util.js';
import { readRole, audienceOf } from '../roles.js';
import { isoFromName, nameFromIso, trackingBlocked } from './util.js';
import { confirmSubject, confirmHtml, queueAlready } from '../mail.js';
import { adoptImport } from '../welcome.js';
import { getSettings, setSetting } from './settings.js';

const E = () => process.env;
export const CONSENT_KEY = 'email_consent';
export const consentText = brand => `Yes, send me the free manual and ${brand || 'Kevin Ashwe'}'s emails about Church structure and systems. I can unsubscribe at any time.`;
export const STAGES = { lead: 'Lead', confirmed: 'Confirmed email', read: 'Read manual', bought: 'Bought' };
// Meta's "conversion leads" goal needs a steady flow of lead-stage events. Below this, campaigns optimise for form fills.
export const QUALITY_MIN = 200;
export const qualityLeadReady = confirmedLast30 => confirmedLast30 >= QUALITY_MIN;

// ---- The form ----
export function formSpec({ brand = E().BRAND, site = E().SITE_URL, magnet = E().LEAD_MAGNET_NAME, name } = {}) {
  return {
    name: name || `Free manual ${new Date().toISOString().slice(0, 10)}`,
    locale: 'EN_US',
    is_optimized_for_quality: true,              // "Higher intent": people review their details before sending
    block_display_for_non_targeted_viewer: true, // only people the ad targets can open it (no shared-link spam)
    context_card: { title: `Free: ${magnet}`, style: 'LIST_STYLE', button_text: 'Get my free copy',
      content: ['See where your Church structure is quietly breaking', 'Practical fixes you can start this week', 'Sent to your email in a minute'] },
    question_page_custom_headline: 'Where should we send your free copy?',
    questions: [{ type: 'FIRST_NAME' }, { type: 'EMAIL' }, { type: 'COUNTRY' }],
    privacy_policy: { url: `${site}/privacy`, link_text: 'Privacy policy' },
    custom_disclaimer: { title: 'Your consent', body: { text: 'We send the manual by email. You will get an email to confirm your address first.' },
      checkboxes: [{ key: CONSENT_KEY, text: consentText(brand), is_required: true, is_checked_by_default: false }] },
    thank_you_page: { title: 'Check your email now', body: 'We just sent you an email. Tap the button in it to confirm, and your free copy downloads at once. Not there? Look in Promotions or Spam.',
      button_type: 'VIEW_WEBSITE', button_text: 'Visit the website', website_url: `${site}/blog` },
    follow_up_action_url: site,
  };
}

// ---- Webhook ----
// Meta signs every webhook with your app secret. Anything without a valid signature is ignored.
export function verifySignature(raw, header, secret = E().META_APP_SECRET) {
  if (!secret || !raw || !/^sha256=[0-9a-f]{64}$/.test(String(header || ''))) return false;
  const want = Buffer.from('sha256=' + crypto.createHmac('sha256', secret).update(raw).digest('hex')), got = Buffer.from(String(header));
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}
export const webhookLeads = body => body?.object !== 'page' ? [] : (body.entry || []).flatMap(e => (e.changes || []).filter(c => c.field === 'leadgen' && c.value?.leadgen_id)
  .map(c => ({ id: String(c.value.leadgen_id), form_id: c.value.form_id ? String(c.value.form_id) : null, ad_id: c.value.ad_id ? String(c.value.ad_id) : null, created_time: c.value.created_time || null })));

// ---- Reading a lead ----
const field = (lead, ...names) => { for (const n of names) { const f = (lead.field_data || []).find(x => String(x.name).toLowerCase() === n); if (f?.values?.[0]) return String(f.values[0]).trim(); } return ''; };
export function cleanEmail(raw) {
  let email = String(raw || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, reason: 'not a valid email address' };
  const [lp, dom] = email.split('@');
  if (TYPOS[dom]) email = lp + '@' + TYPOS[dom]; // gmial.com and the like: we cannot ask, and the fix is certain
  if (DISPOSABLE.has(email.split('@')[1])) return { ok: false, reason: 'throwaway email address' };
  return { ok: true, email, fixed: !!TYPOS[dom] };
}
// The "Which best describes you?" answer, if the form has that question (any question whose answer reads like a role).
const roleOf = lead => { for (const f of lead.field_data || []) { const k = String(f.name || '').toLowerCase();
  if (['email', 'work_email', 'full_name', 'first_name', 'last_name', 'country', 'phone_number', 'city'].includes(k)) continue;
  const r = readRole(f.values?.[0]); if (r) return r; } return null; };
export function parseLead(lead) {
  const e = cleanEmail(field(lead, 'email', 'work_email'));
  if (!e.ok) return { ok: false, reason: e.reason };
  const name = tidyName(field(lead, 'first_name', 'full_name') || '').slice(0, 80);
  const raw = field(lead, 'country'), country = raw ? (raw.length === 2 ? nameFromIso(raw) : nameFromIso(isoFromName(raw) || raw)) : '';
  const box = (lead.custom_disclaimer_responses || []).find(r => r.checkbox_key === CONSENT_KEY);
  if (box && !(box.is_checked === true || box.is_checked === '1' || box.is_checked === 1)) return { ok: false, reason: 'consent box not ticked' };
  return { ok: true, email: e.email, fixed: e.fixed, name: name || '', country: country || 'Unknown', consented: !!box, organic: !!lead.is_organic,
    form_id: lead.form_id ? String(lead.form_id) : null, ad_id: lead.ad_id ? String(lead.ad_id) : null, adset_id: lead.adset_id ? String(lead.adset_id) : null,
    campaign_id: lead.campaign_id ? String(lead.campaign_id) : null, role: roleOf(lead), created: lead.created_time ? new Date(lead.created_time) : new Date(), platform: lead.platform || '' };
}
const hasMail = async email => { try { return (await dns.resolveMx(email.split('@')[1])).length > 0; } catch { return false; } };

// ---- Adding a lead to the list ----
// Same rules as the signup page: a new person is pending until they confirm; someone who left may rejoin by confirming;
// someone who marked us as spam is never emailed again; an existing subscriber is not emailed again, but the ad is credited.
export async function ingestLead(id, { lead = null, mx = hasMail } = {}) {
  id = String(id || ''); if (!/^\d{5,25}$/.test(id)) return { outcome: 'bad id' };
  await q(`INSERT INTO meta_leads(leadgen_id) VALUES($1) ON CONFLICT DO NOTHING`, [id]);
  const { rows: [row] } = await q(`UPDATE meta_leads SET attempts=attempts+1, claimed_at=now() WHERE leadgen_id=$1 AND processed_at IS NULL AND (claimed_at IS NULL OR claimed_at < now() - interval '2 minutes') RETURNING *`, [id]);
  if (!row) return { outcome: 'already handled' }; // done, or being handled right now by the webhook or the sweep
  const done = (outcome, detail = '', subscriber_id = null, p = {}) => q(`UPDATE meta_leads SET processed_at=now(), outcome=$2, detail=$3, subscriber_id=$4, form_id=coalesce($5,form_id), ad_id=coalesce($6,ad_id), created_time=coalesce($7,created_time) WHERE leadgen_id=$1`,
    [id, outcome, String(detail).slice(0, 300), subscriber_id, p.form_id || null, p.ad_id || null, p.created || null]).then(() => ({ outcome, detail, subscriber_id }));
  try { lead = lead || await meta.getLead(id); } catch (e) {
    await q(`UPDATE meta_leads SET detail=$2, claimed_at=NULL WHERE leadgen_id=$1`, [id, String(e.message).slice(0, 300)]);
    if (row.attempts >= 6) return done('failed', e.message);
    return { outcome: 'retry later', detail: e.message };
  }
  const p = parseLead(lead);
  if (!p.ok) return done('skipped', p.reason, null, { form_id: lead.form_id, ad_id: lead.ad_id });
  if (!(await mx(p.email))) return done('skipped', `no mail server for ${p.email.split('@')[1]}`, null, p);
  const consent = p.consented ? `Ticked on the Meta instant form: "${consentText(E().BRAND)}"` : 'Asked for the free manual on a Meta instant form; joins only by confirming by email.';
  const attr = p.organic ? { utm_source: 'meta', utm_medium: 'leadform', utm_campaign: null, utm_content: null, utm_term: null }
    : { utm_source: 'meta', utm_medium: 'leadform', utm_campaign: p.campaign_id, utm_content: p.ad_id, utm_term: p.adset_id };
  const { rows: [old] } = await q('SELECT * FROM subscribers WHERE email=$1', [p.email]);
  let s, outcome;
  if (!old) {
    ({ rows: [s] } = await q(`INSERT INTO subscribers(email,name,country,consent_text,source,utm_source,utm_medium,utm_campaign,utm_content,utm_term,attributed_at,meta_lead_id)
      VALUES($1,$2,$3,$4,'leadform',$5,$6,$7,$8,$9,$10,$11) RETURNING *`, [p.email, p.name, p.country, consent, attr.utm_source, attr.utm_medium, attr.utm_campaign, attr.utm_content, attr.utm_term, p.created, id]));
    outcome = 'added';
  } else {
    if (old.status === 'suppressed' && old.suppressed_reason === 'complaint') return done('skipped', 'this person marked an earlier email as spam', old.id, p);
    // The ad gets the credit only if nothing else brought this person before (same rule as the signup page).
    const fresh = !old.utm_campaign && !old.fbclid && !old.gclid && !p.organic;
    const rejoin = old.status === 'unsubscribed' || old.status === 'suppressed';
    ({ rows: [s] } = await q(`UPDATE subscribers SET
        name=CASE WHEN status='pending' AND $2<>'' THEN $2 ELSE name END,
        utm_source=CASE WHEN $3 THEN $4 ELSE utm_source END, utm_medium=CASE WHEN $3 THEN $5 ELSE utm_medium END, utm_campaign=CASE WHEN $3 THEN $6 ELSE utm_campaign END,
        utm_content=CASE WHEN $3 THEN $7 ELSE utm_content END, utm_term=CASE WHEN $3 THEN $8 ELSE utm_term END, attributed_at=CASE WHEN $3 THEN $9 ELSE attributed_at END,
        meta_lead_id=CASE WHEN status='subscribed' THEN coalesce(meta_lead_id,$10) ELSE $10 END,
        status=CASE WHEN $11 THEN 'pending' ELSE status END, source=CASE WHEN $11 THEN 'leadform' ELSE source END, consent_text=CASE WHEN $11 OR status='pending' THEN $12 ELSE consent_text END,
        suppressed_reason=CASE WHEN $11 THEN NULL ELSE suppressed_reason END, suppressed_at=CASE WHEN $11 THEN NULL ELSE suppressed_at END,
        confirm_sends=CASE WHEN $11 THEN 0 ELSE confirm_sends END
      WHERE id=$1 RETURNING *`, [old.id, p.name, fresh, attr.utm_source, attr.utm_medium, attr.utm_campaign, attr.utm_content, attr.utm_term, p.created, id, rejoin, consent]));
    outcome = ['subscribed', 'inactive'].includes(s.status) ? 'already subscribed' : rejoin ? 'rejoined' : 'already waiting to confirm';
  }
  if (p.role) await q(`UPDATE subscribers SET role=$2, audience=$3 WHERE id=$1 AND (status='pending' OR role IS NULL)`, [s.id, p.role, audienceOf(p.role)]);
  // The confirmation email. Queued, so it works from the website and from the ads worker alike; the email worker sends it within seconds.
  if (s.status === 'pending' && +(s.confirm_sends || 0) < 4) {
    const qd = await q(`INSERT INTO email_queue(subscriber_id,kind,subject,html,scheduled_at) SELECT $1,'confirm',$2,$3,now()
      WHERE NOT EXISTS (SELECT 1 FROM email_queue WHERE subscriber_id=$1 AND kind='confirm' AND status IN ('queued','sending'))`, [s.id, confirmSubject(firstName(s.name)), confirmHtml(s, firstName(s.name))]);
    if (qd.rowCount) await q(`UPDATE subscribers SET confirm_sent_at=now(), confirm_sends=coalesce(confirm_sends,0)+1 WHERE id=$1`, [s.id]);
  }
  // From your uploaded list: they asked for it themselves, so they become a new lead and get the book now (welcome.js).
  if (outcome === 'already subscribed' && s.source === 'import' && await adoptImport(s.id, { source: 'leadform', name: p.name }).catch(e => { console.error('adopt', e.message); return null; })) outcome = 'uploaded lead, now a new lead';
  else if (outcome === 'already subscribed') await queueAlready(q, s, (s.name || '').split(' ')[0]).catch(e => console.error('already email', e.message));
  if (outcome === 'added' || outcome === 'rejoined') await crmStage(s.id, 'lead', p.created).catch(e => console.error('Meta lead stage failed:', e.message));
  return done(outcome, p.fixed ? `email typo corrected to ${p.email}` : '', s.id, p);
}

// ---- Telling Meta what happened next ----
export async function crmStage(subscriberId, stage, at = new Date()) {
  if (!meta.capiConfigured()) return false;
  const { rows: [s] } = await q('SELECT * FROM subscribers WHERE id=$1', [subscriberId]);
  const name = STAGES[stage]; if (!s || !name || !s.meta_lead_id || (s.audience === 'worker' && stage !== 'lead') || (s.crm_stages || []).includes(name) || trackingBlocked(s.country)) return false;
  // Meta accepts lead events up to 7 days old.
  if (Date.now() - new Date(at).getTime() > 6.5 * 864e5) at = new Date();
  await meta.sendStage(s, name, at);
  await q(`UPDATE subscribers SET crm_stages=array_append(coalesce(crm_stages,'{}'),$2) WHERE id=$1`, [s.id, name]);
  return true;
}
// Hourly: anything that failed to reach Meta (connection down) is sent again while it is still fresh.
export async function retryStages() {
  if (!meta.capiConfigured()) return 0;
  const { rows } = await q(`SELECT id, confirmed_at, downloaded_at FROM subscribers WHERE meta_lead_id IS NOT NULL AND
    ((confirmed_at > now() - interval '6 days' AND NOT ('${STAGES.confirmed}' = ANY(coalesce(crm_stages,'{}')))) OR (downloaded_at > now() - interval '6 days' AND NOT ('${STAGES.read}' = ANY(coalesce(crm_stages,'{}'))))) LIMIT 500`);
  let n = 0;
  for (const r of rows) {
    if (r.confirmed_at) n += +(await crmStage(r.id, 'confirmed', r.confirmed_at).catch(() => false));
    if (r.downloaded_at) n += +(await crmStage(r.id, 'read', r.downloaded_at).catch(() => false));
  }
  return n;
}

// ---- The safety net: every 15 minutes, ask Meta for recent leads on every active form ----
export async function sweepLeads({ now = Date.now() } = {}) {
  if (!meta.formsConfigured()) return { skipped: true };
  const st = await getSettings();
  // Count from the last sweep that WORKED, so a Meta outage never leaves a gap.
  // Overlap by an hour. First run (or no record of a good sweep) looks back 7 days. Never more than 85 days (Meta keeps leads 90).
  const last = +st.lead_sweep_ok || 0;
  const since = Math.floor(Math.max(last ? last - 3600e3 : now - 7 * 864e5, now - 85 * 864e5) / 1000);
  const forms = (await meta.listForms()).filter(f => !f.status || f.status === 'ACTIVE');
  let seen = 0, added = 0;
  for (const f of forms) {
    await q(`INSERT INTO meta_forms(form_id,name,quality) VALUES($1,$2,$3) ON CONFLICT(form_id) DO UPDATE SET name=EXCLUDED.name, quality=EXCLUDED.quality`, [String(f.id), f.name || '', !!f.is_optimized_for_quality]);
    for (const lead of await meta.formLeads(f.id, since)) {
      seen++; const r = await ingestLead(lead.id, { lead }); if (r.outcome === 'added' || r.outcome === 'rejoined') added++;
    }
  }
  // Webhook leads that could not be read yet (Meta was down): try again.
  for (const r of (await q(`SELECT leadgen_id FROM meta_leads WHERE processed_at IS NULL AND attempts < 6 AND received_at < now() - interval '2 minutes' LIMIT 100`)).rows)
    await ingestLead(r.leadgen_id).catch(() => {});
  await setSetting('lead_sweep_at', String(now));
  await setSetting('lead_sweep_ok', String(now));
  await setSetting('lead_sweep_error', '');
  return { forms: forms.length, seen, added };
}

// ---- Numbers for the admin page, the report and the self test ----
export async function formStats(days = 30) {
  const { rows: outcomes } = await q(`SELECT coalesce(outcome,'waiting') outcome, count(*) n FROM meta_leads WHERE received_at > now() - make_interval(days => $1) GROUP BY 1 ORDER BY 2 DESC`, [days]);
  const { rows: reasons } = await q(`SELECT detail, count(*) n FROM meta_leads WHERE outcome='skipped' AND received_at > now() - make_interval(days => $1) GROUP BY 1 ORDER BY 2 DESC LIMIT 6`, [days]);
  const { rows: [f] } = await q(`SELECT count(*) leads, count(confirmed_at) confirmed, count(downloaded_at) downloaded FROM subscribers WHERE source='leadform' AND created_at > now() - make_interval(days => $1)`, [days]);
  const { rows: [p] } = await q(`SELECT count(*) leads, count(confirmed_at) confirmed, count(downloaded_at) downloaded FROM subscribers WHERE source='landing' AND utm_campaign IS NOT NULL AND lower(coalesce(utm_source,'')) IN ('meta','facebook','fb','instagram','ig') AND created_at > now() - make_interval(days => $1)`, [days]);
  const { rows: [c] } = await q(`SELECT count(*) n FROM subscribers WHERE meta_lead_id IS NOT NULL AND $1 = ANY(coalesce(crm_stages,'{}')) AND confirmed_at > now() - interval '30 days'`, [STAGES.confirmed]);
  const { rows: forms } = await q(`SELECT f.form_id, f.name, f.quality, count(l.*) leads, count(l.*) FILTER (WHERE l.outcome IN ('added','rejoined')) added, count(s.confirmed_at) confirmed
    FROM meta_forms f LEFT JOIN meta_leads l ON l.form_id=f.form_id AND l.received_at > now() - make_interval(days => $1) LEFT JOIN subscribers s ON s.id=l.subscriber_id AND l.outcome IN ('added','rejoined')
    WHERE f.active GROUP BY 1,2,3 ORDER BY 4 DESC`, [days]);
  const n = x => +x || 0;
  return { outcomes: outcomes.map(r => ({ outcome: r.outcome, n: n(r.n) })), reasons: reasons.map(r => ({ detail: r.detail, n: n(r.n) })), forms: forms.map(r => ({ ...r, leads: n(r.leads), added: n(r.added), confirmed: n(r.confirmed) })),
    form: { leads: n(f.leads), confirmed: n(f.confirmed), downloaded: n(f.downloaded) }, page: { leads: n(p.leads), confirmed: n(p.confirmed), downloaded: n(p.downloaded) },
    qualityEvents: n(c.n), qualityReady: qualityLeadReady(n(c.n)) };
}
export function setupSteps(env = E(), st = {}) {
  return [
    { ok: !!(env.META_ACCESS_TOKEN && env.META_PAGE_ID), text: 'Meta token and Page ID are in .env (META_ACCESS_TOKEN, META_PAGE_ID).' },
    { ok: !!env.META_APP_SECRET, text: 'Your Meta app secret is in .env (META_APP_SECRET). It proves each new-lead message really comes from Meta.' },
    { ok: !!env.META_VERIFY_TOKEN, text: 'A verify word of your choice is in .env (META_VERIFY_TOKEN). Type the same word in the Meta app\'s webhook settings.' },
    { ok: st.lead_page_subscribed === '1', text: 'Your Page sends new leads to this server (press "Connect the Page" below).' },
    { ok: !!st.leadform_id, text: 'A lead form exists (press "Create the form" below).' },
    { ok: !!env.META_PIXEL_ID, text: 'META_PIXEL_ID is in .env, so what happens after signup goes back to Meta and it learns to find quality leads.' },
  ];
}
