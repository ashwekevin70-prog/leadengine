// Conferences and seminars: registration, the join page (live video, pre-recorded played as live, replay),
// chat and questions, attendance, the host studio and the admin pages.
// Live video runs on our own LiveKit server (see docs/video-server.md). Pre-recorded events and replays need only this app.
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { q } from './db.js';
import { esc, SITE } from './mail.js';
import { tidyName, firstName, TYPOS, DISPOSABLE, clientIp, isUuid } from './util.js';
import { validZone } from './sendtime.js';
import { KINDS, DOORS_MIN, slugify, phase, fmtTime, ics, grantsFor, identityFor, emailConfirm, zonedToUtc, localInput } from './event-logic.js';

const E = process.env;
export const MEDIA = () => E.MEDIA_DIR || '/media';
export const lkOn = (e = E) => !!(e.LIVEKIT_URL && e.LIVEKIT_API_KEY && e.LIVEKIT_API_SECRET);
const lkApi = () => E.LIVEKIT_API_URL || String(E.LIVEKIT_URL).replace(/^ws/, 'http');
let sdk; const lk = async () => (sdk ||= await import('livekit-server-sdk'));
const h = f => (req, res, next) => Promise.resolve(f(req, res, next)).catch(next); // async errors go to the error handler
const json = express.json({ limit: '20kb' }), form = express.urlencoded({ extended: false, limit: '200kb' });
const hostName = () => E.HOST_NAME || 'Kevin Ashwe';
const joinLink = r => `${SITE}/e/${r.token}`;
const iso = d => new Date(d).toISOString();
const ZONES = ['Africa/Lagos', 'Africa/Accra', 'Africa/Nairobi', 'Africa/Johannesburg', 'Africa/Kinshasa', 'Africa/Cairo', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'America/Sao_Paulo', 'Asia/Kolkata', 'Asia/Manila', 'Asia/Singapore', 'Australia/Sydney', 'UTC'];
const VIDEO_EXT = /\.(mp4|m4v|webm|mov)$/i;

async function lkToken(identity, name, grant, meta = {}) {
  const { AccessToken } = await lk();
  const t = new AccessToken(E.LIVEKIT_API_KEY, E.LIVEKIT_API_SECRET, { identity, name, ttl: '8h', metadata: JSON.stringify(meta) });
  t.addGrant(grant);
  return t.toJwt();
}
const rooms = async () => new (await lk()).RoomServiceClient(lkApi(), E.LIVEKIT_API_KEY, E.LIVEKIT_API_SECRET);

// ---------- page shell ----------
const CSS = `*{box-sizing:border-box}[hidden]{display:none!important}body{font-family:Georgia,serif;background:#f6f3ec;color:#1b2430;margin:0;line-height:1.5}.w{max-width:640px;margin:auto;padding:24px 18px}.w.wide{max-width:1240px}
h1{font-size:28px;line-height:1.2;margin:8px 0 12px}h2{font-size:22px}a{color:#1a3a5c}.muted{color:#5b6573;font:14px Arial}.card{background:#fff;border-radius:12px;padding:18px;margin:14px 0;border:1px solid #e4e0d6}
input,select,textarea{width:100%;padding:12px;margin:6px 0 12px;border:1px solid #cfd6de;border-radius:8px;font-size:16px;font-family:inherit}label{font:600 14px Arial}
button,.btn{display:inline-block;padding:12px 18px;border:0;border-radius:8px;background:#1a3a5c;color:#fff;font:700 15px Arial;cursor:pointer;text-decoration:none}button.wide{width:100%;padding:15px;font-size:17px}
button.ghost,.btn.ghost{background:#e9edf2;color:#1a3a5c}button.red{background:#a33}button:disabled{opacity:.5;cursor:default}.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.tick{display:flex;gap:8px;align-items:flex-start;font:14px Arial;margin-bottom:14px}.tick input{width:auto;margin:3px 0 0}.hp{position:absolute;left:-9999px}.err{background:#fff3f3;border:1px solid #e0b4b4;padding:10px 12px;border-radius:8px;font:14px Arial}
.ok{background:#eef8f1;border:1px solid #b5dcc1;padding:10px 12px;border-radius:8px;font:14px Arial}table{border-collapse:collapse;width:100%;font:13px Arial}td,th{border-bottom:1px solid #e4e0d6;padding:6px;text-align:left;vertical-align:top}
.layout{display:grid;grid-template-columns:1fr 340px;gap:16px}@media(max-width:900px){.layout{grid-template-columns:1fr}}
.stage{background:#0f1720;border-radius:12px;min-height:240px;position:relative;overflow:hidden}.stage video{width:100%;display:block;background:#000;max-height:72vh}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:6px;padding:6px}.grid.solo{grid-template-columns:1fr}.tile{position:relative;background:#1d2733;border-radius:8px;overflow:hidden;aspect-ratio:16/9}
.tile video{width:100%;height:100%;object-fit:contain}.tile.main{grid-column:1/-1}.tile .nm{position:absolute;left:6px;bottom:6px;background:rgba(0,0,0,.6);color:#fff;font:12px Arial;padding:2px 8px;border-radius:4px}
.msgbox{color:#e8edf2;font:16px Arial;text-align:center;padding:60px 18px}.over{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(15,23,32,.55)}
.chat{display:flex;flex-direction:column;height:72vh;min-height:360px}@media(max-width:900px){.chat{height:60vh}}.msgs{flex:1;overflow-y:auto;background:#fff;border:1px solid #e4e0d6;border-radius:10px;padding:8px;font:14px Arial}
.msg{padding:6px 4px;border-bottom:1px solid #f0ede6}.msg .c{color:#7a8491;font-size:12px}.msg.q{background:#fff9e6}.msg.h b{color:#1f8f4e}.msg.ans{opacity:.55}.msg .tools{margin-top:4px}.msg .tools button{padding:3px 8px;font-size:12px;margin-right:4px}
.count{font:700 26px Arial;color:#1a3a5c}.pill{display:inline-block;font:700 12px Arial;padding:3px 9px;border-radius:20px;background:#e9edf2;color:#1a3a5c}.pill.live{background:#c62828;color:#fff}`;
const shell = (title, body, { wide = false, head = '' } = {}) => `<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>${esc(title)}</title>${head}<style>${CSS}</style><body><div class="w${wide ? ' wide' : ''}">${body}</div></body></html>`;
// Shows the time in the visitor's own zone (the server's wording stays if JavaScript is off).
const localTimeJs = `<script>document.querySelectorAll('[data-t]').forEach(e=>{try{const d=new Date(e.dataset.t);e.textContent=d.toLocaleString(undefined,{weekday:'long',day:'numeric',month:'long',year:'numeric',hour:'numeric',minute:'2-digit'})+' (your time)'}catch{}});const z=document.querySelector('input[name=tz]');if(z)try{z.value=Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch{}</script>`;
const kindPill = ev => `<span class=pill>${ev.kind === 'meeting' ? 'Meeting room' : ev.kind === 'prerecorded' ? 'Video with live chat' : 'Live seminar'}</span>`;
const replayOf = ev => ev.replay_on ? (ev.replay_url || (ev.kind === 'prerecorded' ? ev.video_url : null)) : null;

