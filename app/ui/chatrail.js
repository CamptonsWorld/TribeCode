// Tribe chat (docs/TRIBE-CHAT.md, wave 1): the conversation tree in the sidebar under Messages, voice channels, the
// voice bar above the user bar, and mute / deafen in the user bar.
//
// The tree: Text channels (+ New channel, hover: Invite, Settings), Voice channels (one per project in wave 1: the
// tribe's call, named General; click joins, who is in it shows under it with mute / deafen and a live timer), then
// Direct messages. shell.js asks draw(box) for #nest-streams; the "# general ▾" switcher stays for phones.
// The voice bar: "Voice connected · General / <tribe>", Disconnect, then Camera, Share your screen, Open the call.
// Mute and deafen sit in the user bar and work before a call too (the choice is kept and applied when you join).
// Media and signalling stay in huddle.js; the voice channel page (stage, chat beside it, share picker) is voiceroom.js.
//   window.TribeChatRail = { draw(box), refresh(), voiceName(), elapsed() }
(function () {
  'use strict';
  const C = window.TribeClient; if (!C) return;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = (s, v) => { let t = window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) || s : s; if (v) for (const k in v) t = t.split('{' + k + '}').join(v[k]); return t; };
  const ico = (n, sz = 16) => (window.TribeIcons ? window.TribeIcons.svg(n, sz) : '');
  const H = () => window.TribeHuddle;
  const phone = () => matchMedia('(max-width: 820px)').matches;
  const meId = () => (C.state().me || {}).id;
  const mem = id => (C.state().members || []).find(m => m.id === id) || {};
  const initials = n => String(n || '?').trim().split(/\s+/).map(w => [...w][0]).slice(0, 2).join('').toUpperCase();
  const LS = 'tribecode.chatrail.';
  const lsGet = k => { try { return localStorage.getItem(LS + k); } catch { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(LS + k, v); } catch {} };
  const VOICE = 'General';   // wave 1: the project's one voice channel is the tribe's call
  const tribeName = () => { const t = C.state().tribe; return (t && (t.name || t)) || 'Tribe'; };

  // ---------- small icons this file needs that icons.js doesn't have ----------
  const SVG = p => `<svg class="i" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const I = {
    speaker: SVG('<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9.5a3.5 3.5 0 0 1 0 5M18 7a7 7 0 0 1 0 10"/>'),
    head: SVG('<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3.5" y="14" width="4" height="6" rx="1.5"/><rect x="16.5" y="14" width="4" height="6" rx="1.5"/>'),
    headOff: SVG('<path d="M4 15v-3a8 8 0 0 1 12.7-6.5M20 12v3"/><rect x="3.5" y="14" width="4" height="6" rx="1.5"/><rect x="16.5" y="14" width="4" height="6" rx="1.5"/><path d="M3 3l18 18"/>'),
    signal: SVG('<path d="M5 19v-3M10 19v-7M15 19v-11M20 19V4"/>'),
    addUser: SVG('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.8 3.1-6 6.5-6s5.9 2.2 6.5 6M18 8v6M15 11h6"/>'),
    caret: SVG('<path d="M7 10l5 5 5-5"/>'),
  };

  // ---------- state ----------
  let tick = null;
  const roster = () => (H() ? H().roster() : (C.state().huddle || []));
  const inCall = () => !!(H() && H().inCall());
  const dmCall = () => !!(H() && H().dm && H().dm());
  // the earliest join time in the call: the channel's timer (like "0:04" beside the voice channel)
  function elapsed() {
    const r = roster(); if (!r.length) return '';
    const t0 = Math.min(...r.map(m => Date.parse(m.joined) || Date.now()));
    const s = Math.max(0, Math.floor((Date.now() - t0) / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = String(s % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
  }
  // before a call: what you picked is kept and applied when you join
  const pre = { muted: lsGet('muted') === '1', deaf: lsGet('deaf') === '1' };
  const meState = () => (inCall() ? H().me() : pre);

  // ---------- the tree ----------
  const collapsed = k => lsGet('c.' + k) === '1';
  function secHead(k, label, add) {
    const c = collapsed(k);
    return `<div class="crl-sec" data-crl-sec="${k}"><button type="button" class="crl-h" data-crl-toggle="${k}" aria-expanded="${!c}">${esc(T(label))}<span class="crl-chev">${I.caret}</span></button>${add ? `<button type="button" class="crl-add" data-crl-add="${k}" title="${esc(T(add))}" aria-label="${esc(T(add))}">${ico('plus', 14)}</button>` : ''}</div>`;
  }
  function draw(box) {
    if (!box) return;
    const me = meId(), view = window.TribeDM && window.TribeDM.current ? window.TribeDM.current() : 'general', inChat = document.body.dataset.view === 'chat' && !document.body.classList.contains('voice-room-open');
    const chans = window.TribeChannels ? (window.TribeChan2 ? window.TribeChan2.ordered() : window.TribeChannels.list()).filter(c => !c.main && !c.archived) : [];
    const canManage = window.TribeChannels && window.TribeChannels.canManage && window.TribeChannels.canManage();
    const unread = window.TribeDM && window.TribeDM.unread ? window.TribeDM.unread() : {};
    const row = (key, icon, name, on, extra = '', cls = '') => `<div class="crl-row ${on ? 'on' : ''} ${cls}" data-stream="${esc(key)}" role="button" tabindex="0" aria-current="${on}"><span class="crl-ic">${icon}</span><span class="crl-n">${esc(name)}</span>${extra}</div>`;
    const hoverActs = id => `<span class="crl-acts"><button type="button" class="crl-act" data-crl-invite title="${esc(T('Invite'))}" aria-label="${esc(T('Invite'))}">${I.addUser}</button><button type="button" class="crl-act" data-crl-set="${esc(id)}" title="${esc(T('Channel settings'))}" aria-label="${esc(T('Channel settings'))}">${ico('gear', 14)}</button></span>`;
    const dot = id => (unread[id] ? '<i class="crl-dot" aria-label="New messages"></i>' : '');
    let html = secHead('text', 'Text channels', canManage ? 'New channel' : '');
    if (!collapsed('text')) {
      html += row('general', '#', 'general', inChat && view === 'general', dot('general') + hoverActs('general'));
      html += chans.map(c => row('ch:' + c.id, c.emoji ? esc(c.emoji) : '#', c.name, inChat && view === c.id, dot(c.id) + hoverActs(c.id))).join('');
      html += row('agents', '#', 'agents', false);
    }
    // voice
    const r = roster(), live = r.length > 0 && !dmCall(), here = inCall() && !dmCall(), roomOpen = document.body.classList.contains('voice-room-open');
    html += secHead('voice', 'Voice channels');
    if (!collapsed('voice')) {
      html += `<div class="crl-row crl-voice ${live ? 'live' : ''} ${roomOpen ? 'on' : ''}" data-crl-voice role="button" tabindex="0" title="${esc(here ? T('Open the voice channel') : T('Join voice'))}"><span class="crl-ic">${I.speaker}</span><span class="crl-n">${esc(T(VOICE))}</span>${live ? `<span class="crl-time" data-crl-time>${esc(elapsed())}</span>` : ''}</div>`;
      if (live) {
        html += `<div class="crl-vlist" role="list" aria-label="${esc(T('In voice'))}">` + r.map(m => {
          const x = mem(m.id), name = x.name || T('someone');
          const icons = `${m.sharing ? `<i class="crl-live">${esc(T('Live'))}</i>` : ''}${m.video ? `<i title="${esc(T('Camera on'))}">${ico('video', 13)}</i>` : ''}${m.deaf ? `<i class="off" title="${esc(T('Deafened'))}">${I.headOff}</i>` : m.muted ? `<i class="off" title="${esc(T('Muted'))}">${ico('mic-off', 13)}</i>` : ''}`;
          const speaking = H() && H().level(m.id) > 0.04 && !m.muted;
          return `<div class="crl-vm ${speaking ? 'speaking' : ''}" role="listitem" data-crl-vm="${esc(m.id)}"><span class="crl-av" style="--c:${esc(x.color || 'var(--peer)')}">${esc(initials(name))}</span><span class="crl-n">${esc(name)}${m.id === me ? ` <small>${esc(T('(you)'))}</small>` : ''}</span><span class="crl-vi">${icons}</span></div>`;
        }).join('') + '</div>';
        if (here) html += `<div class="crl-row crl-sub" data-crl-invite role="button" tabindex="0"><span class="crl-ic">${I.addUser}</span><span class="crl-n">${esc(T('Invite to voice'))}</span></div>`;
      }
    }
    // direct messages
    const ms = (C.state().members || []).filter(m => m.id !== me && (m.role !== 'agent' || m.owner === me)).sort((a, b) => (b.online - a.online) || a.name.localeCompare(b.name)).slice(0, 12);
    if (ms.length) {
      html += secHead('dm', 'Direct messages');
      if (!collapsed('dm')) html += ms.map(m => { const isOn = inChat && view !== 'general' && String(view).includes(m.id); return row('dm:' + m.id, `<span class="dm-dot ${m.online ? 'on' : ''}" style="--mc:${esc(m.role === 'agent' ? 'var(--accent-2)' : m.color)}"></span>`, m.name, isOn, dot(view)); }).join('');
    }
    box.innerHTML = html;
    box.classList.add('crl-tree');
    startTick();
  }

  function refresh() {
    const box = $('#nest-streams'); if (box && box.classList.contains('open')) draw(box);
    voiceBar(); userbarBtns();
  }
  // the timer ticks only while a voice channel is live and on screen
  function startTick() {
    const live = roster().length > 0;
    if (live && !tick) tick = setInterval(() => { const t = elapsed(); document.querySelectorAll('[data-crl-time]').forEach(el => { el.textContent = t; }); }, 1000);
    if (!live && tick) { clearInterval(tick); tick = null; }
  }

  // ---------- the voice bar (above the user bar while you're in voice) ----------
  function voiceBar() {
    let bar = $('#voice-bar');
    const on = inCall() && !phone();
    document.body.classList.toggle('in-voice', on);
    if (!on) { if (bar) bar.remove(); return; }
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'voice-bar'; bar.className = 'voice-bar'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', T('Voice connected'));
      document.body.appendChild(bar);
      bar.addEventListener('click', e => {
        const b = e.target.closest('[data-vb]'); if (!b) return;
        const k = b.dataset.vb, h = H();
        if (k === 'leave') h.leave();
        else if (k === 'cam') h.toggleCamera();
        else if (k === 'share') { if (h.me().sharing) h.stopShare(); else if (window.TribeVoiceRoom) window.TribeVoiceRoom.sharePicker(); else h.share(); }
        else if (k === 'stage' || k === 'where') { if (window.TribeVoiceRoom && !dmCall()) window.TribeVoiceRoom.open(); else if (window.TribeCall) window.TribeCall.open(); }
      });
    }
    const ub = $('#userbar'); if (ub) { bar.style.width = ub.style.width || (ub.offsetWidth + 'px'); bar.style.bottom = (ub.offsetHeight || 56) + 'px'; }
    const me = H().me(), where = dmCall() ? T('Private call') : `${T(VOICE)} / ${tribeName()}`;
    bar.innerHTML = `<div class="vb-top"><span class="vb-sig">${I.signal}</span><button type="button" class="vb-t" data-vb="where" title="${esc(T('Open the voice channel'))}"><b>${esc(T('Voice connected'))}</b><small>${esc(where)}</small></button>
      <button type="button" class="vb-b vb-leave" data-vb="leave" title="${esc(T('Disconnect'))}" aria-label="${esc(T('Disconnect'))}">${ico('hangup', 18)}</button></div>
      <div class="vb-acts" role="toolbar" aria-label="${esc(T('Voice'))}">
        <button type="button" class="vb-b ${me.video ? 'on' : ''}" data-vb="cam" title="${esc(me.video ? T('Turn off camera') : T('Turn on camera'))}" aria-pressed="${!!me.video}">${ico('video', 18)}</button>
        <button type="button" class="vb-b ${me.sharing ? 'on' : ''}" data-vb="share" title="${esc(me.sharing ? T('Stop sharing') : T('Share your screen'))}" aria-pressed="${!!me.sharing}">${ico('monitor', 18)}</button>
        <button type="button" class="vb-b" data-vb="stage" title="${esc(T('Open the call'))}">${ico('expand', 18)}</button>
      </div>`;
  }

  // ---------- user bar: Friends, mute and deafen (bottom left) ----------
  function userbarBtns() {
    const acts = $('#ub-acts'); if (!acts || phone()) return;
    let mb = $('#ub-mute'), db = $('#ub-deaf');
    if (!mb) {
      mb = document.createElement('button'); mb.id = 'ub-mute'; mb.type = 'button'; mb.className = 'nf-bell ub-tog';
      db = document.createElement('button'); db.id = 'ub-deaf'; db.type = 'button'; db.className = 'nf-bell ub-tog';
      acts.prepend(mb, db);
      mb.onclick = () => { if (inCall()) H().toggleMute(); else { if (pre.deaf) { pre.deaf = false; pre.muted = false; } else pre.muted = !pre.muted; save(); } refresh(); };
      db.onclick = () => { if (inCall()) H().toggleDeaf(); else { pre.deaf = !pre.deaf; save(); } refresh(); };
    }
    const s = meState(), off = !!(s.muted || s.deaf);
    mb.innerHTML = ico(off ? 'mic-off' : 'mic', 20); mb.classList.toggle('off', off); mb.setAttribute('aria-pressed', String(off));
    mb.title = off ? T('Unmute') : T('Mute'); mb.setAttribute('aria-label', mb.title);
    db.innerHTML = s.deaf ? I.headOff : I.head; db.classList.toggle('off', !!s.deaf); db.setAttribute('aria-pressed', String(!!s.deaf));
    db.title = s.deaf ? T('Undeafen') : T('Deafen'); db.setAttribute('aria-label', db.title);
  }
  function save() { lsSet('muted', pre.muted ? '1' : '0'); lsSet('deaf', pre.deaf ? '1' : '0'); }

  // ---------- clicks in the tree ----------
  document.addEventListener('click', e => {
    if (!e.target.closest) return;
    const tg = e.target.closest('[data-crl-toggle]');
    if (tg) { const k = tg.dataset.crlToggle; lsSet('c.' + k, collapsed(k) ? '0' : '1'); return refresh(); }
    const add = e.target.closest('[data-crl-add]');
    if (add) { if (add.dataset.crlAdd === 'text' && window.TribeChannels) window.TribeChannels.create(); return; }
    const set = e.target.closest('[data-crl-set]');
    if (set) { e.stopPropagation(); e.preventDefault(); if (window.TribeChannels) window.TribeChannels.menu(set.dataset.crlSet, set); return; }
    const inv = e.target.closest('[data-crl-invite]');
    if (inv) { e.stopPropagation(); e.preventDefault(); if (window.TribeApp && window.TribeApp.openInvite) window.TribeApp.openInvite(); return; }
    const v = e.target.closest('[data-crl-voice]');
    if (v) { if (window.TribeVoiceRoom) window.TribeVoiceRoom.open({ join: !inCall() }); else if (H()) H().join(); return; }
  }, true);
  // keyboard: Enter / Space on a row acts like a click
  document.addEventListener('keydown', e => {
    if ((e.key !== 'Enter' && e.key !== ' ') || !e.target.closest) return;
    const r = e.target.closest('.crl-tree [role="button"]'); if (!r || e.target !== r) return;
    e.preventDefault(); r.click();
  });

  // ---------- wiring ----------
  document.addEventListener('tribe:call', ev => {
    const n = ev.detail && ev.detail.name;
    if (n === 'join' && H()) {   // what you picked before joining
      if (pre.deaf) H().toggleDeaf(); else if (pre.muted && !H().me().muted) H().toggleMute();
    }
    if (n === 'leave' && H()) { /* keep the choice for next time */ }
    if (n === 'state' && inCall()) { const m = H().me(); pre.muted = !!m.muted; pre.deaf = !!m.deaf; save(); }
    refresh();
  });
  C.on('huddle', () => setTimeout(refresh, 0));
  C.on('presence', () => setTimeout(refresh, 0));
  C.on('hello', () => setTimeout(refresh, 50));
  document.addEventListener('tribe-channels', () => refresh());
  addEventListener('load', () => setTimeout(refresh, 50));
  addEventListener('resize', () => voiceBar());
  document.body.classList.add('has-chatrail');

  window.TribeChatRail = { draw, refresh, voiceName: () => T(VOICE), elapsed, tribeName };
})();
