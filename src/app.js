import 'dotenv/config';
import express from 'express';
import dns from 'node:dns/promises';
import SnsValidator from 'sns-validator';
import { q, pool } from './db.js';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { shareBox, findSharer, rewardSharer, loadReward, reward, giftFile, GIFT_PATH, SETTLED_DAYS } from './share.js';
import { makeScorecard, scorecardStats } from './scorecard.js';
import { confirmVia, emailAdmin, send, sendPlain, esc, merge, toHtml, getQuota, verifyClick, SITE, sesConfigured, provider, confirmSubject, confirmHtml, queueAlready, bookCode, codeOn } from './mail.js';
import { verifyResendWebhook, resendSuppressions } from './resend.js';
import { verifyBrevoWebhook, brevoSuppressions } from './brevo.js';
import { importLeads, runPendingImports, autoImportReports } from './importer.js';
import { tidyName, firstName, TYPOS, DISPOSABLE, clientIp, sameOrigin, isUuid, safeEqual, secretProblems, makeLimiter } from './util.js';
import { readPurchase } from './purchase.js';
import { breakerState, resumeBreaker } from './breaker.js';
import { getReminder, saveReminder, reminderStats, reminderHtml, reminderSubject, LIMITS as REMIND } from './reminder.js';
import { getRescue, saveRescue, rescueStats, rescueHtml, SUBJECT as RESCUE_SUBJECT, RESCUE } from './rescue.js';
import { getImports, saveImports, importStats, showDaily } from './imports.js';
import { WELCOME } from './sequence-v3.js';
import { ROLES, AUDIENCES, audienceOf, isWorker, WORKER_WELCOME } from './roles.js';
import crypto from 'node:crypto';
import { makeAdsRouter } from './ads/admin.js';
import { makeNewsletterRouter } from './newsletters.js';
import { onConfirmed, onPurchase, onDownloaded } from './ads/conversions.js';
import { welcomeHtml, startNewLead, adoptImport } from './welcome.js';
import { verifySignature, webhookLeads, ingestLead } from './ads/leadforms.js';
import { trackingFields, trackingScripts, readAttribution, hasAttribution } from './ads/tracking.js';
import { pickLanding, variantById } from './ads/landing.js';
import { renderLanding, renderThanks, INBOX_NOTE } from './landing-page.js';
import { CONTENT } from './landing-content.js';
import { blockedSet, trackingBlocked } from './ads/util.js';
import path from 'node:path';
import fs from 'node:fs';
import { listBackups, backupStatus, backupPath, backupText } from './backups.js';
import { STEPS_V2 } from './sequence-v2.js';
import { validZone } from './sendtime.js';
import { startWatchdog } from './ads/watchdog.js';
import { makeBlog, seedBlogPosts } from './blog.js';
import { makeEvents } from './events.js';
import { makeStore, fulfilFromWebhook } from './store.js';
import { formStamp, fillSeconds, decide, verifyTurnstile } from './botcheck.js';
import { makeSite } from './site.js';
import { securityHeaders, makeRateLimit, makeAdminAuth } from './security.js';
import { pickCountry, zonesOf } from './zone-countries.js';
const app = express(), E = process.env, validator = new SnsValidator();
{ const bad = secretProblems(); if (bad.length) { console.error('Not starting:\n- ' + bad.join('\n- ')); process.exit(1); } }
app.set('trust proxy', 1); app.disable('x-powered-by');
app.use(securityHeaders, makeRateLimit({ ipOf: req => clientIp(req) }));
const hash = e => crypto.createHash('sha256').update(String(e).toLowerCase()).digest('hex');
for (const m of ['get', 'post']) { // errors in async routes go to the error handler instead of crashing the server
  const orig = app[m].bind(app);
  app[m] = (path, ...h) => orig(path, ...h.map(f => typeof f === 'function' && f.length !== 4 ? (req, res, next) => Promise.resolve(f(req, res, next)).catch(next) : f));
}
app.use('/admin', (req, res, next) => { // admin lives on the main lead address only (kevinashwe.com/admin and others go there)
  const home = (() => { try { return new URL(SITE).host; } catch { return ''; } })();
  if (home && req.method === 'GET' && req.get('host') && req.get('host') !== home) return res.redirect(302, SITE.replace(/\/$/, '') + req.originalUrl);
  next();
});
app.use('/admin', (req, res, next) => { // block cross-site form posts to the admin
  if (req.method === 'POST' && !sameOrigin(req, SITE)) return res.status(403).send(`<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><p style="font:18px Arial;padding:20px">This page could not be sent from here. <a href="${SITE.replace(/\/$/, '')}/admin/login">Open the admin sign-in page</a> and try again.</p>`);
  next();
});
const page = (b, t = E.BRAND) => `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>${esc(t)}</title><style>body{font-family:Georgia,serif;background:#f6f3ec;color:#1b2430;margin:0}.w{max-width:540px;margin:auto;padding:28px 20px}input{width:100%;padding:14px;margin:6px 0 12px;border:1px solid #cfd6de;border-radius:8px;font-size:16px;box-sizing:border-box}button{width:100%;padding:15px;border:0;border-radius:8px;background:#1a3a5c;color:#fff;font:700 17px Arial}form{background:#fff;padding:20px;border-radius:12px}label{font:600 14px Arial}.c{font:13px Arial;display:flex;gap:8px;margin-bottom:14px}.hp{position:absolute;left:-9999px}</style><div class=w>${b}</div>`;
const s3 = new S3Client({ region: E.S3_REGION || 'us-east-1', endpoint: E.S3_ENDPOINT || undefined, forcePathStyle: !!E.S3_ENDPOINT, credentials: E.S3_ACCESS_KEY_ID ? { accessKeyId: E.S3_ACCESS_KEY_ID, secretAccessKey: E.S3_SECRET_ACCESS_KEY } : undefined });
const NAV = '<p><a href=/admin>Dashboard</a> | <a href=/admin/subscribers>Subscribers</a> | <a href=/admin/newsletters>Newsletters</a> | <a href=/admin/blog>Blog</a> | <a href=/admin/sequence>Drip sequence</a> | <a href=/admin/events>Events</a> | <a href=/admin/store>Store</a> | <a href=/admin/import>Import leads</a> | <a href=/admin/tags>Tags</a> | <a href=/admin/assessments>Assessments</a> | <a href=/admin/scorecards>Scorecards</a> | <a href=/admin/sharers>Sharers</a> | <a href=/admin/calendar-replies>Calendar replies</a> | <a href=/admin/sunset>Sunset</a> | <a href=/admin/backups>Backups</a> | <a href=/admin/ads>Ads agent</a> | <form method=post action=/admin/logout style="display:inline;background:none;padding:0"><button style="width:auto;padding:2px 8px;font:inherit;background:#eee;color:#333">Sign out</button></form></p>';
const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
// Admin sign-in (security.js): one guard for every /admin page, so no admin page can be left open by mistake.
const adminAuth = makeAdminAuth({ ipOf: req => clientIp(req), page, esc });
app.get('/admin/login', adminAuth.showLogin);
app.post('/admin/login', express.urlencoded({ extended: false, limit: '4kb' }), adminAuth.doLogin);
app.post('/admin/logout', adminAuth.logout);
app.use('/admin', adminAuth.guard);
async function detectCode(req) { // Cloudflare header first, then offline GeoIP database if installed
  let code = req.headers['cf-ipcountry'];
  if (!code || ['XX', 'T1'].includes(code)) {
    try { const g = (await import('geoip-lite')).default; code = g.lookup(clientIp(req))?.country; } catch {}
  }
  return /^[A-Za-z]{2}$/.test(code || '') ? code.toUpperCase() : '';
}
// The phone's own time zone is a better guide than the internet address, which on mobile networks can point to another country.
{ const { mount } = await import('./ads/report-view.js'); mount(app); } // view-only ads report (/ads-report/<key>)
{ const { mount } = await import('./ads/live-view.js'); mount(app); } // live page (/live/<key>), same key as the report
app.get('/where', async (req, res) => {
  const code = pickCountry({ ip: await detectCode(req), tz: String(req.query.tz || '').slice(0, 60), langs: String(req.query.l || '').slice(0, 200) });
  let name = ''; try { name = code ? regionNames.of(code) : ''; } catch {}
  if (!name) return res.status(404).json({});
  res.set('Cache-Control', 'private, max-age=3600').json({ code, name, zones: zonesOf(code).join(' ') });
});
async function detectCountry(req) { const code = await detectCode(req); try { return code ? regionNames.of(code) : ''; } catch { return ''; } }
// Visitors in the EU, EEA, UK and Switzerland must tick the consent box. Everyone else sees a short line under the button.
const needsTick = (code, typedCountry) => (!!code && blockedSet().has(code)) || trackingBlocked(typedCountry);
// "Downloaded by over 10,000 ...": the earlier Facebook downloads plus everyone confirmed through this page. Counted every 10 minutes.
let proofCache = { t: 0, n: CONTENT.proofBase };
async function proofCount() {
  if (Date.now() - proofCache.t > 600000) { try { const { rows: [r] } = await q(`SELECT count(*) n FROM subscribers WHERE source='landing' AND confirmed_at IS NOT NULL`); proofCache = { t: Date.now(), n: CONTENT.proofBase + +r.n }; } catch { proofCache.t = Date.now(); } }
  return proofCache.n;
}
// Signed resend links: only the person who just signed up (holding this page) can ask for the email again, for one day.
const resendSig = (email, ts) => crypto.createHmac('sha256', E.CLICK_SECRET).update('resend|' + email + '|' + ts).digest('hex').slice(0, 32);
const maskEmail = e => { const [a = '', d = ''] = String(e || '').split('@'); return a ? a.slice(0, 2) + '***@' + d : ''; };
const thanks = (email, notice) => { const ts = String(Date.now()); return renderThanks({ email, already: !!notice?.already, from: E.FROM, subject: confirmSubject(), code: codeOn(), brand: E.BRAND, resend: { ts, sig: resendSig(email, ts) }, notice }); };
// Word of mouth: the share link and "Pass it on" box live in share.js (also used inside emails as {{SHARE_BOX}}).
// The email that delivers the manual, sent the moment someone confirms: see welcome.js.
// Sends the confirmation email now. If sending is down (or not connected yet), it waits in the queue and the
// worker sends it as soon as it can. Returns true when it went out straight away.
async function sendConfirm(s, first) {
  const code = codeOn() ? bookCode(s.token) : '', html = confirmHtml(s, first, code), subject = confirmSubject(first, code); // the code works on the check-your-email page
  if (sesConfigured()) { try { const via = confirmVia(s.id); await sendPlain(s.email, subject, html, { via }); // a plain note, like the book email
    await q('UPDATE subscribers SET confirm_via=coalesce(confirm_via,$2) WHERE id=$1', [s.id, via]).catch(() => {});
    // Recorded as sent, so the daily count, the bounce safety check and the rescue email all know it went out.
    await q(`INSERT INTO email_queue(subscriber_id,kind,subject,html,status,picked_at,sent_at) VALUES($1,'confirm',$2,$3,'sent',now(),now())`, [s.id, subject, html]).catch(e => console.error('confirm record', e.message));
    return true; } catch (e) { console.error('confirm email', e.message); } }
  await q(`INSERT INTO email_queue(subscriber_id,kind,subject,html,scheduled_at) SELECT $1,'confirm',$2,$3,now()
    WHERE NOT EXISTS (SELECT 1 FROM email_queue WHERE subscriber_id=$1 AND kind='confirm' AND status IN ('queued','sending'))`, [s.id, subject, html]);
  return false;
}
// Tokens are compared as uuid (uses the index); anything that is not a uuid is simply not found.
const subByToken = t => isUuid(t) ? q('SELECT * FROM subscribers WHERE token=$1', [t]).then(r => r.rows[0]).catch(() => null) : Promise.resolve(null);
const limited = makeLimiter({ perIp: +E.SIGNUP_LIMIT_PER_IP || 120 });
setInterval(() => limited.reset(), 3600e3);

// kevinashwe.com: the main website (home, about, Church, training, contact). It answers only on the main address.
app.use(makeSite({ q, emailAdmin, limited: makeLimiter({ perIp: 8, perEmail: 3 }), clientIp }));
app.use('/static', express.static(path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'public'), { maxAge: '30d', immutable: true }));
async function landing(req, res, { lp, values, error, status = 200, challenge = false } = {}) {
  const code = await detectCode(req), country = code ? (() => { try { return regionNames.of(code); } catch { return ''; } })() : '';
  lp = lp || await pickLanding(req, res);
  res.set('Cache-Control', 'private, no-store');
  res.status(status).send(renderLanding({ lp, content: CONTENT, site: SITE, brand: E.BRAND, address: E.ADDRESS, proofCount: await proofCount(), country, zones: zonesOf(code).join(' '), eu: needsTick(code, values?.country), values, error,
    tracking: { fields: trackingFields(req), scripts: trackingScripts(req) }, turnstileSite: challenge ? E.TURNSTILE_SITE : '', formTime: formStamp(E.CLICK_SECRET) }));
}
app.get('/', (req, res) => landing(req, res));
// Plain-language privacy policy. It describes what this system really does; have it checked by a lawyer for your countries.
export const privacyHtml = (e = E) => `<h2>Privacy policy</h2>
<p>This policy explains how ${esc(e.BRAND)} (${esc(e.ADDRESS)}) uses your information. Questions: ${esc(e.REPLY_TO)}.</p>
<h3>What we collect</h3><p>Your name, email address and country. When you sign up on our website we also note the time, your internet address and browser, and which advert or link brought you. When you sign up through a form on Facebook or Instagram, Meta passes us your name, email and country, the time, and which advert you saw. We also note when you confirm your email, download a resource, click a link in our emails, or buy from us.</p>
<h3>Why</h3><p>To send the free resource you asked for, and, only after you confirm your email, our emails about Church structure and systems. We use the advert information to see which adverts bring people who find our resources useful, so we spend less on adverts that do not.</p>
<h3>Your consent</h3><p>Nobody receives our emails until they confirm their address by clicking the link we send. You can unsubscribe in one click from any email, at any time.</p>
<h3>Who we share it with</h3><p>We never sell your data. We use Amazon Web Services to send email and store files. If an advert from Meta (Facebook, Instagram) or Google brought you, we tell that company, in scrambled (hashed) form or by its own reference number, that you signed up, confirmed, downloaded or bought, so it can measure the advert. We do not do this for people in the European Economic Area, the United Kingdom or Switzerland. Payments are handled by our payment provider; we never see your card details.</p>
<h3>How long we keep it</h3><p>While you are subscribed. If you unsubscribe, we keep your address only to make sure we never email you again. If you ask us to delete your data, we delete it and keep only a scrambled fingerprint of your email so we never add you again by mistake.</p>
<h3>Your rights</h3><p>You can see, download or delete your data at any time <a href=/data>on this page</a>, or by writing to ${esc(e.REPLY_TO)}. You may also complain to the data protection authority in your country.</p>`;
app.get('/privacy', (_, r) => r.send(page(privacyHtml())));

