// A friendly comeback to the uploaded list (Kevin, Dec 28, 2026). No selling.
// Each day up to COMEBACK.daily new people (newest first) get a short note from Kevin with a free book:
// "How to Build Your Church: 2027 Training Calendar". Two gentle reminders follow (the next day and two days after) only if they have
// not downloaded it. Whoever downloads it becomes a new lead: they join the main list and get the usual follow-ups
// (adoptImport). Whoever does not respond to the three is never written to again.
// Safeguards: sent from a separate address (news.<your domain>), so the uploaded list cannot hurt the inbox placement
// of the emails to new leads; daytime only, spread over the day; role and throwaway addresses left out; and sending
// stops by itself if bounces or spam complaints rise.
import { q } from './db.js';
import { esc, toHtml, DISPOSABLE } from './util.js';
import { parseAddress } from './brevo.js';

const E = process.env;
export const COMEBACK = { daily: 300, reminders: [1, 3], endAfterDays: 6, from: 7, to: 18, maxBounce: 0.05, maxComplaint: 0.003, minSent: 100 };
export const CALENDAR_FILE = new URL('../files/2027-training-calendar.pdf', import.meta.url).pathname;
export const CALENDAR_NAME = 'How to Build Your Church: 2027 Training Calendar';
// The separate sending address. COMEBACK_FROM in .env overrides it.
export function comebackFrom(e = E) {
  if (e.COMEBACK_FROM) return e.COMEBACK_FROM;
  const d = (parseAddress(e.FROM).email || '').split('@')[1];
  return d ? `"Kevin Ashwe" <kevin@news.${d}>` : '';
}
export const parentDomain = (e = E) => (parseAddress(e.FROM).email || '').split('@')[1] || '';
// Addresses of an office or a role, not a person, and throwaway domains: left out.
const ROLE = /^(info|admin|office|support|sales|contact|noreply|no-reply|donotreply|webmaster|postmaster|hostmaster|abuse|enquiries|enquiry|inquiries|mail|billing|accounts?|hr|jobs|careers|marketing|newsletter|team|help)@/i;
export const skipAddress = email => ROLE.test(email) || DISPOSABLE.has(String(email).split('@')[1]?.toLowerCase());

const FB = 'https://www.facebook.com/theschoolofthelocalchurch';
const SIG = `Blessings,\nKevin Ashwe\nFounder, The School of the Local Church\nFacebook: ${FB}`;
export const LETTERS = [
  { day: 0, subject: 'A free gift for your Church in 2027', preheader: 'A short handbook to plan a full year of worker training in one meeting.', body: `Beloved {{FirstName}},

My name is Kevin Ashwe, the founder of The School of the Local Church. It has been a while, and I wanted to write to you personally.

{{EARLY}} I sent you the book How to Prepare Yourself and Your Church for a New Year. Many Pastors told me it helped them start the year with clarity.

Now I want to give you another material to prepare you for 2027:

How to Build Your Church: 2027 Training Calendar

It is a short, practical handbook to help you strengthen your local Church. It shows you how to plan a full year of worker training, prayer and fasting in one meeting with your leaders. Inside you will find five simple steps, a sample 2027 calendar, a fill-in calendar for your Church, a planning meeting agenda and other ready-to-use tools.

It is free. Here is your copy:

{{CALENDAR_LINK}}

{{REPLY_LINE}}

Read Part One on your own first. Then take Part Two into a room with your leaders. By the time you walk out, your workers will know every training date for the year.

If you would like to know more about our work first, you can find us on Facebook: ${FB}

If anything in the handbook helps you, reply and tell me. I read every reply.

${SIG}` },
  { day: 1, subject: 'Did you get your 2027 Training Calendar?', preheader: 'One meeting with your leaders, and the whole year of training is planned.', body: `Beloved {{FirstName}},

Yesterday I sent you a free handbook, How to Build Your Church: 2027 Training Calendar. In case it got buried, here it is again:

{{CALENDAR_LINK}}

{{REPLY_LINE}}

Here is why I wrote it. In most Churches, worker training is the first thing pushed aside. Not because Pastors do not value it, but because it was never on the calendar.

What is not scheduled does not happen.

The handbook helps you fix that in one sitting. It includes the 2027 dates at a glance, a sample training calendar, a fill-in grid for your own Church, an attendance sheet and a quarterly review checklist.

Take it into your next leaders' meeting and plan the year together.

${SIG}` },
  { day: 3, subject: 'My last note about the 2027 calendar', preheader: 'After this I will not write again unless you want me to.', body: `Beloved {{FirstName}},

This is my last note about the free handbook, How to Build Your Church: 2027 Training Calendar.

If you would like it, you can still get your copy here:

{{CALENDAR_LINK}}

{{REPLY_LINE}}

If now is not the right time, that is fine. I will not keep writing to you about it.

Whatever you decide, I pray that God gives you wisdom to build your Church well this year, and faithful workers to build with you.

${SIG}` },
];
const button = url => `<a href="${esc(url)}" style="background:#1a3a5c;color:#fff;padding:12px 22px;border-radius:6px;text-decoration:none;display:inline-block;margin:4px 0">Download my free copy</a><br><span style="font-size:14px;color:#555">The button opens my website, ${esc(new URL(url).host)}, where the download starts.</span>`;
export const calendarLink = (token, site = E.SITE_URL) => `${site}/calendar/${token}`;
// "Early this year, 2026," until the new year in Lagos, then "Early in 2026,".
export const earlyLine = (now = new Date()) => now < new Date('2026-12-31T23:00:00Z') ? 'Early this year, 2026,' : 'Early in 2026,';
export const REPLY_LINE = 'If you would rather not click a link, simply reply to this email with the word CALENDAR and I will send it to you.';
// The reply line sits right under the button in a shaded box, so people who will not click a link see it at once.
const replyBox = () => `<div style="background:#f3f6fa;border-left:4px solid #1a3a5c;padding:12px 14px;margin:6px 0;font-size:16px"><b>Rather not click a link?</b> Simply reply to this email with the word <b>CALENDAR</b> and I will send the book to you.</div>`;
export const letterHtml = (L, token, site = E.SITE_URL, now = new Date()) => toHtml(L.body.replace('{{EARLY}}', earlyLine(now))).replace('{{CALENDAR_LINK}}', button(calendarLink(token, site))).replace('{{REPLY_LINE}}', replyBox());

