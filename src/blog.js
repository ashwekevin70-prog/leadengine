import { zonesOf } from './zone-countries.js';
// The blog: public articles at /blog (with sign-up box, RSS, sitemap, AI-friendly text) and the editor at /admin/blog.
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { q } from './db.js';
import { esc, SITE } from './mail.js';
import { MAIN, mainHost, SITE_PAGES } from './site.js';
// The blog lives on the main address (kevinashwe.com/blog) when STORE_URL is set; the sign-up links still go to the leads site.
const BASE = () => MAIN() || SITE;
import { getSettings, setSetting } from './ads/settings.js';
import { writeArticle, aiConfigured } from './ads/brain.js';
import { trackingFields, trackingScripts } from './ads/tracking.js';
import { CATEGORIES, renderList, renderPost, postMd, rss, sitemap, robots, llms, slugify, summary, longDate, readMinutes, imgUrl } from './blog-render.js';

const E = process.env, PER = 12, MAX_IMG = 3 * 1024 * 1024;
const SELECT = `SELECT p.*, a.name author_name, a.bio author_bio, a.role author_role FROM blog_posts p LEFT JOIN blog_authors a ON a.slug=p.author`;
const LIVE = `p.status='published' AND p.published_at <= now()`;

// Small 30 second cache for public pages. Cleared on every save, so changes show straight away.
const cache = new Map();
const cached = async (k, f) => { const c = cache.get(k); if (c && Date.now() - c.t < 30000) return c.v; const v = await f(); cache.set(k, { t: Date.now(), v }); return v; };
export const clearBlogCache = () => cache.clear();

export const sniffImage = b => b?.length > 12 && (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 ? ['png', 'image/png']
  : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? ['jpg', 'image/jpeg'] : b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP' ? ['webp', 'image/webp'] : null);

// IndexNow tells Bing, Yandex and others about new articles at once (Google finds them through the sitemap).
async function indexNowKey() { const s = await getSettings().catch(() => ({})); if (/^[a-f0-9]{32}$/.test(s.indexnow_key || '')) return s.indexnow_key;
  const k = crypto.randomBytes(16).toString('hex'); await setSetting('indexnow_key', k); return k; }
async function announce(paths) {
  try { const u = new URL(BASE()); if (u.protocol !== 'https:' || /localhost|127\.0\.0\.1/.test(u.hostname)) return;
    const key = await indexNowKey();
    await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ host: u.hostname, key, keyLocation: `${BASE()}/${key}.txt`, urlList: paths.map(p => BASE() + p) }) });
  } catch (e) { console.error('indexnow', e.message); }
}

// Articles shipped with the code (src/blog-posts/*.md) are added once as drafts, so Kevin can read and publish them.
export async function seedBlogPosts(dir = new URL('./blog-posts/', import.meta.url)) {
  let files = []; try { files = fs.readdirSync(dir).filter(f => f.endsWith('.md')).sort(); } catch { return 0; }
  const s = await getSettings(); let n = 0;
  for (const f of files) {
    const t = fs.readFileSync(new URL(f, dir), 'utf8').replace(/\r/g, ''), m = /^---\n([\s\S]*?)\n---\n+/.exec(t); if (!m) continue;
    const fm = Object.fromEntries(m[1].split('\n').map(l => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim().replace(/^"(.*)"$/, '$1')]));
    const slug = slugify(fm.slug || fm.title); if (!slug) continue;
    if (s['blog_seed_' + slug]) {
      // A shipped draft that Kevin has never saved in the editor follows later fixes to its file. Anything he has saved or published is left alone.
      const u = await q(`UPDATE blog_posts SET title=$2, excerpt=$3, body=$4 WHERE slug=$1 AND status='draft' AND updated_at - created_at < interval '2 seconds' AND (body<>$4 OR title<>$2 OR excerpt<>$3)`,
        [slug, fm.title || slug, fm.excerpt || '', t.slice(m[0].length).trim()]);
      n += u.rowCount; continue;
    }
    const category = CATEGORIES.some(c => c[0] === fm.category) ? fm.category : '';
    const r = await q(`INSERT INTO blog_posts(slug,title,excerpt,body,status,category) VALUES($1,$2,$3,$4,'draft',$5) ON CONFLICT(slug) DO NOTHING`, [slug, fm.title || slug, fm.excerpt || '', t.slice(m[0].length).trim(), category]);
    await setSetting('blog_seed_' + slug, '1'); n += r.rowCount;
  }
  if (n) clearBlogCache(); return n;
}

