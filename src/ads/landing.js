// Landing-page A/B test: each new visitor is given one page at random and keeps it (cookie). Results are read by the ads agent.
// An ad can also link to one version on purpose (?v=ID, see Admin > Ads agent > Landing page) so the page matches the ad.
// Those visits are NOT counted in the test, so the test stays a fair comparison.
import { q } from '../db.js';
import { CONTENT } from '../landing-content.js';
const DEFAULT = () => ({ headline: CONTENT.headline, subhead: CONTENT.subhead, button: CONTENT.button });
let cache = { t: 0, v: null };
async function load() {
  if (cache.v && Date.now() - cache.t < 60000) return cache.v;
  try {
    const all = (await q('SELECT * FROM lp_variants ORDER BY id')).rows, c = (await q(`SELECT value FROM ad_settings WHERE key='lp_control'`)).rows[0];
    cache = { t: Date.now(), v: { all, vs: all.filter(v => v.active), control: c?.value !== '0' } };
  } catch { cache = { t: Date.now(), v: { all: [], vs: [], control: true } }; }
  return cache.v;
}
const cookie = (req, n) => (String(req.headers.cookie || '').match(new RegExp('(?:^|; )' + n + '=([^;]*)')) || [])[1];
const shape = (v, id, extra = {}) => { const d = DEFAULT(); return v ? { id, headline: v.headline || d.headline, subhead: v.subhead || d.subhead, button: v.button || d.button, ...extra } : { id, ...d, ...extra }; };
// The page content for a version id (used to show the same version again after a form error). 0 or unknown = the original page.
export async function variantById(id, forced = false) {
  const { all } = await load(), n = /^\d{1,6}$/.test(String(id ?? '')) ? +id : null;
  if (n === null) return shape(null, null, { forced: false });
  return shape(all.find(x => x.id === n), all.some(x => x.id === n) || n === 0 ? n : null, { forced });
}
export async function pickLanding(req, res) {
  const { all, vs, control } = await load();
  const want = String(req.query?.v ?? '');
  if (/^\d{1,6}$/.test(want) && (+want === 0 || all.some(x => x.id === +want))) return shape(all.find(x => x.id === +want), +want, { forced: true });
  if (!vs.length || /bot|crawl|spider|preview|facebookexternalhit|slurp/i.test(req.headers['user-agent'] || '')) return shape(null, null, { forced: false });
  const pool = [...(control ? [0] : []), ...vs.map(v => v.id)], c = cookie(req, 'lpv');
  let id = c !== undefined && pool.includes(+c) ? +c : null;
  if (id === null) { // a new visitor: choose a page and count one view
    id = pool[Math.floor(Math.random() * pool.length)];
    res.cookie('lpv', id, { maxAge: 30 * 864e5, httpOnly: true, sameSite: 'lax' });
    q(`INSERT INTO lp_views(variant_id, day, views) VALUES($1, current_date, 1) ON CONFLICT(variant_id, day) DO UPDATE SET views = lp_views.views + 1`, [id]).catch(() => {});
  }
  return shape(vs.find(x => x.id === id), id, { forced: false });
}
export const clearLandingCache = () => { cache = { t: 0, v: null }; };