const get = async k => (await q(`SELECT value FROM ad_settings WHERE key=$1`, [k])).rows[0]?.value;
const put = (k, v) => q(`INSERT INTO ad_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=$2, updated_at=now()`, [k, v]);
export async function comebackState() {
  const [on, paused, start, daily, inbound] = await Promise.all(['comeback_on', 'comeback_paused', 'comeback_start', 'comeback_daily', 'comeback_inbound'].map(get));
  return { inbound: inbound === '1', on: on === '1', paused: paused || '', start: start || '', daily: Math.max(1, Math.min(5000, parseInt(daily) || COMEBACK.daily)) };
}
export const pause = reason => put('comeback_paused', reason);

// Today's sending slots, in Lagos time: from 8:00 (or now) to 18:00, evenly spread.
const TZ = () => E.TIMEZONE || 'Africa/Lagos';
export function slots(n, now = new Date(), tzOffsetMin = 60, from = COMEBACK.from, to = COMEBACK.to) {
  const local = new Date(now.getTime() + tzOffsetMin * 60000), dayStart = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - tzOffsetMin * 60000;
  const a = Math.max(now.getTime(), dayStart + from * 3600000), b = dayStart + to * 3600000;
  if (n <= 0 || b - a < 30 * 60000) return [];
  return Array.from({ length: n }, (_, i) => new Date(a + Math.floor((b - a) * i / n)));
}
const offsetMin = (d = new Date()) => { const p = new Intl.DateTimeFormat('en-US', { timeZone: TZ(), timeZoneName: 'shortOffset' }).formatToParts(d).find(x => x.type === 'timeZoneName')?.value || 'GMT+1';
  const m = p.match(/GMT([+-])(\d+)(?::(\d+))?/); return m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +(m[3] || 0)) : 60; };

// Is the parent domain verified with Amazon, so the news. address may send? Checked at most once an hour.
let verified = { t: 0, ok: false, why: '' };
async function senderReady() {
  if (E.COMEBACK_SKIP_SENDER_CHECK === '1') return { ok: true }; // tests only
  if (Date.now() - verified.t < 3600000) return verified;
  try {
    if ((E.EMAIL_PROVIDER || 'ses') !== 'ses') verified = { t: Date.now(), ok: false, why: 'The comeback address is set up for Amazon SES only.' };
    else {
      const { SESv2Client, GetEmailIdentityCommand } = await import('@aws-sdk/client-sesv2');
      const r = await new SESv2Client({ region: E.AWS_REGION }).send(new GetEmailIdentityCommand({ EmailIdentity: parentDomain() }));
      verified = { t: Date.now(), ok: !!r.VerifiedForSendingStatus, why: r.VerifiedForSendingStatus ? '' : `Amazon has not verified ${parentDomain()} yet.` };
    }
  } catch (e) {
    // The key may send but not read settings. Sending from this address was already proven by the previews Kevin received,
    // and Amazon refuses any email from an address it does not allow, so go ahead.
    verified = /AccessDenied|not authorized/i.test(String(e.name) + String(e.message)) ? { t: Date.now(), ok: true, why: '' }
      : { t: Date.now(), ok: false, why: 'Could not check the sending domain with Amazon: ' + String(e.message).slice(0, 120) };
  }
  return verified;
}

