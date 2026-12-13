// The blog's text helpers and page layouts. Pure functions (no database), so they can be tested.
// Articles are written in simple markdown: "## " headings, "### " sub headings, "- " and "1. " lists, "> " quotes,
// **bold**, *italic*, [links](/...) and pictures ![caption](/blog/img/img-abc123.jpg) on their own line.
import { esc } from './util.js';
import { shell, FORM_JS } from './landing-page.js';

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

const CSS = `.bar{background:#14283f}.bar .in{max-width:1040px;margin:0 auto;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 16px}
.bar .logo{color:#fff;font:600 17px/1.2 Georgia,"Times New Roman",serif;text-decoration:none;padding:10px 0}.bar nav{display:flex;align-items:center;gap:4px}
.bar nav a{color:#fff;font:600 14px Arial,sans-serif;text-decoration:none;padding:12px 8px}.bar nav a.btn{width:auto;white-space:nowrap;min-height:40px;padding:10px 14px;color:#14283f;font-size:14px;border-radius:8px;display:inline-block}
.bar nav a:focus-visible{outline:3px solid #ffcf33;outline-offset:2px}
.blog{max-width:720px;margin:0 auto;padding:24px 16px 48px}.blog.wide{max-width:1040px}
.crumbs{font:13px Arial,sans-serif;color:#5b6876;margin:0 0 16px}.crumbs a{color:#5b6876}
.meta{font:13.5px Arial,sans-serif;color:#5b6876;margin:8px 0 0}.meta a{color:#5b6876}
.posts{display:grid;gap:16px;margin:24px 0 0;padding:0;list-style:none}
.pc{background:#fff;border:1px solid #e4ddcf;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(20,40,63,.06);display:flex;flex-direction:column}
.pc>a{display:block;min-width:0}.pc img{width:100%;height:auto;aspect-ratio:1200/630;object-fit:cover;display:block;background:#e9e3d6}.pc .in{padding:16px;display:flex;flex-direction:column;flex:1}
.pc h2{font-size:21px;margin:8px 0}.pc h2 a{color:#14283f;text-decoration:none}.pc h2 a:hover{text-decoration:underline}
.pc p{margin:0 0 12px;color:#2a3f57;font-size:15.5px}.pc .more{margin-top:auto;font:600 14.5px Arial,sans-serif}
.pager{display:flex;justify-content:space-between;margin:24px 0 0;font:600 15px Arial,sans-serif}.pager a{padding:12px 0}
h1.t{font-size:30px;line-height:1.2}.lede{font-size:19px;line-height:1.5;color:#2a3f57;margin:16px 0 0}
.cover{margin:24px 0 0}.cover img{width:100%;height:auto;border-radius:12px;display:block}
.toc{background:#fff;border:1px solid #e4ddcf;border-radius:12px;padding:12px 16px;margin:24px 0 0;font-size:15.5px}.toc b{font:600 13px Arial,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#5b6876}
.toc ol{margin:8px 0 0;padding-left:20px}.toc li{margin:4px 0}.toc a{display:inline-block;padding:4px 0}
.prose{font-size:18px;line-height:1.7;margin-top:24px}.prose p{margin:0 0 18px}.prose h2{font-size:25px;margin:40px 0 12px;scroll-margin-top:16px}.prose h3{font-size:20px;margin:28px 0 8px}
.prose ul,.prose ol{margin:0 0 18px;padding-left:24px}.prose li{margin:0 0 8px}
.prose blockquote{margin:24px 0;padding:12px 16px;border-left:4px solid #ffcf33;background:#fff;border-radius:0 8px 8px 0;font:600 19px/1.5 Georgia,"Times New Roman",serif;color:#14283f}
.prose figure{margin:24px 0}.prose figure img{width:100%;height:auto;border-radius:8px;display:block}.prose figcaption{font-size:14px;color:#5b6876;text-align:center;margin-top:8px}
.getbox{margin:40px 0 0}.getbox .card{position:static}.getbox h2{font-size:22px}
.byline{display:flex;gap:16px;align-items:flex-start;background:#fff;border:1px solid #e4ddcf;border-radius:12px;padding:16px;margin:32px 0 0}
.byline img{width:64px;height:64px;border-radius:50%;flex:0 0 64px;object-fit:cover}.byline p{margin:4px 0 0;font-size:15px;color:#2a3f57}
.related{margin:40px 0 0}.related h2{font-size:22px}.related ul{list-style:none;padding:0;margin:12px 0 0}.related li{border-top:1px solid #e4ddcf;padding:12px 0}.related a{font:600 17px/1.35 Georgia,"Times New Roman",serif;color:#14283f}
.empty{background:#fff;border:1px solid #e4ddcf;border-radius:12px;padding:24px;text-align:center;margin-top:24px}
.draftnote{background:#fff3cd;border:1px solid #e0c36c;border-radius:8px;padding:12px;font:14px Arial,sans-serif;margin:0 0 16px}

.cats{display:flex;flex-wrap:wrap;gap:8px;margin:22px 0 0}.cats a{font:600 14px Arial,sans-serif;color:#14283f;text-decoration:none;border:1px solid #d6dbe2;border-radius:999px;padding:9px 14px;background:#fff}
.cats a[aria-current]{background:#14283f;border-color:#14283f;color:#fff}.cats a:hover{border-color:#14283f}
@media (min-width:820px){.posts{grid-template-columns:1fr 1fr 1fr}.blog{padding-top:40px}h1.t{font-size:40px}.posts.two{grid-template-columns:1fr 1fr}}`;

