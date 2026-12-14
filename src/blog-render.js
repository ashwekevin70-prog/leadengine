// The blog's text helpers and page layouts. Pure functions (no database), so they can be tested.
// Articles are written in simple markdown: "## " headings, "### " sub headings, "- " and "1. " lists, "> " quotes,
// **bold**, *italic*, [links](/...) and pictures ![caption](/blog/img/img-abc123.jpg) on their own line.
import { esc } from './util.js';
import { FORM_JS } from './landing-page.js';
import { SITE_CSS, siteHeader, siteFooter } from './site.js';

export const slugify = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
export const anchorOf = h => h.replace(/<[^>]+>/g, '').replace(/&[a-z#0-9]+;/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'section';
export const inlMd = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])\*([^*\s][^*]*?)\*(?=[\s).,;:!?]|$)/g, '$1<i>$2</i>')
  .replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/|#|mailto:)[^\s)]*)\)/g, (m, t, u) => `<a href="${u}"${/^https?:/.test(u) ? ' target=_blank rel=noopener' : ''}>${t}</a>`);
const IMG = /^!\[([^\]]*)\]\((\/blog\/img\/img-[a-z0-9]+\.(?:png|jpg|webp))\)$/;
const line = l => { const m = IMG.exec(l.trim());
  if (m) return `<figure><img src="${m[2]}" alt="${esc(m[1])}" loading=lazy decoding=async>${m[1] ? `<figcaption>${esc(m[1])}</figcaption>` : ''}</figure>`;
  if (l.startsWith('### ')) return `<h3>${inlMd(l.slice(4))}</h3>`;
  if (l.startsWith('## ')) return `<h2>${inlMd(l.slice(3))}</h2>`;
  if (l.startsWith('> ')) return `<blockquote>${inlMd(l.slice(2))}</blockquote>`;
  return `<p>${inlMd(l)}</p>`; };
