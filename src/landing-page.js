// Draws the landing page and the "check your inbox" page. Pure functions (no database), so they can be tested.
// Built for phones on mobile data: one small picture loads first, no web fonts, no heavy scripts, the button visible without scrolling.
import { esc } from './util.js';
import { ROLES } from './roles.js';

const CSS = `*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
@media (prefers-reduced-motion:no-preference){html{scroll-behavior:smooth}}
body{margin:0;background:#f6f3ec;color:#1b2430;font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif}
a{color:#1a3a5c;text-underline-offset:2px}
h1,h2,h3{font-family:Georgia,"Times New Roman",serif;font-weight:600;line-height:1.2;margin:0;color:#14283f}
.w{max-width:1040px;margin:0 auto;padding:16px 16px 24px}
.hero{display:grid;gap:16px}
.eyebrow{display:inline-block;font:600 12px/1 Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#1a3a5c;border-bottom:3px solid #ffcf33;padding-bottom:4px;margin-bottom:12px}
h1{font-size:28px}
.sub{font-size:16px;line-height:1.5;margin:8px 0 0;color:#2a3f57;max-width:60ch}
.offer{display:flow-root;margin-top:16px}
.offer picture{float:left;width:44%;max-width:240px;margin:4px 16px 8px 0}
.offer img{width:100%;height:auto;border-radius:6px;box-shadow:0 1px 2px rgba(20,40,63,.12),0 8px 24px rgba(20,40,63,.16);display:block}
.pt{font:600 17px/1.3 Georgia,"Times New Roman",serif;color:#14283f;margin:0 0 8px}
.offer ul{margin:0;padding:0;list-style:none;font-size:15px;line-height:1.45}.offer li{padding-left:20px;position:relative;margin-bottom:6px;overflow:hidden}
.offer li:before{content:"";position:absolute;left:2px;top:7px;width:8px;height:8px;border-radius:50%;background:#c0392b}
.card{background:#fff;border:1px solid #e4ddcf;border-radius:16px;padding:16px;box-shadow:0 2px 8px rgba(20,40,63,.06)}
#signup{border:2px solid #1a3a5c;border-top:8px solid #ffcf33;padding:20px 16px;box-shadow:0 14px 36px rgba(20,40,63,.22),0 2px 6px rgba(20,40,63,.08)}
#signup h2{font-size:23px;color:#14283f}
.card h2{font-size:20px;margin:0 0 4px}.card .lead{margin:0 0 16px;font-size:14px;color:#4a5a6c}.card .bonus{margin:-8px 0 16px;padding:10px 12px;background:#f3f7fb;border-left:3px solid #1a3a5c;border-radius:4px;font:600 13.5px/1.45 Arial,sans-serif;color:#1a3a5c}
label{display:block;font:600 14px Arial,sans-serif;margin:0 0 4px}
input[type=text],input[type=email],input:not([type]){width:100%;min-height:48px;padding:12px 14px;margin:0;border:1px solid #b9c3cf;border-radius:8px;font-size:16px;background:#fff;color:#1b2430}
input:focus{outline:3px solid #ffcf33;outline-offset:1px;border-color:#1a3a5c}
input[aria-invalid=true]{border-color:#b3261e}
.f{margin:0 0 16px}fieldset.role{border:0;padding:0;margin:0 0 16px;min-width:0}fieldset.role legend{font-weight:600;font-size:15px;margin:0 0 8px;padding:0}fieldset.role{scroll-margin-top:16px}.rnote{margin:0 0 10px;padding:12px 14px;border:2px solid #b3261e;border-radius:10px;background:#fdecea;color:#7a1610;font-size:15.5px;font-weight:600;line-height:1.45}.rnote[hidden]{display:none}fieldset.need .chip span{border-color:#b3261e;border-width:2px}.chip{display:block;margin:0 0 8px;cursor:pointer;position:relative}.chip input{position:absolute;opacity:0;inset:0;margin:0}.chip span{display:flex;align-items:center;min-height:46px;padding:0 14px;border:1.5px solid #c9d2dc;border-radius:10px;font-size:15.5px;background:#fff}.chip input:checked+span{border-color:#1a3a5c;background:#eef3f8;font-weight:600}.chip input:focus-visible+span{outline:3px solid #1a3a5c;outline-offset:2px}.hint{display:block;margin-top:4px;font-size:13.5px;color:#8a1f12}.hint:empty{display:none}
.hint button{background:none;border:0;padding:0;font:inherit;color:#1a3a5c;text-decoration:underline;cursor:pointer;min-height:24px}
.btn{display:block;width:100%;min-height:56px;padding:16px;border:0;border-radius:12px;background:#ffcf33;color:#14283f;font:600 17px Arial,sans-serif;text-align:center;text-decoration:none;cursor:pointer;transition:background-color .15s ease-out}
.btn:hover{background:#ffc400}.btn:focus-visible{outline:3px solid #1a3a5c;outline-offset:2px}.btn[aria-busy=true]{opacity:.75;cursor:progress}
.btn.alt{background:#1a3a5c;color:#fff}.btn.alt:hover{background:#14283f}
.small{font-size:13px;color:#4a5a6c;margin:12px 0 0}.small a{display:inline-block;padding:13px 0;margin:-13px 0}
.proof{font:600 13.5px Arial,sans-serif;color:#1a3a5c;margin:12px 0 0;display:flex;gap:8px;align-items:flex-start}
.proof:before{content:"\\2713";color:#2b7a3d}
.err{background:#fff1f0;border:1px solid #e3a39c;color:#8a1f12;border-radius:8px;padding:12px;margin:0 0 16px;font-size:14.5px}
.ok{background:#eef8f0;border:1px solid #9fcfaa;color:#1d5e2c;border-radius:8px;padding:12px;margin:0 0 16px;font-size:14.5px}
.consent{display:flex;gap:12px;align-items:flex-start;font-size:13.5px;margin:0 0 16px}.consent input{width:22px;height:22px;margin:2px 0 0;flex:0 0 22px}
details.ctry{margin:0 0 16px;font-size:14px}details.ctry summary{cursor:pointer;color:#4a5a6c;list-style:none;padding:8px 0;min-height:44px;display:flex;align-items:center;gap:4px}details.ctry summary::-webkit-details-marker{display:none}
details.ctry summary u{color:#1a3a5c}
/* A smaller, tighter form on phones (Kevin, Dec 14, 2026) */
@media (max-width:819px){#signup{margin:0 10px;padding:16px 14px 12px}#signup h2{font-size:21px}#signup .lead{margin:0 0 12px}#signup .bonus{margin:-4px 0 12px;padding:8px 10px;font-size:13px}
#signup label{font-size:13.5px;margin:0 0 3px}#signup input[type=text],#signup input[type=email],#signup input:not([type]){min-height:0;height:40px;padding:6px 12px;font-size:16px;line-height:1.3}
#signup .f{margin:0 0 12px}#signup .f:has(#email){margin-bottom:4px}#signup details.ctry{margin:0 0 6px}#signup details.ctry summary{min-height:32px;padding:2px 0}#signup details[open].ctry summary{margin-bottom:4px}#signup fieldset.role{margin:0 0 14px}#signup fieldset.role legend{font-size:14.5px;margin:0 0 6px}
#signup .chip{margin:0 0 5px}#signup .chip span{min-height:0;height:36px;font-size:15.5px;line-height:1.2;font-weight:500;padding:0 12px;border-radius:8px}#signup .chip input:checked+span{font-weight:700}#signup .btn{min-height:54px;padding:14px;font-size:17px}}
.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
section{margin-top:32px}h2{font-size:24px;margin-bottom:12px}
.intro{margin:-4px 0 16px;color:#2a3f57;max-width:65ch}
.inside{display:grid;gap:12px;margin:0;padding:0;list-style:none}
.inside li{background:#fff;border:1px solid #e4ddcf;border-radius:12px;padding:16px}
.inside b{display:block;font:600 16px/1.3 Georgia,"Times New Roman",serif;color:#14283f;margin-bottom:4px}.inside span{font-size:15px;color:#2a3f57}
.quotes{display:grid;gap:12px}
blockquote{margin:0;background:#fff;border:1px solid #e4ddcf;border-radius:12px;padding:16px;font-size:15.5px;position:relative}
blockquote:before{content:"\\201C";display:block;font:600 40px/1 Georgia,serif;color:#e0a800;height:20px;margin-bottom:4px}
blockquote p{margin:0 0 12px}blockquote footer{font:600 13.5px Arial,sans-serif;color:#1a3a5c}
.about{display:flex;gap:16px;align-items:flex-start}.about img{width:88px;height:88px;border-radius:50%;flex:0 0 88px;object-fit:cover;border:3px solid #fff;box-shadow:0 2px 8px rgba(20,40,63,.12)}
.about p{margin:0;font-size:15.5px;max-width:65ch}
.faq details{background:#fff;border:1px solid #e4ddcf;border-radius:12px;margin-bottom:8px}
.faq summary{cursor:pointer;list-style:none;padding:14px 48px 14px 16px;min-height:48px;font-weight:600;position:relative}.faq summary::-webkit-details-marker{display:none}
.faq summary:after{content:"+";position:absolute;right:16px;top:50%;transform:translateY(-50%);font-size:22px;color:#1a3a5c}.faq details[open] summary:after{content:"\\2212"}
.faq summary:focus-visible{outline:3px solid #ffcf33;outline-offset:2px;border-radius:12px}
.faq details p{margin:0;padding:0 16px 16px;color:#2a3f57}
.close{text-align:center}.close p{font-size:18px;margin:0 0 16px;font-family:Georgia,"Times New Roman",serif;color:#14283f}
.foot{margin-top:32px;font-size:13px;color:#5a6672;text-align:center}.foot a{color:#5a6672;display:inline-block;padding:12px 4px}
.mail{display:grid;gap:12px;margin:16px 0}
.tips{padding-left:20px;margin:12px 0}.tips li{margin-bottom:8px}
@media (min-width:820px){
 .w{padding:40px 24px 48px}.hero{grid-template-columns:1.15fr 1fr;gap:40px;align-items:start}
 h1{font-size:40px}.sub{font-size:18px}
 .offer{display:grid;grid-template-columns:236px 1fr;grid-template-areas:"t t" "c l";column-gap:24px;margin-top:24px;align-items:start}
 .pains{display:contents}.pt{grid-area:t;font-size:19px;margin-bottom:12px}.offer picture{grid-area:c;float:none;width:auto;max-width:none;margin:4px 0 0}.offer ul{grid-area:l;font-size:15.5px}
 .card{padding:24px;position:sticky;top:24px}.inside{grid-template-columns:1fr 1fr}.quotes{grid-template-columns:1fr 1fr}.quotes blockquote:last-child:nth-child(odd){grid-column:1/-1}
 .narrow{max-width:760px;margin-left:auto;margin-right:auto}section{margin-top:48px}
}`;

