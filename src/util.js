import crypto from 'node:crypto';
import { shareBox, refCode } from './share.js';
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Plain text becomes HTML: line breaks kept, and web addresses turned into links.
export const toHtml = b => /<[a-z][\s\S]*>/i.test(b) ? b : esc(b).replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)"']/g, u => `<a href="${u}">${u}</a>`).replace(/\n/g, '<br>');
export const tidyName = n => {
  n = String(n || '').trim().replace(/\s+/g, ' ');
  return n && (n === n.toUpperCase() || n === n.toLowerCase()) ? n.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : n;
};
// How we greet someone: their title (written out in full) and first name. "Pst Dan Okoro" gives "Pastor Dan",
// "Rev Dr John Eze" gives "Rev. Dr. John", "bishop mike" gives "Bishop Mike", "Mrs Grace Obi" gives "Mrs Grace".
// Empty when there is no name.
const TITLES = {
  pastor: 'Pastor', pst: 'Pastor', ps: 'Pastor', pstr: 'Pastor', past: 'Pastor', pr: 'Pastor',
  bishop: 'Bishop', bp: 'Bishop', bish: 'Bishop', bshp: 'Bishop', archbishop: 'Archbishop', abp: 'Archbishop',
  apostle: 'Apostle', apst: 'Apostle', apos: 'Apostle', apost: 'Apostle',
  prophet: 'Prophet', proph: 'Prophet', prophetess: 'Prophetess',
  evangelist: 'Evangelist', evang: 'Evangelist', evan: 'Evangelist', evg: 'Evangelist',
  reverend: 'Reverend', rev: 'Rev.', revd: 'Rev.', rt: 'Rt.', venerable: 'Venerable', ven: 'Ven.',
  elder: 'Elder', deacon: 'Deacon', dcn: 'Deacon', deaconess: 'Deaconess', dcns: 'Deaconess', minister: 'Minister',
  dr: 'Dr.', doctor: 'Dr.', prof: 'Prof.', professor: 'Prof.', engr: 'Engr.', barr: 'Barr.', hon: 'Hon.', chief: 'Chief',
  brother: 'Brother', bro: 'Brother', sister: 'Sister', sis: 'Sister',
  mr: '', mrs: 'Mrs', ms: '', miss: '', mister: '', madam: '', sir: '', };
const cap1 = w => (w === w.toLowerCase() || w === w.toUpperCase()) ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w;
// The person's own first name without any title ("Pst. Dan Okoro" gives "Dan"), for matching, not greeting. Empty if only a title.
export const givenName = n => { const words = String(n || '').replace(/[(),]/g, ' ').trim().split(/\s+/).filter(Boolean);
  const w = words.find(x => !Object.hasOwn(TITLES, x.toLowerCase().replace(/\.+$/, ''))); return w ? cap1(w) : ''; };
export const firstName = n => {
  const words = String(n || '').replace(/[(),]/g, ' ').trim().split(/\s+/).filter(Boolean), titles = [];
  let i = 0;
  for (; i < words.length; i++) {
    const k = words[i].toLowerCase().replace(/\.+$/, '');
    if (!Object.hasOwn(TITLES, k)) break;
    if (TITLES[k] && !titles.includes(TITLES[k]) && titles.length < 3) titles.push(TITLES[k]);
  }
  const first = words[i] ? cap1(words[i]) : '';
  if (titles.length > 1) titles.splice(titles.indexOf('Mrs') >>> 0, titles.includes('Mrs') ? 1 : 0); // "Pastor (Mrs) Grace" gives "Pastor Grace"
  return [...titles, first].filter(Boolean).join(' ');
};
// No name: "Beloved {{FirstName}}," becomes "Dearly Beloved,", and any other {{FirstName}} becomes "Beloved".
// raw = true for plain text (subject lines, preview text): names are inserted as typed, not HTML-escaped.
export const merge = (t, s, raw = false) => { const f = firstName(s.name), e = raw ? x => String(x ?? '') : esc;
  if (!f) t = t.replace(/Beloved\s+{{\s*FirstName\s*}}/gi, 'Dearly Beloved');
  return t.replace(/{{\s*FirstName\s*}}/gi, e(f || 'Beloved')).replace(/{{\s*Name\s*}}/gi, e(String(s.name || '').trim() || 'Beloved')).replace(/{{\s*Country\s*}}/gi, e(s.country))
    .replace(/{{\s*SHARE_BOX\s*}}/gi, raw ? '' : shareBox(s))
    .replace(/{{\s*SCORECARD_LINK\s*}}/gi, () => { const u = `${process.env.SITE_URL}/scorecard${s.token && s.id ? '/' + s.token : ''}`; return raw ? u : button(u, 'Open my scorecard'); })
    .replace(/{{\s*TEAM_SCORECARD_LINK\s*}}/gi, () => { const u = `${process.env.SITE_URL}/scorecard${s.id ? '/t/' + refCode(s.id) : ''}`;
      return raw ? u : button('https://wa.me/?text=' + encodeURIComponent(`I am asking a few of our leaders to score our Church honestly on 23 signs of structure. It takes about 10 minutes, and your answers come to me. Please do it here: ${u}`), 'Send it to my leaders on WhatsApp', '#1f8f4e'); }); };
