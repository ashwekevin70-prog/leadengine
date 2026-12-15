// The Church Structure Scorecard from "23 Signs", online. A Pastor takes it on his phone in ten minutes, then sends a
// link to his leaders. Each leader scores the Church on their own; the Pastor sees all the answers side by side,
// with the signs where they differ most (the book's advice: "where your scores differ, the conversation that
// follows will be very revealing").
//   /scorecard/:token  the Pastor's own scorecard (token from his emails)     merge tag {{SCORECARD_LINK}}
//   /scorecard/t/:code the leaders' link (code = his share code, share.js)     merge tag {{TEAM_SCORECARD_LINK}}
//   /scorecard         anyone, nothing saved; ends with an invitation to get the free book
import express from 'express';
import { refCode, shareLink, findSharer } from './share.js';
import { esc, isUuid } from './util.js';

export const ROOTS = [
  ['Authority and Delegation', [[1, 'The Church cannot function without you for more than two weeks'], [2, 'Leaders wait for your permission before making basic decisions'], [5, 'Nobody knows who is responsible for what'], [18, 'Staff and key leaders have unclear job expectations']]],
  ['People Flow', [[3, 'The same small group does everything'], [4, 'First time visitors rarely return'], [10, 'Volunteer quality and commitment is declining'], [11, 'Your best people are leaving to serve elsewhere'], [13, 'Member integration is weak or nonexistent'], [20, 'There is no leadership pipeline or succession plan']]],
  ['Communication and Relationships', [[8, 'Information does not flow inside the Church'], [9, 'Conflict escalates quickly with no resolution process'], [19, 'Your Church culture is becoming toxic']]],
  ['Governance and Finance', [[7, 'Financial management is chaotic or opaque'], [16, 'Multiple power centers exist inside the Church'], [17, 'Crisis responses are always improvised']]],
  ['Planning and Rhythm', [[12, 'Planning is always reactive instead of proactive'], [15, 'Leadership meetings are unproductive and endless'], [22, 'There is no annual ministry calendar']]],
  ['Documentation and Capacity', [[6, 'Your growth has plateaued and refuses to move'], [14, 'Nothing in the Church is documented'], [23, 'Your structure cannot support the vision God gave you']]],
  ['The Result', [[21, 'You are exhausted, disillusioned, and questioning your calling']]],
];
const ALL = ROOTS.flatMap(([, s]) => s.map(([n]) => n));
export const BANDS = [
  [10, 'Healthy Foundation', 'Your structure is largely sound. Guard it, document it, and keep strengthening it as you grow.', '#1f8f4e'],
  [22, 'Warning Signs', 'Your structure is under strain. Some areas are holding, but others are starting to crack. Fix your highest scoring root first, before the strain spreads.', '#b7791f'],
  [34, 'Serious Breakdown', 'Your structure is now limiting your growth and wearing out your people. You need a deliberate rebuild, root by root, not quick fixes.', '#c05621'],
  [46, 'Urgent', 'Your Church is running on your strength alone. This is not sustainable. Make rebuilding your structure your top leadership priority now.', '#c53030'],
];
// answers: array indexed by sign number (1 to 23), each 0, 1 or 2.
export function score(a) {
  const roots = ROOTS.map(([name, signs]) => ({ name, max: signs.length * 2, total: signs.reduce((t, [n]) => t + (a[n] || 0), 0) }));
  const total = roots.reduce((t, r) => t + r.total, 0), band = BANDS.find(b => total <= b[0]);
  const top = roots.filter(r => r.name !== 'The Result').reduce((m, r) => r.total > m.total ? r : m); // the book: highest subtotal first
  return { total, roots, band, top: top.total ? top.name : '' };
}
export function readAnswers(b) {
  const a = [];
  for (const n of ALL) { const v = String(b['s' + n] ?? ''); if (!/^[012]$/.test(v)) return null; a[n] = +v; }
  return a;
}
// Signs where people scored most differently (gap of 2 first). people: [{ who, answers }]
export function gaps(people) {
  if (people.length < 2) return [];
  return ROOTS.flatMap(([, s]) => s).map(([n, t]) => { const v = people.map(p => p.answers[n]); return { n, t, gap: Math.max(...v) - Math.min(...v) }; })
    .filter(g => g.gap > 0).sort((x, y) => y.gap - x.gap || x.n - y.n).slice(0, 5);
}