// meta = { description, url, image, type, ld, noindex, preload, rss }: what WhatsApp, Facebook and search engines show when the link is shared.
export const shell = (title, body, extraHead = '', meta = {}) => { const origin = meta.url ? new URL(meta.url).origin : '';
  return `<!doctype html><html lang=en><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<meta name=description content="${esc(meta.description || title)}"><meta name=theme-color content="#14283f">${meta.noindex ? '<meta name=robots content="noindex">' : ''}
<link rel=icon type=image/png href="/static/icon.png?v=1"><link rel=apple-touch-icon href="/static/apple-touch-icon.png?v=1">
${meta.url ? `<link rel=canonical href="${esc(meta.url)}"><meta property=og:type content=${meta.type || 'website'}><meta property=og:url content="${esc(meta.url)}"><meta property=og:title content="${esc(title)}"><meta property=og:description content="${esc(meta.description || '')}"><meta property=og:image content="${esc(meta.image ? origin + meta.image : origin + '/static/og.jpg?v=1')}">${meta.image ? '' : '<meta property=og:image:width content=1200><meta property=og:image:height content=630>'}<meta name=twitter:card content=summary_large_image>` : ''}
${meta.rss ? `<link rel=alternate type=application/rss+xml title="Blog" href="${esc(meta.rss)}">` : ''}${meta.ld ? `<script type=application/ld+json>${JSON.stringify(meta.ld).replace(/</g, '\\u003c')}</script>` : ''}
${meta.preload === false ? '' : '<link rel=preload as=image href="/static/cover.webp?v=1" type="image/webp" fetchpriority=high>'}${extraHead}<style>${CSS}</style></head><body>${body}</body></html>`; };