// Someone already on the list who signs up again from an ad: their name is only changed while they are still pending (so a stranger
// cannot rename a subscriber), and the ad that brought them is recorded if they had none, so ads reaching your existing list are counted.
const ATTR_COLS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid', 'gclid', 'fbp', 'fbc', 'landing_url', 'user_agent'];
const FRESH = `subscribers.utm_campaign IS NULL AND subscribers.fbclid IS NULL AND subscribers.gclid IS NULL AND EXCLUDED.attributed_at IS NOT NULL`;
const UPSERT_SET = [`name=CASE WHEN subscribers.status='pending' THEN EXCLUDED.name ELSE subscribers.name END`,
  ...[...ATTR_COLS, 'attributed_at'].map(k => `${k}=CASE WHEN ${FRESH} THEN EXCLUDED.${k} ELSE subscribers.${k} END`)].join(',');
app.post('/subscribe', express.urlencoded({ extended: false }), async (req, res) => {
  const b = req.body, ip = clientIp(req), name = tidyName(b.name).slice(0, 80), code = await detectCode(req);
  let email = String(b.email || '').trim().toLowerCase(), country = String(b.country || '').trim().slice(0, 60) || await detectCountry(req);
  { // they kept the country we guessed, but their phone's time zone says another country: use the phone's
    const tc = pickCountry({ ip: code, tz: b.tz, langs: b.l }); let tn = ''; try { tn = tc ? regionNames.of(tc) : ''; } catch {}
    if (tn && b.ca && country === String(b.ca).trim() && tn !== country) country = tn;
  }
  const at = readAttribution(b, req), tick = needsTick(code, country);
  // Any problem: show the same page again with what they typed still filled in, and the problem above the form.
  const role = ROLES.includes(b.role) ? b.role : null;
  const values = () => ({ name, email, country, role, consent: !!b.consent });
  // Every attempt is recorded with its outcome (masked email), so "I signed up and got nothing" can always be explained.
  const log = (outcome, detail = '') => q('INSERT INTO signup_log(outcome,email_mask,detail) VALUES($1,$2,$3)', [outcome, maskEmail(email), String(detail).slice(0, 200)]).catch(() => {});
  const fail = async (m, status = 400, extra = {}) => (log('form message', m), landing(req, res, { lp: await variantById(b.lpf || b.lpv, !!b.lpf), values: values(), error: m, status, ...extra }));
  const fill = fillSeconds(b.ft, E.CLICK_SECRET);
  // Robot trap: a hidden box people never see. Robots fill it in seconds; a phone's autofill can fill it too, so a person
  // who took a normal time over the form still goes through (the other checks below still apply).
  if (b.website && !(fill >= 4)) { log('robot trap', `filled in ${fill ?? '?'}s`); return res.send(thanks(email || 'your address')); }
  if (b.website) log('robot trap filled, let through', `filled in ${fill}s`);
  const hits = limited.hit(ip, email);
  if (!name) return fail('Please enter your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail('Please enter a valid email address, for example name@gmail.com.');
  if (!country) return fail('Please enter your country.');
  if (!role) return fail('Please tap the choice that describes you, under "Which best describes you?".');
  if (tick && !b.consent) return fail('Please tick the box to agree to receive emails, so we can send you the book.');
  { const [lp, dom] = email.split('@');
    if (TYPOS[dom]) { email = lp + '@' + TYPOS[dom]; return fail(`Did you mean ${email}? We have corrected it below. Press the button again to continue.`); }
    if (DISPOSABLE.has(dom)) return fail('Please use a permanent email address. Temporary addresses stop working before the book arrives.'); }
  // Robots and floods (botcheck.js): suspicious signups are asked to tick "I am human"; nobody real is turned away.
  { const turnstile = !!(E.TURNSTILE_SITE && E.TURNSTILE_SECRET), token = b['cf-turnstile-response'];
    const human = turnstile && !!token && await verifyTurnstile(token, E.TURNSTILE_SECRET, ip);
    const d = decide({ fill, ipCount: hits.ip, perIp: limited.perIp, turnstile, human });
    if (d === 'challenge') return fail(token ? 'The check did not go through. Please tick the box again, then press the button.' : 'One quick check: tick the box to show you are not a robot, then press the button again.', 200, { challenge: true });
    if (d === 'refuse') return fail('Too many attempts from your connection. Please try again in an hour.', 429);
    // The same email sent many times in an hour: do not send yet another email, just show the check-your-inbox page.
    if (hits.email > limited.perEmail) { log('same email too many times in an hour', `${hits.email} tries`); return res.send(thanks(email)); } }
  try { if (!(await dns.resolveMx(email.split('@')[1])).length) throw 0; } catch { return fail(`We cannot send email to ${email}. Please check the part after the @ for a typo.`); }
  const consentText = tick ? CONTENT.consent(E.BRAND) : 'Shown under the button: ' + CONTENT.note(E.BRAND);
  const { rows: [s] } = await q(`INSERT INTO subscribers(email,name,country,consent_text,consent_ip,source,${ATTR_COLS.join(',')},lp_variant,attributed_at) VALUES($1,$2,$3,$4,$5,'landing',$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
   ON CONFLICT(email) DO UPDATE SET ${UPSERT_SET} RETURNING *`, [email, name, country, consentText, ip, ...ATTR_COLS.map(k => at[k]), /^\d{1,6}$/.test(String(b.lpv || '')) ? +b.lpv : null, hasAttribution(at) ? new Date() : null]);
  // Came through a Pastor's "Pass it on" link: remember who shared (Admin > Sharers). Only for people new to the list.
  if (String(at.utm_source || '').toLowerCase() === 'referral' && !s.referred_by && !s.confirmed_at) {
    const by = await findSharer(q, at.utm_content).catch(() => null);
    if (by && by !== s.id) await q('UPDATE subscribers SET referred_by=$2 WHERE id=$1 AND referred_by IS NULL', [s.id, by]);
  }
  // Pastor or worker (roles.js). Someone already in the list keeps their series unless they had no answer yet.
  if (s.status !== 'subscribed' || !s.role) { await q('UPDATE subscribers SET role=$2, audience=$3 WHERE id=$1', [s.id, role, audienceOf(role)]); s.role = role; s.audience = audienceOf(role); }
  if (validZone(b.tz)) await q('UPDATE subscribers SET tz=$2 WHERE id=$1', [s.id, b.tz]); // so follow-ups reach them in daytime
  // Coming back after leaving. A new signup is a new, clear request, so they may join again, but only by confirming
  // from their inbox (which also proves an old bounced address works now). People who marked us as spam stay blocked.
  if (s.status === 'unsubscribed' || (s.status === 'suppressed' && s.suppressed_reason !== 'complaint')) {
    await q(`UPDATE subscribers SET status='pending', source='landing', name=$2, country=$3, consent_text=$4, consent_ip=$5, suppressed_reason=NULL, suppressed_at=NULL, confirm_sends=0, confirm_sent_at=NULL WHERE id=$1`, [s.id, name, country, consentText, ip]);
    s.status = 'pending';
  } else if (s.status === 'suppressed') return fail(`We cannot send email to this address. Please use a different email address, or write to ${E.REPLY_TO}.`);
  if (s.status === 'pending') {
    await q(`UPDATE subscribers SET confirm_sent_at=now(), confirm_sends=coalesce(confirm_sends,0)+1 WHERE id=$1`, [s.id]);
    await sendConfirm(s, firstName(name)).catch(console.error);
    log(+s.confirm_sends > 0 ? 'not confirmed yet, confirm email sent again' : 'new, confirm email sent');
  } else if (s.status === 'subscribed' || s.status === 'inactive') {
    // From your uploaded list: they asked for it themselves, so they become a new lead and get the book now. Everyone else: "here it is again".
    const adopted = s.source === 'import' && await adoptImport(s.id, { source: 'landing', name }).catch(e => { console.error('adopt', e.message); return null; });
    let queued = false;
    if (!adopted) queued = await queueAlready(q, s, firstName(s.name) || firstName(name)).catch(e => { console.error(e); return false; });
    log(adopted ? 'uploaded lead, now a new lead, book sent' : queued ? 'already on the list, book sent again' : 'already on the list, book was sent in the last 6 hours');
    return res.send(thanks(email, { already: true }));
  }
  res.send(thanks(email));
});
// "Send the email again" on the check-your-inbox page: signed, only for people still unconfirmed, at most 3 extra times, 2 minutes apart.
app.post('/resend', express.urlencoded({ extended: false }), async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase(), ts = String(req.body.ts || '');
  if (!/^\d{13}$/.test(ts) || Date.now() - +ts > 864e5 || !safeEqual(resendSig(email, ts), req.body.sig)) return res.status(400).send(thanks(email, { err: 'This page has expired. Please sign up again on the main page.' }));
  if (limited(clientIp(req), email)) return res.status(429).send(thanks(email, { err: 'Too many attempts. Please try again in an hour.' }));
  const { rows: [s] } = await q(`UPDATE subscribers SET confirm_sent_at=now(), confirm_sends=coalesce(confirm_sends,0)+1 WHERE email=$1 AND status='pending'
    AND coalesce(confirm_sends,0) < 4 AND (confirm_sent_at IS NULL OR confirm_sent_at < now() - interval '2 minutes') RETURNING *`, [email]);
  if (s) { let sent = false; try { sent = await sendConfirm(s, firstName(s.name)); } catch (e) { console.error(e); return res.send(thanks(email, { err: 'We could not send it just now. Please try again in a few minutes.' })); } return res.send(thanks(email, { ok: sent ? 'Sent again. Please check your inbox, Promotions and Spam.' : 'Your email is in the queue and will arrive shortly. Please check your inbox, Promotions and Spam.' })); }
  const { rows: [x] } = await q('SELECT status, confirm_sends FROM subscribers WHERE email=$1', [email]);
  const why = x?.status === 'subscribed' ? 'This email address is already confirmed. Check your inbox for the book.' : x && +x.confirm_sends >= 4 ? 'We have already sent it several times. Please check Promotions and Spam, or sign up with a different address.' : 'We just sent it. Please wait two minutes before asking again.';
  res.send(thanks(email, { ok: why }));
});

