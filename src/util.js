export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const toHtml = b => /<[a-z][\s\S]*>/i.test(b) ? b : esc(b).replace(/\n/g, '<br>');
export const tidyName = n => {
  n = String(n || '').trim().replace(/\s+/g, ' ');
  return n && (n === n.toUpperCase() || n === n.toLowerCase()) ? n.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : n;
};
export const firstName = n => String(n || '').trim().split(' ')[0] || 'Friend';
export const merge = (t, s) => t.replace(/{{\s*FirstName\s*}}/gi, esc(firstName(s.name))).replace(/{{\s*Name\s*}}/gi, esc(s.name || 'Friend')).replace(/{{\s*Country\s*}}/gi, esc(s.country));
export const toText = h => h.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n').replace(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gis, '$2 ($1)').replace(/<[^>]+>/g, '')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\n{3,}/g, '\n\n').trim();
export const TYPOS = { 'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gmal.com': 'gmail.com', 'yaho.com': 'yahoo.com', 'yahooo.com': 'yahoo.com', 'hotmial.com': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'outlok.com': 'outlook.com' };
export const DISPOSABLE = new Set(['mailinator.com', '10minutemail.com', 'guerrillamail.com', 'tempmail.com', 'temp-mail.org', 'yopmail.com', 'trashmail.com', 'sharklasers.com', 'getnada.com', 'throwawaymail.com', 'dispostable.com', 'maildrop.cc', 'fakeinbox.com']);
export function parseCsv(t) {
  const rows = []; let r = [], f = '', inq = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (inq) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else inq = false; } else f += c; }
    else if (c === '"') inq = true; else if (c === ',') { r.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; r.push(f); f = ''; if (r.some(x => x.trim())) rows.push(r); r = []; }
    else f += c; }
  r.push(f); if (r.some(x => x.trim())) rows.push(r); return rows;
}
