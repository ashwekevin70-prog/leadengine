// Audience intelligence and the creative angle scoreboard.
// Countries: Meta's spend per country joined with what those people really did on your list (confirmed, downloaded, bought).
// Age and gender: Meta's own numbers (we never know a subscriber's age), used for hints, not hard rules.
// Angles: every ad is named "... | angle", so results add up per angle and the agent can tell which message works.
import { q } from '../db.js';
import { chanceAbove, targetFor, gamma } from './rules.js';
import { num, money, pct, ymd, addDays, isoFromName, nameFromIso, ATTR_AT, FROM_AD_CONFIRMED } from './util.js';

// ---- pure parts (tested) ----
export function judgeCountries(rows, S) {
  return rows.map(r => {
    const t = targetFor([r.country], S), cpl = r.confirmed ? r.spend / r.confirmed : Infinity;
    const pOver = r.spend > 0 ? chanceAbove(r.spend, r.confirmed, t * 1.5, t) : 0, pUnder = r.spend > 0 ? 1 - chanceAbove(r.spend, r.confirmed, t, t) : 0;
    const enough = r.spend >= 2 * t;
    const advice = !enough ? 'learning' : pUnder >= 0.8 ? 'scale' : pOver >= 0.9 ? 'cut' : 'hold';
    const lowQuality = r.signups >= 20 && r.confirmed / r.signups < S.min_confirm_rate;
    return { ...r, target: t, cpl, pUnder, pOver, advice, lowQuality };
  }).sort((a, b) => b.spend - a.spend);
}
// Chance each angle brings confirmed subscribers most cheaply. Results per unit of spend ~ Gamma(1 + confirmed, spend + target).
export function angleOdds(rows, target, draws = 4000, rng = Math.random) {
  const live = rows.filter(r => r.spend > 0); if (live.length < 2) return rows.map(r => ({ ...r, pBest: live.length === 1 && r.spend > 0 ? 1 : 0 }));
  const wins = new Array(live.length).fill(0);
  for (let d = 0; d < draws; d++) { let best = -1, bi = 0; live.forEach((r, i) => { const v = gamma(1 + r.confirmed, rng) / (r.spend + target); if (v > best) { best = v; bi = i; } }); wins[bi]++; }
  return rows.map(r => { const i = live.indexOf(r); return { ...r, pBest: i < 0 ? 0 : wins[i] / draws }; }).sort((a, b) => b.pBest - a.pBest);
}
export const angleOf = name => { const s = String(name || ''), i = s.lastIndexOf(' | '); return (i >= 0 ? s.slice(i + 3) : s).trim().toLowerCase().slice(0, 80) || 'unnamed'; };