const button = (u, label, bg = '#1a3a5c') => `<a href="${esc(u)}" style="background:${bg};color:#fff;padding:12px 22px;border-radius:6px;text-decoration:none;display:inline-block;margin:4px 0">${esc(label)}</a>`; // the reader's own "Pass it on" box (share.js)
export const toText = h => h.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n').replace(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gis, '$2 ($1)').replace(/<[^>]+>/g, '')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\n{3,}/g, '\n\n').trim();
export const TYPOS = { 'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gmal.com': 'gmail.com', 'yaho.com': 'yahoo.com', 'yahooo.com': 'yahoo.com', 'hotmial.com': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'outlok.com': 'outlook.com' };
export const DISPOSABLE = new Set(['mailinator.com', '10minutemail.com', 'guerrillamail.com', 'tempmail.com', 'temp-mail.org', 'yopmail.com', 'trashmail.com', 'sharklasers.com', 'getnada.com', 'throwawaymail.com', 'dispostable.com', 'maildrop.cc', 'fakeinbox.com']);
export function parseCsv(t, sep = ',') {
  const rows = []; let r = [], f = '', inq = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (inq) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else inq = false; } else f += c; }
    else if (c === '"') inq = true; else if (c === sep) { r.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; r.push(f); f = ''; if (r.some(x => x.trim())) rows.push(r); r = []; }
    else f += c; }
  r.push(f); if (r.some(x => x.trim())) rows.push(r); return rows;
}

// ---- Request and security helpers (pure, so they can be tested) ----
// The visitor's real IP. Behind Cloudflare, req.ip is Cloudflare's edge server, shared by thousands of visitors.
// Set TRUST_CF_HEADER=0 if the server is NOT behind Cloudflare (then the header could be faked).
// Signup limits. Mobile networks (MTN, Airtel, Glo...) put thousands of phones behind one internet address, so the
// limit per address is generous. The tight limit is per email address: it stops anyone flooding one inbox.
export function makeLimiter({ perIp = 60, perEmail = 4 } = {}) {
  const hits = new Map(), bump = k => { const n = (hits.get(k) || 0) + 1; hits.set(k, n); return n; };
  const hit = (ip, email) => ({ ip: bump('ip:' + ip), email: email ? bump('em:' + String(email).trim().toLowerCase()) : 0 });
  const limited = (ip, email) => { const h = hit(ip, email); return h.ip > perIp || h.email > perEmail; };
  Object.assign(limited, { hit, perIp, perEmail, reset: () => hits.clear() });
  return limited;
}
export const clientIp = (req, env = process.env) => {
  const cf = String(req.headers?.['cf-connecting-ip'] || '').trim();
  return env.TRUST_CF_HEADER !== '0' && /^[0-9a-fA-F:.]{3,45}$/.test(cf) ? cf : req.ip;
};
const originOf = u => { try { return new URL(u).origin; } catch { return ''; } };
// True only when the request comes from exactly our own site (startsWith would accept https://our.site.evil.com).
export const sameOrigin = (req, site) => {
  const want = originOf(site), got = originOf(req.headers?.origin || '') || originOf(req.headers?.referer || '');
  return !!want && got === want;
};
export const isUuid = s => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(s || ''));
export const safeEqual = (a, b) => { const x = Buffer.from(String(a ?? '')), y = Buffer.from(String(b ?? '')); return x.length === y.length && crypto.timingSafeEqual(x, y); };
// Stops the app from starting with a missing or example secret.
export function secretProblems(env = process.env) {
  const bad = [], s = env.CLICK_SECRET || '';
  if (s.length < 16 || /change-this|dev-secret/.test(s)) bad.push('CLICK_SECRET must be set to a random value of at least 16 characters (for example: openssl rand -hex 24).');
  if (!env.ADMIN_PASS || env.ADMIN_PASS.length < 12 || /change-this/.test(env.ADMIN_PASS)) bad.push('ADMIN_PASS must be set to a long password of at least 12 characters.');
  return bad;
}
