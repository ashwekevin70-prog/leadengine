// Landing-page A/B test: each new visitor is given one page at random and keeps it (cookie). Results are read by the ads agent.
import { q } from '../db.js';
const DEFAULT = () => ({ headline: `Free ${process.env.LEAD_MAGNET_NAME}`, subhead: 'Enter your details and we will email you a confirmation link. Click it to receive your free copy.', button: 'Send Me The Free Copy' });
let cache = { t: 0, v: null };
async function load() {
  if (cache.v && Date.now() - cache.t < 60000) return cache.v;
  try {
    const vs = (await q('SELECT * FROM lp_variants WHERE active ORDER BY id')).rows, c = (await q(`SELECT value FROM ad_settings WHERE key='lp_control'`)).rows[0];
    cache = { t: Date.now(), v: { vs, control: c?.value !== '0' } };
  } catch { cache = { t: Date.now(), v: { vs: [], control: true } }; }
  return cache.v;
}
const cookie = (req, n) => (String(req.headers.cookie || '').match(new RegExp('(?:^|; )' + n + '=([^;]*)')) || [])[1];
export async function pickLanding(req, res) {
  const d = DEFAULT(), { vs, control } = await load();
  if (!vs.length || /bot|crawl|spider|preview|facebookexternalhit|slurp/i.test(req.headers['user-agent'] || '')) return { id: null, ...d };
  const pool = [...(control ? [0] : []), ...vs.map(v => v.id)], c = cookie(req, 'lpv');
  let id = c !== undefined && pool.includes(+c) ? +c : null;
  if (id === null) { // a new visitor: choose a page and count one view
    id = pool[Math.floor(Math.random() * pool.length)];
    res.cookie('lpv', id, { maxAge: 30 * 864e5, httpOnly: true, sameSite: 'lax' });
    q(`INSERT INTO lp_views(variant_id, day, views) VALUES($1, current_date, 1) ON CONFLICT(variant_id, day) DO UPDATE SET views = lp_views.views + 1`, [id]).catch(() => {});
  }
  const v = vs.find(x => x.id === id);
  return v ? { id, headline: v.headline || d.headline, subhead: v.subhead || d.subhead, button: v.button || d.button } : { id, ...d };
}
export const clearLandingCache = () => { cache = { t: 0, v: null }; };
