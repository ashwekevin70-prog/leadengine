// Newsletters: write (or let the helper draft), test in your own inbox, send now, later or in stages, and see what happened.
// Mounted at /admin/newsletters, behind the admin login.
import express from 'express';
import { q } from './db.js';
import { send, esc, merge, toHtml } from './mail.js';
import { writeNewsletter, aiConfigured } from './ads/brain.js';
import { getSettings, setSetting } from './ads/settings.js';
import { STYLE_GUIDE, NICHE, TOPIC_IDEAS } from './writing-style.js';

const E = process.env, ZERO = '00000000-0000-0000-0000-000000000000', FAKE = { name: 'Test Friend', country: 'Nigeria' };
const CSS = `<style>.w{max-width:860px!important}.t{width:100%;border-collapse:collapse;font:13px Arial}.t td,.t th{border-bottom:1px solid #ddd;padding:7px 6px;text-align:left;vertical-align:top}
.card{background:#fff;border:1px solid #ddd;border-radius:8px;padding:14px 16px;margin:14px 0;font:14px Arial}.row{display:flex;gap:10px;flex-wrap:wrap}.row>*{flex:1;min-width:150px}
.b2{background:#666!important}.b3{background:#a33!important}.mini{font:12px Arial;color:#667}.pill{display:inline-block;padding:2px 8px;border-radius:10px;font:600 12px Arial;background:#eee}
iframe{width:100%;height:460px;border:1px solid #ddd;border-radius:6px;background:#fff}</style>`;
const SOURCES = { '': 'Any', landing: 'Landing page signups', import: 'Imported leads' };

// Who a newsletter goes to: confirmed subscribers matching the filters, minus anyone who already got (or is waiting for) this newsletter.
export const AUDIENCE = `s.status='subscribed' AND ($2='' OR lower(s.country)=lower($2)) AND ($3='' OR $3=ANY(s.tags)) AND ($4='' OR s.source=$4) AND ($5='' OR NOT ($5=ANY(s.tags)))
  AND NOT EXISTS (SELECT 1 FROM email_queue e WHERE e.subscriber_id=s.id AND e.newsletter_id=$1 AND e.status IN ('queued','sending','sent'))`;
export const readFilters = b => ({ country: String(b.country || '').trim().slice(0, 80), tag: String(b.tag || '').trim().toLowerCase().slice(0, 80),
  xtag: String(b.xtag || '').trim().toLowerCase().slice(0, 80), source: Object.hasOwn(SOURCES, b.source || '') ? b.source || '' : '' });
const params = (id, f) => [id, f.country, f.tag, f.source, f.xtag];
export const describe = f => [f.country && `country ${f.country}`, f.tag && `tag ${f.tag}`, f.xtag && `not tagged ${f.xtag}`, f.source && SOURCES[f.source]].filter(Boolean).join(', ') || 'everyone subscribed';
const preview = body => `<iframe sandbox srcdoc="${esc(`<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.6;color:#222;max-width:600px;padding:8px">${merge(toHtml(body || ''), FAKE)}</div>`)}"></iframe>`;

export async function stats(id) {
  const { rows: [s] } = await q(`SELECT count(*) FILTER (WHERE status='sent') sent, count(*) FILTER (WHERE status IN ('queued','sending')) waiting,
      count(*) FILTER (WHERE status='failed') failed, count(*) FILTER (WHERE status='skipped') skipped, min(sent_at) first_sent, max(scheduled_at) FILTER (WHERE status='queued') next_at,
      (SELECT count(DISTINCT subscriber_id) FROM clicks WHERE newsletter_id=$1) clickers, (SELECT count(*) FROM clicks WHERE newsletter_id=$1) clicks,
      (SELECT count(*) FROM email_queue e JOIN subscribers u ON u.id=e.subscriber_id WHERE e.newsletter_id=$1 AND e.status='sent' AND u.unsubscribed_at BETWEEN e.sent_at AND e.sent_at + interval '7 days') unsubs
    FROM email_queue WHERE newsletter_id=$1`, [id]);
  const n = k => +s[k] || 0;
  return { sent: n('sent'), waiting: n('waiting'), failed: n('failed'), skipped: n('skipped'), clickers: n('clickers'), clicks: n('clicks'), unsubs: n('unsubs'), first_sent: s.first_sent, next_at: s.next_at };
}
const rate = (a, b) => b ? (100 * a / b).toFixed(1) + '%' : '–';
const when = d => d ? new Date(d).toLocaleString('en-GB', { timeZone: E.TIMEZONE || 'Africa/Lagos', dateStyle: 'medium', timeStyle: 'short' }) : '';

