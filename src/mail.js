import { SESv2Client, SendEmailCommand, GetAccountCommand } from '@aws-sdk/client-sesv2';
import crypto from 'node:crypto';
import { esc, toHtml, merge, toText } from './util.js';
export { esc, toHtml, merge };
// The manual's name appears in subjects and emails; never let a missing setting show as "undefined".
process.env.LEAD_MAGNET_NAME ||= '23 Signs Your Church Structure or System Is Broken';
const ses = new SESv2Client({ region: process.env.AWS_REGION });
// False until Amazon email is set up in .env. Until then nothing is sent: emails wait in the queue instead of failing.
export const sesConfigured = (e = process.env) => !!(e.AWS_REGION && e.AWS_ACCESS_KEY_ID && e.AWS_SECRET_ACCESS_KEY && e.FROM);
export const SITE = process.env.SITE_URL;
let qc = { t: 0, v: null };
export async function getQuota() { // real SES limits, cached for 60s
  if (Date.now() - qc.t < 60000) return qc.v;
  try { const s = (await ses.send(new GetAccountCommand({}))).SendQuota; qc = { t: Date.now(), v: { max: s.Max24HourSend, sent: s.SentLast24Hours, rate: s.MaxSendRate } }; }
  catch { qc = { t: Date.now(), v: null }; }
  return qc.v;
}
const sig = (token, url) => crypto.createHmac('sha256', process.env.CLICK_SECRET).update(token + '|' + url).digest('hex').slice(0, 24);
export const verifyClick = (token, url, s) => sig(token, url) === s;
const SKIP = ['/u/', '/download/', '/c/', '/confirm/', '/data/', '/e/', '/store/'];
export const track = (html, token, nid) => html.replace(/href="(https?:\/\/[^"]+)"/g, (m, u) => {
  u = u.replace(/&amp;/g, '&');
  return SKIP.some(p => u.startsWith(SITE + p)) || (process.env.STORE_URL && u.startsWith(process.env.STORE_URL.replace(/\/+$/, '') + '/store/')) ? m : `href="${SITE}/c/${token}?s=${sig(token, u)}${nid ? '&amp;n=' + (+nid) : ''}&amp;u=${encodeURIComponent(u)}"`;
});
const wrap = (h, url) => `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.6;color:#222;max-width:600px">${h}<hr style="border:none;border-top:1px solid #ddd;margin:28px 0 12px"><p style="font-size:12px;color:#888">${esc(process.env.BRAND)}, ${esc(process.env.ADDRESS)}<br><a href="${url}" style="color:#888">Unsubscribe</a></p></div>`;
// Preview text: the line inboxes show after the subject. Hidden in the email itself; the padding stops inboxes pulling in body text after it.
export const preheaderHtml = pre => pre ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#ffffff">${esc(pre)}${'&#847;&zwnj;&nbsp;'.repeat(40)}</div>` : '';
export async function send(to, subject, html, token, { nid, pre } = {}) {
  const url = `${SITE}/u/${token}`, body = wrap(html, url);
  await ses.send(new SendEmailCommand({
    FromEmailAddress: process.env.FROM, ReplyToAddresses: [process.env.REPLY_TO],
    Destination: { ToAddresses: [to] }, ConfigurationSetName: process.env.SES_CONFIG_SET,
    Content: { Simple: { Subject: { Data: subject }, Body: { Html: { Data: preheaderHtml(pre) + track(body, token, nid) }, Text: { Data: toText(body) } },
      Headers: [{ Name: 'List-Unsubscribe', Value: `<${url}>` }, { Name: 'List-Unsubscribe-Post', Value: 'List-Unsubscribe=One-Click' }] } }
  }));
}
export async function alertAdmin(subject, text) { // email alert to you
  try { await ses.send(new SendEmailCommand({ FromEmailAddress: process.env.FROM, Destination: { ToAddresses: [process.env.REPLY_TO] }, Content: { Simple: { Subject: { Data: '[Lead Engine] ' + subject }, Body: { Text: { Data: text } } } } })); }
  catch (e) { console.error('alert failed', e.message); }
}
export async function emailAdmin(subject, html, text, to) { // plain report email to you (no tracking, no unsubscribe footer)
  await ses.send(new SendEmailCommand({ FromEmailAddress: process.env.FROM, Destination: { ToAddresses: [to || process.env.REPLY_TO] },
    Content: { Simple: { Subject: { Data: subject }, Body: { Html: { Data: html }, Text: { Data: text } } } } }));
}

// The confirmation email (double opt-in). Shared by the signup page and the Meta lead form intake.
export const confirmSubject = () => `Confirm your email to get your free ${process.env.LEAD_MAGNET_NAME}`;
export const confirmHtml = (s, first) => { const link = `${SITE}/confirm/${s.token}`;
  return `<p>${first ? 'Beloved ' + esc(first) : 'Dearly Beloved'},</p><p>Please confirm your email to receive your free <b>${esc(process.env.LEAD_MAGNET_NAME)}</b>.</p><p><a href="${link}" style="background:#1a3a5c;color:#fff;padding:12px 22px;border-radius:6px;text-decoration:none;display:inline-block">Confirm and Download</a></p><p style="font-size:13px;color:#666">If you did not ask for this, ignore this email.</p>`; };
