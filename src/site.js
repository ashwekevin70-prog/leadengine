// kevinashwe.com: Kevin's main website (home, about, Gracedale Church, training mission, contact).
// Served by Lead Engine on the main address (the host of STORE_URL). The words live in src/site-content.js.
// On the main address only these pages, the store and shared files are served; anything else moves to the leads site (SITE).
// Built for phones on mobile data: no web fonts, no scripts, small WebP pictures.
import express from 'express';
import { esc } from './util.js';
import { SITE_CONTENT as C } from './site-content.js';
import { SECTIONS, checkAnswers, scoreAnswers, flagsFor, profileText, pastorSummary } from './assessment-logic.js';

const E = process.env;
export const MAIN = () => String(E.STORE_URL || '').replace(/\/+$/, '');
export const mainHost = () => { try { return new URL(MAIN()).host; } catch { return ''; } };
const PAGES = ['/', '/about', '/church', '/training', '/academy', '/consulting', '/consulting/assessment', '/contact'];
export const SITE_PAGES = ['/about', '/church', '/training', '/academy', '/consulting', '/consulting/assessment', '/contact']; // for the sitemap (src/blog.js)
// Paths that belong on the main address (the store and what it needs).
const KEEP = /^\/(blog(\/|$)|llms\.txt$|[a-f0-9]{32}\.txt$|store(\/|$)|store-assets\/|thank-?you\/?$|static\/|media\/covers\/|site\/|robots\.txt$|sitemap\.xml$|favicon\.ico$|health$|webhook\/)/;

const FONTS = `@font-face{font-family:Spectral;font-style:normal;font-weight:500;font-display:swap;src:url(/site/fonts/spectral-latin-500-normal.woff2) format("woff2")}
@font-face{font-family:Spectral;font-style:normal;font-weight:600;font-display:swap;src:url(/site/fonts/spectral-latin-600-normal.woff2) format("woff2")}
@font-face{font-family:Spectral;font-style:normal;font-weight:700;font-display:swap;src:url(/site/fonts/spectral-latin-700-normal.woff2) format("woff2")}
@font-face{font-family:Spectral;font-style:italic;font-weight:400;font-display:swap;src:url(/site/fonts/spectral-latin-400-italic.woff2) format("woff2")}`;