// Checks each field when the visitor leaves it (never while typing), suggests a fix for common email typos,
// clears the message as soon as they correct it, and shows "Sending..." so nobody presses twice on slow data.
export const FORM_JS = `(function(){var f=document.getElementById('signup');if(!f)return;try{var z=document.getElementById('tz');if(z)z.value=Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch(e){}
try{var tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'',c=document.getElementById('country'),d=c&&c.parentNode.tagName==='DETAILS'?c.parentNode:null;
 if(tz&&c&&(d?(' '+(d.getAttribute('data-zones')||'')+' ').indexOf(' '+tz+' ')<0:!c.value.trim())){var o=c.value;
  fetch('/where?tz='+encodeURIComponent(tz)+'&l='+encodeURIComponent((navigator.languages||[navigator.language||'']).join(','))).then(function(r){return r.ok?r.json():null}).then(function(j){if(!j||!j.name||c.value!==o)return;c.value=j.name;
   if(d){var b=d.querySelector('summary b');if(b)b.textContent=j.name;d.setAttribute('data-zones',j.zones||'')}})['catch'](function(){})}}catch(e){}
var T={'gmial.com':'gmail.com','gmai.com':'gmail.com','gamil.com':'gmail.com','gmail.co':'gmail.com','gmail.con':'gmail.com','gmal.com':'gmail.com','yaho.com':'yahoo.com','yahooo.com':'yahoo.com','yahoo.con':'yahoo.com','hotmial.com':'hotmail.com','outlok.com':'outlook.com'};
function say(i,m,fix){var h=document.getElementById(i.id+'-h');if(!h)return;h.textContent='';i.removeAttribute('aria-invalid');if(!m)return;
 if(fix){h.textContent='Did you mean ';var b=document.createElement('button');b.type='button';b.textContent=fix;b.onclick=function(){i.value=fix;say(i);i.focus()};h.appendChild(b);h.appendChild(document.createTextNode('?'));}
 else{h.textContent=m;i.setAttribute('aria-invalid','true');}}
function check(i){var v=i.value.trim();if(i.id==='name')return v?'':'Please enter your name.';
 if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(v))return 'Please enter a full email address, for example name@gmail.com.';return '';}
['name','email'].forEach(function(id){var i=document.getElementById(id);if(!i)return;
 i.addEventListener('blur',function(){if(!i.value.trim()&&!i.dataset.t)return;var m=check(i);var d=(i.value.trim().toLowerCase().split('@')[1]||'');
  if(!m&&id==='email'&&T[d])return say(i,1,i.value.trim().split('@')[0]+'@'+T[d]);say(i,m);});
 i.addEventListener('input',function(){i.dataset.t=1;if(i.getAttribute('aria-invalid')&&!check(i))say(i);});});
f.addEventListener('change',function(e){if(e.target.name==='role'){var fs=document.getElementById('role');fs.classList.remove('need');document.getElementById('role-note').hidden=true;}});
var B=f.querySelector('button[type=submit]'),L=B&&B.textContent,busy=false;
window.addEventListener('pageshow',function(){busy=false;if(B){B.removeAttribute('aria-busy');B.textContent=L;}});
f.addEventListener('submit',function(e){if(busy){e.preventDefault();return;}var bad=null;['name','email'].forEach(function(id){var i=document.getElementById(id);if(!i)return;var m=check(i);say(i,m);if(m&&!bad)bad=i;});
 var fs=document.getElementById('role'),r0=f.querySelector('input[name=role]'),noRole=r0&&!f.querySelector('input[name=role]:checked');
 if(noRole){fs.classList.add('need');document.getElementById('role-note').hidden=false;}
 if(bad){e.preventDefault();bad.focus();return;}
 if(noRole){e.preventDefault();r0.focus({preventScroll:true});fs.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});return;}busy=true;if(B){setTimeout(function(){if(busy){B.setAttribute('aria-busy','true');B.textContent='Sending...';}},100);}});})();`;

