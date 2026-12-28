// Replies to the comeback emails (comeback.js), received by Brevo at news.<domain> and posted here as JSON
// (Brevo inbound parsing, MX records of news.<domain> point to Brevo). Each reply is forwarded to Kevin's inbox, and:
// - "CALENDAR": the person gets the PDF attached, their reminders stop, and they join the main list;
// - a short "stop" or "unsubscribe": they are unsubscribed;
// - anything else: their reminders stop (Kevin answers them himself).
import crypto from 'node:crypto';
import fs from 'node:fs';
import { q } from './db.js';
import { esc } from './util.js';
import { parseAddress } from './brevo.js';

const E = process.env;
export const inboundSecret = (e = E) => crypto.createHash('sha256').update('inbound|' + String(e.CLICK_SECRET || '')).digest('hex').slice(0, 32);
export const inboundUrl = (e = E) => `${e.SITE_URL}/webhook/brevo-inbound?key=${inboundSecret(e)}`;
export const TEST_MARK = 'inbound-selftest';

// Only what the person wrote, without the quoted email below it.
export function ownWords(item) {
  let t = String(item.ExtractedMarkdownMessage || item.RawTextBody || '');
  const cut = t.search(/^\s*(>|On .{0,200}wrote:|-{2,}\s*Original Message|From:\s.*@|Sent from my )/im);
  if (cut >= 0) t = t.slice(0, cut);
  return t.trim();
}
export function classify(item) {
  const t = ownWords(item);
  if (/\bcalendar\b/i.test(t)) return 'calendar';
  if (t.length <= 160 && /\b(unsubscribe|stop|remove me|take me off|do not (email|mail|contact) me|don'?t (email|mail|contact) me)\b/i.test(t)) return 'stop';
  return 'other';
}

const subjectHeader = s => /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s).toString('base64')}?=`;
// The calendar as an attachment, for people who asked by reply.
export function calendarMime({ from, to, name, pdf, unsubscribe }) {
  const b = 'b' + crypto.randomBytes(12).toString('hex'), greet = name ? `Beloved ${name},` : 'Dearly Beloved,';
  const html = `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.6;color:#222">${esc(greet)}<br><br>Thank you for your reply. Here is your free copy of <b>How to Build Your Church: 2027 Training Calendar</b>, attached to this email.<br><br>Read Part One on your own first. Then take Part Two into a room with your leaders.<br><br>I will also send you my free book, <i>23 Signs Your Church Structure or System Is Broken</i>, with a few short lessons after it. You can stop them at any time.<br><br>Blessings,<br>Kevin Ashwe<br>Founder, The School of the Local Church</div>`;
  return [`From: ${from}`, `To: ${to}`, `Subject: ${subjectHeader('Your 2027 Training Calendar')}`, 'MIME-Version: 1.0',
    ...(unsubscribe ? [`List-Unsubscribe: <${unsubscribe}>`, 'List-Unsubscribe-Post: List-Unsubscribe=One-Click'] : []),
    `Content-Type: multipart/mixed; boundary="${b}"`, '', `--${b}`, 'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: base64', '',
    Buffer.from(html).toString('base64').replace(/.{76}/g, '$&\r\n'), `--${b}`,
    'Content-Type: application/pdf; name="How-to-Build-Your-Church-2027-Training-Calendar.pdf"', 'Content-Transfer-Encoding: base64',
    'Content-Disposition: attachment; filename="How-to-Build-Your-Church-2027-Training-Calendar.pdf"', '',
    pdf.toString('base64').replace(/.{76}/g, '$&\r\n'), `--${b}--`, ''].join('\r\n');
}

async function forward(item, sender, outcome) {
  if (!E.REPLY_TO) return;
  const { comebackFrom } = await import('./comeback.js');
  const who = item.From?.Name ? `${item.From.Name} <${sender}>` : sender;
  const body = `<p style="color:#555;font-size:14px">A reply to your 2027 calendar email from <b>${esc(who)}</b>. ${esc(outcome)} Press Reply to answer them directly.</p><hr>`
    + (item.RawHtmlBody ? String(item.RawHtmlBody).replace(/<script[\s\S]*?<\/script>/gi, '') : `<pre style="white-space:pre-wrap;font-family:Arial,sans-serif">${esc(item.RawTextBody || '')}</pre>`);
  await (await import('./mail.js')).sendPlainFrom(E.REPLY_TO, `Reply from ${item.From?.Name || sender}: ${String(item.Subject || '').slice(0, 150)}`, body, { from: comebackFrom(), replyTo: sender });
}