// ---------- shared handlers (used by registrants, speakers and the host) ----------
const chatWait = new Map(); setInterval(() => chatWait.clear(), 600e3);
async function chatGet(ctx, req, res) {
  const after = /^\d{1,15}$/.test(String(req.query.after || '')) ? +req.query.after : 0, host = ctx.role === 'host';
  const cols = 'id,name,country,body,question,host,answered,hidden';
  const { rows } = after ? await q(`SELECT ${cols} FROM event_chat WHERE event_id=$1 AND id>$2 ${host ? '' : 'AND NOT hidden'} ORDER BY id LIMIT 300`, [ctx.ev.id, after])
    : await q(`SELECT * FROM (SELECT ${cols} FROM event_chat WHERE event_id=$1 ${host ? '' : 'AND NOT hidden'} ORDER BY id DESC LIMIT 150) x ORDER BY id`, [ctx.ev.id]);
  const { rows: hid } = host ? { rows: [] } : await q('SELECT id FROM event_chat WHERE event_id=$1 AND hidden ORDER BY id DESC LIMIT 300', [ctx.ev.id]);
  const { rows: ans } = await q('SELECT id FROM event_chat WHERE event_id=$1 AND answered ORDER BY id DESC LIMIT 300', [ctx.ev.id]);
  res.set('Cache-Control', 'no-store').json({ msgs: rows, hid: hid.map(x => x.id), ans: ans.map(x => x.id) });
}
async function chatPost(ctx, req, res) {
  const body = String(req.body?.body || '').replace(/\s+/g, ' ').trim().slice(0, 500);
  if (!body) return res.status(400).json({ error: 'Please type a message.' });
  if (ctx.role === 'guest' && !['open', 'live'].includes(phase(ctx.ev))) return res.status(400).json({ error: 'The chat is closed.' });
  const k = ctx.role + ':' + (ctx.reg?.id || ctx.name), last = chatWait.get(k) || 0;
  if (ctx.role === 'guest' && Date.now() - last < 3000) return res.status(429).json({ error: 'Please wait a moment before sending again.' });
  chatWait.set(k, Date.now());
  await q('INSERT INTO event_chat(event_id,registration_id,name,country,body,question,host) VALUES($1,$2,$3,$4,$5,$6,$7)',
    [ctx.ev.id, ctx.reg?.id || null, ctx.name.slice(0, 80), String(ctx.country || '').slice(0, 60), body, !!req.body.question && ctx.role === 'guest', ctx.role !== 'guest']);
  res.json({ ok: true });
}
async function lkGet(ctx, req, res) {
  if (!lkOn()) return res.status(503).json({ error: 'The live video server is not connected yet.' });
  if (ctx.ev.kind === 'prerecorded') return res.status(400).json({ error: 'This event is a pre-recorded video.' });
  if (ctx.role === 'guest' && !['open', 'live'].includes(phase(ctx.ev))) return res.status(400).json({ error: 'The room is not open now.' });
  const role = ctx.role === 'guest' ? 'guest' : 'host', g = grantsFor(role, ctx.ev.kind, ctx.ev.room);
  if (ctx.role === 'speaker') Object.assign(g, { roomAdmin: false, roomRecord: false });
  const identity = ctx.role === 'guest' ? identityFor('guest', ctx.reg.id) : ctx.role === 'host' ? 'host-admin' : 'host-sp-' + crypto.createHash('sha256').update(ctx.name).digest('hex').slice(0, 10);
  const label = ctx.country ? `${ctx.name}, ${ctx.country}` : ctx.name;
  res.set('Cache-Control', 'no-store').json({ url: E.LIVEKIT_URL, token: await lkToken(identity, label, g, { role: ctx.role, country: ctx.country || '' }) });
}

// The page script reads this; everything the browser needs, nothing secret.
const evConfig = (ctx, base, extra = {}) => ({ base, role: ctx.role, kind: ctx.ev.kind, title: ctx.ev.title, starts: iso(ctx.ev.starts_at),
  ends: iso(new Date(ctx.ev.starts_at).getTime() + ctx.ev.duration_min * 60e3), phase: phase(ctx.ev), serverNow: Date.now(), doors: DOORS_MIN,
  video: ctx.ev.video_url || null, replay: replayOf(ctx.ev), lk: lkOn() && ctx.ev.kind !== 'prerecorded', name: ctx.name, ...extra });
const scripts = (cfg, live) => `<script>window.EV=${JSON.stringify(cfg).replace(/</g, '\\u003c')}</script>${live ? '<script src="/ev-assets/livekit-client.js"></script>' : ''}<script src="/ev-assets/room.js?v=${esc(E.APP_VERSION || '1')}"></script>`;
const chatPanel = (ctx, { closed = false } = {}) => `<div class=chat><div class=row style="justify-content:space-between"><b>Chat${ctx.role === 'guest' ? '' : ' and questions'}</b>${ctx.role === 'host' ? '<label class=tick style="margin:0"><input type=checkbox id=qonly> Questions only</label>' : ''}</div>
<div class=msgs id=msgs></div>${closed ? '<p class=muted>The chat is closed.</p>' : `<form id=chatf style="margin-top:8px"><textarea id=chatt rows=2 maxlength=500 placeholder="Type a message" style="margin:0 0 6px"></textarea>
${ctx.role === 'guest' ? '<label class=tick style="margin:0 0 6px"><input type=checkbox id=chatq> This is a question for the speaker</label>' : ''}<button>Send</button> <span id=chatm class=muted></span></form>`}</div>`;

