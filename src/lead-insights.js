// How new leads behave between the form and the book: when they confirm (before or after each reminder), how long it takes,
// which inboxes and phones confirm best, what goes wrong on the form, and spend per confirmed lead per day.
// Counts only: no email address leaves this file. Used by the view-only report and the nightly summary email.
import { q } from './db.js';

const TZ = () => process.env.TIMEZONE || 'Africa/Lagos';
// When sending moved from Brevo to Amazon SES (Dec 16, about 8:15 PM Lagos).
export const SES_SWITCH = process.env.SES_SWITCH_AT || '2026-12-16T19:15:00Z';
const num = v => (v == null ? null : Math.round(+v * 10) / 10);

// New leads from the signup page in the last `days` days (uploaded leads and people who were adopted from them are left out).
const BASE = `FROM subscribers s WHERE s.source='landing' AND s.adopted_at IS NULL AND s.created_at > now() - make_interval(days => $1::int) AND s.suppressed_reason IS DISTINCT FROM 'replaced by corrected address'`;
const MIN = `greatest(0, extract(epoch FROM (s.confirmed_at - s.created_at))/60)`;
const STAGE = `CASE WHEN s.confirmed_at IS NULL THEN 'waiting'
  WHEN s.reminded_at IS NULL OR s.confirmed_at < s.reminded_at THEN 'before_reminder'
  WHEN s.reminded2_at IS NULL OR s.confirmed_at < s.reminded2_at THEN 'after_3h_reminder' ELSE 'after_20h_reminder' END`;
export const INBOX = `CASE WHEN split_part(lower(s.email),'@',2) IN ('gmail.com','googlemail.com') THEN 'Gmail'
  WHEN split_part(lower(s.email),'@',2) LIKE 'yahoo.%' OR split_part(lower(s.email),'@',2) LIKE 'ymail.%' THEN 'Yahoo'
  WHEN split_part(lower(s.email),'@',2) ~ '^(outlook|hotmail|live|msn)\\.' THEN 'Outlook or Hotmail'
  WHEN split_part(lower(s.email),'@',2) IN ('icloud.com','me.com','mac.com') THEN 'iCloud' ELSE 'Other (Church, work, school)' END`;
export const APP = `CASE WHEN s.user_agent ~* 'Instagram' THEN 'Inside Instagram' WHEN s.user_agent ~* 'FBAN|FBAV|FB_IAB|FB4A|FBIOS' THEN 'Inside Facebook'
  WHEN s.user_agent IS NULL OR s.user_agent = '' THEN 'Unknown' ELSE 'Normal browser' END`;
export const PHONE = `CASE WHEN s.user_agent ~* 'iPhone|iPad' THEN 'iPhone' WHEN s.user_agent ~* 'Android' THEN 'Android'
  WHEN s.user_agent IS NULL OR s.user_agent = '' THEN 'Unknown' ELSE 'Computer or other' END`;
// Signups at least 24 hours old: fair to compare, everyone has had both reminders' chance.
const GROUP = expr => `SELECT ${expr} k, count(*)::int signups, count(*) FILTER (WHERE s.created_at < now() - interval '24 hours')::int settled,
  count(*) FILTER (WHERE s.created_at < now() - interval '24 hours' AND s.confirmed_at IS NOT NULL)::int settled_confirmed,
  count(s.confirmed_at)::int confirmed, percentile_cont(0.5) WITHIN GROUP (ORDER BY ${MIN}) FILTER (WHERE s.confirmed_at IS NOT NULL) median_min ${BASE} GROUP BY 1 ORDER BY 2 DESC`;
const rate = r => ({ ...r, median_min: num(r.median_min), confirm_rate: r.settled ? Math.round(100 * r.settled_confirmed / r.settled) : null });