// The blog's topics. The slug is the web address (/blog/category/<slug>); keep slugs stable once used.
export const CATEGORIES = [
  ['church-structure-and-systems', 'Church Structure & Systems', 'Organization, policies and standard operating procedures that let a Church run with order.'],
  ['pastoral-leadership', 'Pastoral Leadership', 'Leadership principles and the responsibilities of the pastor.'],
  ['church-workforce', 'Church Workforce', 'Workers, departments and training: raising a workforce that is faithful, trained and effective.'],
  ['church-governance', 'Church Governance', 'Boards, elders and accountability.'],
  ['church-growth-and-retention', 'Church Growth & Retention', 'Discipleship, follow-up and keeping the members God sends.'],
  ['church-administration', 'Church Administration', 'Finance, operations and management.'],
];
export const catName = slug => (CATEGORIES.find(c => c[0] === slug) || [])[1] || '';
const catNav = (cur = '') => `<nav class=cats aria-label=Topics><a href=/blog${cur ? '' : ' aria-current=page'}>All articles</a>${CATEGORIES.map(([s, n]) => `<a href="/blog/category/${s}"${s === cur ? ' aria-current=page' : ''}>${esc(n)}</a>`).join('')}</nav>`;

const header = v => `<header class=bar><div class=in><a class=logo href=/blog>${esc(v.brand || 'Blog')}</a><nav aria-label=Main>${v.join ? '<a href=/>Home</a>' : ''}<a href=/blog>Articles</a><a class=btn href="${esc(v.join || '')}/">Free book</a></nav></div></header>`;
const footer = v => `<p class=foot>${esc(v.brand || '')}${v.address ? ', ' + esc(v.address) : ''} &middot; <a href="${esc(v.join || '')}/">Free book</a> &middot; <a href=/blog>Blog</a> &middot; <a href=/blog/rss.xml>RSS</a> &middot; <a href="${esc(v.join || '')}/privacy">Privacy</a></p>`;
const wrap = (v, title, body, meta) => shell(title, `${header(v)}${body}`, `<style>${CSS}</style>`, { preload: false, rss: v.site + '/blog/rss.xml', ...meta });
const crumbs = (site, list) => ({ '@type': 'BreadcrumbList', itemListElement: list.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: site + p })) });
const org = v => ({ '@type': 'Organization', name: v.brand, url: v.site + '/', logo: v.site + '/static/icon.png' });
const cardMeta = p => `<p class=meta>${catName(p.category) ? `<a href="/blog/category/${esc(p.category)}">${esc(catName(p.category))}</a> &middot; ` : ''}${longDate(p.published_at)}${p.author_name ? ` &middot; ${esc(p.author_name)}` : ''} &middot; ${readMinutes(p.body)} min read</p>`;
const card = p => `<li class=pc>${p.cover ? `<a href="/blog/${esc(p.slug)}" tabindex=-1 aria-hidden=true><img src="${imgUrl(esc(p.cover))}" alt="" loading=lazy decoding=async width=1200 height=630></a>` : ''}<div class=in>${cardMeta(p)}<h2><a href="/blog/${esc(p.slug)}">${esc(p.title)}</a></h2><p>${esc(summary(p))}</p><a class=more href="/blog/${esc(p.slug)}" aria-label="Read the article: ${esc(p.title)}">Read the article &rarr;</a></div></li>`;

