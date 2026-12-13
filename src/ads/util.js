import crypto from 'node:crypto';
import { symbol } from './sales.js';
export const sha = v => crypto.createHash('sha256').update(String(v).trim().toLowerCase()).digest('hex');
export const TZ = () => process.env.TIMEZONE || 'Africa/Lagos';
export const ymd = (d, tz = TZ()) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
export const hourIn = (d, tz = TZ()) => +new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hour12: false }).format(d) % 24;
export const addDays = (d, n) => new Date(d.getTime() + n * 864e5);
export const round2 = n => Math.round(n * 100) / 100;
const MONEY_FMT = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = n => (n < 0 ? '-' : '') + symbol() + (Number.isFinite(n) ? MONEY_FMT.format(Math.abs(n)) : '–');
export const pct = n => (Number.isFinite(n) ? (n * 100).toFixed(1) : '–') + '%';
// Sync log lines look like "meta: FAILED ..." when a platform could not be read.
export const failedPlatforms = log => new Set((log || []).map(l => /^(\w+): FAILED/.exec(l)?.[1]).filter(Boolean));
// When an ad brought this person: their signup, or the day someone already on the list signed up again from an ad.
export const ATTR_AT = 'coalesce(attributed_at, created_at)';
// Confirmed BECAUSE of the ad: confirmed after the ad brought them. People who were already confirmed subscribers count as a signup, not a new subscriber.
export const FROM_AD_CONFIRMED = `(confirmed_at IS NOT NULL AND confirmed_at >= ${ATTR_AT} - interval '1 minute')`;
export const num = v => { const n = +v; return Number.isFinite(n) ? n : 0; };

// Country names <-> ISO codes (offline, via the built-in Intl database)
const names = new Intl.DisplayNames(['en'], { type: 'region' });
const ALIASES = { usa: 'US', 'united states of america': 'US', uk: 'GB', 'united kingdom': 'GB', 'great britain': 'GB', england: 'GB', 'south korea': 'KR', 'ivory coast': 'CI', "cote d'ivoire": 'CI', 'drc': 'CD', 'congo drc': 'CD', 'the gambia': 'GM', czechia: 'CZ', uae: 'AE' };
let byName = null;
function build() {
  byName = new Map();
  for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) {
    const c = String.fromCharCode(a, b); let n; try { n = names.of(c); } catch { continue; }
    if (n && n !== c) byName.set(n.toLowerCase(), c);
  }
}
export const isoFromName = s => {
  s = String(s || '').trim(); if (!s) return '';
  if (/^[A-Za-z]{2}$/.test(s)) return s.toUpperCase();
  if (!byName) build();
  return byName.get(s.toLowerCase()) || ALIASES[s.toLowerCase()] || '';
};
export const nameFromIso = c => { try { return names.of(String(c).toUpperCase()) || c; } catch { return c; } };

// Where we do not load ad pixels or send conversions (EU, EEA, UK, Switzerland) unless you change ADS_TRACKING_BLOCK_COUNTRIES
export const EU_DEFAULT = 'AT,BE,BG,HR,CY,CZ,DK,EE,FI,FR,DE,GR,HU,IE,IT,LV,LT,LU,MT,NL,PL,PT,RO,SK,SI,ES,SE,IS,LI,NO,GB,CH';
export const blockedSet = () => new Set((process.env.ADS_TRACKING_BLOCK_COUNTRIES ?? EU_DEFAULT).split(',').map(s => s.trim().toUpperCase()).filter(Boolean));
export const trackingBlocked = nameOrIso => { const c = isoFromName(nameOrIso); return !!c && blockedSet().has(c); };