// Each blank-line separated block becomes paragraphs, a list or a heading. Lines inside a paragraph are kept as line breaks,
// because Kevin writes in short lines.
export const mdHtml = s => String(s || '').replace(/\r/g, '').split(/\n{2,}/).map(b => {
  let o = '', ls = '', para = [];
  const flush = () => { if (para.length) { o += para.length === 1 ? line(para[0]) : `<p>${para.map(inlMd).join('<br>')}</p>`; para = []; } };
  for (const raw of b.split('\n')) { const l = raw.trimEnd(); if (!l.trim()) continue;
    const k = /^- /.test(l) ? 'ul' : /^\d+\. /.test(l) ? 'ol' : '';
    if (k !== ls) { flush(); if (ls) o += `</${ls}>`; if (k) o += `<${k}>`; ls = k; }
    if (k) o += `<li>${inlMd(l.replace(/^(- |\d+\. )/, ''))}</li>`;
    else if (/^(#{2,3} |> )/.test(l) || IMG.test(l.trim())) { flush(); o += line(l); } else para.push(l);
  }
  flush(); return o + (ls ? `</${ls}>` : '');
}).join('\n');
export function withAnchors(html) {
  const toc = [], used = new Set();
  const out = html.replace(/<h2>(.*?)<\/h2>/g, (m, inner) => { const base = anchorOf(inner); let id = base, n = 2; while (used.has(id)) id = base + '-' + n++; used.add(id); toc.push([id, inner]); return `<h2 id="${id}">${inner}</h2>`; });
  return { html: out, toc };
}
export const plain = md => String(md || '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/^#{1,6} |^> |^- |^\d+\. /gm, '').replace(/\*\*?/g, '').replace(/\s+/g, ' ').trim();
export const readMinutes = md => Math.max(1, Math.round(plain(md).split(' ').filter(Boolean).length / 200));
export const clipDesc = s => { s = String(s || '').replace(/\s+/g, ' ').trim(); if (s.length <= 158) return s; const c = s.slice(0, 155); return c.slice(0, c.lastIndexOf(' ')).replace(/[,;:.\-]+$/, '') + '...'; };
export const summary = p => clipDesc(p.excerpt || plain(String(p.body || '').split(/\n{2,}/).find(b => b.trim() && !/^(#|!\[)/.test(b.trim())) || ''));
const TZ = () => process.env.TIMEZONE || 'Africa/Lagos';
export const longDate = d => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ() }) : '';
export const isoDay = d => d ? new Date(d).toISOString() : '';
export const imgUrl = name => `/blog/img/${name}`;

// The blog wears the main site's design: same header, footer, fonts and colours (src/site.js). These rules add the article parts.
const CSS = `
.blog{padding:52px 0 72px}@media (min-width:900px){.blog{padding:80px 0 96px}}
.col{max-width:720px}
.crumbs{font:14px var(--sans);color:var(--muted);margin:0 0 22px}.crumbs a{color:var(--muted)}
.kicker{font:italic 400 19px var(--serif);color:var(--gold-ink);margin:0 0 10px}
h1.t{font-size:clamp(34px,6vw,52px);line-height:1.08;max-width:20ch}
.lede{font-size:clamp(18px,2.4vw,21px);line-height:1.55;color:var(--muted);margin:18px 0 0;max-width:40em}
.meta{font:14px var(--sans);color:var(--muted);margin:0}.meta a{color:var(--ink);text-decoration-color:var(--gold);text-decoration-thickness:2px}
.cats{display:flex;flex-wrap:wrap;gap:8px;margin:30px 0 0}
.cats a{font:500 14.5px var(--sans);color:var(--ink);text-decoration:none;border:1px solid var(--line);border-radius:999px;padding:9px 15px;background:#fff}
.cats a:hover{border-color:var(--ink)}.cats a[aria-current]{background:var(--ink);border-color:var(--ink);color:#fff}
.posts{list-style:none;margin:44px 0 0;padding:0;display:grid;gap:0 48px}
@media (min-width:900px){.posts{grid-template-columns:1fr 1fr 1fr}}
.pc{border-top:1px solid var(--line);padding:26px 0 34px;display:flex;flex-direction:column}
.pc>a{display:block;margin:0 0 18px}.pc img{width:100%;aspect-ratio:1200/630;object-fit:cover;border-radius:2px;background:var(--stone)}
.pc .in{display:flex;flex-direction:column;flex:1}.pc h2{font-size:24px;line-height:1.2;margin:10px 0 10px}.pc h2 a{color:var(--ink);text-decoration:none}.pc h2 a:hover{text-decoration:underline;text-decoration-color:var(--gold)}
.pc p{color:var(--muted);margin:0 0 16px}.pc .go{margin-top:auto;align-self:flex-start}
.pager{display:flex;justify-content:space-between;margin:28px 0 0;font:600 16px var(--sans)}.pager a{padding:12px 0}
.empty{border-top:1px solid var(--line);padding:32px 0;margin-top:40px}
.art .meta{margin-top:20px}
.cover{margin:36px 0 0}.cover img{width:100%;border-radius:2px}
.toc{background:var(--stone);border-left:2px solid var(--gold);padding:18px 22px;margin:36px 0 0}
.toc b{font:600 19px var(--serif);color:var(--ink)}.toc ol{margin:10px 0 0;padding-left:22px}.toc li{margin:4px 0}.toc li::marker{color:var(--gold)}.toc a{color:var(--ink);text-decoration-color:var(--line)}
.prose{font-size:18.5px;line-height:1.75;margin-top:36px}.prose p{margin:0 0 20px}
.prose h2{font-size:clamp(26px,4vw,32px);margin:52px 0 14px;scroll-margin-top:84px}.prose h3{font-size:22px;margin:34px 0 10px}
.prose ul,.prose ol{margin:0 0 22px;padding-left:24px}.prose li{margin:0 0 10px}.prose li::marker{color:var(--gold)}
.prose blockquote{margin:30px 0;padding:4px 0 4px 24px;border-left:2px solid var(--gold);font:italic 400 clamp(21px,3vw,25px)/1.45 var(--serif);color:var(--ink)}
.prose figure{margin:30px 0}.prose figure img{width:100%;border-radius:2px}.prose figcaption{font-size:14px;color:var(--muted);margin-top:10px}
.prose b{color:var(--ink)}
.byline{display:flex;gap:18px;align-items:flex-start;border-top:1px solid var(--line);border-bottom:1px solid var(--line);padding:24px 0;margin:48px 0 0}
.byline img{width:64px;height:64px;border-radius:50%;flex:0 0 64px;object-fit:cover}.byline b{font:600 19px var(--serif);color:var(--ink)}.byline b a{color:var(--ink);text-decoration:none}.byline p{margin:6px 0 0;font-size:15.5px;color:var(--muted)}
.getbox{background:var(--ink);color:#d9dfe8;padding:32px 24px;margin:48px 0 0}
@media (min-width:700px){.getbox{padding:40px 44px}}
.getbox h2{color:#fff;font-size:30px;margin:0 0 10px}.getbox .lead{color:#d9dfe8;font-size:17px;margin:0 0 18px}
.getbox label{color:#fff}.getbox input{border-color:transparent}
.getbox .btn{width:100%;margin-top:18px;background:var(--gold-lt);color:var(--ink)}.getbox .btn:hover{background:#d8b650;color:var(--ink)}
.f{margin:0 0 8px}.hint{display:block;margin-top:6px;font-size:14px;color:#ffb4a8}.hint:empty{display:none}
.hint button{background:none;border:0;padding:0;font:inherit;color:var(--gold-lt);text-decoration:underline;cursor:pointer;min-height:24px}
.small{font-size:13.5px;color:#aeb8c6;margin:14px 0 0}.small a{color:var(--gold-lt)}
.consent{display:flex;gap:12px;align-items:flex-start;font-size:14px;margin:14px 0 0}.consent input{width:22px;height:22px;margin:2px 0 0;flex:0 0 22px}
details.ctry{margin:12px 0 0;font-size:15px}details.ctry summary{cursor:pointer;list-style:none;padding:8px 0;min-height:44px;display:flex;align-items:center;gap:4px}details.ctry summary::-webkit-details-marker{display:none}details.ctry summary u{color:var(--gold-lt)}
.related{margin:52px 0 0}.related h2{font-size:28px}.related ul{list-style:none;padding:0;margin:14px 0 0}.related li{border-top:1px solid var(--line);padding:18px 0}
.related a{font:500 21px/1.3 var(--serif);color:var(--ink);text-decoration:none}.related a:hover{text-decoration:underline;text-decoration-color:var(--gold)}.related .meta{margin-top:6px}
.draftnote{background:#fff3cd;border-left:3px solid var(--gold);padding:12px 16px;font-size:15px;margin:0 0 22px}
.band{background:var(--stone);padding:56px 0}.band .w{display:grid;gap:18px}@media (min-width:900px){.band .w{grid-template-columns:1.4fr 1fr;align-items:center}}
.band h2{margin:0 0 8px}.band p{color:var(--muted);margin:0}.rss{font-size:14px;color:var(--muted);margin:26px 0 0}`;


// The blog's topics. The slug is the web address (/blog/category/<slug>); keep slugs stable once used.
export const CATEGORIES = [
  ['church-structure-and-systems', 'Church Structure & Systems', 'Organization, policies and standard operating procedures that let a Church run with order.'],
  ['pastoral-leadership', 'Pastoral Leadership', 'Leadership principles and the responsibilities of the Pastor.'],
  ['church-workforce', 'Church Workforce', 'Workers, departments and training: raising a workforce that is faithful, trained and effective.'],
  ['church-governance', 'Church Governance', 'Boards, elders and accountability.'],
  ['church-growth-and-retention', 'Church Growth & Retention', 'Discipleship, follow-up and keeping the members God sends.'],
  ['church-administration', 'Church Administration', 'Finance, operations and management.'],
];
export const catName = slug => (CATEGORIES.find(c => c[0] === slug) || [])[1] || '';
const catNav = (cur = '') => `<nav class=cats aria-label=Topics><a href=/blog${cur ? '' : ' aria-current=page'}>All articles</a>${CATEGORIES.map(([s, n]) => `<a href="/blog/category/${s}"${s === cur ? ' aria-current=page' : ''}>${esc(n)}</a>`).join('')}</nav>`;

// A whole page: the site's head, header and footer around the blog's content.
function wrap(v, title, body, meta = {}) {
  const url = meta.url || '', img = meta.image ? v.site + meta.image : v.site + '/static/og.jpg?v=1';
  return `<!doctype html><html lang=en><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<meta name=description content="${esc(meta.description || title)}"><meta name=theme-color content="#0f1e33">${meta.noindex ? '<meta name=robots content="noindex">' : ''}
<link rel=icon type=image/png href="/static/icon.png?v=1"><link rel=apple-touch-icon href="/static/apple-touch-icon.png?v=1">
<link rel=preload href="/site/fonts/spectral-latin-500-normal.woff2" as=font type="font/woff2" crossorigin>
${url ? `<link rel=canonical href="${esc(url)}"><meta property=og:type content=${meta.type || 'website'}><meta property=og:url content="${esc(url)}"><meta property=og:title content="${esc(title)}"><meta property=og:description content="${esc(meta.description || '')}"><meta property=og:image content="${esc(img)}"><meta name=twitter:card content=summary_large_image>` : ''}
<link rel=alternate type=application/rss+xml title="Blog" href="${esc(v.site)}/blog/rss.xml">${meta.ld ? `<script type=application/ld+json>${JSON.stringify(meta.ld).replace(/</g, '\\u003c')}</script>` : ''}
<style>${SITE_CSS()}${CSS}</style></head><body><a class=skip href="#main">Skip to content</a>
${siteHeader('/blog')}
<main id=main>${body}</main>
${siteFooter()}</body></html>`;
}
const freeBand = v => `<section class=band><div class=w><div><h2>Start with the free book</h2><p>23 Signs Your Church Structure or System Is Broken. Read it in one evening, then score your Church with the free scorecard.</p></div>
<div><a class="btn" href="${esc(v.join || '')}/">Get the free book</a></div></div></section>`;
const crumbs = (site, list) => ({ '@type': 'BreadcrumbList', itemListElement: list.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: site + p })) });
const org = v => ({ '@type': 'Organization', name: v.brand, url: v.site + '/', logo: v.site + '/static/icon.png' });
const cardMeta = p => `<p class=meta>${catName(p.category) ? `<a href="/blog/category/${esc(p.category)}">${esc(catName(p.category))}</a>, ` : ''}${longDate(p.published_at)}, ${readMinutes(p.body)} min read</p>`;
const card = p => `<li class=pc>${p.cover ? `<a href="/blog/${esc(p.slug)}" tabindex=-1 aria-hidden=true><img src="${imgUrl(esc(p.cover))}" alt="" loading=lazy decoding=async width=1200 height=630></a>` : ''}<div class=in>${cardMeta(p)}<h2><a href="/blog/${esc(p.slug)}">${esc(p.title)}</a></h2><p>${esc(summary(p))}</p><a class=go href="/blog/${esc(p.slug)}" aria-label="Read the article: ${esc(p.title)}">Read the article</a></div></li>`;

/** v = { site, brand, address, posts, page, pages, author (optional, for the author page) } */
export function renderList(v) {
  const a = v.author, c = !a && CATEGORIES.find(x => x[0] === v.category);
  const path = a ? `/blog/author/${a.slug}` : c ? `/blog/category/${c[0]}` : '/blog', title = a ? `${a.name} | ${v.brand}` : c ? `${c[1]} | ${v.brand} blog` : `Blog | ${v.brand}`;
  const desc = a ? clipDesc(a.bio || `Articles by ${a.name}.`) : c ? clipDesc(`${c[2]} Articles for Pastors and Church leaders by ${v.brand}.`) : `Practical articles for Pastors and Church leaders on building Church structures and systems that work, by ${v.brand}.`;
  const url = v.site + path + (v.page > 1 ? `?page=${v.page}` : '');
  const body = `<div class=blog><div class=w>${a ? `<p class=crumbs><a href=/blog>Blog</a> &rsaquo; ${esc(a.name)}</p>` : c ? `<p class=crumbs><a href=/blog>Blog</a> &rsaquo; ${esc(c[1])}</p>` : ''}<p class=kicker>${a ? esc(a.role || 'Author') : c ? 'Topic' : 'The blog'}</p>
<h1 class=t>${a ? esc(a.name) : c ? esc(c[1]) : 'Build a Church that works'}</h1><p class=lede>${a ? esc(a.bio || '') : c ? esc(c[2]) : 'Practical teaching for Pastors, Bishops and Church leaders on structures, systems and teams.'}</p>
${a ? '' : catNav(c ? c[0] : '')}
${c && !v.posts.length ? `<div class=empty><p>Articles on this topic are on the way.</p><a class=go href=/blog>See all articles</a></div>` : v.posts.length ? `<ul class=posts>${v.posts.map(card).join('')}</ul>` : `<div class=empty><p>New articles are on the way.</p></div>`}
${v.pages > 1 ? `<nav class=pager aria-label=Pages>${v.page > 1 ? `<a href="${path}?page=${v.page - 1}">Newer articles</a>` : '<span></span>'}${v.page < v.pages ? `<a href="${path}?page=${v.page + 1}">Older articles</a>` : ''}</nav>` : ''}
<p class=rss><a href=/blog/rss.xml>Follow the blog by RSS</a></p></div></div>${freeBand(v)}`;
  const ld = { '@context': 'https://schema.org', '@graph': [crumbs(v.site, a ? [['Blog', '/blog'], [a.name, path]] : c ? [['Blog', '/blog'], [c[1], path]] : [['Blog', '/blog']]),
    a ? { '@type': 'ProfilePage', mainEntity: { '@type': 'Person', name: a.name, jobTitle: a.role || undefined, description: a.bio || undefined, url: v.site + path } }
      : { '@type': 'Blog', name: `${v.brand} blog`, url: v.site + '/blog', publisher: org(v), blogPost: v.posts.map(p => ({ '@type': 'BlogPosting', headline: p.title, url: `${v.site}/blog/${p.slug}`, datePublished: isoDay(p.published_at) })) }] };
  return wrap(v, title, body, { description: desc, url, ld, noindex: (v.page > 1 || !!c) && !v.posts.length });
}

/** v = { site, brand, address, post, related, form: { country, eu, consent, note, tracking, button }, preview } */
export function renderPost(v) {
  const p = v.post, url = `${v.site}/blog/${p.slug}`, desc = summary(p), { html, toc } = withAnchors(mdHtml(p.body));
  const f = v.form || {};
  const country = f.country ? `<details class=ctry data-zones="${esc(f.zones || '')}"><summary>Country: <b>${esc(f.country)}</b> <u>change</u></summary><label for=country>Country</label><input id=country name=country autocomplete=country-name value="${esc(f.country)}"><input type=hidden name=ca value="${esc(f.country)}"></details>`
    : `<div class=f><label for=country>Country</label><input id=country name=country required autocomplete=country-name></div>`;
  const sub = `<section class=getbox id=get><form id=signup method=post action=/subscribe novalidate><h2>Get the free manual</h2>
<p class=lead>${esc(f.pitch || 'Find out where your Church structure is weak, sign by sign, and what to do about it.')}</p>
<div class=f><label for=name>First name</label><input id=name name=name type=text required autocomplete=given-name maxlength=80 aria-describedby=name-h><span class=hint id=name-h aria-live=polite></span></div>
<div class=f><label for=email>Email address</label><input id=email name=email type=email required autocomplete=email inputmode=email autocapitalize=off spellcheck=false maxlength=120 aria-describedby=email-h><span class=hint id=email-h aria-live=polite></span></div>
${country}<input type=hidden name=tz id=tz><input class=hp name=website tabindex=-1 autocomplete=off aria-hidden=true>${f.tracking || ''}
${f.eu ? `<div class=consent><input type=checkbox id=consent name=consent value=1 required><label for=consent style="font:inherit;margin:0">${esc(f.consent || '')}</label></div>` : ''}
<button class=btn type=submit>${esc(f.button || 'Send me the free manual')}</button>${f.eu ? '' : `<p class=small>${esc(f.note || '')}</p>`}</form></section>`;
  const a = p.author_name ? `<a href="/blog/author/${esc(p.author)}">${esc(p.author_name)}</a>` : '';
  const updated = p.updated_at && p.published_at && new Date(p.updated_at) - new Date(p.published_at) > 864e5 ? `, updated ${longDate(p.updated_at)}` : '';
  const body = `<div class=blog><div class="w"><div class=col>${v.preview ? `<p class=draftnote><b>Preview.</b> ${p.status === 'published' ? 'This is how the live article looks.' : 'This article is a draft. Only you can see it.'}</p>` : ''}
<p class=crumbs><a href=/blog>Blog</a> &rsaquo; ${catName(p.category) ? `<a href="/blog/category/${esc(p.category)}">${esc(catName(p.category))}</a> &rsaquo; ` : ''}${esc(p.title)}</p><article class=art><header>${catName(p.category) ? `<p class=kicker>${esc(catName(p.category))}</p>` : ''}<h1 class=t>${esc(p.title)}</h1>
<p class=meta>${a ? `By ${a}, ` : ''}${p.published_at ? `<time datetime="${isoDay(p.published_at)}">${longDate(p.published_at)}</time>` : 'Not published yet'}${updated}, ${readMinutes(p.body)} min read</p>
${p.excerpt ? `<p class=lede>${esc(p.excerpt)}</p>` : ''}</header>
${p.cover ? `<figure class=cover><img src="${imgUrl(esc(p.cover))}" alt="" width=1200 height=630 fetchpriority=high></figure>` : ''}
${toc.length >= 3 ? `<nav class=toc aria-label="In this article"><b>In this article</b><ol>${toc.map(([id, t]) => `<li><a href="#${id}">${t}</a></li>`).join('')}</ol></nav>` : ''}
<div class=prose>${html}</div></article>
${p.author_name ? `<div class=byline>${p.author === 'kevin-ashwe' ? '<picture><source srcset="/static/kevin.webp?v=1" type="image/webp"><img src="/static/kevin.jpg?v=1" alt="" width=64 height=64 loading=lazy></picture>' : ''}<div><b>${a}</b>${p.author_bio ? `<p>${esc(p.author_bio)}</p>` : ''}</div></div>` : ''}
${sub}
${v.related?.length ? `<section class=related><h2>More from the blog</h2><ul>${v.related.map(r => `<li><a href="/blog/${esc(r.slug)}">${esc(r.title)}</a><p class=meta>${longDate(r.published_at)}, ${readMinutes(r.body)} min read</p></li>`).join('')}</ul></section>` : ''}
</div></div></div><script>${FORM_JS}</script>${f.scripts || ''}`;
  const ld = { '@context': 'https://schema.org', '@graph': [crumbs(v.site, [['Blog', '/blog'], ...(catName(p.category) ? [[catName(p.category), '/blog/category/' + p.category]] : []), [p.title, '/blog/' + p.slug]]),
    { '@type': 'BlogPosting', headline: p.title, description: desc, articleSection: catName(p.category) || undefined, url, mainEntityOfPage: url, datePublished: isoDay(p.published_at), dateModified: isoDay(p.updated_at || p.published_at),
      wordCount: plain(p.body).split(' ').length, image: p.cover ? v.site + imgUrl(p.cover) : v.site + '/static/og.jpg',
      author: p.author_name ? { '@type': 'Person', name: p.author_name, url: `${v.site}/blog/author/${p.author}` } : org(v), publisher: org(v), inLanguage: 'en' }] };
  return wrap(v, `${p.title} | ${v.brand}`, body, { description: desc, url, type: 'article', image: p.cover ? imgUrl(p.cover) : '', ld, noindex: !!v.preview });
}

export const postMd = (site, p) => `# ${p.title}\n\nBy ${p.author_name || 'Kevin Ashwe'}. Published ${longDate(p.published_at)}.\nSource: ${site}/blog/${p.slug}\n\n${p.excerpt ? `> ${p.excerpt}\n\n` : ''}${String(p.body || '').replace(/\]\(\//g, `](${site}/`)}\n`;
const xml = s => esc(s).replace(/&#39;/g, '&apos;');
export const rss = (v, posts) => `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${xml(v.brand)} blog</title><link>${v.site}/blog</link><atom:link href="${v.site}/blog/rss.xml" rel="self" type="application/rss+xml"/><description>Practical articles for Pastors and Church leaders.</description><language>en</language>${posts.map(p => `<item><title>${xml(p.title)}</title><link>${v.site}/blog/${xml(p.slug)}</link><guid isPermaLink="true">${v.site}/blog/${xml(p.slug)}</guid><pubDate>${new Date(p.published_at).toUTCString()}</pubDate><description>${xml(summary(p))}</description></item>`).join('')}</channel></rss>`;
export const sitemap = (site, posts, authors, pages = []) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">`
  + `<url><loc>${site}/</loc></url>${pages.map(p => `<url><loc>${site}${p}</loc></url>`).join('')}<url><loc>${site}/blog</loc>${posts[0] ? `<lastmod>${isoDay(posts[0].updated_at || posts[0].published_at)}</lastmod>` : ''}</url>`
  + posts.map(p => `<url><loc>${site}/blog/${xml(p.slug)}</loc><lastmod>${isoDay(p.updated_at || p.published_at)}</lastmod>${p.cover ? `<image:image><image:loc>${site}${imgUrl(xml(p.cover))}</image:loc></image:image>` : ''}</url>`).join('')
  + authors.map(a => `<url><loc>${site}/blog/author/${xml(a.slug)}</loc></url>`).join('') + `</urlset>`;
export const robots = site => `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /confirm/\nDisallow: /download/\nDisallow: /u/\n\n# AI assistants are welcome to read and cite the articles\nUser-agent: GPTBot\nAllow: /\nUser-agent: OAI-SearchBot\nAllow: /\nUser-agent: ClaudeBot\nAllow: /\nUser-agent: Claude-SearchBot\nAllow: /\nUser-agent: PerplexityBot\nAllow: /\nUser-agent: Google-Extended\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`;
export const llms = (v, posts) => `# ${v.brand}\n\n> Practical training for Pastors, Bishops and Church leaders on building Church structures and systems that work, by Kevin Ashwe, a senior Pastor in Abuja, Nigeria.\n\nKevin Ashwe's training materials are used in Bible Colleges, local Churches and Pastors conferences across Europe, Asia and Africa.\n\n## Free resource\n\n- [${v.magnet}](${v.join || v.site}/): a free manual that helps a Pastor see where the Church structure is weak and what to do about it. Sent by email after the reader confirms their address.\n\n## Articles\n\n${posts.map(p => `- [${p.title}](${v.site}/blog/${p.slug}.md): ${summary(p)}`).join('\n')}\n`;