// ---- database parts ----
export async function audienceInsights(S, days = 30) {
  const to = ymd(addDays(new Date(), -1)), from = ymd(addDays(new Date(), -days));
  const [geo, fun, demo, list] = await Promise.all([
    q(`SELECT platform, key, sum(spend) spend, sum(clicks) clicks, sum(impressions) imp FROM ad_metrics WHERE dim='country' AND day BETWEEN $1 AND $2 GROUP BY 1,2`, [from, to]),
    q(`SELECT CASE WHEN lower(utm_source) IN ('google','youtube','yt','adwords') THEN 'google' ELSE 'meta' END platform, country, count(*) signups, count(*) FILTER (WHERE ${FROM_AD_CONFIRMED}) confirmed, count(*) FILTER (WHERE downloaded_at IS NOT NULL) downloaded, count(*) FILTER (WHERE 'customer'=ANY(tags) OR EXISTS (SELECT 1 FROM purchases p WHERE p.subscriber_id=subscribers.id)) buyers
       FROM subscribers WHERE utm_campaign IS NOT NULL AND lower(coalesce(utm_source,'')) IN ('meta','facebook','fb','instagram','ig','google','youtube','yt','adwords') AND ${ATTR_AT} >= $1::date AND ${ATTR_AT} < $2::date + 1 GROUP BY 1,2`, [from, to]),
    q(`SELECT platform, key, sum(spend) spend, sum(clicks) clicks, sum(impressions) imp, sum(platform_leads) leads FROM ad_metrics WHERE dim='age_gender' AND day BETWEEN $1 AND $2 GROUP BY 1,2`, [from, to]),
    q(`SELECT country, count(*) n, count(*) FILTER (WHERE confirmed_at IS NOT NULL) confirmed, count(*) FILTER (WHERE downloaded_at IS NOT NULL) downloaded, count(*) FILTER (WHERE 'customer'=ANY(tags) OR EXISTS (SELECT 1 FROM purchases p WHERE p.subscriber_id=subscribers.id)) buyers
       FROM subscribers WHERE status='subscribed' AND country IS NOT NULL AND country NOT IN ('','Unknown') GROUP BY 1 ORDER BY 2 DESC LIMIT 15`),
  ]);
  const by = new Map();
  const slot = (iso, platform) => { const k = platform + '|' + iso; if (!by.has(k)) by.set(k, { iso, platform, country: nameFromIso(iso), spend: 0, clicks: 0, imp: 0, signups: 0, confirmed: 0, downloaded: 0, buyers: 0 }); return by.get(k); };
  geo.rows.forEach(r => { if (!r.key) return; const s = slot(String(r.key).toUpperCase(), r.platform); s.spend += num(r.spend); s.clicks += num(r.clicks); s.imp += num(r.imp); });
  fun.rows.forEach(r => { const iso = isoFromName(r.country); if (!iso) return; const s = slot(iso, r.platform); for (const k of ['signups', 'confirmed', 'downloaded', 'buyers']) s[k] += num(r[k]); });
  const countries = judgeCountries([...by.values()].filter(c => c.spend > 0 || c.signups > 0), S);
  const ages = demo.rows.map(r => { const [age, gender] = String(r.key).split('|'), platform = r.platform; const spend = num(r.spend), clicks = num(r.clicks), imp = num(r.imp), leads = num(r.leads);
    return { platform, age: age === 'all' ? 'all ages' : age, gender: gender === 'all' ? 'all' : gender, spend, clicks, imp, leads, ctr: imp ? clicks / imp : 0, cpl: leads ? spend / leads : Infinity }; }).filter(r => r.spend > 0).sort((a, b) => a.cpl - b.cpl);
  const lists = list.rows.map(r => ({ country: r.country, n: num(r.n), confirmed: num(r.confirmed), downloaded: num(r.downloaded), buyers: num(r.buyers) }));
  return { from, to, countries, ages, lists, text: audienceText({ countries, ages, lists }) };
}
export function audienceText({ countries = [], ages = [], lists = [] }) {
  const c = countries.filter(x => x.spend > 0).slice(0, 12).map(x => `- ${x.country}${x.platform ? ` (${x.platform})` : ''}: spent ${money(x.spend)}, ${x.confirmed} confirmed (${Number.isFinite(x.cpl) ? money(x.cpl) + ' each' : 'none yet'}, target ${money(x.target)}), ${x.downloaded || 0} downloaded, ${x.buyers || 0} bought. Advice: ${x.advice}${x.lowQuality ? ', LOW confirm rate' : ''}.`);
  const a = ages.slice(0, 6).map(x => `- ${x.platform ? x.platform + ' ' : ''}${x.gender} ${x.age}: ${money(x.spend)}, click rate ${pct(x.ctr)}, ${x.leads} platform leads${Number.isFinite(x.cpl) ? ` at ${money(x.cpl)}` : ''}`);
  const l = lists.slice(0, 8).map(x => `- ${x.country}: ${x.n} on the list, ${x.downloaded} downloaded the manual, ${x.buyers} bought`);
  return [c.length && 'By country (last 30 days, real confirmed subscribers):\n' + c.join('\n'), a.length && 'By age and gender (platform numbers, cheapest first):\n' + a.join('\n'), l.length && 'Where the current list lives:\n' + l.join('\n')].filter(Boolean).join('\n\n');
}
export function angleBoard(ads, S) {
  const by = new Map();
  for (const a of ads) { if (!a.spend && !a.confirmed) continue; const k = angleOf(a.name), s = by.get(k) || { angle: k, ads: 0, spend: 0, clicks: 0, imp: 0, confirmed: 0 };
    s.ads++; s.spend += a.spend; s.clicks += a.clicks; s.imp += a.impressions; s.confirmed += a.confirmed; by.set(k, s); }
  return angleOdds([...by.values()].map(r => ({ ...r, ctr: r.imp ? r.clicks / r.imp : 0, cpl: r.confirmed ? r.spend / r.confirmed : Infinity })), S.target_cpl);
}
export const angleText = board => board.length ? 'Ad angles, last 30 days (chance each is the cheapest way to get confirmed subscribers):\n' + board.slice(0, 10).map(r =>
  `- "${r.angle}": ${r.ads} ad(s), spent ${money(r.spend)}, ${r.confirmed} confirmed${Number.isFinite(r.cpl) ? ` at ${money(r.cpl)}` : ''}, click rate ${pct(r.ctr)}, ${Math.round(r.pBest * 100)}% chance it is the best`).join('\n') : '';