export async function leadInsights(days = 7) {
  const tz = TZ(), d = [days];
  const daily = (await q(`SELECT to_char(s.created_at AT TIME ZONE $2,'YYYY-MM-DD') on_day, count(*)::int signups, count(s.confirmed_at)::int confirmed,
      count(*) FILTER (WHERE ${STAGE}='before_reminder')::int before_reminder, count(*) FILTER (WHERE ${STAGE}='after_3h_reminder')::int after_3h_reminder,
      count(*) FILTER (WHERE ${STAGE}='after_20h_reminder')::int after_20h_reminder, count(*) FILTER (WHERE s.confirmed_at IS NULL)::int not_yet,
      count(s.reminded_at)::int got_3h_reminder, count(s.reminded2_at)::int got_20h_reminder,
      count(*) FILTER (WHERE s.confirmed_at IS NOT NULL AND ${MIN} <= 60)::int within_1h, count(s.downloaded_at)::int downloaded_book,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY ${MIN}) FILTER (WHERE s.confirmed_at IS NOT NULL) median_min
    ${BASE} GROUP BY 1 ORDER BY 1 DESC`, [days, tz])).rows.map(r => ({ ...r, median_min: num(r.median_min), confirm_rate: r.signups ? Math.round(100 * r.confirmed / r.signups) : 0 }));
  // Reminders: of the people each reminder went to, how many confirmed after it.
  const reminders = (await q(`SELECT count(s.reminded_at)::int got_3h, count(*) FILTER (WHERE s.confirmed_at >= s.reminded_at)::int confirmed_after_3h,
      count(s.reminded2_at)::int got_20h, count(*) FILTER (WHERE s.confirmed_at >= s.reminded2_at)::int confirmed_after_20h ${BASE}`, d)).rows[0];
  reminders.rate_3h = reminders.got_3h ? Math.round(100 * reminders.confirmed_after_3h / reminders.got_3h) : null;
  reminders.rate_20h = reminders.got_20h ? Math.round(100 * reminders.confirmed_after_20h / reminders.got_20h) : null;
  const timing = (await q(`SELECT count(*)::int confirmed, percentile_cont(0.5) WITHIN GROUP (ORDER BY ${MIN}) median_min,
      percentile_cont(0.25) WITHIN GROUP (ORDER BY ${MIN}) quarter_within_min, percentile_cont(0.75) WITHIN GROUP (ORDER BY ${MIN}) three_quarters_within_min,
      count(*) FILTER (WHERE ${MIN} <= 5)::int under_5_min, count(*) FILTER (WHERE ${MIN} > 5 AND ${MIN} <= 30)::int min_5_to_30,
      count(*) FILTER (WHERE ${MIN} > 30 AND ${MIN} <= 180)::int min_30_to_3h, count(*) FILTER (WHERE ${MIN} > 180 AND ${MIN} <= 1200)::int h3_to_20h,
      count(*) FILTER (WHERE ${MIN} > 1200)::int over_20h ${BASE} AND s.confirmed_at IS NOT NULL`, d)).rows[0];
  for (const k of ['median_min', 'quarter_within_min', 'three_quarters_within_min']) timing[k] = num(timing[k]);
  const book = (await q(`SELECT count(s.confirmed_at)::int confirmed, count(s.downloaded_at)::int downloaded,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM (s.downloaded_at - s.confirmed_at))/60) FILTER (WHERE s.downloaded_at >= s.confirmed_at) median_min_after_confirm ${BASE}`, d)).rows[0];
  book.median_min_after_confirm = num(book.median_min_after_confirm);
  const by_inbox = (await q(GROUP(INBOX), d)).rows.map(rate);
  const by_app = (await q(GROUP(APP), d)).rows.map(rate);
  const by_phone = (await q(GROUP(PHONE), d)).rows.map(rate);
  const by_role = (await q(GROUP(`coalesce(s.role,'not given')`), d)).rows.map(rate);
  const by_signup_time = (await q(GROUP(`CASE WHEN extract(hour FROM s.created_at AT TIME ZONE '${tz.replace(/'/g, '')}') < 6 THEN '1 Night (midnight to 6 AM)'
      WHEN extract(hour FROM s.created_at AT TIME ZONE '${tz.replace(/'/g, '')}') < 12 THEN '2 Morning (6 AM to noon)' WHEN extract(hour FROM s.created_at AT TIME ZONE '${tz.replace(/'/g, '')}') < 18 THEN '3 Afternoon (noon to 6 PM)'
      ELSE '4 Evening (6 PM to midnight)' END`), d)).rows.map(rate).sort((a, b) => a.k.localeCompare(b.k)).map(r => ({ ...r, k: r.k.slice(2) }));
  const by_sender = (await q(GROUP(`CASE WHEN s.confirm_via='brevo' THEN 'Brevo (fair split)' WHEN s.confirm_via='ses' THEN 'Amazon SES (fair split)' WHEN s.created_at < '${SES_SWITCH.replace(/'/g, '')}'::timestamptz THEN 'Brevo (before Dec 16)' ELSE 'Amazon SES (before split)' END`), d)).rows.map(rate);
  // Sender name changed to "The School of the Local Church" on Dec 20 (08:45 UTC). Confirmed within 1 hour is fair even for new signups.
  const NAME_AT = process.env.FROM_NAME_CHANGED_AT || '2026-12-20T08:45:00Z';
  const W1 = `count(*) FILTER (WHERE s.confirmed_at IS NOT NULL AND ${MIN} <= 60)::int within_1h, count(*) FILTER (WHERE s.created_at < now() - interval '1 hour')::int hour_old`;
  const by_name = (await q(`SELECT CASE WHEN s.created_at < '${NAME_AT.replace(/'/g, '')}'::timestamptz THEN 'Kevin Ashwe (The School of the Local Church)' ELSE 'The School of the Local Church' END k,
      count(*)::int signups, ${W1} ${BASE} AND s.created_at > now() - interval '4 days' GROUP BY 1 ORDER BY 1`, d)).rows;
  const by_block = (await q(`SELECT to_char(date_trunc('hour', s.created_at AT TIME ZONE $2) - make_interval(hours => (extract(hour FROM s.created_at AT TIME ZONE $2)::int % 6)), 'Dy DD Mon HH24:00') k,
      count(*)::int signups, ${W1} ${BASE} AND s.created_at > now() - interval '4 days' GROUP BY date_trunc('hour', s.created_at AT TIME ZONE $2) - make_interval(hours => (extract(hour FROM s.created_at AT TIME ZONE $2)::int % 6)) ORDER BY 1 DESC`, [days, tz])).rows;
  // Uploaded leads who asked for the book themselves: are their welcome letter and follow-ups going out on time?
  const uploaded_followups = (await q(`SELECT count(DISTINCT s.id)::int people,
      count(*) FILTER (WHERE e.kind='welcome' AND e.status='sent')::int welcome_sent,
      count(*) FILTER (WHERE e.kind='drip' AND e.status='sent')::int followups_sent,
      count(*) FILTER (WHERE e.kind='drip' AND e.status='queued' AND e.scheduled_at <= now() - interval '30 minutes')::int overdue,
      count(*) FILTER (WHERE e.status='failed')::int failed,
      count(*) FILTER (WHERE e.kind='drip' AND e.status='queued' AND e.scheduled_at > now())::int still_to_come,
      count(DISTINCT s.id) FILTER (WHERE e.kind='drip' AND e.status='sent')::int people_with_a_followup,
      max(e.sent_at) FILTER (WHERE e.kind='drip') last_followup_at
    FROM subscribers s LEFT JOIN email_queue e ON e.subscriber_id=s.id AND coalesce(e.sent_at, e.scheduled_at) >= s.adopted_at - interval '1 minute' WHERE s.adopted_at IS NOT NULL AND s.status='subscribed'`)).rows[0];
  const form = (await q(`SELECT outcome, count(*)::int n FROM signup_log WHERE at > now() - make_interval(days => $1::int) GROUP BY 1 ORDER BY 2 DESC`, d)).rows;
  const form_messages = (await q(`SELECT regexp_replace(detail, '[^\\s]+@[^\\s]+', '[email]', 'g') message, count(*)::int n FROM signup_log
      WHERE outcome='form message' AND at > now() - make_interval(days => $1::int) GROUP BY 1 ORDER BY 2 DESC LIMIT 8`, d)).rows;
  const lost = (await q(`SELECT count(*) FILTER (WHERE s.suppressed_reason ILIKE '%bounce%')::int bounced, count(*) FILTER (WHERE s.suppressed_reason ILIKE '%complaint%')::int marked_spam,
      count(s.unsubscribed_at)::int unsubscribed ${BASE}`, d)).rows[0];
  const clicks = (await q(`SELECT count(DISTINCT c.subscriber_id)::int people, count(*)::int clicks FROM clicks c JOIN subscribers s ON s.id=c.subscriber_id
      WHERE c.at > now() - make_interval(days => $1::int) AND s.source='landing'`, d)).rows[0];
  const spend = (await q(`SELECT day::text on_day, round(sum(spend))::int spend FROM ad_metrics WHERE platform='meta' AND dim='ad' AND day > current_date - $1::int GROUP BY 1 ORDER BY 1 DESC`, d).catch(() => ({ rows: [] }))).rows;
  for (const r of daily) { const sp = spend.find(x => x.on_day === r.on_day); r.spend = sp ? sp.spend : null; r.cost_per_confirmed = sp && r.confirmed ? Math.round(sp.spend / r.confirmed) : null; }
  // The check-your-email page: how many people did each thing there, and how many of them confirmed.
  const page = (await q(`SELECT t.what, count(DISTINCT t.subscriber_id)::int people, count(DISTINCT t.subscriber_id) FILTER (WHERE s.confirmed_at IS NOT NULL)::int confirmed
      FROM page_taps t JOIN subscribers s ON s.id=t.subscriber_id WHERE t.at > now() - make_interval(days => $1::int) GROUP BY 1 ORDER BY 2 DESC`, d).catch(() => ({ rows: [] }))).rows;
  const fixed = (await q(`SELECT count(*)::int n FROM signup_log WHERE outcome LIKE 'email fixed%' AND at > now() - make_interval(days => $1::int)`, d)).rows[0].n;
  return { days, daily, reminders, timing, book, by_inbox, by_app, by_phone, by_role, by_signup_time, by_sender, by_name, by_block, uploaded_followups, form, form_messages, lost, check_email_page: { taps: page, emails_fixed: fixed }, follow_up_clicks: clicks,
    not_measurable: 'Which tab (Primary, Promotions, Spam) an email lands in and who opens it cannot be seen: Gmail does not tell senders, and open tracking is off on purpose because it pushes mail out of Primary. Confirming within 1 hour is the best sign the email was easy to find.' };
}