// Design: ink and antique gold on white and cool stone. Spectral (a book face) for headings, the phone's own sans for reading.
// The portrait on Home and About sits in a plain frame with a gold offset line. The Church page keeps a small gold arch mark.
const CSS = `${FONTS}
:root{--ink:#0f1e33;--royal:#1f3e6e;--gold:#b8912a;--gold-lt:#e2c46a;--gold-ink:#7d5e0e;--stone:#eceef1;--line:#d6dbe2;--text:#1c2633;--muted:#55606e;--serif:Spectral,Georgia,"Times New Roman",serif;--sans:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:#fff;color:var(--text);font:17px/1.65 var(--sans)}
a{color:var(--royal);text-decoration-thickness:1px;text-underline-offset:3px}
a:hover{color:var(--ink)}
h1,h2,h3{font-family:var(--serif);font-weight:500;color:var(--ink);margin:0;letter-spacing:-.01em}
h1{font-size:38px;line-height:1.08}
h2{font-size:30px;line-height:1.15;margin-bottom:18px}
h3{font-size:22px;line-height:1.25;margin-bottom:8px;font-weight:600}
p{margin:0 0 16px}
img{max-width:100%;height:auto;display:block}
:focus-visible{outline:3px solid var(--gold);outline-offset:3px}
.w{max-width:1120px;margin:0 auto;padding:0 20px}
.measure{max-width:64ch}
.skip{position:absolute;left:-9999px}.skip:focus{left:12px;top:12px;background:#fff;padding:8px 12px;z-index:9}

/* header */
.top{position:sticky;top:0;z-index:5;background:rgba(255,255,255,.96);border-bottom:1px solid var(--line);backdrop-filter:saturate(1.4) blur(6px)}
.top .w{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:64px}
.mark{font:700 clamp(19px,6vw,28px)/1 var(--serif);color:var(--ink);text-decoration:none;letter-spacing:-.015em;white-space:nowrap}
.mark:hover{color:var(--ink)}
.nav ul{list-style:none;margin:0;padding:0;display:flex;gap:2px}
.nav a{display:block;padding:10px 11px;color:var(--muted);text-decoration:none;font:500 15px var(--sans)}
.nav a:hover{color:var(--ink)}
.nav a[aria-current]{color:var(--ink);box-shadow:inset 0 -2px 0 var(--gold)}
.menu{display:none}
@media (max-width:1080px){.nav.full{display:none}.menu{display:block;position:relative}
 .menu summary{list-style:none;cursor:pointer;font:600 15px var(--sans);color:var(--ink);padding:10px 12px;border:1px solid var(--line);border-radius:4px;min-height:44px;display:flex;align-items:center}
 .menu summary::-webkit-details-marker{display:none}
 .menu[open] summary{border-color:var(--ink)}
 .menu ul{position:absolute;right:0;top:54px;display:block;background:#fff;border:1px solid var(--line);border-radius:6px;padding:6px;min-width:230px;box-shadow:0 18px 40px rgba(15,30,51,.16)}
 .menu a{padding:12px 14px;font-size:16px;color:var(--ink)}}

/* buttons and links */
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:50px;padding:12px 24px;border-radius:4px;background:var(--ink);color:#fff;text-decoration:none;font:600 16px var(--sans);border:0;cursor:pointer;transition:background .15s}
.btn:hover{background:var(--royal);color:#fff}
.btn.gold{background:var(--gold-lt);color:var(--ink)}.btn.gold:hover{background:#d8b650;color:var(--ink)}
.btn.ghost{background:transparent;color:var(--ink);box-shadow:inset 0 0 0 1.5px var(--ink)}.btn.ghost:hover{background:var(--ink);color:#fff}
.on-ink .btn.ghost{color:#fff;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.7)}.on-ink .btn.ghost:hover{background:#fff;color:var(--ink)}
.acts{display:flex;flex-wrap:wrap;gap:12px;margin-top:26px}
.go{font:600 16px var(--sans);color:var(--ink);text-decoration:underline;text-decoration-color:var(--gold);text-decoration-thickness:2px;text-underline-offset:5px}
.go:hover{color:var(--royal)}

/* sections */
.sec{padding:64px 0}
.sec.stone{background:var(--stone)}
.on-ink{background:var(--ink);color:#d9dfe8}.on-ink h2,.on-ink h3{color:#fff}.on-ink a:not(.btn){color:var(--gold-lt)}
.rule{width:56px;height:2px;background:var(--gold);border:0;margin:0 0 22px}
.lead{font-size:19px;line-height:1.6;color:#3a4656;max-width:58ch}
@media (min-width:900px){.sec{padding:96px 0}h1{font-size:58px}h2{font-size:38px}}

/* hero with the arch */
.hero{padding:44px 0 56px}
.hero .w{display:grid;gap:40px;align-items:center}
@media (min-width:900px){.hero{padding:72px 0 96px}.hero .w{grid-template-columns:1.15fr .85fr;gap:64px}}
.hero h1{max-width:15ch}
.hero .lead{margin-top:20px}
.arch{position:relative;max-width:420px;width:88%;justify-self:center;margin:0 18px 18px 0}
.arch:before{content:"";position:absolute;inset:18px -18px -18px 18px;border:1.5px solid var(--gold);border-radius:2px}
.arch .frame{position:relative;border-radius:2px;overflow:hidden;aspect-ratio:4/5;background:var(--stone)}
.arch img{width:100%;height:100%;object-fit:cover;object-position:50% 18%}
@media (prefers-reduced-motion:no-preference){
 .arch .frame{animation:rise 1.1s cubic-bezier(.2,.7,.2,1) both}
 .arch:before{animation:line 1.4s .35s cubic-bezier(.2,.7,.2,1) both}
 @keyframes rise{from{clip-path:inset(100% 0 0 0)}to{clip-path:inset(0 0 0 0)}}
 @keyframes line{from{opacity:0;transform:translate(-10px,-10px)}to{opacity:1;transform:none}}}

/* a line of record */
.record{font:italic 400 22px/1.5 var(--serif);color:var(--ink);max-width:44ch;margin:0 auto;text-align:center}
@media (min-width:900px){.record{font-size:28px}}

/* ledger: hairline-ruled items, not cards */
.ledger{display:grid;gap:0 56px}
@media (min-width:760px){.ledger{grid-template-columns:1fr 1fr}}
.ledger>div{border-top:1px solid var(--line);padding:26px 0 30px}
.ledger p{color:var(--muted);margin-bottom:14px}
.steps{counter-reset:s}
.steps>div h3:before{counter-increment:s;content:counter(s) ". ";color:var(--gold)}

/* free book */
.book{display:grid;gap:36px;align-items:center}
@media (min-width:760px){.book{grid-template-columns:240px 1fr;gap:64px}}
.book img{max-width:220px;border-radius:3px;transform:rotate(-3deg);box-shadow:0 2px 4px rgba(0,0,0,.3),0 26px 50px rgba(0,0,0,.45)}
.book p{max-width:52ch;font-size:18px}

/* lists */
.diamonds{list-style:none;margin:0;padding:0}
.diamonds li{position:relative;padding:12px 0 12px 26px;border-bottom:1px solid var(--line)}
.diamonds li:last-child{border-bottom:0}
.diamonds li:before{content:"";position:absolute;left:3px;top:21px;width:8px;height:8px;background:var(--gold);transform:rotate(45deg)}
.facts{list-style:none;margin:0;padding:0}
.facts li{display:grid;gap:2px;padding:16px 0;border-bottom:1px solid var(--line)}
.facts li:first-child{border-top:1px solid var(--line)}
.facts b{font:600 15px var(--sans);color:var(--ink)}.facts span{color:var(--muted)}
.on-ink .facts li{border-color:rgba(255,255,255,.16)}.on-ink .facts b{color:#fff}.on-ink .facts span{color:#c3ccd8}

.split{display:grid;gap:40px;align-items:start}
@media (min-width:900px){.split{grid-template-columns:1fr 1fr;gap:72px}.split.wide{grid-template-columns:1.35fr 1fr}.split.mid{align-items:center}}

/* quote */
.quote{margin:0 auto;border-left:2px solid var(--gold);padding:4px 0 4px 26px;max-width:860px}
.quote p{max-width:26ch}
.quote p{font:italic 400 30px/1.3 var(--serif);color:var(--ink);margin:0 0 14px}
.quote cite{font:600 15px var(--sans);font-style:normal;color:var(--muted)}
@media (min-width:900px){.quote p{font-size:40px}}

/* photos */
.photo img{width:100%;border-radius:2px}
.photo.framed{position:relative;margin:0 16px 16px 0}
.photo.framed:before{content:"";position:absolute;inset:16px -16px -16px 16px;border:1.5px solid var(--gold)}
.photo.framed img{position:relative}
figure{margin:0}figcaption{font-size:14px;color:var(--muted);margin-top:28px}

/* page heads (inner pages) */
.head{padding:52px 0 8px}
@media (min-width:900px){.head{padding:88px 0 16px}}
.head h1{max-width:18ch}
.head .lead{margin-top:18px}
.glyph{width:64px;height:80px;margin-bottom:24px;display:block}

/* academy tracks */
.tracks{display:grid;gap:0 48px}
@media (min-width:900px){.tracks{grid-template-columns:repeat(3,1fr)}}
.tracks>div{border-top:1px solid rgba(255,255,255,.2);padding:22px 0}
.tracks ul{margin:6px 0 0;padding-left:18px;color:#c3ccd8}.tracks li{margin-bottom:6px}

/* ministries family: one parent, five arms */
.family{list-style:none;margin:30px 0 0;padding:0 0 0 2px;border-left:1.5px solid var(--gold)}
.family li{position:relative;padding:22px 0 22px 30px;border-bottom:1px solid var(--line)}
.family li:last-child{border-bottom:0}
.family li:before{content:"";position:absolute;left:0;top:37px;width:18px;border-top:1.5px solid var(--gold)}
.family h3{margin:0 0 6px}.family p{color:var(--muted);margin:0 0 10px}
@media (min-width:900px){.family li{display:grid;grid-template-columns:290px 1fr 190px;gap:36px;align-items:baseline}.family .go{justify-self:end}.family p{margin:0}.family li:before{top:36px}}
.kicker{font:italic 400 19px var(--serif);color:var(--gold-ink);margin:0 0 10px}
.on-ink .kicker{color:var(--gold-lt)}
/* the School band */
.school{padding:80px 0}
.school h2{font-size:clamp(36px,7vw,60px);line-height:1.05;max-width:16ch;margin:0 0 18px}
.school .lead{color:#d9dfe8;max-width:34em}
.school .facts{margin-top:8px}
@media (min-width:900px){.school{padding:112px 0}}
.shots{display:grid;gap:40px}@media (min-width:900px){.shots{grid-template-columns:1fr 1fr;gap:56px}}
.ledger.one{grid-template-columns:1fr!important}
.road-t{font-size:26px;margin:72px 0 28px}
.road{list-style:none;margin:0;padding:0;position:relative}
.road li{position:relative;display:grid;grid-template-columns:44px 1fr;gap:16px;padding:0 0 26px;align-content:start;align-items:start}
.road li:before{content:"";position:absolute;left:21px;top:44px;bottom:0;border-left:1.5px solid var(--gold)}
.road li:last-child:before{display:none}
.road .n{width:44px;height:44px;border-radius:50%;background:var(--ink);color:var(--gold-lt);display:flex;align-items:center;justify-content:center;font:600 19px var(--serif);position:relative;z-index:1}
.road b{font:600 19px var(--serif);color:var(--ink);display:block;margin:9px 0 4px}.road p{color:var(--muted);margin:0}
@media (min-width:900px){.road{display:grid;grid-template-columns:repeat(5,1fr);gap:28px}
 .road li{grid-template-columns:1fr;gap:0;padding:0}
 .road li:before{left:44px;right:-28px;top:21px;bottom:auto;border-left:0;border-top:1.5px solid var(--gold)}
 .road b{margin-top:18px}}
.for{margin-top:64px;padding-top:40px;border-top:1px solid var(--line)}.for h3{font-size:26px;margin:0 0 14px}
.cols2{columns:1}@media (min-width:760px){.cols2{columns:2;column-gap:56px}.cols2 li{break-inside:avoid}}

/* contact */
form.contact{display:grid;gap:4px}
label{font:600 15px var(--sans);color:var(--ink);margin-top:10px}
label small{font-weight:400;color:var(--muted)}
input,select,textarea{width:100%;padding:13px 14px;border:1px solid #b9c2cd;border-radius:4px;font:16px var(--sans);background:#fff;color:var(--text);margin-top:6px}
input:focus,select:focus,textarea:focus{border-color:var(--ink);outline:2px solid var(--gold-lt);outline-offset:1px}
textarea{min-height:150px;resize:vertical}
form.contact .btn{margin-top:18px;width:100%}
.cs{max-width:720px}.cs [hidden]{display:none!important}.cs fieldset{border:0;padding:0;margin:0;min-width:0}.cs-facts{margin-top:22px}.cs .prog{display:grid;gap:8px;font:600 14px var(--sans);color:var(--muted);margin-bottom:22px;scroll-margin-top:90px}.cs .bar{height:4px;background:var(--line)}.cs .bar i{display:block;height:100%;width:0;background:var(--gold);transition:width .25s}.cs:not(.js) .prog .bar{display:none}.cs:not(.js) .step{margin-bottom:48px}.cs .step>legend{font:500 clamp(26px,5vw,32px)/1.2 var(--serif);color:var(--ink);padding:0;outline:0}.cs .intro{color:var(--muted);margin:6px 0 0}.cs .q{margin-top:24px;display:grid}.cs .q>legend{font:600 15.5px/1.4 var(--sans);color:var(--ink);padding:0}.cs label small,.cs legend small{font-weight:400;color:var(--muted)}.cs .opts{display:grid;gap:8px;margin-top:10px}.cs .opt{display:flex;gap:12px;align-items:center;border:1px solid #b9c2cd;border-radius:4px;padding:12px 14px;margin:0;font:400 16px/1.35 var(--sans);color:var(--text);background:#fff;cursor:pointer}.cs .opt input{width:20px;height:20px;margin:0;flex:0 0 20px;accent-color:var(--ink)}.cs .opt:has(input:checked){border-color:var(--ink);background:#f3f5f8;box-shadow:inset 3px 0 0 var(--gold)}.cs .opt:has(input:focus-visible){outline:2px solid var(--gold);outline-offset:1px}.cs .opts.scale{grid-template-columns:repeat(5,1fr)}.cs .scale .opt{flex-direction:column;gap:6px;padding:10px 0;font-weight:600}.cs .ends{display:flex;justify-content:space-between;gap:12px;font-size:13.5px;color:var(--muted);margin:6px 0 0}.cs .opts.multi{grid-template-columns:1fr 1fr}.cs [aria-invalid=true]{border-color:#8a1f12}.cs .navs{display:flex;gap:12px;margin-top:32px}.cs .navs .btn{flex:1}.cs .btn.ghost{background:#fff;color:var(--ink);border:1px solid var(--ink)}.cs .btn.ghost:hover{background:var(--stone)}.cs .small{font-size:14px;color:var(--muted);margin-top:16px}@media (max-width:420px){.cs .opts.multi{grid-template-columns:1fr}}
.hp{position:absolute;left:-9999px}
.err{background:#fbeceb;color:#8a1f12;border-left:3px solid #8a1f12;padding:12px 14px;font-size:15px;margin-bottom:6px}
.ok{border-left:3px solid var(--gold);padding:8px 0 8px 20px;font:italic 400 22px/1.45 var(--serif);color:var(--ink)}

/* footer */
.foot{background:var(--ink);color:#b8c3d1;padding:56px 0 28px;font-size:15px}
.foot .w{display:grid;gap:32px}
@media (min-width:900px){.foot .w{grid-template-columns:1.4fr 1fr 1fr}}
.foot .where{font-size:14px;opacity:.75;margin-top:-4px}
.foot .mark{color:#fff;font-size:28px;display:inline-block;margin-bottom:12px}
.foot h2{font:600 14px var(--sans);color:#fff;margin:0 0 12px;letter-spacing:0}
.foot ul{list-style:none;margin:0;padding:0}.foot li{margin-bottom:8px}
.foot a{color:#e3e8ef;text-decoration:none}.foot a:hover{color:var(--gold-lt);text-decoration:underline}
.foot .fine{grid-column:1/-1;border-top:1px solid #24384f;padding-top:20px;font-size:13px;color:#8796a8}.foot .fine a{color:#e3e8ef;text-decoration:underline}`;