export function makeNewsletterRouter({ page, NAV }) {
  const r = express.Router(), form = express.urlencoded({ extended: false, limit: '1mb' });
  const wrap = f => (req, res, next) => Promise.resolve(f(req, res, next)).catch(next);
  const get = (p, f) => r.get(p, wrap(f)), post = (p, f) => r.post(p, form, wrap(f));
  const view = (req, b, t = 'Newsletters') => page(`${CSS}${NAV}${req.query.m ? `<div class=card><b>${esc(req.query.m)}</b></div>` : ''}${b}`, t);
  const back = (res, id, m) => res.redirect(`/admin/newsletters${id ? '/' + id : ''}${m ? '?m=' + encodeURIComponent(m) : ''}`);
  const load = async id => (await q('SELECT * FROM newsletters WHERE id=$1', [+id || 0])).rows[0];
  const save = (id, b) => q(`UPDATE newsletters SET subject=$2, body=$3, filters=$4, updated_at=now() WHERE id=$1 AND status='draft'`, [id, String(b.subject || '').slice(0, 200), String(b.body || ''), JSON.stringify(readFilters(b))]);
  const filterFields = (f = {}) => `<div class=row><div><label>Country (optional)</label><input name=country value="${esc(f.country)}" placeholder="e.g. Nigeria"></div>
<div><label>Only people with tag</label><input name=tag value="${esc(f.tag)}" placeholder="e.g. bought-church-structure-bundle"></div></div>
<div class=row><div><label>Skip people with tag</label><input name=xtag value="${esc(f.xtag)}" placeholder="optional"></div>
<div><label>Where they came from</label><select name=source style="width:100%;padding:12px;margin:6px 0 12px">${Object.entries(SOURCES).map(([k, v]) => `<option value="${k}" ${f.source === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div></div>`;
  const sendFields = () => `<div class=row><div><label>Send to the first N only (optional, for sending in stages)</label><input name=limit type=number min=1 placeholder="e.g. 500"></div>
<div><label>Send at (optional, ${esc(E.TIMEZONE || 'Africa/Lagos')} time)</label><input name=send_at type=datetime-local></div></div>`;

  get('/', async (req, res) => {
    const { rows } = await q('SELECT * FROM newsletters ORDER BY coalesce(first_send_at, updated_at) DESC, id DESC LIMIT 200');
    const list = await Promise.all(rows.map(async n => ({ n, s: n.status === 'draft' ? null : await stats(n.id) })));
    const tr = ({ n, s }) => `<tr><td><a href=/admin/newsletters/${n.id}>${esc(n.subject || '(no subject yet)')}</a><div class=mini>${n.status === 'draft' ? 'Draft, last edited ' + when(n.updated_at) : 'First sent ' + (when(s.first_sent) || 'scheduled for ' + when(s.next_at))}</div></td>
<td>${n.status === 'draft' ? '<span class=pill>Draft</span>' : s.waiting ? `<span class=pill>${s.waiting} waiting</span>` : '<span class=pill>Sent</span>'}</td><td>${s ? s.sent : ''}</td><td>${s ? `${s.clickers} (${rate(s.clickers, s.sent)})` : ''}</td><td>${s ? `${s.unsubs} (${rate(s.unsubs, s.sent)})` : ''}</td></tr>`;
    res.send(view(req, `<h2>Newsletters</h2><p style="font:14px Arial">Write a tip or article, send a test to yourself, then send it to everyone or a group, now or later.</p>
<form method=post action=/admin/newsletters/new><button>Write a new newsletter</button></form>
<p style="font:14px Arial"><a href=/admin/newsletters/style>Writing style</a>: teach the writing helper your voice with your own emails and articles.</p>
${rows.length ? `<table class=t><tr><th>Subject</th><th>Status</th><th>Sent</th><th>People who clicked</th><th>Unsubscribed</th></tr>${list.map(tr).join('')}</table>
<p class=mini>Clicks are the honest measure of interest: many email apps hide or fake opens, so opens are not counted. Unsubscribes are people who left within 7 days of receiving it.</p>` : '<div class=card>No newsletters yet.</div>'}`));
  });

  post('/new', async (req, res) => {
    const from = req.body.copy ? await load(req.body.copy) : null;
    const { rows: [n] } = await q(`INSERT INTO newsletters(subject, body, filters) VALUES($1,$2,$3) RETURNING id`, [from ? from.subject : '', from ? from.body : '', JSON.stringify(from?.filters || {})]);
    back(res, n.id, from ? 'Copied into a new draft. Change what you like, then send.' : '');
  });

  get('/style', async (req, res) => {
    const st = await getSettings();
    res.send(view(req, `<h2>Writing style</h2><p style="font:14px Arial">The writing helper reads all of this before every draft. It already knows your voice from your manual "23 Signs". The more of your own writing you add here, the more it sounds like you.</p>
<form method=post action=/admin/newsletters/style class=card>
<b>1. Your own writing (most important)</b><p class=mini>Paste past emails, articles, Facebook posts or book chapters you wrote. Put a line with --- between pieces. Up to 12,000 characters. Only your own words, not other people's.</p>
<textarea name=style_samples rows=14 style="width:100%" maxlength=12000>${esc(st.style_samples || '')}</textarea>
<b>2. Style guide</b><p class=mini>How you write. Already filled in from your manual. Change anything that is not quite you.</p>
<textarea name=style_guide rows=14 style="width:100%" maxlength=8000>${esc(st.style_guide || STYLE_GUIDE)}</textarea>
<b>3. Your ministry, readers and resources</b><p class=mini>What the helper should know about you, who you write to and what you offer. Update it when you release a new book or training.</p>
<textarea name=style_niche rows=14 style="width:100%" maxlength=8000>${esc(st.style_niche || NICHE)}</textarea>
<button>Save</button></form>
<form method=post action=/admin/newsletters/style/reset onsubmit="return confirm('Put the style guide and the ministry section back to the original? Your own writing samples are kept.')"><button class=b2>Reset sections 2 and 3 to the original</button></form>`, 'Writing style'));
  });
  post('/style', async (req, res) => {
    const g = String(req.body.style_guide || '').trim().slice(0, 8000), n = String(req.body.style_niche || '').trim().slice(0, 8000);
    await setSetting('style_samples', String(req.body.style_samples || '').trim().slice(0, 12000));
    await setSetting('style_guide', g === STYLE_GUIDE.trim() ? '' : g); await setSetting('style_niche', n === NICHE.trim() ? '' : n);
    res.redirect('/admin/newsletters/style?m=' + encodeURIComponent('Saved. The writing helper uses this from the next draft.'));
  });
  post('/style/reset', async (req, res) => { await setSetting('style_guide', ''); await setSetting('style_niche', ''); res.redirect('/admin/newsletters/style?m=' + encodeURIComponent('Sections 2 and 3 are back to the original.')); });

  get('/:id', async (req, res) => {
    const n = await load(req.params.id); if (!n) return back(res, null, 'That newsletter was not found.');
    const f = n.filters || {};
    if (n.status === 'draft') {
      const helper = `<form method=post action=/admin/newsletters/${n.id}/write class=card onsubmit="return !document.getElementById('body').value.trim() || confirm('Replace the current subject and text with a new draft?')">
<b>Writing helper</b><p class=mini>${aiConfigured() ? 'Give it a topic. It drafts the email in your voice (plain, short sentences, no dashes). Always read and edit before sending.' : 'Without ANTHROPIC_API_KEY in .env it gives you a simple outline to fill in. Add the key for full drafts in your voice.'}</p>
<label>Topic (type your own or pick a suggestion)</label><input name=topic required maxlength=300 list=ideas placeholder="e.g. How to train ushers who welcome visitors well"><datalist id=ideas>${TOPIC_IDEAS.map(t => `<option value="${esc(t)}">`).join('')}</datalist>
<label>Points, a story or scriptures to include (optional)</label><textarea name=notes rows=3 style="width:100%" maxlength=3000></textarea>
<label>Link to include (optional, e.g. an article on your website)</label><input name=link type=url placeholder="https://">
<button class=b2>Draft it for me</button><p class=mini>This takes up to a minute. It writes like you by studying your <a href=/admin/newsletters/style>Writing style</a> page.</p></form>`;
      return res.send(view(req, `<h2>${n.subject ? esc(n.subject) : 'New newsletter'}</h2>${helper}
<form method=post action=/admin/newsletters/${n.id}/save class=card><b>The email</b>
<label>Subject</label><input name=subject value="${esc(n.subject)}" maxlength=200 required>
<label>Text (plain text is best. Links become clickable by themselves. Merge tags: {{FirstName}} {{Name}} {{Country}})</label><textarea id=body name=body rows=16 style="width:100%" required>${esc(n.body)}</textarea>
<b>Who gets it</b> <span class=mini>(leave empty for everyone subscribed)</span>${filterFields(f)}
<button>Save draft</button>
${aiConfigured() ? `<button formaction=/admin/newsletters/${n.id}/rewrite class=b2 style="margin-top:8px" onclick="return confirm('Rewrite your text in your style? Your points stay, the wording changes.')">Rewrite my text in my style</button>` : ''}
<button formaction=/admin/newsletters/${n.id}/test class=b2 style="margin-top:8px">Save and send a test to ${esc(E.REPLY_TO)}</button>
<button formaction=/admin/newsletters/${n.id}/review style="margin-top:8px">Save and choose when to send</button></form>
${n.body ? `<div class=card><b>Preview</b> <span class=mini>(as "Test Friend" sees it. The unsubscribe line is added at the bottom of every email.)</span>${preview(n.body)}</div>` : ''}
<form method=post action=/admin/newsletters/${n.id}/delete onsubmit="return confirm('Delete this draft?')"><button class=b3>Delete draft</button></form>`, n.subject || 'New newsletter'));
    }
    const s = await stats(n.id);
    const { rows: links } = await q(`SELECT url, count(DISTINCT subscriber_id) people FROM clicks WHERE newsletter_id=$1 GROUP BY url ORDER BY 2 DESC LIMIT 10`, [n.id]);
    res.send(view(req, `<h2>${esc(n.subject)}</h2>
<div class=card><b>Results</b><table class=t>
<tr><td>Sent</td><td><b>${s.sent}</b>${s.first_sent ? ` <span class=mini>(first on ${when(s.first_sent)})</span>` : ''}</td></tr>
<tr><td>Waiting to send</td><td>${s.waiting}${s.next_at ? ` <span class=mini>(latest scheduled ${when(s.next_at)})</span>` : ''}</td></tr>
<tr><td>People who clicked a link</td><td><b>${s.clickers}</b> (${rate(s.clickers, s.sent)}), ${s.clicks} clicks in all</td></tr>
<tr><td>Unsubscribed within 7 days</td><td>${s.unsubs} (${rate(s.unsubs, s.sent)})</td></tr>
<tr><td>Not sent</td><td>${s.failed} failed, ${s.skipped} skipped <span class=mini>(skipped = they unsubscribed or bounced before their turn)</span></td></tr></table>
${links.length ? `<p><b>Links clicked</b></p><table class=t>${links.map(l => `<tr><td style="word-break:break-all">${esc(l.url)}</td><td>${l.people} ${+l.people === 1 ? "person" : "people"}</td></tr>`).join('')}</table>` : ''}
<p class=mini>A healthy newsletter: 2% or more of people click, and under 0.5% unsubscribe.</p></div>
<form method=post action=/admin/newsletters/${n.id}/review class=card><b>Send to more people</b> <span class=mini>(nobody gets it twice)</span>${filterFields(f)}${sendFields()}<input type=hidden name=more value=1><button>Review</button></form>
${s.waiting ? `<form method=post action=/admin/newsletters/${n.id}/cancel onsubmit="return confirm('Cancel the ${s.waiting} emails still waiting?')"><button class=b3>Cancel the ${s.waiting} waiting emails</button></form>` : ''}
<form method=post action=/admin/newsletters/new><input type=hidden name=copy value=${n.id}><button class=b2 style="margin-top:8px">Copy into a new draft</button></form>
<div class=card><b>What was sent</b>${preview(n.body)}</div>`, n.subject));
  });

  const LOCKED = 'This newsletter has already been sent, so it cannot be changed. Use "Copy into a new draft" instead.';
  post('/:id/save', async (req, res) => { const n = await load(req.params.id); if (!n) return back(res); if (n.status !== 'draft') return back(res, n.id, LOCKED); await save(n.id, req.body); back(res, n.id, 'Saved.'); });
  post('/:id/delete', async (req, res) => { const r = await q(`DELETE FROM newsletters WHERE id=$1 AND status='draft'`, [+req.params.id || 0]); r.rowCount ? back(res, null, 'Draft deleted.') : back(res, req.params.id, 'Only drafts can be deleted.'); });

  post('/:id/rewrite', async (req, res) => {
    const n = await load(req.params.id); if (!n || n.status !== 'draft') return back(res, n?.id);
    await save(n.id, req.body);
    if (!String(req.body.body || '').trim()) return back(res, n.id, 'Write some text first, then the helper can rewrite it in your style.');
    let d; try { d = await writeNewsletter({ topic: req.body.subject, draft: req.body.body }); } catch (e) { return back(res, n.id, 'The helper could not rewrite it right now: ' + e.message); }
    if (!d.ai) return back(res, n.id, 'Rewriting needs ANTHROPIC_API_KEY in .env. Your text is saved.');
    await q(`UPDATE newsletters SET subject=$2, body=$3, updated_at=now() WHERE id=$1`, [n.id, d.subject, d.body]);
    back(res, n.id, 'Rewritten in your style. Check that every point is still right before sending.');
  });

  post('/:id/write', async (req, res) => {
    const n = await load(req.params.id); if (!n || n.status !== 'draft') return back(res, n?.id);
    if (!String(req.body.topic || '').trim()) return back(res, n.id, 'Please give the helper a topic.');
    let d; try { d = await writeNewsletter(req.body); } catch (e) { return back(res, n.id, 'The helper could not write a draft right now: ' + e.message); }
    await q(`UPDATE newsletters SET subject=$2, body=$3, updated_at=now() WHERE id=$1`, [n.id, d.subject, d.body]);
    back(res, n.id, d.ai ? 'Draft written. Read it carefully, change anything that does not sound like you, then send a test.' : 'Outline added. Replace the parts in [brackets] with your own words.');
  });

  post('/:id/test', async (req, res) => {
    const n = await load(req.params.id); if (!n) return back(res);
    if (n.status === 'draft') await save(n.id, req.body);
    const subject = String((n.status === 'draft' ? req.body.subject : n.subject) || ''), body = String((n.status === 'draft' ? req.body.body : n.body) || '');
    try { await send(E.REPLY_TO, '[TEST] ' + merge(subject, FAKE), merge(toHtml(body), FAKE), ZERO); }
    catch (e) { return back(res, n.id, 'Saved, but the test could not be sent: ' + e.message + ' (Email sending needs Amazon SES set up in .env.)'); }
    back(res, n.id, `Saved. A test is on its way to ${E.REPLY_TO}. Check it on your phone too.`);
  });

  post('/:id/review', async (req, res) => {
    const n = await load(req.params.id); if (!n) return back(res);
    if (n.status === 'draft') { await save(n.id, req.body); if (!String(req.body.subject || '').trim() || !String(req.body.body || '').trim()) return back(res, n.id, 'Saved. Add a subject and text before sending.'); }
    const f = readFilters(req.body), lim = parseInt(req.body.limit) > 0 ? parseInt(req.body.limit) : null;
    const { rows: [c] } = await q(`SELECT count(*) n FROM subscribers s WHERE ${AUDIENCE}`, params(n.id, f));
    const count = lim ? Math.min(lim, +c.n) : +c.n;
    const hid = ['country', 'tag', 'xtag', 'source', 'limit', 'send_at'].map(k => `<input type=hidden name=${k} value="${esc(req.body[k] || '')}">`).join('');
    res.send(view(req, `<h2>Ready to send?</h2><div class=card>
<p>Subject: <b>${esc(n.status === 'draft' ? req.body.subject : n.subject)}</b></p><p>Goes to: <b>${count}</b> ${count === 1 ? 'person' : 'people'} (${esc(describe(f))})${lim && +c.n > lim ? `. ${+c.n - lim} more can get it later.` : ''}</p>
<p>When: <b>${req.body.send_at ? esc(req.body.send_at.replace('T', ' ')) + ' (' + esc(E.TIMEZONE || 'Africa/Lagos') + ')' : 'now'}</b>. The emails go out at a safe pace within your sending limits.</p>
${n.status === 'draft' ? '' : '<p class=mini>People who already got this newsletter are left out.</p>'}
${count ? `<form method=post action=/admin/newsletters/${n.id}/send>${hid}<button>Send to ${count} ${count === 1 ? 'person' : 'people'}</button></form>` : '<p><b>Nobody matches.</b> Change who gets it.</p>'}
<p>${n.status === 'draft' ? `<a href=/admin/newsletters/${n.id}>Back to edit</a>` : `<a href=/admin/newsletters/${n.id}>Back</a>`}</p></div>
${n.status === 'draft' ? `<p class=mini>Tip: did you send yourself a test first?</p>` : ''}`, 'Ready to send?'));
  });

  post('/:id/send', async (req, res) => {
    const n = await load(req.params.id); if (!n || !n.subject || !n.body) return back(res, n?.id, 'Add a subject and text first.');
    const f = readFilters(req.body), lim = parseInt(req.body.limit) > 0 ? parseInt(req.body.limit) : 1000000;
    const at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(req.body.send_at || '') ? req.body.send_at : null;
    const r = await q(`INSERT INTO email_queue(subscriber_id,kind,subject,html,scheduled_at,newsletter_id)
      SELECT s.id,'broadcast',$6::text,$7::text,COALESCE($9::timestamp AT TIME ZONE $10::text, now()),$1 FROM subscribers s WHERE ${AUDIENCE} ORDER BY s.id LIMIT $8`,
      [...params(n.id, f), n.subject, n.body, lim, at, E.TIMEZONE || 'Africa/Lagos']);
    if (r.rowCount) await q(`UPDATE newsletters SET status='sent', filters=$2, first_send_at=coalesce(first_send_at, now()) WHERE id=$1`, [n.id, JSON.stringify(f)]);
    back(res, n.id, r.rowCount ? `${r.rowCount} ${r.rowCount === 1 ? 'email' : 'emails'} queued${at ? ' for ' + at.replace('T', ' ') : ''}. The text is now locked. To send something similar, use "Copy into a new draft".` : 'Nobody new matched, so nothing was queued.');
  });

  post('/:id/cancel', async (req, res) => {
    const r = await q(`UPDATE email_queue SET status='skipped', error='cancelled' WHERE newsletter_id=$1 AND status='queued'`, [+req.params.id || 0]);
    back(res, req.params.id, `${r.rowCount} waiting ${r.rowCount === 1 ? 'email' : 'emails'} cancelled. Emails already sent cannot be taken back.`);
  });
  return r;
}
