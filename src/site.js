// kevinashwe.com: Kevin's main website (home, about, Gracedale Church, training mission, contact).
// Served by Lead Engine on the main address (the host of STORE_URL). The words live in src/site-content.js.
// On the main address only these pages, the store and shared files are served; anything else moves to the leads site (SITE).
// Built for phones on mobile data: no web fonts, no scripts, small WebP pictures.
import express from 'express';
import { esc } from './util.js';
import { SITE_CONTENT as C } from './site-content.js';

const E = process.env;
export const MAIN = () => String(E.STORE_URL || '').replace(/\/+$/, '');
export const mainHost = () => { try { return new URL(MAIN()).host; } catch { return ''; } };
const PAGES = ['/', '/about', '/church', '/training', '/contact'];
// Paths that belong on the main address (the store and what it needs).
const KEEP = /^\/(store(\/|$)|store-assets\/|thank-?you\/?$|static\/|media\/covers\/|site\/|robots\.txt$|sitemap\.xml$|favicon\.ico$|health$|webhook\/)/;

const CSS = `*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
@media (prefers-reduced-motion:no-preference){html{scroll-behavior:smooth}}
body{margin:0;background:#f6f3ec;color:#1b2430;font:17px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif}
a{color:#1a3a5c;text-underline-offset:3px}
h1,h2,h3{font-family:Georgia,"Times New Roman",serif;font-weight:600;line-height:1.2;margin:0;color:#14283f}
h1{font-size:32px}h2{font-size:26px;margin-bottom:14px}h3{font-size:19px;margin-bottom:6px}
p{margin:0 0 14px}
img{max-width:100%;height:auto;display:block}
.w{max-width:1080px;margin:0 auto;padding:0 18px}
.skip{position:absolute;left:-9999px}.skip:focus{left:12px;top:12px;background:#fff;padding:8px 12px;z-index:9}
header{background:#14283f;color:#fff;position:sticky;top:0;z-index:5}
header .w{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:60px}
.brand{color:#fff;text-decoration:none;font:700 19px Georgia,serif;letter-spacing:.01em;white-space:nowrap}
.brand span{color:#ffcf33}
nav ul{list-style:none;margin:0;padding:0;display:flex;gap:4px;flex-wrap:wrap}
nav a{color:#e9eef4;text-decoration:none;font:600 15px Arial,sans-serif;padding:10px 10px;border-radius:6px;display:block}
nav a:hover,nav a[aria-current]{color:#fff;background:rgba(255,255,255,.1)}
nav a[aria-current]{box-shadow:inset 0 -3px 0 #ffcf33}
details.menu{display:none}
@media (max-width:820px){nav.full{display:none}details.menu{display:block;position:relative}
 details.menu summary{list-style:none;cursor:pointer;color:#fff;font:600 15px Arial,sans-serif;padding:10px 14px;border:1px solid rgba(255,255,255,.35);border-radius:8px;min-height:44px;display:flex;align-items:center}
 details.menu summary::-webkit-details-marker{display:none}
 details.menu ul{position:absolute;right:0;top:52px;background:#14283f;border-radius:10px;padding:8px;min-width:220px;display:block;box-shadow:0 12px 30px rgba(0,0,0,.3)}
 details.menu a{padding:12px 14px;font-size:16px}}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:12px 22px;border-radius:8px;background:#1a3a5c;color:#fff;text-decoration:none;font:700 16px Arial,sans-serif;border:0;cursor:pointer}
.btn:hover{background:#14283f}
.btn.gold{background:#ffcf33;color:#14283f}.btn.gold:hover{background:#f2c02a}
.btn.line{background:transparent;color:#1a3a5c;box-shadow:inset 0 0 0 2px #1a3a5c}
.btns{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}
.eyebrow{display:inline-block;font:700 12px/1 Arial,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:#1a3a5c;border-bottom:3px solid #ffcf33;padding-bottom:5px;margin-bottom:14px}
.lead{font-size:19px;color:#2a3f57;max-width:60ch}
section{padding:44px 0}
section.alt{background:#fff}
section.navy{background:#14283f;color:#e9eef4}section.navy h2,section.navy h3{color:#fff}section.navy .card h3{color:#14283f}section.navy a:not(.btn){color:#ffcf33}
.hero{padding:36px 0 40px}
.hero .w{display:grid;gap:26px;align-items:center}
@media (min-width:820px){.hero .w{grid-template-columns:1.25fr 1fr}h1{font-size:42px}}
.portrait{border-radius:14px;overflow:hidden;box-shadow:0 2px 4px rgba(20,40,63,.1),0 18px 40px rgba(20,40,63,.22);border-bottom:8px solid #ffcf33;max-width:440px;justify-self:center;width:100%}
.stats{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin-top:26px}
@media (min-width:820px){.stats{grid-template-columns:repeat(4,1fr)}}
.stat{background:#fff;border-radius:10px;padding:14px;border-top:4px solid #1a3a5c}
.stat b{display:block;font:700 22px Georgia,serif;color:#14283f}.stat span{font-size:14px;color:#4a5a6c}
.cards{display:grid;gap:16px}
@media (min-width:700px){.cards{grid-template-columns:repeat(2,1fr)}}
@media (min-width:1000px){.cards.four{grid-template-columns:repeat(4,1fr)}}
.card{background:#fff;border-radius:12px;padding:20px;box-shadow:0 1px 2px rgba(20,40,63,.08),0 6px 18px rgba(20,40,63,.08);display:flex;flex-direction:column}
section.alt .card{background:#f6f3ec;box-shadow:none}
.card p{color:#2a3f57;font-size:16px;flex:1}
.card a.more{font:700 15px Arial,sans-serif;text-decoration:none}.card a.more:after{content:" \\2192"}
.split{display:grid;gap:26px;align-items:start}
@media (min-width:820px){.split{grid-template-columns:1fr 1fr}.split.wide{grid-template-columns:1.4fr 1fr}}
.photo{border-radius:12px;overflow:hidden;box-shadow:0 10px 28px rgba(20,40,63,.18)}
.gallery{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}
.gallery .big{grid-column:1/-1}
.gallery img{border-radius:10px;width:100%;height:100%;object-fit:cover}
.list{list-style:none;margin:0;padding:0}
.list li{padding:12px 0;border-bottom:1px solid #e4ddcf}.list li:last-child{border:0}
.list b{display:block;color:#14283f}.list span{color:#4a5a6c;font-size:15px}
.ticks{list-style:none;margin:0;padding:0;columns:2;column-gap:24px}
.ticks li{padding-left:24px;position:relative;margin-bottom:8px;break-inside:avoid;font-size:16px}
.ticks li:before{content:"";position:absolute;left:2px;top:9px;width:10px;height:10px;border-radius:50%;background:#ffcf33;box-shadow:0 0 0 2px #1a3a5c}
@media (max-width:520px){.ticks{columns:1}}
blockquote{margin:0;font:italic 600 24px/1.35 Georgia,serif;color:#fff;max-width:30ch}
blockquote:before{content:"\\201C";color:#ffcf33;font-size:60px;line-height:0;vertical-align:-24px;margin-right:4px}
.book{display:grid;gap:20px;align-items:center}
@media (min-width:700px){.book{grid-template-columns:200px 1fr}}
.book img{border-radius:6px;box-shadow:0 10px 28px rgba(0,0,0,.35);max-width:200px}
.track h3{font-size:17px}.track ul{margin:6px 0 0;padding-left:20px;font-size:15px;color:#2a3f57}
form.contact{background:#fff;border-radius:12px;padding:22px;box-shadow:0 1px 2px rgba(20,40,63,.08),0 8px 24px rgba(20,40,63,.1);border-top:8px solid #ffcf33}
label{display:block;font:700 15px Arial,sans-serif;margin:0 0 6px;color:#14283f}
label small{font-weight:400;color:#66727f}
input,select,textarea{width:100%;padding:13px;margin:0 0 14px;border:1px solid #b9c3ce;border-radius:8px;font:16px Arial,sans-serif;background:#fff;color:#1b2430}
input:focus,select:focus,textarea:focus,.btn:focus-visible,a:focus-visible,summary:focus-visible{outline:3px solid #ffcf33;outline-offset:2px}
textarea{min-height:140px;resize:vertical}
.hp{position:absolute;left:-9999px}
.err{background:#fdecea;color:#8a1f12;border-radius:8px;padding:12px 14px;margin-bottom:14px;font-size:15px}
.ok{background:#e8f4ec;color:#1d5c34;border-radius:12px;padding:20px;font-size:17px}
.ways a{font-weight:700}
footer{background:#0f1f33;color:#b9c6d4;padding:34px 0 24px;font-size:15px}
footer .w{display:grid;gap:20px}
@media (min-width:820px){footer .w{grid-template-columns:1.3fr 1fr 1fr}}
footer h3{color:#fff;font-size:16px;font-family:Arial,sans-serif;margin-bottom:10px}
footer a{color:#e9eef4}footer ul{list-style:none;padding:0;margin:0}footer li{margin-bottom:6px}
footer .fine{grid-column:1/-1;border-top:1px solid #24384f;padding-top:16px;font-size:13px}`;

