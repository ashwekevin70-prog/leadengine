// Follow-ups go out only in daytime for the person receiving them (default 7am to 8pm their time).
// Their time zone comes from their browser when they sign up on the landing page. For anyone without it
// (Meta lead forms, imports, older signups) it is worked out from their country, then TIMEZONE in .env.
const ZONES = { NG: 'Africa/Lagos', GH: 'Africa/Accra', KE: 'Africa/Nairobi', ZA: 'Africa/Johannesburg', UG: 'Africa/Kampala', TZ: 'Africa/Dar_es_Salaam',
  RW: 'Africa/Kigali', ZM: 'Africa/Lusaka', ZW: 'Africa/Harare', MW: 'Africa/Blantyre', BW: 'Africa/Gaborone', NA: 'Africa/Windhoek', ET: 'Africa/Addis_Ababa',
  CM: 'Africa/Douala', SL: 'Africa/Freetown', LR: 'Africa/Monrovia', GM: 'Africa/Banjul', SN: 'Africa/Dakar', CI: 'Africa/Abidjan', TG: 'Africa/Lome', BJ: 'Africa/Porto-Novo',
  CD: 'Africa/Kinshasa', CG: 'Africa/Brazzaville', AO: 'Africa/Luanda', MZ: 'Africa/Maputo', SS: 'Africa/Juba', SD: 'Africa/Khartoum', EG: 'Africa/Cairo', BI: 'Africa/Bujumbura',
  GB: 'Europe/London', IE: 'Europe/Dublin', DE: 'Europe/Berlin', FR: 'Europe/Paris', NL: 'Europe/Amsterdam', BE: 'Europe/Brussels', IT: 'Europe/Rome', ES: 'Europe/Madrid',
  PT: 'Europe/Lisbon', CH: 'Europe/Zurich', AT: 'Europe/Vienna', SE: 'Europe/Stockholm', NO: 'Europe/Oslo', DK: 'Europe/Copenhagen', FI: 'Europe/Helsinki', PL: 'Europe/Warsaw',
  UA: 'Europe/Kyiv', RO: 'Europe/Bucharest', GR: 'Europe/Athens', CY: 'Asia/Nicosia', MT: 'Europe/Malta', RU: 'Europe/Moscow',
  US: 'America/Chicago', CA: 'America/Toronto', MX: 'America/Mexico_City', JM: 'America/Jamaica', TT: 'America/Port_of_Spain', BB: 'America/Barbados', BS: 'America/Nassau',
  BR: 'America/Sao_Paulo', AR: 'America/Argentina/Buenos_Aires', CO: 'America/Bogota', PE: 'America/Lima', CL: 'America/Santiago', GY: 'America/Guyana', HT: 'America/Port-au-Prince',
  IN: 'Asia/Kolkata', PK: 'Asia/Karachi', BD: 'Asia/Dhaka', LK: 'Asia/Colombo', NP: 'Asia/Kathmandu', PH: 'Asia/Manila', ID: 'Asia/Jakarta', MY: 'Asia/Kuala_Lumpur',
  SG: 'Asia/Singapore', CN: 'Asia/Shanghai', HK: 'Asia/Hong_Kong', KR: 'Asia/Seoul', JP: 'Asia/Tokyo', AE: 'Asia/Dubai', SA: 'Asia/Riyadh', QA: 'Asia/Qatar', KW: 'Asia/Kuwait',
  IL: 'Asia/Jerusalem', TR: 'Europe/Istanbul', AU: 'Australia/Sydney', NZ: 'Pacific/Auckland', FJ: 'Pacific/Fiji', PG: 'Pacific/Port_Moresby' };
const names = new Intl.DisplayNames(['en'], { type: 'region' });
export const BY_NAME = Object.fromEntries(Object.entries(ZONES).map(([c, z]) => [names.of(c).toLowerCase(), z]));
Object.assign(BY_NAME, { usa: ZONES.US, 'united states of america': ZONES.US, america: ZONES.US, uk: ZONES.GB, england: ZONES.GB, scotland: ZONES.GB, wales: ZONES.GB, 'great britain': ZONES.GB, 'south korea': ZONES.KR, drc: ZONES.CD });

export const validZone = z => { if (!z || typeof z !== 'string' || z.length > 60) return false; try { new Intl.DateTimeFormat('en', { timeZone: z }); return true; } catch { return false; } };
export const zoneFor = ({ tz, country } = {}, fallback = process.env.TIMEZONE || 'Africa/Lagos') =>
  validZone(tz) ? tz : BY_NAME[String(country || '').trim().toLowerCase()] || (validZone(fallback) ? fallback : 'Africa/Lagos');

export function sendWindow(s = process.env.SEND_WINDOW) { // "7-20" means from 7:00 until 20:00 (8pm)
  const m = /^\s*(\d{1,2})\s*-\s*(\d{1,2})\s*$/.exec(s || ''); const a = m ? +m[1] : 7, b = m ? +m[2] : 20;
  return a >= 0 && b <= 24 && a < b ? { start: a, end: b } : { start: 7, end: 20 };
}
const parts = (d, zone) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
  .formatToParts(d).filter(p => p.type !== 'literal').map(p => [p.type, +p.value]));
// The real moment when the clock in `zone` shows that local date and time.
function atLocal(y, mo, d, h, mi, zone) {
  let t = Date.UTC(y, mo - 1, d, h, mi);
  for (let i = 0; i < 2; i++) { const p = parts(new Date(t), zone); t += Date.UTC(y, mo - 1, d, h, mi) - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); }
  return new Date(t);
}
// If `when` is inside the window for that zone, returns null (send now). Otherwise returns the next start of the
// window, plus `spreadMin` minutes so thousands of emails do not all go out in the same second.
export function nextDaytime(when, zone, win = sendWindow(), spreadMin = 0) {
  const p = parts(when, zone);
  if (p.hour >= win.start && p.hour < win.end) return null;
  const day = p.hour >= win.end ? new Date(Date.UTC(p.year, p.month - 1, p.day + 1)) : new Date(Date.UTC(p.year, p.month - 1, p.day));
  return atLocal(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), win.start, spreadMin % 60, zone);
}