const mins = m => (m == null ? '-' : m < 60 ? `${Math.round(m)} min` : m < 1440 ? `${Math.round(m / 6) / 10} h` : `${Math.round(m / 144) / 10} days`);
export { mins };
export const TAP_NAMES = { seen: 'Saw the page', seen_already: 'Saw the page (already confirmed before)', open_app_android: 'Tapped Open Gmail (Android app)', open_app_iphone: 'Tapped Open Gmail (iPhone app)',
  open_web: 'Tapped Open Gmail (web)', open_web_fallback: 'iPhone had no mail app, sent to the web', resend: 'Tapped Send the email again', help_email: 'Tapped the help email address',
  fix_open: 'Tapped Wrong email? Fix it', fix_send: 'Sent a corrected address' };

// A few plain lines for the nightly email: yesterday's confirmations by stage, and the speed.
export function insightLines(L, day) {
  const y = L.daily.find(r => r.on_day === day); if (!y) return [];
  return ['', '*How they confirmed*', `Before any reminder: ${y.before_reminder}`, `After the 3-hour reminder: ${y.after_3h_reminder}`, `After the 20-hour reminder: ${y.after_20h_reminder}`,
    `Not yet: ${y.not_yet} (reminders still coming for late signups)`, `Half confirmed within ${mins(y.median_min)}. ${y.within_1h} within an hour.`,
    `Downloaded the book: ${y.downloaded_book}`, ...(y.cost_per_confirmed ? [`Cost per confirmed: ₦${y.cost_per_confirmed.toLocaleString('en-US')}`] : [])];
}

