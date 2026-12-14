// Admin > Assessments: every Church Structure Assessment, with scores by area, warning signs, the pastor's own words,
// all answers by section, and a status and notes for following each Church up.
import express from 'express';
import { esc } from './util.js';
import { AREAS, SECTIONS, STATUSES, answerText, question } from './assessment-logic.js';

const CSS = `<style>.w{max-width:960px!important}.t{width:100%;border-collapse:collapse;font:14px Arial}.t td,.t th{border-bottom:1px solid #ddd;padding:8px 6px;text-align:left;vertical-align:top}
@media (max-width:700px){.t{display:block;overflow-x:auto;white-space:nowrap}}.card{background:#fff;border-radius:10px;padding:16px 18px;margin:12px 0;font:14px/1.5 Arial}
.pill{display:inline-block;padding:2px 9px;border-radius:10px;background:#e8edf3;font:12px Arial}.pill.new{background:#fdf0c9}.pill.engaged{background:#dcefe0}.pill.closed{opacity:.6}
.bars{display:grid;gap:10px}.bar{display:grid;grid-template-columns:minmax(120px,210px) 1fr 44px;gap:10px;align-items:center;font:14px Arial}.bar .tr{height:12px;background:#e6e9ee;border-radius:6px;overflow:hidden}
.bar .tr i{display:block;height:100%}.weak{background:#b3412e}.mid{background:#d6a531}.good{background:#2b7a3d}.big{font:700 34px Georgia}.flags li{margin:4px 0}.ans dt{font:600 13.5px Arial;margin-top:10px}.ans dd{margin:2px 0 0;font:14px Arial;white-space:pre-wrap}
select,textarea{width:100%;padding:10px;border:1px solid #cfd6de;border-radius:8px;box-sizing:border-box;font:14px Arial}.row{display:flex;gap:8px;flex-wrap:wrap}.row a{font:14px Arial}
.filters a{font:14px Arial;margin-right:10px}.filters a.on{font-weight:700;color:#1b2430;text-decoration:none}</style>`;
const cls = n => n == null ? '' : n >= 70 ? 'good' : n >= 40 ? 'mid' : 'weak';
const statusName = s => (STATUSES.find(([k]) => k === s) || [s, s])[1];
const when = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const digits = p => String(p || '').replace(/\D/g, '');