export function makeBlog({ page, NAV, admin, detectCode, regionName, needsTick, CONTENT }) {
  const pub = express.Router(), adm = express.Router();
  const wrap = f => (req, res, next) => Promise.resolve(f(req, res, next)).catch(next);
  const v = () => ({ site: BASE(), join: BASE() === SITE ? '' : SITE, brand: E.BRAND, address: E.ADDRESS, magnet: E.LEAD_MAGNET_NAME });
  const live = (n = 200, off = 0) => q(`${SELECT} WHERE ${LIVE} ORDER BY p.published_at DESC LIMIT $1 OFFSET $2`, [n, off]).then(r => r.rows);
  const html = (res, s, st = 200) => res.status(st).set('Cache-Control', 'public, max-age=60').type('html').send(s);

  // ---- public ----
  pub.get('/blog', wrap(async (req, res) => {
    const pg = Math.max(1, Math.min(500, parseInt(req.query.page) || 1));
    const out = await cached('list' + pg, async () => { const { rows: [c] } = await q(`SELECT count(*)::int n FROM blog_posts p WHERE ${LIVE}`);
      return renderList({ ...v(), posts: await live(PER, (pg - 1) * PER), page: pg, pages: Math.max(1, Math.ceil(c.n / PER)) }); });
    html(res, out);
  }));
  pub.get('/blog/rss.xml', wrap(async (_, res) => res.type('application/rss+xml').set('Cache-Control', 'public, max-age=300').send(await cached('rss', async () => rss(v(), await live(30))))));
  pub.get('/blog/category/:slug', wrap(async (req, res, next) => {
    const c = CATEGORIES.find(x => x[0] === req.params.slug); if (!c) return next();
    const pg = Math.max(1, Math.min(500, parseInt(req.query.page) || 1));
    const out = await cached('cat' + c[0] + pg, async () => { const { rows: [n] } = await q(`SELECT count(*)::int n FROM blog_posts p WHERE ${LIVE} AND p.category=$1`, [c[0]]);
      const posts = (await q(`${SELECT} WHERE ${LIVE} AND p.category=$1 ORDER BY p.published_at DESC LIMIT $2 OFFSET $3`, [c[0], PER, (pg - 1) * PER])).rows;
      return renderList({ ...v(), category: c[0], posts, page: pg, pages: Math.max(1, Math.ceil(n.n / PER)) }); });
    html(res, out);
  }));
  pub.get('/blog/author/:slug', wrap(async (req, res, next) => {
    const { rows: [a] } = await q('SELECT * FROM blog_authors WHERE slug=$1', [req.params.slug]); if (!a) return next();
    const posts = (await q(`${SELECT} WHERE ${LIVE} AND p.author=$1 ORDER BY p.published_at DESC LIMIT 100`, [a.slug])).rows;
    html(res, renderList({ ...v(), author: a, posts, page: 1, pages: 1 }));
  }));
  pub.get('/blog/img/:name', wrap(async (req, res, next) => {
    if (!/^img-[a-z0-9]+\.(png|jpg|webp)$/.test(req.params.name)) return next();
    const { rows: [i] } = await q('SELECT mime, data FROM blog_images WHERE name=$1', [req.params.name]); if (!i) return next();
    res.set('Cache-Control', 'public, max-age=31536000, immutable').type(i.mime).send(i.data);
  }));
  const one = (slug, any = false) => q(`${SELECT} WHERE p.slug=$1 ${any ? '' : `AND ${LIVE}`}`, [slug]).then(r => r.rows[0]);
  pub.get(/^\/blog\/([a-z0-9-]+)\.md$/, wrap(async (req, res, next) => { const p = await one(req.params[0]); if (!p) return next();
    res.type('text/markdown; charset=utf-8').set('Cache-Control', 'public, max-age=300').send(postMd(BASE(), p)); }));
  async function article(req, res, p, preview) {
    const code = await detectCode(req), country = code ? regionName(code) : '';
    const related = (await q(`${SELECT} WHERE ${LIVE} AND p.id<>$1 ORDER BY (p.category=$2 AND $2<>'') DESC, p.published_at DESC LIMIT 3`, [p.id, p.category || ''])).rows;
    // Sign-ups from the blog are counted as utm_source=blog, utm_campaign=<article>, unless the reader came from an ad.
    const tf = trackingFields(req).replace('name=utm_source value=""', 'name=utm_source value="blog"').replace('name=utm_medium value=""', 'name=utm_medium value="article"')
      .replace('name=utm_campaign value=""', `name=utm_campaign value="${esc(p.slug.slice(0, 200))}"`);
    res.set('Cache-Control', 'private, no-store').type('html').send(renderPost({ ...v(), post: p, related, preview,
      form: { country, zones: zonesOf(code).join(' '), eu: needsTick(code, country), consent: CONTENT.consent(E.BRAND), note: CONTENT.note(E.BRAND), button: CONTENT.button, tracking: tf, scripts: trackingScripts(req) } }));
  }
  pub.get('/blog/:slug', wrap(async (req, res, next) => {
    const slug = String(req.params.slug); if (!/^[a-z0-9-]+$/.test(slug)) return next();
    const p = await one(slug); if (p) return article(req, res, p, false);
    const { rows: [old] } = await q(`SELECT slug FROM blog_posts p WHERE ${LIVE} AND $1=ANY(old_slugs)`, [slug]).catch(() => ({ rows: [] }));
    return old ? res.redirect(301, '/blog/' + old.slug) : next();
  }));
  // Each address gets its own sitemap and robots.txt: the main address lists its pages and the blog, the leads site only its page.
  const onMain = req => BASE() === SITE || req.get('host') === mainHost();
  pub.get('/sitemap.xml', wrap(async (req, res) => res.type('application/xml').set('Cache-Control', 'public, max-age=600').send(onMain(req) ? await cached('sitemap', async () =>
    sitemap(BASE(), await live(5000), (await q(`SELECT DISTINCT a.slug FROM blog_authors a JOIN blog_posts p ON p.author=a.slug WHERE ${LIVE}`)).rows, [...(BASE() === SITE ? [] : SITE_PAGES), ...(await q(`SELECT DISTINCT p.category FROM blog_posts p WHERE ${LIVE} AND p.category<>''`)).rows.map(x => '/blog/category/' + x.category)]))
    : `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${esc(SITE)}/</loc></url></urlset>`)));
  pub.get('/robots.txt', (req, res) => res.type('text/plain').send(robots(onMain(req) ? BASE() : SITE)));
  pub.get('/llms.txt', wrap(async (_, res) => res.type('text/plain; charset=utf-8').send(await cached('llms', async () => llms(v(), await live(200))))));
  pub.get(/^\/([a-f0-9]{32})\.txt$/, wrap(async (req, res, next) => { const s = await getSettings().catch(() => ({})); s.indexnow_key && s.indexnow_key === req.params[0] ? res.type('text/plain').send(s.indexnow_key) : next(); }));

  // ---- admin ----
  const form = express.urlencoded({ extended: false, limit: '2mb' }), get = (p, f) => adm.get(p, wrap(f)), post = (p, f) => adm.post(p, form, wrap(f));
  const STY = `<style>.w{max-width:900px!important}.t{width:100%;border-collapse:collapse;font:14px Arial}.t td,.t th{border-bottom:1px solid #ddd;padding:8px 6px;text-align:left;vertical-align:top}
.card{background:#fff;border:1px solid #ddd;border-radius:8px;padding:14px 16px;margin:14px 0;font:14px Arial}.pill{display:inline-block;padding:2px 8px;border-radius:10px;font:600 12px Arial;background:#eee}.pill.live{background:#d8f0dd;color:#1d5e2c}
.mini{font:12.5px Arial;color:#667}textarea{width:100%;box-sizing:border-box;font:15px/1.55 Georgia,serif;padding:12px;border:1px solid #cfd6de;border-radius:8px}select{width:100%;padding:12px;margin:6px 0 12px;border-radius:8px;font-size:15px}
.row{display:flex;gap:10px;flex-wrap:wrap}.row>*{flex:1;min-width:160px}.b2{background:#666!important}.b3{background:#a33!important}button.sm,a.sm button{width:auto;padding:10px 14px;font-size:14px}
.tools{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0}.tools label{font:600 13px Arial;background:#eef2f6;border-radius:6px;padding:9px 12px;cursor:pointer}.tools input[type=file]{display:none}</style>`;
  const view = (req, b, t = 'Blog') => page(`${STY}${NAV}${req.query.m ? `<div class=card role=status><b>${esc(req.query.m)}</b></div>` : ''}${b}`, t);
  const back = (res, id, m) => res.redirect(`/admin/blog${id ? '/' + id : ''}${m ? '?m=' + encodeURIComponent(m) : ''}`);
  const load = async id => (await q(`${SELECT} WHERE p.id=$1`, [+id || 0])).rows[0];
  const authors = async () => (await q('SELECT * FROM blog_authors ORDER BY name')).rows;

  get('/', async (req, res) => {
    const { rows } = await q(`${SELECT} ORDER BY (p.status='draft') DESC, coalesce(p.published_at,p.updated_at) DESC LIMIT 500`);
    const counts = Object.fromEntries((await q(`SELECT utm_campaign slug, count(*)::int n, count(*) FILTER (WHERE confirmed_at IS NOT NULL)::int c FROM subscribers WHERE utm_source='blog' GROUP BY 1`).catch(() => ({ rows: [] }))).rows.map(x => [x.slug, x]));
    res.send(view(req, `<h2>Blog</h2><p style="font:14px Arial">Articles bring Pastors to your site from Google, AI assistants and shared links. Every article ends with a box to get the free manual. The numbers show how many signed up from each article.</p>
<div class=row><a href=/admin/blog/new><button type=button>Write a new article</button></a><a href=/blog target=_blank><button type=button class=b2>See the blog</button></a></div>
<form method=post action=/admin/blog/write class=card><b>Get help writing a draft in your voice</b><p class=mini>${aiConfigured() ? 'Takes about a minute. It uses your writing style from Newsletters &gt; Writing style. You can change everything before publishing.' : 'The AI helper starts working once ANTHROPIC_API_KEY is in .env. Until then you get a ready outline to fill in.'}</p>
<label>Topic</label><input name=topic required maxlength=300 placeholder="e.g. How to train a deputy who can lead when you travel"><label>Points, stories or scriptures to use (optional)</label><textarea name=notes rows=3 maxlength=4000></textarea><button onclick="this.textContent='Writing... about a minute'">Write the draft</button></form>
${rows.length ? `<table class=t><tr><th>Article</th><th>Status</th><th>Sign-ups</th><th></th></tr>${rows.map(p => { const c = counts[p.slug]; return `<tr><td><a href=/admin/blog/${p.id}><b>${esc(p.title || '(no title)')}</b></a><div class=mini>/blog/${esc(p.slug)} &middot; ${readMinutes(p.body)} min read</div></td>
<td>${p.status === 'published' ? `<span class="pill live">Live</span><div class=mini>${esc(longDate(p.published_at))}${new Date(p.published_at) > new Date() ? ' (scheduled)' : ''}</div>` : '<span class=pill>Draft</span>'}</td>
<td>${c ? `${c.n}<div class=mini>${c.c} confirmed</div>` : '0'}</td><td><a href=/admin/blog/${p.id}>Edit</a>${p.status === 'published' ? ` | <a href="/blog/${esc(p.slug)}" target=_blank>View</a>` : ` | <a href="/admin/blog/${p.id}/preview" target=_blank>Preview</a>`}</td></tr>`; }).join('')}</table>` : '<p>No articles yet.</p>'}
<p style="font:14px Arial"><a href=/admin/blog/authors>Authors</a> &middot; <a href=/sitemap.xml target=_blank>Sitemap</a> &middot; <a href=/blog/rss.xml target=_blank>RSS feed</a> &middot; <a href=/llms.txt target=_blank>AI summary (llms.txt)</a></p>`));
  });

  const editor = async (req, p) => { const as = await authors(), live = p.status === 'published';
    return view(req, `<p><a href=/admin/blog>&larr; All articles</a></p><h2>${p.id ? 'Edit article' : 'New article'} ${p.id ? (live ? '<span class="pill live">Live</span>' : '<span class=pill>Draft</span>') : ''}</h2>
<form method=post action=/admin/blog/save id=ed><input type=hidden name=id value="${p.id || ''}">
<label for=title>Title</label><input id=title name=title required maxlength=140 value="${esc(p.title || '')}">
<label for=slug>Web address</label><input id=slug name=slug maxlength=80 pattern="[a-z0-9-]*" value="${esc(p.slug || '')}" placeholder="made from the title if empty"><div class=mini style="margin:-6px 0 12px">${esc(BASE())}/blog/<span id=sl>${esc(p.slug || '')}</span>${live ? '. Changing it on a live article keeps the old address working.' : ''}</div>
<label for=excerpt>Short summary (shown on Google and when shared, about 150 characters)</label><textarea id=excerpt name=excerpt rows=2 maxlength=300>${esc(p.excerpt || '')}</textarea><div class=mini id=xc></div>
<label for=category>Topic</label><select id=category name=category><option value="">No topic yet</option>${CATEGORIES.map(([s, n]) => `<option value="${s}" ${s === (p.category || '') ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
<label for=author>Author</label><select id=author name=author>${as.map(a => `<option value="${esc(a.slug)}" ${a.slug === (p.author || 'kevin-ashwe') ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>
<label>Cover picture (optional, wide pictures look best, 1200 x 630)</label><input type=hidden name=cover id=cover value="${esc(p.cover || '')}">
<div id=cv>${p.cover ? `<img src="${imgUrl(esc(p.cover))}" style="max-width:100%;max-height:220px;border-radius:8px;display:block">` : ''}</div>
<div class=tools><label>Upload cover<input type=file accept="image/png,image/jpeg,image/webp" onchange="up(this,1)"></label>${p.cover ? '<label onclick="document.getElementById(\'cover\').value=\'\';document.getElementById(\'cv\').innerHTML=\'\'">Remove cover</label>' : ''}</div>
<label for=body>Article</label><div class=tools><label onclick="ins('\\n\\n## ','Heading')">Heading</label><label onclick="ins('**','bold','**')">Bold</label><label onclick="ins('\\n- ','List item')">List</label><label onclick="ins('\\n> ','Strong line or scripture')">Quote</label><label onclick="ins('[','link text','](https://)')">Link</label><label>Picture<input type=file accept="image/png,image/jpeg,image/webp" onchange="up(this,0)"></label></div>
<textarea id=body name=body rows=24>${esc(p.body || '')}</textarea>
<p class=mini>Leave an empty line between paragraphs. "## " starts a heading, "- " a list, "1. " numbered steps, "> " a highlighted line. With 3 or more headings, a list of contents is added at the top.</p>
<label for=when>Publish date (optional, leave empty to publish now)</label><input id=when type=datetime-local data-iso="${p.published_at ? new Date(p.published_at).toISOString() : ''}"><input type=hidden name=when id=wiso>
<div class=row><button name=do value=draft class=b2>${live ? 'Save and take offline' : 'Save draft'}</button><button name=do value=publish>${live ? 'Save changes' : 'Publish'}</button></div>
</form>${p.id ? `<div class=row style="margin-top:12px"><a href="/admin/blog/${p.id}/preview" target=_blank><button type=button class=b2>Preview</button></a>
<form method=post action=/admin/blog/${p.id}/newsletter style="margin:0"><button class=b2 title="Creates a newsletter draft that sends this article to your list">Make a newsletter from it</button></form></div>
<form method=post action=/admin/blog/${p.id}/delete class=card style="margin-top:24px"><b>Delete this article</b><p class=mini>This cannot be undone. Type DELETE to confirm.</p><div class=row><input name=confirm required autocomplete=off placeholder="Type DELETE" style="margin:0"><button class=b3 style="margin:0">Delete article</button></div></form>` : ''}
<script>var B=document.getElementById('body'),T=document.getElementById('title'),S=document.getElementById('slug'),X=document.getElementById('excerpt'),dirty=false;
document.getElementById('ed').addEventListener('input',function(){dirty=true});document.getElementById('ed').addEventListener('submit',function(){dirty=false;var w=document.getElementById('when');document.getElementById('wiso').value=w.value?new Date(w.value).toISOString():''});
(function(){var w=document.getElementById('when'),d=w.dataset.iso;if(d){var x=new Date(d);w.value=new Date(x-x.getTimezoneOffset()*6e4).toISOString().slice(0,16)}})();
window.addEventListener('beforeunload',function(e){if(dirty){e.preventDefault();e.returnValue=''}});
function sl(s){return s.toLowerCase().normalize('NFKD').replace(/[\\u0300-\\u036f]/g,'').replace(/&/g,' and ').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80)}
T.addEventListener('input',function(){if(!S.dataset.t&&!${live ? 'true' : 'false'})S.value=sl(T.value);document.getElementById('sl').textContent=S.value});S.addEventListener('input',function(){S.dataset.t=1;document.getElementById('sl').textContent=S.value});
function xc(){document.getElementById('xc').textContent=X.value.length+' characters'+(X.value.length>158?' (Google may cut it)':'')}X.addEventListener('input',xc);xc();
function ins(a,mid,z){z=z||'';var s=B.selectionStart,e=B.selectionEnd,t=B.value.slice(s,e)||mid;B.value=B.value.slice(0,s)+a+t+z+B.value.slice(e);B.focus();B.selectionStart=s+a.length;B.selectionEnd=s+a.length+t.length;dirty=true}
async function up(i,isCover){var f=i.files[0];if(!f)return;if(f.size>3145728){alert('Please use a picture under 3 MB.');return}var l=i.parentNode,o=l.firstChild.textContent;l.firstChild.textContent='Uploading...';
 try{var r=await fetch('/admin/blog/img',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:f});var j=await r.json();if(!r.ok)throw new Error(j.error||'Upload failed');
 if(isCover){document.getElementById('cover').value=j.name;document.getElementById('cv').innerHTML='<img src="'+j.url+'" style="max-width:100%;max-height:220px;border-radius:8px;display:block">'}
 else{var cap=prompt('Caption under the picture (optional)')||'';ins('\\n\\n![','','](' + j.url + ')\\n\\n');var s=B.selectionStart;B.value=B.value.slice(0,s)+cap+B.value.slice(s)}dirty=true}
 catch(e){alert(e.message)}finally{l.firstChild.textContent=o;i.value=''}}</script>`, p.title || 'New article'); };

  get('/new', async (req, res) => res.send(await editor(req, { author: 'kevin-ashwe' })));
  get('/authors', async (req, res) => res.send(view(req, `<p><a href=/admin/blog>&larr; All articles</a></p><h2>Authors</h2><p style="font:14px Arial">Shown under each article and on the author page. Search engines and AI assistants use this to know who wrote the article.</p>
${(await authors()).map(a => `<form method=post action=/admin/blog/authors class=card><input type=hidden name=slug value="${esc(a.slug)}"><label>Name</label><input name=name required value="${esc(a.name)}"><label>Role</label><input name=role value="${esc(a.role || '')}"><label>Short bio</label><textarea name=bio rows=3>${esc(a.bio || '')}</textarea><button class=sm>Save</button></form>`).join('')}
<form method=post action=/admin/blog/authors class=card><b>Add an author</b><label>Name</label><input name=name required><label>Role</label><input name=role><label>Short bio</label><textarea name=bio rows=3></textarea><button class=sm>Add author</button></form>`, 'Authors')));
  post('/authors', async (req, res) => { const b = req.body, name = String(b.name || '').trim().slice(0, 100); if (!name) return back(res, 'authors', 'Please enter a name.');
    const slug = String(b.slug || '') || slugify(name);
    await q(`INSERT INTO blog_authors(slug,name,role,bio) VALUES($1,$2,$3,$4) ON CONFLICT(slug) DO UPDATE SET name=$2, role=$3, bio=$4`, [slug, name, String(b.role || '').slice(0, 120), String(b.bio || '').slice(0, 1000)]);
    clearBlogCache(); back(res, 'authors', 'Saved.'); });

  adm.post('/img', express.raw({ type: '*/*', limit: MAX_IMG }), wrap(async (req, res) => {
    const b = Buffer.isBuffer(req.body) ? req.body : null, t = sniffImage(b);
    if (!t) return res.status(400).json({ error: 'Please upload a PNG, JPG or WEBP picture.' });
    const name = `img-${crypto.randomBytes(8).toString('hex')}.${t[0]}`;
    await q('INSERT INTO blog_images(name,mime,data) VALUES($1,$2,$3)', [name, t[1], b]);
    res.json({ name, url: imgUrl(name) });
  }));
  adm.use((err, req, res, next) => err?.type === 'entity.too.large' ? res.status(413).json({ error: 'Please use a picture under 3 MB.' }) : next(err));

  post('/save', async (req, res) => {
    const b = req.body, id = +b.id || 0, old = id ? await load(id) : null; if (id && !old) return back(res, null, 'That article no longer exists.');
    const title = String(b.title || '').trim().replace(/\s+/g, ' ').slice(0, 140), body = String(b.body || '').replace(/\r/g, '').slice(0, 200000);
    let slug = slugify(b.slug || title) || 'article';
    if (!title) return back(res, id || 'new', 'Please give the article a title.');
    for (let n = 2; (await q('SELECT 1 FROM blog_posts WHERE slug=$1 AND id<>$2', [slug, id])).rowCount; n++) slug = slugify(b.slug || title).slice(0, 75) + '-' + n;
    const cover = /^img-[a-z0-9]+\.(png|jpg|webp)$/.test(b.cover || '') ? b.cover : null, author = String(b.author || 'kevin-ashwe').slice(0, 80);
    const category = CATEGORIES.some(c => c[0] === b.category) ? b.category : '';
    const publish = b.do === 'publish', when = b.when && !isNaN(new Date(b.when)) ? new Date(b.when) : null;
    const at = publish ? (when || (old?.status === 'published' ? old.published_at : new Date())) : (old?.published_at || null);
    const fields = [slug, title, String(b.excerpt || '').trim().replace(/\s+/g, ' ').slice(0, 300), body, cover, author, publish ? 'published' : 'draft', at];
    let pid = id;
    if (id) await q(`UPDATE blog_posts SET slug=$1,title=$2,excerpt=$3,body=$4,cover=$5,author=$6,status=$7,published_at=$8,category=$10,updated_at=now(),
      old_slugs=CASE WHEN slug<>$1 AND status='published' THEN array_append(coalesce(old_slugs,'{}'),slug) ELSE old_slugs END WHERE id=$9`, [...fields, id, category]);
    else pid = (await q(`INSERT INTO blog_posts(slug,title,excerpt,body,cover,author,status,published_at,category) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`, [...fields, category])).rows[0].id;
    clearBlogCache();
    if (publish && at <= new Date()) announce(['/blog/' + slug, '/blog', ...(category ? ['/blog/category/' + category] : [])]);
    back(res, pid, publish ? (at > new Date() ? `Scheduled. It goes live on ${longDate(at)}.` : old?.status === 'published' ? 'Saved. The live article is updated.' : 'Published. It is live on your blog now.') : old?.status === 'published' ? 'Saved and taken offline. It is a draft again.' : 'Draft saved.');
  });
  post('/write', async (req, res) => {
    let a; try { a = await writeArticle({ topic: req.body.topic, notes: req.body.notes }); } catch (e) { return back(res, null, 'The helper could not write it just now: ' + e.message); }
    let slug = slugify(a.title) || 'article'; for (let n = 2; (await q('SELECT 1 FROM blog_posts WHERE slug=$1', [slug])).rowCount; n++) slug = slugify(a.title).slice(0, 75) + '-' + n;
    const { rows: [p] } = await q(`INSERT INTO blog_posts(slug,title,excerpt,body) VALUES($1,$2,$3,$4) RETURNING id`, [slug, a.title, a.excerpt, a.body]);
    back(res, p.id, a.ai ? 'Draft written in your voice. Read it, change anything, then publish.' : 'Here is an outline to fill in. The AI helper starts once ANTHROPIC_API_KEY is in .env.');
  });
  get('/:id/preview', async (req, res, next) => { const p = await load(req.params.id); if (!p) return next(); await article(req, res, p, true); });
  post('/:id/delete', async (req, res) => {
    if (String(req.body.confirm || '').trim().toUpperCase() !== 'DELETE') return back(res, req.params.id, 'Nothing was deleted. Type DELETE in the box, then press the button.');
    const r = await q('DELETE FROM blog_posts WHERE id=$1', [+req.params.id || 0]); clearBlogCache(); back(res, null, r.rowCount ? 'Article deleted.' : 'That article was already gone.');
  });
  post('/:id/newsletter', async (req, res) => {
    const p = await load(req.params.id); if (!p) return back(res);
    const link = `${BASE()}/blog/${p.slug}`, body = `Beloved {{FirstName}},\n\n${summary(p)}\n\nI wrote about it this week. Read it here:\n${link}\n\nIt takes about ${readMinutes(p.body)} minutes.\n\nBlessings,\nKevin Ashwe\nThe School of the Local Church`;
    const { rows: [n] } = await q(`INSERT INTO newsletters(subject,body) VALUES($1,$2) RETURNING id`, [p.title.slice(0, 120), body]);
    res.redirect(`/admin/newsletters/${n.id}?m=` + encodeURIComponent(`Newsletter draft made from "${p.title}". Change anything, send yourself a test, then send.${p.status !== 'published' ? ' Publish the article before you send, so the link works.' : ''}`));
  });
  get('/:id', async (req, res, next) => { const p = await load(req.params.id); if (!p) return next(); res.send(await editor(req, p)); });

  return { pub, adm };
}
