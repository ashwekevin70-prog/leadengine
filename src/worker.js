import { q } from './db.js';
import { loadReward, placeShareBox, placeScorecardNudge } from './share.js';
import { planComeback, comebackState, comebackFrom } from './comeback.js';
import { confirmVia, send, sendPlain, merge, toHtml, getQuota, alertAdmin, sesConfigured } from './mail.js';
import { breakerState } from './breaker.js';
import { secretProblems } from './util.js';
import { queueReminders, LIMITS as REMIND } from './reminder.js';
import { queueRescues } from './rescue.js';
import { importRoomNow, takeImport, sendRoomNow, takeSend, limited, PRIORITY, busyError } from './imports.js';
import { planSpacing } from './spacing.js';
import { zoneFor, nextDaytime, sendWindow, moveToMorning } from './sendtime.js';
import { queueEventEmails } from './event-mail.js';
import { queueCartReminders, checkOpenOrders } from './store.js';
{ const bad = secretProblems(); if (bad.length) { console.error('Not starting:\n- ' + bad.join('\n- ')); process.exit(1); } }
const RATE = +process.env.SES_RATE || 10;
let lastAlert = 0, lastFail = 0, lastCredit = 0, br = { t: 0, paused: false };
process.on('unhandledRejection', e => console.error('Unhandled', e));
async function paused() { // circuit breaker, checked once a minute (not every second) because the counts are heavy
  if (Date.now() - br.t < 60000) return br.paused;
  const s = await breakerState(); br = { t: Date.now(), paused: s.paused };
  if (s.paused) { console.error('CIRCUIT BREAKER: sending paused. Bounces', s.b, 'Complaints', s.c, 'Sent', s.sent);
    if (Date.now() - lastAlert > 6 * 3600e3) { lastAlert = Date.now(); alertAdmin('Sending paused by circuit breaker', `Since ${new Date(s.since).toISOString()}: ${s.sent} sent, ${s.b} bounces, ${s.c} complaints. Check your list quality. Restarting the worker does NOT resume sending: when the cause is fixed, press "Resume sending" on the dashboard (${process.env.SITE_URL}/admin).`); } }
  return s.paused;
}
async function tick() {
  await q(`UPDATE email_queue SET status='queued' WHERE status='sending' AND picked_at<now()-interval '10 minutes'`); // recover crashed jobs
  if (!sesConfigured()) return; // email not connected yet: everything waits in the queue
  if (await paused()) return;
  const qt = await getQuota(); let n = RATE; // never exceed the real SES limits
  if (qt) { n = Math.min(RATE, Math.floor(qt.rate), Math.floor(qt.max - qt.sent)); if (n <= 0) return; }
  // Your own daily number for follow-ups and newsletters, set in admin (imports.js). Emails people just asked for are not limited by it.
  const more = (await sendRoomNow()) > 0;
  // Imported contacts wait until you switch them on in admin, then get at most your daily number.
  const imports = (await importRoomNow()) > 0;
  // Pick the jobs and read each subscriber in one query (instead of one extra query per email)
  const { rows } = await q(`WITH j AS (UPDATE email_queue SET status='sending', picked_at=now() WHERE id IN (SELECT id FROM email_queue WHERE status='queued'
     AND scheduled_at<=now() AND ${imports ? '$2' : "(NOT imp OR kind='comeback') AND NOT $2"}
     AND ($3 OR kind = ANY($4)) ORDER BY (kind = ANY($4)) DESC, scheduled_at LIMIT $1 FOR UPDATE SKIP LOCKED) RETURNING id, kind, subject, html, subscriber_id, step_id, newsletter_id, preheader, scheduled_at, registration_id, order_id)
   SELECT j.*, s.email, s.name, s.country, s.token, s.tz, s.confirmed_at, st.day_offset, st.buyer_subject, st.buyer_body, s.status AS sub_status, s.source AS sub_source, s.created_at AS signed_up, s.audience,
     EXISTS (SELECT 1 FROM email_queue c WHERE c.subscriber_id=j.subscriber_id AND c.kind='confirm' AND (c.status IN ('queued','sending') OR c.sent_at > now()-interval '1 hour')) AS confirm_pending,
     coalesce((SELECT t.skip_tag = ANY(coalesce(s.tags, '{}')) FROM sequence_steps t WHERE t.id=j.step_id AND t.skip_tag <> ''), false) AS bought,
     (j.kind='drip' AND EXISTS (SELECT 1 FROM scorecards sc WHERE sc.owner_id=j.subscriber_id AND sc.leader_name IS NULL)) AS has_scorecard,
     (SELECT max(r.sent_at) FROM email_queue r WHERE r.subscriber_id=j.subscriber_id AND r.kind IN ('welcome','drip','broadcast') AND r.sent_at > now()-interval '1 day') AS last_sent,
     er.email AS r_email, er.name AS r_name, er.country AS r_country, er.token AS r_token, er.emails_off AS r_off,
     EXISTS (SELECT 1 FROM subscribers x WHERE x.email=er.email AND x.status='suppressed') AS r_blocked,
     o.email AS o_email, o.name AS o_name, o.country AS o_country, o.token AS o_token,
     EXISTS (SELECT 1 FROM subscribers x WHERE x.email=o.email AND x.status='suppressed') AS o_blocked
   FROM j LEFT JOIN subscribers s ON s.id=j.subscriber_id LEFT JOIN sequence_steps st ON st.id=j.step_id LEFT JOIN event_registrations er ON er.id=j.registration_id LEFT JOIN orders o ON o.id=j.order_id`, [n, imports, more, PRIORITY]);
  // Someone who already bought gets the buyer version of a sales email when there is one, otherwise it is skipped.
  for (const j of rows) if (j.bought && j.kind === 'drip' && String(j.buyer_body || '').trim()) { j.bought = false; j.subject = j.buyer_subject || j.subject; j.html = j.buyer_body; }
  const hold = new Set();
  // Imported contacts past today's number go back to wait (only reached when they are switched on).
  for (const j of rows) if ((j.sub_source === 'import' && j.kind !== 'comeback' && !takeImport()) || (limited(j.kind) && !takeSend())) { hold.add(j.id); await q(`UPDATE email_queue SET status='queued' WHERE id=$1`, [j.id]); }
  // Follow-ups, reminders and newsletters go out only in daytime where the person lives (sendtime.js). At night they wait until morning.
  const win = sendWindow(), now = new Date();
  for (const j of rows) if (j.kind === 'drip' || j.kind === 'reminder' || j.kind === 'rescue' || j.kind === 'broadcast' || j.kind === 'comeback') {
    const later = nextDaytime(now, zoneFor(j), win, (j.subscriber_id * 7) % 45);
    if (later) { hold.add(j.id); await q(`UPDATE email_queue SET status='queued', scheduled_at=$2 WHERE id=$1`, [j.id, later]); }
  }
  // Space out follow-ups: at most one welcome, follow-up or newsletter per person per day (see spacing.js).
  for (const h of planSpacing(rows.filter(j => !hold.has(j.id) && j.sub_status === 'subscribed' && !j.bought && ['welcome', 'drip', 'broadcast'].includes(j.kind)))) {
    h.ids.forEach(id => hold.add(id));
    await q(`UPDATE email_queue SET status='queued', scheduled_at=scheduled_at+($3::timestamptz-$2::timestamptz)
      WHERE subscriber_id=$1 AND kind='drip' AND scheduled_at>=$2 AND (status='queued' OR id=ANY($4::bigint[]))`, [h.subscriber_id, h.from, h.to, h.ids]);
  }
  await Promise.all(rows.filter(j => !hold.has(j.id)).map(async j => {
    // Reminders go only to people still unconfirmed (and not if the signup is very old, e.g. after a long pause).
    // Everything else goes only to confirmed subscribers.
    // A delayed confirmation email (sending was down when they signed up) goes to anyone still unconfirmed within 30 days,
    // and a reminder waits an hour if a confirmation is still on its way or went out in the last hour (it is never dropped for that).
    const age = Date.now() - new Date(j.signed_up).getTime();
    // Event emails (registration, reminders, replay) go to the person who registered, unless they unsubscribed from them or their address bounced.
    if (j.kind === 'event') { j.sub_status = j.r_email && !j.r_off && !j.r_blocked ? 'subscribed' : 'gone'; Object.assign(j, { email: j.r_email, name: j.r_name, country: j.r_country, token: j.r_token }); }
    // Store emails (receipts, the one cart reminder) go to the buyer, unless their address bounced.
    if (j.kind === 'order') { j.sub_status = j.o_email && !j.o_blocked ? 'subscribed' : 'gone'; Object.assign(j, { email: j.o_email, name: j.o_name, country: j.o_country, token: j.o_token }); }
    const ok = j.kind === 'confirm' ? j.sub_status === 'pending' && age < 30 * 864e5
      : j.kind === 'reminder' ? j.sub_status === 'pending' && age < REMIND.maxAgeDays * 864e5
      : j.kind === 'rescue' ? j.sub_status === 'pending'
      : j.sub_status === 'subscribed';
    // A sales follow-up is skipped for people who already bought that product (its skip tag, set in Admin > Drip sequence).
    // Newsletters always go to buyers too.
    if (ok && j.kind === 'reminder' && j.confirm_pending) return q(`UPDATE email_queue SET status='queued', scheduled_at=now()+interval '1 hour' WHERE id=$1`, [j.id]);
    if (!ok || j.bought) return q(`UPDATE email_queue SET status='skipped' WHERE id=$1`, [j.id]);
    if (j.kind === 'comeback' && (await comebackState()).paused) return q(`UPDATE email_queue SET status='queued', scheduled_at=now()+interval '1 hour' WHERE id=$1`, [j.id]);
    const s = { id: j.kind === 'event' || j.kind === 'order' ? null : j.subscriber_id, email: j.email, name: j.name, country: j.country, token: j.token, audience: j.audience };
    try { const html = merge(placeScorecardNudge(placeShareBox(toHtml(j.html), { kind: j.kind, day: j.day_offset, confirmedAt: j.confirmed_at, worker: j.audience === 'worker' }), { kind: j.kind, day: j.day_offset, worker: j.audience === 'worker', hasScorecard: j.has_scorecard }), s);
      if (['welcome', 'confirm', 'already', 'reminder'].includes(j.kind)) { // the book email goes as a plain note
        const via = ['confirm', 'reminder'].includes(j.kind) && s.id ? confirmVia(s.id) : undefined; await sendPlain(s.email, merge(j.subject, s, true), html, { via });
        if (j.kind === 'confirm' && via) await q('UPDATE subscribers SET confirm_via=coalesce(confirm_via,$2) WHERE id=$1', [s.id, via]).catch(() => {}); }
      else await send(s.email, merge(j.subject, s, true), html, s.token, { nid: j.newsletter_id, pre: j.preheader ? merge(j.preheader, s, true) : '', ...(j.kind === 'comeback' ? { from: comebackFrom(), ...((await comebackState()).inbound ? { replyTo: comebackFrom() } : {}) } : {}) }); await q(`UPDATE email_queue SET status='sent', sent_at=now() WHERE id=$1`, [j.id]); }
    catch (e) {
      // The service is busy or today's allowance is used up: try again in 15 minutes without counting it as a failure,
      // so a confirmation email is never given up on just because of a limit.
      if (/Brevo 402|not enough credit/i.test(e.message) && Date.now() - lastCredit > 6 * 3600e3) { lastCredit = Date.now(); alertAdmin('Brevo is out of email credits', 'Brevo refused to send because your email credits for this month are used up. Your emails are waiting and will go out on their own as soon as you add credits or move to a bigger Brevo plan. Nothing is lost.'); }
      if (busyError(e.message)) return q(`UPDATE email_queue SET status='queued', scheduled_at=now()+interval '15 minutes', error=$2 WHERE id=$1`, [j.id, String(e.message).slice(0, 300)]);
      await q(`UPDATE email_queue SET attempts=attempts+1, status=CASE WHEN attempts+1>=6 THEN 'failed' ELSE 'queued' END, scheduled_at=now()+(attempts+1)*(attempts+1)*interval '10 minutes', error=$2 WHERE id=$1`, [j.id, String(e.message).slice(0, 300)]); }
  }));
}
// One tick at a time: if SES is slow and a tick takes longer than a second, the next one waits instead of
// running alongside it (two at once could send at double your rate limit).
// The thank-you gift line inside share boxes (share.js), kept fresh from Admin > Sharers.
loadReward(q).catch(() => {}); setInterval(() => loadReward(q).catch(() => {}), 120000);
let busy = false;
setInterval(async () => { if (busy) return; busy = true; try { await tick(); } catch (e) { console.error(e); } finally { busy = false; } }, 1000);
console.log('Worker running at', RATE, 'emails/second');
// Every 5 minutes: queue the one reminder for people who have not confirmed (not while sending is paused).
const remind = async () => { try { if (!sesConfigured() || await paused()) return; const n = await queueReminders(); if (n) console.log('Queued', n, 'confirmation reminder(s)'); } catch (e) { console.error('Reminders failed', e.message); } };
setInterval(remind, 300000); setTimeout(remind, 15000);
// Comeback emails to the uploaded list (comeback.js): plans each day's people, checks bounces and complaints.
const comeback = async () => { try { const r = await planComeback(); if (r.planned) console.log('Comeback: planned', r.planned, 'people'); } catch (e) { console.error('Comeback planning failed', e.message); } };
setInterval(comeback, 300000); setTimeout(comeback, 25000);
import('./comeback-start.js').then(m => m.startComeback()).then(r => r && console.log(r), e => console.error('Comeback start failed', e));
import('./comeback-preview2.js').then(m => new Promise(r => setTimeout(r, 30000)).then(() => m.previewAgain())).then(r => r && console.log(r), e => console.error('Preview failed', e));
import('./comeback-preview3.js').then(m => new Promise(r => setTimeout(r, 40000)).then(() => m.previewThree())).then(r => r && console.log(r), e => console.error('Preview 3 failed', e));
import('./comeback-now.js').then(m => m.startNow()).then(r => r && console.log(r), e => console.error('Start now failed', e));
import('./comeback-faster.js').then(m => m.fasterReminders()).then(r => r && console.log(r), e => console.error('Faster reminders failed', e));
const inbound = async () => { try { const r = await (await import('./inbound.js')).setupInbound(); if (r) console.log('Replies setup:', r); } catch (e) { console.error('Replies setup failed', e.message); } }; setInterval(inbound, 300000); setTimeout(inbound, 40000);
// Every 10 minutes: the one "still want your manual?" email for old unconfirmed signups (off unless switched on in admin, capped per day).
const rescue = async () => { try { if (!sesConfigured() || await paused()) return; const n = await queueRescues(); if (n) console.log('Queued', n, 'rescue email(s)'); } catch (e) { console.error('Rescue emails failed', e.message); } };
setInterval(rescue, 600000); setTimeout(rescue, 30000);
// Every 5 minutes: follow-ups and newsletters due soon move to the morning of their day (sendtime.js).
const morning = async () => { try { const n = await moveToMorning(q); if (n) console.log('Moved', n, 'follow-up(s) to the morning'); } catch (e) { console.error('Morning move failed', e.message); } };
setInterval(morning, 300000); setTimeout(morning, 20000);
// Every minute: event reminders (day before, one hour before) and replay emails. These wait in the queue while sending is not connected.
setInterval(async () => { try { const n = await checkOpenOrders(); if (n) console.log('Found', n, 'paid order(s) by asking Paystack'); } catch (e) { console.error('Order check failed', e.message); }
  try { const n = await queueCartReminders(); if (n) console.log('Queued', n, 'cart reminder(s)'); } catch (e) { console.error('Cart reminders failed', e.message); } }, 300000);
setInterval(async () => { try { const n = await queueEventEmails(); if (n) console.log('Queued', n, 'event email(s)'); } catch (e) { console.error('Event emails failed', e.message); } }, 60000);
// Every minute: finish subject tests whose time is up (the winning subject goes to everyone held back).
setInterval(async () => { try { const { decideSubjectTests } = await import('./newsletters.js'); const n = await decideSubjectTests(); if (n) console.log('Decided', n, 'subject test(s)'); } catch (e) { console.error('Subject test failed', e.message); } }, 60000);
setInterval(async () => { // alert if many sends are failing
  try {
    const { rows: [r] } = await q(`SELECT count(*) c FROM email_queue WHERE status='failed' AND picked_at>now()-interval '1 hour'`);
    if (+r.c > 20 && Date.now() - lastFail > 6 * 3600e3) { lastFail = Date.now(); alertAdmin('Many emails are failing', `${r.c} emails failed in the last hour. Check your email service (Brevo, Resend or Amazon SES), its keys and your sending limits.`); }
  } catch (e) { console.error('Failure check failed', e.message); }
}, 600000);
