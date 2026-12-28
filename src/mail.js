import { SESv2Client, SendEmailCommand, GetAccountCommand } from '@aws-sdk/client-sesv2';
import crypto from 'node:crypto';
import { esc, toHtml, merge, toText } from './util.js';
import { resendConfigured, resendSend } from './resend.js';
import { brevoConfigured, brevoSend, parseAddress } from './brevo.js';
export { esc, toHtml, merge };
// The manual's name appears in subjects and emails; never let a missing setting show as "undefined".
process.env.LEAD_MAGNET_NAME ||= '23 Signs Your Church Structure or System Is Broken';
const ses = new SESv2Client({ region: process.env.AWS_REGION });
const sesKeys = (e = process.env) => !!(e.AWS_REGION && e.AWS_ACCESS_KEY_ID && e.AWS_SECRET_ACCESS_KEY && e.FROM);
// Which service sends the emails: Amazon SES, Resend or Brevo. EMAIL_PROVIDER in .env decides; without it, whichever has keys (Amazon, then Resend, then Brevo).
export function provider(e = process.env) {
  const p = String(e.EMAIL_PROVIDER || '').trim().toLowerCase();
  if (p === 'ses') return sesKeys(e) ? 'ses' : '';
  if (p === 'resend') return resendConfigured(e) ? 'resend' : '';
  if (p === 'brevo') return brevoConfigured(e) ? 'brevo' : '';
  return sesKeys(e) ? 'ses' : resendConfigured(e) ? 'resend' : brevoConfigured(e) ? 'brevo' : '';
}
// False until email is set up in .env (Amazon SES, Resend or Brevo). Until then nothing is sent: emails wait in the queue instead of failing.
// (The old name is kept because many parts of the app use it.)
export const sesConfigured = (e = process.env) => !!provider(e);
export const emailConfigured = sesConfigured;
const q = async (...a) => (await import('./db.js')).q(...a); // loaded on first use
// The name people see on every email. The address still comes from FROM in .env. Quoted, so the brackets stay part of the name.
export function fromHeader(e = process.env) {
  const email = parseAddress(e.FROM).email, name = String((e.FROM_NAME !== 'Kevin Ashwe (The School of the Local Church)' && e.FROM_NAME) || 'The School of the Local Church').replace(/["\r\n]/g, '').trim();
  return email && name ? `"${name}" <${email}>` : e.FROM;
}
// One place that hands an email to whichever service is in use.
// Fair test of two senders for the emails that decide whether a lead confirms (confirmation and its reminders):
// people with an even number go through Brevo, odd through Amazon. The same person always gets the same sender.
// Only while Amazon is the sender and Brevo is connected. Set CONFIRM_SPLIT=0 in .env to stop it.
export function confirmVia(id, e = process.env) {
  if (String(e.CONFIRM_SPLIT ?? '1').trim() === '0' || provider(e) !== 'ses' || !brevoConfigured(e) || !Number.isInteger(+id)) return provider(e);
  return +id % 2 === 0 ? 'brevo' : 'ses';
}
async function deliver({ to, subject, html, text, replyTo, headers = {}, via, from }) {
  const fromHeaderX = () => from || fromHeader();
  if (via === 'brevo' && brevoConfigured()) return brevoSend({ from: fromHeaderX(), to, replyTo, subject, html, text, headers });
  if (provider() === 'resend') return resendSend({ from: fromHeaderX(), to, replyTo, subject, html, text, headers });
  if (provider() === 'brevo') return brevoSend({ from: fromHeaderX(), to, replyTo, subject, html, text, headers });
  const cmd = useSet => new SendEmailCommand({
    FromEmailAddress: fromHeaderX(), ...(replyTo ? { ReplyToAddresses: [replyTo] } : {}), Destination: { ToAddresses: [to] },
    ...(useSet ? { ConfigurationSetName: process.env.SES_CONFIG_SET } : {}),
    Content: { Simple: { Subject: { Data: subject }, Body: { ...(html ? { Html: { Data: html } } : {}), ...(text ? { Text: { Data: text } } : {}) },
      ...(Object.keys(headers).length ? { Headers: Object.entries(headers).map(([Name, Value]) => ({ Name, Value })) } : {}) } } });
  // The configuration set is optional (bounces already come through the identity's notifications). If Amazon says it
  // does not exist, send without it, and stop asking for it until the app restarts, so no email is held up by it.
  const useSet = !!(Object.keys(headers).length && process.env.SES_CONFIG_SET && !noConfigSet);
  try { return await ses.send(cmd(useSet)); }
  catch (e) {
    if (useSet && /configuration set .*does not exist/i.test(String(e.message))) { noConfigSet = true; console.error(`SES: configuration set "${process.env.SES_CONFIG_SET}" does not exist, sending without it`); return ses.send(cmd(false)); }
    throw e;
  }
}
let noConfigSet = false;
// A ready-made email (MIME text), for an email with an attachment. Amazon only.
export async function sendRaw(raw) { return ses.send(new SendEmailCommand({ Content: { Raw: { Data: Buffer.from(raw) } } })); }
export const SITE = process.env.SITE_URL;
let qc = { t: 0, v: null };
export async function getQuota() { // real sending limits, cached for 60s
  if (Date.now() - qc.t < 60000) return qc.v;
  if (provider() === 'brevo') { // Brevo: no limit of our own unless BREVO_DAILY_LIMIT is set; if Brevo says no, the email simply tries again later.
    try { const { rows: [r] } = await q(`SELECT count(*) n FROM email_queue WHERE status='sent' AND sent_at > now() - interval '1 day'`);
      qc = { t: Date.now(), v: { max: +process.env.BREVO_DAILY_LIMIT || Infinity, sent: +r.n, rate: +process.env.BREVO_RATE || 5, brevo: true } }; }
    catch { qc = { t: Date.now(), v: null }; }
    return qc.v;
  }
  if (provider() === 'resend') { // Resend does not report a quota. No limit of our own unless RESEND_DAILY_LIMIT is set; if Resend says no, the email simply tries again later.
    try { const { rows: [r] } = await q(`SELECT count(*) n FROM email_queue WHERE status='sent' AND sent_at > now() - interval '1 day'`);
      qc = { t: Date.now(), v: { max: +process.env.RESEND_DAILY_LIMIT || Infinity, sent: +r.n, rate: +process.env.RESEND_RATE || 2, resend: true } }; }
    catch { qc = { t: Date.now(), v: null }; }
    return qc.v;
  }
  try { const s = (await ses.send(new GetAccountCommand({}))).SendQuota; qc = { t: Date.now(), v: { max: s.Max24HourSend, sent: s.SentLast24Hours, rate: s.MaxSendRate } }; }
  catch { qc = { t: Date.now(), v: null }; }
  return qc.v;
}
const sig = (token, url) => crypto.createHmac('sha256', process.env.CLICK_SECRET).update(token + '|' + url).digest('hex').slice(0, 24);
export const verifyClick = (token, url, s) => sig(token, url) === s;
const SKIP = ['/u/', '/download/', '/c/', '/confirm/', '/data/', '/e/', '/store/', '/calendar/'];
export const track = (html, token, nid) => html.replace(/href="(https?:\/\/[^"]+)"/g, (m, u) => {
  u = u.replace(/&amp;/g, '&');
  return SKIP.some(p => u.startsWith(SITE + p)) || (process.env.STORE_URL && u.startsWith(process.env.STORE_URL.replace(/\/+$/, '') + '/store/')) ? m : `href="${SITE}/c/${token}?s=${sig(token, u)}${nid ? '&amp;n=' + (+nid) : ''}&amp;u=${encodeURIComponent(u)}"`;
});
const wrap = (h, url) => `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.6;color:#222;max-width:600px">${h}<hr style="border:none;border-top:1px solid #ddd;margin:28px 0 12px"><p style="font-size:12px;color:#888">${esc(process.env.BRAND)}, ${esc(process.env.ADDRESS)}<br><a href="${url}" style="color:#888">Unsubscribe</a></p></div>`;
// Preview text: the line inboxes show after the subject. Hidden in the email itself; the padding stops inboxes pulling in body text after it.
export const preheaderHtml = pre => pre ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#ffffff">${esc(pre)}${'&#847;&zwnj;&nbsp;'.repeat(40)}</div>` : '';
export async function send(to, subject, html, token, { nid, pre, from, replyTo } = {}) {
  const url = `${SITE}/u/${token}`, body = wrap(html, url);
  await deliver({ to, from, replyTo: replyTo || process.env.REPLY_TO, subject, html: preheaderHtml(pre) + track(body, token, nid), text: toText(body),
    headers: { 'List-Unsubscribe': `<${url}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } });
}
// The book email: a plain personal note, like one sent from Kevin's own inbox. No unsubscribe footer or header,
// no link tracking and no hidden preview text, so Gmail is more likely to keep it in Primary. The person asked for
// the book, and every follow-up after it still carries the unsubscribe link.
export async function sendPlain(to, subject, html, { via } = {}) {
  const body = `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.6;color:#222">${html}</div>`;
  await deliver({ to, replyTo: process.env.REPLY_TO, subject, html: body, text: toText(body), via });
}
// A plain note from a chosen address (replies forwarded to Kevin, with Reply-To set to the person who wrote).
export async function sendPlainFrom(to, subject, html, { from, replyTo } = {}) {
  const body = `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.6;color:#222">${html}</div>`;
  await deliver({ to, from, replyTo, subject, html: body, text: toText(body) });
}
export async function alertAdmin(subject, text) { // email alert to you
  const m = { to: process.env.REPLY_TO, subject: '[Lead Engine] ' + subject, text };
  try { await deliver(m); }
  catch (e) {
    // If Brevo itself is the problem (for example out of credits), send the alert through Resend when it is set up.
    if (provider() === 'brevo' && resendConfigured()) { try { return await resendSend({ from: fromHeader(), ...m }); } catch (e2) { console.error('alert failed', e2.message); } }
    console.error('alert failed', e.message); }
}
export async function emailAdmin(subject, html, text, to, replyTo) { // plain report email to you (no tracking, no unsubscribe footer)
  await deliver({ to: to || process.env.REPLY_TO, subject, html, text, ...(replyTo ? { replyTo } : {}) });
}

// The confirmation email (double opt-in). Shared by the signup page and the Meta lead form intake.
// For people already confirmed who sign up again (landing page or Facebook form): no confirming needed, just the manual again.
export const alreadySubject = () => `You are already with us. Here is your ${process.env.LEAD_MAGNET_NAME} again`;
export const alreadyHtml = (s, first) => `<p>${first ? 'Beloved ' + esc(first) : 'Dearly Beloved'},</p><p>You asked for <b>${esc(process.env.LEAD_MAGNET_NAME)}</b> again. Good news: you are already on our list, so there is nothing to confirm.</p><p>Here is your copy: <a href="${SITE}/download/${s.token}">download the book here</a></p><p>You will keep getting my emails as before. If you did not ask for this, you can ignore this email. Nothing changes.</p><p>Blessings,<br>Kevin Ashwe<br>The School of the Local Church</p>`;
// Queue it at most once every 6 hours per person, so nobody can flood someone's inbox by typing their address again and again.
export async function queueAlready(q, s, first) {
  const r = await q(`INSERT INTO email_queue(subscriber_id,kind,subject,html,scheduled_at) SELECT $1,'already',$2,$3,now()
    WHERE NOT EXISTS (SELECT 1 FROM email_queue WHERE subscriber_id=$1 AND kind='already' AND (status IN ('queued','sending') OR sent_at > now()-interval '6 hours'))`, [s.id, alreadySubject(), alreadyHtml(s, first)]);
  return r.rowCount > 0;
}
// The confirmation email. Short and personal. The 4 digit book code is in the subject, so a phone notification shows it
// without opening the email, and people who will not tap links (scam fear) can type it on the page where they signed up.
// The link is still there for those who prefer it. Meta form leads never see our page, so their email has no code (code = '').
// The book code is switched OFF for now (Kevin wants it simpler first). BOOK_CODE=1 in .env switches it back on everywhere.
export const codeOn = () => process.env.BOOK_CODE === '1';
export const bookCode = token => String(1000 + parseInt(crypto.createHmac('sha256', process.env.CLICK_SECRET || 'x').update('code|' + token).digest('hex').slice(0, 8), 16) % 9000);
export const confirmSubject = (first = '', code = '') => code ? `${first ? first + ', your' : 'Your'} book code is ${code}` : `${first ? first + ', your' : 'Your'} book is one tap away`;
export const confirmHtml = (s, first, code = '') => { const link = `${SITE}/confirm/${s.token}`;
  return `<p>${first ? 'Beloved ' + esc(first) : 'Dearly Beloved'},</p><p>Your free copy of <b>${esc(process.env.LEAD_MAGNET_NAME)}</b> is ready.</p>`
    + (code ? `<p>Your book code is:</p><p style="font-size:36px;letter-spacing:8px;margin:10px 0"><b>${code}</b></p><p><b>Careful about clicking links in emails? That is wise. You do not need to click anything. Just type the code above on the page where you signed up, and the book is yours.</b></p><p>Or, if you prefer, tap the link below:</p>`
      : `<p>One last step. Tap the link below and the book is yours:</p>`)
    + `<p style="font-size:22px;margin:20px 0"><a href="${link}"><b>Tap here to get your book</b></a></p>`
    + `<p style="font-size:14px;color:#555">This link opens ${(/^https?:\/\/([^/]+)/.exec(link) || [, link])[1]}, the website where you signed up a moment ago. <b style="color:#111">It is safe to click.</b></p>`
    + `<p style="font-size:14px;color:#555">If tapping does not work, copy this link into your browser:<br>${link}</p>`
    + `<p>Blessings,<br>Kevin Ashwe<br>The School of the Local Church</p><p style="font-size:13px;color:#666">If you did not ask for this, ignore this email.</p>`; };