const pic = (name, alt, { w, h, eager = false } = {}) => `<picture><source srcset="/site/${name}.webp" type="image/webp"><img src="/site/${name}.jpg" alt="${esc(alt)}" width="${w}" height="${h}"${eager ? ' fetchpriority=high' : ' loading=lazy'} decoding=async></picture>`;
const NAV = [['/', 'Home'], ['/about', 'About'], ['/church', 'Our Church'], ['/training', 'Training'], ['/store', 'Resources'], ['/contact', 'Contact']];
const navList = cur => `<ul>${NAV.map(([h, t]) => `<li><a href="${h}"${h === cur ? ' aria-current=page' : ''}>${t}</a></li>`).join('')}</ul>`;
const freeBook = () => String(E.SITE_URL || 'https://join.kevinashwe.com').replace(/\/+$/, '');

const ld = (path) => {
  const base = MAIN() || 'https://kevinashwe.com';
  const person = { '@type': 'Person', '@id': base + '/#kevin', name: C.name, url: base + '/', image: base + '/site/kevin-suit.jpg', jobTitle: 'Senior Pastor, trainer and author',
    description: C.tagline, worksFor: [{ '@id': base + '/#school' }, { '@id': base + '/#church' }], alumniOf: { '@type': 'CollegeOrUniversity', name: 'Evangel Christian University' },
    sameAs: C.social.map(s => s[1]).concat(C.academy) };
  const school = { '@type': 'EducationalOrganization', '@id': base + '/#school', name: 'The School of the Local Church', foundingDate: '2009', founder: { '@id': base + '/#kevin' }, url: base + '/training',
    address: { '@type': 'PostalAddress', addressLocality: 'Bwari, Abuja', addressCountry: 'NG' }, email: C.email, telephone: C.phones[0] };
  const church = { '@type': 'Church', '@id': base + '/#church', name: 'Gracedale Church', alternateName: 'WORDLife Assembly', url: base + '/church',
    address: { '@type': 'PostalAddress', addressLocality: 'Bwari, Abuja', addressRegion: 'FCT', addressCountry: 'NG' } };
  return `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [person, school, church, { '@type': 'WebPage', url: base + (path === '/' ? '/' : path), name: '' }] }).replace(/</g, '\\u003c')}</script>`;
};