// Bounces and spam complaints among the people written to in the last 7 days. Pauses sending if either is too high.
export async function health() {
  const { rows: [r] } = await q(`SELECT count(*)::int written,
      count(*) FILTER (WHERE s.status='suppressed' AND s.suppressed_reason='bounce' AND s.suppressed_at >= c.started_at)::int bounced,
      count(*) FILTER (WHERE s.status='suppressed' AND s.suppressed_reason='complaint' AND s.suppressed_at >= c.started_at)::int complaints,
      count(*) FILTER (WHERE s.status='unsubscribed')::int unsubscribed
    FROM comeback c JOIN subscribers s ON s.id=c.subscriber_id
    WHERE c.started_at > now() - interval '7 days' AND EXISTS (SELECT 1 FROM email_queue m WHERE m.subscriber_id=c.subscriber_id AND m.kind='comeback' AND m.status='sent')`);
  return r;
}
export const tooHigh = (h, C = COMEBACK) => h.written < C.minSent ? '' : (h.bounced / h.written > C.maxBounce ? `Bounces are ${Math.round(1000 * h.bounced / h.written) / 10}% (limit ${C.maxBounce * 100}%)`
  : h.complaints / h.written > C.maxComplaint ? `Spam complaints are ${Math.round(1000 * h.complaints / h.written) / 10}% (limit ${C.maxComplaint * 100}%)` : '');