// The agent writes new ads as: most of them variations of the proven winners, a few brand-new angles to keep learning.
export function anglePlan(board, n = 5) {
  const proven = board.filter(r => r.confirmed >= 5 && r.pBest >= 0.25).slice(0, 2), losers = board.filter(r => r.spend > 0 && r.pBest < 0.05 && r.confirmed < 3).map(r => r.angle);
  const exploit = proven.length ? Math.max(1, Math.round(n * 0.6)) : 0;
  return { exploit, explore: n - exploit, winners: proven.map(r => r.angle), avoid: losers.slice(0, 5) };
}

// ---- Creative memory: which picture style, headline length, text length, button and offer bring real results ----
import { STYLE_NAMES } from './image.js';
export const guessOffer = t => { t = String(t || '').toLowerCase();
  return /checklist|\b\d+ signs\b|signs your/.test(t) ? 'checklist' : /pastors (say|said)|testimon|"[^"]{8,}"/.test(t) ? 'testimony' : /^[^.!]*\?/.test(t) ? 'question'
    : /story|when i|i remember/.test(t) ? 'story' : /free (manual|copy|guide|download)|download/.test(t) ? 'free manual' : 'other'; };
export function featuresOf(cr) {
  const h = String(cr.headline || '').length, p = String(cr.primary_text || '').length;
  const mine = /\/static\/ads\/ad\d+-([a-z]+)-/.exec(cr.image_url || '');
  return { style: mine ? `your ${mine[1]} picture` : /^https:\/\//.test(cr.image_url || '') ? 'own photo' : STYLE_NAMES[(num(cr.id) + num(cr.style_n)) % STYLE_NAMES.length],
    headline: h <= 25 ? 'short headline (up to 25 letters)' : h <= 40 ? 'medium headline (26 to 40 letters)' : 'long headline (over 40 letters)',
    text: p <= 125 ? 'short main text (up to 125 letters)' : 'long main text', button: String(cr.cta || 'DOWNLOAD').toLowerCase().replace('_', ' '), offer: cr.offer || guessOffer(`${cr.headline} ${cr.primary_text}`) };
}
// ads: engine context ads (any window); creatives: rows of ad_creatives with campaign_ext. An ad is matched to its creative by campaign and angle.
export function creativeBoard(ads, creatives, S) {
  const byKey = new Map(creatives.map(c => [`${c.campaign_ext}|${String(c.angle || c.id).trim().toLowerCase()}`, c])), dims = { style: new Map(), headline: new Map(), text: new Map(), button: new Map(), offer: new Map() };
  for (const a of ads) { if (!a.spend && !a.confirmed) continue; const cr = byKey.get(`${a.campaign_ext}|${angleOf(a.name)}`); if (!cr) continue; const f = featuresOf(cr);
    for (const d of Object.keys(dims)) { const s = dims[d].get(f[d]) || { value: f[d], spend: 0, confirmed: 0, downloaded: 0, buyers: 0, clicks: 0, imp: 0 };
      s.spend += a.spend; s.confirmed += a.confirmed; s.downloaded += a.downloaded || 0; s.buyers += a.buyers || 0; s.clicks += a.clicks; s.imp += a.impressions; dims[d].set(f[d], s); } }
  return Object.fromEntries(Object.entries(dims).map(([d, m]) => [d, angleOdds([...m.values()].map(r => ({ ...r, cpl: r.confirmed ? r.spend / r.confirmed : Infinity })), S.target_cpl)]));
}
const DIM_LABEL = { style: 'Picture style', headline: 'Headline length', text: 'Main text length', button: 'Button', offer: 'Offer type' };
export const creativeText = board => { const lines = Object.entries(board || {}).filter(([, rows]) => rows.length > 1).map(([d, rows]) =>
  `- ${DIM_LABEL[d]}: ${rows.slice(0, 4).map(r => `${r.value} ${Math.round(r.pBest * 100)}% (${r.confirmed} confirmed${Number.isFinite(r.cpl) ? ` at ${money(r.cpl)}` : ''}${r.confirmed ? `, ${Math.round(100 * r.downloaded / r.confirmed)}% downloaded` : ''})`).join('; ')}`);
  return lines.length ? 'What the ads themselves show (chance each choice is the best, last 90 days):\n' + lines.join('\n') : ''; };
