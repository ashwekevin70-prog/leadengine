// Calendar and season awareness: known ministry seasons and holidays, your own dates, and patterns from past results.
// The agent reads what is coming in the next three weeks, so it can prepare or caution before the calendar turns.
import { ymd, addDays, num, money } from './util.js';

// Western Easter Sunday (Anonymous Gregorian algorithm).
export function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(y, month - 1, day));
}
const D = (y, m, d) => new Date(Date.UTC(y, m - 1, d)), plus = (d, n) => new Date(d.getTime() + n * 864e5);
const thanksgiving = y => { const n1 = D(y, 11, 1), first = plus(n1, (4 - n1.getUTCDay() + 7) % 7); return plus(first, 21); };

/** kind: 'opportunity' (good time to be seen), 'caution' (costs rise or pastors are busy), 'info' */
export function seasons(y) {
  const e = easter(y), bf = plus(thanksgiving(y), 1);
  return [
    { name: 'New year planning', start: D(y, 1, 2), end: D(y, 1, 31), kind: 'opportunity', advice: 'Pastors plan the year now. Messages about structure, teams and a fresh start fit well. A good time to raise budgets on proven ad sets.' },
    { name: 'Lent begins', start: plus(e, -46), end: plus(e, -40), kind: 'info', advice: 'Many Churches enter a season of prayer and fasting. Reverent, reflective messages fit.' },
    { name: 'Holy Week and Easter', start: plus(e, -7), end: plus(e, 1), kind: 'caution', advice: 'Pastors are at their busiest and read less. Keep budgets steady, avoid launching new tests, and expect fewer signups. Results return the week after.' },
    { name: 'Pentecost', start: plus(e, 49), end: plus(e, 49), kind: 'info', advice: 'Pentecost Sunday. A natural theme for ministry teams and workers.' },
    { name: 'Mid-year review', start: D(y, 6, 15), end: D(y, 7, 15), kind: 'opportunity', advice: 'Leaders review the first half of the year. Messages about fixing what is not working fit well.' },
    { name: 'Pastor Appreciation Month', start: D(y, 10, 1), end: D(y, 10, 31), kind: 'opportunity', advice: 'Mostly in the USA and Canada. People look for ways to help their pastor; a gentle angle about sharing the load can work.' },
    { name: 'Black Friday and Cyber Monday', start: plus(bf, -3), end: plus(bf, 3), kind: 'caution', advice: 'Shops crowd the ad auctions and costs rise on Meta and Google worldwide. Consider holding budgets and not starting tests until it passes.' },
    { name: 'Year-end planning', start: D(y, 11, 15), end: D(y, 12, 14), kind: 'opportunity', advice: 'Pastors plan next year and set budgets for training. Strong time for the free manual and the paid bundle.' },
    { name: 'Christmas season', start: D(y, 12, 15), end: D(y, 12, 26), kind: 'caution', advice: 'Pastors are busy with services and families, and ad costs are high. Expect fewer, dearer results. Do not judge ads harshly in these days.' },
    { name: 'Between Christmas and New Year', start: D(y, 12, 27), end: D(y, 12, 31), kind: 'opportunity', advice: 'Quiet days when many leaders reflect and plan. Costs drop after Christmas.' },
  ];
}
// Owner's own dates, one per line: "2027-03-10 | Pastors conference in Lagos | note" or "2027-03-10 to 2027-03-12 | name | note".
export function parseCustom(text) {
  return String(text || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const [when, name = '', note = ''] = l.split('|').map(s => s.trim()), m = /^(\d{4}-\d{2}-\d{2})(?:\s*(?:to|-)\s*(\d{4}-\d{2}-\d{2}))?$/.exec(when || '');
    if (!m || !name) return null; const start = new Date(m[1] + 'T00:00:00Z'), end = new Date((m[2] || m[1]) + 'T00:00:00Z');
    return isNaN(start) || isNaN(end) ? null : { name, start, end, kind: /caution|avoid|busy|hold/i.test(note) ? 'caution' : 'opportunity', advice: note || 'Your own date.', custom: true };
  }).filter(Boolean);
}
// Seasons that are happening now or start within `days` days.
export function upcoming(now = new Date(), custom = '', days = 21) {
  const y = now.getUTCFullYear(), today = new Date(Date.UTC(y, now.getUTCMonth(), now.getUTCDate())), until = plus(today, days);
  return [...seasons(y), ...seasons(y + 1), ...parseCustom(custom)].filter(s => s.end >= today && s.start <= until)
    .map(s => ({ ...s, now: s.start <= today, inDays: Math.max(0, Math.round((s.start - today) / 864e5)) })).sort((a, b) => a.start - b.start);
}
export const seasonLine = s => `${s.name} (${s.now ? 'now' : `in ${s.inDays} day${s.inDays === 1 ? '' : 's'}`}, ${ymd(s.start, 'UTC')}${+s.end !== +s.start ? ' to ' + ymd(s.end, 'UTC') : ''}): ${s.advice}`;

// Weekday patterns from past results: is one day clearly cheaper or dearer than the others? rows = [{ dow: 0-6, spend, confirmed }]
const DAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
export function weekdayPattern(rows, minConfirmed = 60) {
  const tot = rows.reduce((t, r) => ({ spend: t.spend + num(r.spend), confirmed: t.confirmed + num(r.confirmed) }), { spend: 0, confirmed: 0 });
  if (tot.confirmed < minConfirmed || !tot.spend) return [];
  const avg = tot.spend / tot.confirmed;
  return rows.filter(r => num(r.confirmed) >= 8).map(r => ({ day: DAYS[r.dow], cpl: num(r.spend) / num(r.confirmed), avg }))
    .filter(r => r.cpl <= avg * 0.75 || r.cpl >= avg * 1.33).map(r => ({ ...r, text: `${r.day} are ${r.cpl < r.avg ? 'cheaper' : 'dearer'} than other days: ${money(r.cpl)} per confirmed against ${money(r.avg)} on average.` }));
}
export function calendarText(list, pattern = []) {
  return [list.length ? 'Calendar, now and the next 3 weeks:\n' + list.map(s => '- ' + seasonLine(s)).join('\n') : '', pattern.length ? 'Weekday pattern (last 90 days):\n' + pattern.map(p => '- ' + p.text).join('\n') : ''].filter(Boolean).join('\n\n');
}
// While a caution season is on, cost-based pauses and budget cuts are judged more gently (costs are high for everyone).
export const cautionNow = (now, custom) => upcoming(now, custom, 0).some(s => s.now && s.kind === 'caution');