// Runs every few minutes from the worker.
export async function planComeback(now = new Date()) {
  const st = await comebackState(); if (!st.on || st.paused) return { planned: 0, why: st.paused || 'off' };
  if (st.start && now < new Date(st.start)) return { planned: 0, why: 'starts ' + st.start };
  const h = await health(), bad = tooHigh(h);
  if (bad) { await pause(`Paused by itself: ${bad}. Your new leads' emails are not affected.`); (await import('./mail.js')).alertAdmin('Comeback emails paused', `${bad}. Sending to your uploaded list stopped by itself. Your new leads' emails are not affected.`).catch(() => {}); return { planned: 0, why: bad }; }
  // People who got all three and never downloaded: never written to again.
  await q(`WITH done AS (UPDATE comeback SET ended_at=now(), ended='no reply' WHERE ended_at IS NULL AND downloaded_at IS NULL AND started_at < now() - make_interval(days=>$1) RETURNING subscriber_id)
    , s AS (UPDATE subscribers SET status='inactive' WHERE id IN (SELECT subscriber_id FROM done) AND source='import' AND status='subscribed' RETURNING id)
    DELETE FROM email_queue WHERE subscriber_id IN (SELECT subscriber_id FROM done) AND status='queued'`, [COMEBACK.endAfterDays]);
  const sr = await senderReady(); if (!sr.ok) { await put('comeback_note', sr.why); return { planned: 0, why: sr.why }; }
  await put('comeback_note', '');
  const off = offsetMin(now), tz = TZ().replace(/'/g, '');
  const { rows: [{ n }] } = await q(`SELECT count(*)::int n FROM comeback WHERE (started_at AT TIME ZONE '${tz}')::date = ($1::timestamptz AT TIME ZONE '${tz}')::date`, [now]);
  const room = st.daily - n; if (room <= 0) return { planned: 0, why: 'done for today' };
  const times = slots(room, now, off); if (!times.length) return { planned: 0, why: 'outside sending hours' };
  const { rows: people } = await q(`SELECT s.id, s.email, s.token FROM subscribers s WHERE s.source='import' AND s.status='subscribed'
      AND NOT EXISTS (SELECT 1 FROM comeback c WHERE c.subscriber_id=s.id) ORDER BY s.created_at DESC, s.id DESC LIMIT $1`, [room * 2]);
  let planned = 0;
  for (const p of people) {
    if (planned >= times.length) break;
    if (skipAddress(p.email)) { await q(`INSERT INTO comeback(subscriber_id, ended_at, ended) VALUES($1, now(), 'left out: role or throwaway address') ON CONFLICT DO NOTHING`, [p.id]); continue; }
    const at = times[planned++];
    const r = await q(`INSERT INTO comeback(subscriber_id, started_at) VALUES($1,$2) ON CONFLICT DO NOTHING`, [p.id, at]); if (!r.rowCount) continue;
    for (const L of LETTERS) await q(`INSERT INTO email_queue(subscriber_id,kind,subject,html,preheader,scheduled_at) VALUES($1,'comeback',$2,$3,$4,$5::timestamptz + make_interval(days=>$6))`,
      [p.id, L.subject, letterHtml(L, p.token), L.preheader, at, L.day]);
  }
  return { planned };
}

// Someone clicked "Download" on the calendar page.
export async function onCalendarDownload(s) {
  await q(`UPDATE comeback SET downloads=downloads+1, downloaded_at=coalesce(downloaded_at, now()), ended_at=coalesce(ended_at, now()), ended=coalesce(ended, 'downloaded') WHERE subscriber_id=$1`, [s.id]);
  await q(`DELETE FROM email_queue WHERE subscriber_id=$1 AND kind='comeback' AND status='queued'`, [s.id]);
  if (s.source === 'import' && ['subscribed', 'inactive'].includes(s.status)) {
    const { adoptImport } = await import('./welcome.js');
    return adoptImport(s.id, { source: 'comeback', report: false }); // not an ad lead, so Meta is not told
  }
  return null;
}

// Kevin pastes the addresses of people who replied CALENDAR (Admin > Calendar replies): their reminders stop and,
// because they asked for the book, they join the main list like anyone who downloads it.
export async function markReplied(text) {
  const emails = [...new Set((String(text).toLowerCase().match(/[a-z0-9._%+'-]+@[a-z0-9.-]+\.[a-z]{2,}/g) || []))].slice(0, 500), out = [];
  for (const em of emails) {
    const { rows: [s] } = await q(`SELECT * FROM subscribers WHERE email=$1`, [em]);
    const { rows: [c] } = s ? await q(`SELECT * FROM comeback WHERE subscriber_id=$1`, [s.id]) : { rows: [] };
    if (!c) { out.push({ email: em, result: 'not someone we wrote to about the calendar' }); continue; }
    await q(`UPDATE comeback SET replied_at=coalesce(replied_at, now()), ended_at=coalesce(ended_at, now()), ended=coalesce(ended, 'replied CALENDAR') WHERE subscriber_id=$1`, [s.id]);
    const stopped = (await q(`DELETE FROM email_queue WHERE subscriber_id=$1 AND kind='comeback' AND status='queued'`, [s.id])).rowCount;
    let joined = false;
    if (s.source === 'import' && ['subscribed', 'inactive'].includes(s.status)) { const { adoptImport } = await import('./welcome.js'); joined = !!(await adoptImport(s.id, { source: 'comeback', report: false })); }
    out.push({ email: em, result: `${stopped ? `${stopped} waiting calendar email(s) stopped` : 'no calendar emails were waiting'}${joined ? ', joined your main list' : ''}` });
  }
  return out;
}

// For the live page.
export async function comebackStats() {
  const tz = TZ().replace(/'/g, ''), today = `(now() AT TIME ZONE '${tz}')::date`;
  const { rows: [r] } = await q(`SELECT
      (SELECT count(*) FROM email_queue WHERE kind='comeback' AND status='sent' AND (sent_at AT TIME ZONE '${tz}')::date=${today})::int sent_today,
      (SELECT count(*) FROM email_queue WHERE kind='comeback' AND status IN ('queued','sending') AND (scheduled_at AT TIME ZONE '${tz}')::date=${today})::int to_go_today,
      (SELECT count(*) FROM email_queue WHERE kind='comeback' AND status='sent')::int sent_all,
      (SELECT count(*) FROM comeback WHERE downloaded_at IS NOT NULL AND (downloaded_at AT TIME ZONE '${tz}')::date=${today})::int downloads_today,
      (SELECT count(*) FROM comeback WHERE downloaded_at IS NOT NULL)::int downloads_all,
      (SELECT count(*) FROM comeback WHERE ended IS DISTINCT FROM 'left out: role or throwaway address' AND started_at <= now())::int people_written,
      (SELECT count(*) FROM comeback WHERE ended='no reply')::int no_reply,
      (SELECT count(*) FROM comeback WHERE replied_at IS NOT NULL)::int replied,
      (SELECT count(*) FROM subscribers s WHERE s.source='import' AND s.status='subscribed' AND NOT EXISTS (SELECT 1 FROM comeback c WHERE c.subscriber_id=s.id))::int still_to_reach`);
  const recent = (await q(`SELECT c.downloaded_at at, s.name full_name, s.country FROM comeback c JOIN subscribers s ON s.id=c.subscriber_id WHERE c.downloaded_at IS NOT NULL ORDER BY c.downloaded_at DESC LIMIT 10`)).rows;
  return { ...r, health: await health(), state: await comebackState(), note: (await get('comeback_note')) || '', recent, from: comebackFrom().replace(/^.*<|>.*$/g, '') };
}
