// Captures which ad each visitor came from, loads the ad pixels (outside the EU/UK by default) and saves it all with the signup.
import { esc } from '../util.js';
import { blockedSet } from './util.js';
const E = process.env, KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid', 'gclid'];
const clean = v => { const s = String(v ?? ''); return /[{}]/.test(s) ? '' : s.replace(/[^\w\-.:|~+%]/g, '').slice(0, 200); }; // unexpanded {{macros}} are dropped
export const readAttribution = (b, req) => ({
  ...Object.fromEntries(KEYS.map(k => [k, clean(b[k]) || null])), fbp: clean(b.fbp) || null, fbc: clean(b.fbc) || null,
  landing_url: String(b.landing_url || '').slice(0, 500) || null, user_agent: String(req.headers['user-agent'] || '').slice(0, 300) || null,
});
export const hasAttribution = a => !!(a.utm_campaign || a.fbclid || a.gclid);
export const trackingFields = req => KEYS.map(k => `<input type=hidden name=${k} value="${esc(clean(req.query[k]))}">`).join('') +
  `<input type=hidden name=landing_url value="${esc(((E.SITE_URL || '') + req.originalUrl).slice(0, 500))}"><input type=hidden name=fbp><input type=hidden name=fbc>`;
export function trackingScripts(req) {
  const cc = String(req.headers['cf-ipcountry'] || '').toUpperCase(), off = cc && blockedSet().has(cc);
  const px = /^\d{5,20}$/.test(E.META_PIXEL_ID || '') ? E.META_PIXEL_ID : '', gt = /^[A-Za-z0-9-]{4,30}$/.test(E.GOOGLE_TAG_ID || '') ? E.GOOGLE_TAG_ID : '';
  const meta = px && !off ? `<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${px}');fbq('track','PageView');</script>` : '';
  const goog = gt && !off ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${gt}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${gt}');</script>` : '';
  const fill = `<script>(function(){var f=document.querySelector('form[action="/subscribe"]');if(!f)return;var K=${JSON.stringify(KEYS)};
try{var p=new URLSearchParams(location.search),s=JSON.parse(sessionStorage.getItem('atrb')||'{}');K.forEach(function(k){if(p.get(k))s[k]=p.get(k)});sessionStorage.setItem('atrb',JSON.stringify(s));window._atrb=s}catch(e){window._atrb={}}
function ck(n){var m=document.cookie.match('(?:^|; )'+n+'=([^;]*)');return m?decodeURIComponent(m[1]):''}
f.addEventListener('submit',function(){K.forEach(function(k){var i=f.elements[k];if(i&&!i.value&&window._atrb[k])i.value=window._atrb[k]});var fbc=ck('_fbc'),id=(window._atrb||{}).fbclid;if(!fbc&&id)fbc='fb.1.'+Date.now()+'.'+id;if(f.elements.fbp)f.elements.fbp.value=ck('_fbp');if(f.elements.fbc)f.elements.fbc.value=fbc;});})();</script>`;
  return meta + goog + fill;
}
