// The store: Kevin's books and training resources. Catalog, product pages, a cart that works even on slow phones
// (kept in a cookie, so it works without JavaScript too), Paystack checkout, instant downloads, receipts and admin.
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { q } from './db.js';
import { esc, SITE } from './mail.js';
import { tidyName, firstName, TYPOS, DISPOSABLE, clientIp, isUuid } from './util.js';
import { validZone } from './sendtime.js';
import { onPurchase } from './ads/conversions.js';
import { parseTiers, DEFAULT_TIERS, tierLine, currencyFor, priceIn, compareIn, money, subunits, priceCart, normCode, couponProblem, paidEnough, receiptEmail, BUNDLE_TAG_SLUG } from './store-logic.js';

const E = process.env;
export const MEDIA = () => E.MEDIA_DIR || '/media';
export const PRODUCTS_DIR = () => E.PRODUCTS_DIR || '/products'; // the paid files: never served directly, only through a paid order's link
// The store's own address. It lives on the main site (STORE_URL=https://kevinashwe.com) while admin and webhooks stay on SITE.
export const STORE = () => String(E.STORE_URL || SITE).replace(/\/+$/, '');
const PS_API = () => E.PAYSTACK_API || 'https://api.paystack.co';
export const payOn = () => !!E.PAYSTACK_SECRET;
const h = f => (req, res, next) => Promise.resolve(f(req, res, next)).catch(next);
const form = express.urlencoded({ extended: false, limit: '100kb' });

// ---------- settings (Admin > Store > Settings) ----------
const DEFAULTS = {
  tiers: DEFAULT_TIERS, usd: '0',
  headline: 'Training resources for every worker in your Church',
  intro: 'Manuals, courses and done-for-you systems by Kevin Ashwe, to help you build a healthy, well-ordered Church. Pay securely and download instantly.',
  guarantee: '',
  whatsapp: '+2348062226124',
  thanks: `Thank you for your purchase. I am grateful you trusted us with your ministry.

I prayed over these materials as I wrote them. My prayer is that they bring order, peace and growth to your Church, and that your workers serve with joy.

Do not try to do everything at once. Pick one area this week, put it in place with your team, then move to the next.

If you have any question as you start, message us on WhatsApp. A real person will answer.`,
  faq: `How do I receive what I buy?
Right after payment you get a download page, and the same links by email. Everything is a digital download, so there is nothing to wait for.

How can I pay?
On the secure Paystack page: by card, bank transfer or USSD.

Can I pay from outside Nigeria?
Yes, with your bank card on the Paystack page.

I paid but did not get my download.
Reply to your receipt email and we will sort it out quickly.`,
};
let setCache = { t: 0, v: DEFAULTS };
export async function settings() {
  if (Date.now() - setCache.t < 30000) return setCache.v;
  const { rows } = await q('SELECT k, v FROM store_settings').catch(() => ({ rows: [] }));
  setCache = { t: Date.now(), v: { ...DEFAULTS, ...Object.fromEntries(rows.filter(r => r.v !== null && r.v !== '').map(r => [r.k, r.v])) } };
  return setCache.v;
}
let prodCache = { t: 0, v: [] };
export async function liveProducts() {
  if (Date.now() - prodCache.t < 30000) return prodCache.v;
  const { rows } = await q(`SELECT * FROM products WHERE active AND price_ngn IS NOT NULL ORDER BY featured DESC, sort, title`);
  prodCache = { t: Date.now(), v: rows }; return rows;
}
const forget = () => { prodCache.t = 0; setCache.t = 0; };

// ---------- cart cookie ----------
const cookies = req => Object.fromEntries(String(req.headers.cookie || '').split(';').map(c => c.trim()).filter(Boolean).map(c => { const i = c.indexOf('='); return [c.slice(0, i), (() => { try { return decodeURIComponent(c.slice(i + 1)); } catch { return ''; } })()]; }));
const cartIds = req => [...new Set(String(cookies(req).cart || '').split('.').map(Number).filter(n => Number.isInteger(n) && n > 0))].slice(0, 60);
const cookie = (res, k, v, days = 30) => res.append('Set-Cookie', `${k}=${encodeURIComponent(v)}; Path=/store; Max-Age=${v ? days * 86400 : 0}; SameSite=Lax${SITE?.startsWith('https') ? '; Secure' : ''}`);
const setCart = (res, ids) => cookie(res, 'cart', [...new Set(ids)].join('.'));