/** v = { site, brand, address, posts, page, pages, author (optional, for the author page) } */
export function renderList(v) {
  const a = v.author, c = !a && CATEGORIES.find(x => x[0] === v.category);
  const path = a ? `/blog/author/${a.slug}` : c ? `/blog/category/${c[0]}` : '/blog', title = a ? `${a.name} | ${v.brand}` : c ? `${c[1]} | ${v.brand} blog` : `Blog | ${v.brand}`;
  const desc = a ? clipDesc(a.bio || `Articles by ${a.name}.`) : c ? clipDesc(`${c[2]} Articles for pastors and Church leaders by ${v.brand}.`) : `Practical articles for pastors and Church leaders on building Church structures and systems that work, by ${v.brand}.`;
  const url = v.site + path + (v.page > 1 ? `?page=${v.page}` : '');
  const body = `<main class="blog wide">${a ? `<p class=crumbs><a href=/blog>Blog</a> &rsaquo; ${esc(a.name)}</p>` : c ? `<p class=crumbs><a href=/blog>Blog</a> &rsaquo; ${esc(c[1])}</p>` : ''}<span class=eyebrow>${a ? esc(a.role || 'Author') : c ? 'Topic' : 'Articles'}</span>
<h1 class=t>${a ? esc(a.name) : c ? esc(c[1]) : 'Build a Church that works'}</h1><p class=lede>${a ? esc(a.bio || '') : c ? esc(c[2]) : 'Practical teaching for pastors, bishops and Church leaders on structures, systems and teams.'}</p>
${a ? '' : catNav(c ? c[0] : '')}
${c && !v.posts.length ? `<div class=empty><p>Articles on this topic are on the way.</p><a class=btn href=/blog style="max-width:320px;margin:0 auto">See all articles</a></div>` : v.posts.length ? `<ul class=posts>${v.posts.map(card).join('')}</ul>` : `<div class=empty><p>New articles are on the way.</p><a class=btn href="${esc(v.join || '')}/" style="max-width:320px;margin:0 auto">Get the free manual</a></div>`}
${v.pages > 1 ? `<nav class=pager aria-label=Pages>${v.page > 1 ? `<a href="${path}?page=${v.page - 1}">&larr; Newer articles</a>` : '<span></span>'}${v.page < v.pages ? `<a href="${path}?page=${v.page + 1}">Older articles &rarr;</a>` : ''}</nav>` : ''}
${footer(v)}</main>`;
  const ld = { '@context': 'https://schema.org', '@graph': [crumbs(v.site, a ? [['Blog', '/blog'], [a.name, path]] : c ? [['Blog', '/blog'], [c[1], path]] : [['Blog', '/blog']]),
    a ? { '@type': 'ProfilePage', mainEntity: { '@type': 'Person', name: a.name, jobTitle: a.role || undefined, description: a.bio || undefined, url: v.site + path } }
      : { '@type': 'Blog', name: `${v.brand} blog`, url: v.site + '/blog', publisher: org(v), blogPost: v.posts.map(p => ({ '@type': 'BlogPosting', headline: p.title, url: `${v.site}/blog/${p.slug}`, datePublished: isoDay(p.published_at) })) }] };
  return wrap(v, title, body, { description: desc, url, ld, noindex: (v.page > 1 || !!c) && !v.posts.length });
}