// ---------- the registrant's join page ----------
function joinPage(ctx) {
  const ev = ctx.ev, ph = phase(ev), rep = replayOf(ev), when = fmtTime(ev.starts_at, ctx.reg.tz || ev.tz);
  const top = `<p class=row style="justify-content:space-between;margin:0"><a href="/events/${esc(ev.slug)}" style="font:14px Arial">${esc(E.BRAND || 'Events')}</a><span class=muted>Welcome, ${esc(firstName(ctx.reg.name) || ctx.reg.name)}</span></p>
<h1>${esc(ev.title)}</h1><p class=row>${kindPill(ev)} <span class=muted data-t="${iso(ev.starts_at)}">${esc(when)}</span></p>`;
  let stage;
  if (ph === 'upcoming') stage = `<div class=card style="text-align:center"><p>This starts in</p><p class=count id=count>&nbsp;</p><p class=muted>The room opens ${DOORS_MIN} minutes before the start. Keep this page open, or come back to this link.</p><p><a class="btn ghost" href="/e/${ctx.reg.token}/calendar.ics">Add to my calendar</a></p></div>`;
  else if (ph === 'ended') stage = rep ? `<div class=stage><video id=rv controls playsinline preload=metadata controlsList=nodownload src="${esc(rep)}"></video></div><p class=muted>This is the replay. Watch it with your leaders and take notes.</p>`
    : `<div class=card><p><b>This session has ended.</b> Thank you for registering.</p><p>${ev.replay_on ? 'The replay will be ready soon. I will email you the moment it is.' : ''}</p></div>`;
  else if (ev.kind === 'prerecorded') stage = `<div class=stage id=stage><video id=v playsinline preload=auto controlsList="nodownload noplaybackrate"></video><div class=over id=play><button class=wide style="max-width:280px">${ph === 'open' ? 'Waiting to start' : 'Tap to watch'}</button></div></div><p class=muted id=status></p>`;
  else if (!lkOn()) stage = `<div class=card><p><b>The live room is not connected yet.</b> Please check back shortly. If this continues, reply to the email you received.</p></div>`;
  else stage = `<div class=stage id=stage><div class=grid id=grid></div><div class=msgbox id=empty>${ph === 'open' ? 'The room is open. We start soon.' : 'Waiting for the speaker...'}</div><div class=over id=play><button class=wide style="max-width:280px">Join the ${ev.kind === 'meeting' ? 'meeting' : 'seminar'}</button></div><div id=audio hidden></div></div>
<div class=row style="margin-top:8px" id=controls hidden><button class=ghost id=bmic>Microphone</button><button class=ghost id=bcam>Camera</button><span class=muted id=perm></span></div>${ev.kind === 'broadcast' ? '<p class=row style="margin-top:8px"><button class=ghost id=hand>Ask to speak</button><span class=muted id=handm></span></p>' : ''}<p class=muted id=status></p>`;
  const side = ph === 'upcoming' ? '' : chatPanel(ctx, { closed: ph === 'ended' });
  const body = `${top}<div class=${side ? 'layout' : ''}><div>${stage}${ev.description ? `<div class=card style="font-size:16px">${esc(ev.description).replace(/\n/g, '<br>')}</div>` : ''}</div>${side ? `<div>${side}</div>` : ''}</div>`;
  return shell(ev.title, body + scripts(evConfig(ctx, `/e/${ctx.reg.token}`, { phase: ph }), ph !== 'upcoming' && ph !== 'ended' && ev.kind !== 'prerecorded' && lkOn()), { wide: !!side });
}

// ---------- host and speaker studio ----------
function studioPage(ctx, base, { speaker = false } = {}) {
  const ev = ctx.ev, admin = ctx.role === 'host', live = ev.kind !== 'prerecorded';
  const tools = !live ? `<div class=stage><video controls playsinline src="${esc(ev.video_url || '')}"></video></div><p class=muted>This event plays the uploaded video to everyone at the same moment. Use the chat on the right to greet people and answer questions.</p>`
    : !lkOn() ? `<div class=card><b>The live video server is not connected yet.</b><p class=muted>When the bigger server is ready, follow docs/video-server.md, then put LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET in .env. This page then works.</p></div>`
    : `<div class=stage id=stage><div class=grid id=grid></div><div class=msgbox id=empty>Press "Go live on camera" to start. Pastors see you the moment you do.</div><div id=audio hidden></div></div>
<div class=row style="margin-top:10px"><button id=bjoin>Go live on camera</button><button class=ghost id=bmic disabled>Microphone</button><button class=ghost id=bcam disabled>Camera</button><button class=ghost id=bscreen disabled>Share screen</button><button class="ghost" id=bleave disabled>Leave</button></div><p class=muted id=status></p>
${admin ? `<div class=card><b>Recording</b> <span id=recs class=pill>${ev.recording_id ? 'Recording' : 'Not recording'}</span><p class=muted>Records everything people see and hear into one video file on your server. When you stop, it becomes the replay.</p><div class=row><button id=brec>${ev.recording_id ? 'Stop recording' : 'Start recording'}</button></div></div>
<div class=card><b>People in the room</b> <span id=pcount class=muted></span><p class=muted>${ev.kind === 'broadcast' ? 'Pastors watch. Press "Let speak" to bring one on camera for a question, and "Stop" when done.' : 'Everyone can use camera and microphone. You can mute or remove anyone.'}</p><div id=people class=muted>Loading...</div></div>
<div class=card><b>Stream from OBS or another studio app</b> (optional)<p class=muted>For a produced show with slides, music and several cameras. Create a stream key, paste it into OBS, and press Start Streaming there.</p><div id=ingress>${ev.ingress ? ingressHtml(ev.ingress) : '<button class=ghost id=bing>Create a stream key</button>'}</div></div>` : ''}`;
  const top = `${admin ? `<p style="font:14px Arial"><a href="/admin/events/${ev.id}">Back to the event</a></p>` : ''}<h1>${speaker ? 'Speaker room: ' : 'Studio: '}${esc(ev.title)}</h1><p class=row>${kindPill(ev)} <span class=muted data-t="${iso(ev.starts_at)}">${esc(fmtTime(ev.starts_at, ev.tz))}</span> <span class=pill id=phase>${phase(ev)}</span></p>`;
  return shell('Studio: ' + ev.title, `${top}<div class=layout><div>${tools}</div><div>${chatPanel(ctx)}</div></div>${localTimeJs}` + scripts(evConfig(ctx, base, { recording: !!ev.recording_id }), live && lkOn()), { wide: true });
}
const ingressHtml = g => `<p style="font:14px Arial">Server: <code>${esc(g.url)}</code><br>Stream key: <code>${esc(g.streamKey)}</code></p><form method=post action="ingress/delete"><button class=ghost>Remove this stream key</button></form>`;

