// A short report to the owner every night at 12 midnight (their time zone): new leads that day and what the ads spent.
// By email always (to the ads report address, else REPLY_TO). Also by WhatsApp through CallMeBot once CALLMEBOT_PHONE and CALLMEBOT_KEY are in .env.
// Goes to the owner only, never to a lead. Test it any time: docker compose exec ads node src/whatsapp-report.js test
import { q } from './db.js';
import { getSettings, setSetting } from './ads/settings.js';
import { ymd, hourIn, addDays, TZ } from './ads/util.js';
import * as meta from './ads/meta.js';
import { emailAdmin, esc } from './mail.js';

const E = () => process.env;
export const configured = () => !!(E().CALLMEBOT_PHONE && E().CALLMEBOT_KEY);
const n = v => Number(v) || 0;
const fmt = (amount, cur) => { try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur || 'USD', maximumFractionDigits: 2 }).format(amount); } catch { return (cur ? cur + ' ' : '') + amount.toFixed(2); } };
const label = day => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(day + 'T12:00:00Z'));

/** The message text. r = { day, leads, pastors, workers, confirmed, fromAds, spend, currency, google, googleCurrency, spendError, sofar } */
export function reportText(r) {
  const lines = [`*Lead Engine${r.sofar ? ' (so far today)' : ''}, ${label(r.day)}*`, '',
    `New leads: *${r.leads}*`, `Pastors ${r.pastors}, Church Workers ${r.workers}`, `Confirmed so far: ${r.confirmed}`];
  if (r.spendError) lines.push('', `Ad spend: could not be read from Meta (${r.spendError})`);
  else {
    lines.push('', `Ad spend: *${fmt(r.spend, r.currency)}*`);
    if (r.google > 0) lines.push(`Google: ${fmt(r.google, r.googleCurrency || r.currency)}`);
    if (r.spend > 0) lines.push(`Cost per lead from ads: ${r.fromAds ? fmt(r.spend / r.fromAds, r.currency) + ` (${r.fromAds} from ads)` : 'no leads from ads yet'}`);
  }
  return lines.join('\n');
}

/** Gathers the numbers for one day (YYYY-MM-DD in your time zone). Imported contacts are not counted as leads. */
export async function gather(day) {
  const { rows: [c] } = await q(`SELECT count(*) leads, count(*) FILTER (WHERE coalesce(audience,'pastor')='pastor') pastors, count(*) FILTER (WHERE audience='worker') workers,
      count(confirmed_at) confirmed, count(*) FILTER (WHERE utm_campaign IS NOT NULL OR source='leadform') from_ads
    FROM subscribers WHERE source <> 'import' AND created_at >= ($1::date)::timestamp AT TIME ZONE $2 AND created_at < ($1::date + 1)::timestamp AT TIME ZONE $2`, [day, TZ()]);
  const r = { day, leads: n(c.leads), pastors: n(c.pastors), workers: n(c.workers), confirmed: n(c.confirmed), fromAds: n(c.from_ads), spend: 0, currency: '', google: 0 };
  if (meta.configured()) {
    try { const m = await meta.daySpend(day); r.spend = m.spend; r.currency = m.currency; }
    catch (e) { // fall back to the last numbers the ads agent saved
      const { rows: [x] } = await q(`SELECT sum(spend) s FROM ad_metrics WHERE platform='meta' AND dim='ad' AND day=$1`, [day]);
      if (x?.s != null) r.spend = n(x.s); else r.spendError = String(e.message).slice(0, 80);
    }
  }
  else r.spendError = 'Meta ads are not connected';
  const { rows: [g] } = await q(`SELECT sum(spend) s FROM ad_metrics WHERE platform='google' AND dim='ad' AND day=$1`, [day]).catch(() => ({ rows: [{}] }));
  r.google = n(g?.s);
  return r;
}

export async function sendWhatsApp(text) {
  const u = new URL('https://api.callmebot.com/whatsapp.php');
  u.searchParams.set('phone', String(E().CALLMEBOT_PHONE).replace(/[^\d+]/g, '')); u.searchParams.set('text', text); u.searchParams.set('apikey', E().CALLMEBOT_KEY);
  const r = await fetch(u, { signal: AbortSignal.timeout(30000) }), body = await r.text();
  if (!r.ok || /error|invalid|not (been )?activated/i.test(body.replace(/<[^>]+>/g, ' ').slice(0, 2000))) throw new Error(`CallMeBot said: ${body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160)}`);
  return true;
}

export const subjectFor = r => `Leads ${label(r.day)}: ${r.leads}${r.spendError ? '' : `, spent ${fmt(r.spend, r.currency)}`}`;
export const htmlFor = text => '<div style="font:16px/1.6 Arial,sans-serif;color:#1b2430">' + text.split('\n').map(l => l ? esc(l).replace(/\*([^*]+)\*/g, '<b>$1</b>') : '').join('<br>') + '</div>';
export async function sendEmail(r, to) { let t = reportText(r);
  try { const { leadInsights, insightLines } = await import('./lead-insights.js'); t += insightLines(await leadInsights(3), r.day).join('\n'); } catch (e) { console.error('insights', e.message); } await emailAdmin(subjectFor(r), htmlFor(t), t.replace(/\*/g, ''), to || undefined); }

/** Called every minute by the ads worker. Sends once, between 12:00 and 12:59 midnight, for the day that just ended.
 *  Each way (email, WhatsApp) is tracked on its own and tried again every 10 minutes if it fails. */
export async function tick(now = new Date()) {
  if (hourIn(now) !== 0) return false;
  const day = ymd(addDays(now, -1)), st = await getSettings(); let r = null, sent = false;
  const ways = [['mail', true, x => sendEmail(x, st.report_to)], ['wa', configured(), x => sendWhatsApp(reportText(x))]];
  for (const [k, on, send] of ways) {
    if (!on || st[k + '_report_day'] === day || Date.now() < n(st[k + '_retry_at'])) continue;
    try {
      r ||= await gather(day); await send(r);
      await setSetting(k + '_report_day', day); await setSetting(k + '_report_error', ''); console.log(`Nightly report (${k}) sent for`, day); sent = true;
    } catch (e) {
      await setSetting(k + '_retry_at', String(Date.now() + 10 * 60e3)); await setSetting(k + '_report_error', String(e.message).slice(0, 300));
      console.error(`Nightly report (${k}) failed:`, e.message);
    }
  }
  return sent;
}

if (process.argv[1]?.endsWith('whatsapp-report.js') && process.argv[2] === 'test') { // send today's numbers so far, right now
  const { pool } = await import('./db.js');
  const r = await gather(ymd(new Date())); r.sofar = true; console.log(reportText(r) + '\n');
  try { await sendEmail(r, (await getSettings()).report_to); console.log('Email sent. Check your inbox.'); } catch (e) { console.error('Email not sent:', e.message); process.exitCode = 1; }
  if (configured()) try { await sendWhatsApp(reportText(r)); console.log('WhatsApp sent.'); } catch (e) { console.error('WhatsApp not sent:', e.message); process.exitCode = 1; }
  await pool.end?.();
}