/** v = { site, brand, address, post, related, form: { country, eu, consent, note, tracking, button }, preview } */
export function renderPost(v) {
  const p = v.post, url = `${v.site}/blog/${p.slug}`, desc = summary(p), { html, toc } = withAnchors(mdHtml(p.body));
  const f = v.form || {};
  const country = f.country ? `<details class=ctry><summary>Country: <b>${esc(f.country)}</b> <u>change</u></summary><label for=country>Country</label><input id=country name=country autocomplete=country-name value="${esc(f.country)}"></details>`
    : `<div class=f><label for=country>Country</label><input id=country name=country required autocomplete=country-name></div>`;
  const sub = `<section class=getbox id=get><form class=card id=signup method=post action=/subscribe novalidate><h2>Get the free manual</h2>
<p class=lead>${esc(f.pitch || 'Find out where your Church structure is weak, sign by sign, and what to do about it.')}</p>
<div class=f><label for=name>First name</label><input id=name name=name type=text required autocomplete=given-name maxlength=80 aria-describedby=name-h><span class=hint id=name-h aria-live=polite></span></div>
<div class=f><label for=email>Email address</label><input id=email name=email type=email required autocomplete=email inputmode=email autocapitalize=off spellcheck=false maxlength=120 aria-describedby=email-h><span class=hint id=email-h aria-live=polite></span></div>
${country}<input class=hp name=website tabindex=-1 autocomplete=off aria-hidden=true>${f.tracking || ''}
${f.eu ? `<div class=consent><input type=checkbox id=consent name=consent value=1 required><label for=consent style="font:inherit;margin:0">${esc(f.consent || '')}</label></div>` : ''}
<button class=btn type=submit>${esc(f.button || 'Send me the free manual')}</button>${f.eu ? '' : `<p class=small>${esc(f.note || '')}</p>`}</form></section>`;
  const a = p.author_name ? `<a href="/blog/author/${esc(p.author)}">${esc(p.author_name)}</a>` : '';
  const updated = p.updated_at && p.published_at && new Date(p.updated_at) - new Date(p.published_at) > 864e5 ? ` &middot; Updated ${longDate(p.updated_at)}` : '';
  const body = `<main class=blog>${v.preview ? `<p class=draftnote><b>Preview.</b> ${p.status === 'published' ? 'This is how the live article looks.' : 'This article is a draft. Only you can see it.'}</p>` : ''}
<p class=crumbs><a href=/blog>Blog</a> &rsaquo; ${catName(p.category) ? `<a href="/blog/category/${esc(p.category)}">${esc(catName(p.category))}</a> &rsaquo; ` : ''}${esc(p.title)}</p><article><header><h1 class=t>${esc(p.title)}</h1>
<p class=meta>${a ? `By ${a} &middot; ` : ''}${p.published_at ? `<time datetime="${isoDay(p.published_at)}">${longDate(p.published_at)}</time>` : 'Not published yet'}${updated} &middot; ${readMinutes(p.body)} min read</p>
${p.excerpt ? `<p class=lede>${esc(p.excerpt)}</p>` : ''}</header>
${p.cover ? `<figure class=cover><img src="${imgUrl(esc(p.cover))}" alt="" width=1200 height=630 fetchpriority=high></figure>` : ''}
${toc.length >= 3 ? `<nav class=toc aria-label="In this article"><b>In this article</b><ol>${toc.map(([id, t]) => `<li><a href="#${id}">${t}</a></li>`).join('')}</ol></nav>` : ''}
<div class=prose>${html}</div></article>
${p.author_name ? `<div class=byline>${p.author === 'kevin-ashwe' ? '<picture><source srcset="/static/kevin.webp?v=1" type="image/webp"><img src="/static/kevin.jpg?v=1" alt="" width=64 height=64 loading=lazy></picture>' : ''}<div><b>${a}</b>${p.author_bio ? `<p>${esc(p.author_bio)}</p>` : ''}</div></div>` : ''}
${sub}
${v.related?.length ? `<section class=related><h2>More from the blog</h2><ul>${v.related.map(r => `<li><a href="/blog/${esc(r.slug)}">${esc(r.title)}</a><p class=meta>${longDate(r.published_at)} &middot; ${readMinutes(r.body)} min read</p></li>`).join('')}</ul></section>` : ''}
${footer(v)}</main><script>${FORM_JS}</script>${f.scripts || ''}`;
  const ld = { '@context': 'https://schema.org', '@graph': [crumbs(v.site, [['Blog', '/blog'], ...(catName(p.category) ? [[catName(p.category), '/blog/category/' + p.category]] : []), [p.title, '/blog/' + p.slug]]),
    { '@type': 'BlogPosting', headline: p.title, description: desc, articleSection: catName(p.category) || undefined, url, mainEntityOfPage: url, datePublished: isoDay(p.published_at), dateModified: isoDay(p.updated_at || p.published_at),
      wordCount: plain(p.body).split(' ').length, image: p.cover ? v.site + imgUrl(p.cover) : v.site + '/static/og.jpg',
      author: p.author_name ? { '@type': 'Person', name: p.author_name, url: `${v.site}/blog/author/${p.author}` } : org(v), publisher: org(v), inLanguage: 'en' }] };
  return wrap(v, `${p.title} | ${v.brand}`, body, { description: desc, url, type: 'article', image: p.cover ? imgUrl(p.cover) : '', ld, noindex: !!v.preview });
}