// The way forward, by the Pastor's highest root: three first steps and the bundle materials that do the work.
export const BUNDLE_URL = 'https://kevinashwe.selar.com/016120o510';
export const FORWARD = {
  'Authority and Delegation': { steps: ['For one week, write down every decision that comes to you. Mark the ones a leader could make.', 'Give every head of department a one-page role: what they own, what they decide alone, what they bring to you.', 'Announce from the pulpit who now decides what, so members stop bringing everything to you.'], tools: 'the Church organogram and the Church Worker Job Description Manual' },
  'People Flow': { steps: ['Name one follow-up leader and use the three touch rule for every first timer: a call in 48 hours, a midweek message, a greeting by name the next Sunday.', 'Track attendance by name, not headcount. Anyone absent two Sundays gets a call.', 'Write a simple path from first timer to member to worker, so people know their next step.'], tools: 'the follow-up and discipleship system for new converts and the department checklists' },
  'Communication and Relationships': { steps: ['Choose one official channel for announcements. If it is not there, it is not official.', 'Write down a four step conflict process (Matthew 18) and teach it to every leader.', 'Hold one leaders\' meeting a month with an agenda and written minutes.'], tools: 'the Code of Conduct for Departmental Heads and Church Leaders and the Standard Operating Procedures' },
  'Governance and Finance': { steps: ['Two people count every offering, sign a count sheet, and bank it within 24 hours.', 'Give your leaders a short finance report every month.', 'Write down who has authority over what, so there is one clear line of leadership.'], tools: 'the Local Church Finance Manual and the Code of Conduct' },
  'Planning and Rhythm': { steps: ['Spend one afternoon putting next year\'s programmes on one calendar.', 'Give every leaders\' meeting an agenda and a 60 minute limit, and end with actions, owners and dates.', 'Every three months, review the quarter with your leaders.'], tools: 'the planning templates and department checklists' },
  'Documentation and Capacity': { steps: ['Choose one department and write down how it works this month.', 'Ask every head of department for one page: "What I do every week."', 'Keep all forms and procedures in one shared place, not in people\'s heads.'], tools: 'the Standard Operating Procedures for every department and the 30+ templates and forms' },
};
const forward = (r, s, nLeaders, team) => {
  const f = FORWARD[r.top], bought = (s.tags || []).includes('bought-church-structure-bundle'), back = new Date(Date.now() + 90 * 864e5).toDateString();
  if (!f) return `<h2>Your way forward</h2><div class=card><p>Your structure is largely sound. Guard it: write down how each department works, and take the scorecard again on <b>${back}</b>.</p></div>`;
  return `<h2>Your way forward</h2><div class=card><p><b>1. Start with ${esc(r.top)}.</b> Do not try to fix everything at once. These three steps come first:</p><ul style="margin:0 0 12px;padding-left:22px">${f.steps.map(x => `<li style="margin-bottom:6px">${esc(x)}</li>`).join('')}</ul>
<p><b>2. Bring your leaders in.</b> ${nLeaders ? `${nLeaders} ${nLeaders === 1 ? 'leader has' : 'leaders have'} answered. See their answers below.` : 'Send them the scorecard (the green button below). You will see their answers on this page.'}</p>
<p><b>3. Meet for one hour</b> once their answers are in. Start with the sign where you differ most. Agree on your root, then choose three actions, each with one owner and one date.</p>
<p><b>4. Take the scorecard again</b> on <b>${back}</b>, with the same leaders, and compare.</p>
<p style="margin-bottom:0">${bought ? `<b>Your tools:</b> you already have ${esc(f.tools)} in your bundle. Give the right material to the leader who owns this root this week.` : `<b>The tools:</b> ${esc(f.tools[0].toUpperCase() + f.tools.slice(1))}, written out and ready to adapt, are in The Efficient Church Structure and System Bundle.</p><a class="btn np" href="${BUNDLE_URL}">See the bundle</a><p class=k style="margin:0">If the materials do not add value to your ministry after you apply them, you can ask for a refund.`}</p></div>`;
};
const CSS = `body{font-family:Georgia,serif;background:#f6f3ec;color:#1b2430;margin:0}.w{max-width:640px;margin:auto;padding:22px 16px 40px}h1{font-size:26px;margin:6px 0}h2{font:700 15px Arial;letter-spacing:.06em;text-transform:uppercase;color:#1a3a5c;margin:26px 0 8px}
.k{font:14px Arial;color:#555}.sign{background:#fff;border-radius:10px;padding:12px 14px;margin:8px 0}.sign p{margin:0 0 8px;font-size:17px}.sign b{color:#1a3a5c}
.opts{display:flex;gap:8px}.opts label{flex:1}.opts input{position:absolute;opacity:0}.opts span{display:block;text-align:center;padding:10px 4px;border:1px solid #cfd6de;border-radius:8px;font:14px Arial;cursor:pointer}
.opts input:checked+span{background:#1a3a5c;color:#fff;border-color:#1a3a5c}.opts input:focus-visible+span{outline:3px solid #8fb3d9}
.btn{display:block;width:100%;box-sizing:border-box;padding:15px;border:0;border-radius:8px;background:#1a3a5c;color:#fff;font:700 17px Arial;text-align:center;text-decoration:none;margin:10px 0;cursor:pointer}
.green{background:#1f8f4e}.ghost{background:#fff;color:#1a3a5c;border:1px solid #1a3a5c}input[type=text]{width:100%;box-sizing:border-box;padding:14px;border:1px solid #cfd6de;border-radius:8px;font-size:16px;margin:6px 0 4px}
.card{background:#fff;border-radius:12px;padding:16px;margin:12px 0}table{border-collapse:collapse;width:100%;font:14px Arial}td,th{padding:8px 6px;border-bottom:1px solid #eee;text-align:center}td:first-child,th:first-child{text-align:left}
.live{position:sticky;bottom:0;background:#1a3a5c;color:#fff;font:15px Arial;padding:10px 14px;border-radius:10px 10px 0 0;text-align:center}.err{background:#fff5f5;border:1px solid #c53030;color:#c53030;padding:10px;border-radius:8px;font:14px Arial}
@media print{.np,.live{display:none}body{background:#fff}.sign,.card{border:1px solid #ddd;break-inside:avoid}}`;
const shell = (b, t) => `<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>${esc(t)}</title><style>${CSS}</style><div class=w>${b}</div></html>`;
const KEY = `<p class=k><b>0</b> Not true of us. <b>1</b> Partly true, sometimes or in some areas. <b>2</b> Clearly true, this describes us well.</p>`;
const form = (action, intro, nameField, a = [], err = '') => `${intro}${err ? `<p class=err role=alert>${esc(err)}</p>` : ''}${KEY}
<form method=post action="${esc(action)}" id=sc>${nameField}${ROOTS.map(([root, signs]) => `<h2>${esc(root)}</h2>${signs.map(([n, t]) => `<div class=sign role=radiogroup aria-labelledby=q${n}><p id=q${n}><b>${n}.</b> ${esc(t)}</p><div class=opts>${[0, 1, 2].map(v => `<label><input type=radio name=s${n} value=${v} required${a[n] === v ? ' checked' : ''}><span>${v} ${['Not true', 'Partly', 'Clearly'][v]}</span></label>`).join('')}</div></div>`).join('')}`).join('')}
<button class=btn type=submit>See my result</button></form><div class=live id=live aria-live=polite>Answered 0 of ${ALL.length}</div>
<script>(()=>{const f=document.getElementById('sc'),l=document.getElementById('live'),n=${ALL.length};const u=()=>{const d=f.querySelectorAll('input[type=radio]:checked');let t=0;d.forEach(x=>t+=+x.value);l.textContent='Answered '+d.length+' of '+n+(d.length?' · Score so far: '+t:'')};f.addEventListener('change',u);u()})()</script>`;
const meaning = r => `<div class=card style="border-left:6px solid ${r.band[3]}"><p class=k style="margin:0">Total score</p><p style="font-size:44px;margin:0;font-weight:700">${r.total} <span style="font-size:20px;color:#777">/ 46</span></p>
<p style="font:700 18px Arial;color:${r.band[3]};margin:4px 0">${esc(r.band[1])}</p><p style="margin:6px 0 0">${esc(r.band[2])}</p></div>
<div class=card><table><tr><th>Root</th><th>Score</th></tr>${r.roots.map(x => `<tr${x.name === r.top ? ' style="background:#fdf6e3;font-weight:700"' : ''}><td>${esc(x.name)}</td><td>${x.total} / ${x.max}</td></tr>`).join('')}</table>
${r.top ? `<p style="margin:12px 0 0"><b>Start here: ${esc(r.top)}.</b> The root with the highest score is where you start. Fix one root well, and many signs will begin to disappear.</p>` : ''}</div>`;
const waBtn = (text, label, cls = 'green') => `<a class="btn ${cls} np" href="https://wa.me/?text=${encodeURIComponent(text)}">${esc(label)}</a>`;

