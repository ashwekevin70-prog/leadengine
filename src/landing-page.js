// Draws the landing page and the "check your inbox" page. Pure functions (no database), so they can be tested.
// Built for phones on mobile data: one small picture loads first, no web fonts, no heavy scripts, the button visible without scrolling.
import { esc } from './util.js';

const CSS = `*{box-sizing:border-box}body{margin:0;background:#f6f3ec;color:#1b2430;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;-webkit-text-size-adjust:100%}
a{color:#1a3a5c}
h1,h2,h3{font-family:Georgia,"Times New Roman",serif;line-height:1.2;margin:0}
.w{max-width:1000px;margin:0 auto;padding:18px 16px 28px}
.hero{display:grid;gap:18px}
.eyebrow{display:inline-block;font:700 12px/1 Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#1a3a5c;border-bottom:3px solid #ffcf33;padding-bottom:4px;margin-bottom:10px}
h1{font-size:27px;color:#14283f}
.sub{font-size:16px;margin:10px 0 0;color:#2a3f57}
.offer{display:flow-root;margin-top:16px}
.offer picture{float:left;width:44%;max-width:240px;margin:2px 16px 10px 0}.offer img{width:100%;height:auto;border-radius:6px;box-shadow:0 6px 16px rgba(20,40,63,.25);display:block}
.pt{font:700 17px/1.3 Georgia,"Times New Roman",serif;color:#14283f;margin:0 0 10px}
.offer ul{margin:0;padding:0;list-style:none;font-size:15px}.offer li{padding-left:20px;position:relative;margin-bottom:9px;overflow:hidden}
.offer li:before{content:"";position:absolute;left:2px;top:8px;width:9px;height:9px;border-radius:50%;background:#c0392b}
.card{background:#fff;border-radius:14px;padding:18px;box-shadow:0 2px 10px rgba(20,40,63,.08)}
label{display:block;font:600 14px Arial,sans-serif;margin:0 0 4px}
input[type=text],input[type=email],input:not([type]){width:100%;padding:13px 14px;margin:0 0 12px;border:1px solid #b9c3cf;border-radius:8px;font-size:16px;background:#fff;color:#1b2430}
input:focus{outline:3px solid #ffcf33;outline-offset:1px;border-color:#1a3a5c}
.btn{display:block;width:100%;min-height:54px;padding:14px;border:0;border-radius:10px;background:#ffcf33;color:#14283f;font:800 17px Arial,sans-serif;text-align:center;text-decoration:none;cursor:pointer}
.btn:hover{background:#ffc400}.btn:focus-visible{outline:3px solid #1a3a5c;outline-offset:2px}
.btn.alt{background:#1a3a5c;color:#fff}
.small{font-size:13px;color:#4a5a6c;margin:10px 0 0}
.proof{font:600 13.5px Arial,sans-serif;color:#1a3a5c;margin:10px 0 0;display:flex;gap:6px;align-items:flex-start}
.proof:before{content:"\\2713";color:#2b7a3d;font-weight:800}
.err{background:#fff1f0;border:1px solid #e3a39c;color:#8a1f12;border-radius:8px;padding:10px 12px;margin:0 0 12px;font-size:14.5px}
.ok{background:#eef8f0;border:1px solid #9fcfaa;color:#1d5e2c;border-radius:8px;padding:10px 12px;margin:0 0 12px;font-size:14.5px}
.consent{display:flex;gap:10px;align-items:flex-start;font-size:13.5px;margin:2px 0 14px}.consent input{width:20px;height:20px;margin:2px 0 0;flex:0 0 20px}
details.ctry{margin:-2px 0 12px;font-size:14px}details.ctry summary{cursor:pointer;color:#4a5a6c;list-style:none}details.ctry summary::-webkit-details-marker{display:none}
details.ctry summary u{color:#1a3a5c}details.ctry[open] summary{margin-bottom:8px}
.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
section{margin-top:34px}h2{font-size:23px;color:#14283f;margin-bottom:14px}
.quotes{display:grid;gap:12px}
blockquote{margin:0;background:#fff;border-left:4px solid #2b7fe0;border-radius:10px;padding:14px 16px;font-size:15.5px}
blockquote p{margin:0 0 8px}blockquote footer{font:700 13.5px Arial,sans-serif;color:#1a3a5c}
.about{display:flex;gap:14px;align-items:flex-start}.about img{width:84px;height:84px;border-radius:50%;flex:0 0 84px;object-fit:cover;border:3px solid #fff;box-shadow:0 2px 8px rgba(20,40,63,.2)}
.about p{margin:0;font-size:15.5px}
.close{text-align:center}.close p{font-size:17px;margin:0 0 14px}
.foot{margin-top:34px;font-size:12.5px;color:#66727f;text-align:center}.foot a{color:#66727f}
.mail{display:grid;gap:10px;margin:16px 0}
.tips{padding-left:20px;margin:12px 0}.tips li{margin-bottom:6px}
@media (min-width:820px){
 .w{padding:36px 24px 40px}.hero{grid-template-columns:1.15fr 1fr;gap:36px;align-items:start}
 h1{font-size:40px}.sub{font-size:18px}.offer{margin-top:24px}.offer picture{width:42%;margin-right:22px}.pt{font-size:19px}.offer ul{font-size:16px}
 .card{padding:26px;position:sticky;top:20px}.quotes{grid-template-columns:1fr 1fr}.quotes blockquote:last-child:nth-child(odd){grid-column:1/-1}.narrow{max-width:720px;margin-left:auto;margin-right:auto}section{margin-top:56px}
}`;