export const postMd = (site, p) => `# ${p.title}\n\nBy ${p.author_name || 'Kevin Ashwe'}. Published ${longDate(p.published_at)}.\nSource: ${site}/blog/${p.slug}\n\n${p.excerpt ? `> ${p.excerpt}\n\n` : ''}${String(p.body || '').replace(/\]\(\//g, `](${site}/`)}\n`;
const xml = s => esc(s).replace(/&#39;/g, '&apos;');
export const rss = (v, posts) => `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${xml(v.brand)} blog</title><link>${v.site}/blog</link><atom:link href="${v.site}/blog/rss.xml" rel="self" type="application/rss+xml"/><description>Practical articles for pastors and Church leaders.</description><language>en</language>${posts.map(p => `<item><title>${xml(p.title)}</title><link>${v.site}/blog/${xml(p.slug)}</link><guid isPermaLink="true">${v.site}/blog/${xml(p.slug)}</guid><pubDate>${new Date(p.published_at).toUTCString()}</pubDate><description>${xml(summary(p))}</description></item>`).join('')}</channel></rss>`;
export const sitemap = (site, posts, authors, pages = []) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">`
  + `<url><loc>${site}/</loc></url>${pages.map(p => `<url><loc>${site}${p}</loc></url>`).join('')}<url><loc>${site}/blog</loc>${posts[0] ? `<lastmod>${isoDay(posts[0].updated_at || posts[0].published_at)}</lastmod>` : ''}</url>`
  + posts.map(p => `<url><loc>${site}/blog/${xml(p.slug)}</loc><lastmod>${isoDay(p.updated_at || p.published_at)}</lastmod>${p.cover ? `<image:image><image:loc>${site}${imgUrl(xml(p.cover))}</image:loc></image:image>` : ''}</url>`).join('')
  + authors.map(a => `<url><loc>${site}/blog/author/${xml(a.slug)}</loc></url>`).join('') + `</urlset>`;
export const robots = site => `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /confirm/\nDisallow: /download/\nDisallow: /u/\n\n# AI assistants are welcome to read and cite the articles\nUser-agent: GPTBot\nAllow: /\nUser-agent: OAI-SearchBot\nAllow: /\nUser-agent: ClaudeBot\nAllow: /\nUser-agent: Claude-SearchBot\nAllow: /\nUser-agent: PerplexityBot\nAllow: /\nUser-agent: Google-Extended\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`;
export const llms = (v, posts) => `# ${v.brand}\n\n> Practical training for pastors, bishops and Church leaders on building Church structures and systems that work, by Kevin Ashwe, a senior pastor in Abuja, Nigeria.\n\nKevin Ashwe's training materials are used in Bible Colleges, local Churches and Pastors conferences across Europe, Asia and Africa.\n\n## Free resource\n\n- [${v.magnet}](${v.join || v.site}/): a free manual that helps a pastor see where the Church structure is weak and what to do about it. Sent by email after the reader confirms their address.\n\n## Articles\n\n${posts.map(p => `- [${p.title}](${v.site}/blog/${p.slug}.md): ${summary(p)}`).join('\n')}\n`;