// Confirms a person (by the email link or the book code): the first time schedules the book and follow-ups and tells Meta.
async function confirmSub(s, by) {
  if (s.status !== 'pending') return;
  const c = await pool.connect(); let first = false;
  try {
    await c.query('BEGIN');
    const u = await c.query(`UPDATE subscribers SET status='subscribed', confirmed_at=now(), confirmed_by=$2 WHERE id=$1 AND status='pending'`, [s.id, by]);
    if (u.rowCount) { first = true; // only the first confirmation schedules emails
      await startNewLead(c, s); // the welcome letter with the book, then the follow-ups (workers get their own, roles.js)
    }
    await c.query('COMMIT');
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  if (first) onConfirmed(s.id).catch(console.error); // tell Meta and Google this person is a real, confirmed lead
  if (first && s.referred_by) rewardSharer(q, s.id).catch(console.error); // thank the Pastor who shared (and the gift at the goal)
}
const confirmedPage = s => page(`<h2>Confirmed!</h2><p style="font-size:18px">Your free copy is on its way. <a href="/download/${s.token}">Or download it now.</a></p>${INBOX_NOTE}${shareBox(s)}`);
app.get('/confirm/:t', async (req, res) => {
  const s = await subByToken(req.params.t);
  if (!s || s.status === 'suppressed') return res.status(404).send(page('<p>Invalid link.</p>'));
  await confirmSub(s, 'link');
  res.send(confirmedPage(s));
});
// The 4 digit book code typed on the check-your-email page (no link to tap). Only works on the page where they signed up
// (its signed email and time), and only 5 wrong tries per person; after that, the link in the email.
app.post('/confirm-code', express.urlencoded({ extended: false, limit: '4kb' }), async (req, res) => {
  const json = /json/.test(req.get('accept') || ''), out = (code, o) => json ? res.status(code).json(o) : res.status(code).send(page(`<p>${esc(o.m)}</p><p><a href="javascript:history.back()">Go back</a></p>`));
  const email = signedSignup(req.body);
  if (!email) return out(400, { ok: false, m: 'This page has expired. Please tap the link in the email instead.' });
  if (limited(clientIp(req), email)) return out(429, { ok: false, m: 'Too many attempts. Please tap the link in the email instead.' });
  const { rows: [s] } = await q('SELECT * FROM subscribers WHERE email=$1', [email]);
  if (!s || s.status === 'suppressed') return out(400, { ok: false, m: 'Please tap the link in the email instead.' });
  if (s.status !== 'pending') return json ? res.json({ ok: true }) : res.send(confirmedPage(s)); // already confirmed
  if (+(s.code_tries || 0) >= 5) return out(429, { ok: false, m: 'Too many wrong codes. Please tap the link in the email instead.' });
  const code = String(req.body.code || '').replace(/\D/g, '');
  if (!safeEqual(code, bookCode(s.token))) {
    const { rows: [t] } = await q('UPDATE subscribers SET code_tries=coalesce(code_tries,0)+1 WHERE id=$1 RETURNING code_tries', [s.id]);
    const left = Math.max(0, 5 - t.code_tries);
    return out(400, { ok: false, m: left ? `That code is not right. Check the email and try again (${left} ${left === 1 ? 'try' : 'tries'} left).` : 'Too many wrong codes. Please tap the link in the email instead.' });
  }
  await confirmSub(s, 'code');
  json ? res.json({ ok: true }) : res.send(confirmedPage(s));
});

const LOCAL_FILE = new URL('../files/' + (E.LOCAL_FILE || '23-signs.pdf').replace(/[^\w.-]/g, ''), import.meta.url).pathname;
// Sends the book file itself (S3 signed link, the LEAD_MAGNET_URL, or the copy kept on this server).
async function serveBook(res) {
  if (!E.S3_BUCKET && /^https?:\/\//.test(E.LEAD_MAGNET_URL || '') && !/PASTE/.test(E.LEAD_MAGNET_URL)) return res.redirect(E.LEAD_MAGNET_URL);
  if (!E.S3_BUCKET) return res.download(LOCAL_FILE, E.S3_FILENAME || 'download.pdf', e => e && !res.headersSent && res.status(404).send(page('<p>The file is not available right now. Please try again later.</p>'))); // the manual kept on this server
  res.redirect(await getSignedUrl(s3, new GetObjectCommand({ Bucket: E.S3_BUCKET, Key: E.S3_KEY, ResponseContentDisposition: `attachment; filename="${E.S3_FILENAME || 'download.pdf'}"` }), { expiresIn: 600 }));
}
const countDownload = s => q(`UPDATE subscribers SET downloads=coalesce(downloads,0)+1, downloaded_at=coalesce(downloaded_at, now()) WHERE id=$1`, [s.id]).then(() => onDownloaded(s.id)).catch(e => console.error('download log', e.message)); // never blocks the download
app.get('/download/:t', async (req, res) => { // permanent email link, short-lived presigned file link
  const s = await subByToken(req.params.t);
  if (!s || !['subscribed', 'unsubscribed'].includes(s.status)) return res.status(403).send(page('<p>This link is not active. Please sign up again on <a href=/>our page</a>.</p>'));
  countDownload(s);
  return serveBook(res);
});

// The 2027 Training Calendar for the uploaded list (comeback.js). The email link opens a page with one button; only
// pressing it (a POST) counts as a download, so email security scanners that open links cannot add people by mistake.
app.get('/calendar/:t', async (req, res) => {
  // Kevin's test emails use the link /calendar/preview: it shows the same page and downloads the book, without counting anyone.
  const s = req.params.t === 'preview' ? { status: 'subscribed', token: 'preview' } : await subByToken(req.params.t);
  if (!s || !['subscribed', 'inactive', 'unsubscribed'].includes(s.status)) return res.status(403).send(page('<p>This link is not active. You can get my free book on <a href=/>our page</a>.</p>'));
  res.set('X-Robots-Tag', 'noindex').send(page(`<h2>Your free copy</h2><p style="font-size:18px"><b>How to Build Your Church: 2027 Training Calendar</b></p><p>A practical handbook to plan a full year of worker training, prayer and fasting in one meeting with your leaders.</p>
<form method=post action="/calendar/${esc(s.token)}"><button style="font-size:18px">Download my free copy</button></form>
<p style="font-size:15px;color:#555">I will also send you my free book, <i>23 Signs Your Church Structure or System Is Broken</i>, by email, with a few short lessons after it. You can stop them at any time.</p>`, 'Your free copy'));
});
app.post('/calendar/:t', async (req, res) => {
  const { CALENDAR_FILE: file } = await import('./comeback.js');
  if (req.params.t === 'preview') return res.download(file, 'How-to-Build-Your-Church-2027-Training-Calendar.pdf');
  const s = await subByToken(req.params.t);
  if (!s || !['subscribed', 'inactive', 'unsubscribed'].includes(s.status)) return res.status(403).send(page('<p>This link is not active.</p>'));
  const { onCalendarDownload, CALENDAR_FILE } = await import('./comeback.js');
  if (s.status !== 'unsubscribed') await onCalendarDownload(s).catch(e => console.error('calendar download', e.message)); // never blocks the download
  res.download(CALENDAR_FILE, 'How-to-Build-Your-Church-2027-Training-Calendar.pdf', e => e && !res.headersSent && res.status(404).send(page('<p>The file is not available right now. Please try again later.</p>')));
});

// The check-your-email page watches for the confirmation (most people confirm within minutes, often in another app),
// then shows the download right there. It only proves itself with the page's own signed email and time, never the person's
// private link, so someone who typed another person's address can learn nothing but "confirmed" and get the free book.
const signedSignup = qy => { const email = String(qy.email || '').trim().toLowerCase(), ts = String(qy.ts || '');
  return /^\d{13}$/.test(ts) && Date.now() - +ts < 864e5 && safeEqual(resendSig(email, ts), String(qy.sig || '')) ? email : null; };
// Taps on the check-your-email page: only from that page (signed), only known actions, at most 30 per person a day.
const TAPS = new Set(['seen', 'seen_already', 'open_app_android', 'open_app_iphone', 'open_web', 'open_web_fallback', 'resend', 'help_email', 'fix_open', 'fix_send']);
app.post('/tap', express.urlencoded({ extended: false, limit: '2kb', type: () => true }), async (req, res) => {
  res.status(204).end();
  const email = signedSignup(req.body || {}), what = String(req.body?.what || ''); if (!email || !TAPS.has(what)) return;
  await q(`INSERT INTO page_taps(subscriber_id, what) SELECT id, $2 FROM subscribers WHERE email=$1
    AND (SELECT count(*) FROM page_taps t WHERE t.subscriber_id=subscribers.id AND t.at > now() - interval '1 day') < 30`, [email, what]).catch(e => console.error('tap', e.message));
});
// "Wrong email? Fix it" on the check-your-email page: moves the unconfirmed signup to the corrected address and sends the
// confirmation there (with a new link, so the mistyped address cannot confirm it). Signed, so only that page can do it.
app.post('/fix-email', express.urlencoded({ extended: false, limit: '4kb' }), async (req, res) => {
  const old = signedSignup(req.body); if (!old) return res.status(400).send(thanks(String(req.body.email || ''), { err: 'This page has expired. Please sign up again on the main page.' }));
  let email = String(req.body.newemail || '').trim().toLowerCase();
  const again = m => res.send(thanks(old, { err: m }));
  if (limited(clientIp(req), old)) return res.status(429).send(thanks(old, { err: 'Too many attempts. Please try again in an hour.' }));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return again('Please enter a valid email address, for example name@gmail.com.');
  { const [lp, dom] = email.split('@'); if (TYPOS[dom]) email = lp + '@' + TYPOS[dom]; if (DISPOSABLE.has(dom)) return again('Please use a permanent email address.'); }
  if (email === old) { // the address was right, so they could not find the email: send it again and tell them how to search for it
    const found = 'We sent it again. In Gmail, search for The School of the Local Church. Also check Promotions and Spam.';
    const { rows: [s] } = await q(`UPDATE subscribers SET confirm_sent_at=now(), confirm_sends=coalesce(confirm_sends,0)+1 WHERE email=$1 AND status='pending'
      AND coalesce(confirm_sends,0) < 4 AND (confirm_sent_at IS NULL OR confirm_sent_at < now() - interval '2 minutes') RETURNING *`, [old]);
    if (s) { try { await sendConfirm(s, firstName(s.name)); } catch (e) { console.error(e); return again('We could not send it just now. Please try again in a few minutes.'); } }
    return res.send(thanks(old, { ok: s ? found : 'That is the same address and we sent it a moment ago. In Gmail, search for The School of the Local Church. Also check Promotions and Spam.' }));
  }
  try { if (!(await dns.resolveMx(email.split('@')[1])).length) throw 0; } catch { return again(`We cannot send email to ${email}. Please check the part after the @ for a typo.`); }
  const { rows: [s] } = await q('SELECT * FROM subscribers WHERE email=$1', [old]);
  if (!s || s.status !== 'pending') return res.send(thanks(old, { ok: 'This address is already confirmed. Check its inbox for the book.' }));
  const log = (outcome, d = '') => q('INSERT INTO signup_log(outcome,email_mask,detail) VALUES($1,$2,$3)', [outcome, maskEmail(email), d]).catch(() => {});
  const { rows: [n] } = await q('SELECT * FROM subscribers WHERE email=$1', [email]);
  if (!n) {
    await q(`UPDATE email_queue SET status='skipped', error='address corrected' WHERE subscriber_id=$1 AND status='queued'`, [s.id]);
    const { rows: [u] } = await q(`UPDATE subscribers SET email=$2, token=gen_random_uuid(), confirm_sends=1, confirm_sent_at=now(), reminded_at=NULL, reminded2_at=NULL, code_tries=0
      WHERE id=$1 AND status='pending' RETURNING *`, [s.id, email]);
    if (!u) return again('Something changed. Please sign up again on the main page.');
    await sendConfirm(u, firstName(u.name)).catch(console.error); log('email fixed, confirm email sent', 'was ' + maskEmail(old));
    return res.send(thanks(email, { ok: `Sent to ${email}. Please check that inbox now.` }));
  }
  if (n.status === 'suppressed' || n.status === 'unsubscribed') return again(`We cannot send email to ${email}. Please use a different address, or write to ${E.REPLY_TO}.`);
  // The corrected address is already with us: the mistyped signup is set aside, and the right address gets what it needs.
  await q(`UPDATE subscribers SET status='suppressed', suppressed_reason='replaced by corrected address', suppressed_at=now() WHERE id=$1 AND status='pending'`, [s.id]);
  await q(`UPDATE email_queue SET status='skipped', error='address corrected' WHERE subscriber_id=$1 AND status='queued'`, [s.id]);
  if (n.status === 'pending') {
    const { rows: [u] } = await q(`UPDATE subscribers SET confirm_sent_at=now(), confirm_sends=coalesce(confirm_sends,0)+1 WHERE id=$1 RETURNING *`, [n.id]);
    await sendConfirm(u, firstName(u.name)).catch(console.error); log('email fixed, confirm email sent', 'was ' + maskEmail(old));
    return res.send(thanks(email, { ok: `Sent to ${email}. Please check that inbox now.` }));
  }
  await queueAlready(q, n, firstName(n.name)).catch(console.error); log('email fixed, already on the list, book sent', 'was ' + maskEmail(old));
  res.send(thanks(email, { already: true }));
});
app.get('/signup-status', async (req, res) => {
  const email = signedSignup(req.query); if (!email) return res.status(400).json({ ok: false });
  const { rows: [s] } = await q('SELECT status FROM subscribers WHERE email=$1', [email]);
  res.set('Cache-Control', 'no-store').json({ ok: true, confirmed: s?.status === 'subscribed' });
});
app.get('/book', async (req, res) => {
  const email = signedSignup(req.query);
  const { rows: [s] } = email ? await q(`SELECT * FROM subscribers WHERE email=$1 AND status IN ('subscribed','inactive')`, [email]) : { rows: [] };
  if (!s) return res.status(403).send(page('<p>This link is not active yet. Tap the link in the email we sent you first.</p>'));
  countDownload(s);
  return serveBook(res);
});
// The thank-you gift for sharers (share.js): only a Pastor who has earned it can open their link.
app.get('/gift/:t', async (req, res) => {
  const s = await subByToken(req.params.t), ok = s && (await q('SELECT 1 FROM referral_rewards WHERE sharer_id=$1', [s.id])).rowCount;
  if (!ok) return res.status(403).send(page('<p>This gift link is not active. Gifts are sent to Pastors after friends they shared the free book with have confirmed.</p>'));
  res.download(GIFT_PATH, (reward().gift || 'Gift').replace(/[^\w .,'-]/g, '') + ' - Kevin Ashwe.pdf', e => e && !res.headersSent && res.status(404).send(page('<p>The file is not available right now. Please try again later.</p>')));
});
const unsub = async (req, res) => { if (isUuid(req.params.t)) { await q(`UPDATE subscribers SET status='unsubscribed', unsubscribed_at=now() WHERE token=$1 AND status IN ('pending','subscribed')`, [req.params.t]).catch(() => {});
    await q('UPDATE event_registrations SET emails_off=true WHERE token=$1', [req.params.t]).catch(() => {}); // event reminders use the registration's own link
    await q(`UPDATE orders SET reminded_at=coalesce(reminded_at, now()) WHERE lower(email)=(SELECT lower(email) FROM orders WHERE token=$1) AND status='pending'`, [req.params.t]).catch(() => {}); } // store emails use the order's link: no cart reminder after this
  res.send(page('<h2>You are unsubscribed.</h2><p>You will not receive further emails.</p>')); };
app.get('/u/:t', (req, res) => res.send(page(`<h2>Unsubscribe?</h2><p>Click the button to stop receiving emails.</p><form method=post action="/u/${esc(req.params.t)}"><button>Yes, unsubscribe me</button></form>`)));
app.post('/u/:t', express.urlencoded({ extended: false }), unsub); // also serves RFC 8058 one-click // POST supports RFC 8058 one-click

const SNS_TOPICS = String(E.SNS_TOPIC_ARN || '').split(',').map(s => s.trim()).filter(Boolean);
if (!SNS_TOPICS.length) console.error('WARNING: SNS_TOPIC_ARN is not set. Bounce messages from any Amazon topic are accepted. Set it in .env.');
app.post('/sns', express.text({ type: '*/*', limit: '1mb' }), (req, res) => { // SES bounces and complaints via SNS
  let m; try { m = JSON.parse(req.body); } catch { return res.sendStatus(400); }
  validator.validate(m, async err => {
    if (err) return res.sendStatus(403);
    // A valid Amazon signature only proves the message came from SOME Amazon account. Only accept your own topic,
    // or anyone with an AWS account could subscribe this address to their topic and suppress your whole list.
    if (SNS_TOPICS.length && !SNS_TOPICS.includes(m.TopicArn)) { console.error('SNS message from an unknown topic refused:', m.TopicArn); return res.sendStatus(403); }
    try {
      if (m.Type === 'SubscriptionConfirmation') await fetch(m.SubscribeURL);
      if (m.Type === 'Notification') {
        const e = JSON.parse(m.Message), t = e.eventType || e.notificationType;
        let list = [], why = '';
        if (t === 'Bounce' && e.bounce.bounceType === 'Permanent') { list = e.bounce.bouncedRecipients; why = 'bounce'; }
        if (t === 'Complaint') { list = e.complaint.complainedRecipients; why = 'complaint'; }
        for (const r of list) await q(`UPDATE subscribers SET status='suppressed', suppressed_reason=$2, suppressed_at=now() WHERE email=$1`, [r.emailAddress.toLowerCase(), why]);
      }
      res.sendStatus(200);
    } catch (e) { console.error('SNS handling failed', e); res.sendStatus(500); } // Amazon retries on 500
  });
});

// Resend bounces and complaints (Resend > Webhooks, events email.bounced and email.complained, signing secret in RESEND_WEBHOOK_SECRET).
app.post('/webhook/resend', express.raw({ type: '*/*', limit: '1mb' }), async (req, res) => {
  const raw = req.body.toString('utf8');
  if (!verifyResendWebhook(raw, { id: req.get('svix-id'), timestamp: req.get('svix-timestamp'), signature: req.get('svix-signature') }, E.RESEND_WEBHOOK_SECRET)) return res.sendStatus(403);
  let ev; try { ev = JSON.parse(raw); } catch { return res.sendStatus(400); }
  const { why, emails } = resendSuppressions(ev);
  for (const e of emails) await q(`UPDATE subscribers SET status='suppressed', suppressed_reason=$2, suppressed_at=now() WHERE lower(email)=$1 AND status<>'suppressed'`, [e, why]);
  res.sendStatus(200);
});

// Brevo bounces and complaints (Brevo > Transactional > Settings > Webhook, events Hard bounce, Invalid email and Marked as spam).
// Replies to the comeback emails, from Brevo inbound parsing (inbound.js). The URL carries its own secret.
app.post('/webhook/brevo-inbound', express.json({ type: '*/*', limit: '15mb' }), async (req, res) => {
  const { inboundSecret, handleInbound } = await import('./inbound.js'), a = Buffer.from(String(req.query.key || '')), b = Buffer.from(inboundSecret());
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.sendStatus(403);
  try { await handleInbound(req.body?.items || (req.body?.From ? [req.body] : [])); res.sendStatus(200); }
  catch (e) { console.error('inbound reply', e); res.sendStatus(500); } // Brevo tries again; a reply is never handled twice
});
// The webhook URL is https://join.kevinashwe.com/webhook/brevo?key= followed by BREVO_WEBHOOK_SECRET from .env.
app.post('/webhook/brevo', express.json({ type: '*/*', limit: '1mb' }), async (req, res) => {
  if (!verifyBrevoWebhook({ key: req.query.key, authorization: req.get('authorization') }, E.BREVO_WEBHOOK_SECRET)) return res.sendStatus(403);
  for (const { email, why } of brevoSuppressions(req.body)) await q(`UPDATE subscribers SET status='suppressed', suppressed_reason=$2, suppressed_at=now() WHERE lower(email)=$1 AND status<>'suppressed'`, [email, why]);
  res.sendStatus(200);
});

// Every /admin page is behind adminAuth.guard (above). Kept as a second check on each admin route.
const admin = adminAuth.guard;
app.get('/admin', admin, async (_, r) => {
  const br = await breakerState(), rm = await reminderStats(), warn = [];
  if (br.paused) warn.push(`<b>Sending is PAUSED by the circuit breaker.</b> Since ${esc(new Date(br.since).toLocaleString('en-GB'))}: ${br.sent} sent, ${br.b} bounces, ${br.c} complaints (limits: 2% bounces, 0.05% complaints). Fix the cause first (usually a bad imported list), then resume. Resuming starts the count again from now.<form method=post action=/admin/breaker/resume onsubmit="return confirm('Resume sending? Only do this after fixing the cause of the bounces or complaints.')"><button style="background:#a33;margin-top:8px">Resume sending</button></form>`);
  const { rows: [dl] } = await q(`SELECT count(*) FILTER (WHERE confirmed_at > now()-interval '30 days') conf, count(*) FILTER (WHERE confirmed_at > now()-interval '30 days' AND downloaded_at IS NOT NULL) dl FROM subscribers`);
  const quota = await getQuota(), via = provider(), sesReady = via === 'resend' || via === 'brevo' || !!quota || !!SNS_TOPICS.length; // before email is set up, one plain note instead of technical warnings
  const bk = backupStatus(); if (bk.visible && !bk.ok) warn.push(`<b>Backups need attention.</b> ${esc(backupText(bk))} See <a href=/admin/backups>Backups</a>.`);
  if (!sesReady) warn.unshift('<b>Email sending is not connected yet.</b> It starts once Amazon (AWS), Resend or Brevo is set up. Until then nothing is sent, and new signups wait safely in the queue.');
  else if (via === 'resend') { if (!E.RESEND_WEBHOOK_SECRET) warn.push('<b>Resend bounce alerts are not connected.</b> Add the webhook in Resend and put its signing secret in RESEND_WEBHOOK_SECRET in .env, so bounced addresses stop getting emails.'); }
  else if (via === 'brevo') { if (!E.BREVO_WEBHOOK_SECRET) warn.push('<b>Brevo bounce alerts are not connected.</b> Put a long random BREVO_WEBHOOK_SECRET in .env and add the webhook in Brevo, so bounced addresses stop getting emails.'); }
  else if (!SNS_TOPICS.length) warn.push('<b>SNS_TOPIC_ARN is not set.</b> Put your bounce topic ARN in .env so bounce messages from other Amazon accounts are refused.');
  const { rows: [cl] } = await q(`SELECT count(*) clicks, count(DISTINCT subscriber_id) people FROM clicks WHERE at>now()-interval '7 days'`); const { rows } = await q(`SELECT status, count(*) FROM subscribers GROUP BY 1`), { rows: [qq] } = await q(`SELECT count(*) FILTER (WHERE status='queued') queued, count(*) FILTER (WHERE status='sent') sent, count(*) FILTER (WHERE status='failed') failed FROM email_queue`);
  r.send(page(`${NAV}<h2>Dashboard</h2><p style="font:12px Arial;color:#667">Version ${esc(E.APP_VERSION || 'unknown')}. Updates install by themselves within about 5 minutes.</p>${warn.map(w => `<div style="background:#fff3f3;border:1px solid #e0b4b4;padding:12px;border-radius:8px;margin:10px 0;font:14px Arial">${w}</div>`).join('')}<pre style="white-space:pre-wrap;word-break:break-word">${rows.map(x => x.status + ': ' + x.count).join('\n')}\n\nQueued: ${qq.queued}  Sent: ${qq.sent}  Failed: ${qq.failed}\nClicks (7 days): ${cl.clicks} from ${cl.people} people\nDownloaded the manual (confirmed in the last 30 days): ${dl.dl} of ${dl.conf}${+dl.conf ? ' (' + Math.round(100 * dl.dl / dl.conf) + '%)' : ''}\nConfirmation reminders (30 days): ${rm.reminded} sent, ${rm.confirmed_after} confirmed after it${rm.reminded ? ' (' + Math.round(100 * rm.confirmed_after / rm.reminded) + '%)' : ''}\n\n${via === 'resend' ? 'Sending with: Resend. ' + (quota ? quota.sent + ' sent in 24h' + (quota.max === Infinity ? '' : ' of ' + quota.max + ' allowed (RESEND_DAILY_LIMIT)') : '') : 'SES: ' + (quota ? quota.sent + ' sent in 24h of ' + quota.max + ' allowed, max ' + quota.rate + ' per second' : (sesReady ? 'quota unavailable (add ses:GetAccount permission)' : 'not connected yet'))}</pre>
<div style="border:2px solid #1a3a5c;padding:14px;margin:14px 0"><b>Newsletters</b><p style="font:14px Arial">Write tips and articles, get help drafting them, send a test to yourself, then send now, later or in stages. Each one shows who clicked and who left.</p><a href=/admin/newsletters><button type=button>Go to Newsletters</button></a></div>
<p><a href=/admin/export.csv>Excel (CSV)</a> | <a href=/admin/export.xml>XML</a></p>`, 'Admin'));
});
app.post('/admin/breaker/resume', admin, async (_, res) => { await resumeBreaker(); res.send(page(`${NAV}<p>Sending resumed. The worker picks this up within a minute. The breaker counts bounces and complaints again from now, and pauses again if they stay high.</p><p><a href=/admin>Back</a></p>`)); });

// ---- Import existing leads ----
app.get('/admin/import', admin, async (_, r) => { const auto = await autoImportReports(); r.send(page(`${NAV}<h2>Import existing leads</h2>${auto.length ? `<h3>Imported for you by the server</h3>${auto.map(x => `<pre style="white-space:pre-wrap">${esc(x)}</pre>`).join('')}` : ''}<p style="font:14px Arial">Upload an Excel file (.xlsx) or a CSV, straight from Meta's Leads Center or anywhere else. The columns are found by their names (for example full_name, email, phone_number, country). Only the email is required. If there is no country column, the country is worked out from international phone numbers (+234 means Nigeria), then the box below is used, then "Unknown". Invalid emails and domains that cannot receive mail are skipped. Duplicates are merged, and anyone unsubscribed or suppressed stays that way.</p><label>File (.xlsx or .csv)</label><input type=file id=f accept=".xlsx,.csv,.txt,.tsv"><label>Tag for everyone in this file (optional)</label><input id=t placeholder="e.g. facebook-leads"><label>Country for anyone whose country is unknown (optional)</label><input id=c placeholder="e.g. Nigeria"><label style="display:flex;gap:8px;align-items:center"><input type=checkbox id=b style="width:auto;margin:0"> This file is a list of people to BLOCK (unsubscribes, bounces or complaints from GMass or anywhere else). They will never be emailed.</label><button onclick="go()">Import</button><pre id=o style="white-space:pre-wrap"></pre><p style="font:14px Arial">Uploaded the wrong file? <a href=/admin/import/undo>Delete imported leads</a></p><script>async function go(){const f=document.getElementById('f').files[0];if(!f)return;const o=document.getElementById('o');o.textContent='Importing. Large lists take a minute or two...';const r=await fetch('/admin/import?tag='+encodeURIComponent(document.getElementById('t').value)+'&country='+encodeURIComponent(document.getElementById('c').value)+(document.getElementById('b').checked?'&block=1':''),{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:f});o.textContent=await r.text();}</script>`, 'Import')); });
app.post('/admin/import', admin, express.raw({ type: '*/*', limit: '25mb' }), async (req, res) => {
  res.send(await importLeads(Buffer.isBuffer(req.body) ? req.body : Buffer.from(String(req.body || '')), { tag: req.query.tag, country: req.query.country, block: req.query.block === '1' }));
});

// ---- Undo an import ----
// Only people who came in through an import and are still plain subscribers. Anyone who unsubscribed, bounced,
// complained or bought is kept, so they can never be emailed again by mistake after a re-upload.
const UNDO_WHERE = `source='import' AND status='subscribed' AND suppressed_at IS NULL AND NOT EXISTS (SELECT 1 FROM purchases p WHERE p.subscriber_id=subscribers.id)`;
app.get('/admin/import/undo', admin, async (_, r) => {
  const { rows } = await q(`WITH x AS (SELECT to_char(created_at AT TIME ZONE $1,'YYYY-MM-DD') AS day, tags FROM subscribers WHERE ${UNDO_WHERE})
    SELECT day, count(*)::int AS n, (SELECT string_agg(DISTINCT t, ', ') FROM x x2, unnest(x2.tags) t WHERE x2.day=x.day) AS tags FROM x GROUP BY day ORDER BY day DESC`, [E.TIMEZONE || 'Africa/Lagos']);
  const total = rows.reduce((a, x) => a + x.n, 0);
  const form = (day, label, n) => `<form method=post action=/admin/import/undo style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0"><input type=hidden name=day value="${esc(day)}"><input name=confirm required autocomplete=off placeholder="Type DELETE" aria-label="Type DELETE to confirm deleting ${n} leads" style="width:120px;margin:0"><button style="background:#a33;margin:0">${label}</button></form>`;
  r.send(page(`${NAV}<h2>Delete imported leads</h2><p style="font:14px Arial">This removes leads that came in through Import, so you can upload a corrected file. Type DELETE in the box next to a button, then press it. People who signed up on your page are never touched. Imported people who unsubscribed, bounced or bought are kept, so they are never emailed by mistake if you upload them again.</p>
  ${rows.length ? `<table style="font:14px Arial;border-collapse:collapse" cellpadding=6><tr><th align=left>Imported on</th><th align=left>Leads</th><th align=left>Tags</th><th></th></tr>${rows.map(x => `<tr><td>${esc(x.day)}</td><td>${x.n}</td><td>${esc(x.tags || '')}</td><td>${form(x.day, 'Delete these', x.n)}</td></tr>`).join('')}</table>
  <p>${form('all', `Delete all ${total} imported leads`, total)}</p>` : '<p>There are no imported leads to delete.</p>'}<p><a href=/admin/import>Back to Import</a></p>`, 'Delete imported leads'));
});
app.post('/admin/import/undo', admin, express.urlencoded({ extended: false }), async (req, res) => {
  const day = String(req.body.day || ''), all = day === 'all';
  if (!all && !/^\d{4}-\d{2}-\d{2}$/.test(day)) return res.status(400).send(page(`${NAV}<p>Pick a day to delete.</p>`));
  if (String(req.body.confirm || '').trim().toUpperCase() !== 'DELETE') return res.status(400).send(page(`${NAV}<p>Nothing was deleted. Type the word DELETE in the box next to the button, then press it.</p><p><a href=/admin/import/undo>Back</a></p>`, 'Not deleted'));
  const where = `${UNDO_WHERE}${all ? '' : ` AND to_char(created_at AT TIME ZONE $1,'YYYY-MM-DD')=$2`}`, args = all ? [] : [E.TIMEZONE || 'Africa/Lagos', day];
  const ids = `SELECT id FROM subscribers WHERE ${where}`;
  await q(`DELETE FROM email_queue WHERE subscriber_id IN (${ids})`, args);
  const { rowCount } = await q(`DELETE FROM subscribers WHERE ${where}`, args);
  res.send(page(`${NAV}<h2>Done</h2><p>Deleted ${rowCount} imported lead${rowCount === 1 ? '' : 's'}${all ? '' : ` from ${esc(day)}`}. You can now upload the file again.</p><p><a href=/admin/import/undo>Back</a> | <a href=/admin/import>Import leads</a></p>`, 'Deleted'));
});

// ---- Drip sequence editor ----
const urlenc = express.urlencoded({ extended: false, limit: '1mb' });
// Backups: the daily copies of the whole list, made by the backup container. Download one now and then and keep it off the server.
app.get('/admin/backups', admin, (req, res) => {
  const list = listBackups(), st = backupStatus();
  const body = !list ? '<p>The backups folder is not visible here. On the VPS, backups are made by the "backup" part of Lead Engine and appear here once it has run.</p>'
    : `<p>${esc(backupText(st))}</p><p>A copy of your whole database (subscribers, emails, results) is saved every day on the server and kept for 14 days. If the server is ever lost, these copies are lost with it, so <b>download one about once a week</b> and keep it in Google Drive or on a laptop. The files hold personal data: keep them private.</p>
${list.length ? `<table style="border-collapse:collapse;font:14px Arial">${list.map(b => `<tr><td style="padding:6px 12px 6px 0">${esc(b.name)}</td><td style="padding:6px 12px">${Math.max(1, Math.round(b.size / 1024))} KB</td><td><a href="/admin/backups/${encodeURIComponent(b.name)}">Download</a></td></tr>`).join('')}</table>` : ''}`;
  res.send(page(`${NAV}<h2>Backups</h2>${st.failed ? '<p style="color:#a33"><b>The last backup attempt failed.</b> Check with: docker compose logs backup</p>' : ''}${body}`, 'Backups'));
});
app.get('/admin/backups/:name', admin, (req, res) => {
  const f = backupPath(req.params.name); if (!f || !fs.existsSync(f)) return res.status(404).send('Not found');
  res.set('Cache-Control', 'no-store'); res.download(f, req.params.name);
});
app.use('/admin/ads', admin, makeAdsRouter({ page, NAV })); // the ads agent
app.use('/admin/newsletters', admin, makeNewsletterRouter({ page, NAV })); // newsletters: write, test, send, results
const blog = makeBlog({ page, NAV, detectCode, regionName: c => { try { return regionNames.of(c); } catch { return ''; } }, needsTick, CONTENT });
app.use('/admin/blog', admin, blog.adm); // the blog editor
{ const { makeAssessmentsAdmin } = await import('./assessments.js'); app.use('/admin/assessments', admin, makeAssessmentsAdmin({ q, page, NAV })); } // Church Structure Assessments from the main site
app.use(blog.pub); // the public blog, sitemap, robots.txt and llms.txt
app.get('/admin/sequence', admin, async (req, r) => {
  const msg = String(req.query.m || '').slice(0, 400), at = String(req.query.at || '');
  const note = where => msg && at === where ? `<p role=status style="font:600 15px Arial;background:#e6f2e6;color:#1d4d1d;border-radius:8px;padding:10px 12px;margin:0 0 12px">${esc(msg)}</p>` : '';
  const R = await getReminder(), st = await reminderStats(), RS = await getRescue(), rs = await rescueStats(), IM = await getImports(), im = await importStats();
  const reminderBox = `<form id=reminder method=post action=/admin/reminder style="margin:14px 0;border:2px solid #1a3a5c;scroll-margin-top:12px">${note('reminder')}<b>Reminders for people who did not confirm</b>
<p style="font:14px Arial;margin:6px 0 12px">Many people miss the confirmation email (spam, promotions, or just busy). This sends up to TWO reminders with the confirm link to anyone still unconfirmed. Nobody gets the same one twice, and nobody who has confirmed gets either. Last 30 days: <b>${st.reminded}</b> reminded, <b>${st.confirmed_after}</b> confirmed after it${st.reminded ? ` (${Math.round(100 * st.confirmed_after / st.reminded)}%)` : ''}.</p>
<div class=c><input type=checkbox name=on value=1 ${R.on ? 'checked' : ''} style="width:auto"><span>Send the reminders</span></div>
<label>Send it this many hours after signup (${REMIND.minHours} to ${REMIND.maxHours})</label><input name=hours type=number min=${REMIND.minHours} max=${REMIND.maxHours} value="${R.hours}" required>
<label>Send the second one this many hours after signup (0 = no second reminder)</label><input name=hours2 type=number min=0 max=${REMIND.maxHours} value="${R.hours2}" required>
<label>Subject</label><input name=subject value="${esc(R.subject)}" maxlength=200 required>
<label>Text (plain text or HTML. Merge tags: {{FirstName}} (their title and first name, like Pastor Dan) {{Name}} {{Magnet}}). The confirm link and a "did not sign up? ignore this" line are always added below it.</label><textarea name=body rows=18 style="width:100%;font:16px/1.5 Arial,sans-serif;padding:10px;box-sizing:border-box" required>${esc(R.body)}</textarea>
<button>Save reminder</button><button formaction=/admin/reminder/test style="background:#666;margin-top:8px">Send test to ${esc(E.REPLY_TO)}</button></form>`;
  const lim = n => n === Infinity ? 'all' : n, radio = (name, mode, n, dflt) => `<div class=c><input type=radio name=${name}_mode value=all ${n === Infinity ? 'checked' : ''} style="width:auto"><span>Send all (no limit of my own)</span></div>
<div class=c><input type=radio name=${name}_mode value=limit ${n === Infinity ? '' : 'checked'} style="width:auto"><span>At most this many a day:</span></div><input name=${name}_daily type=number min=1 value="${n === Infinity ? dflt : n}">`;
  const importBox = `<form id=imports method=post action=/admin/imports style="margin:14px 0;border:2px solid #a33;scroll-margin-top:12px">${note('imports')}<b>How many emails per day</b>
<p style="font:14px Arial;margin:6px 0 12px">You decide how many emails go out each day. While your sending is new, keep the numbers low and raise them slowly. When your account has built trust, choose "Send all".</p>
<p style="font:14px Arial;margin:0 0 10px;background:#e6f2e6;padding:8px;border-radius:6px">Confirmation and welcome emails always go out straight away and first in line, so no new lead waits. They do not count against these numbers.</p>
<p style="font:15px Arial;margin:12px 0 4px"><b>1. Follow-ups and newsletters</b> (sent in the last 24 hours: <b>${im.allToday}</b>)</p>
${radio('all', 'all', IM.all, 100)}
<p style="font:13px Arial;color:#667;margin:4px 0 12px">Your email service also has its own limit (Resend free plan: 100 a day, Brevo free plan: 300 a day). The lower number always wins.</p>
<p style="font:15px Arial;margin:16px 0 4px"><b>2. Your imported contacts</b> (people you uploaded)</p>
<p style="font:14px Arial;margin:0 0 8px">Waiting: <b>${im.waiting}</b> emails for <b>${im.people}</b> people. Sent in the last 24 hours: <b>${im.today}</b>. Now: <b>${IM.on ? 'ON, ' + (IM.daily === Infinity ? 'all' : 'up to ' + IM.daily + ' a day') : 'OFF (they get nothing)'}</b>.</p>
<div class=c><input type=checkbox name=on value=1 ${IM.on ? 'checked' : ''} style="width:auto"><span>Send to imported contacts</span></div>
${radio('imp', 'limit', IM.daily, 200)}
<button onclick="return !this.form.on.checked || confirm('Start emailing your imported contacts?')">Save</button></form>`;
  const rescueBox = `<form id=rescue method=post action=/admin/rescue style="margin:14px 0;border:2px solid #8a5a00;scroll-margin-top:12px">${note('rescue')}<b>"Still want your manual?" email for old signups</b>
<p style="font:14px Arial;margin:6px 0 12px">For people who filled your form themselves more than ${RESCUE.minDays} days ago but never got your confirmation email (for example, before email sending was connected). Each person gets it ONCE, newest first. Imported contacts never get it. It starts only when email sending works.</p>
<p style="font:14px Arial;margin:0 0 12px">Waiting for it: <b>${rs.waiting}</b>. Sent: <b>${rs.sent}</b>. Confirmed after it: <b>${rs.confirmed_after}</b>${rs.sent ? ` (${Math.round(100 * rs.confirmed_after / rs.sent)}%)` : ''}.</p>
<div class=c><input type=checkbox name=on value=1 ${RS.on ? 'checked' : ''} style="width:auto"><span>Send it</span></div>
<label>Most per day (1 to ${RESCUE.maxDaily}). Keep it low while your sending is new.</label><input name=daily type=number min=1 max=${RESCUE.maxDaily} value="${RS.daily}" required>
<button>Save</button><button formaction=/admin/rescue/test style="background:#666;margin-top:8px">Send test to ${esc(E.REPLY_TO)}</button></form>`;
  let { rows } = await q(`SELECT s.*, (SELECT count(*) FROM email_queue e WHERE e.step_id=s.id AND e.status='queued') pending FROM sequence_steps s ORDER BY day_offset, id`);
  const form = (s, isNew) => { const nid = s.audience === 'worker' ? 'new-worker' : 'new'; return `<form id="${isNew ? nid : 'step-' + s.id}" method=post action="/admin/sequence/${isNew ? 'new' : s.id}" style="margin:14px 0;scroll-margin-top:12px">${note(isNew ? nid : 'step-' + s.id)}<b>${isNew ? (s.audience === 'worker' ? 'Add a new email for workers' : 'Add a new email') : 'Email #' + s.id + ' (' + s.pending + ' waiting to send)'}</b>${isNew ? `<input type=hidden name=audience value="${s.audience === 'worker' ? 'worker' : 'pastor'}">` : ''}
<label>Send this many days after confirmation</label><input name=day_offset type=number min=0 value="${isNew ? 7 : s.day_offset}" required><label>Subject</label><input name=subject value="${esc(isNew ? '' : s.subject)}" required>
<label>Preview text (the grey line shown after the subject in the inbox; optional)</label><input name=preheader value="${esc(isNew ? '' : s.preheader || '')}" maxlength=200>
<label>Body (plain text or HTML. Merge tags: {{FirstName}} (their title and first name, like Pastor Dan) {{Name}} {{Country}} {{SHARE_BOX}} for the reader's own "Pass it on" box)</label><textarea name=body rows=18 style="width:100%;font:16px/1.5 Arial,sans-serif;padding:10px;box-sizing:border-box" required>${esc(isNew ? '' : s.body)}</textarea>
<label>If this email sells a product: skip people who already bought it (their tag, e.g. bought-church-structure-bundle). Leave empty to send to everyone.</label><input name=skip_tag value="${esc(s.skip_tag || '')}" maxlength=80>
<details ${s.buyer_body ? 'open' : ''} style="margin:4px 0 12px"><summary style="font:600 14px Arial;cursor:pointer">Version for people who already bought (optional)</summary>
<p style="font:14px Arial;margin:6px 0">Used only when the box above has a tag. People with that tag get this version instead of the email above. Leave it empty and they get nothing that day.</p>
<label>Subject for buyers (empty = same subject)</label><input name=buyer_subject value="${esc(s.buyer_subject || '')}" maxlength=200>
<label>Text for buyers</label><textarea name=buyer_body rows=14 style="width:100%;font:16px/1.5 Arial,sans-serif;padding:10px;box-sizing:border-box">${esc(s.buyer_body || '')}</textarea>
${isNew ? '' : '<button formaction="/admin/sequence/' + s.id + '/test?buyer=1" style="background:#666;margin-top:4px">Send buyer version test to ' + esc(E.REPLY_TO) + '</button>'}</details>
${isNew ? '<div class=c><input type=checkbox name=backfill style="width:auto"><span>Also schedule it for people already subscribed</span></div><button>Add email</button>'
  : '<button>Save changes</button><button formaction="/admin/sequence/' + s.id + '/test" style="background:#666;margin-top:8px">Send test to ' + esc(E.REPLY_TO) + '</button><button formaction="/admin/sequence/' + s.id + '/delete" style="background:#a33;margin-top:8px" onclick="return confirm(\'Delete this email and cancel its pending sends?\')">Delete</button>'}</form>`; };
  const workerRows = rows.filter(s => s.audience === 'worker'); rows = rows.filter(s => s.audience !== 'worker');
  const have = new Set(rows.map(s => s.subject.trim().toLowerCase()));
  const lib = STEPS_V2.map((s, i) => ({ ...s, i })).filter(s => s.isNew && !have.has(s.subject.trim().toLowerCase()));
  const days = rows.map(s => s.day_offset).join(', ');
  const library = lib.length ? `<h3>Ready-made emails you can add</h3><p style="font:14px Arial">Written for this sequence and signed as Kevin Ashwe, The School of the Local Church. Tap a title to read it, then "Add this email". You can change its day and text afterwards, like any other email. Your emails now go out on days: <b>${esc(days || 'none yet')}</b>.</p>
${lib.map(s => `<form method=post action="/admin/sequence/library/${s.i}" style="margin:10px 0"><details><summary style="font:600 15px Arial;cursor:pointer">Day ${s.day}: ${esc(s.subject)}</summary><div style="white-space:pre-wrap;font:15px/1.5 Arial;margin:10px 0;padding:10px;background:#f6f3ec;border-radius:8px">${esc(s.body)}</div></details>${rows.some(r => r.day_offset === s.day) ? `<p style="font:14px Arial;color:#8a5a00;margin:6px 0">You already have an email on day ${s.day} ("${esc(rows.find(r => r.day_offset === s.day).subject)}"). After adding this one, change the day of one of them so they do not arrive together.${s.day === 15 ? ' In the new plan, your day 15 email moves to day 18.' : ''}</p>` : ''}<button style="margin-top:8px">Add this email (day ${s.day})</button></form>`).join('')}<hr>` : '';
  const sixRoots = (await q(`SELECT value FROM ad_settings WHERE key IN ('six_roots_report','month_two_report','letters_v5_report','pastor_caps_report') ORDER BY key DESC`)).rows.map(r => r.value).join(' ');
  r.send(page(`${NAV}<h2>Drip sequence</h2>${note('page')}${importBox}${reminderBox}${rescueBox}<h3>Follow-up emails for Pastors</h3><p style="font:14px Arial">For people who chose Senior/Resident Pastor, Assistant Pastor/Leader or Bishop or Overseer on the form, and everyone who signed up before the question was added. Workers have their own series: <a href="#workers">Follow-ups for workers</a>.</p>${sixRoots ? `<p style="font:14px Arial;background:#eef4fb;border:1px solid #c9d8ea;border-radius:8px;padding:10px">${esc(sixRoots)}</p>` : ''}<p style="font:14px Arial">Edits also update emails already waiting in the queue. Emails already sent are not changed.</p><button type=button id=copyall style="background:#666;margin-bottom:6px">Copy all emails</button><p id=copymsg role=status style="font:14px Arial;margin:4px 0 10px"></p><textarea id=copybox rows=8 style="display:none;width:100%;box-sizing:border-box" readonly></textarea>${rows.map(s => form(s)).join('')}<hr><div id=library style="scroll-margin-top:12px">${note('top')}</div>${library}${form({}, true)}<hr><h3 id=workers style="scroll-margin-top:12px">Follow-up emails for workers</h3><p style="font:14px Arial">For people who chose Church Worker or Other. They get the book with their own welcome email (it tells them the book was written for Pastors and to think of their Pastor as they read), then these. A {{SHARE_BOX}} in these emails shows from the first day, so they can pass the book to their Pastor.</p>${workerRows.map(s => form(s)).join('') || '<p style="font:14px Arial">No worker emails yet.</p>'}${form({ audience: 'worker' }, true)}<script>document.getElementById('copyall').onclick=async()=>{const t=[...document.querySelectorAll('form[id^="step-"]')].map(f=>'DAY '+f.day_offset.value+(f.skip_tag.value?' (skipped for: '+f.skip_tag.value+')':'')+'\\nSubject: '+f.subject.value+'\\n\\n'+f.body.value+(f.buyer_body.value.trim()?'\\n\\n--- Version for buyers ---\\nSubject: '+(f.buyer_subject.value||f.subject.value)+'\\n\\n'+f.buyer_body.value:'')).join('\\n\\n==========\\n\\n');const m=document.getElementById('copymsg'),b=document.getElementById('copybox');try{await navigator.clipboard.writeText(t);m.textContent='Copied all your follow-up emails. Now paste them in your chat.';}catch{b.style.display='block';b.value=t;b.focus();b.select();m.textContent='Press and hold in the box below, choose Select all, then Copy.';}};</script><script>document.addEventListener('click',async e=>{const b=e.target.closest('button[formaction*="/test"]');if(!b)return;e.preventDefault();const f=b.form;let o=b.nextElementSibling;if(!o||!o.classList.contains('tmsg')){o=document.createElement('p');o.className='tmsg';o.setAttribute('role','status');o.style.cssText='font:600 15px Arial;border-radius:8px;padding:10px 12px;margin:8px 0';b.after(o);}const t=b.textContent;b.disabled=true;b.textContent='Sending test...';o.style.display='none';try{const r=await fetch(b.formAction,{method:'POST',headers:{'x-test':'1'},body:new URLSearchParams(new FormData(f))});const j=await r.json();o.textContent=j.m;o.style.background=/could not/.test(j.m)?'#fbe9e7':'#e6f2e6';o.style.color=/could not/.test(j.m)?'#8a1c12':'#1d4d1d';}catch{o.textContent='The test could not be sent. Check your connection and try again.';o.style.background='#fbe9e7';o.style.color='#8a1c12';}o.style.display='block';b.disabled=false;b.textContent=t;});</script>`, 'Sequence'));
});
app.post('/admin/reminder', admin, express.urlencoded({ extended: false, limit: '1mb' }), async (req, res) => {
  const v = await saveReminder(req.body);
  back(res, v.on === '1' ? (+v.hours2 ? `Saved. People still unconfirmed get a reminder ${v.hours} hours and again ${v.hours2} hours after signing up.` : `Saved. People still unconfirmed ${v.hours} hours after signing up get one reminder.`) : 'Saved. The reminders are switched off.', 'reminder');
});
app.post('/admin/reminder/test', admin, express.urlencoded({ extended: false, limit: '1mb' }), async (req, res) => {
  const fake = { name: 'Test Friend', country: 'Nigeria' }, magnet = E.LEAD_MAGNET_NAME;
  try { await send(E.REPLY_TO, '[TEST] ' + merge(reminderSubject(req.body.subject || '', magnet), fake), merge(reminderHtml({ body: req.body.body || '', token: '00000000-0000-0000-0000-000000000000', site: SITE, magnet }), fake), '00000000-0000-0000-0000-000000000000'); }
  catch (e) { return back(res, 'The test could not be sent: ' + String(e.message).replace(/\.?$/, '.') + ' Check your Amazon SES settings in .env.', 'reminder'); }
  back(res, 'Test sent to ' + E.REPLY_TO + '. It used the text in the form. Your changes are still there; tap Save reminder to keep them. (The confirm button in a test goes to an "Invalid link" page.)', 'reminder');
});
app.post('/admin/imports', admin, express.urlencoded({ extended: false }), async (req, res) => {
  const v = await saveImports(req.body);
  const say = n => n === Infinity ? 'no limit of your own' : `up to ${n} a day`;
  back(res, `Saved. Follow-ups and newsletters: ${say(v.all)}. Imported contacts: ${v.on ? say(v.daily) : 'off, they get nothing'}.`, 'imports');
});
app.post('/admin/rescue', admin, express.urlencoded({ extended: false }), async (req, res) => {
  const v = await saveRescue(req.body);
  back(res, v.on ? `Saved. Up to ${v.daily} old signups a day will get the "still want your manual?" email once email sending works.` : 'Saved. The "still want your manual?" email is switched off.', 'rescue');
});
app.post('/admin/rescue/test', admin, async (req, res) => {
  const fake = { name: 'Test Friend', country: 'Nigeria' }, magnet = E.LEAD_MAGNET_NAME;
  try { await send(E.REPLY_TO, '[TEST] ' + merge(reminderSubject(RESCUE_SUBJECT, magnet), fake), merge(rescueHtml({ token: '00000000-0000-0000-0000-000000000000', site: SITE, magnet }), fake), '00000000-0000-0000-0000-000000000000'); }
  catch (e) { return back(res, 'The test could not be sent: ' + String(e.message).replace(/\.?$/, '.') + ' Check your Amazon SES settings in .env.', 'rescue'); }
  back(res, 'Test sent to ' + E.REPLY_TO + '. (The confirm button in a test goes to an "Invalid link" page.)', 'rescue');
});
// After a save, go back to the same place on the sequence page and show the message there.
// A redirect (not a new page) also means refreshing never saves or sends twice.
const back = (res, m, at = 'page') => res.req.get('x-test') ? res.json({ m }) : res.redirect(303, `/admin/sequence?m=${encodeURIComponent(m)}&at=${encodeURIComponent(at)}#${encodeURIComponent(at === 'page' || at === 'top' ? (at === 'top' ? 'library' : 'reminder') : at)}`);
// Add one ready-made email from the library. People already subscribed get it only if its day is still ahead of them.
app.post('/admin/sequence/library/:i', admin, urlenc, async (req, res) => {
  const s = STEPS_V2[+req.params.i]; if (!s || !s.isNew) return back(res, 'That email was not found.', 'top');
  const { rows: [dup] } = await q('SELECT id FROM sequence_steps WHERE lower(trim(subject))=lower(trim($1))', [s.subject]);
  if (dup) return back(res, `"${s.subject}" is already in your sequence.`, 'top');
  const { rows: [st] } = await q('INSERT INTO sequence_steps(day_offset,subject,body,skip_tag,buyer_subject,buyer_body) VALUES($1,$2,$3,$4,$5,$6) RETURNING id', [s.day, s.subject, s.body, s.skip_tag, s.buyer_subject || null, s.buyer_body || null]);
  const n = (await q(`INSERT INTO email_queue(subscriber_id,kind,subject,html,scheduled_at,step_id) SELECT id,'drip',$2,$3,confirmed_at+make_interval(days=>$4),$1 FROM subscribers
    WHERE status='subscribed' AND confirmed_at IS NOT NULL AND confirmed_at+make_interval(days=>$4) > now() AND coalesce(audience,'pastor')<>'worker'`, [st.id, s.subject, s.body, s.day])).rowCount;
  back(res, `Added "${s.subject}" on day ${s.day}.${n ? ` ${n} people already in the sequence will get it when they reach that day.` : ''} You can change its day or text right here.`, 'step-' + st.id);
});
app.post('/admin/sequence/new', admin, urlenc, async (req, res) => {
  const { day_offset, subject, body, backfill } = req.body, d = Math.max(0, parseInt(day_offset) || 0);
  const pre = String(req.body.preheader || '').trim().slice(0, 200) || null;
  const aud = req.body.audience === 'worker' ? 'worker' : 'pastor';
  const { rows: [s] } = await q('INSERT INTO sequence_steps(day_offset,subject,body,skip_tag,buyer_subject,buyer_body,preheader,audience) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id', [d, subject, body, String(req.body.skip_tag || '').trim().toLowerCase().slice(0, 80) || null, String(req.body.buyer_subject || '').trim() || null, String(req.body.buyer_body || '').trim() || null, pre, aud]);
  let n = 0;
  if (backfill) n = (await q(`INSERT INTO email_queue(subscriber_id,kind,subject,html,scheduled_at,step_id,preheader) SELECT id,'drip',$2,$3,GREATEST(now(),confirmed_at+make_interval(days=>$4)),$1,$5 FROM subscribers WHERE status='subscribed' AND (coalesce(audience,'pastor')='worker') = ($6='worker')`, [s.id, subject, body, d, pre, aud])).rowCount;
  back(res, `Added. ${n} existing subscribers scheduled.`, 'step-' + s.id);
});
app.post('/admin/sequence/:id', admin, urlenc, async (req, res) => {
  const { day_offset, subject, body } = req.body, id = +req.params.id, d = Math.max(0, parseInt(day_offset) || 0);
  const pre = String(req.body.preheader || '').trim().slice(0, 200) || null;
  await q('UPDATE sequence_steps SET day_offset=$2,subject=$3,body=$4,skip_tag=$5,buyer_subject=$6,buyer_body=$7,preheader=$8 WHERE id=$1', [id, d, subject, body, String(req.body.skip_tag || '').trim().toLowerCase().slice(0, 80) || null, String(req.body.buyer_subject || '').trim() || null, String(req.body.buyer_body || '').trim() || null, pre]);
  const r = await q(`UPDATE email_queue e SET subject=$2, html=$3, preheader=$5, scheduled_at=s.confirmed_at+make_interval(days=>$4) FROM subscribers s WHERE e.subscriber_id=s.id AND e.step_id=$1 AND e.status='queued'`, [id, subject, body, d, pre]);
  back(res, `Saved. Updated ${r.rowCount} waiting emails.`, 'step-' + id);
});
app.post('/admin/sequence/:id/delete', admin, urlenc, async (req, res) => {
  const id = +req.params.id;
  const r = await q(`UPDATE email_queue SET status='skipped' WHERE step_id=$1 AND status='queued'`, [id]);
  await q('DELETE FROM sequence_steps WHERE id=$1', [id]);
  back(res, `Deleted. Cancelled ${r.rowCount} waiting emails.`, 'top');
});
app.post('/admin/sequence/:id/test', admin, urlenc, async (req, res) => {
  const buyer = !!req.query.buyer, fake = { name: 'Test Friend', country: 'Nigeria' };
  const subject = buyer ? (String(req.body.buyer_subject || '').trim() || req.body.subject) : req.body.subject, body = buyer ? req.body.buyer_body : req.body.body;
  if (buyer && !String(body || '').trim()) return back(res, 'There is no buyer version to test yet. Write it in "Text for buyers" first.', 'step-' + req.params.id);
  try { await send(E.REPLY_TO, '[TEST] ' + merge(subject, fake), merge(toHtml(body), fake), '00000000-0000-0000-0000-000000000000'); }
  catch (e) { return back(res, 'The test could not be sent: ' + String(e.message).replace(/\.?$/, '.') + ' Check your Amazon SES settings in .env.', 'step-' + req.params.id); }
  back(res, 'Test sent to ' + E.REPLY_TO + '. It used the text in the form. Your changes are still there; tap Save changes to keep them.', 'step-' + req.params.id);
});
// Where each person came from, in plain words (Facebook form, landing page, blog...)
const cameFrom = r => r.source === 'leadform' ? 'Facebook/Instagram form' : ['landing', 'website'].includes(r.source) ? (/^(meta|facebook|fb|ig|instagram)$/i.test(r.utm_source || '') ? 'Landing page (from Meta ads)' : r.utm_source ? `Landing page (from ${r.utm_source})` : 'Landing page') : ({ blog: 'Blog', review: 'Review page', owner: 'Added by you', import: 'Imported' })[r.source] || (r.source ? r.source[0].toUpperCase() + r.source.slice(1) : 'Imported or other');
const FROM_SQL = { form: `source='leadform'`, landing: `source IN ('landing','website')`, other: `coalesce(source,'') NOT IN ('leadform','landing','website')` };
const WHO_SQL = { pastor: `coalesce(audience,'pastor')<>'worker'`, worker: `audience='worker'` };
const STATUS_SQL = { pending: `status='pending'`, subscribed: `status IN ('subscribed','inactive')`, left: `status IN ('unsubscribed','suppressed')` };
const STATUS_WORD = { pending: 'Not confirmed yet', subscribed: 'Confirmed', inactive: 'Confirmed (quiet lately)', unsubscribed: 'Left', suppressed: 'Blocked (bounced or complained)' };
app.get('/admin/subscribers', admin, async (req, res) => {
  const term = String(req.query.q || '').trim().slice(0, 100), from = FROM_SQL[req.query.from] ? req.query.from : '', status = STATUS_SQL[req.query.status] ? req.query.status : '', who = WHO_SQL[req.query.who] ? req.query.who : '';
  const pg = Math.max(1, Math.min(10000, parseInt(req.query.p) || 1)), per = 50, where = [], args = [];
  if (term) { args.push('%' + term.toLowerCase().replace(/[%_\\]/g, '\\$&') + '%'); where.push(`(lower(email) LIKE $${args.length} OR lower(coalesce(name,'')) LIKE $${args.length})`); }
  if (from) where.push(FROM_SQL[from]); if (status) where.push(STATUS_SQL[status]); if (who) where.push(WHO_SQL[who]);
  const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const { rows: [c] } = await q(`SELECT count(*) n FROM subscribers ${W}`, args);
  const { rows } = await q(`SELECT id,name,email,country,status,source,utm_source,created_at,role FROM subscribers ${W} ORDER BY created_at DESC, id DESC LIMIT ${per} OFFSET ${(pg - 1) * per}`, args);
  const { rows: [t] } = await q(`SELECT count(*) FILTER (WHERE created_at > now()-interval '1 day') d1, count(*) FILTER (WHERE created_at > now()-interval '7 days') w7,
    count(*) FILTER (WHERE created_at > now()-interval '7 days' AND ${FROM_SQL.form}) week_form, count(*) FILTER (WHERE created_at > now()-interval '7 days' AND ${FROM_SQL.landing}) week_page, count(*) total FROM subscribers`);
  const tz = process.env.TIMEZONE || 'Africa/Lagos', when = d => new Date(d).toLocaleString('en-GB', { timeZone: tz, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const link = o => '/admin/subscribers?' + new URLSearchParams(Object.fromEntries(Object.entries({ q: term, from, status, who, ...o }).filter(([, v]) => v))).toString();
  const sel = (name, cur, opts) => `<select name=${name} style="width:100%;padding:12px;margin:6px 0">${opts.map(([v, l]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  const pages = Math.max(1, Math.ceil(+c.n / per));
  res.send(page(`${NAV}<h2>Subscribers</h2>
<p style="font:14px Arial">Last 24 hours: <b>${t.d1}</b> &nbsp; Last 7 days: <b>${t.w7}</b> (${t.week_form} from Facebook forms, ${t.week_page} from the landing page) &nbsp; Everyone: <b>${t.total}</b></p>
<form method=get action=/admin/subscribers><input name=q value="${esc(term)}" placeholder="Search a name or email">
${sel('from', from, [['', 'From anywhere'], ['form', 'Facebook/Instagram forms'], ['landing', 'Landing page'], ['other', 'Blog, imports and other']])}
${sel('status', status, [['', 'Any status'], ['pending', 'Not confirmed yet'], ['subscribed', 'Confirmed'], ['left', 'Left or blocked']])}
${sel('who', who, [['', 'Pastors and workers'], ['pastor', 'Pastors'], ['worker', 'Workers']])}<button>Show</button></form>
<p style="font:14px Arial">${c.n} found${term || from || status || who ? ` &nbsp; <a href=/admin/subscribers>Clear</a>` : ''} &nbsp; <a href=/admin/export.csv>Download everyone (CSV)</a></p>
${rows.map(r => `<div style="background:#fff;border:1px solid #e3e0d8;border-radius:8px;padding:10px 12px;margin:8px 0;font:14px Arial;word-break:break-word"><b>${esc(r.name || '(no name)')}</b><br><a href="mailto:${esc(r.email)}">${esc(r.email)}</a><br><span style="color:#556">${esc(cameFrom(r))} · ${esc(STATUS_WORD[r.status] || r.status)}${r.country ? ' · ' + esc(r.country) : ''}${r.role ? ' · ' + esc(r.role) : ''}<br>${esc(when(r.created_at))}</span><form method=post action="/admin/subscribers/${r.id}/delete" style="margin:8px 0 0" onsubmit="return confirm('Delete ${esc(r.email).replace(/'/g, '')} and stop all emails to this address? This cannot be undone.')"><button style="background:#a33;padding:6px 12px;font-size:13px;width:auto">Delete</button></form></div>`).join('') || '<p>No one matches.</p>'}
${pages > 1 ? `<p style="font:14px Arial">${pg > 1 ? `<a href="${esc(link({ p: pg - 1 }))}">Newer</a> &nbsp; ` : ''}Page ${pg} of ${pages}${pg < pages ? ` &nbsp; <a href="${esc(link({ p: pg + 1 }))}">Older</a>` : ''}</p>` : ''}`, 'Subscribers'));
});
// Deletes one subscriber with everything waiting for them. Not blocked: the address can sign up again.
app.post('/admin/subscribers/:id/delete', admin, urlenc, async (req, res) => {
  const id = parseInt(req.params.id); const { rows: [s] } = await q('SELECT id,email FROM subscribers WHERE id=$1', [id]);
  if (s) { await q('DELETE FROM email_queue WHERE subscriber_id=$1', [s.id]); await q('DELETE FROM event_registrations WHERE lower(email)=lower($1)', [s.email]).catch(() => {}); await q('DELETE FROM subscribers WHERE id=$1', [s.id]); }
  res.send(page(`${NAV}<p>${s ? `Deleted ${esc(s.email)}. They will get no more emails, and can sign up again if they wish.` : 'That subscriber was already gone.'}</p><p><a href=/admin/subscribers>Back to Subscribers</a></p>`, 'Deleted'));
});
app.get('/admin/export.:f', admin, async (req, res) => {
  const { rows } = await q('SELECT name,email,country,status,created_at,confirmed_at,source,utm_source,utm_medium,role FROM subscribers ORDER BY id');
  if (req.params.f === 'xml') return res.type('xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<leads count="${rows.length}">\n${rows.map(r => `  <lead><name>${esc(r.name)}</name><email>${esc(r.email)}</email><country>${esc(r.country)}</country><status>${r.status}</status><from>${esc(cameFrom(r))}</from><date>${r.created_at.toISOString()}</date></lead>`).join('\n')}\n</leads>`);
  res.type('text/csv').attachment('leads.csv').send('Name,Email,Country,Status,Came from,Signup,Describes them\n' + rows.map(r => [r.name, r.email, r.country, r.status, cameFrom(r), r.created_at.toISOString(), r.role].map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n'));
});

// ---- Click tracking, purchases, data rights, health, tags, sunset ----
app.get('/c/:t', async (req, res) => {
  const u = String(req.query.u || '');
  if (!/^https?:\/\//.test(u) || !verifyClick(req.params.t, u, String(req.query.s || ''))) return res.status(400).send('Invalid link');
  const s = await subByToken(req.params.t);
  if (s) { const n = /^\d{1,9}$/.test(String(req.query.n || '')) ? +req.query.n : null; // which newsletter, counted only if this person was sent it
    await q('INSERT INTO clicks(subscriber_id,url,newsletter_id) VALUES($1,$2,(SELECT newsletter_id FROM email_queue WHERE subscriber_id=$1 AND newsletter_id=$3 LIMIT 1))', [s.id, u.slice(0, 500), n]); await q(`UPDATE subscribers SET last_engaged_at=now(), status=CASE WHEN status='inactive' THEN 'subscribed' ELSE status END WHERE id=$1`, [s.id]); }
  res.redirect(u);
});
// Meta instant forms: Meta calls this the moment someone sends a lead form. GET is Meta checking the address once (verify word);
// POST carries new lead IDs, signed with your app secret. We answer at once and add the leads in the background.
app.get('/webhook/meta-leads', (req, res) => {
  const ok = req.query['hub.mode'] === 'subscribe' && E.META_VERIFY_TOKEN && safeEqual(req.query['hub.verify_token'], E.META_VERIFY_TOKEN);
  ok ? res.type('text/plain').send(String(req.query['hub.challenge'] || '')) : res.sendStatus(403);
});
app.post('/webhook/meta-leads', express.raw({ type: '*/*', limit: '1mb' }), async (req, res) => {
  if (!verifySignature(req.body, req.headers['x-hub-signature-256'])) return res.sendStatus(401);
  let body; try { body = JSON.parse(req.body.toString('utf8')); } catch { return res.sendStatus(400); }
  const leads = webhookLeads(body); res.sendStatus(200);
  for (const l of leads) {
    await q(`INSERT INTO meta_leads(leadgen_id,form_id,ad_id,created_time) VALUES($1,$2,$3,to_timestamp($4)) ON CONFLICT DO NOTHING`, [l.id, l.form_id, l.ad_id, +l.created_time || Date.now() / 1000]).catch(() => {});
    ingestLead(l.id).catch(e => console.error('Lead form intake failed:', e.message)); // if this fails, the 15-minute sweep tries again
  }
});
app.post('/webhook/purchase', express.raw({ type: '*/*', limit: '1mb' }), async (req, res) => { // Paystack or any tool that can send JSON {email, product, amount, currency, reference}
  const r = readPurchase(req.body, req.headers); if (!r.purchase) return res.sendStatus(r.status);
  const { product, amount, currency, ref } = r.purchase, email = String(r.purchase.email || '').trim().toLowerCase();
  // A payment from the store's own checkout: the store fulfils it (downloads, receipt, tags), once, however many times Paystack resends it.
  if (String(ref || '').startsWith('paystack:ord_')) { await fulfilFromWebhook(ref.slice(9), { amount, currency, channel: r.purchase.channel || '' }); return res.sendStatus(200); }
  if (!email) return res.sendStatus(200);
  // The payment reference is unique, so a resent webhook inserts nothing and sends nothing to Meta a second time.
  // Buyers who are not on the list are still recorded (with their email), so sales are never lost.
  const ins = await q(`INSERT INTO purchases(subscriber_id,email,product,amount,currency,ref) VALUES((SELECT id FROM subscribers WHERE email=$1),$1,$2,$3,$4,$5)
    ON CONFLICT (ref) DO NOTHING RETURNING id, subscriber_id`, [email, product, amount, currency, ref]);
  if (!ins.rowCount) return res.sendStatus(200); // already recorded
  await q(`UPDATE subscribers SET tags=(SELECT ARRAY(SELECT DISTINCT unnest(tags||ARRAY['customer','bought-'||$2::text]))) WHERE email=$1`, [email, product]);
  const sid = ins.rows[0].subscriber_id;
  if (sid) onPurchase(sid, { amount, currency, product, event_id: 'purchase-' + (ref || ins.rows[0].id) }).catch(console.error);
  res.sendStatus(200);
});
app.get('/health', async (_, r) => { await q('SELECT 1'); r.send('ok'); });
app.get('/data', (_, r) => r.send(page(`<h2>Your data</h2><p>Enter your email and we will send you a link to download or delete the data we hold about you.</p><form method=post action=/data><input name=email type=email required><button>Send me the link</button></form>`)));
app.post('/data', express.urlencoded({ extended: false }), async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (limited(clientIp(req), email)) return res.status(429).send('Too many attempts');
  const { rows: [s] } = await q('SELECT token FROM subscribers WHERE email=$1', [email]);
  if (s) await send(email, 'Your data request', `<p>Use this link to download or delete the data we hold about you:</p><p><a href="${SITE}/data/${s.token}">Manage my data</a></p><p>If you did not ask for this, ignore this email.</p>`, s.token).catch(console.error);
  res.send(page('<p>If that email is on our list, we have sent you a link.</p>'));
});
app.get('/data/:t', async (req, res) => { if (!(await subByToken(req.params.t))) return res.status(404).send(page('<p>Invalid link.</p>')); const t = esc(req.params.t);
  res.send(page(`<h2>Your data</h2><p><a href="/data/${t}/export">Download my data (JSON)</a></p><form method=post action="/data/${t}/delete"><p>This permanently deletes your record and stops all emails.</p><button style="background:#a33">Delete my data</button></form>`)); });
app.get('/data/:t/export', async (req, res) => { const s = await subByToken(req.params.t); if (!s) return res.sendStatus(404);
  const { rows: em } = await q('SELECT kind,subject,status,sent_at FROM email_queue WHERE subscriber_id=$1 ORDER BY id', [s.id]); const { token, ...mine } = s;
  res.attachment('my-data.json').type('json').send(JSON.stringify({ subscriber: mine, emails: em }, null, 2)); });
app.post('/data/:t/delete', async (req, res) => { const s = await subByToken(req.params.t);
  if (s) { await q('INSERT INTO erased(hash) VALUES($1) ON CONFLICT DO NOTHING', [hash(s.email)]); await q('DELETE FROM email_queue WHERE subscriber_id=$1', [s.id]); for (const t of ['page_taps', 'clicks']) await q(`DELETE FROM ${t} WHERE subscriber_id=$1`, [s.id]).catch(() => {}); await q('DELETE FROM subscribers WHERE id=$1', [s.id]); await q('DELETE FROM event_registrations WHERE email=$1', [s.email]); }
  res.send(page('<h2>Done</h2><p>Your data has been deleted and you will not receive further emails.</p>')); });
// Word of mouth: who passed the free book on, and how many of the people they brought confirmed and bought.
const BOUGHT = `EXISTS (SELECT 1 FROM unnest(f.tags) t WHERE t='customer' OR t LIKE 'bought-%')`;
// Who used the Church Structure Scorecard (scorecard.js): each Pastor, his score, his weakest root and how many of his leaders answered.
app.get('/admin/scorecards', admin, async (_, r) => {
  const S = await scorecardStats(q), td = 'style="padding:6px 12px 6px 0;border-bottom:1px solid #eee;vertical-align:top"';
  const tz = E.TIMEZONE || 'Africa/Lagos', when = d => new Date(d).toLocaleString('en-GB', { timeZone: tz, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  r.send(page(`${NAV}<h2>Scorecards</h2>
<p style="font:15px/1.5 Arial">Pastors who took the Church Structure Scorecard with their own link (from the day 1 email), and the leaders they asked. A score is out of 46: the higher the score, the more broken the structure. The public page (/scorecard) is only counted, because people there do not give their name.</p>
<p style="font:15px/1.6 Arial"><b>${S.pastors}</b> Pastors took it (<b>${S.pastors_week}</b> in the last 7 days). <b>${S.leaders}</b> ${S.leaders === 1 ? 'leader' : 'leaders'} answered for their Pastor (<b>${S.leaders_week}</b> this week). Public page: <b>${S.public}</b> (<b>${S.public_week}</b> this week).${S.avg_score != null ? ` Average Pastor score: <b>${S.avg_score} / 46</b>.` : ''}</p>
${S.weakest_roots.length ? `<h3>Where Pastors are weakest</h3><table style="font:14px Arial;border-collapse:collapse">${S.weakest_roots.map(x => `<tr><td ${td}>${esc(x.root)}</td><td ${td}><b>${x.n}</b></td></tr>`).join('')}</table><p style="font:13px Arial;color:#666">Counted each time a Pastor took it, under the root where he scored highest. This tells you what to teach and sell first.</p>` : ''}
<h3>Pastors</h3>${S.list.length ? `<div style="overflow-x:auto"><table style="font:14px Arial;border-collapse:collapse;min-width:640px"><tr style="text-align:left"><th ${td}>Pastor</th><th ${td}>Score</th><th ${td}>Weakest root</th><th ${td}>Leaders answered</th><th ${td}>Last taken</th><th ${td}></th></tr>
${S.list.map(x => `<tr><td ${td}><b>${esc(x.name || '')}</b><br><span style="color:#555">${esc(x.email)}</span>${x.role ? `<br><span style="color:#777">${esc(x.role)}</span>` : ''}</td><td ${td}><b>${x.total}</b> / 46<br>${esc(x.band)}</td><td ${td}>${esc(x.top_root || '')}</td><td ${td}>${x.leaders}</td><td ${td}>${when(x.created_at)}${x.times > 1 ? `<br><span style="color:#777">taken ${x.times} times</span>` : ''}</td><td ${td}><a href="${SITE}/scorecard/${x.token}" target=_blank rel=noopener>View</a></td></tr>`).join('')}</table></div>`
  : '<p style="font:15px Arial">No Pastor has taken it yet. It reaches them in the day 1 email, the day after they confirm.</p>'}`, 'Scorecards'));
});
// One-time setup of automatic replies (inbound.js). The pasted Brevo key is used once and never stored or logged.
app.get('/admin/reply-setup', admin, (_, r) => r.send(page(`${NAV}<h2>Reply setup</h2><p style="font:15px/1.5 Arial">Paste a Brevo API key here once. It is used for this one step (telling Brevo where to send replies to the 2027 calendar emails) and is not saved anywhere. Afterwards you can delete that key in Brevo.</p>
<form method=post action=/admin/reply-setup autocomplete=off><input type=password name=key required autocomplete=off placeholder="Brevo API key"><button>Set up replies</button></form>`, 'Reply setup')));
app.post('/admin/reply-setup', admin, express.urlencoded({ extended: false, limit: '4kb' }), async (req, r) => {
  const { createInboundWebhook } = await import('./inbound.js'), x = await createInboundWebhook(req.body.key || '').catch(e => ({ ok: false, message: 'It did not work: ' + e.message }));
  r.send(page(`${NAV}<h2>${x.ok ? 'Done' : 'Not done'}</h2><p>${esc(x.message)}</p><p><a href=/admin/reply-setup>Back</a></p>`, 'Reply setup'));
});

// People from the uploaded list who replied CALENDAR instead of clicking (comeback.js): paste their addresses to stop their reminders.
app.get('/admin/calendar-replies', admin, (_, r) => r.send(page(`${NAV}<h2>Calendar replies</h2><p style="font:15px/1.5 Arial">When someone replies CALENDAR to the 2027 calendar email, send them the PDF from your inbox, then paste their email address here. Their reminders stop, and they join your main list like anyone who downloads it. You can paste several addresses at once, or copy whole email headers: only the addresses are read.</p>
<form method=post action=/admin/calendar-replies><textarea name=list rows=6 required style="width:100%"></textarea><button>Stop their reminders</button></form>`, 'Calendar replies')));
app.post('/admin/calendar-replies', admin, express.urlencoded({ extended: false, limit: '64kb' }), async (req, r) => {
  const { markReplied } = await import('./comeback.js'), out = await markReplied(req.body.list);
  r.send(page(`${NAV}<h2>Done</h2>${out.length ? `<ul>${out.map(x => `<li>${esc(x.email)}: ${esc(x.result)}</li>`).join('')}</ul>` : '<p>No email address was found in what you pasted.</p>'}<p><a href=/admin/calendar-replies>Paste more</a></p>`, 'Calendar replies'));
});

app.get('/admin/sharers', admin, async (_, r) => {
  const td = 'style="padding:6px 12px 6px 0;border-bottom:1px solid #eee"';
  const [{ rows: top }, { rows: recent }, { rows: [tot] }] = await Promise.all([
    q(`SELECT p.name, p.email, count(*) joined, count(f.confirmed_at) confirmed, count(*) FILTER (WHERE ${BOUGHT}) bought, max(f.created_at) last, (SELECT given_at FROM referral_rewards WHERE sharer_id=p.id) gift
       FROM subscribers f JOIN subscribers p ON p.id=f.referred_by GROUP BY p.id ORDER BY count(f.confirmed_at) DESC, count(*) DESC LIMIT 200`),
    q(`SELECT f.name, f.email, f.created_at, f.confirmed_at, p.name pname, p.email pemail FROM subscribers f JOIN subscribers p ON p.id=f.referred_by ORDER BY f.created_at DESC LIMIT 50`),
    q(`SELECT count(*) FILTER (WHERE referred_by IS NOT NULL) linked, count(*) FILTER (WHERE referred_by IS NULL) unknown, count(DISTINCT referred_by) sharers FROM subscribers WHERE lower(utm_source)='referral'`)]);
  const d = x => x ? new Date(x).toISOString().slice(0, 10) : '';
  const raw = Object.fromEntries((await q(`SELECT key, value FROM ad_settings WHERE key LIKE 'referral_%'`)).rows.map(x => [x.key, x.value]));
  const R = { ...(await loadReward(q)), giftRaw: raw.referral_gift || '', urlRaw: raw.referral_gift_url || '' }, { rows: [gifts] } = await q('SELECT count(*) n FROM referral_rewards');
  r.send(page(`${NAV}<h2>Sharers</h2><p>Pastors who passed the free book on with their "Pass it on" link. The box is on the Confirmed page right after signup, and in emails once readers have settled in: at the bottom of every follow-up from day ${SETTLED_DAYS}, and of newsletters to people who joined ${SETTLED_DAYS} or more days ago.</p>
<p><b>${tot.linked}</b> ${+tot.linked === 1 ? 'person' : 'people'} joined through a share, from <b>${tot.sharers}</b> ${+tot.sharers === 1 ? 'sharer' : 'sharers'}.${+tot.unknown ? ` ${tot.unknown} more came through a share link we could not match to a person.` : ''}</p>
<h3>Thank-you gift for sharers</h3><form method=post action=/admin/sharers/reward style="max-width:520px">
<label class=c style="font:600 14px Arial;display:flex;gap:8px"><input type=checkbox name=on value=1 style="width:auto"${R.on ? ' checked' : ''}> Send a free gift when a Pastor's friends get the book</label>
<label>How many friends must confirm to earn the gift</label><input name=goal type=number min=1 max=20 value="${R.goal}">
<label>Gift name (shown in the share box and the emails)</label><input name=gift maxlength=120 value="${esc(R.giftRaw)}" placeholder="e.g. The Faithful Church Worker (ebook)">
<label>Gift link (optional, https). Leave empty to send the book stored in the system${giftFile() ? ' (Crushing Lateness to Church Meetings)' : ''} as a personal download link.</label><input name=url maxlength=500 value="${esc(R.urlRaw)}" placeholder="https://">
<button>Save gift</button></form><p class=k style="font:13px Arial">${R.on ? `On. ${gifts.n} gift${+gifts.n === 1 ? '' : 's'} sent so far.` : 'Off. The gift starts when it is ticked and has a name (and a link, unless a gift file is stored in the system).'} Each time a friend confirms, the sharer gets a short thank-you email with their progress.</p>
<h3>Top sharers</h3>${top.length ? `<table style="border-collapse:collapse;font:14px Arial"><tr><th align=left>Sharer</th><th>Joined</th><th>Confirmed</th><th>Bought</th><th>Last</th><th>Gift</th></tr>${top.map(x => `<tr><td ${td}>${esc(x.name)}<br><small>${esc(x.email)}</small></td><td ${td} align=center>${x.joined}</td><td ${td} align=center>${x.confirmed}</td><td ${td} align=center>${x.bought}</td><td ${td}>${d(x.last)}</td><td ${td}>${x.gift ? 'Sent ' + d(x.gift) : ''}</td></tr>`).join('')}</table>` : '<p>No one has joined through a share yet.</p>'}
${recent.length ? `<h3>Latest people who joined through a share</h3><table style="border-collapse:collapse;font:14px Arial"><tr><th align=left>New person</th><th align=left>Shared by</th><th>Joined</th><th>Confirmed</th></tr>${recent.map(x => `<tr><td ${td}>${esc(x.name)}<br><small>${esc(x.email)}</small></td><td ${td}>${esc(x.pname)}<br><small>${esc(x.pemail)}</small></td><td ${td}>${d(x.created_at)}</td><td ${td}>${x.confirmed_at ? 'Yes' : 'Not yet'}</td></tr>`).join('')}</table>` : ''}`));
});
app.post('/admin/sharers/reward', admin, express.urlencoded({ extended: false }), async (req, res) => {
  const b = req.body, url = String(b.url || '').trim(), gift = String(b.gift || '').replace(/[{}<>]/g, '').trim().slice(0, 120);
  if (url && !/^https:\/\/\S+$/.test(url)) return res.send(page(`${NAV}<p>The gift link must start with https://. <a href=/admin/sharers>Back</a></p>`));
  const v = { referral_on: b.on === '1' ? '1' : '0', referral_goal: String(Math.min(20, Math.max(1, parseInt(b.goal) || 3))), referral_gift: gift, referral_gift_url: url };
  for (const [k, x] of Object.entries(v)) await q(`INSERT INTO ad_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=$2, updated_at=now()`, [k, x]);
  const R = await loadReward(q);
  res.send(page(`${NAV}<p>${R.on ? `Saved. The gift is on: ${esc(R.gift)} after ${R.goal} friends confirm.` : b.on === '1' ? 'Saved, but the gift stays off until it has a name and a link.' : 'Saved. The gift is off.'} <a href=/admin/sharers>Back to Sharers</a></p>`));
});
app.get('/admin/tags', admin, async (_, r) => { const { rows } = await q('SELECT t, count(*) FROM subscribers, unnest(tags) t GROUP BY t ORDER BY 2 DESC');
  r.send(page(`${NAV}<h2>Tags</h2><pre>${rows.map(x => esc(x.t) + ': ' + x.count).join('\n') || 'No tags yet'}</pre><form method=post action=/admin/tags><label>Emails (one per line)</label><textarea name=emails rows=8 style="width:100%"></textarea><label>Tag</label><input name=tag placeholder="e.g. customer" required><label>Action</label><select name=mode style="width:100%;padding:12px;margin:6px 0 12px"><option value=add>Add tag</option><option value=remove>Remove tag</option></select><button>Apply</button></form>`, 'Tags')); });
app.post('/admin/tags', admin, express.urlencoded({ extended: false, limit: '5mb' }), async (req, res) => {
  const list = String(req.body.emails || '').toLowerCase().split(/[\s,;]+/).filter(x => x.includes('@')), tag = String(req.body.tag).trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const r = req.body.mode === 'remove' ? await q('UPDATE subscribers SET tags=array_remove(tags,$2::text) WHERE email=ANY($1)', [list, tag]) : await q('UPDATE subscribers SET tags=(SELECT ARRAY(SELECT DISTINCT unnest(tags||ARRAY[$2::text]))) WHERE email=ANY($1)', [list, tag]);
  res.send(page(`${NAV}<p>${r.rowCount} subscribers updated.</p>`)); });
const SUN = `s.status='subscribed' AND coalesce(s.last_engaged_at, s.confirmed_at) < now() - make_interval(days=>$1) AND (SELECT count(*) FROM email_queue e WHERE e.subscriber_id=s.id AND e.status='sent') >= 3`;
app.get('/admin/sunset', admin, async (req, res) => { const d = Math.max(30, parseInt(req.query.days) || 120), { rows: [c] } = await q(`SELECT count(*) FROM subscribers s WHERE ${SUN}`, [d]);
  res.send(page(`${NAV}<h2>Sunset inactive subscribers</h2><p>People who received at least 3 emails from this system and clicked nothing for ${d} days: <b>${c.count}</b>. Marking them inactive stops sending to them. They return automatically if they click a link later.</p><form method=get><label>Days without a click</label><input name=days type=number value=${d}><button>Recount</button></form><form method=post action=/admin/sunset><input type=hidden name=days value=${d}><button style="background:#a33;margin-top:10px">Mark ${c.count} inactive</button></form>`, 'Sunset')); });
app.post('/admin/sunset', admin, express.urlencoded({ extended: false }), async (req, res) => { const r = await q(`UPDATE subscribers s SET status='inactive' WHERE ${SUN}`, [Math.max(30, parseInt(req.body.days) || 120)]); res.send(page(`${NAV}<p>${r.rowCount} marked inactive.</p>`)); });
// Conferences and seminars (events.js). Someone who ticks "also send me the manual" joins the list, pending until they confirm.
async function joinList({ name, email, country, tz, ip }) {
  const { rows: [s] } = await q(`INSERT INTO subscribers(email,name,country,consent_text,consent_ip,source,tz) VALUES($1,$2,$3,$4,$5,'event',$6) ON CONFLICT(email) DO NOTHING RETURNING *`,
    [email, name, country, 'Ticked on an event registration form: also send me the free manual and emails on Church structure.', ip, validZone(tz) ? tz : null]);
  if (s) { await q('UPDATE subscribers SET confirm_sent_at=now(), confirm_sends=1 WHERE id=$1', [s.id]); await sendConfirm(s, firstName(name)); }
}
{ const ev = makeEvents({ page, NAV, detectCountry, limited, joinList }); app.use(ev.pub); app.use('/admin/events', admin, ev.adm); }
// The store (store.js): books and training resources, Paystack checkout, downloads.
loadReward(q).catch(() => {}); setInterval(() => loadReward(q).catch(() => {}), 120000); // the gift line in share boxes
// The online scorecard (scorecard.js). When a leader finishes, the Pastor gets a short email with the link to compare.
app.use(makeScorecard({ q, site: SITE, brand: E.BRAND, notify: (s, leader) => q(`INSERT INTO email_queue(subscriber_id,kind,subject,html) VALUES($1,'notice',$2,$3)`,
  [s.id, `${leader} finished the scorecard`, `Beloved {{FirstName}},\n\n${leader} has scored your Church on the 23 signs. Their answers are waiting for you on your scorecard page, next to yours, with the signs where you see things most differently. If you have not taken the scorecard yourself yet, do yours first; their answers appear as soon as you finish.\n\nOpen it here:\n{{SCORECARD_LINK}}\n\nStart your conversation with the sign where your scores differ most.\n\nBlessings,\nKevin Ashwe\nThe School of the Local Church`]) }));
{ const st = makeStore({ page, NAV, detectCode, needsTick, limited, joinList }); app.use(st.pub); app.use('/admin/store', admin, st.adm); }
app.use((err, req, res, next) => { console.error(err); if (res.headersSent) return next(err); res.status(500).send(page('<p>Something went wrong. Please try again in a moment.</p>')); });
process.on('unhandledRejection', e => console.error('Unhandled', e));

app.listen(E.PORT || 3000, () => { console.log(E.STANDBY ? 'Web running (standby copy)' : 'Web running'); if (E.STANDBY) return; setTimeout(() => runPendingImports().catch(e => console.error('auto import', e)), 5000); setTimeout(() => seedBlogPosts().catch(e => console.error('blog seed', e)), 6000); });
startWatchdog(); // emails you if the ads worker goes quiet
