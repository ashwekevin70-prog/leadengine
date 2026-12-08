// Calendar awareness, kept light: only the dates that move ad PRICES (big shopping days crowd the auctions), your own dates,
// and patterns from past results. Church holidays are left out on purpose: they do not change how this offer sells.
import { ymd, num, money } from './util.js';

const D = (y, m, d) => new Date(Date.UTC(y, m - 1, d)), plus = (d, n) => new Date(d.getTime() + n * 864e5);
const thanksgiving = y => { const n1 = D(y, 11, 1), first = plus(n1, (4 - n1.getUTCDay() + 7) % 7); return plus(first, 21); };

/** kind: 'opportunity' (ads are cheap, a good time to grow the list), 'caution' (ads are dear for everyone) */
export function seasons(y) {
  const bf = plus(thanksgiving(y), 1);
  return [
    { name: 'Cheap ads after the holidays', start: D(y, 1, 1), end: D(y, 1, 15), kind: 'opportunity', advice: 'Shops cut their ad spend after Christmas, so ads cost less. A good time to push proven ad sets for more leads.' },
    { name: 'Black Friday ad prices', start: plus(bf, -3), end: plus(bf, 3), kind: 'caution', advice: 'Shops crowd the ad auctions and costs rise on Meta and Google worldwide. Leads cost more for a few days. Hold budgets and do not start new tests until it passes.' },
    { name: 'Pre-Christmas ad prices', start: D(y, 12, 10), end: D(y, 12, 24), kind: 'caution', advice: 'Shopping ads push prices up. Leads cost a little more. Judge ads gently and wait to start new tests.' },
    { name: 'Cheap ads after Christmas', start: D(y, 12, 26), end: D(y, 12, 31), kind: 'opportunity', advice: 'Shops stop spending and ad prices drop. A good time to push proven ad sets for more leads.' },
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