// The style for the next picture: mostly the proven best, sometimes another one so the agent keeps learning.
export function pickStyle(board, rng = Math.random) {
  const best = (board?.style || []).find(r => !/^(own photo|your )/.test(r.value) && r.confirmed >= 5 && r.pBest >= 0.5);
  if (best && rng() < 0.7) return STYLE_NAMES.indexOf(best.value);
  return Math.floor(rng() * STYLE_NAMES.length);
}

// ---- Joined lessons: message x country x real downstream result ----
// Finds combinations whose people clearly read the manual (or buy) more or less than average. rows = [{ angle, country, confirmed, downloaded, buyers, revenue, spend }]
import { sampleBeta } from './rules.js';
export function comboFindings(rows, { draws = 3000, rng = Math.random } = {}) {
  const tot = rows.reduce((t, r) => ({ c: t.c + r.confirmed, d: t.d + r.downloaded }), { c: 0, d: 0 }); if (tot.c < 30) return [];
  const avg = tot.d / tot.c, out = [];
  for (const r of rows.filter(r => r.confirmed >= 15)) {
    let above = 0; for (let i = 0; i < draws; i++) if (sampleBeta(1 + r.downloaded, 1 + r.confirmed - r.downloaded, rng) > sampleBeta(1 + tot.d - r.downloaded, 1 + (tot.c - r.confirmed) - (tot.d - r.downloaded), rng)) above++;
    const p = above / draws, rate = r.downloaded / r.confirmed;
    if (p >= 0.9) out.push({ ...r, p, rate, avg, good: true, text: `The message "${r.angle}" in ${r.country} brings people who really read the manual: ${Math.round(rate * 100)}% download it, against ${Math.round(avg * 100)}% on average.${r.buyers ? ` ${r.buyers} of them bought${r.revenue ? ` (${money(r.revenue)})` : ''}.` : ''}` });
    else if (p <= 0.1) out.push({ ...r, p: 1 - p, rate, avg, good: false, text: `The message "${r.angle}" in ${r.country} brings cheap signups who rarely read the manual: ${Math.round(rate * 100)}% download it, against ${Math.round(avg * 100)}% on average. Judge it by downloads, not cost alone.` });
  }
  return out;
}