export const shell = (title, body, extraHead = '') => `<!doctype html><html lang=en><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<meta name=description content="${esc(title)}"><link rel=preload as=image href="/static/cover.webp?v=1" type="image/webp" fetchpriority=high>${extraHead}<style>${CSS}</style></head><body>${body}</body></html>`;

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
  const C = v.content, lp = v.lp, val = v.values || {}, country = val.country ?? v.country ?? '';
  const countryField = country && !v.error?.includes('country')
    ? `<details class=ctry><summary>Country: <b>${esc(country)}</b> <u>change</u></summary><label for=country>Country</label><input id=country name=country autocomplete=country-name value="${esc(country)}"></details>`
    : `<label for=country>Country</label><input id=country name=country required autocomplete=country-name value="${esc(country)}">`;
  const consent = v.eu
    ? `<div class=consent><input type=checkbox id=consent name=consent value=1 required ${val.consent ? 'checked' : ''}><label for=consent style="font:inherit;margin:0">${esc(C.consent(v.brand))}</label></div>`
    : '';
  const form = `<form class=card id=signup method=post action=/subscribe>
${v.error ? `<div class=err role=alert>${esc(v.error)}</div>` : ''}
<label for=name>First name</label><input id=name name=name type=text required autocomplete=given-name maxlength=80 value="${esc(val.name || '')}">
<label for=email>Email address</label><input id=email name=email type=email required autocomplete=email inputmode=email autocapitalize=off spellcheck=false maxlength=120 value="${esc(val.email || '')}">
${countryField}
<input class=hp name=website tabindex=-1 autocomplete=off aria-hidden=true>${v.tracking?.fields || ''}<input type=hidden name=lpv value="${lp.forced ? '' : lp.id ?? ''}"><input type=hidden name=lpf value="${lp.forced ? lp.id : ''}">
${v.turnstileSite ? `<div class=cf-turnstile data-sitekey="${esc(v.turnstileSite)}" style="margin-bottom:12px"></div><script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>` : ''}
${consent}<button class=btn>${esc(lp.button)}</button>
${v.eu ? '' : `<p class=small>${esc(C.note(v.brand))}</p>`}
<p class=proof>${esc(C.proof(proofNumber(v.proofCount)))}</p>
<p class=small style="font-size:12px"><a href=/privacy style="color:inherit">Privacy</a></p></form>`;
  const body = `<main class=w><div class=hero><div>
<span class=eyebrow>${esc(C.eyebrow)}</span><h1>${esc(lp.headline)}</h1><p class=sub>${esc(lp.subhead)}</p>
<div class=offer>${cover(C.coverAlt)}<div class=pains>${C.bulletsTitle ? `<p class=pt>${esc(C.bulletsTitle)}</p>` : ''}<ul>${C.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul></div></div>
</div>${form}</div>
<section class=narrow><h2>${esc(C.quotesTitle)}</h2><div class=quotes>${C.quotes.map(q => `<blockquote><p>"${esc(q.text)}"</p><footer>${esc(q.who)}, ${esc(q.where)}</footer></blockquote>`).join('')}</div></section>
<section class=narrow><h2>${esc(C.aboutTitle)}</h2><div class=about><picture><source srcset="/static/kevin.webp?v=1" type="image/webp"><img src="/static/kevin.jpg?v=1" width=240 height=240 alt="Kevin Ashwe" loading=lazy></picture><p>${esc(C.about)}</p></div></section>
<section class="narrow close"><p>${esc(C.closing)}</p><a class="btn alt" href=#signup onclick="var e=document.getElementById('name');if(e){setTimeout(function(){e.focus()},300)}">${esc(lp.button)}</a></section>
<p class=foot>${esc(v.brand || '')}${v.address ? ', ' + esc(v.address) : ''} &middot; <a href=/privacy>Privacy</a> &middot; <a href=/data>Your data</a></p>
</main>${v.tracking?.scripts || ''}`;
  return shell(lp.headline, body);
}

