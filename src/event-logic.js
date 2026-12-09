// Pure helpers for conferences and seminars (no database), so they are easy to test.
export const KINDS = {
  broadcast: 'Live seminar: speakers on video, pastors watch and chat',
  meeting: 'Meeting room: everyone can use camera and mic (best up to about 100 people)',
  prerecorded: 'Pre-recorded video, played as if live, with live chat',
};
export const DOORS_MIN = 15; // the room opens this many minutes before the start
export const OVERRUN_MIN = 60; // a live session may run this much longer than planned before it counts as ended

export const slugify = t => String(t || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'event';

// 'upcoming' | 'open' (doors open, not started) | 'live' | 'ended'
export function phase(ev, now = Date.now()) {
  const start = new Date(ev.starts_at).getTime(), len = (+ev.duration_min || 60) * 60e3;
  const end = start + len + (ev.kind === 'prerecorded' ? 0 : OVERRUN_MIN * 60e3);
  if (now < start - DOORS_MIN * 60e3) return 'upcoming';
  if (now < start) return 'open';
  if (now < end) return 'live';
  return 'ended';
}
// Where everyone should be in a pre-recorded video right now, in seconds (null before the start).
export const simOffset = (ev, now = Date.now()) => { const s = (now - new Date(ev.starts_at).getTime()) / 1000; return s < 0 ? null : s; };

export const fmtTime = (d, tz = 'Africa/Lagos') => {
  let zone = tz; try { new Intl.DateTimeFormat('en', { timeZone: zone }); } catch { zone = 'Africa/Lagos'; }
  const t = new Date(d).toLocaleString('en-GB', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
  return `${t.replace(' at ', ', ')} (${zone.replace(/_/g, ' ')} time)`;
};

const icsDate = d => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsText = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
export function ics(ev, url, now = new Date()) {
  const start = new Date(ev.starts_at), end = new Date(start.getTime() + (+ev.duration_min || 60) * 60e3);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//The School of the Local Church//Events//EN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:event-${ev.id}@${new URL(url).host}`, `DTSTAMP:${icsDate(now)}`, `DTSTART:${icsDate(start)}`, `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsText(ev.title)}`, `DESCRIPTION:${icsText('Join here: ' + url)}`, `URL:${url}`, `LOCATION:${icsText(url)}`,
    'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(ev.title)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}

// What a person may do in the video room. Hosts speak and manage; in a meeting everyone may speak;
// in a seminar pastors watch (the host can let one speak for a question).
export function grantsFor(role, kind, room) {
  const host = role === 'host';
  return { room, roomJoin: true, canSubscribe: true, canPublish: host || kind === 'meeting', canPublishData: true, roomAdmin: host, roomRecord: host, hidden: false };
}
export const identityFor = (role, id) => (role === 'host' ? 'host-' : 'reg-') + id;

// Emails (plain text in Kevin's voice; {{FirstName}} is filled in when sent)
const SIG = 'Blessings,\nKevin Ashwe\nThe School of the Local Church';
const kindLine = ev => ev.kind === 'meeting' ? 'You can join with your camera and microphone, or just watch and listen.'
  : 'You can watch on your phone or computer, and send your questions in the chat.';
export const emailConfirm = (ev, link, when) => ({
  subject: `You are registered: ${ev.title}`,
  body: `Beloved {{FirstName}},\n\nThank you for registering for ${ev.title}.\n\nWhen: ${when}\n\nYour personal link to join:\n${link}\n\nPlease keep this email. The link is only for you, so we know you are there. ${kindLine(ev)}\n\nThe room opens ${DOORS_MIN} minutes before the start. I will send you a reminder the day before and one hour before.\n\nI look forward to seeing you.\n\n${SIG}`,
});
export const emailReminder = (ev, link, when, which) => ({
  subject: which === '1h' ? `Starting in one hour: ${ev.title}` : `Tomorrow: ${ev.title}`,
  body: which === '1h'
    ? `Beloved {{FirstName}},\n\n${ev.title} starts in one hour.\n\nWhen: ${when}\n\nJoin here:\n${link}\n\nThe room opens ${DOORS_MIN} minutes early. Find a quiet place, and bring your notebook.\n\nSee you soon.\n\n${SIG}`
    : `Beloved {{FirstName}},\n\nThis is a reminder that ${ev.title} is tomorrow.\n\nWhen: ${when}\n\nYour personal link to join:\n${link}\n\nIf you can, invite one of your leaders to watch with you.\n\n${SIG}`,
});
export const emailReplay = (ev, link) => ({
  subject: `The replay is ready: ${ev.title}`,
  body: `Beloved {{FirstName}},\n\nThank you for registering for ${ev.title}.\n\nIf you missed it, or want to watch it again with your leaders, the replay is ready:\n${link}\n\nTake notes, and choose one thing to put in place in your Church this month.\n\n${SIG}`,
});

// "2026-12-20T19:00" typed in the admin, meant in zone tz, to a real moment in time (and back, for the edit form).
const partsIn = (ms, tz) => Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
  .formatToParts(new Date(ms)).filter(p => p.type !== 'literal').map(p => [p.type, +p.value]));
export function zonedToUtc(s, tz = 'Africa/Lagos') {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(s || '')); if (!m) return null;
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { tz = 'Africa/Lagos'; }
  const want = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]); let t = want;
  for (let i = 0; i < 3; i++) { const p = partsIn(t, tz); t += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); }
  return new Date(t);
}
export function localInput(d, tz = 'Africa/Lagos') {
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { tz = 'Africa/Lagos'; }
  const p = partsIn(new Date(d).getTime(), tz), z = n => String(n).padStart(2, '0');
  return `${p.year}-${z(p.month)}-${z(p.day)}T${z(p.hour)}:${z(p.minute)}`;
}