// ---------- look ----------
const PALETTE = ['#1a3a5c', '#5b2a3c', '#1f4d3a', '#3b3463', '#6a3b16', '#21474f', '#4a3a1a', '#2c3e66'];
const hue = s => PALETTE[[...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % PALETTE.length];
export const coverHtml = (p, cls = '') => p.cover
  ? `<img class="cover ${cls}" src="${esc(p.cover)}" alt="${esc(p.title)}" loading=lazy>`
  : `<div class="cover gen ${cls}" style="--c:${hue(p.category || p.title)}" role=img aria-label="${esc(p.title)}"><span class=gk>The School of the Local Church</span><span class=gt>${esc(p.title)}</span><span class=ga>Kevin Ashwe</span></div>`;
const CSS = `*{box-sizing:border-box}[hidden]{display:none!important}:root{--navy:#1a3a5c;--ink:#1b2430;--cream:#f6f3ec;--line:#e4dfd3;--gold:#b8862b;--green:#1f7a4a;--muted:#5b6573}
body{margin:0;background:var(--cream);color:var(--ink);font:16px/1.55 -apple-system,Segoe UI,Roboto,Arial,sans-serif}a{color:var(--navy)}h1,h2,h3,.serif{font-family:Georgia,'Times New Roman',serif;line-height:1.2}
.wrap{max-width:1180px;margin:auto;padding:0 18px}.top{background:#fff;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:20}.top .wrap{display:flex;align-items:center;gap:14px;height:62px}
.brand{font:700 18px Georgia,serif;color:var(--ink);text-decoration:none;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.brand small{display:block;font:12px Arial;color:var(--muted)}
.cartbtn{position:relative;display:inline-flex;align-items:center;gap:8px;background:var(--navy);color:#fff;border:0;border-radius:24px;padding:9px 16px;font:700 14px Arial;text-decoration:none;cursor:pointer}
.cartbtn b{background:#fff;color:var(--navy);border-radius:12px;min-width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;font-size:12px;padding:0 6px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:0;border-radius:10px;padding:12px 18px;font:700 15px Arial;cursor:pointer;text-decoration:none;background:var(--navy);color:#fff}
.btn.buy{background:var(--green)}.btn.ghost{background:#fff;color:var(--navy);border:1.5px solid var(--navy)}.btn.added{background:#e8f3ec;color:var(--green)}.btn.wide{width:100%;padding:15px;font-size:17px}.btn:disabled{opacity:.6}
.hero{background:linear-gradient(135deg,#132b45,#1a3a5c 60%,#24507c);color:#fff;padding:44px 0 38px}.hero h1{font-size:clamp(28px,4.6vw,46px);margin:0 0 12px;max-width:760px}.hero p{font-size:18px;max-width:640px;color:#dfe8f1;margin:0 0 18px}
.chips{display:flex;flex-wrap:wrap;gap:8px}.chip{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.25);border-radius:20px;padding:6px 12px;font-size:13px}
.offer{background:#fff7e6;border-bottom:1px solid #f0dcb0;text-align:center;padding:10px 14px;font:600 14px Arial;color:#6b4a0e}
.feat{display:grid;grid-template-columns:260px 1fr;gap:28px;align-items:center;background:#fff;border:1px solid var(--line);border-radius:16px;padding:24px;margin:28px 0}@media(max-width:760px){.feat{grid-template-columns:1fr;text-align:left}.feat .cover{max-width:220px;margin:auto}}
.feat h2{font-size:28px;margin:6px 0 10px}.feat ul{padding-left:20px;margin:10px 0 16px;columns:2;column-gap:28px}@media(max-width:760px){.feat ul{columns:1}}
.tag{display:inline-block;font:700 11px Arial;letter-spacing:.06em;text-transform:uppercase;color:var(--gold)}.badge{position:absolute;top:10px;left:10px;background:var(--gold);color:#fff;font:700 11px Arial;padding:4px 8px;border-radius:6px;z-index:2}
.filters{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0 18px}.filters button{background:#fff;border:1px solid var(--line);border-radius:20px;padding:7px 14px;font:600 13px Arial;cursor:pointer;color:var(--ink)}.filters button.on{background:var(--navy);color:#fff;border-color:var(--navy)}
.filters input{flex:1;min-width:180px;padding:9px 14px;border:1px solid var(--line);border-radius:20px;font-size:15px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:18px}@media(max-width:520px){.grid{grid-template-columns:repeat(2,1fr);gap:12px}}
.card{background:#fff;border:1px solid var(--line);border-radius:14px;overflow:hidden;display:flex;flex-direction:column;position:relative;transition:box-shadow .15s}.card:hover{box-shadow:0 6px 22px rgba(20,40,60,.1)}
.card .body{padding:12px 14px 14px;display:flex;flex-direction:column;gap:6px;flex:1}.card h3{font-size:16px;margin:0}.card h3 a{color:var(--ink);text-decoration:none}.card .short{font-size:13px;color:var(--muted);margin:0}
.card form{margin-top:auto}.card .btn{width:100%;padding:10px;font-size:14px}.price{font:700 18px Arial;color:var(--ink)}.price s{font-weight:400;color:#8a929c;font-size:14px;margin-left:6px}.price .save{color:var(--green);font-size:13px;margin-left:6px}
.cover{display:block;width:100%;aspect-ratio:3/4;object-fit:cover;background:#ddd}.cover.gen{background:linear-gradient(160deg,var(--c),#0d1824);color:#fff;display:flex;flex-direction:column;justify-content:space-between;padding:12% 10%;position:relative;text-align:center}
.cover.gen:after{content:'';position:absolute;inset:6%;border:1px solid rgba(255,255,255,.35);pointer-events:none}.gk{font:600 9px Arial;letter-spacing:.12em;text-transform:uppercase;opacity:.8}.gt{font:700 clamp(14px,2.2vw,20px)/1.2 Georgia,serif}.ga{font:600 11px Arial;letter-spacing:.1em;text-transform:uppercase;color:#e8c77f}
.section{margin:42px 0}.section h2{font-size:26px;margin:0 0 14px}.quotes{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px}.quote{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px;font:17px/1.5 Georgia,serif}.quote b{display:block;font:600 13px Arial;color:var(--muted);margin-top:10px}
.about{display:flex;gap:20px;align-items:center;background:#fff;border:1px solid var(--line);border-radius:14px;padding:20px}.about img{width:110px;height:110px;border-radius:50%;object-fit:cover}@media(max-width:600px){.about{flex-direction:column;text-align:center}}
details{background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin:8px 0}summary{font-weight:700;cursor:pointer}
.foot{border-top:1px solid var(--line);margin-top:50px;padding:24px 0 90px;font-size:13px;color:var(--muted)}
.drawer{position:fixed;inset:0;z-index:50;display:flex;justify-content:flex-end;background:rgba(10,20,30,.45)}.drawer .panel{width:min(420px,100%);height:100%;background:#fff;display:flex;flex-direction:column;box-shadow:-8px 0 30px rgba(0,0,0,.2)}
.panel header{display:flex;justify-content:space-between;align-items:center;padding:16px 18px;border-bottom:1px solid var(--line)}.panel .items{flex:1;overflow-y:auto;padding:12px 18px}.panel footer{border-top:1px solid var(--line);padding:16px 18px}
.line{display:grid;grid-template-columns:56px 1fr auto;gap:12px;align-items:center;padding:10px 0;border-bottom:1px solid #f0ece3}.line .cover{width:56px;font-size:6px;padding:8%}.line .cover .gt{font-size:8px}.line .cover .gk,.line .cover .ga{display:none}
.line .t{font-weight:600;font-size:14px}.x{background:none;border:0;color:#9a3b3b;font:600 12px Arial;cursor:pointer;padding:4px 0}
.progress{background:#f3efe6;border-radius:10px;padding:10px 12px;font-size:14px;margin:10px 0}.bar{height:8px;background:#e2dccd;border-radius:6px;overflow:hidden;margin-top:6px}.bar i{display:block;height:100%;background:var(--green)}
.sum{display:flex;justify-content:space-between;margin:4px 0}.sum.total{font:700 19px Arial;margin-top:8px}.sum.disc{color:var(--green)}
.sticky{position:fixed;left:0;right:0;bottom:0;background:#fff;border-top:1px solid var(--line);padding:10px 16px;display:flex;gap:12px;align-items:center;z-index:30;box-shadow:0 -4px 16px rgba(0,0,0,.08)}.sticky .s{flex:1;font:600 14px Arial}
.pp{display:grid;grid-template-columns:380px 1fr;gap:36px;margin:28px 0}@media(max-width:820px){.pp{grid-template-columns:1fr}.pp .cover{max-width:300px;margin:auto}}.pp h1{font-size:clamp(26px,3.6vw,38px);margin:6px 0 8px}
.pp .sub{font-size:18px;color:var(--muted);margin:0 0 14px}.pp .price{font-size:28px}.pp .acts{display:flex;gap:10px;flex-wrap:wrap;margin:16px 0}.pp .acts form{flex:1;min-width:170px}.pp .acts .btn{width:100%}
.ticks{list-style:none;padding:0;margin:12px 0}.ticks li{padding-left:26px;position:relative;margin:7px 0}.ticks li:before{content:'';position:absolute;left:2px;top:7px;width:12px;height:7px;border-left:2.5px solid var(--green);border-bottom:2.5px solid var(--green);transform:rotate(-45deg)}
.trust{display:flex;flex-wrap:wrap;gap:14px;font:13px Arial;color:var(--muted);margin:10px 0}.box{background:#fff;border:1px solid var(--line);border-radius:14px;padding:20px;margin:16px 0}
.co{display:grid;grid-template-columns:1fr 400px;gap:28px;margin:26px 0}@media(max-width:860px){.co{grid-template-columns:1fr}}label{display:block;font:600 14px Arial;margin-top:10px}
input[type=text],input[type=email],input:not([type]){width:100%;padding:13px;border:1px solid #cfd6de;border-radius:9px;font-size:16px;margin:5px 0 4px}.tick{display:flex;gap:8px;align-items:flex-start;font:13px Arial;margin:12px 0}.tick input{margin-top:3px}
.err{background:#fff3f3;border:1px solid #e0b4b4;padding:10px 12px;border-radius:9px;font-size:14px}.ok{background:#eef8f1;border:1px solid #b5dcc1;padding:10px 12px;border-radius:9px;font-size:14px}`;

function shell(req, { title, desc = '', body, image = '', jsonld = null, count = 0, extra = '', cart = true }) {
  const url = STORE() + req.originalUrl.split('?')[0], img = image ? (image.startsWith('http') ? image : STORE() + image) : STORE() + '/static/og.jpg';
  return `<!doctype html><html lang=en><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<meta name=description content="${esc(desc)}"><link rel=canonical href="${esc(url)}"><meta property=og:type content=website><meta property=og:title content="${esc(title)}"><meta property=og:description content="${esc(desc)}"><meta property=og:image content="${esc(img)}"><meta property=og:url content="${esc(url)}"><meta name=twitter:card content=summary_large_image>
<link rel=icon href=/static/icon.png><style>${CSS}</style>${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>` : ''}${extra}</head><body>
<div class=top><div class=wrap><a class=brand href=/store>The School of the Local Church<small>Training resources by Kevin Ashwe</small></a>${cart ? `<a class=cartbtn href=/store/cart data-open-cart>Cart <b data-count>${count}</b></a>` : ''}</div></div>
${body}
<div class=foot><div class=wrap>${esc(E.BRAND || 'The School of the Local Church')}${E.ADDRESS ? ', ' + esc(E.ADDRESS) : ''}. Questions? Write to ${esc(E.REPLY_TO || '')}. <a href="${SITE}/privacy">Privacy</a> &middot; <a href="${SITE}/">Free manual</a> &middot; <a href="${SITE}/blog">Articles</a></div></div>
<div class=drawer id=drawer hidden><div class=panel id=dpanel></div></div><script src="/store-assets/store.js?v=${esc(E.APP_VERSION || '1')}" defer></script></body></html>`;
}
const priceHtml = (p, cur) => { const now = priceIn(p, cur), was = compareIn(p, cur);
  return `<span class=price>${money(now, cur)}${was ? `<s>${money(was, cur)}</s><span class=save>Save ${Math.round(100 - 100 * now / was)}%</span>` : ''}</span>`; };
const addForm = (p, inCart, { label = 'Add to cart', cls = '', go = '' } = {}) => `<form method=post action=/store/add data-add><input type=hidden name=id value=${p.id}>${go ? `<input type=hidden name=go value=${go}>` : ''}<button class="btn ${inCart && !go ? 'added' : cls}">${inCart && !go ? 'In your cart' : label}</button></form>`;
const card = (p, cur, cart) => `<div class=card data-cat="${esc(p.category)}" data-q="${esc((p.title + ' ' + p.short + ' ' + p.category).toLowerCase())}">${p.bestseller ? '<span class=badge>Bestseller</span>' : compareIn(p, cur) ? '<span class=badge>On offer</span>' : ''}
<a href="/store/${esc(p.slug)}" tabindex=-1>${coverHtml(p)}</a><div class=body><span class=tag>${esc(p.category)}</span><h3><a href="/store/${esc(p.slug)}">${esc(p.title)}</a></h3>${p.short ? `<p class=short>${esc(p.short)}</p>` : ''}${priceHtml(p, cur)}${addForm(p, cart.includes(p.id))}</div></div>`;
const QUOTES = [
  ['Your teachings have encouraged me to examine my church structure and identify the skills I lack. With the materials provided, I have been able to improve myself and train my ministers effectively.', 'Bishop Felix Young, General Overseer, Greenfield Ministry, Nigeria'],
  ['Some materials can only be fully valued when you have personally experienced the problems they were designed to solve.', 'Pst Caleb, Ireland'],
  ["I've been looking for these materials for many years and I never found them until I met you.", 'Apostle Thabo Tukela, South Africa'],
];
const quotesHtml = () => `<div class=quotes>${QUOTES.map(([t, w]) => `<div class=quote>"${esc(t)}"<b>${esc(w)}</b></div>`).join('')}</div>`;
const faqHtml = s => String(s.faq || '').split(/\n\s*\n/).map(b => b.trim().split('\n')).filter(b => b.length > 1).map(([qq, ...a]) => `<details><summary>${esc(qq)}</summary><p>${esc(a.join(' '))}</p></details>`).join('');
const paras = t => String(t || '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean).map(x => `<p>${esc(x).replace(/\n/g, '<br>')}</p>`).join('');
const lines = t => String(t || '').split('\n').map(x => x.trim().replace(/^[-*]\s*/, '')).filter(Boolean);

// The sum shown in the cart and drawer, worked out by the server
async function quote(req, cur) {
  const ids = cartIds(req), all = await liveProducts(), s = await settings();
  const items = ids.map(id => all.find(p => p.id === id)).filter(Boolean);
  const code = normCode(cookies(req).coupon); let coupon = null;
  if (code) { const { rows: [c] } = await q('SELECT * FROM coupons WHERE code=$1', [code]); if (c && !couponProblem(c)) coupon = c; }
  const priced = priceCart(items, { currency: cur, tiers: parseTiers(s.tiers), coupon });
  return { items, priced, s, all, code, couponOk: !!coupon };
}
const progressHtml = (pr, s) => {
  const tiers = parseTiers(s.tiers); if (!tiers.length || !pr.count) return '';
  const top = tiers[tiers.length - 1], pctDone = Math.min(100, Math.round(100 * pr.count / top.min));
  const msg = pr.next ? `Add <b>${pr.next.need} more</b> and save <b>${pr.next.pct}%</b> on your whole order.` : `You are getting the biggest saving: <b>${top.pct}% off</b>.`;
  return `<div class=progress>${pr.source === 'tier' && pr.next ? `You are saving ${pr.pct}%. ` : ''}${msg}<div class=bar><i style="width:${pctDone}%"></i></div></div>`;
};
const sumHtml = pr => `<div class=sum><span>Subtotal (${pr.count} ${pr.count === 1 ? 'item' : 'items'})</span><span>${money(pr.subtotal, pr.currency)}</span></div>${pr.discount ? `<div class="sum disc"><span>${pr.source === 'coupon' ? `Code ${esc(pr.coupon)}` : 'Volume saving'} (${pr.pct}%)</span><span>-${money(pr.discount, pr.currency)}</span></div>` : ''}<div class="sum total"><span>Total</span><span>${money(pr.total, pr.currency)}</span></div>`;
const suggest = (all, cart, n = 3, near = []) => {
  const cats = new Set(near.map(p => p.category));
  return all.filter(p => !cart.includes(p.id)).sort((a, b) => (cats.has(b.category) - cats.has(a.category)) || (b.bestseller - a.bestseller) || (b.featured - a.featured) || a.sort - b.sort).slice(0, n);
};

export function makeStore({ page, NAV, detectCode, needsTick, limited, joinList }) {
  const pub = express.Router(), adm = express.Router(); setJoinList(joinList);
  const visitorCur = async req => { const s = await settings(), on = s.usd === '1', c = cookies(req).cur;
    return on && (c === 'USD' || c === 'NGN') ? c : currencyFor(await detectCode(req), on); };

  // Store pages opened on another address (e.g. join.kevinashwe.com/store) move to the store's own address.
  pub.use((req, res, next) => {
    if (req.method !== 'GET' || !/^\/(store(\/|$)|thank-?you\/?$)/.test(req.path) || !E.STORE_URL) return next();
    let host = ''; try { host = new URL(STORE()).host; } catch {}
    if (!host || req.get('host') === host) return next();
    res.redirect(301, STORE() + req.originalUrl);
  });
  pub.use('/store-assets', express.static(new URL('../public/store', import.meta.url).pathname, { maxAge: '1h' }));

  // ----- catalog -----
  pub.get('/store', h(async (req, res) => {
    const [all, s, cur] = [await liveProducts(), await settings(), await visitorCur(req)], cart = cartIds(req);
    const feat = all.find(p => p.featured), rest = all.filter(p => p !== feat), cats = [...new Set(rest.map(p => p.category).filter(Boolean))];
    const tiers = parseTiers(s.tiers);
    const body = `${tiers.length ? `<div class=offer>${esc(tierLine(tiers))} on your whole order.</div>` : ''}
<section class=hero><div class=wrap><h1>${esc(s.headline)}</h1><p>${esc(s.intro)}</p><div class=chips><span class=chip>Instant download</span><span class=chip>Pay by card, transfer or USSD</span><span class=chip>Trusted by Pastors in Nigeria, South Africa, Ireland and beyond</span></div></div></section>
<div class=wrap>${feat ? `<div class=feat>${coverHtml(feat)}<div><span class=tag>${feat.bestseller ? 'Our most complete resource' : esc(feat.category)}</span><h2><a href="/store/${esc(feat.slug)}" style="color:inherit;text-decoration:none">${esc(feat.title)}</a></h2><p>${esc(feat.subtitle || feat.short)}</p>${lines(feat.includes).length ? `<ul>${lines(feat.includes).slice(0, 8).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}<p>${priceHtml(feat, cur)}</p><div style="display:flex;gap:10px;flex-wrap:wrap">${addForm(feat, cart.includes(feat.id), { cls: 'buy' })}<a class="btn ghost" href="/store/${esc(feat.slug)}">See everything inside</a></div></div></div>` : ''}
${rest.length ? `<div class=section id=all><h2>All resources</h2><div class=filters><button class=on data-cat-btn="">All</button>${cats.map(c => `<button data-cat-btn="${esc(c)}">${esc(c)}</button>`).join('')}<input type=search placeholder="Search by title or topic" data-search aria-label=Search></div>
<div class=grid id=grid>${rest.map(p => card(p, cur, cart)).join('')}</div><p data-none hidden>Nothing matches that search.</p></div>` : `<div class=box><p>The store opens soon. <a href="${SITE}/">Get the free manual</a> meanwhile.</p></div>`}
<div class=section><h2>What Pastors say</h2>${quotesHtml()}</div>
<div class=section><div class=about><img src=/static/kevin.webp alt="Kevin Ashwe" loading=lazy><div><h2 style="margin:0 0 6px">About Kevin Ashwe</h2><p style="margin:0">Kevin Ashwe is a senior Pastor in Abuja, Nigeria. Through The School of the Local Church he helps Pastors build Church structures and systems that work, and train every worker to serve well.</p></div></div></div>
${s.guarantee ? `<div class="box"><b>Our promise</b><p style="margin:6px 0 0">${esc(s.guarantee)}</p></div>` : ''}<div class=section><h2>Questions</h2>${faqHtml(s)}</div></div>${await stickyHtml(req, cur)}`;
    res.set('Cache-Control', 'private, no-store').send(shell(req, { title: `Store: training resources for Pastors and Church workers | ${E.BRAND || 'The School of the Local Church'}`, desc: s.intro, body, count: cart.length,
      jsonld: { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: all.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${STORE()}/store/${p.slug}`, name: p.title })) } }));
  }));
  async function stickyHtml(req, cur) {
    const ids = cartIds(req); if (!ids.length) return '<div class=sticky data-sticky hidden><span class=s data-sticky-text></span><a class="btn buy" href=/store/cart>Checkout</a></div>';
    const { priced } = await quote(req, cur);
    return `<div class=sticky data-sticky><span class=s data-sticky-text>${priced.count} in cart, ${money(priced.total, priced.currency)}</span><a class="btn buy" href=/store/cart>Checkout</a></div>`;
  }

  // ----- cart actions (work as plain forms; store.js makes them instant) -----
  const cartJson = async (req, res, cur, ids) => { req.headers.cookie = `cart=${ids.join('.')}; coupon=${encodeURIComponent(cookies(req).coupon || '')}`; const { priced } = await quote(req, cur);
    res.json({ count: priced.count, text: `${priced.count} in cart, ${money(priced.total, priced.currency)}` }); };
  pub.post('/store/add', form, h(async (req, res) => {
    const id = +req.body.id, all = await liveProducts(), ids = cartIds(req);
    if (all.some(p => p.id === id) && !ids.includes(id)) ids.push(id);
    setCart(res, ids);
    if (req.get('Accept')?.includes('json')) return cartJson(req, res, await visitorCur(req), ids);
    res.redirect(303, req.body.go === 'cart' ? '/store/cart' : (/^\/store(\/[\w-]*)?$/.test(String(req.body.back || '')) ? req.body.back : '/store/cart'));
  }));
  pub.post('/store/remove', form, h(async (req, res) => {
    const ids = cartIds(req).filter(x => x !== +req.body.id); setCart(res, ids);
    if (req.get('Accept')?.includes('json')) return cartJson(req, res, await visitorCur(req), ids);
    res.redirect(303, '/store/cart');
  }));
  pub.get('/store/drawer', h(async (req, res) => {
    const cur = await visitorCur(req), { items, priced, s, all } = await quote(req, cur), cart = cartIds(req);
    const sug = suggest(all, cart, 2, items);
    res.set('Cache-Control', 'no-store').send(`<header><b class=serif style="font-size:20px">Your cart</b><button class=x data-close style="color:var(--ink);font-size:15px">Close</button></header><div class=items>
${items.length ? items.map(p => `<div class=line>${coverHtml(p)}<div><div class=t>${esc(p.title)}</div>${priceHtml(p, priced.currency)}</div><form method=post action=/store/remove data-remove><input type=hidden name=id value=${p.id}><button class=x>Remove</button></form></div>`).join('') : '<p>Your cart is empty.</p>'}
${progressHtml(priced, s)}${sug.length && items.length ? `<p style="font:600 13px Arial;color:var(--muted);margin:16px 0 4px">PASTORS ALSO CHOOSE</p>${sug.map(p => `<div class=line>${coverHtml(p)}<div><div class=t>${esc(p.title)}</div>${priceHtml(p, priced.currency)}</div>${addForm(p, false, { label: 'Add' })}</div>`).join('')}` : ''}</div>
<footer>${items.length ? `${sumHtml(priced)}<a class="btn buy wide" style="margin-top:12px" href=/store/cart>Checkout</a>` : '<a class="btn wide" href=/store>Browse resources</a>'}</footer>`);
  }));

  // ----- cart and checkout page -----
  async function cartPage(req, res, { error = '', values = {}, status = 200 } = {}) {
    const s0 = await settings(), usdOn = s0.usd === '1';
    if (req.query.cur && usdOn && ['USD', 'NGN'].includes(req.query.cur)) { cookie(res, 'cur', req.query.cur); req.headers.cookie = (req.headers.cookie || '') + `; cur=${req.query.cur}`; }
    let note = '';
    if (req.query.coupon !== undefined) {
      const code = normCode(req.query.coupon); const { rows: [c] } = code ? await q('SELECT * FROM coupons WHERE code=$1', [code]) : { rows: [] };
      const why = code ? couponProblem(c) : ''; cookie(res, 'coupon', why ? '' : code);
      req.headers.cookie = (req.headers.cookie || '').replace(/(^|;\s*)coupon=[^;]*/, '') + `; coupon=${why ? '' : code}`;
      note = !code ? '' : why ? `<p class=err>${esc(why)}</p>` : `<p class=ok>Code ${esc(code)} applied.</p>`;
    }
    if (req.query.o && isUuid(req.query.o)) { const { rows: [o] } = await q(`SELECT name,email,country FROM orders WHERE token=$1 AND status='pending'`, [req.query.o]); if (o) values = { ...o, ...values }; }
    const cur = await visitorCur(req), { items, priced, s, all, code, couponOk } = await quote(req, cur), cart = cartIds(req), code2 = await detectCode(req);
    let country = values.country; if (country === undefined) { try { country = code2 ? new Intl.DisplayNames(['en'], { type: 'region' }).of(code2) : ''; } catch { country = ''; } }
    const eu = needsTick(code2, country), sug = suggest(all, cart, 4, items);
    const left = items.length ? `<div class=box><h2 style="margin:0 0 6px">Your cart</h2>${items.map(p => `<div class=line>${coverHtml(p)}<div><div class=t><a href="/store/${esc(p.slug)}" style="color:inherit">${esc(p.title)}</a></div>${priceHtml(p, priced.currency)}</div><form method=post action=/store/remove><input type=hidden name=id value=${p.id}><button class=x>Remove</button></form></div>`).join('')}${progressHtml(priced, s)}</div>
${sug.length ? `<div class=box><h3 style="margin:0 0 4px">Add these too${priced.next ? ` and save ${priced.next.pct}%` : ''}</h3>${sug.map(p => `<div class=line>${coverHtml(p)}<div><div class=t>${esc(p.title)}</div>${priceHtml(p, priced.currency)}</div><form method=post action=/store/add><input type=hidden name=id value=${p.id}><input type=hidden name=back value=/store/cart><button class=btn style="padding:8px 12px;font-size:13px">Add</button></form></div>`).join('')}</div>` : ''}`
      : `<div class=box><h2 style="margin-top:0">Your cart is empty</h2><p>Browse the manuals, courses and done-for-you systems.</p><a class=btn href=/store>Go to the store</a></div>`;
    const right = !items.length ? '' : `<div class=box style="position:sticky;top:78px">${note}${error ? `<p class=err>${esc(error)}</p>` : ''}
<form method=get action=/store/cart style="display:flex;gap:8px;margin-bottom:6px"><input name=coupon placeholder="Discount code" value="${esc(couponOk ? code : '')}" style="margin:0" aria-label="Discount code"><button class="btn ghost" style="padding:10px 14px">Apply</button></form>
${usdOn ? `<p style="font:13px Arial;margin:6px 0">Pay in: ${priced.currency === 'NGN' ? '<b>Naira</b>' : '<a href="/store/cart?cur=NGN">Naira</a>'} &middot; ${priced.currency === 'USD' ? '<b>US dollars</b>' : '<a href="/store/cart?cur=USD">US dollars</a>'}</p>` : ''}
${sumHtml(priced)}
<form method=post action=/store/checkout style="margin-top:12px"><label>Full name</label><input name=name required maxlength=80 autocomplete=name value="${esc(values.name || '')}">
<label>Email (your download link is sent here)</label><input name=email type=email required maxlength=120 autocomplete=email value="${esc(values.email || '')}">
<label>Country</label><input name=country required maxlength=60 autocomplete=country-name value="${esc(country || '')}"><input type=hidden name=tz data-tz><input type=hidden name=cur value=${priced.currency}>
<label class=tick><input type=checkbox name=consent value=1 ${values.consent ? 'checked' : ''}> ${eu ? 'Send me Kevin\'s emails on Church structure, and a reminder if I do not finish this order.' : 'Also send me Kevin\'s free manual and emails on Church structure.'} You can unsubscribe at any time.</label>
<button class="btn buy wide">Pay ${money(priced.total, priced.currency)} securely</button>
<div class=trust><span>Secure payment by Paystack</span><span>Card, bank transfer or USSD</span><span>Instant download</span></div>${payOn() ? '' : '<p class=err style="margin-top:8px">Payments are being set up. Please check back soon.</p>'}</form></div>`;
    res.status(status).set('Cache-Control', 'private, no-store').send(shell(req, { title: 'Your cart', desc: 'Your cart', count: cart.length, body: `<div class=wrap><p style="margin:18px 0 0"><a href=/store>Continue shopping</a></p><div class=${items.length ? 'co' : ''}><div>${left}</div>${right ? `<div>${right}</div>` : ''}</div></div>` }));
  }
  pub.get('/store/cart', h((req, res) => cartPage(req, res)));

  pub.post('/store/checkout', form, h(async (req, res) => {
    const b = req.body, ip = clientIp(req), name = tidyName(b.name).slice(0, 80), country = String(b.country || '').trim().slice(0, 60);
    let email = String(b.email || '').trim().toLowerCase();
    const values = { name, email, country, consent: !!b.consent }, fail = m => cartPage(req, res, { error: m, values, status: 400 });
    if (!cartIds(req).length) return res.redirect(303, '/store');
    if (limited(ip, email)) return fail('Too many attempts. Please wait a little and try again.');
    if (!name) return fail('Please enter your name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail('Please enter a valid email address, for example name@gmail.com. Your download link is sent there.');
    const [lp, dom] = email.split('@');
    if (TYPOS[dom]) { values.email = lp + '@' + TYPOS[dom]; return fail(`Did you mean ${values.email}? We have corrected it. Press Pay again to continue.`); }
    if (DISPOSABLE.has(dom)) return fail('Please use a permanent email address, so your download link reaches you.');
    if (!country) return fail('Please enter your country.');
    const s = await settings(), cur = b.cur === 'USD' && s.usd === '1' ? 'USD' : b.cur === 'NGN' ? 'NGN' : await visitorCur(req);
    const { priced } = await quote(req, cur);
    if (!priced.count || priced.total <= 0) return fail('Your cart is empty.');
    if (!payOn()) return fail('Payments are being set up. Please check back soon.');
    const ref = 'ord_' + crypto.randomBytes(9).toString('hex'), code = await detectCode(req);
    const items = priced.lines.map(l => ({ id: l.id, title: l.title, slug: l.slug, tag: l.tag, price: l.price }));
    const { rows: [o] } = await q(`INSERT INTO orders(ref,email,name,country,tz,currency,items,subtotal,discount,total,coupon,consent,eu,ip) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
      [ref, email, name, country, validZone(b.tz) ? b.tz : null, priced.currency, JSON.stringify(items), priced.subtotal, priced.discount, priced.total, priced.coupon, !!b.consent, needsTick(code, country), ip]);
    let r; try {
      r = await ps('/transaction/initialize', { email, amount: subunits(priced.total), currency: priced.currency, reference: ref, callback_url: `${STORE()}/store/paid`,
        metadata: { order_ref: ref, product: 'store-order', cancel_action: `${STORE()}/store/cart?o=${o.token}`, custom_fields: [{ display_name: 'Order', variable_name: 'items', value: items.map(i => i.title).join(', ').slice(0, 250) }] } });
    } catch (e) { console.error('Paystack initialize', e.message); }
    if (!r?.status || !r.data?.authorization_url) { console.error('Paystack refused', r?.message); await q(`UPDATE orders SET note=$2 WHERE id=$1`, [o.id, String(r?.message || 'no answer').slice(0, 200)]); return fail('We could not reach the payment page just now. Please press Pay again in a moment.'); }
    res.redirect(303, r.data.authorization_url);
  }));
  // Paystack sends the buyer back here after paying
  pub.get('/store/paid', h(async (req, res) => {
    const ref = String(req.query.reference || req.query.trxref || '');
    const { rows: [o] } = /^ord_[0-9a-f]{18}$/.test(ref) ? await q('SELECT * FROM orders WHERE ref=$1', [ref]) : { rows: [] };
    if (!o) return res.redirect(303, '/store');
    if (o.status !== 'paid') await checkPayment(o).catch(e => console.error('verify', e.message));
    res.redirect(303, `/store/order/${o.token}`);
  }));
  pub.get('/store/order/:token', h(async (req, res) => {
    const { rows: [o0] } = isUuid(req.params.token) ? await q('SELECT * FROM orders WHERE token=$1', [req.params.token]) : { rows: [] };
    if (!o0) return res.status(404).send(page('<p>We could not find this order. If you paid, reply to your receipt email and we will help.</p>'));
    let o = o0;
    if (o.status === 'pending' && Date.now() - new Date(o.created_at) < 3 * 864e5) { await checkPayment(o).catch(() => {}); o = (await q('SELECT * FROM orders WHERE id=$1', [o.id])).rows[0]; }
    const paid = o.status === 'paid', all = await liveProducts(), mine = o.items.map(i => i.id), sug = suggest(all, mine, 4, o.items.map(i => all.find(p => p.id === i.id)).filter(Boolean));
    if (paid) setCart(res, cartIds(req).filter(id => !mine.includes(id)));
    const files = paid ? (await q('SELECT id, file FROM products WHERE id = ANY($1)', [mine])).rows : [];
    const hasBundle = o.items.some(i => i.tag === BUNDLE_TAG_SLUG);
    const body = `<div class=wrap style="max-width:760px">${paid ? `<div class=box style="margin-top:26px"><h1 style="margin:0 0 6px">Thank you, ${esc(firstName(o.name) || o.name)}!</h1><p>Your payment of <b>${money(o.total, o.currency)}</b> was received. Your downloads are below, and we have emailed the link to <b>${esc(o.email)}</b>. Keep that email: the link always works.</p>
${hasBundle ? '<p class=ok><b>Where to start:</b> open "The Efficient Church Structure and System Implementation Guide" (the PDF at the bottom of the main bundle folder). It shows you how to find your way around and put the materials to use.</p>' : ''}
${o.items.map(i => { const f = files.find(x => x.id === i.id); return `<div class=line style="grid-template-columns:1fr auto"><div class=t>${esc(i.title)}</div>${f?.file ? `<a class="btn buy" href="/store/dl/${o.token}/${i.id}">Download</a>` : '<span class=muted style="font-size:13px">Being prepared. We will email it to you.</span>'}</div>`; }).join('')}
<p style="font-size:14px;color:var(--muted)">On a phone? The files save to your Downloads. Large bundles come as a ZIP file: open it with your phone's Files app.</p></div>`
      : o.status === 'pending' ? `<div class=box style="margin-top:26px"><h1 style="margin-top:0">Confirming your payment...</h1><p>This usually takes a few seconds. This page refreshes by itself.</p><p style="font-size:14px">If you have not paid yet, <a href="/store/resume/${o.token}">go back to your cart</a>. If you paid and this does not change within a few minutes, reply to your receipt email or write to ${esc(E.REPLY_TO || '')}.</p></div><meta http-equiv=refresh content=6>`
      : `<div class=box style="margin-top:26px"><h1 style="margin-top:0">We are checking this order</h1><p>Please write to ${esc(E.REPLY_TO || '')} with your order number <b>${esc(o.ref.slice(4, 12).toUpperCase())}</b> and we will help you.</p></div>`}
${paid && sug.length ? `<div class=section><h2>Continue building your Church</h2><div class=grid>${sug.map(p => card(p, o.currency, [])).join('')}</div></div>` : ''}</div>`;
    res.set('Cache-Control', 'private, no-store').send(shell(req, { title: paid ? 'Your downloads' : 'Your order', desc: 'Your order', body, count: paid ? 0 : cartIds(req).length }));
  }));
  // Rebuilds the cart of an unfinished order (link in the reminder email) and opens the checkout with the details filled in.
  pub.get('/store/resume/:token', h(async (req, res) => {
    const { rows: [o] } = isUuid(req.params.token) ? await q('SELECT * FROM orders WHERE token=$1', [req.params.token]) : { rows: [] };
    if (!o) return res.redirect(303, '/store');
    if (o.status === 'paid') return res.redirect(303, `/store/order/${o.token}`);
    setCart(res, o.items.map(i => i.id)); if (o.coupon) cookie(res, 'coupon', o.coupon);
    res.redirect(303, `/store/cart?o=${o.token}`);
  }));
  pub.get('/store/dl/:token/:pid', h(async (req, res) => {
    const { rows: [o] } = isUuid(req.params.token) ? await q(`SELECT * FROM orders WHERE token=$1 AND status='paid'`, [req.params.token]) : { rows: [] };
    const pid = +req.params.pid;
    if (!o || !o.items.some(i => i.id === pid)) return res.status(404).send(page('<p>This download link is not valid. Check the link in your receipt email.</p>'));
    const { rows: [p] } = await q('SELECT slug, file, file_name FROM products WHERE id=$1', [pid]);
    if (!p?.file) return res.status(404).send(page('<p>This file is being prepared. We will email it to you shortly.</p>'));
    q('UPDATE orders SET downloads=downloads+1 WHERE id=$1', [o.id]).catch(() => {});
    res.download(path.join(PRODUCTS_DIR(), path.basename(p.file)), p.file_name || p.slug + path.extname(p.file), e => e && !res.headersSent && res.status(404).send(page('<p>The file is not available right now. Please reply to your receipt email.</p>')));
  }));

  // ----- product page (last, so /store/cart etc. win) -----
  // Thank-you page. Put https://join.kevinashwe.com/thank-you as the "redirect after purchase" link of each product on Selar.
  // Add ?p=bundle for the bundle, so buyers also see where to start.
  pub.get(['/thank-you', '/thankyou'], h(async (req, res) => {
    const s = await settings(), bundle = /bundle|structure/i.test(String(req.query.p || '')), wa = String(s.whatsapp || '').replace(/[^\d]/g, '');
    const share = `I just got training materials for my Church from Kevin Ashwe. He also gives a free manual on the 23 signs your Church needs structure: ${SITE}/`;
    const body = `<div class=wrap style="max-width:720px"><div class=box style="margin-top:28px;padding:28px">
<p style="font:700 13px Arial;letter-spacing:.08em;color:var(--green);margin:0">PAYMENT RECEIVED</p><h1 style="font-size:clamp(28px,5vw,40px);margin:8px 0 18px">Thank you, beloved.</h1>
${paras(s.thanks)}<p style="margin-top:18px">Blessings,<br><b>Kevin Ashwe</b><br>The School of the Local Church</p></div>
<div class=box><h2 style="margin-top:0">What happens now</h2><ol style="padding-left:20px;margin:0">
<li style="margin:10px 0"><b>Check your email.</b> Your download link is on its way to the email you used to pay. It can take a few minutes. If you do not see it, look in Spam or Promotions.</li>
${bundle ? '<li style="margin:10px 0"><b>Start with the guide.</b> Open "The Efficient Church Structure and System Implementation Guide" (the PDF at the bottom of the main bundle folder). It shows you how to find your way around and put the materials to use.</li>' : ''}
<li style="margin:10px 0"><b>Save your files</b> on your phone or computer, and share them with your leaders as you put them to use.</li>
<li style="margin:10px 0"><b>Need help?</b> ${wa ? `<a href="https://wa.me/${wa}?text=${encodeURIComponent('Hello, I just bought from Kevin Ashwe and I need help.')}">Message us on WhatsApp</a>` : 'Reply to your receipt email'} and we will sort it out quickly.</li></ol></div>
<div class=box><h2 style="margin-top:0">Know a Pastor who needs this?</h2><p>Send them the free manual. It may be the start of a new season for their Church.</p><a class="btn buy" href="https://wa.me/?text=${encodeURIComponent(share)}">Share on WhatsApp</a></div>
<div class=about style="margin-bottom:28px"><img src=/static/kevin.webp alt="Kevin Ashwe" loading=lazy><div><p style="margin:0">Thank you for standing with this work. Every purchase helps us train more Church workers around the world. <a href="${SITE}/blog">Read free articles</a></p></div></div></div>`;
    res.set('X-Robots-Tag', 'noindex').send(shell(req, { title: 'Thank you for your purchase', desc: 'Thank you for your purchase', body, cart: false }));
  }));
  pub.get('/store/:slug', h(async (req, res, next) => {
    const all = await liveProducts(), p = all.find(x => x.slug === req.params.slug);
    if (!p) { const { rows: [d] } = await q('SELECT 1 FROM products WHERE slug=$1', [req.params.slug]); return d ? res.redirect(302, '/store') : next(); }
    const cur = await visitorCur(req), cart = cartIds(req), s = await settings(), tiers = parseTiers(s.tiers);
    const related = suggest(all.filter(x => x.id !== p.id), cart, 4, [p]);
    const inc = lines(p.includes), aud = lines(p.audience), now = priceIn(p, cur);
    const body = `<div class=wrap><p style="margin:16px 0 0;font-size:14px"><a href=/store>Store</a> &rsaquo; ${esc(p.category)}</p><div class=pp><div>${coverHtml(p)}</div><div>
<span class=tag>${p.bestseller ? 'Bestseller' : esc(p.category)}</span><h1>${esc(p.title)}</h1>${p.subtitle ? `<p class=sub>${esc(p.subtitle)}</p>` : ''}${priceHtml(p, cur)}
<div class=acts>${addForm(p, cart.includes(p.id))}${addForm(p, false, { label: 'Buy now', cls: 'buy', go: 'cart' })}</div>
<div class=trust><span>Instant download</span><span>Secure payment by Paystack</span><span>Card, bank transfer or USSD</span>${p.format ? `<span>${esc(p.format)}</span>` : ''}</div>
${tiers.length ? `<p class=progress style="margin:8px 0">${esc(tierLine(tiers))} on your whole order.</p>` : ''}
${p.description ? paras(p.description) : p.short ? `<p>${esc(p.short)}</p>` : ''}
${inc.length ? `<h2 style="font-size:22px;margin:22px 0 4px">What is inside</h2><ul class=ticks>${inc.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
${aud.length ? `<h2 style="font-size:22px;margin:22px 0 4px">Who it is for</h2><ul class=ticks>${aud.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
${s.guarantee ? `<p class=ok>${esc(s.guarantee)}</p>` : ''}</div></div>
<div class=section><h2>What Pastors say</h2>${quotesHtml()}</div>
${related.length ? `<div class=section><h2>Pastors who chose this also chose</h2><div class=grid>${related.map(x => card(x, cur, cart)).join('')}</div></div>` : ''}</div>
<div class=sticky data-sticky-product><span class=s>${esc(p.title.length > 34 ? p.title.slice(0, 32) + '...' : p.title)}<br>${money(now, cur)}</span>${addForm(p, false, { label: 'Buy now', cls: 'buy', go: 'cart' })}</div>`;
    res.set('Cache-Control', 'private, no-store').send(shell(req, { title: `${p.title} | ${E.BRAND || 'The School of the Local Church'}`, desc: p.short || p.subtitle || p.title, image: p.cover || '', count: cart.length, body,
      jsonld: { '@context': 'https://schema.org', '@type': 'Product', name: p.title, description: p.short || p.subtitle || p.title, image: p.cover ? SITE + p.cover : undefined, brand: { '@type': 'Brand', name: 'The School of the Local Church' },
        offers: { '@type': 'Offer', price: String(now), priceCurrency: cur, availability: 'https://schema.org/InStock', url: `${STORE()}/store/${p.slug}` } } }));
  }));

  attachAdmin(adm, { page, NAV });
  return { pub, adm };
}

// ---------- Paystack ----------
async function ps(p, body) {
  const r = await fetch(PS_API() + p, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${E.PAYSTACK_SECRET}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
  return r.json();
}
// Asks Paystack whether an order was paid (used when the buyer returns, and on the order page).
async function checkPayment(o) {
  if (!payOn()) return;
  const r = await ps('/transaction/verify/' + encodeURIComponent(o.ref));
  if (r?.status && r.data?.status === 'success') await fulfil(o.ref, { amount: r.data.amount / 100, currency: r.data.currency, channel: r.data.channel }, { joinList: joinListRef });
}
// Marks an order paid exactly once: records each sale, tags the buyer (so sales emails stop for what they own), tells Meta, emails the receipt.
export async function fulfil(ref, paid, { joinList } = {}) {
  const { rows: [o] } = await q('SELECT * FROM orders WHERE ref=$1', [ref]); if (!o || o.status === 'paid') return false;
  if (!paidEnough(o, paid)) { await q(`UPDATE orders SET status='review', paid_amount=$2, note=$3 WHERE id=$1 AND status='pending'`, [o.id, paid.amount, `Paid ${paid.amount} ${paid.currency}, expected ${o.total} ${o.currency}`]); console.error('Order', ref, 'paid the wrong amount'); return false; }
  const { rows: [done] } = await q(`UPDATE orders SET status='paid', paid_at=now(), paid_amount=$2, channel=$3 WHERE id=$1 AND status<>'paid' RETURNING *`, [o.id, paid.amount, paid.channel || null]);
  if (!done) return false;
  const share = done.subtotal > 0 ? done.total / done.subtotal : 1;
  for (const i of done.items) {
    await q(`INSERT INTO purchases(subscriber_id,email,product,amount,currency,ref) VALUES((SELECT id FROM subscribers WHERE email=$1),$1,$2,$3,$4,$5) ON CONFLICT (ref) DO NOTHING`,
      [done.email, i.tag || i.slug, Math.round(i.price * share * 100) / 100, done.currency, `order:${done.ref}:${i.id}`]);
  }
  const tags = ['customer', ...done.items.map(i => 'bought-' + (i.tag || i.slug))];
  await q(`UPDATE subscribers SET tags=(SELECT ARRAY(SELECT DISTINCT unnest(coalesce(tags,'{}')||$2::text[]))) WHERE email=$1`, [done.email, tags]);
  if (done.coupon) await q('UPDATE coupons SET uses=uses+1 WHERE code=$1', [done.coupon]);
  await q(`UPDATE orders SET status='replaced' WHERE lower(email)=lower($1) AND status='pending' AND id<>$2 AND created_at>now()-interval '3 days'`, [done.email, done.id]); // no reminder for carts they then paid
  const m = receiptEmail(done, `${STORE()}/store/order/${done.token}`);
  await q(`INSERT INTO email_queue(order_id,kind,subject,html) VALUES($1,'order',$2,$3)`, [done.id, m.subject, m.body]);
  const { rows: [sub] } = await q('SELECT id FROM subscribers WHERE email=$1', [done.email]);
  if (sub) onPurchase(sub.id, { amount: +done.total, currency: done.currency, product: 'store', event_id: 'purchase-' + done.ref }).catch(console.error);
  if (done.consent && joinList) await joinList({ name: done.name, email: done.email, country: done.country, tz: done.tz, ip: done.ip }).catch(e => console.error('store list join', e.message));
  return true;
}
let joinListRef = null;
export const setJoinList = f => { joinListRef = f; };
export const fulfilFromWebhook = (ref, paid) => fulfil(ref, paid, { joinList: joinListRef });

// ---------- admin (Admin > Store) ----------
const ACSS = `body{font-family:Arial,sans-serif;background:#f6f3ec;color:#1b2430;margin:0}.w{max-width:1180px;margin:auto;padding:20px}a{color:#1a3a5c}table{border-collapse:collapse;width:100%;background:#fff;font-size:14px}td,th{border-bottom:1px solid #e4dfd3;padding:8px;text-align:left;vertical-align:middle}
input,select,textarea{width:100%;padding:10px;border:1px solid #cfd6de;border-radius:8px;font-size:15px;margin:4px 0 10px;font-family:inherit;box-sizing:border-box}label{font-weight:600;font-size:13px}.card{background:#fff;border:1px solid #e4dfd3;border-radius:12px;padding:18px;margin:14px 0}
.btn,button{display:inline-block;padding:10px 16px;border:0;border-radius:8px;background:#1a3a5c;color:#fff;font:700 14px Arial;cursor:pointer;text-decoration:none}.ghost{background:#e9edf2!important;color:#1a3a5c!important}.red{background:#a33!important}
.row{display:flex;gap:12px;flex-wrap:wrap}.row>div{flex:1;min-width:160px}.tabs a{margin-right:14px;font-weight:700}.pill{display:inline-block;padding:2px 9px;border-radius:12px;font-size:12px;font-weight:700;background:#e9edf2}.pill.on{background:#e3f3e8;color:#1f7a4a}.pill.warn{background:#fff3dc;color:#8a5a00}
.ok{background:#eef8f1;border:1px solid #b5dcc1;padding:10px;border-radius:8px}.err{background:#fff3f3;border:1px solid #e0b4b4;padding:10px;border-radius:8px}.thumb{width:44px;aspect-ratio:3/4;object-fit:cover;border-radius:4px;display:block}.tick{display:flex;gap:8px;align-items:center;font-size:14px;margin:6px 0}.tick input{width:auto;margin:0}
.cover.gen{width:44px;aspect-ratio:3/4;background:#1a3a5c;border-radius:4px;color:#fff;font-size:5px;overflow:hidden;display:block}.cover.gen span{display:none}`;
const ash = (NAV, title, body) => `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${ACSS}</style><div class=w>${NAV}<p class=tabs><a href=/admin/store>Products</a><a href=/admin/store/orders>Orders</a><a href=/admin/store/coupons>Discount codes</a><a href=/admin/store/settings>Settings</a><a href=/store target=_blank>View the store</a></p>${body}</div>`;
const num = v => { const n = parseFloat(String(v ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null; };
const slugify = t => String(t || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'item';
const IMG = /\.(jpe?g|png|webp)$/i;
async function saveUpload(req, dir, name, max) {
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, name); let size = 0;
  req.on('data', c => { size += c.length; if (size > max) req.destroy(new Error('too big')); });
  try { await pipeline(req, fs.createWriteStream(dest)); } catch (e) { fs.rmSync(dest, { force: true }); throw e; }
  if (!fs.statSync(dest).size) { fs.rmSync(dest, { force: true }); throw new Error('empty'); }
  return name;
}
function attachAdmin(adm, { NAV }) {
  const af = express.urlencoded({ extended: false, limit: '300kb' });
  const msg = req => req.query.m ? `<p class=ok>${esc(req.query.m)}</p>` : '';
  adm.get('/', h(async (req, res) => {
    const { rows } = await q(`SELECT p.*, (SELECT count(*) FROM purchases x WHERE x.ref LIKE 'order:%' AND x.product=coalesce(p.tag,p.slug)) sold FROM products p ORDER BY active DESC, featured DESC, sort, title`);
    const { rows: [st] } = await q(`SELECT count(*) FILTER (WHERE status='paid' AND paid_at>now()-interval '30 days') orders30,
      coalesce(sum(total) FILTER (WHERE status='paid' AND currency='NGN' AND paid_at>now()-interval '30 days'),0) ngn30, coalesce(sum(total) FILTER (WHERE status='paid' AND currency='USD' AND paid_at>now()-interval '30 days'),0) usd30,
      count(*) FILTER (WHERE status='pending' AND created_at>now()-interval '7 days') open7 FROM orders`);
    const warn = payOn() ? '' : `<p class=err><b>Payments are not connected yet.</b> Visitors can browse and fill their cart, but cannot pay until your Paystack secret key is on the server. See docs/store.md.</p>`;
    const ready = rows.filter(p => p.active).length, drafts = rows.length - ready;
    res.send(ash(NAV, 'Store', `<h1>Store</h1>${msg(req)}${warn}<div class=card>Last 30 days: <b>${st.orders30}</b> paid orders, <b>${money(st.ngn30, 'NGN')}</b>${+st.usd30 ? ` and <b>${money(st.usd30, 'USD')}</b>` : ''}. Unfinished carts this week: ${st.open7} (each gets one reminder email).</div>
<p><a class=btn href=/admin/store/new>Add a product</a></p><p style="font-size:14px">${ready} on sale, ${drafts} drafts. A draft appears in the store once it has a price and you tick "On sale". Add a cover image and the file buyers download.</p>
<table><tr><th></th><th>Title</th><th>Category</th><th>Price</th><th>File</th><th>Sold</th><th>Status</th></tr>${rows.map(p => `<tr><td>${coverHtml(p, 'thumb')}</td><td><a href=/admin/store/${p.id}>${esc(p.title)}</a>${p.featured ? ' <span class=pill>Featured</span>' : ''}</td><td>${esc(p.category)}</td><td>${p.price_ngn ? money(p.price_ngn, 'NGN') : '<span class="pill warn">No price</span>'}${p.price_usd ? ' / ' + money(p.price_usd, 'USD') : ''}</td><td>${p.file ? 'Yes' : '<span class="pill warn">Missing</span>'}</td><td>${p.sold}</td><td>${p.active ? '<span class="pill on">On sale</span>' : '<span class=pill>Draft</span>'}</td></tr>`).join('')}</table>`));
  }));
  const pform = (p = {}, err = '') => `<form method=post class=card>${err ? `<p class=err>${esc(err)}</p>` : ''}
<label>Title</label><input name=title required maxlength=200 value="${esc(p.title || '')}"><label>Subtitle (one line under the title)</label><input name=subtitle maxlength=300 value="${esc(p.subtitle || '')}">
<div class=row><div><label>Category</label><input name=category maxlength=60 value="${esc(p.category || '')}" list=cats></div><div><label>Web address</label><input name=slug maxlength=70 value="${esc(p.slug || '')}" placeholder="made from the title"></div><div><label>Order in the store (1 shows first)</label><input name=sort type=number value="${p.sort ?? 100}"></div></div>
<div class=row><div><label>Price in naira</label><input name=price_ngn inputmode=decimal value="${p.price_ngn ?? ''}" placeholder="e.g. 5000"></div><div><label>Old price in naira (optional, shows "Save x%")</label><input name=compare_ngn inputmode=decimal value="${p.compare_ngn ?? ''}"></div>
<div><label>Price in US dollars (optional)</label><input name=price_usd inputmode=decimal value="${p.price_usd ?? ''}"></div><div><label>Old price in dollars (optional)</label><input name=compare_usd inputmode=decimal value="${p.compare_usd ?? ''}"></div></div>
<label>Short description (on the store card, one or two sentences)</label><textarea name=short rows=2 maxlength=300>${esc(p.short || '')}</textarea>
<label>Full description (product page; leave a blank line between paragraphs)</label><textarea name=description rows=7 maxlength=8000>${esc(p.description || '')}</textarea>
<div class=row><div><label>What is inside (one per line)</label><textarea name=includes rows=6 maxlength=4000>${esc(p.includes || '')}</textarea></div><div><label>Who it is for (one per line)</label><textarea name=audience rows=6 maxlength=2000>${esc(p.audience || '')}</textarea></div></div>
<div class=row><div><label>Format (e.g. PDF, 86 pages)</label><input name=format maxlength=100 value="${esc(p.format || '')}"></div><div><label>Buyer tag (advanced: leave as it is)</label><input name=tag maxlength=60 value="${esc(p.tag || '')}"></div></div>
<label class=tick><input type=checkbox name=active value=1 ${p.active ? 'checked' : ''}> On sale (shown in the store)</label><label class=tick><input type=checkbox name=featured value=1 ${p.featured ? 'checked' : ''}> Featured at the top of the store</label><label class=tick><input type=checkbox name=bestseller value=1 ${p.bestseller ? 'checked' : ''}> Show a "Bestseller" badge</label>
<button>Save</button></form>`;
  const read = b => ({ title: String(b.title || '').trim().slice(0, 200), subtitle: String(b.subtitle || '').trim().slice(0, 300), category: String(b.category || '').trim().slice(0, 60), slug: slugify(b.slug || b.title),
    sort: parseInt(b.sort) || 100, price_ngn: num(b.price_ngn), compare_ngn: num(b.compare_ngn), price_usd: num(b.price_usd), compare_usd: num(b.compare_usd), short: String(b.short || '').trim().slice(0, 300),
    description: String(b.description || '').trim().slice(0, 8000), includes: String(b.includes || '').trim().slice(0, 4000), audience: String(b.audience || '').trim().slice(0, 2000), format: String(b.format || '').trim().slice(0, 100),
    tag: slugify(b.tag || b.slug || b.title).slice(0, 60), active: !!b.active, featured: !!b.featured, bestseller: !!b.bestseller });
  const COLS = ['title', 'subtitle', 'category', 'slug', 'sort', 'price_ngn', 'compare_ngn', 'price_usd', 'compare_usd', 'short', 'description', 'includes', 'audience', 'format', 'tag', 'active', 'featured', 'bestseller'];
  const cats = async () => `<datalist id=cats>${(await q(`SELECT DISTINCT category FROM products WHERE category<>'' ORDER BY 1`)).rows.map(r => `<option>${esc(r.category)}</option>`).join('')}</datalist>`;
  const problem = v => !v.title ? 'Please add a title.' : v.active && !v.price_ngn ? 'Add a price in naira before putting it on sale.' : '';
  adm.get('/new', h(async (req, res) => res.send(ash(NAV, 'Add a product', `<h1>Add a product</h1>${pform()}${await cats()}`))));
  adm.post('/new', af, h(async (req, res) => {
    const v = read(req.body), err = problem(v); if (err) return res.status(400).send(ash(NAV, 'Add a product', `<h1>Add a product</h1>${pform(v, err)}${await cats()}`));
    for (let i = 0; i < 20; i++) { const slug = i ? `${v.slug}-${i + 1}` : v.slug;
      const { rows: [p] } = await q(`INSERT INTO products(${COLS.join(',')}) VALUES(${COLS.map((_, j) => '$' + (j + 1)).join(',')}) ON CONFLICT(slug) DO NOTHING RETURNING id`, COLS.map(k => k === 'slug' ? slug : v[k]));
      if (p) { forget(); return res.redirect(`/admin/store/${p.id}?m=${encodeURIComponent('Saved. Now add the cover and the file.')}`); } }
    throw new Error('no free web address');
  }));
  const byId = h(async (req, res, next) => { const { rows: [p] } = /^\d{1,9}$/.test(req.params.id) ? await q('SELECT * FROM products WHERE id=$1', [req.params.id]) : { rows: [] }; if (!p) return res.status(404).send(ash(NAV, 'Not found', '<p>Product not found.</p>')); req.p = p; next(); });
  // ----- orders, coupons, settings (before /:id) -----
  adm.get('/orders', h(async (req, res) => {
    const st = ['paid', 'pending', 'review', 'replaced'].includes(req.query.s) ? req.query.s : '', qq = String(req.query.q || '').trim().toLowerCase().slice(0, 100);
    const { rows } = await q(`SELECT * FROM orders WHERE ($1='' OR status=$1) AND ($2='' OR lower(email) LIKE '%'||$2||'%' OR lower(name) LIKE '%'||$2||'%' OR ref LIKE '%'||$2||'%') ORDER BY id DESC LIMIT 300`, [st, qq]);
    res.send(ash(NAV, 'Orders', `<h1>Orders</h1>${msg(req)}<form class=row style="align-items:end"><div><label>Search</label><input name=q value="${esc(qq)}" placeholder="email, name or order number"></div><div><label>Status</label><select name=s><option value="">All</option>${['paid', 'pending', 'review'].map(x => `<option ${st === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div><div style="flex:0"><button style="margin-bottom:10px">Show</button></div></form>
<p><a href=/admin/store/orders.csv>Download all orders (Excel)</a></p><table><tr><th>Date</th><th>Order</th><th>Buyer</th><th>Country</th><th>Items</th><th>Total</th><th>Status</th></tr>${rows.map(o => `<tr><td>${new Date(o.created_at).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', dateStyle: 'medium', timeStyle: 'short' })}</td><td><a href=/admin/store/orders/${o.id}>${esc(o.ref.slice(4, 12).toUpperCase())}</a></td><td>${esc(o.name)}<br><span style="font-size:12px">${esc(o.email)}</span></td><td>${esc(o.country)}</td><td>${o.items.length}</td><td>${money(o.total, o.currency)}</td><td><span class="pill ${o.status === 'paid' ? 'on' : o.status === 'review' ? 'warn' : ''}">${o.status === 'pending' ? 'not paid' : o.status}</span></td></tr>`).join('') || '<tr><td colspan=7>No orders yet.</td></tr>'}</table>`));
  }));
  adm.get('/orders.csv', h(async (req, res) => {
    const { rows } = await q(`SELECT created_at, ref, status, name, email, country, currency, subtotal, discount, total, coupon, channel, paid_at, items FROM orders ORDER BY id`);
    const cell = v => { let s = v instanceof Date ? v.toISOString() : typeof v === 'object' && v ? v.map(i => i.title).join('; ') : String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const cols = ['created_at', 'ref', 'status', 'name', 'email', 'country', 'currency', 'subtotal', 'discount', 'total', 'coupon', 'channel', 'paid_at', 'items'];
    res.attachment('orders.csv').type('text/csv').send('﻿' + [cols.join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\r\n'));
  }));
  const oById = h(async (req, res, next) => { const { rows: [o] } = /^\d{1,9}$/.test(req.params.oid) ? await q('SELECT * FROM orders WHERE id=$1', [req.params.oid]) : { rows: [] }; if (!o) return res.status(404).send(ash(NAV, 'Not found', '<p>Order not found.</p>')); req.o = o; next(); });
  adm.get('/orders/:oid', oById, h(async (req, res) => {
    const o = req.o, link = `${STORE()}/store/order/${o.token}`;
    res.send(ash(NAV, 'Order', `<h1>Order ${esc(o.ref.slice(4, 12).toUpperCase())}</h1>${msg(req)}<div class=card><p><b>${esc(o.name)}</b>, ${esc(o.email)}, ${esc(o.country)}</p><p>Status: <b>${o.status === 'pending' ? 'not paid' : o.status}</b>${o.paid_at ? ` on ${new Date(o.paid_at).toLocaleString('en-GB', { timeZone: 'Africa/Lagos' })}` : ''}${o.channel ? ` (${esc(o.channel)})` : ''}${o.note ? `<br>Note: ${esc(o.note)}` : ''}</p>
<table>${o.items.map(i => `<tr><td>${esc(i.title)}</td><td>${money(i.price, o.currency)}</td></tr>`).join('')}<tr><td>Discount${o.coupon ? ' (' + esc(o.coupon) + ')' : ''}</td><td>-${money(o.discount, o.currency)}</td></tr><tr><td><b>Total</b></td><td><b>${money(o.total, o.currency)}</b></td></tr></table>
${o.status === 'paid' ? `<p>Download page: <a href="${link}" target=_blank style="word-break:break-all">${link}</a> (downloaded ${o.downloads} times)</p><form method=post action=/admin/store/orders/${o.id}/resend><button class=ghost>Email the download link again</button></form>`
  : `<p style="font-size:14px">Paid by bank transfer or another way outside Paystack? Mark it paid: the buyer gets their downloads and receipt at once.</p><form method=post action=/admin/store/orders/${o.id}/mark-paid onsubmit="return confirm('Mark this order as paid? Only do this when you have received the money.')"><button>Mark as paid</button></form>`}</div>`));
  }));
  adm.post('/orders/:oid/resend', oById, h(async (req, res) => { const m = receiptEmail(req.o, `${STORE()}/store/order/${req.o.token}`); await q(`INSERT INTO email_queue(order_id,kind,subject,html) VALUES($1,'order',$2,$3)`, [req.o.id, m.subject, m.body]); res.redirect(`/admin/store/orders/${req.o.id}?m=${encodeURIComponent('The download link is on its way to the buyer.')}`); }));
  adm.post('/orders/:oid/mark-paid', oById, h(async (req, res) => {
    if (req.o.status !== 'paid') { await q(`UPDATE orders SET status='pending' WHERE id=$1 AND status IN ('review','replaced')`, [req.o.id]); await fulfil(req.o.ref, { amount: +req.o.total, currency: req.o.currency, channel: 'manual' }, { joinList: joinListRef }); }
    res.redirect(`/admin/store/orders/${req.o.id}?m=${encodeURIComponent('Marked as paid. The buyer gets their download link by email.')}`);
  }));
  adm.get('/coupons', h(async (req, res) => {
    const { rows } = await q('SELECT * FROM coupons ORDER BY created_at DESC');
    res.send(ash(NAV, 'Discount codes', `<h1>Discount codes</h1>${msg(req)}<p style="font-size:14px">Give a code in a newsletter, at an event or on WhatsApp. The buyer types it in the cart. If the volume saving is bigger, they get that instead (they do not add up).</p>
<form method=post class=card><div class=row><div><label>Code</label><input name=code required maxlength=30 placeholder="e.g. PASTORS20"></div><div><label>Percent off</label><input name=percent type=number min=1 max=90 required value=10></div><div><label>Only with at least this many items</label><input name=min_items type=number min=1 value=1></div><div><label>Ends on (optional)</label><input name=expires type=date></div></div><label>Note for yourself</label><input name=note maxlength=200><button>Create code</button></form>
<table><tr><th>Code</th><th>Off</th><th>Min items</th><th>Ends</th><th>Used</th><th>Status</th><th></th></tr>${rows.map(c => `<tr><td><b>${esc(c.code)}</b><br><span style="font-size:12px">${esc(c.note)}</span></td><td>${c.percent}%</td><td>${c.min_items}</td><td>${c.expires_at ? new Date(c.expires_at).toLocaleDateString('en-GB') : ''}</td><td>${c.uses}</td><td>${couponProblem(c) ? '<span class=pill>Off</span>' : '<span class="pill on">Active</span>'}</td><td><form method=post action=/admin/store/coupons/${encodeURIComponent(c.code)}/toggle><button class=ghost>${c.active ? 'Switch off' : 'Switch on'}</button></form></td></tr>`).join('') || '<tr><td colspan=7>No codes yet.</td></tr>'}</table>`));
  }));
  adm.post('/coupons', af, h(async (req, res) => {
    const code = normCode(req.body.code), pct = Math.min(90, Math.max(1, parseInt(req.body.percent) || 0)), min = Math.max(1, parseInt(req.body.min_items) || 1), exp = /^\d{4}-\d{2}-\d{2}$/.test(req.body.expires || '') ? req.body.expires + 'T23:59:59+01:00' : null;
    if (!code) return res.redirect('/admin/store/coupons?m=' + encodeURIComponent('Please type a code.'));
    await q(`INSERT INTO coupons(code,percent,min_items,expires_at,note) VALUES($1,$2,$3,$4,$5) ON CONFLICT(code) DO UPDATE SET percent=$2,min_items=$3,expires_at=$4,note=$5,active=true`, [code, pct, min, exp, String(req.body.note || '').slice(0, 200)]);
    res.redirect('/admin/store/coupons?m=' + encodeURIComponent(`Code ${code} is ready: ${pct}% off.`));
  }));
  adm.post('/coupons/:code/toggle', h(async (req, res) => { await q('UPDATE coupons SET active=NOT active WHERE code=$1', [normCode(req.params.code)]); res.redirect('/admin/store/coupons'); }));
  adm.get('/settings', h(async (req, res) => {
    const s = await settings();
    res.send(ash(NAV, 'Store settings', `<h1>Store settings</h1>${msg(req)}<form method=post class=card><label>Headline at the top of the store</label><input name=headline maxlength=150 value="${esc(s.headline)}"><label>Introduction</label><textarea name=intro rows=3 maxlength=500>${esc(s.intro)}</textarea>
<label>Volume savings (items:percent, separated by commas). Example: 3:10,5:20,10:30 means 3 or more items 10% off, 5 or more 20%, 10 or more 30%. Leave empty for none.</label><input name=tiers maxlength=100 value="${esc(s.tiers)}">
<label class=tick><input type=checkbox name=usd value=1 ${s.usd === '1' ? 'checked' : ''}> Show US dollar prices to visitors outside Nigeria (only for products with a dollar price; your Paystack account must accept dollars)</label>
<label>Thank-you page message (shown at /thank-you after someone buys on Selar or here; blank line between paragraphs)</label><textarea name=thanks rows=9 maxlength=3000>${esc(s.thanks)}</textarea>
<label>WhatsApp number for questions (with country code)</label><input name=whatsapp maxlength=20 value="${esc(s.whatsapp)}">
<label>Your promise to buyers (optional, e.g. a refund promise). Leave empty to show nothing.</label><textarea name=guarantee rows=2 maxlength=400>${esc(s.guarantee)}</textarea>
<label>Questions and answers (question on one line, answer below it, blank line between each)</label><textarea name=faq rows=12 maxlength=4000>${esc(s.faq)}</textarea><button>Save settings</button></form>`));
  }));
  adm.post('/settings', af, h(async (req, res) => {
    const b = req.body, v = { headline: String(b.headline || '').trim().slice(0, 150), intro: String(b.intro || '').trim().slice(0, 500), tiers: parseTiers(b.tiers).map(t => `${t.min}:${t.pct}`).join(','),
      usd: b.usd ? '1' : '0', whatsapp: String(b.whatsapp || '').replace(/[^\d+]/g, '').slice(0, 20), thanks: String(b.thanks || '').replace(/\r/g, '').trim().slice(0, 3000), guarantee: String(b.guarantee || '').trim().slice(0, 400), faq: String(b.faq || '').replace(/\r/g, '').trim().slice(0, 4000) };
    if (!String(b.tiers || '').trim()) v.tiers = ' '; // stored as "none" (a blank would bring back the default)
    for (const [k, val] of Object.entries(v)) await q('INSERT INTO store_settings(k,v) VALUES($1,$2) ON CONFLICT(k) DO UPDATE SET v=$2', [k, val]);
    forget(); res.redirect('/admin/store/settings?m=' + encodeURIComponent('Saved.'));
  }));
  // ----- one product -----
  adm.get('/:id', byId, h(async (req, res) => {
    const p = req.p;
    res.send(ash(NAV, p.title, `<p><a href=/admin/store>All products</a>${p.active ? ` &middot; <a href="/store/${esc(p.slug)}" target=_blank>View in the store</a>` : ''}</p><h1>${esc(p.title)}</h1>${msg(req)}
<div class=card><div class=row><div style="flex:0 0 140px">${p.cover ? `<img src="${esc(p.cover)}" style="width:130px;border-radius:6px">` : '<p style="font-size:13px">No cover yet: the store shows a neat title cover meanwhile.</p>'}</div><div>
<label>Cover image (JPG, PNG or WebP, portrait like a book, about 900 x 1200)</label><input type=file id=cf accept="image/jpeg,image/png,image/webp"><button type=button data-up=cover data-f=cf>Upload cover</button>
<label style="display:block;margin-top:16px">The file buyers download (PDF, or ZIP for a bundle of many files). ${p.file ? `Current: <b>${esc(p.file_name || p.file)}</b>` : '<b>None yet</b>'}</label><input type=file id=ff><button type=button data-up=file data-f=ff>Upload file</button><p id=um style="font-size:14px"></p></div></div></div>
${pform(p)}${await cats()}<form method=post action=/admin/store/${p.id}/delete onsubmit="return confirm('Delete this product? Past orders keep their record. To hide it instead, untick On sale.')"><button class=red>Delete product</button></form>
<script>for(const b of document.querySelectorAll('[data-up]'))b.onclick=()=>{const f=document.getElementById(b.dataset.f).files[0],m=document.getElementById('um');if(!f){m.textContent='Choose a file first.';return}
const x=new XMLHttpRequest();x.open('POST','/admin/store/${p.id}/'+b.dataset.up+'?name='+encodeURIComponent(f.name));x.upload.onprogress=e=>{m.textContent='Uploading: '+Math.round(100*e.loaded/e.total)+'%'};x.onload=()=>{m.textContent=x.responseText;if(x.status==200)setTimeout(()=>location.reload(),900)};x.onerror=()=>{m.textContent='The upload failed. Try again.'};x.send(f)}</script>`));
  }));
  adm.post('/:id', byId, af, h(async (req, res) => {
    const v = read(req.body), err = problem(v); if (!req.body.slug) v.slug = req.p.slug; if (!req.body.tag) v.tag = req.p.tag || v.slug;
    if (err) return res.status(400).send(ash(NAV, req.p.title, `<h1>${esc(req.p.title)}</h1>${pform({ ...req.p, ...v }, err)}${await cats()}`));
    try { await q(`UPDATE products SET ${COLS.map((k, j) => `${k}=$${j + 2}`).join(',')}, updated_at=now() WHERE id=$1`, [req.p.id, ...COLS.map(k => v[k])]); }
    catch (e) { if (e.code === '23505') return res.status(400).send(ash(NAV, req.p.title, pform({ ...req.p, ...v }, 'That web address is used by another product.'))); throw e; }
    forget(); res.redirect(`/admin/store/${req.p.id}?m=${encodeURIComponent(v.active ? 'Saved. It is on sale in the store.' : 'Saved as a draft.')}`);
  }));
  adm.post('/:id/delete', byId, h(async (req, res) => { await q('DELETE FROM products WHERE id=$1', [req.p.id]); forget(); res.redirect('/admin/store?m=' + encodeURIComponent('Deleted.')); }));
  adm.post('/:id/cover', byId, h(async (req, res) => {
    const name = String(req.query.name || ''); if (!IMG.test(name)) return res.status(400).send('Please upload a JPG, PNG or WebP image.');
    const file = `${req.p.slug.slice(0, 40)}-${crypto.randomBytes(4).toString('hex')}${path.extname(name).toLowerCase().replace('.jpeg', '.jpg')}`;
    try { await saveUpload(req, path.join(MEDIA(), 'covers'), file, 10 * 1024 * 1024); } catch (e) { return res.status(400).send(e.message === 'too big' ? 'The image is too large (10 MB at most).' : 'The upload failed. Try again.'); }
    await q('UPDATE products SET cover=$2, updated_at=now() WHERE id=$1', [req.p.id, '/media/covers/' + file]); forget(); res.send('Cover uploaded.');
  }));
  adm.post('/:id/file', byId, h(async (req, res) => {
    const name = path.basename(String(req.query.name || '')).replace(/[^\w .()-]/g, '').slice(0, 120) || 'download.pdf';
    const file = `p${req.p.id}-${crypto.randomBytes(8).toString('hex')}${path.extname(name).toLowerCase()}`;
    try { await saveUpload(req, PRODUCTS_DIR(), file, 4 * 1024 * 1024 * 1024); } catch (e) { return res.status(400).send('The upload failed. Try again.'); }
    const old = req.p.file; await q('UPDATE products SET file=$2, file_name=$3, updated_at=now() WHERE id=$1', [req.p.id, file, name]);
    if (old && old !== file) fs.rm(path.join(PRODUCTS_DIR(), path.basename(old)), { force: true }, () => {});
    forget(); res.send('File uploaded. Buyers download it as "' + name + '".');
  }));
}

// ---------- worker: ask Paystack about open orders ----------
// The Paystack account's one webhook belongs to Church Workers Academy, so the store does not rely on it:
// every few minutes it asks Paystack about recent unpaid orders, so a buyer who paid and closed the page still gets the files.
export async function checkOpenOrders() {
  if (!payOn()) return 0;
  const { rows } = await q(`SELECT * FROM orders WHERE status='pending' AND created_at BETWEEN now()-interval '48 hours' AND now()-interval '2 minutes' ORDER BY id DESC LIMIT 50`);
  let n = 0; for (const o of rows) { try { await checkPayment(o); if ((await q(`SELECT status FROM orders WHERE id=$1`, [o.id])).rows[0]?.status === 'paid') n++; } catch (e) { console.error('Order check', o.ref, e.message); } }
  return n;
}

// ---------- worker: one reminder for unfinished carts ----------
import { cartReminderEmail } from './store-logic.js';
export async function queueCartReminders() {
  // People in the EU, UK or Switzerland only get it if they ticked the box.
  const { rows } = await q(`UPDATE orders o SET reminded_at=now() WHERE o.status='pending' AND o.reminded_at IS NULL AND o.created_at BETWEEN now()-interval '24 hours' AND now()-interval '1 hour'
    AND (NOT o.eu OR o.consent) AND NOT EXISTS (SELECT 1 FROM orders x WHERE lower(x.email)=lower(o.email) AND x.id>o.id)
    AND NOT EXISTS (SELECT 1 FROM subscribers s WHERE s.email=o.email AND s.status IN ('unsubscribed','suppressed')) RETURNING *`);
  for (const o of rows) { const m = cartReminderEmail(o, `${STORE()}/store/resume/${o.token}`); await q(`INSERT INTO email_queue(order_id,kind,subject,html) VALUES($1,'order',$2,$3)`, [o.id, m.subject, m.body]); }
  return rows.length;
}
// First run: the titles from docs/bundle-contents.md, as drafts.
export async function seedStore(pool) {
  const { CATALOG } = await import('./store-logic.js');
  const { rowCount: first } = await pool.query(`INSERT INTO app_flags(name) VALUES('store-seeded') ON CONFLICT DO NOTHING`);
  if (!first) return 0;
  let n = 0;
  for (const [i, [title, category, extra = {}]] of CATALOG.entries()) {
    const slug = slugify(title), r = await pool.query(`INSERT INTO products(slug,title,category,tag,subtitle,includes,featured,bestseller,sort) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(slug) DO NOTHING`,
      [slug, title, category, extra.tag || slug, extra.subtitle || '', extra.includes || '', !!extra.featured, !!extra.bestseller, extra.sort || 10 + i]);
    n += r.rowCount;
  }
  return n;
}