// The leads table at the top of the report: Today, Yesterday, last 7 and 30 days (Lagos days), by where people came from.
// "Confirmed" counts people who signed up in that period and have confirmed. Uploaded leads count only once they asked themselves.
export async function leadsTable() {
  const tz = TZ(), day = `(coalesce(s.adopted_at, s.created_at) AT TIME ZONE '${tz.replace(/'/g, '')}')::date`, today = `(now() AT TIME ZONE '${tz.replace(/'/g, '')}')::date`;
  const src = `CASE WHEN s.adopted_at IS NOT NULL THEN 'uploaded' WHEN s.source='leadform' THEN 'forms' ELSE 'landing' END`;
  const P = { today: `${day} = ${today}`, yesterday: `${day} = ${today} - 1`, d7: `${day} > ${today} - 7`, d30: `${day} > ${today} - 30` };
  const cols = Object.entries(P).map(([k, w]) => `count(*) FILTER (WHERE ${w})::int ${k}, count(s.confirmed_at) FILTER (WHERE ${w})::int ${k}_c,
    count(s.confirmed_at) FILTER (WHERE ${w} AND coalesce(s.audience,'pastor')='pastor')::int ${k}_p, count(s.confirmed_at) FILTER (WHERE ${w} AND s.audience='worker')::int ${k}_w`).join(',');
  const rows = (await q(`SELECT ${src} k, ${cols} FROM subscribers s WHERE (s.source IN ('landing','leadform') OR s.adopted_at IS NOT NULL)
    AND coalesce(s.adopted_at, s.created_at) > now() - interval '31 days' AND s.suppressed_reason IS DISTINCT FROM 'replaced by corrected address' GROUP BY 1`)).rows;
  const sp = (await q(`SELECT ${Object.entries({ today: `day = ${today}`, yesterday: `day = ${today} - 1`, d7: `day > ${today} - 7`, d30: `day > ${today} - 30` }).map(([k, w]) => `round(coalesce(sum(spend) FILTER (WHERE ${w}),0))::int ${k}`).join(',')}
    FROM ad_metrics WHERE platform='meta' AND dim='ad' AND day > ${today} - 31`).catch(() => ({ rows: [{}] }))).rows[0] || {};
  const out = {};
  for (const k of Object.keys(P)) {
    const by = x => rows.find(r => r.k === x) || {}, sum = f => rows.reduce((a, r) => a + (r[f] || 0), 0);
    const all = sum(k), conf = sum(k + '_c');
    out[k] = { landing: by('landing')[k] || 0, forms: by('forms')[k] || 0, uploaded: by('uploaded')[k] || 0, everyone: all,
      landing_c: by('landing')[k + '_c'] || 0, forms_c: by('forms')[k + '_c'] || 0, uploaded_c: by('uploaded')[k + '_c'] || 0, everyone_c: conf,
      rate: all ? Math.round(100 * conf / all) : null, pastors_c: sum(k + '_p'), workers_c: sum(k + '_w'),
      spend: sp[k] ?? null, per_confirmed: sp[k] && conf ? Math.round(sp[k] / conf) : null };
  }
  return out;
}