// ---- "Check your inbox" page ----
const MAIL_APPS = [
  [/^(gmail|googlemail)\.com$/, 'Gmail', from => `https://mail.google.com/mail/u/0/#search/${encodeURIComponent(`from:${from} in:anywhere`)}`],
  [/^(yahoo|ymail|rocketmail)\.[a-z.]+$/, 'Yahoo Mail', () => 'https://mail.yahoo.com/'],
  [/^(outlook|hotmail|live|msn)\.[a-z.]+$/, 'Outlook', () => 'https://outlook.live.com/mail/0/'],
  [/^(icloud|me|mac)\.com$/, 'iCloud Mail', () => 'https://www.icloud.com/mail'],
];
export const mailApp = (email, from) => { const d = String(email).split('@')[1] || ''; const m = MAIL_APPS.find(([re]) => re.test(d)); return m ? { name: m[1], url: m[2](from) } : null; };
export const fromAddress = f => (String(f || '').match(/<([^>]+)>/)?.[1] || String(f || '')).trim();

/** v = { email, from, subject, brand, resend: { ts, sig }, notice: { ok|err } } */
export function renderThanks(v) {
  const app = mailApp(v.email, fromAddress(v.from));
  const body = `<main class=w><div class="narrow card" style="position:static">
<span class=eyebrow>One last step</span><h1 style="font-size:27px">Check your email to get your free copy</h1>
${v.notice?.ok ? `<p class=ok role=status>${esc(v.notice.ok)}</p>` : ''}${v.notice?.err ? `<p class=err role=alert>${esc(v.notice.err)}</p>` : ''}
<p style="margin:12px 0 0">We have sent a confirmation link to <b>${esc(v.email)}</b>. Click the button in that email and your manual is yours.</p>
<div class=mail>${app ? `<a class=btn href="${esc(app.url)}" target=_blank rel=noopener>Open ${esc(app.name)}</a>` : ''}</div>
<b>Cannot find it?</b><ul class=tips>
<li>Look in <b>Promotions</b>, <b>Updates</b> or <b>Spam</b>. If it is there, move it to your inbox so you receive the manual.</li>
<li>It comes from <b>${esc(fromAddress(v.from))}</b> with the subject "${esc(v.subject)}".</li>
<li>It can take a minute or two to arrive.</li></ul>
<form method=post action=/resend style="margin:6px 0 0"><input type=hidden name=email value="${esc(v.email)}"><input type=hidden name=ts value="${esc(v.resend.ts)}"><input type=hidden name=sig value="${esc(v.resend.sig)}"><button class="btn alt">Send the email again</button></form>
<p class=small>Wrong email address? <a href="/#signup">Go back and fix it</a>.</p>
</div><p class=foot>${esc(v.brand || '')} &middot; <a href=/privacy>Privacy</a></p></main>`;
  return shell('Check your email', body);
}