const pic = (name, alt, { w, h, eager = false } = {}) => `<picture><source srcset="/site/${name}.webp" type="image/webp"><img src="/site/${name}.jpg" alt="${esc(alt)}" width="${w}" height="${h}"${eager ? ' fetchpriority=high' : ' loading=lazy'} decoding=async></picture>`;
const arch = (name, alt, w, h) => `<div class=arch><div class=frame>${pic(name, alt, { w, h, eager: true })}</div></div>`;
// The arch as a small mark (Church page), drawn in gold.
const GLYPH = `<svg class=glyph viewBox="0 0 64 80" aria-hidden=true><path d="M4 79V32a28 28 0 0 1 56 0v47" fill=none stroke="#b8912a" stroke-width="2"/><path d="M16 79V36a16 16 0 0 1 32 0v43" fill=none stroke="#b8912a" stroke-width="1.2" opacity=".6"/></svg>`;
const NAV = [['/about', 'About'], ['/training', 'The School'], ['/academy', 'Academy'], ['/consulting', 'Consulting'], ['/church', 'Our Church'], ['/blog', 'Blog'], [C.materials, 'Resources'], ['/contact', 'Contact']];
const navList = cur => `<ul>${NAV.map(([h, t]) => `<li><a href="${h}"${h === cur ? ' aria-current=page' : ''}>${t}</a></li>`).join('')}</ul>`;
const freeBook = () => String(E.SITE_URL || 'https://join.kevinashwe.com').replace(/\/+$/, '');
const tel = p => p.replace(/\s/g, '');