export function layout({ path, title, description, body, image = 'kevin-suit' }) {
  const base = MAIN() || 'https://kevinashwe.com', url = base + (path === '/' ? '/' : path);
  return `<!doctype html><html lang=en><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name=description content="${esc(description)}"><link rel=canonical href="${esc(url)}">
<meta property="og:type" content=website><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(base)}/site/${image}.jpg"><meta name="twitter:card" content=summary_large_image>
<meta name=theme-color content="#14283f"><link rel=icon href="/static/icon.png"><link rel=apple-touch-icon href="/static/apple-touch-icon.png">
<style>${CSS}</style>${ld(path)}</head><body><a class=skip href="#main">Skip to content</a>
<header><div class=w><a class=brand href="/">Kevin <span>Ashwe</span></a><nav class=full aria-label=Main>${navList(path)}</nav>
<details class=menu><summary aria-label="Open menu">Menu</summary><nav aria-label=Main>${navList(path)}</nav></details></div></header>
<main id=main>${body}</main>
<footer><div class=w><div><h3>Kevin Ashwe</h3><p>${esc(C.tagline)} Senior Pastor of Gracedale Church and founder of The School of the Local Church, Bwari, Abuja, Nigeria.</p></div>
<div><h3>Visit</h3><ul><li><a href="/about">About</a></li><li><a href="/church">Gracedale Church</a></li><li><a href="/training">Training and consulting</a></li><li><a href="/store">Books and resources</a></li><li><a href="${esc(C.academy)}">Church Workers Academy</a></li><li><a href="${esc(freeBook())}">Free book</a></li></ul></div>
<div><h3>Contact</h3><ul><li><a href="mailto:${esc(C.email)}">${esc(C.email)}</a></li>${C.phones.map(p => `<li><a href="tel:${p.replace(/\s/g, '')}">${esc(p)}</a></li>`).join('')}<li><a href="https://wa.me/${C.whatsapp}">WhatsApp</a></li>${C.social.map(([n, u]) => `<li><a href="${esc(u)}" rel="me noopener">${esc(n)}</a></li>`).join('')}</ul></div>
<p class=fine>&copy; ${new Date().getFullYear()} The School of the Local Church. All rights reserved. <a href="${esc(freeBook())}/privacy">Privacy</a></p></div></footer></body></html>`;
}