export function makeScorecard({ q, site, brand, notify }) {
  const r = express.Router(), body = express.urlencoded({ extended: false, limit: '20kb' });
  const owner = async t => isUuid(t) ? (await q(`SELECT * FROM subscribers WHERE token=$1 AND status='subscribed'`, [t])).rows[0] : null;
  const teamLink = s => `${site}/scorecard/t/${refCode(s.id)}`;
  const teamText = s => `I am asking a few of our leaders to score our Church honestly on 23 signs of structure. It takes about 10 minutes, and your answers come to me. Please do it here: ${teamLink(s)}`;
  const people = async id => (await q(`SELECT leader_name, answers, created_at FROM scorecards WHERE owner_id=$1 AND id IN (SELECT max(id) FROM scorecards WHERE owner_id=$1 GROUP BY coalesce(lower(leader_name),''))
    ORDER BY leader_name IS NOT NULL, created_at`, [id])).rows.map(fromDb);

  // Anyone: take it, see the result, nothing saved.
  r.get('/scorecard', (req, res) => res.send(shell(form('/scorecard', `<p class=k>${esc(brand)}</p><h1>Church Structure Scorecard</h1><p>23 signs from the book "23 Signs Your Church Structure or System Is Broken". Score the Church you led last Sunday, not the one you hope for. About ten minutes.</p>`, ''), 'Church Structure Scorecard')));
  r.post('/scorecard', body, (req, res) => {
    const a = readAnswers(req.body);
    if (!a) return res.status(400).send(shell(form('/scorecard', '<h1>Church Structure Scorecard</h1>', '', [], 'Please answer every sign, then press the button again.'), 'Scorecard'));
    { const x = score(a); q(`INSERT INTO scorecards(owner_id, answers, total, top_root) VALUES(NULL,$1,$2,$3)`, [a.slice(1), x.total, x.top]).catch(console.error); } // counted only, no name or email
    res.send(shell(`<h1>Your result</h1>${meaning(score(a))}<div class="card np"><p><b>Want to know how to fix your highest root?</b> Get the free book, with a clear way forward for each of the 23 signs.</p><a class=btn href="${esc(site)}/">Get the free book</a></div>`, 'Your scorecard result'));
  });

  // The Pastor's own scorecard, and the comparison with his leaders.
  r.get('/scorecard/:t', async (req, res) => {
    const s = await owner(req.params.t); if (!s) return res.status(404).send(shell('<p>This scorecard link has expired. <a href="/scorecard">Take the scorecard here.</a></p>', 'Scorecard'));
    const ps = await people(s.id), me = ps.find(p => !p.leader_name);
    const waiting = ps.filter(p => p.leader_name).length, note = !me && waiting ? `<p class=card style="border-left:6px solid #1f8f4e;margin-top:0"><b>${waiting} of your leaders ${waiting === 1 ? 'has' : 'have'} already answered.</b> Take yours first, on your own. As soon as you finish, their answers appear next to yours.</p>` : '';
    if (!me || req.query.again) return res.send(shell(form(`/scorecard/${s.token}`, `${note}<p class=k>${esc(brand)}</p><h1>Church Structure Scorecard</h1><p>${esc(String(s.name || '').trim() || 'Pastor')}, do this alone first, with honesty. No one else sees your answers. Score the Church you led last Sunday, not the one you hope for.</p>`, '', me?.answers || []), 'Your Church Structure Scorecard'));
    const res0 = score(me.answers), leaders = ps.filter(p => p.leader_name), all = [{ who: 'You', answers: me.answers }, ...leaders.map(p => ({ who: p.leader_name, answers: p.answers }))];
    const g = gaps(all);
    res.send(shell(`<p class=k>${esc(brand)}</p><h1>Your scorecard</h1><p class=k>Taken ${new Date(me.created_at).toDateString()}. <a class=np href="?again=1">Take it again</a></p>${meaning(res0)}
${forward(res0, s, leaders.length)}
<h2>Ask your leaders</h2><div class=card><p>Send this link to two or three leaders you trust. Each one scores the Church on their own and only sees their own result.</p><p><b>How you will see their results:</b> each time a leader finishes, we send you an email. Their answers appear right here on this page, in a table next to yours, with the signs where you see things most differently. Keep this page: it is the same link as the button in your email.</p>
${waBtn(teamText(s), 'Send to my leaders on WhatsApp')}<p class=k style="word-break:break-all">Or copy the link: ${esc(teamLink(s))}</p></div>
${leaders.length ? `<h2>Your leaders' answers</h2><div class=card style="overflow-x:auto"><table><tr><th>Root</th>${all.map(p => `<th>${esc(p.who)}</th>`).join('')}</tr>${ROOTS.map(([root], i) => `<tr><td>${esc(root)}</td>${all.map(p => `<td>${score(p.answers).roots[i].total}</td>`).join('')}</tr>`).join('')}
<tr style="font-weight:700"><td>Total</td>${all.map(p => `<td>${score(p.answers).total}</td>`).join('')}</tr></table></div>
${g.length ? `<h2>Where you see things differently</h2><div class=card><p>These are the conversations to have with your leaders first.</p><table><tr><th>Sign</th>${all.map(p => `<th>${esc(p.who)}</th>`).join('')}</tr>${g.map(x => `<tr><td>${x.n}. ${esc(x.t)}</td>${all.map(p => `<td>${p.answers[x.n]}</td>`).join('')}</tr>`).join('')}</table></div>` : ''}`
      : '<p class=k>No leader has answered yet. When one does, their answers appear here and we send you an email.</p>'}
<button class="btn ghost np" onclick="print()">Print or save as PDF</button>`, 'Your Church Structure Scorecard'));
  });
  r.post('/scorecard/:t', body, async (req, res) => {
    const s = await owner(req.params.t); if (!s) return res.status(404).send(shell('<p>This scorecard link has expired.</p>', 'Scorecard'));
    const a = readAnswers(req.body);
    if (!a) return res.status(400).send(shell(form(`/scorecard/${s.token}`, '<h1>Church Structure Scorecard</h1>', '', [], 'Please answer every sign, then press the button again.'), 'Scorecard'));
    const x = score(a);
    await q(`INSERT INTO scorecards(owner_id, answers, total, top_root) VALUES($1,$2,$3,$4)`, [s.id, a.slice(1), x.total, x.top]);
    res.redirect(303, `/scorecard/${s.token}`);
  });

  // A leader's link from the Pastor.
  const byCode = async c => { const id = await findSharer(q, c); return id ? (await q(`SELECT * FROM subscribers WHERE id=$1 AND status='subscribed'`, [id])).rows[0] : null; };
  const leaderIntro = s => `<p class=k>${esc(brand)}</p><h1>Church Structure Scorecard</h1><p><b>${esc(s.name)}</b> has asked you to score your Church honestly on 23 signs. It takes about ten minutes. Your answers go only to your Pastor.</p><p class=k>Score the Church as it is today, not as you hope it will be.</p>`;
  const nameField = (v = '') => `<label style="font:600 14px Arial" for=ln>Your first name</label><input type=text id=ln name=leader_name maxlength=40 required autocomplete=given-name value="${esc(v)}">`;
  r.get('/scorecard/t/:c', async (req, res) => {
    const s = await byCode(req.params.c); if (!s) return res.status(404).send(shell('<p>This link is no longer active. <a href="/scorecard">Take the scorecard here.</a></p>', 'Scorecard'));
    res.send(shell(form(`/scorecard/t/${esc(req.params.c)}`, leaderIntro(s), nameField()), 'Church Structure Scorecard'));
  });
  r.post('/scorecard/t/:c', body, async (req, res) => {
    const s = await byCode(req.params.c); if (!s) return res.status(404).send(shell('<p>This link is no longer active.</p>', 'Scorecard'));
    const name = String(req.body.leader_name || '').replace(/[{}<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40), a = readAnswers(req.body);
    if (!name || !a) return res.status(400).send(shell(form(`/scorecard/t/${esc(req.params.c)}`, leaderIntro(s), nameField(name), [], !name ? 'Please enter your first name.' : 'Please answer every sign, then press the button again.'), 'Scorecard'));
    const { rows: [n] } = await q(`SELECT count(*) FROM scorecards WHERE owner_id=$1 AND leader_name IS NOT NULL AND created_at > now()-interval '1 day'`, [s.id]);
    if (+n.count >= 40) return res.status(429).send(shell('<p>Too many answers today. Please try again tomorrow.</p>', 'Scorecard'));
    const x = score(a);
    await q(`INSERT INTO scorecards(owner_id, leader_name, answers, total, top_root) VALUES($1,$2,$3,$4,$5)`, [s.id, name, a.slice(1), x.total, x.top]);
    if (notify) await notify(s, name).catch(console.error);
    res.send(shell(`<h1>Thank you, ${esc(name)}</h1><p>Your answers have gone to ${esc(s.name)}.</p>${meaning(x)}
<div class="card np"><p><b>Would you like the book these signs come from?</b> "23 Signs Your Church Structure or System Is Broken" is free.</p><a class=btn href="${esc(shareLink(s))}">Get the free book</a></div>`, 'Thank you'));
  });
  return r;
}
// Stored answers come back as an array from index 0 (sign 1); put sign numbers back as indexes.
export const fromDb = row => ({ ...row, answers: [undefined, ...row.answers] });

// Who uses the scorecard (Admin > Scorecards and the view-only report). Pastors who used their own link are named;
// the public page (/scorecard) is only counted. A score is out of 46: the higher, the more broken the structure.
export const bandOf = total => BANDS.find(b => total <= b[0])?.[1] || '';
export async function scorecardStats(q, { limit = 200 } = {}) {
  const [{ rows: [t] }, { rows: roots }, { rows: pastors }] = await Promise.all([
    q(`SELECT count(DISTINCT owner_id) FILTER (WHERE owner_id IS NOT NULL AND leader_name IS NULL) pastors,
        count(DISTINCT owner_id) FILTER (WHERE owner_id IS NOT NULL AND leader_name IS NULL AND created_at > now()-interval '7 days') pastors_week,
        count(*) FILTER (WHERE leader_name IS NOT NULL) leaders, count(*) FILTER (WHERE leader_name IS NOT NULL AND created_at > now()-interval '7 days') leaders_week,
        count(*) FILTER (WHERE owner_id IS NULL) public, count(*) FILTER (WHERE owner_id IS NULL AND created_at > now()-interval '7 days') public_week,
        round(avg(total) FILTER (WHERE leader_name IS NULL))::int avg_score FROM scorecards`),
    q(`SELECT top_root root, count(*)::int n FROM scorecards WHERE leader_name IS NULL AND coalesce(top_root,'') <> '' GROUP BY 1 ORDER BY 2 DESC`),
    q(`SELECT s.id, s.name, s.email, s.role, s.token::text, m.total, m.top_root, m.created_at, m.times,
        (SELECT count(*) FROM scorecards l WHERE l.owner_id=s.id AND l.leader_name IS NOT NULL)::int leaders
      FROM (SELECT DISTINCT ON (owner_id) owner_id, total, top_root, created_at, count(*) OVER (PARTITION BY owner_id) times
            FROM scorecards WHERE owner_id IS NOT NULL AND leader_name IS NULL ORDER BY owner_id, created_at DESC) m
      JOIN subscribers s ON s.id=m.owner_id ORDER BY m.created_at DESC LIMIT $1`, [limit])]);
  const n = x => +x || 0;
  return { pastors: n(t.pastors), pastors_week: n(t.pastors_week), leaders: n(t.leaders), leaders_week: n(t.leaders_week), public: n(t.public), public_week: n(t.public_week),
    avg_score: t.avg_score == null ? null : +t.avg_score, weakest_roots: roots,
    list: pastors.map(r => ({ ...r, total: n(r.total), times: n(r.times), band: bandOf(n(r.total)) })) };
}
