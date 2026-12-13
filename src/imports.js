// Your control over how many emails go out each day (Admin > Drip sequence, box "How many emails per day").
// 1) Follow-ups, newsletters and other non-urgent emails: at most your number a day, or "send all" (then only your email service's own limit applies).
// 2) Imported contacts (people you uploaded, not people who signed up themselves): NO emails until you switch them on,
//    then at most your number a day, or all. Their emails wait safely in the queue meanwhile.
// Emails new signups just asked for (see PRIORITY) are never held back by either number.
export const IMPORTS = { defaultDaily: 200 };
// Emails someone has just asked for go out straight away, first in line, and never count against your daily number:
// confirmation, welcome (the manual), "you are already with us", the one confirm reminder, store receipts and event emails.
// Your daily number limits the rest: follow-ups, newsletters and the "still want your manual?" email.
export const PRIORITY = ['confirm', 'welcome', 'already', 'reminder', 'order', 'event', 'notice'];
export const limited = kind => !PRIORITY.includes(kind);
// "Slow down" or "limit reached" answers from Resend, Brevo or Amazon: not the email's fault, so try again later.
export const busyError = m => /Resend 429|Brevo 429|Brevo 402|not enough credit|rate limit|too many requests|throttl|quota|maximum sending rate|daily message/i.test(String(m || ''));
export const ALL = 'all';
// A daily setting is a whole number from 1 up, or "all" (no limit of your own).
export const parseDaily = (v, dflt) => String(v).trim().toLowerCase() === ALL ? Infinity : Math.max(1, Math.round(+v || dflt));
export const showDaily = n => n === Infinity ? ALL : String(n);
export const clampImportDaily = n => parseDaily(n, IMPORTS.defaultDaily);
// How many more may go out today.
export const importRoom = (g, sentToday) => g.on ? Math.max(0, g.daily - sentToday) : 0;
export const sendRoom = (daily, sentToday) => Math.max(0, daily - sentToday);

const q = async (...a) => (await import('./db.js')).q(...a); // loaded on first use, so the parts above can be tested without a database
const put = (k, v) => q(`INSERT INTO ad_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=$2, updated_at=now()`, [k, v]);

export async function getImports() {
  const { rows } = await q(`SELECT key, value FROM ad_settings WHERE key IN ('imports_on','imports_daily','send_daily')`);
  const r = Object.fromEntries(rows.map(x => [x.key, x.value]));
  return { on: r.imports_on === '1', daily: clampImportDaily(r.imports_daily ?? IMPORTS.defaultDaily), all: parseDaily(r.send_daily ?? ALL, 100) };
}
// Form fields: all_mode ('all' or 'limit') + all_daily; imports on + imp_mode + imp_daily.
export async function saveImports(v) {
  const all = v.all_mode === 'limit' ? parseDaily(v.all_daily, 100) : Infinity;
  const imp = v.imp_mode === 'limit' ? clampImportDaily(v.imp_daily) : Infinity;
  const was = (await getImports()).on;
  await put('send_daily', showDaily(all)); await put('imports_daily', showDaily(imp)); await put('imports_on', v.on ? '1' : '0');
  if (v.on && !was) await startImportsNow();
  cache.t = 0; // use the new numbers straight away
  return { on: !!v.on, daily: imp, all };
}
// Imported contacts' emails were planned when the file was uploaded. On the day you switch them on, each person's
// waiting emails move so the first one is due now and the gaps between them stay the same (no catch-up rush of old dates).
export async function startImportsNow() {
  const r = await q(`WITH w AS (SELECT e.id, e.scheduled_at - min(e.scheduled_at) OVER (PARTITION BY e.subscriber_id) AS gap
      FROM email_queue e JOIN subscribers s ON s.id=e.subscriber_id WHERE s.source='import' AND e.status='queued')
    UPDATE email_queue e SET scheduled_at = now() + w.gap FROM w WHERE e.id=w.id`);
  return r.rowCount;
}
export async function importStats() {
  const { rows: [r] } = await q(`SELECT
      (SELECT count(*) FROM email_queue e JOIN subscribers s ON s.id=e.subscriber_id WHERE s.source='import' AND e.status='queued') waiting,
      (SELECT count(DISTINCT e.subscriber_id) FROM email_queue e JOIN subscribers s ON s.id=e.subscriber_id WHERE s.source='import' AND e.status='queued') people,
      (SELECT count(*) FROM email_queue e JOIN subscribers s ON s.id=e.subscriber_id WHERE s.source='import' AND e.status='sent' AND e.sent_at > now() - interval '1 day') today,
      (SELECT count(*) FROM email_queue WHERE status='sent' AND sent_at > now() - interval '1 day' AND NOT (kind = ANY($1))) all_today`, [PRIORITY]);
  return { waiting: +r.waiting, people: +r.people, today: +r.today, allToday: +r.all_today };
}
// Checked by the worker, recounted every 30 seconds, and lowered as each email is picked, so a limit is never passed.
let cache = { t: 0, room: 0, sendRoom: 0 };
async function refresh() {
  if (Date.now() - cache.t < 30000) return;
  try { const [g, s] = await Promise.all([getImports(), importStats()]); cache = { t: Date.now(), room: importRoom(g, s.today), sendRoom: sendRoom(g.all, s.allToday) }; }
  catch { cache = { t: Date.now(), room: 0, sendRoom: 0 }; } // if in doubt, send nothing this round
}
export async function importRoomNow() { await refresh(); return cache.room; }
export async function sendRoomNow() { await refresh(); return cache.sendRoom; }
export function takeImport() { if (cache.room > 0) { cache.room--; return true; } return false; }
export function takeSend() { if (cache.sendRoom > 0) { cache.sendRoom--; return true; } return false; }