const ld = (path) => {
  const base = MAIN() || 'https://kevinashwe.com';
  const person = { '@type': 'Person', '@id': base + '/#kevin', name: C.name, url: base + '/', image: base + '/site/kevin-suit.jpg', jobTitle: 'Senior Pastor, trainer and author',
    description: C.tagline, worksFor: [{ '@id': base + '/#school' }, { '@id': base + '/#church' }], alumniOf: { '@type': 'CollegeOrUniversity', name: 'Evangel Christian University' },
    sameAs: C.social.map(s => s[1]).concat(C.academyUrl) };
  const school = { '@type': 'EducationalOrganization', '@id': base + '/#school', name: 'The School of the Local Church', foundingDate: '2009', founder: { '@id': base + '/#kevin' }, url: base + '/training',
    address: { '@type': 'PostalAddress', addressLocality: 'Wuse, Abuja', addressCountry: 'NG' }, email: C.email, telephone: C.phones[0] };
  const church = { '@type': 'Church', '@id': base + '/#church', name: 'Gracedale Church', url: base + '/church',
    address: { '@type': 'PostalAddress', addressLocality: 'Wuse, Abuja', addressRegion: 'FCT', addressCountry: 'NG' },
    openingHoursSpecification: [{ '@type': 'OpeningHoursSpecification', dayOfWeek: 'Sunday', opens: '08:00' }, { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Wednesday', opens: '18:00' }] };
  return `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [person, school, church] }).replace(/</g, '\\u003c')}</script>`;
};

export function layout({ path, title, description, body, image = 'kevin-suit' }) {
  const base = MAIN() || 'https://kevinashwe.com', url = base + (path === '/' ? '/' : path);
  return `<!doctype html><html lang=en><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name=description content="${esc(description)}"><link rel=canonical href="${esc(url)}">
<link rel=preload href="/site/fonts/spectral-latin-500-normal.woff2" as=font type="font/woff2" crossorigin>
<meta property="og:type" content=website><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(base)}/site/${image}.jpg"><meta name="twitter:card" content=summary_large_image>
<meta name=theme-color content="#0f1e33"><link rel=icon href="/static/icon.png"><link rel=apple-touch-icon href="/static/apple-touch-icon.png">
<style>${CSS}</style>${ld(path)}</head><body><a class=skip href="#main">Skip to content</a>
${siteHeader(path)}
<main id=main>${body}</main>
${siteFooter()}</body></html>`;
}

// The header, footer and styles are shared with the blog (src/blog-render.js), so every page on the main address looks the same.
export const SITE_CSS = () => CSS;
export const siteHeader = path => `<header class=top><div class=w><a class=mark href="/">Kevin Ashwe Ministries</a><nav class="nav full" aria-label=Main>${navList(path)}</nav>
<details class=menu><summary>Menu</summary><nav class=nav aria-label=Main>${navList(path)}</nav></details></div></header>`;
export const siteFooter = () => `<footer class=foot><div class=w><div><a class=mark href="/">Kevin Ashwe Ministries</a><p>Raising Pastors, Church leaders and workers who build Churches that work, grow, and last.</p><p class=where>The School of the Local Church and Gracedale Church<br>Wuse, Abuja, Nigeria</p></div>
<div><h2>Our ministries</h2><ul><li><a href="/training">The School of the Local Church</a></li><li><a href="/academy">Church Workers Academy</a></li><li><a href="${esc(C.materials)}">Books and Publications</a></li><li><a href="/consulting">Church Structure Consulting</a></li><li><a href="/church">Gracedale Church</a></li></ul><h3 style="margin-top:26px">More</h3><ul><li><a href="/about">About Kevin Ashwe</a></li><li><a href="/blog">Blog</a></li><li><a href="${esc(freeBook())}">Free book</a></li></ul></div>
<div><h2>Contact</h2><ul><li><a href="mailto:${esc(C.email)}">${esc(C.email)}</a></li>${C.phones.map(p => `<li><a href="tel:${tel(p)}">${esc(p)}</a></li>`).join('')}<li><a href="https://wa.me/${C.whatsapp}">WhatsApp</a></li>${C.social.map(([n, u]) => `<li><a href="${esc(u)}" rel="me noopener">${esc(n)}</a></li>`).join('')}</ul></div>
<p class=fine>&copy; ${new Date().getFullYear()} Kevin Ashwe Ministries. All rights reserved. <a href="${esc(freeBook())}/privacy">Privacy</a></p></div></footer>`;

// ---------- pages ----------
export function homePage() {
  const H = C.home;
  return layout({ path: '/', title: H.title, description: H.description, body: `
<section class=hero><div class=w><div><h1>${esc(H.h1)}</h1><p class=lead>${esc(H.lead)}</p>
<div class=acts><a class=btn href="/contact?topic=training">Invite me to train</a><a class="btn ghost" href="${esc(freeBook())}">${esc(H.bookButton)}</a></div></div>
${arch('kevin-suit', 'Kevin Ashwe', 900, 900)}</div></section>
<section class="sec stone"><div class=w><p class=record>${esc(H.record)}</p></div></section>
<section class=sec><div class=w><h2>${esc(H.familyTitle)}</h2><p class=lead>${esc(H.familyLead)}</p>
<ul class=family>${H.family.map(([t, d, href, more]) => `<li><h3>${esc(t)}</h3><p>${esc(d)}</p><a class=go href="${esc(href)}">${esc(more)}</a></li>`).join('')}</ul></div></section>
<section class="on-ink school"><div class=w><div class="split mid"><div><p class=kicker>${esc(H.schoolSince)}</p><h2>${esc(H.schoolTitle)}</h2><p class=lead>${esc(H.school)}</p>
<div class=acts><a class="btn gold" href="/training">${esc(H.schoolButton)}</a><a class="btn ghost" href="/contact?topic=training">Invite us to train</a></div></div>
<ul class=facts>${H.schoolFacts.map(([b, t]) => `<li><b>${esc(b)}</b><span>${esc(t)}</span></li>`).join('')}</ul></div></div></section>
<section class="sec stone"><div class=w><div class="split mid"><div><p class=kicker>${esc(H.consultKicker)}</p><h2>${esc(H.consultTitle)}</h2><p class=lead>${esc(H.consult)}</p>
<div class=acts><a class=btn href="/consulting#request">${esc(C.consulting.cta)}</a></div></div>
<div><ul class=diamonds>${H.consultItems.map(t => `<li>${esc(t)}</li>`).join('')}</ul><p style="margin-top:14px"><a class=go href="/consulting">${esc(H.consultMore)}</a></p></div></div></div></section>
<section class="sec on-ink"><div class=w><div class=book><picture><source srcset="/static/cover.webp" type="image/webp"><img src="/static/cover.jpg" alt="Cover of 23 Signs Your Church Structure or System Is Broken" width=400 height=600 loading=lazy></picture>
<div><h2>${esc(H.bookTitle)}</h2><p>${esc(H.book)}</p><div class=acts><a class="btn gold" href="${esc(freeBook())}">${esc(H.bookButton)}</a></div></div></div></div></section>
<section class=sec><div class=w><div class="split wide mid"><div><h2>${esc(H.bundleTitle)}</h2><p class=lead>${esc(H.bundleTagline)}</p><p>${esc(H.bundle)}</p><div class=acts><a class=btn href="${esc(C.bundleLink)}">${esc(H.bundleButton)}</a></div></div>
<div><h3>Inside the bundle</h3><ul class=diamonds>${H.bundleItems.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div></div>
<h3 class=road-t>${esc(H.roadTitle)}</h3><ol class=road>${H.road.map(([t, d], i) => `<li><span class=n aria-hidden=true>${i + 1}</span><div><b>Step ${i + 1}: ${esc(t)}</b><p>${esc(d)}</p></div></li>`).join('')}</ol>
<div class=for><h3>${esc(H.bundleForTitle)}</h3><ul class="diamonds cols2">${H.bundleFor.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
<div class=acts><a class=btn href="${esc(C.bundleLink)}">${esc(H.bundleButton)}</a></div></div></div></section>
<section class="sec stone"><div class=w><blockquote class=quote><p>${esc(H.quote)}</p><cite>Kevin Ashwe</cite></blockquote></div></section>
<section class=sec><div class=w><div class="split mid"><div class="photo framed">${pic('kevin-desk', 'Kevin Ashwe at his desk', { w: 600, h: 600 })}</div>
<div><h2>Pastor, trainer and author</h2><p>${esc(C.about.story[0])}</p><p>${esc(C.about.story[4])}</p><div class=acts><a class=btn href="/about">Read my story</a><a class="btn ghost" href="/church">Visit Gracedale Church</a></div></div></div></div></section>` });
}

export function aboutPage() {
  const A = C.about;
  return layout({ path: '/about', title: A.title + ' | Pastor, trainer and author', description: A.description, image: 'kevin-desk', body: `
<section class=hero><div class=w><div><h1>${esc(A.h1)}</h1><p class=lead>${esc(A.lead)}</p></div>${arch('kevin-desk', 'Kevin Ashwe at his desk', 600, 600)}</div></section>
<section class="sec stone"><div class=w><div class="split wide"><div class=measure>${A.story.map(p => `<p>${esc(p)}</p>`).join('')}<div class=acts><a class=btn href="/contact">Contact me</a><a class="btn ghost" href="/training">The School of the Local Church</a></div></div>
<div><h2>${esc(A.rolesTitle)}</h2><ul class=facts>${A.roles.map(([b, s]) => `<li><b>${esc(b)}</b><span>${esc(s)}</span></li>`).join('')}</ul>
<h2 style="margin-top:40px">${esc(A.eduTitle)}</h2><ul class=facts>${A.edu.map(([b, s]) => `<li><b>${esc(b)}</b><span>${esc(s)}</span></li>`).join('')}</ul></div></div></div></section>
<section class=sec><div class=w><h2>${esc(A.writeTitle)}</h2><hr class=rule><ul class=diamonds style="max-width:640px">${A.write.map(t => `<li>${esc(t)}</li>`).join('')}</ul><div class=acts><a class=btn href="${esc(C.materials)}">See the books and manuals</a></div></div></section>` });
}

export function churchPage() {
  const G = C.church;
  return layout({ path: '/church', title: G.title, description: G.description, body: `
<section class=head><div class=w>${GLYPH}<h1>${esc(G.h1)}</h1><p class=lead>${esc(G.lead)}</p>
<div class=acts><a class=btn href="/contact?topic=church">${esc(G.visitButton)}</a><a class="btn ghost" href="https://wa.me/${C.whatsapp}">WhatsApp us</a></div></div></section>
<section class=sec><div class=w><div class="split wide"><div class=measure>${G.story.map(p => `<p>${esc(p)}</p>`).join('')}</div>
<ul class=facts>${G.facts.map(([b, t]) => `<li><b>${esc(b)}</b><span>${esc(t)}</span></li>`).join('')}</ul></div></div></section>
<section class="sec stone"><div class=w><h2>${esc(G.valuesTitle)}</h2><hr class=rule><div class=ledger>${G.values.map(([b, s]) => `<div><h3>${esc(b)}</h3><p>${esc(s)}</p></div>`).join('')}</div></div></section>
<section class="sec on-ink"><div class=w><h2>${esc(G.visitTitle)}</h2><p class=lead style="color:#d9dfe8">${esc(G.visit)}</p>
<div class=acts><a class="btn gold" href="/contact?topic=church">${esc(G.visitButton)}</a><a class="btn ghost" href="tel:${tel(C.phones[0])}">Call ${esc(C.phones[0])}</a></div></div></section>` });
}

export function trainingPage() {
  const T = C.training;
  return layout({ path: '/training', title: T.title, description: T.description, image: 'training-group', body: `
<section class=head><div class=w><h1>${esc(T.h1)}</h1><p class=lead>${esc(T.lead)}</p>
<div class=acts><a class=btn href="/contact?topic=training">${esc(T.eventsButton)}</a></div></div></section>
<section class=sec style="padding-top:40px"><div class=w><figure><div class="photo framed">${pic('training-group', 'Church workers and leaders with Kevin Ashwe after a training', { w: 1024, h: 768 })}</div><figcaption>Church workers and leaders after a training with Kevin Ashwe.</figcaption></figure></div></section>
<section class="sec stone"><div class=w><div class="split wide"><div class=measure><h2>${esc(T.schoolTitle)}</h2>${T.school.map(p => `<p>${esc(p)}</p>`).join('')}</div>
<div><h2>${esc(T.eventsTitle)}</h2><p>${esc(T.events)}</p><a class=go href="/contact?topic=training">${esc(T.eventsButton)}</a></div></div></div></section>
<section class=sec id=consulting><div class=w><div class="split mid"><div><p class=kicker>Consulting</p><h2>${esc(T.consultingTitle)}</h2></div>
<div><p class=lead>${esc(T.consultingLead)}</p><div class=acts><a class=btn href="/consulting">${esc(T.consultingButton)}</a></div></div></div></div></section>
<section class="sec on-ink" id=academy><div class=w><h2>${esc(T.academyTitle)}</h2><p class=lead style="color:#d9dfe8">${esc(T.academy)}</p>
<div class=tracks style="margin-top:32px">${T.tracks.map(([t, list]) => `<div><h3>${esc(t)}</h3><ul>${list.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div>
<div class=acts><a class="btn gold" href="/academy">${esc(T.academyButton)}</a></div></div></section>
<section class=sec><div class=w><div class="split mid"><div><h2>${esc(T.booksTitle)}</h2><p class=lead>${esc(T.books)}</p></div><div><a class=btn href="${esc(C.materials)}">${esc(T.booksButton)}</a></div></div></div></section>` });
}

export function academyPage() {
  const A = C.academy, T = C.training, url = h => esc(C.academyUrl + h);
  return layout({ path: '/academy', title: A.title, description: A.description, image: 'training-group', body: `
<section class=head><div class=w><p class=kicker>${esc(A.kicker)}</p><h1>${esc(A.h1)}</h1><p class=lead>${esc(A.lead)}</p>
<div class=acts><a class=btn href="${url('/')}">${esc(A.cta)}</a><a class="btn ghost" href="${url('/#free')}">${esc(A.freeButton)}</a></div></div></section>
<section class="sec stone" style="margin-top:48px"><div class=w><div class="split wide"><div><h2>${esc(A.stepsTitle)}</h2><hr class=rule><div class="ledger steps one">${A.steps.map(([t, d]) => `<div><h3>${esc(t)}</h3><p>${esc(d)}</p></div>`).join('')}</div></div>
<div><ul class=facts style="margin-top:8px">${A.facts.map(([b, t]) => `<li><b>${esc(b)}</b><span>${esc(t)}</span></li>`).join('')}</ul></div></div></div></section>
<section class="sec on-ink" id=programmes><div class=w><h2>${esc(A.programmesTitle)}</h2><p class=lead style="color:#d9dfe8">${esc(A.programmesLead)}</p>
<div class=tracks style="margin-top:32px">${T.tracks.map(([t, list]) => `<div><h3>${esc(t)}</h3><ul>${list.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div>
<div class=acts><a class="btn gold" href="${url('/programmes')}">See every programme and its fees</a></div></div></section>
<section class=sec><div class=w><h2>${esc(A.portalTitle)}</h2><hr class=rule><div class=shots>${A.portal.map(([n, cap]) => `<figure><div class="photo framed"><img src="/site/${n}.webp" alt="${esc(cap)}" width=1100 height=760 loading=lazy decoding=async></div><figcaption>${esc(cap)}</figcaption></figure>`).join('')}</div></div></section>
<section class="sec stone"><div class=w><div class=split><div><h2>${esc(A.freeTitle)}</h2><p>${esc(A.free)}</p><div class=acts><a class=btn href="${url('/#free')}">${esc(A.freeButton)}</a></div></div>
<div><h2>${esc(A.pastorsTitle)}</h2><p>${esc(A.pastors)}</p><div class=acts><a class="btn ghost" href="${url('/#sponsor')}">${esc(A.pastorsButton)}</a></div></div></div></div></section>
<section class=sec><div class=w><div class="split mid"><div><h2>Ready to begin?</h2><p class=lead>Apply online, choose your intake and start studying on the first day of your intake.</p></div>
<div><div class=acts><a class=btn href="${url('/')}">${esc(A.cta)}</a><a class="btn ghost" href="${url('/#verify')}">Verify a certificate</a></div></div></div></div></section>` });
}
export function consultingPage() {
  const K = C.consulting;
  return layout({ path: '/consulting', title: K.title, description: K.description, image: 'training-group', body: `
<section class=head><div class=w><p class=kicker>${esc(K.kicker)}</p><h1>${esc(K.h1)}</h1><p class=lead>${esc(K.lead)}</p>
<div class=acts><a class=btn href="/consulting/assessment">${esc(K.cta)}</a></div></div></section>
<section class="sec stone" style="margin-top:48px"><div class=w><div class=split><div><h2>${esc(K.problemsTitle)}</h2><hr class=rule><ul class=diamonds>${K.problems.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>
<div><h2>${esc(K.forTitle)}</h2><hr class=rule><ul class=diamonds>${K.forList.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div></div></div></section>
<section class=sec><div class=w><h2>${esc(K.servicesTitle)}</h2><hr class=rule><div class=ledger>${K.services.map(([t, d]) => `<div><h3>${esc(t)}</h3><p>${esc(d)}</p></div>`).join('')}</div></div></section>
<section class="sec on-ink"><div class=w><h2>${esc(K.processTitle)}</h2><hr class=rule><div class="ledger steps">${K.process.map(([t, d]) => `<div style="border-color:rgba(255,255,255,.16)"><h3>${esc(t)}</h3><p style="color:#c3ccd8">${esc(d)}</p></div>`).join('')}</div></div></section>
<section class=sec><div class=w><div class=split><div><h2>${esc(K.receiveTitle)}</h2><hr class=rule><ul class=diamonds>${K.receive.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>
<div><h2>${esc(K.implTitle)}</h2><hr class=rule>${K.impl.map(p => `<p>${esc(p)}</p>`).join('')}</div></div></div></section>
<section class="sec stone" id=request><div class=w><div class="split wide"><div><h2>${esc(K.formTitle)}</h2><p class=lead>${esc(K.formLead)}</p><div class=acts><a class=btn href="/consulting/assessment">Start the assessment</a></div></div>
<div><h2>Prefer to talk first?</h2><ul class=facts>
<li><b>Phone</b><span>${C.phones.map(p => `<a href="tel:${tel(p)}">${esc(p)}</a>`).join('<br>')}</span></li>
<li><b>WhatsApp</b><a href="https://wa.me/${C.whatsapp}">Message us on WhatsApp</a></li>
<li><b>Email</b><a href="mailto:${esc(C.email)}">${esc(C.email)}</a></li></ul></div></div></div></section>` });
}
export function contactPage({ values = {}, error = '', sent = false } = {}) {
  const K = C.contact, v = k => esc(values[k] || '');
  const formHtml = sent ? `<p class=ok role=status>${esc(K.thanks)}</p>` : `<form class=contact method=post action="/contact" novalidate>
${error ? `<div class=err role=alert>${esc(error)}</div>` : ''}
<label for=name>Your name</label><input id=name name=name autocomplete=name required value="${v('name')}">
<label for=email>Email</label><input id=email name=email type=email autocomplete=email inputmode=email required value="${v('email')}">
<label for=phone>Phone or WhatsApp <small>(optional)</small></label><input id=phone name=phone type=tel autocomplete=tel value="${v('phone')}">
<label for=topic>What is it about?</label><select id=topic name=topic>${K.topics.map(([k, t]) => `<option value="${k}"${values.topic === k ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
<label for=message>Your message</label><textarea id=message name=message required>${v('message')}</textarea>
<div class=hp aria-hidden=true><label for=website>Leave this empty</label><input id=website name=website tabindex=-1 autocomplete=off></div>
<button class=btn type=submit>Send message</button></form>`;
  return layout({ path: '/contact', title: K.title, description: K.description, body: `
<section class=head><div class=w><h1>${esc(K.h1)}</h1><p class=lead>${esc(K.lead)}</p></div></section>
<section class=sec style="padding-top:40px"><div class=w><div class="split wide"><div>${formHtml}</div>
<div><h2>Other ways to reach us</h2><ul class=facts>
<li><b>Email</b><a href="mailto:${esc(C.email)}">${esc(C.email)}</a></li>
<li><b>Phone</b><span>${C.phones.map(p => `<a href="tel:${tel(p)}">${esc(p)}</a>`).join('<br>')}</span></li>
<li><b>WhatsApp</b><a href="https://wa.me/${C.whatsapp}">Message us on WhatsApp</a></li>
<li><b>Location</b><span>Wuse, Abuja, Nigeria</span></li>
<li><b>Follow</b><span>${C.social.map(([n, u]) => `<a href="${esc(u)}" rel="me noopener">${esc(n)}</a>`).join(', ')}</span></li></ul></div></div></div></section>` });
}

// ---------- the contact form ----------
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// The Church Structure Assessment: one form, shown one section at a time when JavaScript runs (all at once when it does not).
// Answers are kept on the device as the Pastor goes, so a dropped connection loses nothing.
const ASSESS_JS = `(function(){var f=document.getElementById('cs');if(!f)return;var K='cs-assessment-v1',steps=[].slice.call(f.querySelectorAll('fieldset.step')),i=+f.dataset.start||0,bar=document.getElementById('csbar'),cnt=document.getElementById('cscount'),back=f.querySelector('.back'),next=f.querySelector('.next'),send=f.querySelector('.send');
f.classList.add('js');
function save(){try{var o={};new FormData(f).forEach(function(v,k){if(k==='website')return;(o[k]=o[k]||[]).push(v)});o._i=i;localStorage.setItem(K,JSON.stringify(o))}catch(e){}}
function load(){try{var o=JSON.parse(localStorage.getItem(K)||'null');if(!o)return;[].forEach.call(f.elements,function(el){var v=o[el.name];if(!v||el.name==='website')return;if(el.type==='radio'||el.type==='checkbox')el.checked=v.indexOf(el.value)>-1;else el.value=v[0]});if(o._i)i=+o._i}catch(e){}}
function show(n,focus){i=Math.max(0,Math.min(steps.length-1,n));steps.forEach(function(s,j){s.hidden=j!==i});bar.style.width=Math.round((i+1)/steps.length*100)+'%';cnt.textContent='Section '+(i+1)+' of '+steps.length;back.hidden=i===0;next.hidden=i===steps.length-1;send.hidden=i!==steps.length-1;if(focus){var t=document.getElementById('cstop');t.scrollIntoView({behavior:'smooth'});steps[i].querySelector('legend').focus({preventScroll:true})}}
function ok(){var els=steps[i].querySelectorAll('input,textarea,select');for(var j=0;j<els.length;j++){if(!els[j].checkValidity()){els[j].reportValidity();return false}}return true}
if(f.dataset.restore==='1')load();
next.addEventListener('click',function(){if(ok()){show(i+1,true);save()}});
back.addEventListener('click',function(){show(i-1,true);save()});
f.addEventListener('input',save);f.addEventListener('change',save);
f.addEventListener('submit',function(e){if(!ok()){e.preventDefault();return}send.disabled=true;send.textContent='Sending...'});
show(i,false)})();`;

const qHtml = (q, a) => {
  const v = a[q.k], id = 'q_' + q.k, req = q.req ? ' required' : '', hint = q.hint ? ` <small>${esc(q.hint)}</small>` : '';
  if (q.t === 'radio' || q.t === 'scale' || q.t === 'check') {
    const type = q.t === 'check' ? 'checkbox' : 'radio', cls = q.t === 'scale' ? 'opts scale' : q.t === 'check' ? 'opts multi' : 'opts';
    const opts = q.o.map(x => { const on = Array.isArray(v) ? v.includes(x.v) : v === x.v; return `<label class=opt><input type=${type} name=${q.k} value="${esc(x.v)}"${on ? ' checked' : ''}${type === 'radio' ? req : ''}><span>${esc(q.t === 'scale' ? x.v : x.label)}</span></label>`; }).join('');
    const ends = q.t === 'scale' ? `<p class=ends><span>1 = ${esc(q.o[0].label.split(', ')[1])}</span><span>5 = ${esc(q.o[4].label.split(', ')[1])}</span></p>` : '';
    return `<fieldset class=q id=${id}><legend>${esc(q.l)}${hint}</legend><div class="${cls}">${opts}</div>${ends}</fieldset>`;
  }
  const attrs = `id=${id} name=${q.k}${req}${q.ac ? ` autocomplete=${q.ac}` : ''}`;
  const input = q.t === 'textarea' ? `<textarea ${attrs} maxlength=${q.max || 3000}>${esc(v || '')}</textarea>`
    : `<input ${attrs} type=${q.t === 'number' ? 'text' : q.t}${q.t === 'number' ? ' inputmode=numeric pattern="[0-9]*" maxlength=6' : ''}${q.t === 'email' ? ' inputmode=email' : ''} value="${esc(v || '')}">`;
  return `<div class=q><label for=${id}>${esc(q.l)}${hint}</label>${input}</div>`;
};

export function assessmentPage({ answers = {}, error = '', section = '', field = '', sent = false } = {}) {
  const K = C.consulting, start = Math.max(0, SECTIONS.findIndex(s => s.id === section));
  const body = sent ? `<section class=head><div class=w><p class=kicker>Consulting</p><h1>Thank you</h1>
<p class=ok role=status>${esc(K.assessThanks)}</p>
<div class=acts><a class=btn href="https://wa.me/${C.whatsapp}">Message us on WhatsApp</a><a class=link href="/consulting">Back to consulting</a></div></div></section>
<script>try{localStorage.removeItem('cs-assessment-v1')}catch(e){}</script>`
    : `<section class=head><div class=w><p class=kicker>Consulting</p><h1>${esc(K.assessTitle)}</h1><p class=lead>${esc(K.assessLead)}</p>
<ul class="facts cs-facts">${K.assessFacts.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div></section>
<section class=sec style="padding-top:24px"><div class=w><form class=cs id=cs method=post action="/consulting/assessment" novalidate data-start=${start} data-restore=${error ? 0 : 1}>
<div class=prog id=cstop><span id=cscount>${SECTIONS.length} sections</span><div class=bar><i id=csbar></i></div></div>
${error ? `<div class=err role=alert>${esc(error)}</div>` : ''}
${SECTIONS.map(s => `<fieldset class=step><legend tabindex=-1>${esc(s.title)}</legend>${s.intro ? `<p class=intro>${esc(s.intro)}</p>` : ''}${s.qs.map(q => qHtml(q, answers)).join('\n')}</fieldset>`).join('\n')}
<div class=hp aria-hidden=true><label for=website>Leave this empty</label><input id=website name=website tabindex=-1 autocomplete=off></div>
<div class=navs><button type=button class="btn ghost back" hidden>Back</button><button type=button class="btn next" hidden>Next</button><button type=submit class="btn send">Send the assessment</button></div>
<p class=small>${esc(K.assessPrivacy)}</p>
</form></div></section><script>${ASSESS_JS}</script>${field ? `<script>document.addEventListener('DOMContentLoaded',function(){var el=document.querySelector('[name=${field}]');if(el){el.setAttribute('aria-invalid','true')}})</script>` : ''}`;
  return layout({ path: '/consulting/assessment', title: K.assessPageTitle, description: K.assessDescription, image: 'training-group', body });
}
export function checkContact(b = {}) {
  const t = (k, n) => String(b[k] || '').trim().slice(0, n);
  const values = { name: t('name', 120), email: t('email', 200).toLowerCase(), phone: t('phone', 40), topic: C.contact.topics.some(([k]) => k === b.topic) ? b.topic : 'other', message: t('message', 5000) };
  if (String(b.website || '').trim()) return { values, spam: true };
  if (!values.name) return { values, error: 'Please tell us your name.' };
  if (!EMAIL_RE.test(values.email)) return { values, error: 'Please check your email address. We need it to reply to you.' };
  if (values.message.length < 5) return { values, error: 'Please write your message.' };
  return { values };
}

export function makeSite({ q, emailAdmin, limited, clientIp }) {
  const r = express.Router(), form = express.urlencoded({ extended: false, limit: '20kb' });
  const onMain = req => !!mainHost() && req.get('host') === mainHost();
  const send = (res, html, status = 200) => res.status(status).set('Cache-Control', 'public, max-age=300').type('html').send(html);
  r.use((req, res, next) => {
    // The blog lives on the main address: old links to the leads site's blog move there.
    if (!onMain(req)) return mainHost() && (req.method === 'GET' || req.method === 'HEAD') && /^\/(blog(\/|$)|llms\.txt$)/.test(req.path) ? res.redirect(301, MAIN() + req.originalUrl) : next();
    if (PAGES.includes(req.path) || KEEP.test(req.path)) return next();
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    res.redirect(301, freeBook() + req.originalUrl); // everything else (blog, scorecard, downloads...) lives on the leads site
  });
  r.use('/site', express.static(new URL('../public/site', import.meta.url).pathname, { maxAge: '30d' }));
  const only = f => (req, res, next) => onMain(req) ? f(req, res, next) : next();
  r.get('/', only((req, res) => send(res, homePage())));
  r.get('/about', only((req, res) => send(res, aboutPage())));
  r.get('/church', only((req, res) => send(res, churchPage())));
  r.get('/training', only((req, res) => send(res, trainingPage())));
  r.get('/academy', only((req, res) => send(res, academyPage())));
  r.get('/consulting', only((req, res) => send(res, consultingPage())));
  r.post('/consulting', only((req, res) => res.redirect(303, '/consulting/assessment'))); // the old short form
  r.get('/consulting/assessment', only((req, res) => send(res, assessmentPage())));
  const bigForm = express.urlencoded({ extended: false, limit: '64kb', parameterLimit: 300 });
  r.post('/consulting/assessment', only(bigForm), only(async (req, res, next) => {
    try {
      const nostore = (h, st = 200) => res.status(st).set('Cache-Control', 'no-store').type('html').send(h);
      const { answers, error, section, field, spam } = checkAnswers(req.body), ip = clientIp(req);
      if (spam) return nostore(assessmentPage({ sent: true }));
      if (error) return nostore(assessmentPage({ answers, error, section, field }), 400);
      if (limited(ip, answers.email)) return nostore(assessmentPage({ answers, error: 'Too many requests in a short time. Please wait a little, or send us a WhatsApp message.', section: 'readiness' }), 429);
      const scores = scoreAnswers(answers), flags = flagsFor(answers);
      const { rows: [row] } = await q(`INSERT INTO assessments(name,email,phone,church,place,answers,scores,flags,ip) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
        [answers.name, answers.email, answers.phone, answers.church, answers.place, JSON.stringify(answers), JSON.stringify(scores), JSON.stringify(flags), ip]);
      const text = `New Church Structure Assessment from kevinashwe.com\n\n${profileText(answers, scores, flags)}\n\nSee it in admin: ${freeBook()}/admin/assessments/${row.id}\nReply to this email to answer ${answers.name}.`;
      emailAdmin(`Assessment: ${answers.church}, ${answers.place} (${scores.overall ?? '-'}/100)`, `<pre style="font:15px/1.5 Arial,sans-serif;white-space:pre-wrap">${esc(text)}</pre>`, text, undefined, answers.email).catch(e => console.error('Assessment email failed', e.message));
      const sum = pastorSummary(answers, scores, flags); // the Pastor's own short summary; replies come to you
      emailAdmin(sum.subject, sum.html, sum.text, answers.email, process.env.REPLY_TO).catch(e => console.error('Assessment summary to Pastor failed', e.message));
      nostore(assessmentPage({ sent: true }));
    } catch (e) { next(e); }
  }));
  r.get('/contact', only((req, res) => send(res, contactPage({ values: { topic: String(req.query.topic || '') } }))));
  r.post('/contact', only(form), only(async (req, res, next) => {
    try {
      const { values, error, spam } = checkContact(req.body), ip = clientIp(req);
      if (spam) return res.status(200).set('Cache-Control', 'no-store').type('html').send(contactPage({ sent: true }));
      if (error) return res.status(400).set('Cache-Control', 'no-store').type('html').send(contactPage({ values, error }));
      if (limited(ip, values.email)) return res.status(429).set('Cache-Control', 'no-store').type('html').send(contactPage({ values, error: 'Too many messages in a short time. Please wait a little, or send us a WhatsApp message.' }));
      await q('INSERT INTO site_messages(name,email,phone,topic,message,ip) VALUES($1,$2,$3,$4,$5,$6)', [values.name, values.email, values.phone, values.topic, values.message, ip]);
      const topic = (C.contact.topics.find(([k]) => k === values.topic) || [, 'Something else'])[1];
      const text = `New message from kevinashwe.com\n\nName: ${values.name}\nEmail: ${values.email}\nPhone: ${values.phone || '-'}\nAbout: ${topic}\n\n${values.message}\n\nReply to this email to answer ${values.name}.`;
      emailAdmin(`Website message: ${topic} (${values.name})`, `<pre style="font:15px/1.5 Arial,sans-serif;white-space:pre-wrap">${esc(text)}</pre>`, text, undefined, values.email).catch(e => console.error('Contact email failed', e.message));
      res.status(200).set('Cache-Control', 'no-store').type('html').send(contactPage({ sent: true }));
    } catch (e) { next(e); }
  }));
  return r;
}
