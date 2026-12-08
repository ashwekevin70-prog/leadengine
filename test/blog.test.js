import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mdHtml, withAnchors, slugify, summary, readMinutes, renderPost, renderList, rss, sitemap } from '../src/blog-render.js';
import { sniffImage } from '../src/blog.js';

test('markdown: headings, short lines, lists, quotes, pictures, safe links', () => {
  const h = mdHtml('## Title\n\nLine one\nLine two\n\n- a\n- **b**\n\n1. x\n2. y\n\n> Strong\n\n![Cap](/blog/img/img-ab12.jpg)\n\n[ok](/x) [bad](javascript:alert(1)) <script>');
  assert.match(h, /<h2>Title<\/h2>/); assert.match(h, /<p>Line one<br>Line two<\/p>/); assert.match(h, /<ul><li>a<\/li><li><b>b<\/b><\/li><\/ul>/);
  assert.match(h, /<ol><li>x<\/li><li>y<\/li><\/ol>/); assert.match(h, /<blockquote>Strong<\/blockquote>/); assert.match(h, /<figure><img src="\/blog\/img\/img-ab12.jpg"/);
  assert.match(h, /<a href="\/x">ok<\/a>/); assert.doesNotMatch(h, /href="javascript/); assert.doesNotMatch(h, /<script>/);
  assert.doesNotMatch(mdHtml('![x](https://evil.com/a.jpg)'), /<img/);
});
test('anchors are unique and build the contents list', () => {
  const { html, toc } = withAnchors('<h2>The cost</h2><h2>The cost</h2>');
  assert.deepEqual(toc.map(t => t[0]), ['the-cost', 'the-cost-2']); assert.match(html, /id="the-cost-2"/);
});
test('slugs, summaries and read time', () => {
  assert.equal(slugify("Stop Approving Tissue Paper: Pastor's Guide & More"), 'stop-approving-tissue-paper-pastor-s-guide-and-more');
  assert.equal(summary({ body: '## Head\n\nFirst **real** paragraph.\n\nSecond' }), 'First real paragraph.');
  assert.ok(summary({ body: 'word '.repeat(100) }).length <= 158);
  assert.equal(readMinutes('word '.repeat(600)), 3);
});
const site = 'https://join.example.com', post = { id: 1, slug: 'a-b', title: 'A <b>', excerpt: 'Short', body: '## One\n\n## Two\n\n## Three\n\ntext', author: 'kevin-ashwe', author_name: 'Kevin Ashwe', published_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z', status: 'published' };
test('article page: escaped title, contents, sign-up box, structured data, consent only when needed', () => {
  const h = renderPost({ site, brand: 'B', post, related: [], form: { country: 'Ghana', eu: false, note: 'Free.', tracking: '<input type=hidden name=utm_source value="blog">' } });
  assert.match(h, /A &lt;b&gt;/); assert.match(h, /In this article/); assert.match(h, /action=\/subscribe/); assert.match(h, /value="blog"/);
  assert.match(h, /"@type":"BlogPosting"/); assert.match(h, /rel=canonical href="https:\/\/join.example.com\/blog\/a-b"/); assert.doesNotMatch(h, /name=consent/);
  assert.match(renderPost({ site, brand: 'B', post, form: { eu: true, consent: 'I agree' } }), /name=consent value=1 required/);
  assert.match(renderPost({ site, brand: 'B', post, preview: true }), /name=robots content="noindex"/);
});
test('list, RSS and sitemap', () => {
  assert.match(renderList({ site, brand: 'B', posts: [post], page: 1, pages: 1 }), /href="\/blog\/a-b"/);
  assert.match(renderList({ site, brand: 'B', posts: [], page: 1, pages: 1 }), /New articles are on the way/);
  assert.match(rss({ site, brand: 'B' }, [post]), /<item><title>A &lt;b&gt;<\/title>/);
  assert.match(sitemap(site, [post], [{ slug: 'kevin-ashwe' }]), /<loc>https:\/\/join.example.com\/blog\/author\/kevin-ashwe<\/loc>/);
});
test('only real pictures are accepted', () => {
  assert.equal(sniffImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0, 0]))[0], 'png');
  assert.equal(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]))[0], 'jpg');
  assert.equal(sniffImage(Buffer.from('<svg onload=alert(1)>hello')), null);
});