// ---------- public router ----------
export function makeEvents({ page, NAV, detectCountry, limited, joinList }) {
  const pub = express.Router(), adm = express.Router();

  pub.use('/ev-assets/livekit-client.js', (req, res) => res.set('Cache-Control', 'public, max-age=86400').sendFile(new URL('../node_modules/livekit-client/dist/livekit-client.umd.js', import.meta.url).pathname));
  pub.use('/ev-assets', express.static(new URL('../public/events', import.meta.url).pathname, { maxAge: '1h' }));
  pub.use('/media', express.static(MEDIA(), { maxAge: '1h', index: false, dotfiles: 'deny' })); // videos (range requests work, so phones can seek)

  pub.get('/events', h(async (req, res) => {
    const { rows } = await q(`SELECT * FROM events WHERE (open AND starts_at + make_interval(mins=>duration_min) > now()) OR (replay_on AND (replay_url IS NOT NULL OR (kind='prerecorded' AND video_url IS NOT NULL)) AND starts_at > now()-interval '365 days') ORDER BY starts_at DESC LIMIT 60`);
    const up = rows.filter(e => phase(e) !== 'ended').reverse(), past = rows.filter(e => phase(e) === 'ended');
    const item = e => `<div class=card><p class=row style="margin:0">${kindPill(e)}${phase(e) === 'live' ? ' <span class="pill live">Live now</span>' : ''}</p><h2 style="margin:8px 0"><a href="/events/${esc(e.slug)}">${esc(e.title)}</a></h2><p class=muted data-t="${iso(e.starts_at)}">${esc(fmtTime(e.starts_at, e.tz))}</p></div>`;
    res.send(shell('Conferences and seminars', `<h1>Conferences and seminars</h1><p>Free online teaching for pastors and Church workers, wherever you are in the world.</p>${up.length ? up.map(item).join('') : '<p class=muted>No upcoming sessions right now. Check back soon.</p>'}${past.length ? `<h2>Watch the replays</h2>${past.map(item).join('')}` : ''}${localTimeJs}`));
  }));

  const evBySlug = s => q('SELECT * FROM events WHERE slug=$1', [String(s).slice(0, 80)]).then(r => r.rows[0]);
  async function regPage(req, res, ev, { values = {}, error = '', status = 200 } = {}) {
    const ph = phase(ev), full = ev.capacity && (await q('SELECT count(*) n FROM event_registrations WHERE event_id=$1', [ev.id])).rows[0].n >= ev.capacity;
    const country = values.country ?? await detectCountry(req);
    const formHtml = !ev.open ? '<div class=card><p>Registration for this session is closed.</p></div>' : full ? '<div class=card><p>This session is full. Thank you for your interest.</p></div>'
      : `<form method=post class=card>${error ? `<p class=err>${esc(error)}</p>` : ''}<h2 style="margin-top:0">${ph === 'ended' ? 'Register to watch the replay' : 'Register free'}</h2>
<label>First and last name</label><input name=name required maxlength=80 value="${esc(values.name || '')}" autocomplete=name>
<label>Email address</label><input name=email type=email required maxlength=120 value="${esc(values.email || '')}" autocomplete=email>
<label>Country</label><input name=country required maxlength=60 value="${esc(country || '')}" autocomplete=country-name>
<label>Church or ministry (optional)</label><input name=church maxlength=120 value="${esc(values.church || '')}">
<input type=hidden name=tz><input class=hp name=website tabindex=-1 autocomplete=off>
<label class=tick><input type=checkbox name=consent value=1 ${values.consent ? 'checked' : ''}> Also send me the free manual "${esc(E.LEAD_MAGNET_NAME || '23 Signs')}" and Kevin's emails on Church structure. You can unsubscribe at any time.</label>
<button class=wide>${ph === 'ended' ? 'Watch the replay' : 'Register now'}</button><p class=muted style="margin-bottom:0">We email you your personal link and reminders for this session. We record your name and country so we know who attended. <a href=/privacy>Privacy</a></p></form>`;
    res.status(status).set('Cache-Control', 'private, no-store').send(shell(ev.title, `<p style="font:14px Arial"><a href=/events>All sessions</a></p>${ph === 'live' ? '<p><span class="pill live">Live now</span></p>' : ''}<h1>${esc(ev.title)}</h1>
<p class=row>${kindPill(ev)} <b data-t="${iso(ev.starts_at)}">${esc(fmtTime(ev.starts_at, ev.tz))}</b></p>${ev.speakers ? `<p><b>With:</b> ${esc(ev.speakers)}</p>` : ''}${ev.description ? `<p style="font-size:17px">${esc(ev.description).replace(/\n/g, '<br>')}</p>` : ''}${formHtml}${localTimeJs}`));
  }
  pub.get('/events/:slug', h(async (req, res) => { const ev = await evBySlug(req.params.slug); if (!ev) return res.status(404).send(page('<p>We could not find this session. <a href=/events>See all sessions</a>.</p>')); regPage(req, res, ev); }));
  pub.post('/events/:slug', form, h(async (req, res) => {
    const ev = await evBySlug(req.params.slug); if (!ev) return res.sendStatus(404);
    const b = req.body, ip = clientIp(req), name = tidyName(b.name).slice(0, 80), country = String(b.country || '').trim().slice(0, 60), church = String(b.church || '').trim().slice(0, 120);
    let email = String(b.email || '').trim().toLowerCase();
    const values = { name, email, country, church, consent: !!b.consent }, fail = m => regPage(req, res, ev, { values, error: m, status: 400 });
    if (b.website) return res.send(shell(ev.title, '<h1>Thank you</h1><p>Please check your email.</p>'));
    if (!ev.open) return regPage(req, res, ev);
    if (limited(ip, email)) return fail('Too many attempts from your connection. Please try again in an hour.');
    if (!name) return fail('Please enter your name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail('Please enter a valid email address, for example name@gmail.com.');
    const [lp, dom] = email.split('@');
    if (TYPOS[dom]) { values.email = lp + '@' + TYPOS[dom]; return fail(`Did you mean ${values.email}? We have corrected it below. Press the button again to continue.`); }
    if (DISPOSABLE.has(dom)) return fail('Please use a permanent email address.');
    if (!country) return fail('Please enter your country.');
    const tz = validZone(b.tz) ? b.tz : null;
    const { rows: [old] } = await q('SELECT * FROM event_registrations WHERE event_id=$1 AND email=$2', [ev.id, email]);
    if (old) { // never show someone else's personal link: email it again instead
      await q(`INSERT INTO email_queue(registration_id,kind,subject,html) SELECT $1,'event',$2,$3 WHERE NOT EXISTS (SELECT 1 FROM email_queue WHERE registration_id=$1 AND kind='event' AND (status IN ('queued','sending') OR sent_at>now()-interval '10 minutes'))`,
        [old.id, ...Object.values(emailConfirm(ev, joinLink(old), fmtTime(ev.starts_at, old.tz || tz || ev.tz)))]);
      return res.send(shell(ev.title, `<h1>You are already registered</h1><p style="font-size:18px">We have sent your personal link to <b>${esc(email)}</b> again. Please check your inbox, Promotions and Spam.</p>`));
    }
    if (ev.capacity && (await q('SELECT count(*) n FROM event_registrations WHERE event_id=$1', [ev.id])).rows[0].n >= ev.capacity) return regPage(req, res, ev);
    const { rows: [r] } = await q(`INSERT INTO event_registrations(event_id,name,email,country,church,tz,consent,ip) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(event_id,email) DO NOTHING RETURNING *`, [ev.id, name, email, country, church, tz, !!b.consent, ip]);
    if (!r) return regPage(req, res, ev, { values, error: 'Please press the button again.' });
    const m = emailConfirm(ev, joinLink(r), fmtTime(ev.starts_at, tz || ev.tz));
    await q(`INSERT INTO email_queue(registration_id,kind,subject,html) VALUES($1,'event',$2,$3)`, [r.id, m.subject, m.body]);
    if (b.consent) await joinList({ name, email, country, tz, ip }).catch(e => console.error('event list join', e.message));
    const ph = phase(ev);
    res.send(shell(ev.title, `<h1>${ph === 'ended' ? 'You can watch now' : 'You are registered'}</h1><p style="font-size:18px">Thank you, ${esc(firstName(name) || name)}. This is your personal link${ph === 'ended' ? '' : ' to join'}. We have also emailed it to <b>${esc(email)}</b>.</p>
<div class=card><p style="word-break:break-all"><a href="${joinLink(r)}" id=lnk>${joinLink(r)}</a></p><p class=row><a class=btn href="${joinLink(r)}">${ph === 'live' ? 'Join now' : ph === 'ended' ? 'Watch the replay' : 'Open my link'}</a> <button class=ghost type=button onclick="navigator.clipboard&&navigator.clipboard.writeText(document.getElementById('lnk').href);this.textContent='Copied'">Copy link</button>${ph === 'ended' ? '' : ` <a class="btn ghost" href="/e/${r.token}/calendar.ics">Add to my calendar</a>`}</p></div>
<p class=muted>Please keep this link private. It shows us that you attended.</p>`));
  }));

  // Registrant pages and calls, all by their personal link
  const viaReg = h(async (req, res, next) => {
    const t = req.params.token;
    const { rows: [reg] } = isUuid(t) ? await q('SELECT * FROM event_registrations WHERE token=$1', [t]) : { rows: [] };
    if (!reg) return res.status(404).send(page('<p>This link is not valid. Please register again on the <a href=/events>events page</a>.</p>'));
    const { rows: [ev] } = await q('SELECT * FROM events WHERE id=$1', [reg.event_id]);
    req.ctx = { ev, reg, role: 'guest', name: reg.name, country: reg.country }; next();
  });
  pub.get('/e/:token', viaReg, (req, res) => res.set('Cache-Control', 'private, no-store').send(joinPage(req.ctx)));
  pub.get('/e/:token/calendar.ics', viaReg, (req, res) => res.type('text/calendar').attachment('event.ics').send(ics(req.ctx.ev, joinLink(req.ctx.reg))));
  pub.get('/e/:token/chat', viaReg, h((req, res) => chatGet(req.ctx, req, res)));
  pub.post('/e/:token/chat', viaReg, json, h((req, res) => chatPost(req.ctx, req, res)));
  pub.get('/e/:token/lk', viaReg, h((req, res) => lkGet(req.ctx, req, res)));
  pub.post('/e/:token/ping', viaReg, json, h(async (req, res) => { // attendance: called every 30 seconds while someone watches
    const { ev, reg } = req.ctx, ph = phase(ev), mode = req.body?.mode === 'replay' ? 'replay' : 'live';
    if (mode === 'live' ? !['open', 'live'].includes(ph) : ph !== 'ended') return res.json({ ok: false });
    await q(`INSERT INTO event_attendance(registration_id,mode) VALUES($1,$2) ON CONFLICT(registration_id,mode) DO UPDATE
      SET seconds=event_attendance.seconds + LEAST(60, GREATEST(0, extract(epoch FROM now()-event_attendance.last_at)))::int, last_at=now()`, [reg.id, mode]);
    res.json({ ok: true });
  }));

  // Guest speakers: a private link per event (shown in the admin), no password needed. They can speak and chat, not record or remove people.
  const viaSpeaker = h(async (req, res, next) => {
    const { rows: [ev] } = isUuid(req.params.key) ? await q('SELECT * FROM events WHERE speaker_key=$1', [req.params.key]) : { rows: [] };
    if (!ev) return res.status(404).send(page('<p>This speaker link is not valid. Ask the host for a new one.</p>'));
    req.ctx = { ev, role: 'speaker', name: tidyName(req.query.name || req.body?.name || '').slice(0, 60) || 'Speaker', country: '' }; next();
  });
  pub.get('/e/speak/:key', viaSpeaker, (req, res) => {
    if (!req.query.name) return res.send(shell('Speaker', `<h1>${esc(req.ctx.ev.title)}</h1><form class=card><p>You are joining as a speaker.</p><label>Your name as pastors will see it</label><input name=name required maxlength=60 autofocus><button class=wide>Continue</button></form>`));
    res.set('Cache-Control', 'no-store').send(studioPage(req.ctx, `/e/speak/${req.params.key}`, { speaker: true }));
  });
  pub.get('/e/speak/:key/chat', viaSpeaker, h((req, res) => chatGet(req.ctx, req, res)));
  pub.post('/e/speak/:key/chat', json, viaSpeaker, h((req, res) => chatPost(req.ctx, req, res)));
  pub.get('/e/speak/:key/lk', viaSpeaker, h((req, res) => lkGet(req.ctx, req, res)));

  // LiveKit tells us when a recording file is finished; it becomes the replay.
  pub.post('/webhook/livekit', express.raw({ type: '*/*', limit: '1mb' }), h(async (req, res) => {
    if (!lkOn()) return res.sendStatus(404);
    let ev; try { ev = await new (await lk()).WebhookReceiver(E.LIVEKIT_API_KEY, E.LIVEKIT_API_SECRET).receive(req.body.toString('utf8'), req.get('Authorization')); } catch { return res.sendStatus(401); }
    if (ev.event === 'egress_ended' && ev.egressInfo) await useRecording(ev.egressInfo);
    res.sendStatus(200);
  }));

  // ---------- admin ----------
  const viaAdmin = h(async (req, res, next) => {
    const { rows: [ev] } = /^\d{1,9}$/.test(req.params.id) ? await q('SELECT * FROM events WHERE id=$1', [req.params.id]) : { rows: [] };
    if (!ev) return res.status(404).send(page(`${NAV}<p>Event not found.</p>`));
    req.ctx = { ev, role: 'host', name: hostName(), country: '' }; next();
  });
  const back = (res, id, m) => res.redirect(`/admin/events/${id}${m ? '?m=' + encodeURIComponent(m) : ''}`);
  const banner = req => req.query.m ? `<p class=ok>${esc(req.query.m)}</p>` : '';
  const lkNote = () => lkOn() ? '' : `<p class=err><b>Live video is switched off for now.</b> Pre-recorded events and replays work today. Live seminars and meeting rooms start working once the video server is set up on the bigger server (docs/video-server.md).</p>`;

  adm.get('/', h(async (req, res) => {
    const { rows } = await q(`SELECT e.*, (SELECT count(*) FROM event_registrations r WHERE r.event_id=e.id) regs,
      (SELECT count(*) FROM event_attendance a JOIN event_registrations r ON r.id=a.registration_id WHERE r.event_id=e.id AND a.mode='live') came FROM events e ORDER BY starts_at DESC LIMIT 200`);
    res.send(shell('Events', `${NAV}<h1>Conferences and seminars</h1>${banner(req)}${lkNote()}<p><a class=btn href=/admin/events/new>New event</a> <a class="btn ghost" href=/events target=_blank>Public events page</a></p>
<table><tr><th>When</th><th>Title</th><th>Type</th><th>Registered</th><th>Attended live</th></tr>${rows.map(e => `<tr><td>${esc(fmtTime(e.starts_at, e.tz))}</td><td><a href=/admin/events/${e.id}>${esc(e.title)}</a> ${phase(e) === 'live' ? '<span class="pill live">Live</span>' : ''}</td><td>${esc(e.kind)}</td><td>${e.regs}</td><td>${e.came}</td></tr>`).join('') || '<tr><td colspan=5>No events yet.</td></tr>'}</table>`, { wide: true }));
  }));

  const eventForm = (ev = {}, err = '') => `<form method=post class=card>${err ? `<p class=err>${esc(err)}</p>` : ''}
<label>Title</label><input name=title required maxlength=150 value="${esc(ev.title || '')}">
<label>Web address (leave empty to make one from the title)</label><input name=slug maxlength=60 value="${esc(ev.slug || '')}" placeholder="global-pastors-conference-2027">
<label>Type</label><select name=kind>${Object.entries(KINDS).map(([k, d]) => `<option value=${k} ${ev.kind === k ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select>
<div class=row><div style="flex:1;min-width:200px"><label>Date and time</label><input type=datetime-local name=starts required value="${ev.starts_at ? localInput(ev.starts_at, ev.tz) : ''}"></div>
<div style="flex:1;min-width:200px"><label>Time zone of that time</label><select name=tz>${ZONES.map(z => `<option ${(ev.tz || 'Africa/Lagos') === z ? 'selected' : ''}>${z}</option>`).join('')}</select></div></div>
<div class=row><div style="flex:1"><label>Length in minutes</label><input type=number name=duration_min min=10 max=720 value="${ev.duration_min || 90}"></div><div style="flex:1"><label>Seat limit (empty for no limit)</label><input type=number name=capacity min=1 value="${ev.capacity || ''}"></div></div>
<label>Speakers (shown on the page)</label><input name=speakers maxlength=300 value="${esc(ev.speakers || '')}" placeholder="Kevin Ashwe">
<label>Description</label><textarea name=description rows=6 maxlength=5000>${esc(ev.description || '')}</textarea>
<label>Video address for a pre-recorded event (or upload a file on the next page)</label><input name=video_url maxlength=500 value="${esc(ev.video_url || '')}" placeholder="/media/... or https://...mp4">
<label class=tick><input type=checkbox name=open value=1 ${ev.open === false ? '' : 'checked'}> Registration is open</label>
<label class=tick><input type=checkbox name=replay_on value=1 ${ev.replay_on === false ? '' : 'checked'}> Offer the replay afterwards (and email it to everyone registered)</label>
<button class=wide>${ev.id ? 'Save changes' : 'Create event'}</button></form>`;
  const readForm = b => {
    const tz = ZONES.includes(b.tz) ? b.tz : 'Africa/Lagos', starts = zonedToUtc(b.starts, tz), kind = KINDS[b.kind] ? b.kind : 'broadcast';
    const v = { title: String(b.title || '').trim().slice(0, 150), slug: slugify(b.slug || b.title), kind, tz, starts_at: starts, duration_min: Math.min(720, Math.max(10, parseInt(b.duration_min) || 90)),
      capacity: parseInt(b.capacity) > 0 ? parseInt(b.capacity) : null, speakers: String(b.speakers || '').trim().slice(0, 300), description: String(b.description || '').trim().slice(0, 5000),
      video_url: String(b.video_url || '').trim().slice(0, 500) || null, open: !!b.open, replay_on: !!b.replay_on };
    const err = !v.title ? 'Please give the event a title.' : !starts ? 'Please choose the date and time.' : v.video_url && !/^(\/media\/|https:\/\/)/.test(v.video_url) ? 'The video address must start with /media/ or https://' : '';
    return { v, err };
  };
  const COLS = ['title', 'slug', 'kind', 'tz', 'starts_at', 'duration_min', 'capacity', 'speakers', 'description', 'video_url', 'open', 'replay_on'];
  adm.get('/new', (req, res) => res.send(shell('New event', `${NAV}<h1>New event</h1>${lkNote()}${eventForm()}`)));
  adm.post('/new', form, h(async (req, res) => {
    const { v, err } = readForm(req.body); if (err) return res.status(400).send(shell('New event', `${NAV}<h1>New event</h1>${eventForm({ ...req.body, ...v }, err)}`));
    for (let i = 0; ; i++) { // a unique web address: add -2, -3... if taken
      const slug = i ? `${v.slug}-${i + 1}` : v.slug;
      const { rows: [ev] } = await q(`INSERT INTO events(${COLS.join(',')}) VALUES(${COLS.map((_, j) => '$' + (j + 1)).join(',')}) ON CONFLICT(slug) DO NOTHING RETURNING id`, COLS.map(k => k === 'slug' ? slug : v[k]));
      if (ev) return back(res, ev.id, 'Event created. Share the public link below.');
    }
  }));
  adm.get('/:id', viaAdmin, h(async (req, res) => {
    const ev = req.ctx.ev, id = ev.id, pubUrl = `${SITE}/events/${ev.slug}`;
    const { rows: [st] } = await q(`SELECT count(*) n, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM event_attendance a WHERE a.registration_id=r.id AND a.mode='live')) live,
      count(*) FILTER (WHERE EXISTS (SELECT 1 FROM event_attendance a WHERE a.registration_id=r.id AND a.mode='replay')) replay, count(DISTINCT lower(country)) countries FROM event_registrations r WHERE event_id=$1`, [id]);
    const { rows: byC } = await q(`SELECT coalesce(nullif(country,''),'Unknown') c, count(*) n FROM event_registrations WHERE event_id=$1 GROUP BY 1 ORDER BY 2 DESC LIMIT 40`, [id]);
    const { rows: people } = await q(`SELECT r.name, r.email, r.country, r.church, r.created_at, (SELECT seconds FROM event_attendance a WHERE a.registration_id=r.id AND mode='live') live, (SELECT seconds FROM event_attendance a WHERE a.registration_id=r.id AND mode='replay') replay FROM event_registrations r WHERE event_id=$1 ORDER BY r.created_at DESC LIMIT 300`, [id]);
    const recs = recordingsFor(ev), mins = s => s ? Math.max(1, Math.round(s / 60)) + ' min' : '';
    res.send(shell(ev.title, `${NAV}<p style="font:14px Arial"><a href=/admin/events>All events</a></p><h1>${esc(ev.title)}</h1>${banner(req)}${lkNote()}
<p class=row>${kindPill(ev)} <span class=pill>${phase(ev)}</span> <span class=muted>${esc(fmtTime(ev.starts_at, ev.tz))}, ${ev.duration_min} minutes</span></p>
<div class=card><p><b>Public page</b> (share this in ads, emails and WhatsApp):<br><a href="${pubUrl}" target=_blank style="word-break:break-all">${pubUrl}</a></p>
<p class=row><a class=btn href=/admin/events/${id}/studio>Open the studio</a> <a class="btn ghost" href=/admin/events/${id}/edit>Edit</a> <a class="btn ghost" href=/admin/events/${id}/people.csv>Download the list (Excel)</a></p>
${ev.kind === 'prerecorded' ? '' : `<p style="font:14px Arial"><b>Guest speaker link</b> (send only to your speakers; they join on camera without a password):<br><code style="word-break:break-all">${SITE}/e/speak/${ev.speaker_key}</code></p><form method=post action=/admin/events/${id}/speaker-key onsubmit="return confirm('Make a new speaker link? The old one stops working.')"><button class=ghost>Make a new speaker link</button></form>`}</div>
<div class=card><b>Video</b><p class=muted>${ev.kind === 'prerecorded' ? 'Upload the video everyone will watch together. MP4 works on every phone.' : 'Live recordings appear below when you stop recording. You can also upload an edited video to use as the replay.'}</p>
<p style="font:14px Arial">${ev.kind === 'prerecorded' ? `Video: ${ev.video_url ? `<a href="${esc(ev.video_url)}" target=_blank>${esc(ev.video_url)}</a>` : '<b>none yet</b>'}<br>` : ''}Replay: ${replayOf(ev) ? `<a href="${esc(replayOf(ev))}" target=_blank>${esc(replayOf(ev))}</a>` : ev.replay_on ? 'not ready yet' : 'switched off'}</p>
<input type=file id=vf accept="video/mp4,video/webm,video/quicktime,.mp4,.m4v,.webm,.mov"><div class=row><button id=up data-as="${ev.kind === 'prerecorded' ? 'video' : 'replay'}">Upload as the ${ev.kind === 'prerecorded' ? 'event video' : 'replay'}</button>${ev.kind === 'prerecorded' ? '<button class=ghost id=up2 data-as=replay>Upload as a separate replay</button>' : ''}</div><p id=upm class=muted></p>
${recs.length ? `<p><b>Recordings on the server</b></p>${recs.map(f => `<form method=post action=/admin/events/${id}/replay class=row style="margin:4px 0"><input type=hidden name=file value="${esc(f)}"><a href="/media/recordings/${esc(f)}" target=_blank style="font:14px Arial">${esc(f)}</a><button class=ghost>Use as the replay</button></form>`).join('')}` : ''}</div>
<div class=card><b>${st.n} registered from ${st.countries} ${+st.countries === 1 ? 'country' : 'countries'}</b>. ${st.live} attended live, ${st.replay} watched the replay.<p style="font:13px Arial">${byC.map(x => `${esc(x.c)}: ${x.n}`).join(' &middot; ')}</p>
<table><tr><th>Name</th><th>Country</th><th>Church</th><th>Email</th><th>Live</th><th>Replay</th></tr>${people.map(p => `<tr><td>${esc(p.name)}</td><td>${esc(p.country)}</td><td>${esc(p.church)}</td><td>${esc(p.email)}</td><td>${mins(p.live)}</td><td>${mins(p.replay)}</td></tr>`).join('') || '<tr><td colspan=6>Nobody yet.</td></tr>'}</table>${+st.n > 300 ? '<p class=muted>Showing the latest 300. Download the list for everyone.</p>' : ''}</div>
<form method=post action=/admin/events/${id}/delete onsubmit="return confirm('Delete this event, its registrations and chat? This cannot be undone.')"><button class=red>Delete this event</button></form>
<script>for(const b of document.querySelectorAll('#up,#up2'))b.onclick=async()=>{const f=document.getElementById('vf').files[0],m=document.getElementById('upm');if(!f){m.textContent='Choose a video file first.';return}
const x=new XMLHttpRequest();x.open('POST','/admin/events/${id}/video?as='+b.dataset.as+'&name='+encodeURIComponent(f.name));x.upload.onprogress=e=>{m.textContent='Uploading: '+Math.round(100*e.loaded/e.total)+'%. Keep this page open.'};
x.onload=()=>{m.textContent=x.responseText;if(x.status==200)setTimeout(()=>location.reload(),1200)};x.onerror=()=>{m.textContent='The upload failed. Check your connection and try again.'};x.send(f)}</script>`, { wide: true }));
  }));
  adm.get('/:id/edit', viaAdmin, (req, res) => res.send(shell('Edit event', `${NAV}<p style="font:14px Arial"><a href=/admin/events/${req.ctx.ev.id}>Back</a></p><h1>Edit event</h1>${eventForm(req.ctx.ev)}`)));
  adm.post('/:id/edit', viaAdmin, form, h(async (req, res) => {
    const { v, err } = readForm(req.body); if (err) return res.status(400).send(shell('Edit event', `${NAV}<h1>Edit event</h1>${eventForm({ ...req.ctx.ev, ...v }, err)}`));
    if (!req.body.slug) v.slug = req.ctx.ev.slug;
    const moved = +new Date(v.starts_at) !== +new Date(req.ctx.ev.starts_at);
    try { await q(`UPDATE events SET ${COLS.map((k, j) => `${k}=$${j + 2}`).join(',')} WHERE id=$1`, [req.ctx.ev.id, ...COLS.map(k => v[k])]); }
    catch (e) { if (e.code === '23505') return res.status(400).send(shell('Edit event', `${NAV}<h1>Edit event</h1>${eventForm({ ...req.ctx.ev, ...v }, 'That web address is used by another event. Choose another.')}`)); throw e; }
    if (moved) await q('UPDATE event_registrations SET reminded_24h=NULL, reminded_1h=NULL WHERE event_id=$1', [req.ctx.ev.id]); // reminders follow the new time
    back(res, req.ctx.ev.id, 'Saved.' + (moved ? ' The reminders will follow the new time. Tell registered people about the change with a newsletter if needed.' : ''));
  }));
  adm.post('/:id/delete', viaAdmin, h(async (req, res) => { await q('DELETE FROM email_queue WHERE registration_id IN (SELECT id FROM event_registrations WHERE event_id=$1)', [req.ctx.ev.id]); await q('DELETE FROM events WHERE id=$1', [req.ctx.ev.id]); res.redirect('/admin/events?m=' + encodeURIComponent('Event deleted.')); }));
  adm.post('/:id/speaker-key', viaAdmin, h(async (req, res) => { await q('UPDATE events SET speaker_key=gen_random_uuid() WHERE id=$1', [req.ctx.ev.id]); back(res, req.ctx.ev.id, 'New speaker link made.'); }));
  adm.get('/:id/people.csv', viaAdmin, h(async (req, res) => {
    const { rows } = await q(`SELECT r.name, r.email, r.country, r.church, r.tz, r.created_at, r.consent, (SELECT round(seconds/60.0) FROM event_attendance a WHERE a.registration_id=r.id AND mode='live') live_minutes,
      (SELECT round(seconds/60.0) FROM event_attendance a WHERE a.registration_id=r.id AND mode='replay') replay_minutes FROM event_registrations r WHERE event_id=$1 ORDER BY r.created_at`, [req.ctx.ev.id]);
    const cell = v => { let s = v instanceof Date ? v.toISOString() : String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const cols = ['name', 'email', 'country', 'church', 'tz', 'created_at', 'consent', 'live_minutes', 'replay_minutes'];
    res.attachment(`${req.ctx.ev.slug}-people.csv`).type('text/csv').send('\ufeff' + [cols.join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\r\n'));
  }));
  adm.post('/:id/video', viaAdmin, h(async (req, res) => { // streamed straight to disk, so large videos do not fill the memory
    const name = String(req.query.name || ''), as = req.query.as === 'replay' ? 'replay_url' : 'video_url';
    if (!VIDEO_EXT.test(name)) return res.status(400).send('Please upload an MP4, WebM or MOV video.');
    const file = `ev${req.ctx.ev.id}-${crypto.randomBytes(8).toString('hex')}${path.extname(name).toLowerCase()}`, dest = path.join(MEDIA(), file);
    fs.mkdirSync(MEDIA(), { recursive: true });
    try { await pipeline(req, fs.createWriteStream(dest)); } catch (e) { fs.rmSync(dest, { force: true }); throw e; }
    if (!fs.statSync(dest).size) { fs.rmSync(dest, { force: true }); return res.status(400).send('The file was empty.'); }
    await q(`UPDATE events SET ${as}=$2 WHERE id=$1`, [req.ctx.ev.id, '/media/' + file]);
    res.send(`Uploaded. It is now the ${as === 'video_url' ? 'event video' : 'replay'}.`);
  }));
  adm.post('/:id/replay', viaAdmin, form, h(async (req, res) => {
    const f = path.basename(String(req.body.file || '')); if (!recordingsFor(req.ctx.ev).includes(f)) return back(res, req.ctx.ev.id, 'That recording was not found.');
    await q('UPDATE events SET replay_url=$2 WHERE id=$1', [req.ctx.ev.id, '/media/recordings/' + f]); back(res, req.ctx.ev.id, 'The replay is set. Registered people get an email about it within a few minutes.');
  }));

  // Studio and its live controls
  adm.get('/:id/studio', viaAdmin, (req, res) => res.set('Cache-Control', 'no-store').send(studioPage(req.ctx, `/admin/events/${req.ctx.ev.id}`)));
  adm.get('/:id/lk', viaAdmin, h((req, res) => lkGet(req.ctx, req, res)));
  adm.get('/:id/chat', viaAdmin, h((req, res) => chatGet(req.ctx, req, res)));
  adm.post('/:id/chat', viaAdmin, json, h((req, res) => chatPost(req.ctx, req, res)));
  adm.post('/:id/chat/:cid/:act', viaAdmin, h(async (req, res) => {
    const set = { hide: 'hidden=true', show: 'hidden=false', answered: 'answered=true', open: 'answered=false' }[req.params.act];
    if (!set || !/^\d{1,15}$/.test(req.params.cid)) return res.sendStatus(400);
    await q(`UPDATE event_chat SET ${set} WHERE id=$1 AND event_id=$2`, [req.params.cid, req.ctx.ev.id]); res.json({ ok: true });
  }));
  const live = f => h(async (req, res) => { if (!lkOn()) return res.status(503).json({ error: 'The live video server is not connected yet.' }); try { await f(req, res); } catch (e) { console.error('livekit', e.message); res.status(502).json({ error: 'The video server did not answer: ' + String(e.message).slice(0, 200) }); } });
  adm.get('/:id/people', viaAdmin, live(async (req, res) => {
    // everyone except the recorder
    const list = await (await rooms()).listParticipants(req.ctx.ev.room).catch(e => /not found|404/i.test(e.message) ? [] : Promise.reject(e));
    res.set('Cache-Control', 'no-store').json({ people: list.filter(p => !p.identity.startsWith('EG_') && +p.kind !== 2).map(p => ({ identity: p.identity, name: p.name, host: p.identity.startsWith('host-'), speaking: !!p.permission?.canPublish, publishing: (p.tracks || []).length > 0 })) });
  }));
  adm.post('/:id/people', viaAdmin, json, live(async (req, res) => {
    const { identity, act } = req.body || {}, svc = await rooms();
    if (typeof identity !== 'string' || !identity) return res.status(400).json({ error: 'Who?' });
    if (act === 'remove') await svc.removeParticipant(req.ctx.ev.room, identity);
    else await svc.updateParticipant(req.ctx.ev.room, identity, { permission: { canSubscribe: true, canPublishData: true, canPublish: act === 'speak' } });
    res.json({ ok: true });
  }));
  adm.post('/:id/record', viaAdmin, live(async (req, res) => {
    const { EgressClient, EncodedFileOutput, EncodedFileType } = await lk(), eg = new EgressClient(lkApi(), E.LIVEKIT_API_KEY, E.LIVEKIT_API_SECRET), ev = req.ctx.ev;
    if (ev.recording_id) {
      await eg.stopEgress(ev.recording_id).catch(e => { if (!/not found|cannot|EGRESS_(COMPLETE|FAILED|ABORTED)/i.test(e.message)) throw e; });
      await q('UPDATE events SET recording_id=NULL WHERE id=$1', [ev.id]);
      return res.json({ recording: false, message: 'Recording stopped. The file appears on the event page in a minute or two and becomes the replay.' });
    }
    const out = new EncodedFileOutput({ fileType: EncodedFileType.MP4, filepath: `/out/recordings/${ev.room}-{time}.mp4` });
    const info = await eg.startRoomCompositeEgress(ev.room, out, { layout: 'speaker' });
    await q('UPDATE events SET recording_id=$2 WHERE id=$1', [ev.id, info.egressId]);
    res.json({ recording: true, message: 'Recording.' });
  }));
  adm.post('/:id/ingress', viaAdmin, live(async (req, res) => {
    const { IngressClient, IngressInput } = await lk(), ic = new IngressClient(lkApi(), E.LIVEKIT_API_KEY, E.LIVEKIT_API_SECRET), ev = req.ctx.ev;
    const g = await ic.createIngress(IngressInput.RTMP_INPUT, { name: ev.slug, roomName: ev.room, participantIdentity: 'host-obs', participantName: hostName() });
    const keep = { id: g.ingressId, url: g.url, streamKey: g.streamKey };
    await q('UPDATE events SET ingress=$2 WHERE id=$1', [ev.id, keep]); res.json({ html: ingressHtml(keep) });
  }));
  adm.post('/:id/ingress/delete', viaAdmin, h(async (req, res) => {
    const ev = req.ctx.ev;
    if (ev.ingress?.id && lkOn()) { const { IngressClient } = await lk(); await new IngressClient(lkApi(), E.LIVEKIT_API_KEY, E.LIVEKIT_API_SECRET).deleteIngress(ev.ingress.id).catch(e => console.error('ingress delete', e.message)); }
    await q('UPDATE events SET ingress=NULL WHERE id=$1', [ev.id]); res.redirect(`/admin/events/${ev.id}/studio`);
  }));

  return { pub, adm };
}

// Recordings LiveKit saved for this event (the file names start with the event's private room name).
export function recordingsFor(ev) {
  try { return fs.readdirSync(path.join(MEDIA(), 'recordings')).filter(f => f.startsWith(ev.room + '-') && VIDEO_EXT.test(f)).sort().reverse(); } catch { return []; }
}
export async function useRecording(info) {
  const f = (info.fileResults?.[0] || info.file)?.filename; if (!f || !info.roomName) return;
  await q(`UPDATE events SET replay_url=$2, recording_id=CASE WHEN recording_id=$3 THEN NULL ELSE recording_id END WHERE room=$1`, [info.roomName, '/media/recordings/' + path.basename(f), info.egressId]);
}
