// Landing-page test: each new visitor is given one page and keeps it (cookie). Pages that bring more confirmed subscribers
// get more new visitors over time (Thompson sampling), and every page keeps at least a share. Results are read by the ads agent.
// An ad can also link to one version on purpose (?v=ID, see Admin > Ads agent > Landing page) so the page matches the ad.
// Those visits are NOT counted in the test, so the test stays a fair comparison.
import { q } from '../db.js';
import { CONTENT } from '../landing-content.js';
import { thompsonPick } from './rules.js';
const DEFAULT = () => ({ headline: CONTENT.headline, subhead: CONTENT.subhead, button: CONTENT.button });
let cache = { t: 0, v: null };
async function load() {
  if (cache.v && Date.now() - cache.t < 60000) return cache.v;
  try {
    const all = (await q('SELECT * FROM lp_variants ORDER BY id')).rows, st = Object.fromEntries((await q(`SELECT key, value FROM ad_settings WHERE key IN ('lp_control','lp_test_started')`)).rows.map(r => [r.key, r.value]));
    let stats = {};
    if (all.some(v => v.active)) { // views and confirmed per page since the test started (by the page the person signed up on)
      const since = st.lp_test_started || '2000-01-01';
      const { rows } = await q(`SELECT v.id, coalesce((SELECT sum(views) FROM lp_views w WHERE w.variant_id = v.id AND w.day >= $1::date), 0) views,
          (SELECT count(confirmed_at) FROM subscribers s WHERE s.lp_variant = v.id AND s.created_at >= $1::date) confirmed
        FROM (SELECT id FROM lp_variants WHERE active UNION ALL SELECT 0) v`, [since]);
      stats = Object.fromEntries(rows.map(r => [r.id, { views: +r.views || 0, confirmed: +r.confirmed || 0 }]));
    }
    cache = { t: Date.now(), v: { all, vs: all.filter(v => v.active), control: st.lp_control !== '0', stats } };
  } catch { cache = { t: Date.now(), v: { all: [], vs: [], control: true, stats: {} } }; }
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
  const { all, vs, control, stats } = await load();
  const want = String(req.query?.v ?? '');
  if (/^\d{1,6}$/.test(want) && (+want === 0 || all.some(x => x.id === +want))) return shape(all.find(x => x.id === +want), +want, { forced: true });
  if (!vs.length || /bot|crawl|spider|preview|facebookexternalhit|slurp/i.test(req.headers['user-agent'] || '')) return shape(null, null, { forced: false });
  const pool = [...(control ? [0] : []), ...vs.map(v => v.id)], c = cookie(req, 'lpv');
  let id = c !== undefined && pool.includes(+c) ? +c : null;
  if (id === null) { // a new visitor: choose a page and count one view
    id = thompsonPick(pool.map(p => ({ id: p, views: 0, confirmed: 0, ...stats[p] })));
    res.cookie('lpv', id, { maxAge: 30 * 864e5, httpOnly: true, sameSite: 'lax' });
    q(`INSERT INTO lp_views(variant_id, day, views) VALUES($1, current_date, 1) ON CONFLICT(variant_id, day) DO UPDATE SET views = lp_views.views + 1`, [id]).catch(() => {});
  }
  return shape(vs.find(x => x.id === id), id, { forced: false });
}
export const clearLandingCache = () => { cache = { t: 0, v: null }; };