export async function handleInbound(items) {
  const out = [];
  for (const item of (Array.isArray(items) ? items : [])) {
    const id = String(item.Uuid || item.MessageId || crypto.createHash('sha256').update(JSON.stringify(item)).digest('hex')).slice(0, 200);
    const sender = String(item.From?.Address || parseAddress(item.ReplyTo || '').email || '').toLowerCase().trim();
    const fresh = await q(`INSERT INTO inbound(id, sender, subject) VALUES($1,$2,$3) ON CONFLICT DO NOTHING`, [id, sender, String(item.Subject || '').slice(0, 300)]);
    if (!fresh.rowCount) { out.push('repeat'); continue; }
    let outcome;
    try {
    if (String(item.Subject || '').includes(TEST_MARK)) {
      await q(`INSERT INTO ad_settings(key,value) VALUES('comeback_inbound','1') ON CONFLICT(key) DO UPDATE SET value='1', updated_at=now()`);
      outcome = 'Self-test passed: replies are now handled automatically.';
      await q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,params,reason,status,needs_approval,decided_at,executed_at,result) VALUES('local','inbound','list','-','Replies','{}','self-test','executed',false,now(),now(),$1)`, [outcome]);
    } else {
      const { rows: [s] } = sender ? await q(`SELECT * FROM subscribers WHERE email=$1`, [sender]) : { rows: [] };
      const { rows: [c] } = s ? await q(`SELECT * FROM comeback WHERE subscriber_id=$1`, [s.id]) : { rows: [] };
      const kind = classify(item);
      if (!c) outcome = 'They are not on the calendar list, so nothing was changed.';
      else if (kind === 'stop') {
        await q(`UPDATE subscribers SET status='unsubscribed' WHERE id=$1 AND status IN ('subscribed','inactive')`, [s.id]);
        await q(`DELETE FROM email_queue WHERE subscriber_id=$1 AND status='queued'`, [s.id]);
        await q(`UPDATE comeback SET replied_at=coalesce(replied_at,now()), ended_at=coalesce(ended_at,now()), ended=coalesce(ended,'asked to stop') WHERE subscriber_id=$1`, [s.id]);
        outcome = 'They asked to stop, so they were unsubscribed.';
      } else if (kind === 'calendar') {
        const { markReplied, comebackFrom, CALENDAR_FILE } = await import('./comeback.js'), { sendRaw } = await import('./mail.js'), { firstName } = await import('./util.js');
        await sendRaw(calendarMime({ from: comebackFrom(), to: sender, name: firstName(s.name), pdf: fs.readFileSync(CALENDAR_FILE), unsubscribe: `${E.SITE_URL}/u/${s.token}` }));
        await markReplied(sender);
        outcome = 'They asked for the calendar: it was sent to them attached, their reminders stopped, and they joined your main list.';
      } else {
        await q(`DELETE FROM email_queue WHERE subscriber_id=$1 AND kind='comeback' AND status='queued'`, [s.id]);
        await q(`UPDATE comeback SET replied_at=coalesce(replied_at,now()) WHERE subscriber_id=$1`, [s.id]);
        outcome = 'Their calendar reminders stopped. Please answer them yourself.';
      }
    }
    } catch (e) { await q(`DELETE FROM inbound WHERE id=$1`, [id]); throw e; } // so Brevo's retry is handled
    await q(`UPDATE inbound SET outcome=$2 WHERE id=$1`, [id, outcome]);
    if (!String(item.Subject || '').includes(TEST_MARK)) await forward(item, sender, outcome).catch(e => console.error('forward reply', e.message));
    out.push(outcome);
  }
  return out;
}

// Once: create the inbound webhook in Brevo, then (until it works) send a test email to the comeback address every 15 minutes.
export async function setupInbound() {
  const st = async k => (await q(`SELECT value FROM ad_settings WHERE key=$1`, [k])).rows[0]?.value;
  const put = (k, v) => q(`INSERT INTO ad_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=$2, updated_at=now()`, [k, v]);
  const note = r => q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,params,reason,status,needs_approval,decided_at,executed_at,result)
    VALUES('local','inbound','list','-','Replies','{}','Kevin on Dec 28','executed',false,now(),now(),$1)`, [String(r).slice(0, 180)]);
  if (await st('comeback_inbound') === '1') return null;
  const { comebackFrom } = await import('./comeback.js');
  if (!(await st('inbound_webhook'))) return null; // made once from Admin > Reply setup (the sending key may not create webhooks)
  const last = +(await st('inbound_test_at') || 0), n = +(await st('inbound_tests') || 0);
  if (Date.now() - last < 15 * 60000 || n >= 40) return null;
  await put('inbound_test_at', String(Date.now())); await put('inbound_tests', String(n + 1));
  const { send } = await import('./mail.js');
  await send(comebackFrom().replace(/^.*<|>.*$/g, ''), `${TEST_MARK} ${n + 1}`, '<p>CALENDAR (automatic test of reply handling)</p>', 'preview');
  if (n === 0) await note('First test email sent to the comeback address');
  return 'test sent';
}

// Admin > Reply setup: Kevin pastes a Brevo key that may create webhooks. It is used for this one request and never stored.
export async function createInboundWebhook(key) {
  const { parentDomain } = await import('./comeback.js'), domain = 'news.' + parentDomain();
  const r = await fetch('https://api.brevo.com/v3/webhooks', { method: 'POST', headers: { 'api-key': String(key).trim(), 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ type: 'inbound', events: ['inboundEmailProcessed'], url: inboundUrl(), domain, description: 'Replies to the 2027 calendar emails' }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, message: `Brevo said no (${r.status}): ${j.message || j.code || 'no reason given'}` };
  await q(`INSERT INTO ad_settings(key,value) VALUES('inbound_webhook',$1) ON CONFLICT(key) DO UPDATE SET value=$1, updated_at=now()`, [String(j.id || 'made')]);
  await q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,params,reason,status,needs_approval,decided_at,executed_at,result) VALUES('local','inbound','list','-','Replies','{}','admin','executed',false,now(),now(),$1)`, [`Brevo webhook made (${j.id || ''}) for ${domain}`]);
  return { ok: true, message: `Done. Brevo will pass replies to ${domain} to your system. A test runs in the next few minutes; once it passes, replies are handled automatically. You can now delete the key you pasted in Brevo.` };
}