// ---------- pages ----------
export function homePage() {
  const H = C.home;
  return layout({ path: '/', title: H.title, description: H.description, body: `
<section class=hero><div class=w><div><span class=eyebrow>${esc(H.eyebrow)}</span><h1>${esc(H.h1)}</h1><p class=lead style="margin-top:14px">${esc(H.lead)}</p>
<div class=btns><a class="btn gold" href="${esc(freeBook())}">${esc(H.bookButton)}</a><a class="btn line" href="/contact?topic=training">Invite me to train</a></div>
<div class=stats>${H.stats.map(([b, s]) => `<div class=stat><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('')}</div></div>
<div class=portrait>${pic('kevin-suit', 'Kevin Ashwe', { w: 900, h: 900, eager: true })}</div></div></section>
<section class=alt><div class=w><h2>${esc(H.helpTitle)}</h2><div class="cards four">${H.help.map(([t, d, href, more]) => `<div class=card><h3>${esc(t)}</h3><p>${esc(d)}</p><a class=more href="${esc(href)}">${esc(more)}</a></div>`).join('')}</div></div></section>
<section class=navy><div class=w><div class=book><picture><source srcset="/static/cover.webp" type="image/webp"><img src="/static/cover.jpg" alt="Cover of 23 Signs Your Church Structure or System Is Broken" width=400 height=600 loading=lazy></picture>
<div><span class=eyebrow style="color:#ffcf33">Free</span><h2>${esc(H.bookTitle)}</h2><p>${esc(H.book)}</p><div class=btns><a class="btn gold" href="${esc(freeBook())}">${esc(H.bookButton)}</a></div></div></div></div></section>
<section><div class=w><div class="split wide"><div><span class=eyebrow>Flagship resource</span><h2>${esc(H.bundleTitle)}</h2><p>${esc(H.bundle)}</p><div class=btns><a class=btn href="/store">${esc(H.bundleButton)}</a></div></div>
<div class=photo>${pic('teaching', 'Kevin Ashwe teaching at a Church leadership conference', { w: 700, h: 824 })}</div></div></div></section>
<section class=navy><div class=w><blockquote>${esc(H.quote)}</blockquote><p style="margin-top:16px">Kevin Ashwe</p></div></section>
<section class=alt><div class=w><div class=split><div class=photo>${pic('kevin-desk', 'Kevin Ashwe at his desk', { w: 600, h: 600 })}</div>
<div><span class=eyebrow>About</span><h2>Pastor, trainer and author</h2><p>${esc(C.about.story[0])}</p><p>${esc(C.about.story[4])}</p><div class=btns><a class=btn href="/about">Read my story</a><a class="btn line" href="/church">Gracedale Church</a></div></div></div></div></section>` });
}

export function aboutPage() {
  const A = C.about;
  return layout({ path: '/about', title: A.title + ' | Pastor, trainer and author', description: A.description, image: 'kevin-desk', body: `
<section class=hero><div class=w><div><span class=eyebrow>About</span><h1>${esc(A.h1)}</h1><p class=lead style="margin-top:14px">${esc(A.lead)}</p></div>
<div class=portrait>${pic('kevin-desk', 'Kevin Ashwe at his desk', { w: 600, h: 600, eager: true })}</div></div></section>
<section class=alt><div class=w><div class="split wide"><div>${A.story.map(p => `<p>${esc(p)}</p>`).join('')}<div class=btns><a class=btn href="/contact">Contact me</a><a class="btn line" href="/training">Our training mission</a></div></div>
<div><h2>${esc(A.rolesTitle)}</h2><ul class=list>${A.roles.map(([b, s]) => `<li><b>${esc(b)}</b><span>${esc(s)}</span></li>`).join('')}</ul>
<h2 style="margin-top:26px">${esc(A.eduTitle)}</h2><ul class=list>${A.edu.map(([b, s]) => `<li><b>${esc(b)}</b><span>${esc(s)}</span></li>`).join('')}</ul></div></div></div></section>
<section><div class=w><h2>${esc(A.writeTitle)}</h2><ul class=ticks>${A.write.map(t => `<li>${esc(t)}</li>`).join('')}</ul><div class=btns><a class=btn href="/store">See the books and manuals</a></div></div></section>` });
}

export function churchPage() {
  const G = C.church;
  return layout({ path: '/church', title: G.title, description: G.description, body: `
<section class=hero><div class=w><div><span class=eyebrow>Our Church</span><h1>${esc(G.h1)}</h1><p class=lead style="margin-top:14px">${esc(G.lead)}</p>
<div class=btns><a class="btn gold" href="/contact?topic=church">${esc(G.visitButton)}</a><a class="btn line" href="https://wa.me/${C.whatsapp}">WhatsApp us</a></div></div>
<div class=portrait>${pic('kevin-suit', 'Pastor Kevin Ashwe', { w: 900, h: 900, eager: true })}</div></div></section>
<section class=alt><div class=w><div class=split><div>${G.story.map(p => `<p>${esc(p)}</p>`).join('')}</div>
<div><h2>${esc(G.valuesTitle)}</h2><ul class=list>${G.values.map(([b, s]) => `<li><b>${esc(b)}</b><span>${esc(s)}</span></li>`).join('')}</ul></div></div></div></section>
<section class=navy><div class=w><h2>${esc(G.visitTitle)}</h2><p>${esc(G.visit)}</p>
<div class=btns><a class="btn gold" href="/contact?topic=church">${esc(G.visitButton)}</a><a class="btn line" style="color:#fff;box-shadow:inset 0 0 0 2px #fff" href="tel:${C.phones[0].replace(/\s/g, '')}">Call ${esc(C.phones[0])}</a></div></div></section>` });
}

export function trainingPage() {
  const T = C.training;
  return layout({ path: '/training', title: T.title, description: T.description, image: 'training-group', body: `
<section class=hero><div class=w><div><span class=eyebrow>Training mission</span><h1>${esc(T.h1)}</h1><p class=lead style="margin-top:14px">${esc(T.lead)}</p>
<div class=btns><a class="btn gold" href="/contact?topic=training">${esc(T.eventsButton)}</a><a class="btn line" href="#consulting">Consulting</a><a class="btn line" href="#academy">The Academy</a></div></div>
<div class=photo>${pic('training-group', 'Church workers and leaders with Kevin Ashwe after a training', { w: 1024, h: 768, eager: true })}</div></div></section>
<section class=alt><div class=w><div class="split wide"><div><h2>${esc(T.schoolTitle)}</h2>${T.school.map(p => `<p>${esc(p)}</p>`).join('')}</div>
<div><h2>${esc(T.booksTitle)}</h2><p>${esc(T.books)}</p><div class=btns><a class=btn href="/store">${esc(T.booksButton)}</a></div></div></div></div></section>
<section id=events><div class=w><div class=split><div><h2>${esc(T.eventsTitle)}</h2><p>${esc(T.events)}</p><div class=btns><a class="btn gold" href="/contact?topic=training">${esc(T.eventsButton)}</a></div></div>
<div class=gallery><div class=big>${pic('teaching', 'Kevin Ashwe at the Awka Strategic Church Leadership Conference', { w: 700, h: 824 })}</div>${pic('certificate-1', 'A participant receives a certificate from Kevin Ashwe', { w: 700, h: 851 })}${pic('certificate-2', 'A young worker receives a certificate of participation', { w: 700, h: 851 })}</div></div></div></section>
<section class=alt id=consulting><div class=w><h2>${esc(T.consultingTitle)}</h2><p class=lead>${esc(T.consultingLead)}</p>
<div class="cards four">${T.consulting.map(([t, d]) => `<div class=card><h3>${esc(t)}</h3><p>${esc(d)}</p></div>`).join('')}</div>
<div class=btns><a class=btn href="/contact?topic=consulting">${esc(T.consultingButton)}</a></div></div></section>
<section class=navy id=academy><div class=w><h2>${esc(T.academyTitle)}</h2><p class=lead style="color:#e9eef4">${esc(T.academy)}</p>
<div class=cards style="margin-top:18px">${T.tracks.map(([t, list]) => `<div class="card track"><h3>${esc(t)}</h3><ul>${list.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div>
<div class=btns><a class="btn gold" href="${esc(C.academy)}">${esc(T.academyButton)}</a></div></div></section>` });
}

export function contactPage({ values = {}, error = '', sent = false } = {}) {
  const K = C.contact, v = k => esc(values[k] || '');
  const formHtml = sent ? `<div class=ok role=status>${esc(K.thanks)}</div>` : `<form class=contact method=post action="/contact" novalidate>
${error ? `<div class=err role=alert>${esc(error)}</div>` : ''}
<label for=name>Your name</label><input id=name name=name autocomplete=name required value="${v('name')}">
<label for=email>Email</label><input id=email name=email type=email autocomplete=email inputmode=email required value="${v('email')}">
<label for=phone>Phone or WhatsApp <small>(optional)</small></label><input id=phone name=phone type=tel autocomplete=tel value="${v('phone')}">
<label for=topic>What is it about?</label><select id=topic name=topic>${K.topics.map(([k, t]) => `<option value="${k}"${values.topic === k ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
<label for=message>Your message</label><textarea id=message name=message required>${v('message')}</textarea>
<div class=hp aria-hidden=true><label for=website>Leave this empty</label><input id=website name=website tabindex=-1 autocomplete=off></div>
<button class="btn gold" type=submit style="width:100%">Send message</button></form>`;
  return layout({ path: '/contact', title: K.title, description: K.description, body: `
<section class=hero style="padding-bottom:10px"><div class=w style="display:block"><span class=eyebrow>Contact</span><h1>${esc(K.h1)}</h1><p class=lead style="margin-top:14px">${esc(K.lead)}</p></div></section>
<section style="padding-top:10px"><div class=w><div class="split wide"><div>${formHtml}</div>
<div class=ways><h2>Other ways to reach us</h2><ul class=list>
<li><b>Email</b><a href="mailto:${esc(C.email)}">${esc(C.email)}</a></li>
<li><b>Phone</b>${C.phones.map(p => `<a href="tel:${p.replace(/\s/g, '')}">${esc(p)}</a>`).join('<br>')}</li>
<li><b>WhatsApp</b><a href="https://wa.me/${C.whatsapp}">Message us on WhatsApp</a></li>
<li><b>Location</b><span>Bwari, Abuja, Nigeria</span></li>
<li><b>Follow</b>${C.social.map(([n, u]) => `<a href="${esc(u)}" rel="me noopener">${esc(n)}</a>`).join(' &middot; ')}</li></ul></div></div></div></section>` });
}

// ---------- the contact form ----------
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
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
    if (!onMain(req)) return next();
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
  r.get('/robots.txt', only((req, res) => res.type('text/plain').send(`User-agent: *\nAllow: /\nSitemap: ${MAIN()}/sitemap.xml\n`)));
  r.get('/sitemap.xml', only((req, res) => res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${PAGES.concat('/store').map(p => `<url><loc>${esc(MAIN() + (p === '/' ? '/' : p))}</loc></url>`).join('')}</urlset>`)));
  return r;
}
