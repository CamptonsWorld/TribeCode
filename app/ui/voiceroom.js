// Tribe chat (docs/TRIBE-CHAT.md, wave 1): the voice channel page, the chat beside it, and the screen share picker.
//
// Click a voice channel in the sidebar (chatrail.js): this page covers the main area.
//   Nobody in voice:  "General · No one is in voice yet · Join voice".
//   In voice:         a tile per person (camera or face, name, muted / deafened), Invite to voice, and the control bar:
//                     Mute (▾ microphone), Camera, Share your screen, Raise hand, More (full call view, push to talk,
//                     call settings), Disconnect; Full screen on the right. The chat opens beside the stage (✕ closes).
//   Someone else is in voice and you're not: their tiles, and Join voice.
// The share picker: A window · Your whole screen · A browser tab, and the quality (Smooth 720p 30 fps, Sharp 1080p
// 30 fps, Text 1080p 5 fps), Share sound. Browsers never list windows to a page, so the browser's own picker opens next
// with the real thumbnails, already on the kind picked here.
// The chat beside the stage is the call's chat (server/calls.js call-chat): everyone in the call sees it, it is saved
// with the call. Media and signalling: huddle.js. The full call view with polls, notes and recording: call.js.
//   window.TribeVoiceRoom = { open({ join }), close(), isOpen(), sharePicker(), toggleChat(on) }
(function () {
  'use strict';
  const C = window.TribeClient; if (!C) return;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = (s, v) => { let t = window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) || s : s; if (v) for (const k in v) t = t.split('{' + k + '}').join(v[k]); return t; };
  const ico = (n, sz = 18) => (window.TribeIcons ? window.TribeIcons.svg(n, sz) : '');
  const toast = (m, k) => (window.TribeApp && window.TribeApp.toast ? window.TribeApp.toast(m, k) : console.log(m));
  const H = () => window.TribeHuddle;
  const R = () => window.TribeChatRail;
  const meId = () => (C.state().me || {}).id;
  const mem = id => (C.state().members || []).find(m => m.id === id) || {};
  const nameOf = id => mem(id).name || T('someone');
  const initials = n => String(n || '?').trim().split(/\s+/).map(w => [...w][0]).slice(0, 2).join('').toUpperCase();
  const SVG = p => `<svg class="i" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const I = {
    speaker: SVG('<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9.5a3.5 3.5 0 0 1 0 5M18 7a7 7 0 0 1 0 10"/>'),
    headOff: SVG('<path d="M4 15v-3a8 8 0 0 1 12.7-6.5M20 12v3"/><rect x="3.5" y="14" width="4" height="6" rx="1.5"/><rect x="16.5" y="14" width="4" height="6" rx="1.5"/><path d="M3 3l18 18"/>'),
    caret: SVG('<path d="M7 10l5 5 5-5"/>'),
    window: SVG('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 8.5h18M6 6.3h.01M8.5 6.3h.01"/>'),
    tab: SVG('<path d="M3 8V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
    full: SVG('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
    addUser: SVG('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.8 3.1-6 6.5-6s5.9 2.2 6.5 6M18 8v6M15 11h6"/>'),
  };
  let el = null, open = false, chatOn = true, chat = [], unread = 0, lastCall = null;
  const CAP = () => window.TribeCaptions, SP = () => window.TribeSpeech;
  const ccOn = () => !!(CAP() && CAP().state().on);
  const inCall = () => !!(H() && H().inCall());
  const dmCall = () => !!(H() && H().dm && H().dm());
  const roster = () => (H() ? H().roster() : []).filter(() => !dmCall());

  // ---------- the page ----------
  function ensure() {
    if (el && el.isConnected) return el;
    el = document.createElement('section'); el.id = 'voice-room'; el.className = 'voice-room'; el.setAttribute('aria-label', T('Voice channel'));
    el.innerHTML = `<header class="vx-head"><span class="vx-ic">${I.speaker}</span><h2 class="vx-name"></h2><span class="vx-time"></span><span class="vx-gap"></span>
        <button type="button" class="vx-hb" data-vx="chat" title="${esc(T('Show chat'))}" aria-label="${esc(T('Show chat'))}" aria-pressed="true">${ico('chat')}<i class="vx-badge" hidden></i></button></header>
      <div class="vx-body"><div class="vx-stage"><div class="vx-main"></div><div class="vx-cc" aria-live="polite" hidden></div><div class="vx-under"></div><footer class="vx-bar" role="toolbar" aria-label="${esc(T('Call controls'))}"></footer></div>
        <aside class="vx-chat" aria-label="${esc(T('Voice chat'))}"></aside></div>
      <div class="vx-pop" role="menu" hidden></div>`;
    ($('#main') || document.body).appendChild(el);
    el.addEventListener('click', onClick);
    el.addEventListener('submit', onSubmit);
    return el;
  }
  function openRoom(o = {}) {
    if (dmCall() && inCall()) { if (window.TribeCall) window.TribeCall.open(); return; }
    ensure(); open = true; el.hidden = false; document.body.classList.add('voice-room-open');
    if (o.join && !inCall() && H()) H().join();
    if (inCall()) C.send({ type: 'call-sync' });
    render(); if (R()) R().refresh();
  }
  function close() {
    if (!open) return; open = false; if (el) el.hidden = true; document.body.classList.remove('voice-room-open'); closePop();
    if (R()) R().refresh();
  }

  function tiles() {
    const out = [];
    for (const m of roster()) {
      const s = H().streamsOf(m.id) || {};
      if (s.screen) out.push({ key: m.id + ':scr', id: m.id, kind: 'screen', stream: s.screen, m });
      out.push({ key: m.id + ':cam', id: m.id, kind: 'cam', stream: s.cam, m });
    }
    return out;
  }
  const put = (node, html) => { if (node.__h !== html) { node.__h = html; node.innerHTML = html; } };   // only touch the DOM when it changed (buttons stay clickable)
  function renderStage() {
    const main = $('.vx-main', el), under = $('.vx-under', el), bar = $('.vx-bar', el), r = roster();
    el.classList.toggle('empty', !r.length); el.classList.toggle('joined', inCall());
    if (!r.length) {
      put(main, `<div class="vx-empty"><h3>${esc(R() ? R().voiceName() : T('General'))}</h3><p>${esc(T('No one is in voice yet'))}</p><button type="button" class="btn primary vx-join" data-vx="join">${esc(T('Join voice'))}</button></div>`);
      put(under, ''); put(bar, ''); return;
    }
    // tiles: keep video elements (re-rendering them restarts playback)
    let grid = $('.vx-grid', main); if (!grid) { put(main, '<div class="vx-grid" role="list"></div>'); grid = $('.vx-grid', main); }
    const ts = tiles(), keep = new Set();
    grid.className = `vx-grid n${Math.min(ts.length, 9)}${ts.some(t => t.kind === 'screen') ? ' has-screen' : ''}`;
    for (const t of ts) {
      keep.add(t.key);
      let tile = grid.querySelector(`[data-key="${CSS.escape(t.key)}"]`);
      if (!tile) { tile = document.createElement('div'); tile.className = 'vx-tile'; tile.dataset.key = t.key; tile.setAttribute('role', 'listitem'); tile.innerHTML = '<video autoplay playsinline muted></video><div class="vx-face"></div><div class="vx-cap"></div>'; grid.appendChild(tile); }
      const v = $('video', tile);
      if (t.stream) { if (v.srcObject !== t.stream) v.srcObject = t.stream; v.hidden = false; v.classList.toggle('mirror', t.id === meId() && t.kind === 'cam'); } else { v.srcObject = null; v.hidden = true; }
      const x = mem(t.id), speaking = H().level(t.id) > 0.04 && !t.m.muted && t.kind === 'cam';
      tile.classList.toggle('screen', t.kind === 'screen'); tile.classList.toggle('speaking', speaking); tile.classList.toggle('has-video', !!t.stream);
      $('.vx-face', tile).innerHTML = t.stream ? '' : `<span class="vx-av" style="--c:${esc(x.color || 'var(--peer)')}">${esc(initials(x.name))}</span>`;
      const st = t.kind === 'screen' ? '' : t.m.deaf ? `<i class="off" title="${esc(T('Deafened'))}">${I.headOff}</i>` : t.m.muted ? `<i class="off" title="${esc(T('Muted'))}">${ico('mic-off', 14)}</i>` : '';
      $('.vx-cap', tile).innerHTML = `${st}<span>${esc(t.kind === 'screen' ? T('{name}’s screen', { name: nameOf(t.id) }) : nameOf(t.id) + (t.id === meId() ? ' ' + T('(you)') : ''))}</span>${t.m.hand && t.kind === 'cam' ? `<i title="${esc(T('Hand raised'))}">${ico('hand', 14)}</i>` : ''}`;
      tile.title = t.kind === 'screen' ? '' : nameOf(t.id);
    }
    grid.querySelectorAll('.vx-tile').forEach(n => { if (!keep.has(n.dataset.key)) n.remove(); });
    // under the tiles + the bar
    if (!inCall()) {
      put(under, `<p class="vx-who">${esc(r.length === 1 ? T('{name} is in voice', { name: nameOf(r[0].id) }) : T('{n} people are in voice', { n: r.length }))}</p><button type="button" class="btn primary vx-join" data-vx="join">${esc(T('Join voice'))}</button>`);
      put(bar, ''); return;
    }
    put(under, `<button type="button" class="btn sm" data-vx="invite">${I.addUser}${esc(T('Invite to voice'))}</button>`);
    const me = H().me(), off = me.muted || me.deaf;
    put(bar, `<span class="vx-bl"></span>
      <span class="vx-split"><button type="button" class="vx-b ${off ? 'off' : ''}" data-vx="mute" title="${esc(off ? T('Unmute') : T('Mute'))}" aria-label="${esc(off ? T('Unmute') : T('Mute'))}" aria-pressed="${!!off}">${ico(off ? 'mic-off' : 'mic')}</button><button type="button" class="vx-b vx-car" data-vx="mics" title="${esc(T('Microphone'))}" aria-label="${esc(T('Pick a microphone'))}" aria-haspopup="menu">${I.caret}</button></span>
      <button type="button" class="vx-b ${me.video ? 'on' : ''}" data-vx="cam" title="${esc(me.video ? T('Turn off camera') : T('Turn on camera'))}" aria-pressed="${!!me.video}">${ico('video')}</button>
      <button type="button" class="vx-b ${me.sharing ? 'on' : ''}" data-vx="share" title="${esc(me.sharing ? T('Stop sharing') : T('Share your screen'))}" aria-pressed="${!!me.sharing}">${ico('monitor')}</button>
      <button type="button" class="vx-b ${me.hand ? 'on' : ''}" data-vx="hand" title="${esc(me.hand ? T('Lower hand') : T('Raise hand'))}" aria-pressed="${!!me.hand}">${ico('hand')}</button>
      <button type="button" class="vx-b vx-ccb ${ccOn() ? 'on' : ''}" data-vx="cc" title="${esc(ccOn() ? T('Turn captions off') : T('Turn on captions'))}" aria-pressed="${ccOn()}"><b>CC</b></button>
      <button type="button" class="vx-b" data-vx="more" title="${esc(T('More'))}" aria-label="${esc(T('More'))}" aria-haspopup="menu">${ico('more')}</button>
      <button type="button" class="vx-b vx-leave" data-vx="leave" title="${esc(T('Disconnect'))}" aria-label="${esc(T('Disconnect'))}">${ico('hangup')}</button>
      <span class="vx-br"><button type="button" class="vx-b ghost" data-vx="full" title="${esc(T('Full screen'))}" aria-label="${esc(T('Full screen'))}">${I.full}</button></span>`);
  }
  function renderChat() {
    const side = $('.vx-chat', el), btn = $('[data-vx="chat"]', el), badge = $('.vx-badge', el);
    const show = chatOn && inCall();
    btn.hidden = !inCall(); btn.setAttribute('aria-pressed', String(show)); badge.hidden = !(unread && !show); badge.textContent = unread > 9 ? '9+' : String(unread);
    el.classList.toggle('chat-on', show);
    if (!show) { side.innerHTML = ''; return; }
    unread = 0; badge.hidden = true;
    const name = R() ? R().voiceName() : T('General');
    if (!$('.vx-lines', side)) {
      side.innerHTML = `<header class="vx-ch"><span>${ico('chat', 16)}</span><b class="vx-ch-n"></b><span class="vx-gap"></span><button type="button" class="vx-hb" data-vx="chat-x" title="${esc(T('Close'))}" aria-label="${esc(T('Close chat'))}">${ico('x', 16)}</button></header>
        <ol class="vx-lines"></ol><form class="vx-form" id="vx-form"><input class="input" id="vx-in" maxlength="600" autocomplete="off"></form>`;
    }
    $('.vx-ch-n', side).textContent = name;
    const inp = $('#vx-in', side); inp.placeholder = T('Message {name}', { name }); inp.setAttribute('aria-label', inp.placeholder);
    const list = $('.vx-lines', side), before = list.__h;
    put(list, `${!chat.length ? `<li class="vx-hello"><span class="vx-hello-ic">${ico('chat', 22)}</span><h4>${esc(T('Welcome to {name}!', { name }))}</h4><p>${esc(T('This is the start of the {name} voice chat. Messages here stay with this call.', { name }))}</p></li>` : ''}
        ${chat.map(l => `<li><b style="color:${esc(mem(l.by).color || 'var(--text)')}">${esc(l.name || nameOf(l.by))}</b> <time>${esc(new Date(l.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}</time><p>${esc(l.text)}</p></li>`).join('')}`);
    if (list.__h !== before) list.scrollTop = list.scrollHeight;
  }
  // captions: the last lines, big, over the bottom of the stage; and plainly why when this device can't caption
  function renderCC() {
    const box = $('.vx-cc', el); if (!box) return;
    const on = ccOn() && inCall(); box.hidden = !on; if (!on) { put(box, ''); return; }
    const lines = CAP().lines().slice(-2), mine = CAP().mine ? CAP().mine() : '', me = (C.state().me || {});
    const shown = lines.map(l => ({ name: l.name, text: l.text }));
    if (mine) shown.push({ name: me.name || T('You'), text: mine, interim: true });
    const sp = SP(), cant = !sp || !sp.supported() ? (sp ? sp.HINT : '') : sp.problem && sp.problem() === 'service' ? sp.HINT_SERVICE : '';
    const st = CAP().state(), paused = !st.sharing.includes(me.id);
    put(box, `<div class="vx-cc-lines">${shown.slice(-2).map(l => `<p class="${l.interim ? 'interim' : ''}"><b>${esc(l.name)}</b> ${esc(l.text)}</p>`).join('') || `<p class="vx-cc-wait">${esc(T('Captions show here as people talk.'))}</p>`}</div>
      <div class="vx-cc-foot">${cant ? `<span class="vx-cc-warn">${esc(cant)}</span>` : `<button type="button" class="linkish" data-vx="cc-mine">${esc(paused ? T('Caption my voice') : T('Pause mine'))}</button>`}<button type="button" class="linkish" data-vx="cc-end">${esc(T('End and write notes'))}</button></div>`);
  }
  function render() {
    if (!open || !el) return;
    const name = R() ? R().voiceName() : T('General');
    $('.vx-name', el).textContent = name;
    $('.vx-time', el).textContent = roster().length && R() ? R().elapsed() : '';
    renderStage(); renderCC(); renderChat();
  }

  // ---------- actions ----------
  function onSubmit(e) {
    if (e.target.id !== 'vx-form') return; e.preventDefault();
    const inp = $('#vx-in', el), t = inp.value.trim(); if (!t) return;
    C.send({ type: 'call-chat', text: t }); inp.value = '';
  }
  async function onClick(e) {
    const b = e.target.closest('[data-vx]'); if (!b) { if (!e.target.closest('.vx-pop')) closePop(); return; }
    const k = b.dataset.vx, h = H();
    if (k === 'join') return h && h.join().then(() => { C.send({ type: 'call-sync' }); render(); });
    if (k === 'leave') return h.leave();
    if (k === 'mute') return h.toggleMute();
    if (k === 'cam') return h.toggleCamera();
    if (k === 'hand') return h.toggleHand();
    if (k === 'share') return h.me().sharing ? h.stopShare() : sharePicker();
    if (k === 'cc') { if (CAP()) CAP().toggle(!ccOn()); return; }
    if (k === 'cc-mine') { const st = CAP().state(); CAP().pause(st.sharing.includes(meId())); return; }
    if (k === 'cc-end') { C.send({ type: 'meeting-end' }); return toast(T('Writing meeting notes. They show up in Files.')); }
    if (k === 'invite') return window.TribeApp && window.TribeApp.openInvite && window.TribeApp.openInvite();
    if (k === 'chat') { chatOn = !chatOn; return render(); }
    if (k === 'chat-x') { chatOn = false; return render(); }
    if (k === 'full') { if (document.fullscreenElement) document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen().catch(() => {}); return; }
    if (k === 'mics') return micMenu(b);
    if (k === 'more') return moreMenu(b);
    if (k === 'pick-mic') { h.setDevice('mic', b.dataset.id); closePop(); return toast(T('Microphone changed')); }
    if (k === 'stage') { closePop(); return window.TribeCall && window.TribeCall.open(); }
    if (k === 'ptt') { h.setPtt(!h.me().ptt); closePop(); return render(); }
    if (k === 'deaf') { h.toggleDeaf(); closePop(); return; }
  }
  function pop(anchor, html) {
    const p = $('.vx-pop', el); p.innerHTML = html; p.hidden = false;
    const r = anchor.getBoundingClientRect(), box = el.getBoundingClientRect();
    p.style.left = Math.max(8, Math.min(box.width - p.offsetWidth - 8, r.left - box.left)) + 'px';
    p.style.top = Math.max(8, r.top - box.top - p.offsetHeight - 8) + 'px';
    const f = p.querySelector('button'); if (f) f.focus();
  }
  function closePop() { const p = el && $('.vx-pop', el); if (p) p.hidden = true; }
  async function micMenu(b) {
    const d = await H().devices(), cur = (() => { try { return JSON.parse(localStorage.getItem('tribecode.call.mic') || '""'); } catch { return ''; } })();
    const list = d.mic.length ? d.mic.map((m, i) => `<button type="button" role="menuitemradio" aria-checked="${(m.deviceId === cur) || (!cur && i === 0)}" data-vx="pick-mic" data-id="${esc(m.deviceId)}">${esc(m.label || T('Microphone {n}', { n: i + 1 }))}</button>`).join('') : `<p class="vx-pop-n">${esc(T('No microphone found.'))}</p>`;
    pop(b, `<div class="menu-label">${esc(T('Microphone'))}</div>${list}`);
  }
  function moreMenu(b) {
    const me = H().me();
    pop(b, `<button type="button" role="menuitem" data-vx="stage">${ico('expand', 16)}${esc(T('Open the full call view'))}</button>
      <button type="button" role="menuitem" data-vx="deaf">${I.headOff}${esc(me.deaf ? T('Undeafen') : T('Deafen'))}</button>
      <button type="button" role="menuitemcheckbox" aria-checked="${!!me.ptt}" data-vx="ptt">${ico('mic', 16)}${esc(T('Push to talk (hold Space)'))}</button>`);
  }

  // ---------- the share picker ----------
  function sharePicker() {
    const h = H(); if (!h || !h.inCall()) return;
    if (!h.canShare()) return h.share();   // phones: huddle.js explains in its own sheet
    const old = $('#vx-share'); if (old) old.remove();
    const q = (() => { try { return JSON.parse(localStorage.getItem('tribecode.call.shareQuality') || '"smooth"'); } catch { return 'smooth'; } })();
    const w = document.createElement('div'); w.id = 'vx-share'; w.className = 'vx-share-scrim';
    w.innerHTML = `<div class="vx-share" role="dialog" aria-modal="true" aria-labelledby="vx-share-t">
      <header><h3 id="vx-share-t">${esc(T('Share your screen'))}</h3><button type="button" class="vx-hb" data-sh="x" aria-label="${esc(T('Close'))}">${ico('x', 16)}</button></header>
      <div class="vx-sh-tabs" role="radiogroup" aria-label="${esc(T('What to share'))}">
        ${[['window', I.window, 'A window', 'One app, like your editor or a game'], ['monitor', ico('monitor', 22), 'Your whole screen', 'Everything on one display'], ['browser', I.tab, 'A browser tab', 'One tab, with its sound']].map(([k, ic, t, s], i) =>
          `<button type="button" role="radio" class="vx-sh-opt" data-surface="${k}" aria-checked="${i === 0}"><span class="vx-sh-ic">${ic}</span><b>${esc(T(t))}</b><small>${esc(T(s))}</small></button>`).join('')}
      </div>
      <div class="vx-sh-q"><span class="vx-sh-l">${esc(T('Quality'))}</span><span class="seg" role="radiogroup" aria-label="${esc(T('Quality'))}">
        ${[['smooth', 'Smooth', '720p · 30 fps'], ['sharp', 'Sharp', '1080p · 30 fps'], ['text', 'Text', '1080p · 5 fps']].map(([k, t, s]) => `<button type="button" role="radio" data-q="${k}" aria-checked="${k === q}" title="${esc(s)}"><b>${esc(T(t))}</b><small>${esc(s)}</small></button>`).join('')}
      </span></div>
      <label class="vx-sh-a"><input type="checkbox" id="vx-sh-audio"> ${esc(T('Share sound too'))}</label>
      <p class="vx-sh-n">${esc(T('Next, your computer asks which one. Only what you pick is shared.'))}</p>
      <footer><button type="button" class="btn" data-sh="x">${esc(T('Cancel'))}</button><button type="button" class="btn primary" data-sh="go">${esc(T('Share'))}</button></footer>
    </div>`;
    document.body.appendChild(w);
    const pick = (sel, attr) => w.querySelectorAll(sel).forEach(n => n.addEventListener('click', () => { w.querySelectorAll(sel).forEach(m => m.setAttribute('aria-checked', String(m === n))); }));
    pick('.vx-sh-opt'); pick('[data-q]');
    const shut = () => { w.remove(); document.removeEventListener('keydown', esck); };
    const esck = e => { if (e.key === 'Escape') shut(); };
    document.addEventListener('keydown', esck);
    w.addEventListener('click', e => {
      if (e.target === w || e.target.closest('[data-sh="x"]')) return shut();
      if (e.target.closest('[data-sh="go"]')) {
        const surface = (w.querySelector('.vx-sh-opt[aria-checked="true"]') || {}).dataset.surface, quality = (w.querySelector('[data-q][aria-checked="true"]') || {}).dataset.q;
        const audio = w.querySelector('#vx-sh-audio').checked; shut(); h.share({ surface, quality, audio });
      }
    });
    const f = w.querySelector('.vx-sh-opt'); if (f) f.focus();
  }

  // ---------- wiring ----------
  C.on('ws', m => {
    if (m.type === 'call-chat') { chat = [...chat, m].slice(-200); if (open && !chatOn && m.by !== meId()) unread++; if (open) renderChat(); }
    if (m.type === 'call-state') { if (m.id !== lastCall) { lastCall = m.id; chat = []; } if (m.id && Array.isArray(m.chat)) chat = m.chat.slice(-200); if (open) render(); }
  });
  document.addEventListener('tribe:call', ev => { const n = ev.detail && ev.detail.name; if (n === 'leave') { chat = []; unread = 0; } if (open) render(); });
  C.on('huddle', () => setTimeout(render, 0));
  document.addEventListener('tribe:notes', () => { if (open) { renderCC(); renderStage(); } });
  document.addEventListener('tribe:speech', () => { if (open) renderCC(); });
  // turning on your camera or a share shows it at once (the voice channel page, or the full call view for a private call)
  document.addEventListener('tribe:call', ev => {
    const d = ev.detail || {}; if (d.name !== 'video' || d.id !== meId() || !H()) return;
    const me = H().me(); if (!me.video && !me.sharing) return;
    if (dmCall()) { if (window.TribeCall && !window.TribeCall.isOpen()) window.TribeCall.open(); return; }
    if (!open && !(window.TribeCall && window.TribeCall.isOpen())) window.TribeVoiceRoom.open();
  });
  setInterval(() => { if (open && roster().length) { const t = $('.vx-time', el); if (t && R()) t.textContent = R().elapsed(); el.querySelectorAll('.vx-tile').forEach(n => { const id = n.dataset.key.split(':')[0], r = roster().find(x => x.id === id); n.classList.toggle('speaking', !!r && !r.muted && !n.classList.contains('screen') && H().level(id) > 0.04); }); } }, 400);
  // leaving for anywhere else closes the page
  document.addEventListener('click', e => {
    if (!open || !e.target.closest) return;
    if (e.target.closest('[data-stream], [data-nav], [data-pnav], .pj-circle, #rail-logo')) close();
  }, true);
  new MutationObserver(() => { if (open && document.body.dataset.view !== 'chat') close(); }).observe(document.body, { attributes: true, attributeFilter: ['data-view'] });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && open && !$('#vx-share')) { const p = el && $('.vx-pop', el); if (p && !p.hidden) closePop(); } });

  // ---------- Settings › Tribe & admin › Calls between homes (the Cloudflare relay, server/calls.js) ----------
  function relaySection() {
    if (!window.TribeSettings || !window.TribeSettings.addSection) return;
    window.TribeSettings.addSection('admin', { id: 'callrelay', title: T('Calls between homes'), async render(box) {
      let cfg = {}; try { cfg = await C.api('/calls/config'); } catch { box.innerHTML = `<p class="set-note">${esc(T('Connect to your tribe to set this up.'))}</p>`; return; }
      const cf = cfg.cloudflare || null, on = !!(cf && cf.keyId && cf.token);
      box.innerHTML = `<p class="set-note">${esc(T('Friends on different home networks often can\u2019t reach each other in a call without a relay. Cloudflare\u2019s is free up to 1,000 GB a month. In the Cloudflare dashboard: Realtime › TURN Server › Create, then copy the two values here. The token stays on this computer.'))}</p>
        <div class="vx-relay"><label>${esc(T('Turn Token ID'))}<input class="input" id="vx-cf-key" autocomplete="off" spellcheck="false" value="${esc(cf ? cf.keyId : '')}"></label>
        <label>${esc(T('API Token'))}<input class="input" id="vx-cf-tok" type="password" autocomplete="off" placeholder="${esc(on ? T('Saved. Paste a new one to replace it.') : '')}"></label></div>
        <div class="vx-relay-acts"><button type="button" class="btn primary sm" id="vx-cf-save">${esc(T('Save and test'))}</button>${cf ? `<button type="button" class="btn ghost sm" id="vx-cf-del">${esc(T('Remove'))}</button>` : ''}<span class="vx-relay-st" id="vx-cf-st" role="status">${on ? esc(T('Relay on')) : esc(T('No relay yet'))}</span></div>`;
      const st = box.querySelector('#vx-cf-st');
      box.querySelector('#vx-cf-save').onclick = async () => {
        const keyId = box.querySelector('#vx-cf-key').value.trim(), token = box.querySelector('#vx-cf-tok').value.trim();
        st.textContent = T('Testing…');
        try {
          await C.api('/calls/config', { method: 'PUT', body: { cloudflare: { keyId, ...(token ? { token } : {}) } } });
          const r = await C.api('/calls/relay-test', { method: 'POST', body: {} });
          st.textContent = r.ok ? T('Relay on. Calls between homes can connect now.') : r.error; st.dataset.ok = r.ok ? '1' : '0';
          box.querySelector('#vx-cf-tok').value = '';
        } catch (e) { st.textContent = e.message; st.dataset.ok = '0'; }
      };
      const del = box.querySelector('#vx-cf-del');
      if (del) del.onclick = async () => { try { await C.api('/calls/config', { method: 'PUT', body: { cloudflare: null } }); relaySection(); st.textContent = T('Relay removed'); box.querySelector('#vx-cf-key').value = ''; del.remove(); } catch (e) { st.textContent = e.message; } };
    } });
  }
  if (document.readyState === 'complete') relaySection(); else addEventListener('load', relaySection);

  window.TribeVoiceRoom = { open: o => { if (window.TribeApp && window.TribeApp.view && window.TribeApp.view() !== 'chat') window.TribeApp.show('chat'); openRoom(o); }, close, isOpen: () => open, sharePicker, toggleChat: on => { chatOn = on == null ? !chatOn : !!on; render(); } };
})();
