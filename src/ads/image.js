// Simple branded picture for an ad: a text card drawn as SVG. For real photos, paste an image link on the ad instead.
import { esc } from '../util.js';
const wrap = (t, n) => { const out = []; let line = ''; for (const w of String(t || '').split(/\s+/)) { if ((line + ' ' + w).trim().length > n && line) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); } if (line) out.push(line); return out; };
export const STYLE_NAMES = ['navy and gold', 'warm cream', 'deep green', 'gold', 'charcoal and sky'];
const STYLES = [
  { bg: '#1a3a5c', fg: '#ffffff', sub: '#e6ecf3', accent: '#d9b25f', font: 'Georgia,serif' },     // navy and gold
  { bg: '#f6f0e0', fg: '#1a3a5c', sub: '#3d5068', accent: '#b8893a', font: 'Georgia,serif' },     // warm cream
  { bg: '#1f4d3a', fg: '#ffffff', sub: '#dcebe3', accent: '#e8c874', font: 'Georgia,serif' },     // deep green
  { bg: '#d9b25f', fg: '#14283f', sub: '#2a3f57', accent: '#14283f', font: 'Georgia,serif' },     // gold
  { bg: '#101820', fg: '#ffffff', sub: '#c9d3dd', accent: '#6fb1e4', font: 'Arial,sans-serif' },  // charcoal and sky
];
export const STYLE_COUNT = STYLES.length;
export function cardSvg({ id = 0, headline, primary_text }, { style, story } = {}) { // story = tall 9:16 version for Stories and Reels
  const P = STYLES[(style ?? id) % STYLES.length], W = 1080, H = story ? 1920 : 1080, top = story ? 560 : 300, hs = story ? 96 : 88;
  const h = wrap(headline, story ? 14 : 16).slice(0, 5), b = wrap(primary_text, story ? 28 : 34).slice(0, story ? 8 : 5);
  const hl = h.map((l, i) => `<text x="90" y="${top + i * (hs + 12)}" font-family="${P.font}" font-size="${hs}" font-weight="700" fill="${P.fg}">${esc(l)}</text>`).join('');
  const y2 = top + h.length * (hs + 12) + 30, bl = b.map((l, i) => `<text x="90" y="${y2 + i * 58}" font-family="Arial,sans-serif" font-size="44" fill="${P.sub}">${esc(l)}</text>`).join('');
  const rays = Array.from({ length: 9 }, (_, i) => `<path d="M${W - 60} 120 L${W - 60 - 700 * Math.cos(i * 0.18 + 0.2)} ${120 + 700 * Math.sin(i * 0.18 + 0.2)}" stroke="${P.accent}" stroke-opacity="0.10" stroke-width="22"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${P.bg}"/>${rays}<rect x="90" y="${top - 150}" width="140" height="10" fill="${P.accent}"/>${hl}${bl}<text x="90" y="${H - 90}" font-family="Arial,sans-serif" font-size="34" fill="${P.accent}">${esc(process.env.BRAND || '')}</text></svg>`;
}
export async function imageFor(cr) { // a Buffer of PNG/JPEG bytes
  if (/^https:\/\//.test(cr.image_url || '')) { const r = await fetch(cr.image_url); if (!r.ok) throw new Error('Could not download the image link for ad ' + cr.id); return Buffer.from(await r.arrayBuffer()); }
  try { const { Resvg } = await import('@resvg/resvg-js'); return Buffer.from(new Resvg(cardSvg(cr), { fitTo: { mode: 'width', value: 1080 } }).render().asPng()); }
  catch { throw new Error(`Ad ${cr.id} has no picture. Paste an image link (https) on the ad, or run "npm install" so the text-card maker (@resvg/resvg-js) is available.`); }
}
export async function png(cr, opts) { const { Resvg } = await import('@resvg/resvg-js'); return Buffer.from(new Resvg(cardSvg(cr, opts), { fitTo: { mode: 'width', value: 1080 } }).render().asPng()); }
