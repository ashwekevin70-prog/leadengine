// The browser side of events: countdown, pre-recorded video played as live, the live video room (LiveKit),
// chat and questions, attendance pings, and the host's studio controls. Settings come from window.EV.
(() => {
  const EV = window.EV, $ = s => document.querySelector(s), skew = EV.serverNow - Date.now(), now = () => Date.now() + skew;
  const host = EV.role === 'host', guest = EV.role === 'guest', start = Date.parse(EV.starts), end = Date.parse(EV.ends);
  const qs = EV.role === 'speaker' ? '?name=' + encodeURIComponent(EV.name) : '';
  const api = (p, o) => fetch(EV.base + p, Object.assign({ credentials: 'same-origin' }, o)).then(async r => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Something went wrong. Please try again.'); return d; });
  const post = (p, d) => api(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d || {}) });
  const status = t => { const s = $('#status'); if (s) s.textContent = t || ''; };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  // ---- local times ----
  document.querySelectorAll('[data-t]').forEach(e => { try { e.textContent = new Date(e.dataset.t).toLocaleString(undefined, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }) + ' (your time)'; } catch {} });

  // ---- countdown (before the room opens) ----
  const count = $('#count');
  if (count) {
    const tick = () => {
      const ms = start - EV.doors * 60e3 - now();
      if (ms <= 0) return location.reload();
      const d = Math.floor(start - now()), days = Math.floor(d / 864e5), hrs = Math.floor(d / 36e5) % 24, min = Math.floor(d / 6e4) % 60, sec = Math.floor(d / 1e3) % 60;
      count.textContent = days ? `${days} day${days > 1 ? 's' : ''}, ${hrs} hour${hrs === 1 ? '' : 's'}` : `${String(hrs).padStart(2, '0')}:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
    };
    tick(); setInterval(tick, 1000);
  }

  // ---- attendance: every 30 seconds while the page is open and watched ----
  let watching = null; // 'live' or 'replay'
  const ping = () => { if (watching && document.visibilityState === 'visible') post('/ping', { mode: watching }).catch(() => {}); };
  if (guest) { setInterval(ping, 30000); setTimeout(ping, 10000); }

  // ---- replay ----
  const rv = $('#rv');
  if (rv && guest) { rv.addEventListener('play', () => { watching = 'replay'; }); rv.addEventListener('pause', () => { watching = null; }); rv.addEventListener('ended', () => { watching = null; }); }

  // ---- pre-recorded, played as live: everyone sees the same moment ----
  const v = $('#v');
  if (v && EV.kind === 'prerecorded' && guest) {
    const play = $('#play'), btn = play.querySelector('button');
    v.src = EV.video;
    const offset = () => (now() - start) / 1000;
    const sync = () => {
      const off = offset(); if (off < 0) return;
      if (v.duration && off >= v.duration - 1) { finished(); return; }
      if (Math.abs(v.currentTime - off) > 4) v.currentTime = off;
    };
    const finished = () => { watching = null; v.pause(); play.hidden = false; btn.disabled = true; btn.textContent = 'Thank you for watching'; status('This session has ended. The replay link will be emailed to you.'); };
    const go = () => { if (offset() < 0) return; play.hidden = true; v.controls = true; sync(); v.play().then(() => { watching = 'live'; }).catch(() => { play.hidden = false; }); };
    btn.onclick = go;
    v.addEventListener('loadedmetadata', sync); v.addEventListener('seeked', () => { if (Math.abs(v.currentTime - offset()) > 4) sync(); });
    v.addEventListener('pause', () => { if (offset() < (v.duration || 1e9) - 1) { play.hidden = false; btn.textContent = 'Continue watching'; watching = null; } });
    v.addEventListener('ended', finished);
    setInterval(sync, 15000);
    if (offset() < 0) { btn.disabled = true; const w = setInterval(() => { if (offset() >= 0) { clearInterval(w); btn.disabled = false; btn.textContent = 'Tap to watch'; status('We have started.'); } else status(`Starting in ${Math.ceil(-offset())} seconds...`); }, 1000); }
    setInterval(() => { if (now() > end + 60e3 && !v.duration) finished(); }, 30000);
  }

  // ---- the live room ----
  const grid = $('#grid');
  let room = null;
  const L = window.LivekitClient;
  const refreshEmpty = () => { const e = $('#empty'); if (e) e.hidden = !!grid.querySelector('video'); grid.classList.toggle('solo', grid.children.length === 1); };
  function attach(track, p, local) {
    if (track.kind === 'audio') { if (!local) $('#audio').appendChild(track.attach()); return; }
    const screen = track.source === L.Track.Source.ScreenShare, id = 't-' + p.identity + (screen ? '-screen' : '');
    let tile = document.getElementById(id);
    if (!tile) { tile = el('div', 'tile' + (screen ? ' main' : '')); tile.id = id; tile.appendChild(el('span', 'nm', (p.name || p.identity) + (screen ? ' (screen)' : '') + (local ? ' (you)' : ''))); screen ? grid.prepend(tile) : grid.appendChild(tile); }
    tile.querySelector('video')?.remove();
    const ve = track.attach(); ve.muted = !!local; ve.playsInline = true; tile.prepend(ve); refreshEmpty();
  }
  function detach(track, p) {
    track.detach().forEach(e => e.remove());
    if (p && track.kind === 'video') { const id = 't-' + p.identity + (track.source === L.Track.Source.ScreenShare ? '-screen' : ''); document.getElementById(id)?.remove(); }
    refreshEmpty();
  }
  function controls() {
    if (!room) return;
    const lp = room.localParticipant, can = !!lp.permissions?.canPublish;
    const mic = $('#bmic'), cam = $('#bcam'), scr = $('#bscreen'), c = $('#controls');
    if (c) c.hidden = !can;
    if (mic) { mic.disabled = !can; mic.textContent = lp.isMicrophoneEnabled ? 'Mute microphone' : 'Turn on microphone'; }
    if (cam) { cam.disabled = !can; cam.textContent = lp.isCameraEnabled ? 'Turn off camera' : 'Turn on camera'; }
    if (scr) { scr.disabled = !can; scr.textContent = lp.isScreenShareEnabled ? 'Stop sharing' : 'Share screen'; }
    const perm = $('#perm'); if (perm && guest && EV.kind === 'broadcast') perm.textContent = can ? 'The host has invited you to speak.' : '';
  }
  async function join({ publish } = {}) {
    status('Connecting...');
    const { url, token } = await api('/lk' + qs);
    room = new L.Room({ adaptiveStream: true, dynacast: true });
    room.on(L.RoomEvent.TrackSubscribed, (t, pub, p) => attach(t, p))
      .on(L.RoomEvent.TrackUnsubscribed, (t, pub, p) => detach(t, p))
      .on(L.RoomEvent.LocalTrackPublished, pub => { attach(pub.track, room.localParticipant, true); controls(); })
      .on(L.RoomEvent.LocalTrackUnpublished, pub => { detach(pub.track, room.localParticipant); controls(); })
      .on(L.RoomEvent.TrackMuted, () => controls()).on(L.RoomEvent.TrackUnmuted, () => controls())
      .on(L.RoomEvent.ParticipantDisconnected, p => { document.getElementById('t-' + p.identity)?.remove(); document.getElementById('t-' + p.identity + '-screen')?.remove(); refreshEmpty(); })
      .on(L.RoomEvent.ParticipantPermissionsChanged, (prev, p) => { if (p === room.localParticipant) { if (!p.permissions?.canPublish) { p.setCameraEnabled(false).catch(() => {}); p.setMicrophoneEnabled(false).catch(() => {}); } controls(); } })
      .on(L.RoomEvent.Reconnecting, () => status('Connection lost. Reconnecting...'))
      .on(L.RoomEvent.Reconnected, () => status(''))
      .on(L.RoomEvent.AudioPlaybackStatusChanged, () => { if (!room.canPlaybackAudio) { status('Tap anywhere to hear the sound.'); document.addEventListener('click', () => room.startAudio().then(() => status('')), { once: true }); } })
      .on(L.RoomEvent.Disconnected, () => { watching = null; status('You have left the room.'); grid.innerHTML = ''; refreshEmpty(); const p = $('#play'); if (p) { p.hidden = false; p.querySelector('button').textContent = 'Join again'; } if ($('#bjoin')) $('#bjoin').disabled = false; controls(); });
    await room.connect(url, token);
    await room.startAudio().catch(() => {});
    status(''); watching = 'live';
    if (publish) { await room.localParticipant.enableCameraAndMicrophone().catch(e => status('Camera or microphone: ' + e.message + '. Allow access in your browser, then press the buttons below.')); }
    controls();
  }
  const toggle = (b, f) => { if (b) b.onclick = async () => { b.disabled = true; try { await f(room.localParticipant); } catch (e) { status(e.message); } controls(); }; };
  toggle($('#bmic'), lp => lp.setMicrophoneEnabled(!lp.isMicrophoneEnabled));
  toggle($('#bcam'), lp => lp.setCameraEnabled(!lp.isCameraEnabled));
  toggle($('#bscreen'), lp => lp.setScreenShareEnabled(!lp.isScreenShareEnabled, { audio: true }));
  if (grid && L) {
    const play = $('#play');
    if (play) play.querySelector('button').onclick = async () => { play.hidden = true; try { await join({ publish: false }); } catch (e) { play.hidden = false; status(e.message); } };
    const bj = $('#bjoin');
    if (bj) bj.onclick = async () => { bj.disabled = true; try { await join({ publish: true }); $('#bleave').disabled = false; } catch (e) { bj.disabled = false; status(e.message); } };
    if ($('#bleave')) $('#bleave').onclick = () => { room?.disconnect(); $('#bleave').disabled = true; };
    window.addEventListener('beforeunload', () => room?.disconnect());
  }
  const hand = $('#hand');
  if (hand) hand.onclick = async () => { hand.disabled = true; try { await post('/chat', { body: 'I would like to speak, please.', question: true }); $('#handm').textContent = 'The host has been told. If invited, your camera and microphone buttons appear.'; } catch (e) { hand.disabled = false; $('#handm').textContent = e.message; } };

  // ---- host: recording, people, stream key ----
  const rec = $('#brec');
  if (rec) rec.onclick = async () => { rec.disabled = true; try { const d = await post('/record'); $('#recs').textContent = d.recording ? 'Recording' : 'Not recording'; $('#recs').className = 'pill' + (d.recording ? ' live' : ''); rec.textContent = d.recording ? 'Stop recording' : 'Start recording'; status(d.message); } catch (e) { status(e.message); } rec.disabled = false; };
  if (EV.recording && $('#recs')) $('#recs').className = 'pill live';
  const people = $('#people');
  if (people && host) {
    const load = async () => {
      try {
        const { people: list } = await api('/people');
        $('#pcount').textContent = list.length ? `(${list.length})` : '';
        people.innerHTML = list.length ? '' : 'Nobody has joined yet.';
        for (const p of list) {
          const row = el('div', 'row'); row.style.cssText = 'justify-content:space-between;border-bottom:1px solid #eee;padding:4px 0';
          row.appendChild(el('span', '', p.name + (p.host ? ' (host)' : '')));
          if (!p.host) {
            const box = el('span', 'row');
            if (EV.kind === 'broadcast') { const b = el('button', 'ghost', p.speaking ? 'Stop' : 'Let speak'); b.onclick = () => post('/people', { identity: p.identity, act: p.speaking ? 'stop' : 'speak' }).then(load, e => status(e.message)); box.appendChild(b); }
            const r = el('button', 'ghost', 'Remove'); r.onclick = () => confirm('Remove ' + p.name + ' from the room?') && post('/people', { identity: p.identity, act: 'remove' }).then(load, e => status(e.message)); box.appendChild(r);
            row.appendChild(box);
          }
          people.appendChild(row);
        }
      } catch (e) { people.textContent = e.message; }
    };
    load(); setInterval(load, 6000);
  }
  const bing = $('#bing');
  if (bing) bing.onclick = async () => { bing.disabled = true; try { const d = await post('/ingress'); $('#ingress').innerHTML = d.html; } catch (e) { bing.disabled = false; status(e.message); } };

  // ---- chat and questions ----
  const msgs = $('#msgs');
  if (msgs) {
    let last = 0, first = true;
    const qonly = $('#qonly');
    const show = () => { if (qonly) msgs.querySelectorAll('.msg').forEach(m => { m.hidden = qonly.checked && !m.classList.contains('q'); }); };
    if (qonly) qonly.onchange = show;
    const act = (id, a) => api(`/chat/${id}/${a}`, { method: 'POST' }).then(poll, e => status(e.message));
    const add = m => {
      if (document.getElementById('m' + m.id)) return;
      const d = el('div', 'msg' + (m.question ? ' q' : '') + (m.host ? ' h' : '') + (m.answered ? ' ans' : '')); d.id = 'm' + m.id;
      d.appendChild(el('b', '', m.name)); if (m.country) d.appendChild(el('span', 'c', ' ' + m.country)); if (m.question) d.appendChild(el('span', 'c', ' Question'));
      d.appendChild(el('div', '', m.body));
      if (host) {
        const t = el('div', 'tools');
        const hb = el('button', 'ghost', m.hidden ? 'Show' : 'Hide'); hb.onclick = () => act(m.id, m.hidden ? 'show' : 'hide').then(() => { m.hidden = !m.hidden; hb.textContent = m.hidden ? 'Show' : 'Hide'; d.style.opacity = m.hidden ? .35 : 1; });
        t.appendChild(hb);
        if (m.question) { const ab = el('button', 'ghost', m.answered ? 'Not answered' : 'Answered'); ab.onclick = () => act(m.id, m.answered ? 'open' : 'answered').then(() => { m.answered = !m.answered; ab.textContent = m.answered ? 'Not answered' : 'Answered'; d.classList.toggle('ans', m.answered); }); t.appendChild(ab); }
        d.appendChild(t); if (m.hidden) d.style.opacity = .35;
      }
      msgs.appendChild(d);
    };
    async function poll() {
      try {
        const near = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 80, d = await api('/chat?after=' + last);
        d.msgs.forEach(m => { add(m); last = Math.max(last, m.id); });
        (d.hid || []).forEach(id => document.getElementById('m' + id)?.remove());
        (d.ans || []).forEach(id => document.getElementById('m' + id)?.classList.add('ans'));
        show(); if (near || first) msgs.scrollTop = msgs.scrollHeight; first = false;
      } catch {}
    }
    poll(); setInterval(poll, 4000);
    const f = $('#chatf');
    if (f) f.onsubmit = async e => {
      e.preventDefault(); const t = $('#chatt'), body = t.value.trim(); if (!body) return;
      const b = f.querySelector('button'); b.disabled = true;
      try { await post('/chat' + qs, { body, question: !!$('#chatq')?.checked, name: EV.name }); t.value = ''; if ($('#chatq')) $('#chatq').checked = false; $('#chatm').textContent = ''; poll(); }
      catch (err) { $('#chatm').textContent = err.message; }
      b.disabled = false;
    };
    $('#chatt')?.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); f.requestSubmit(); } });
  }
  // A live guest who just keeps the page open counts as attending (even before pressing join, the chat is live).
  if (guest && EV.kind !== 'prerecorded' && ['open', 'live'].includes(EV.phase) && !EV.lk) watching = 'live';
  if (guest && EV.kind !== 'prerecorded' && ['open', 'live'].includes(EV.phase) && msgs) setTimeout(() => { if (!watching) watching = 'live'; }, 60000);
})();