const cover = (alt, eager = true) => `<picture><source srcset="/static/cover.webp?v=1" type="image/webp"><img src="/static/cover.jpg?v=1" width=560 height=618 alt="${esc(alt)}" ${eager ? 'fetchpriority=high' : 'loading=lazy'}></picture>`;
// Rounded down to the hundred: 10,437 shows as "10,400", so the page never claims more than is true.
export const proofNumber = n => (Math.floor(Math.max(0, +n || 0) / 100) * 100).toLocaleString('en-US');

/**
 * v = {
 *   lp: { id, headline, subhead, button, forced }   the version of the page this visitor sees
 *   content: CONTENT, brand, proofCount
 *   country: detected country name ('' if unknown), eu: true when the consent box is required
 *   values: { name, email, country, consent } to refill after an error, error: message, tracking: { fields, scripts }, turnstileSite
 * }
 */
export function renderLanding(v) {
  const needRole = /describes you/.test(v.error || '');
  const C = v.content, lp = v.lp, val = v.values || {}, country = val.country ?? v.country ?? '';
  const countryField = country && !v.error?.includes('country')
    ? `<details class=ctry data-zones="${esc(v.zones || '')}"><summary>Country: <b>${esc(country)}</b> <u>change</u></summary><label for=country>Country</label><input id=country name=country autocomplete=country-name value="${esc(country)}"><input type=hidden name=ca value="${esc(country)}"></details>`
    : `<div class=f><label for=country>Country</label><input id=country name=country required autocomplete=country-name value="${esc(country)}"></div>`;
  const consent = v.eu
    ? `<div class=consent><input type=checkbox id=consent name=consent value=1 required ${val.consent ? 'checked' : ''}><label for=consent style="font:inherit;margin:0">${esc(C.consent(v.brand))}</label></div>`
    : '';
  const form = `<form class=card id=signup method=post action=/subscribe novalidate>
<h2>Get your free copy</h2><p class=lead>It arrives in your email in a minute.</p>
${C.bonus ? `<p class=bonus>${esc(C.bonus)}</p>` : ''}
${v.error ? `<div class=err role=alert>${esc(v.error)}</div>` : ''}
<div class=f><label for=name>Name</label><input id=name name=name type=text required autocomplete=given-name maxlength=80 aria-describedby=name-h value="${esc(val.name || '')}"><span class=hint id=name-h aria-live=polite></span></div>
<div class=f><label for=email>Email address</label><input id=email name=email type=email required autocomplete=email inputmode=email autocapitalize=off spellcheck=false maxlength=120 aria-describedby=email-h value="${esc(val.email || '')}"><span class=hint id=email-h aria-live=polite></span></div>
${countryField}
<fieldset class="role${needRole ? ' need' : ''}" id=role><legend>Which best describes you?</legend><p class=rnote id=role-note role=alert ${needRole ? '' : 'hidden'}>Please tap the choice that describes you, for example Senior/Resident Pastor. Then press the button again.</p>${ROLES.map(r => `<label class=chip><input type=radio name=role value="${esc(r)}" required ${val.role === r ? 'checked' : ''}><span>${esc(r)}</span></label>`).join('')}</fieldset>
<input type=hidden name=tz id=tz><input type=hidden name=ft value="${esc(v.formTime || '')}">
<input class=hp name=website tabindex=-1 autocomplete=off aria-hidden=true>${v.tracking?.fields || ''}<input type=hidden name=lpv value="${lp.forced ? '' : lp.id ?? ''}"><input type=hidden name=lpf value="${lp.forced ? lp.id : ''}">
${v.turnstileSite ? `<div class=cf-turnstile data-sitekey="${esc(v.turnstileSite)}" style="margin-bottom:12px"></div><script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>` : ''}
${consent}<button class=btn type=submit>${esc(lp.button)}</button>
${v.eu ? '' : `<p class=small>${esc(C.note(v.brand))}</p>`}
<p class=proof>${esc(C.proof(proofNumber(v.proofCount)))}</p>
<p class=small style="font-size:12px"><a href=/privacy style="color:inherit">Privacy</a></p></form>`;
  const body = `<main class=w><div class=hero><div>
<span class=eyebrow>${esc(C.eyebrow)}</span><h1>${esc(lp.headline)}</h1><p class=sub>${esc(lp.subhead)}</p>
<div class=offer>${cover(C.coverAlt)}<div class=pains>${C.bulletsTitle ? `<p class=pt>${esc(C.bulletsTitle)}</p>` : ''}<ul>${C.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul></div></div>
</div>${form}</div>
<section class=narrow><h2>${esc(C.quotesTitle)}</h2><div class=quotes>${C.quotes.map(q => `<blockquote><p>"${esc(q.text)}"</p><footer>${esc(q.who)}, ${esc(q.where)}</footer></blockquote>`).join('')}</div></section>
${C.inside ? `<section class=narrow><h2>${esc(C.insideTitle)}</h2><p class=intro>${esc(C.insideIntro)}</p><ul class=inside>${C.inside.map(([t, d]) => `<li><b>${esc(t)}</b><span>${esc(d)}</span></li>`).join('')}</ul></section>` : ''}
<section class=narrow><h2>${esc(C.aboutTitle)}</h2><div class=about><picture><source srcset="/static/kevin.webp?v=1" type="image/webp"><img src="/static/kevin.jpg?v=1" width=240 height=240 alt="Kevin Ashwe" loading=lazy></picture><p>${esc(C.about)}</p></div></section>
${C.faq ? `<section class="narrow faq"><h2>${esc(C.faqTitle)}</h2>${C.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</section>` : ''}
<section class="narrow close"><p>${esc(C.closing)}</p><a class="btn alt" href=#signup onclick="var e=document.getElementById('name');if(e){setTimeout(function(){e.focus()},300)}">${esc(lp.button)}</a></section>
<p class=foot>${esc(v.brand || '')}${v.address ? ', ' + esc(v.address) : ''} &middot; <a href=/blog>Blog</a> &middot; <a href=/privacy>Privacy</a> &middot; <a href=/data>Your data</a></p>
</main><script>${FORM_JS}</script>${v.tracking?.scripts || ''}`;
  return shell(lp.headline, body, '', { description: C.description || lp.subhead, url: v.site });
}

// ---- "Check your inbox" page ----
// Each mail service: web address (works everywhere), Android app (opened with an intent; Android falls back to the web
// address by itself if the app is missing) and iPhone app (custom link; if the phone stays on this page, we go to the web).
const MAIL_APPS = [
  [/^(gmail|googlemail)\.com$/, 'Gmail', from => `https://mail.google.com/mail/u/0/#search/${encodeURIComponent(`from:${from} in:anywhere`)}`, 'com.google.android.gm', 'googlegmail://'],
  [/^(yahoo|ymail|rocketmail)\.[a-z.]+$/, 'Yahoo Mail', () => 'https://mail.yahoo.com/', 'com.yahoo.mobile.client.android.mail', 'ymail://'],
  [/^(outlook|hotmail|live|msn)\.[a-z.]+$/, 'Outlook', () => 'https://outlook.live.com/mail/0/', 'com.microsoft.office.outlook', 'ms-outlook://'],
  [/^(icloud|me|mac)\.com$/, 'iCloud Mail', () => 'https://www.icloud.com/mail', '', 'message://'],
];
export const androidIntent = (pkg, web) => `intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${pkg};S.browser_fallback_url=${encodeURIComponent(web)};end`;
export const mailApp = (email, from) => { const d = String(email).split('@')[1] || ''; const m = MAIL_APPS.find(([re]) => re.test(d));
  return m ? { name: m[1], url: m[2](from), android: m[3] ? androidIntent(m[3], m[2](from)) : '', ios: m[4] } : null; };
export const fromAddress = f => (String(f || '').match(/<([^>]+)>/)?.[1] || String(f || '')).trim();

/** v = { email, from, subject, brand, resend: { ts, sig }, notice: { ok|err } } */
// The "check Promotions" box, big and hard to miss: many emails land there, and a lead who never finds the email is lost.
export const INBOX_NOTE = `<div role=note style="background:#fff4d6;border:2px solid #e0a800;border-radius:10px;padding:14px 16px;margin:16px 0;font-size:17px;line-height:1.5;color:#3a2a00">
<p style="margin:0 0 8px;font-size:19px"><b>Important: check your Promotions and Spam folders</b></p>
<p style="margin:0 0 8px">Gmail often puts some emails in <b>Promotions</b>, <b>Updates</b> or <b>Spam</b> instead of your main inbox.</p>
<p style="margin:0">If you find it there, move it to your <b>Primary</b> inbox, or tap <b>Not spam</b>. That way you will not miss the book or the lessons that follow.</p></div>`;
// Where people write when the book never arrives (it also lets you fix a mistyped address by hand).
export const HELP_EMAIL = process.env.HELP_EMAIL || 'localchurchschool@gmail.com';
// The address they typed, in big letters, with a way to correct it right here (no going back to the form).
const fixBox = v => `<div style="background:#f3f6fa;border:1px solid #c9d5e3;border-radius:10px;padding:12px 14px;margin:14px 0 0">
<p style="margin:0;font-size:15px;color:#444">Sent to</p><p style="margin:2px 0 10px;font-size:20px;word-break:break-all"><b>${esc(v.email)}</b></p>
<button type=button id=fixbtn style="margin:0;background:#fff;border:2px solid #1a3a5c;color:#1a3a5c;border-radius:8px;padding:9px 16px;font:inherit;font-size:16px;font-weight:700;cursor:pointer">Wrong email? Fix it</button>
<form id=fixf method=post action=/fix-email hidden style="margin:0"><input type=hidden name=email value="${esc(v.email)}"><input type=hidden name=ts value="${esc(v.resend.ts)}"><input type=hidden name=sig value="${esc(v.resend.sig)}">
<label for=newemail style="display:block;margin:4px 0 6px"><b>Your correct email address</b></label><input id=newemail name=newemail type=email inputmode=email autocomplete=email required value="${esc(v.email)}" style="font-size:18px">
<button class=btn style="margin:10px 0 0">Send it to this address</button></form></div>`;
export function renderThanks(v) {
  const app = mailApp(v.email, fromAddress(v.from));
  const body = `<main class=w><div class="narrow card" style="position:static">
<div id=done ${v.already ? '' : 'hidden'} role=status style="background:#e8f6ee;border:2px solid #1f8f4e;border-radius:10px;padding:16px;margin:0 0 14px;font-size:18px;line-height:1.5">${v.already ? '<p style="margin:0 0 6px;font-size:22px"><b>You are already with us. Here is your book.</b></p><p style="margin:0 0 12px">There is nothing to confirm. Download it below. We have also emailed it to you again.</p>' : '<p style="margin:0 0 6px;font-size:22px"><b>Confirmed. Your book is ready.</b></p><p style="margin:0 0 12px">Thank you. It is also in your email, so you can open it again anytime.</p>'}<a class=btn id=dl href="/book?${new URLSearchParams({ email: v.email, ts: v.resend.ts, sig: v.resend.sig })}">Download your book</a></div>
<div id=wait ${v.already ? 'hidden' : ''}><span class=eyebrow>One last step</span><h1 style="font-size:27px">Check your email to get your free copy</h1>
${v.notice?.ok ? `<p class=ok role=status>${esc(v.notice.ok)}</p>` : ''}${v.notice?.err ? `<p class=err role=alert>${esc(v.notice.err)}</p>` : ''}
${v.code ? `<p style="margin:12px 0 0">We have sent an email to <b>${esc(v.email)}</b> with your 4 digit book code. You can see the code in the subject, even without opening the email.</p>
<form id=codef method=post action=/confirm-code style="border:2px solid #1a3a5c;border-radius:10px;padding:14px 16px;margin:16px 0"><input type=hidden name=email value="${esc(v.email)}"><input type=hidden name=ts value="${esc(v.resend.ts)}"><input type=hidden name=sig value="${esc(v.resend.sig)}">
<label for=code style="display:block;font-size:18px;margin:0 0 10px"><b>Type your book code here</b></label>
<div style="display:flex;gap:8px;align-items:stretch"><input id=code name=code inputmode=numeric pattern="[0-9]*" maxlength=4 autocomplete=one-time-code required aria-describedby=codemsg style="flex:1;min-width:0;font-size:28px;letter-spacing:10px;text-align:center;padding:10px;border:2px solid #1a3a5c;border-radius:8px;margin:0"><button class=btn style="width:auto;padding:0 18px;margin:0">Get my book</button></div>
<p id=codemsg class=err role=alert hidden style="margin:10px 0 0"></p>
<p style="margin:12px 0 0;font-size:17px;line-height:1.45;color:#1a3a5c"><b>Careful about clicking links in emails? That is wise. You do not need to click anything. Just type the code here and the book is yours.</b></p><p style="margin:8px 0 0;font-size:15px;color:#444">Prefer the link? Tapping it in the email works too.</p></form>
` : `<p style="margin:12px 0 0">We have sent a confirmation link to <b>${esc(v.email)}</b>. Tap the link in that email and your book is yours.</p>
<p style="margin:10px 0 0;border-left:4px solid #1f8f4e;padding:4px 0 4px 12px">The email comes from <b>The School of the Local Church</b>. The link inside opens <b>join.kevinashwe.com</b>, this same website you are on now. <b>It is safe to click.</b></p>
`}${fixBox(v)}${INBOX_NOTE}
<div class=mail>${app ? `<a class=btn id=openmail href="${esc(app.url)}" target=_blank rel=noopener data-android="${esc(app.android)}" data-ios="${esc(app.ios)}">Open ${esc(app.name)}</a>` : ''}</div>
<p style="margin:8px 0 14px;font-size:17px;line-height:1.45">Look for the email from <b>The School of the Local Church</b> at the top. Not there? Tap <b>Promotions</b>.</p>
<b>Still cannot find it?</b><ul class=tips>
<li>It comes from <b>${esc(fromAddress(v.from))}</b>. ${v.code ? 'The subject starts with your name and ends with your book code, like "Pastor Daniel, your book code is 4821".' : `The subject ends with "${esc(v.subject.replace(/^Your/, 'your'))}".`}</li>
<li>It can take a minute or two to arrive.</li></ul>
<form id=resendf method=post action=/resend style="margin:6px 0 0"><input type=hidden name=email value="${esc(v.email)}"><input type=hidden name=ts value="${esc(v.resend.ts)}"><input type=hidden name=sig value="${esc(v.resend.sig)}"><button class="btn alt">Send the email again</button></form>

<p style="margin:14px 0 0">If you don't get the book, send us an email at <a id=helpmail href="mailto:${esc(HELP_EMAIL)}?subject=${encodeURIComponent('I did not get the book')}"><b>${esc(HELP_EMAIL)}</b></a></p>
</div>
</div><p class=foot>${esc(v.brand || '')} &middot; <a href=/privacy>Privacy</a></p></main>
<script>(function(){var u='/signup-status?${new URLSearchParams({ email: v.email, ts: v.resend.ts, sig: v.resend.sig })}',t0=Date.now(),busy=0,end=0;
function show(){end=1;document.getElementById('wait').hidden=true;var d=document.getElementById('done');d.hidden=false;scrollTo(0,0);try{navigator.vibrate&&navigator.vibrate(80)}catch(e){}}
function check(){if(end||busy||document.hidden||Date.now()-t0>3600000)return;busy=1;fetch(u,{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){if(j.confirmed)show()}).catch(function(){}).then(function(){busy=0})}
var f=document.getElementById('codef'),msg=document.getElementById('codemsg');f&&f.addEventListener('submit',function(e){e.preventDefault();var b=f.querySelector('button');b.disabled=true;msg.hidden=true;
fetch('/confirm-code',{method:'POST',headers:{'Accept':'application/json','Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(new FormData(f))}).then(function(r){return r.json()}).then(function(j){if(j.ok)show();else{msg.textContent=j.m;msg.hidden=false}}).catch(function(){msg.textContent='Something went wrong. Please try again, or tap the link in the email.';msg.hidden=false}).then(function(){b.disabled=false})});
var tk='${new URLSearchParams({ email: v.email, ts: v.resend.ts, sig: v.resend.sig })}';
function tap(w){try{var b=tk+'&what='+w;if(navigator.sendBeacon)navigator.sendBeacon('/tap',new Blob([b],{type:'application/x-www-form-urlencoded'}));else fetch('/tap',{method:'POST',body:b,headers:{'Content-Type':'application/x-www-form-urlencoded'},keepalive:true})}catch(e){}}
tap('${v.already ? 'seen_already' : 'seen'}');
var om=document.getElementById('openmail');om&&om.addEventListener('click',function(e){var ua=navigator.userAgent,a=om.getAttribute('data-android'),i=om.getAttribute('data-ios'),web=om.href;
if(/Android/i.test(ua)&&a){e.preventDefault();tap('open_app_android');location.href=a;return}
if(/iPhone|iPad|iPod/i.test(ua)&&i){e.preventDefault();tap('open_app_iphone');var left=0,h=function(){if(document.hidden)left=1};document.addEventListener('visibilitychange',h);location.href=i;
setTimeout(function(){document.removeEventListener('visibilitychange',h);if(!left&&!document.hidden){tap('open_web_fallback');location.href=web}},1600);return}
tap('open_web')});
var rf=document.getElementById('resendf');rf&&rf.addEventListener('submit',function(){tap('resend')});
var hm=document.getElementById('helpmail');hm&&hm.addEventListener('click',function(){tap('help_email')});
var fb=document.getElementById('fixbtn'),ff=document.getElementById('fixf');fb&&fb.addEventListener('click',function(){ff.hidden=false;fb.style.display='none';tap('fix_open');var x=document.getElementById('newemail');x.focus();x.select()});
ff&&ff.addEventListener('submit',function(){tap('fix_send')});
setInterval(check,4000);document.addEventListener('visibilitychange',check);addEventListener('focus',check);addEventListener('pageshow',check)})();</script>`;
  return shell('Check your email', body);
}