export function makeAssessmentsAdmin({ q, page, NAV }) {
  const r = express.Router(), form = express.urlencoded({ extended: false, limit: '20kb' });
  const view = (title, body) => page(`${CSS}${NAV}${body}`, title);

  r.get('/', async (req, res, next) => {
    try {
      const st = STATUSES.some(([k]) => k === req.query.status) ? req.query.status : '';
      const { rows } = await q(`SELECT id, created_at, status, name, church, place, scores, jsonb_array_length(flags) nflags FROM assessments ${st ? 'WHERE status=$1' : ''} ORDER BY created_at DESC LIMIT 300`, st ? [st] : []);
      const { rows: cnt } = await q(`SELECT status, count(*) n FROM assessments GROUP BY 1`);
      const n = Object.fromEntries(cnt.map(x => [x.status, +x.n])), all = cnt.reduce((s, x) => s + +x.n, 0);
      res.send(view('Assessments', `<h2>Church Structure Assessments</h2>
<p class=filters><a href=/admin/assessments class="${st ? '' : 'on'}">All (${all})</a>${STATUSES.map(([k, t]) => `<a href="/admin/assessments?status=${k}" class="${st === k ? 'on' : ''}">${esc(t)} (${n[k] || 0})</a>`).join('')}</p>
${rows.length ? `<table class=t><tr><th>Date<th>Church<th>Overall<th>Weakest area<th>Warning signs<th>Status</tr>${rows.map(x => {
        const sc = x.scores || {}, weakest = AREAS.filter(([k]) => sc.areas?.[k] != null).sort((a, b) => sc.areas[a[0]] - sc.areas[b[0]])[0];
        return `<tr><td>${when(x.created_at)}<td><a href=/admin/assessments/${x.id}><b>${esc(x.church)}</b></a><br><small>${esc(x.place)}, ${esc(x.name)}</small><td><b>${sc.overall ?? '-'}</b><td>${weakest ? `${esc(weakest[1])} (${sc.areas[weakest[0]]})` : '-'}<td>${x.nflags}<td><span class="pill ${esc(x.status)}">${esc(statusName(x.status))}</span></tr>`;
      }).join('')}</table>` : `<div class=card>No assessments${st ? ' with this status' : ' yet'}. They arrive from <a href="https://kevinashwe.com/consulting/assessment">kevinashwe.com/consulting/assessment</a>.</div>`}`));
    } catch (e) { next(e); }
  });

  r.get('/:id(\\d+)', async (req, res, next) => {
    try {
      const { rows: [x] } = await q('SELECT * FROM assessments WHERE id=$1', [req.params.id]);
      if (!x) return res.sendStatus(404);
      const a = x.answers || {}, sc = x.scores || { areas: {} }, flags = x.flags || [], wa = digits(a.phone);
      const challenges = ['challenge1', 'challenge2', 'challenge3'].map(k => a[k]).filter(Boolean);
      res.send(view(`${x.church}: assessment`, `<p><a href=/admin/assessments>All assessments</a></p>
<h2>${esc(x.church)}</h2><p style="font:15px Arial">${esc(x.place)}. Sent ${when(x.created_at)}.</p>
<div class=card><b>${esc(x.name)}</b>, ${esc(answerText(question('role'), a.role))}<br>
<div class=row><a href="mailto:${esc(x.email)}">${esc(x.email)}</a> <a href="tel:${esc(x.phone)}">${esc(x.phone)}</a>${wa.length >= 7 ? ` <a href="https://wa.me/${wa}">WhatsApp</a>` : ''}</div>
<small>Attendance ${esc(answerText(question('attendance'), a.attendance))}, ${esc(answerText(question('trend'), a.trend)).toLowerCase()}. Start: ${esc(answerText(question('start'), a.start)).toLowerCase()}. Budget set aside: ${esc(answerText(question('budget_set'), a.budget_set)).toLowerCase()}.</small></div>
<div class=card><div class=big>${sc.overall ?? '-'}<small style="font:14px Arial"> out of 100 overall</small></div>
<div class=bars style="margin-top:12px">${AREAS.map(([k, t]) => { const v = sc.areas?.[k]; return `<div class=bar><span>${esc(t)}</span><span class=tr><i class=${cls(v)} style="width:${v ?? 0}%"></i></span><b>${v ?? '-'}</b></div>`; }).join('')}</div>
<p style="margin:10px 0 0;color:#667">Under 40 is weak, 40 to 69 needs work, 70 and over is healthy.</p></div>
<div class=card><b>Warning signs (${flags.length})</b>${flags.length ? `<ul class=flags>${flags.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : '<p>None.</p>'}</div>
<div class=card><b>In their own words</b><ol>${challenges.map(c => `<li>${esc(c)}</li>`).join('')}</ol>${a.success ? `<p><b>Success in 12 months:</b> ${esc(a.success)}</p>` : ''}${a.tried ? `<p><b>Already tried:</b> ${esc(a.tried)}</p>` : ''}${a.only_pastor ? `<p><b>Only the pastor does today:</b> ${esc(a.only_pastor)}</p>` : ''}${a.conflict_story ? `<p><b>What happened in the conflict or split:</b> ${esc(a.conflict_story)}</p>` : ''}${a.attacks ? `<p><b>Spiritual battles they face:</b> ${esc(a.attacks)}</p>` : ''}${a.extra ? `<p><b>Anything else they want us to know:</b> ${esc(a.extra)}</p>` : ''}</div>
<form method=post action=/admin/assessments/${x.id} class=card style="display:grid;gap:8px"><b>Follow-up</b>
<label>Status</label><select name=status>${STATUSES.map(([k, t]) => `<option value=${k}${x.status === k ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
<label>Your notes</label><textarea name=notes rows=5>${esc(x.notes)}</textarea><button>Save</button></form>
${SECTIONS.map(s => `<div class=card><b>${esc(s.title)}</b><dl class=ans>${s.qs.map(q => { const t = answerText(q, a[q.k]); return t ? `<dt>${esc(q.l)}</dt><dd>${esc(t)}</dd>` : ''; }).join('')}</dl></div>`).join('')}`));
    } catch (e) { next(e); }
  });

  r.post('/:id(\\d+)', form, async (req, res, next) => {
    try {
      const status = STATUSES.some(([k]) => k === req.body.status) ? req.body.status : 'new';
      await q('UPDATE assessments SET status=$2, notes=$3, updated_at=now() WHERE id=$1', [req.params.id, status, String(req.body.notes || '').slice(0, 10000)]);
      res.redirect(`/admin/assessments/${req.params.id}`);
    } catch (e) { next(e); }
  });
  return r;
}
