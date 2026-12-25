// The Messages window (docs/DM-WINDOW-PLAN.md, docs/DESIGN-PHILOSOPHY.md): friends, direct messages, calls and your
// agent in one window. It opens from the People button, which lives in the bottom-left strip on desktop
// (userbar.js) and in the top bar on phones.
//
//   Chats     your agent first, then conversations by latest message, then everyone else you can message.
//   Friends   your Tribe ID (copy, QR, save a backup, restore, link GitHub by a signed gist), add a friend by ID, starred friends, IDs saved on this device.
//   Thread    the same messages as the chat's DM (drawn by chatx.js, sealed by e2ee.js, signed by tribeid.js), a
//             composer, and Call · Video · Share screen · Call notes · Open in the full chat in the header.
//   Helper    its thread has Brain: the tribe's AI, My ChatGPT / My Claude (copy one prompt, paste the answer back:
//             no key, no sign-in), or your own key kept on this device. Uses /api/pets and TribeSession's prompt.
//
// Desktop: a centred window on a flat scrim, growing from the button. Phones: a full-screen sheet, list then thread.
//   window.TribeMessages = { open({ with, tab }), close(), toggle(), isOpen(), showing(channel) }
(function () {
  'use strict';
  const C = window.TribeClient; if (!C) return;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ico = (n, s = 18) => (window.TribeIcons ? window.TribeIcons.svg(n, s, 'mw-i') : '');
  const STAR = on => `<svg class="mw-i" width="18" height="18" viewBox="0 0 24 24" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>`;
  const BACK = '<svg class="mw-i" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>';
  const SCREEN = '<svg class="mw-i" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4M12 13V8m-2.5 2L12 7.5 14.5 10"/></svg>';
  const PHONE = '<svg class="mw-i" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>';
  const CC = '<svg class="mw-i" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M7 11h4M13 11h4M7 15h7"/></svg>';
  const toast = (m, k) => window.TribeApp && window.TribeApp.toast && window.TribeApp.toast(m, k);
  const phone = () => matchMedia('(max-width: 820px)').matches;
  const X = () => window.TribeChatX, E = () => window.TribeE2E, ID = () => window.TribeID, DM = () => window.TribeDM;
  const st = () => C.state() || {}, me = () => st().me || {}, meId = () => me().id || '';
  const members = () => (st().members || []).filter(m => !m.removed && (!m.guestUntil || Date.parse(m.guestUntil) > Date.now()));
  const member = id => members().find(m => m.id === id) || null;
  const chanWith = id => 'dm-' + [meId(), id].sort().join('-');
  const isAI = m => !!m && m.role === 'agent';
  const myHelpers = () => members().filter(m => isAI(m) && m.owner === meId() && !m.office);
  const myPet = () => myHelpers().find(m => m.pet) || null;
  const first = n => String(n || '').trim().split(/\s+/)[0] || '';
  const initials = n => (String(n || '?').trim().split(/\s+/).map(w => [...w][0]).slice(0, 2).join('') || '?').toUpperCase();
  const face = (m, cls = '') => (window.TribeProfiles && window.TribeProfiles.avatar ? window.TribeProfiles.avatar(m, 'mw-av ' + cls) : `<span class="pf-av mw-av ${cls}" style="background:${esc(m.color || 'var(--peer)')}">${esc(initials(m.name))}</span>`);
  const LS = 'tribecode.msgwin.v1';
  const prefs = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch { return {}; } };
  const setPref = (k, v) => { const p = prefs(); p[k] = v; try { localStorage.setItem(LS, JSON.stringify(p)); } catch {} };

  let el = null, isOpen = false, tab = 'chats', q = '', cur = null, convos = [], friends = new Set(), loadedFor = '', pending = new Map(), sheet = null, opener = null;

  // ---------- the frame ----------
  function build() {
    if (el) return el;
    const w = document.createElement('div'); w.id = 'mw'; w.className = 'mw'; w.hidden = true;
    w.innerHTML = `<div class="mw-scrim" data-mw="close"></div>
      <section class="mw-win" role="dialog" aria-modal="true" aria-label="Messages" tabindex="-1">
        <aside class="mw-side">
          <header class="mw-sh"><h2>Messages</h2><button type="button" class="mw-ib" data-mw="close" aria-label="Close" title="Close">${ico('x')}</button></header>
          <div class="mw-search"><span class="mw-si" aria-hidden="true">${ico('search', 15)}</span><input class="input" id="mw-q" type="search" placeholder="Search people" aria-label="Search people" autocomplete="off"></div>
          <div class="mw-tabs" role="tablist"><button type="button" role="tab" data-tab="chats">Chats</button><button type="button" role="tab" data-tab="friends">Friends</button></div>
          <div class="mw-list" id="mw-list"></div>
        </aside>
        <div class="mw-main" id="mw-main"></div>
      </section>`;
    document.body.appendChild(w); el = w;
    w.addEventListener('click', onClick);
    $('#mw-q', w).addEventListener('input', e => { q = e.target.value; drawList(); });
    w.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.stopPropagation(); if (sheet) return closeSheet(); if (phone() && cur) return backToList(); close(); }
      if (e.key === 'Tab') { const f = [...w.querySelectorAll('button, input, textarea, a[href], [tabindex="0"]')].filter(x => x.offsetParent !== null && !x.disabled); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
    });
    return w;
  }

  // ---------- data ----------
  async function load() {
    if (!C.connected || !C.connected()) return;
    const jobs = [C.api('/dms').then(r => { convos = r.conversations || []; }).catch(() => {}), C.api('/friends').then(r => { friends = new Set(r.friends || []); }).catch(() => {})];
    if (ID()) jobs.push(ID().refresh());
    await Promise.all(jobs); loadedFor = C.base() + meId();
    if (isOpen) { drawList(); if (cur) drawHead(); }
  }
  const convoOf = id => convos.find(c => c.with === id) || null;
  const unreadOf = id => { const u = (DM() && DM().unread()) || {}; return u[chanWith(id)] || 0; };
  function preview(c) {
    if (!c || !c.last) return '';
    const m = c.last, mine = m.by === meId();
    const t = m.enc ? 'Private message' : m.media ? (m.media.kind === 'voice' ? 'Voice note' : m.media.kind === 'image' ? 'Picture' : 'File') : Array.isArray(m.images) && m.images.length ? 'Pictures' : String(m.text || '').replace(/\s+/g, ' ');
    return (mine ? 'You: ' : '') + t.slice(0, 80);
  }
  function when(iso) {
    const d = new Date(iso), now = new Date(); if (isNaN(d)) return '';
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (now - d < 6 * 864e5) return d.toLocaleDateString([], { weekday: 'short' });
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }
  const statusLine = m => (isAI(m) ? (m.pet ? 'Your agent' : 'Your AI') : m.online ? 'Online' : 'Offline');
  const canDm = m => !!m && m.id !== meId() && (!isAI(m) || m.owner === meId());

  // ---------- the list ----------
  const sec = (label, body, n) => `<section class="mw-sec"><div class="mw-eb"><span class="eyebrow">${esc(label)}</span>${n != null ? `<span class="mw-n">${esc(n)}</span>` : ''}</div>${body}</section>`;
  function row(m, o = {}) {
    const c = convoOf(m.id), n = unreadOf(m.id), sub = o.sub != null ? o.sub : (c ? preview(c) : statusLine(m));
    return `<button type="button" class="mw-row${cur === m.id ? ' on' : ''}" data-open="${esc(m.id)}">
      <span class="mw-face">${face(m)}${isAI(m) ? '' : `<i class="mw-dot${m.online ? ' on' : ''}" aria-hidden="true"></i>`}</span>
      <span class="mw-t"><b>${esc(m.name)}${isAI(m) ? `<span class="mw-ai">AI</span>` : ''}</b><small>${esc(sub)}</small></span>
      ${c && !o.noTime ? `<time class="mw-when">${esc(when(c.last.at))}</time>` : ''}${n ? `<span class="mw-badge" aria-label="${n} new">${n > 99 ? '99+' : n}</span>` : ''}</button>`;
  }
  function drawList() { const l = el && $('#mw-list', el); if (!l) return; const back = window.TribeUI.typed(l); paintList(); back(); }   // somebody comes online: the ID you are pasting stays
  function paintList() {
    el.querySelectorAll('.mw-tabs [data-tab]').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    const list = $('#mw-list', el), s = q.trim().toLowerCase(), hit = m => !s || m.name.toLowerCase().includes(s);
    if (!C.connected || !C.connected()) { list.innerHTML = '<p class="mw-empty">Messages live in a tribe. Start a project or join one with a link, then your friends show up here.</p>'; return; }
    const people = members().filter(m => !isAI(m) && m.id !== meId() && hit(m));
    if (tab === 'chats') {
      const ai = myHelpers().filter(hit);
      const talked = people.filter(m => convoOf(m.id)).sort((a, b) => String(convoOf(b.id).last.at).localeCompare(String(convoOf(a.id).last.at)));
      const rest = people.filter(m => !convoOf(m.id)).sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0) || a.name.localeCompare(b.name));
      const mayAdd = !['agent', 'spectator'].includes(me().role);
      const aiBody = ai.length ? ai.map(m => row(m, { sub: convoOf(m.id) ? undefined : statusLine(m) })).join('')
        : mayAdd && !s ? `<button type="button" class="mw-row mw-add" data-mw="newhelper"><span class="mw-face"><span class="mw-plus">${ico('sparkle')}</span></span><span class="mw-t"><b>Bring an agent</b><small>Your own, with the brain you choose</small></span></button>` : '';
      list.innerHTML = (aiBody ? sec('Your AI', aiBody) : '')
        + (talked.length ? sec('Chats', talked.map(m => row(m)).join('')) : '')
        + (rest.length ? sec(talked.length ? 'Start a chat' : 'People', rest.map(m => row(m, { noTime: true })).join('')) : '')
        + (!people.length && !s ? `<p class="mw-empty">Nobody else is here yet.</p><button type="button" class="btn primary mw-inv" data-mw="invite">Invite a friend</button>` : '')
        + (!people.length && !ai.length && s ? '<p class="mw-empty">No one matches.</p>' : '');
    } else {
      const I = ID(), id = I ? I.id() : '', starred = people.filter(m => friends.has(m.id)), others = people.filter(m => !friends.has(m.id));
      const fr = m => `<div class="mw-row mw-fr${cur === m.id ? ' on' : ''}"><button type="button" class="mw-fr-open" data-open="${esc(m.id)}"><span class="mw-face">${face(m)}<i class="mw-dot${m.online ? ' on' : ''}" aria-hidden="true"></i></span>
        <span class="mw-t"><b>${esc(m.name)}</b><small>${esc(I && I.idOf(m.id) ? I.short(I.idOf(m.id)) : statusLine(m))}${I && I.githubOf && I.githubOf(m.id) ? ` · GitHub @${esc(I.githubOf(m.id).login)}` : ''}</small></span></button>
        ${I && I.githubOf && I.githubOf(m.id) ? `<button type="button" class="mw-ib" data-ghcheck="${esc(m.id)}" aria-label="Check ${esc(first(m.name))}'s GitHub link" title="Check on GitHub">${ico('github', 16)}</button>` : ''}
        <button type="button" class="mw-ib mw-star${friends.has(m.id) ? ' on' : ''}" data-star="${esc(m.id)}" aria-pressed="${friends.has(m.id)}" aria-label="${friends.has(m.id) ? 'Remove from friends' : 'Add to friends'}: ${esc(m.name)}" title="${friends.has(m.id) ? 'Friend' : 'Add to friends'}">${STAR(friends.has(m.id))}</button></div>`;
      const saved = I ? I.contacts().filter(c => !s || (c.name || '').toLowerCase().includes(s) || c.id.toLowerCase().includes(s)) : [];
      const idCard = `<div class="mw-id" id="mw-id"><span class="eyebrow">Your Tribe ID</span>${id
        ? `<code class="mw-idv" id="mw-idv" title="${esc(id)}">${esc(I.short(id))}</code><div class="mw-idb"><button type="button" class="btn sm" data-mw="copyid">${ico('copy', 14)}Copy</button><button type="button" class="btn sm" data-mw="qr">${ico('grid', 14)}Show QR</button></div><small>Made on this device and kept here. Friends add you with it. No account needed.</small>${keptLine(I)}${ghLine(I)}`
        : `<small id="mw-noid">${I && I.failed() ? "This device can't make an ID (it needs a newer browser or a secure address). Everything else works." : 'Making your ID…'}</small>`}</div>`;
      const lost = I && I.lost && I.lost(), lostCard = lost && !s ? `<div class="mw-id mw-lost" role="status"><span class="eyebrow">Your earlier Tribe ID</span><small>This browser no longer has the key for <code title="${esc(lost)}">${esc(I.short(lost))}</code>, so a new ID was made. If you saved a backup, restore it to get the earlier one back.</small><div class="mw-idb"><button type="button" class="btn sm" data-mw="idrestore">${ico('upload', 14)}Restore from backup</button></div></div>` : '';
      const addBox = `<form class="mw-addf" id="mw-addf" autocomplete="off"><label class="eyebrow" for="mw-addi">Add a friend by ID</label><div class="mw-addr"><input class="input" id="mw-addi" placeholder="tc:z6Mk…" aria-label="A friend's Tribe ID" spellcheck="false"><button type="submit" class="btn primary sm">Add</button></div><small class="mw-addm" id="mw-addm" role="status"></small></form>`;
      list.innerHTML = (s ? '' : lostCard + idCard + addBox)
        + sec('Friends', starred.length ? starred.map(fr).join('') : '<p class="mw-empty">Star someone to keep them here.</p>', starred.length || null)
        + (others.length ? sec('In this tribe', others.map(fr).join('')) : '')
        + (saved.length ? sec('Saved IDs', saved.map(c => `<div class="mw-row mw-fr mw-saved"><span class="mw-face"><span class="mw-plus">${ico('key')}</span></span><span class="mw-t"><b>${c.name ? esc(c.name) : `<code title="${esc(c.id)}">${esc(I.short(c.id))}</code>`}</b><small>Not reachable yet</small></span><button type="button" class="mw-ib" data-forget="${esc(c.id)}" aria-label="Remove this saved ID" title="Remove">${ico('x', 15)}</button></div>`).join('')) : '')
        + (s ? '' : `<button type="button" class="mw-link" data-mw="around">${ico('people', 15)}Who's around and where</button>`);
      const f = $('#mw-addf', list); if (f) f.addEventListener('submit', addById);
    }
  }
  async function addById(e) {
    e.preventDefault();
    const inp = $('#mw-addi', el), msg = $('#mw-addm', el), I = ID(); if (!I) return;
    const r = await I.add(inp.value);
    if (r.s === 'bad') { msg.textContent = 'That does not look like a Tribe ID. It starts with tc:z.'; return inp.focus(); }
    if (r.s === 'self') { msg.textContent = 'That is your own ID.'; return; }
    inp.value = '';
    if (r.s === 'friend') { friends.add(r.member.id); drawList(); toast(`${r.member.name} is in your friends.`); return openThread(r.member.id); }
    drawList(); const m2 = $('#mw-addm', el); if (m2) m2.textContent = 'Saved on this device. They show up when you share a tribe.';
  }

  // ---------- the thread ----------
  function privacyLine(m) {
    const s = E() ? E().status(chanWith(m.id)) : 'plain', I = ID(), tid = I && I.idOf(m.id);
    const idBit = tid ? `<code class="mw-pid" title="${esc(first(m.name))}'s Tribe ID: ${esc(tid)}">${esc(I.short(tid))}</code>` : '';
    if (isAI(m)) return `${ico('sparkle', 13)}<span>Not private: ${esc(first(m.name))} is an AI and reads this to answer.</span>`;
    if (s === 'private') return `${ico('lock', 13)}<span>Private: just you two can read this</span>${idBit}`;
    return `${ico('lock', 13)}<span>Not private yet: it locks once ${esc(first(m.name))} opens the app again</span>${idBit}`;
  }
  function drawHead() {
    const m = cur && member(cur), h = el && $('.mw-th', el); if (!m || !h) return;
    const H = window.TribeHuddle, inCall = !!(H && H.inCall && H.inCall());
    const acts = isAI(m)
      ? (m.pet ? `<button type="button" class="btn sm mw-brain" data-mw="brain">${ico('sliders', 15)}Brain</button>` : '')
      : `<button type="button" class="mw-ib" data-mw="call" aria-label="Call ${esc(m.name)}" title="Call">${PHONE}</button>
         <button type="button" class="mw-ib" data-mw="video" aria-label="Video call ${esc(m.name)}" title="Video call">${ico('video')}</button>
         <button type="button" class="mw-ib" data-mw="screen" aria-label="Share your screen with ${esc(m.name)}" title="Share your screen">${SCREEN}</button>
         <button type="button" class="mw-ib" data-mw="notes" aria-label="Call notes and captions" title="Call notes and captions"${inCall ? '' : ' data-idle="1"'}>${CC}</button>`;
    h.innerHTML = `<button type="button" class="mw-ib mw-back" data-mw="back" aria-label="Back to the list">${BACK}</button>
      <span class="mw-face">${face(m, 'lg')}${isAI(m) ? '' : `<i class="mw-dot${m.online ? ' on' : ''}" aria-hidden="true"></i>`}</span>
      <div class="mw-tt"><b>${esc(m.name)}</b><small class="mw-pv" id="mw-pv">${privacyLine(m)}</small></div>
      <div class="mw-acts">${acts}<button type="button" class="mw-ib" data-mw="full" aria-label="Open in the full chat" title="Open in the full chat: voice notes, files, search">${ico('expand')}</button></div>`;
  }
  async function openThread(id) {
    const m = member(id); if (!canDm(m)) return;
    closeSheet(); cur = id; const ch = chanWith(id);
    el.classList.add('mw-in-thread'); drawList();
    const main = $('#mw-main', el);
    main.innerHTML = `<header class="mw-th"></header><div class="chat mw-chat" id="mw-chat" aria-live="polite"><p class="mw-empty">Loading…</p></div>
      <div class="mw-typing" id="mw-typing" aria-live="polite"></div>
      <form class="mw-comp" id="mw-comp" autocomplete="off">
        <button type="button" class="mw-ib" data-mw="emoji" aria-label="Emoji" title="Emoji">${ico('user')}</button>
        <textarea class="input" id="mw-input" rows="1" maxlength="4000" placeholder="Message ${esc(first(m.name))}…" aria-label="Message ${esc(m.name)}"></textarea>
        <button type="submit" class="mw-send" aria-label="Send" title="Send"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6"/></svg></button>
      </form>`;
    $('[data-mw="emoji"]', main).innerHTML = '<svg class="mw-i" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1 1.2 2.1 1.8 3.5 1.8s2.5-.6 3.5-1.8M9 10h.01M15 10h.01"/></svg>';
    drawHead();
    const inp = $('#mw-input', main);
    $('#mw-comp', main).addEventListener('submit', e => { e.preventDefault(); send(); });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
    let lastTyping = 0;
    inp.addEventListener('input', () => { inp.style.height = 'auto'; inp.style.height = Math.min(120, inp.scrollHeight) + 'px'; if (inp.value.trim() && Date.now() - lastTyping > 2500) { lastTyping = Date.now(); C.send({ type: 'typing', channel: ch }); } });
    if (E() && !isAI(m)) E().ready().then(() => E().fetchKeys([id, meId()])).then(() => { if (cur === id) drawHead(); }).catch(() => {});
    const list = $('#mw-chat', main); sigMsgs.clear(); watchList(list);
    try {
      const messages = await window.TribeChatKeep.load(ch, 120);
      if (cur !== id) return;
      list.innerHTML = messages.length ? messages.map(x => X().html(x, ch)).join('') : emptyThread(m);
      X().regroup(list); list.scrollTop = list.scrollHeight;
      if (DM()) DM().markRead(ch, messages.length ? messages[messages.length - 1].at : undefined);
      messages.forEach(x => mark(x, ch));
    } catch (e) { list.innerHTML = `<p class="mw-empty">${esc(!C.connected() ? 'Earlier messages show when your tribe is back. You can still write: it sends then.' : e.message)}</p>`; }
    badge();
    if (!phone()) inp.focus();
  }
  const emptyThread = m => `<div class="mw-start"><span class="mw-face">${face(m, 'xl')}</span><b>${esc(m.name)}</b><p>${isAI(m)
    ? `Your private chat with ${esc(first(m.name))}. It answers here. Nobody else can see this.`
    : `This is the start of your chat with ${esc(first(m.name))}.`}</p></div>`;
  // a small "Signed" mark on messages whose Tribe ID signature checks out; a warning when one does not
  async function mark(m, ch) {
    const I = ID(); if (!I || !m.sig) return;
    sigMsgs.set(m.id, { m, ch });
    const ok = await I.verify(m, ch), node = el && el.querySelector(`#mw-chat .msg[data-id="${CSS.escape(m.id)}"]`); if (!node || ok == null) return;
    node.classList.toggle('mw-signed', ok === true); node.classList.toggle('mw-badsig', ok === false);
    node.dataset.signed = ok ? '1' : '0';
    const mt = node.querySelector('.mt'); if (mt && !mt.querySelector('.mw-sig')) mt.insertAdjacentHTML('afterbegin', `<span class="mw-sig" title="${ok ? 'Signed with their Tribe ID' : "This message's signature does not match"}">${ico(ok ? 'shield' : 'x', 12)}<span class="sr">${ok ? 'Signed' : 'Not verified'}</span></span>`);
  }
  // chatx.js redraws a message when it is unlocked, edited or reacted to: keep the groups and the signed marks
  const sigMsgs = new Map(); let watch = null, watchT = 0;
  function watchList(list) {
    if (watch) watch.disconnect();
    watch = new MutationObserver(() => { clearTimeout(watchT); watchT = setTimeout(() => { if (!list.isConnected) return; watch.disconnect(); X().regroup(list); for (const n of list.querySelectorAll('.msg[data-id]:not([data-signed])')) { const e = sigMsgs.get(n.dataset.id); if (e) mark(e.m, e.ch); } watch.observe(list, { childList: true }); }, 30); });
    watch.observe(list, { childList: true });
  }
  function send() {
    const inp = $('#mw-input', el), text = inp.value.trim(); if (!text || !cur) return;
    if (!C.hasToken || !C.hasToken()) return;
    const ch = chanWith(cur), list = $('#mw-chat', el);
    inp.value = ''; inp.style.height = 'auto';
    const cid = window.TribeApp.sendQueued(ch, '/chat/' + ch, { text }, { quiet: true });
    const s = list.querySelector('.mw-start, .mw-empty'); if (s) s.remove();
    const p = document.createElement('div'); p.className = 'mw-pending'; p.dataset.cid = cid; p.innerHTML = `<span>${esc(text)}</span><small>${C.connected() ? 'Sending…' : 'Waiting to send'}</small>`;
    list.appendChild(p); list.scrollTop = list.scrollHeight; pending.set(cid, p);
    C.send({ type: 'typing', channel: ch, stop: true });
    inp.focus();
  }
  function backToList() { cur = null; el.classList.remove('mw-in-thread'); $('#mw-main', el).innerHTML = hint(); drawList(); }
  const hint = () => `<div class="mw-hint"><span class="mw-hint-i">${ico('chat', 28)}</span><b>Pick someone to message</b><p>Private chats, calls and your agent, in one place.</p></div>`;

  // ---------- calls ----------
  async function call(kind) {
    const m = cur && member(cur); if (!m || isAI(m)) return;
    const Cl = window.TribeCall, H = window.TribeHuddle; if (!Cl || !H) return toast('Calls are not available here.');
    if (kind === 'notes') { if (!H.inCall()) return toast(`Start a call with ${first(m.name)} first. Call notes write down what is said.`); if (window.TribeCaptions) window.TribeCaptions.toggle(); close(); return Cl.open(); }
    close();
    if (!H.inCall()) await Cl.callPerson(m.id, { video: kind === 'video' }); else { Cl.callPerson(m.id, { video: kind === 'video' }); Cl.open(); }
    if (kind === 'screen' && H.inCall()) { if (H.canShare && !H.canShare()) return toast("This device can't share its screen."); try { await H.share(); } catch {} }
  }

  // ---------- the agent's brain ----------
  const BRAINS = [
    { k: 'host', name: "The tribe's AI", sub: 'Free. Thinks on the tribe’s computer with whatever AI it has.', icon: 'flame' },
    { k: 'chatgpt', name: 'My ChatGPT', sub: 'Copy one prompt into ChatGPT and paste back what it writes. No key, no sign-in.', icon: 'agent-chatgpt', app: 'ChatGPT', url: 'https://chatgpt.com/' },
    { k: 'claude', name: 'My Claude', sub: 'Copy one prompt into Claude and paste back what it writes. No key, no sign-in.', icon: 'agent-claude', app: 'Claude', url: 'https://claude.ai/new' },
    { k: 'key', name: 'My own key', sub: 'An OpenAI or Anthropic key, kept on this device only.', icon: 'key' },
  ];
  const brainNow = pet => { const p = prefs().brain; return pet && pet.hosted ? (p === 'claude' ? 'claude' : 'chatgpt') : p === 'key' ? 'key' : 'host'; };
  function openSheet(html, label = 'Brain') {
    closeSheet(); const main = $('#mw-main', el) ; sheet = document.createElement('div'); sheet.className = 'mw-sheet'; sheet.innerHTML = `<div class="mw-sheet-in" role="dialog" aria-label="${esc(label)}">${html}</div>`;
    (cur ? main : $('.mw-win', el)).appendChild(sheet); const f = sheet.querySelector('textarea, input, button'); if (f) f.focus();
    return sheet;
  }
  function closeSheet() { if (sheet) { sheet.remove(); sheet = null; } }
  function brainSheet(step = 'pick', o = {}) {
    const pet = myPet(), now = brainNow(pet), T = window.TribeSession;
    if (step === 'pick') {
      openSheet(`<span class="eyebrow">${pet ? esc(pet.name) : 'Your agent'}</span><h3>Where does it think?</h3>
        <div class="mw-brains" role="radiogroup" aria-label="Brain">${BRAINS.map(b => `<button type="button" class="mw-br${pet && b.k === now ? ' on' : ''}" role="radio" aria-checked="${!!pet && b.k === now}" data-brain="${b.k}"><span class="mw-br-i">${ico(b.icon, 20)}</span><span class="mw-t"><b>${esc(b.name)}</b><small>${esc(b.sub)}</small></span></button>`).join('')}</div>
        <p class="mw-fine">It also works with no AI at all: your agent then answers with plain rules. Your agent (Claude Code, Codex, Cursor) can join too: <button type="button" class="mw-lnk" data-mw="agent">Invite your agent</button></p>
        <div class="mw-sf"><button type="button" class="btn" data-mw="sheetclose">Close</button></div>`);
      return;
    }
    if (step === 'transfer') {
      const b = BRAINS.find(x => x.k === o.from);
      openSheet(`<span class="eyebrow">${esc(b.name)}</span><h3>Bring its brain over</h3>
        <ol class="mw-steps"><li><b>Copy the prompt</b><div class="mw-sr"><button type="button" class="btn primary sm" data-mw="copyprompt">${ico('copy', 14)}Copy the prompt</button><a class="btn sm" href="${esc(b.url)}" target="_blank" rel="noopener">${ico('external', 14)}Open ${esc(b.app)}</a></div></li>
        <li><b>Send it in a new ${esc(b.app)} chat</b><small>It writes a block that starts with TRIBECODE HELPER.</small></li>
        <li><b>Paste what it wrote</b><textarea class="input mw-ta" id="mw-brainta" rows="5" placeholder="TRIBECODE HELPER&#10;Name: …" aria-label="What ${esc(b.app)} wrote"></textarea></li></ol>
        <p class="mw-fine">Nothing is sent to ${esc(b.app)} from here, and no sign-in is used. The profile lives with your agent on the tribe's computer. Keys and passwords in it are removed.</p>
        <p class="mw-err" id="mw-err" role="alert"></p>
        <div class="mw-sf"><button type="button" class="btn" data-mw="brainback">Back</button><button type="button" class="btn primary" data-mw="savebrain" data-from="${esc(o.from)}">${pet ? 'Use this brain' : 'Bring my agent'}</button></div>`);
      return;
    }
    if (step === 'key') {
      openSheet(`<span class="eyebrow">My own key</span><h3>Think with your key</h3>
        <div class="mw-seg" role="radiogroup" aria-label="Which AI"><button type="button" class="on" role="radio" aria-checked="true" data-prov="openai">OpenAI</button><button type="button" role="radio" aria-checked="false" data-prov="anthropic">Anthropic</button></div>
        <input class="input" id="mw-key" type="password" autocomplete="off" spellcheck="false" placeholder="Paste your key" aria-label="Your key">
        <p class="mw-fine">The key stays in this browser. When your agent is asked something, this device asks the AI and posts the answer. It only works while this device is open.</p>
        <p class="mw-err" id="mw-err" role="alert"></p>
        <div class="mw-sf"><button type="button" class="btn" data-mw="brainback">Back</button><button type="button" class="btn primary" data-mw="savekey">${pet ? 'Use my key' : 'Bring my agent'}</button></div>`);
      if (!T) $('#mw-err', sheet).textContent = 'This is not available here.';
    }
  }
  async function ensurePet(name, about) {
    let pet = myPet(); if (pet) return pet;
    const make = n => C.api('/pets', { method: 'POST', body: { name: n.slice(0, 24), personality: 'curious', color: '#9B7BFF', about: about || '' } });
    let r; try { r = await make(name || 'Nova'); } catch (e) { if (!/name|taken|already/i.test(e.message || '') || /already have/i.test(e.message || '')) throw e; r = await make(`${name || 'Nova'} ${initials(me().name)}`); }   // the name is taken: add your initials
    return r.pet;
  }
  async function saveBrain(kind, from) {
    const err = $('#mw-err', sheet), T = window.TribeSession;
    try {
      let pet;
      if (kind === 'host') { pet = await ensurePet(); await C.api('/pets', { method: 'PATCH', body: { brain: 'host' } }); setPref('brain', 'host'); }
      else if (kind === 'transfer') {
        const p = T && T.parseBrain ? T.parseBrain($('#mw-brainta', sheet).value) : null;
        if (!p || !p.ok) { err.textContent = 'Paste the whole block. It starts with TRIBECODE HELPER and has a Name line.'; return; }
        const had = myPet(); pet = await ensurePet(p.name, p.personality);
        if (had && p.name && p.name !== had.name) { try { await C.api('/agentprofile/' + encodeURIComponent(had.id), { method: 'PATCH', body: { name: p.name } }); } catch {} }
        if (!had && window.TribePixel && p.emoji) { try { await C.api('/agentprofile/' + encodeURIComponent(pet.id) + '/photo', { method: 'POST', body: { image: window.TribePixel.avatar(p.emoji, pet.color || '#9B7BFF'), still: null } }); } catch {} }
        await C.api('/pets', { method: 'PATCH', body: { brain: 'hosted', profile: p.body, from, about: p.personality || '' } }); setPref('brain', from);
      } else if (kind === 'key') {
        const key = $('#mw-key', sheet).value.trim(), prov = (sheet.querySelector('[data-prov].on') || {}).dataset.prov;
        if (key.length < 20) { err.textContent = 'Paste the key from your OpenAI or Anthropic account.'; return; }
        pet = await ensurePet();
        try { localStorage.setItem(`tribecode.session.key:${location.origin}`, JSON.stringify({ brain: prov, key })); } catch { err.textContent = "This browser can't keep the key."; return; }   // read by session.js (pet-think); never sent to the tribe
        await C.api('/pets', { method: 'PATCH', body: { brain: prov } }); setPref('brain', 'key');
      }
      closeSheet(); toast(`${first(pet.name)} is set.`);
      setTimeout(() => { drawList(); const p2 = myPet(); if (p2) openThread(p2.id); }, 350);
    } catch (e) { if (err) err.textContent = e.message || 'That did not work.'; else toast(e.message); }
  }

  // ---------- your ID ----------
  async function copyId() { const id = ID() && ID().id(); if (!id) return; try { await navigator.clipboard.writeText(id); toast('Your Tribe ID is copied.'); } catch { const v = $('#mw-idv', el); if (v) { v.textContent = id; v.classList.add('full'); } } }
  function showQr() {
    const id = ID() && ID().id(); if (!id || !window.TribeQR) return;
    let svg = ''; try { svg = window.TribeQR.svg(id, { border: 3 }); } catch {}
    openSheet(`<span class="eyebrow">Your Tribe ID</span><h3>Show this to a friend</h3><div class="mw-qr" id="mw-qr">${svg}</div><code class="mw-idfull">${esc(id)}</code>
      <p class="mw-fine">It only holds your public ID. Your key never leaves this device.</p><div class="mw-sf"><button type="button" class="btn" data-mw="sheetclose">Close</button><button type="button" class="btn primary" data-mw="copyid">Copy</button></div>`);
  }

  // ---------- keeping your ID: no account, a backup file you hold (tribeid.js, docs/TRIBE-ID-SAVED.md) ----------
  function keptLine(I) {
    const k = I && I.saved ? I.saved() : null; if (!k) return '';
    const when = k.backedUp ? new Date(k.backedUp).toLocaleDateString() : '';
    return `<small class="mw-kept" id="mw-kept">${k.backedUp ? `Backup saved ${esc(when)}.` : 'Clearing this browser would lose it. Save a backup to keep it.'}</small>
      <div class="mw-idb"><button type="button" class="btn sm" data-mw="idbackup">${ico('download', 14)}${k.backedUp ? 'New backup' : 'Save a backup'}</button><button type="button" class="btn sm" data-mw="idrestore">${ico('upload', 14)}Restore</button></div>
      ${window.TribeDevLink ? `<div class="mw-idb"><button type="button" class="btn sm" data-mw="idmove">${ico('phone', 14)}Move to another device</button></div>` : ''}`;
  }
  // ---------- GitHub, linked by a signed public gist (optional; tribeid.js) ----------
  function ghLine(I) {
    if (!I || !I.githubOf) return '';
    const g = I.githubOf(meId());
    return g ? `<small class="mw-gh" id="mw-gh">GitHub: <a href="${esc(g.gist)}" target="_blank" rel="noopener">@${esc(g.login)}</a>. Friends can check it.</small><div class="mw-idb"><button type="button" class="btn sm" data-mw="ghunlink">Unlink GitHub</button></div>`
      : `<small class="mw-gh" id="mw-gh">GitHub: not linked. Optional, and no account is made.</small><div class="mw-idb"><button type="button" class="btn sm" data-mw="ghlink">${ico('github', 14)}Link GitHub</button></div>`;
  }
  const ghWhy = w => ({ link: 'Paste the link of the gist, like https://gist.github.com/you/…', missing: "That gist wasn't found. Make sure it is public.", owner: 'That gist belongs to a different GitHub account than the one in the statement.', statement: "That gist doesn't hold the statement for this Tribe ID. Copy it again.", signature: "The statement's signature doesn't match this Tribe ID.", network: "GitHub couldn't be reached. Try again.", login: 'That is not a GitHub username.', 'no-id': "This device doesn't have an ID yet." })[w] || w || 'That did not work.';
  let ghDraft = null;
  function ghSheet() {
    ghDraft = null;
    openSheet(`<span class="eyebrow">Your Tribe ID</span><h3>Link GitHub</h3>
      <p class="mw-fine">Friends can see your GitHub name beside your ID and check it's really you. You post a short signed note as a public gist; nothing signs in and no account is made.</p>
      <ol class="mw-steps"><li><b>Your GitHub username</b><div class="mw-addr"><input class="input" id="mw-ghl" placeholder="username" aria-label="Your GitHub username" autocomplete="username" spellcheck="false"><button type="button" class="btn primary sm" data-mw="ghcopy">${ico('copy', 14)}Copy the note</button></div><textarea class="input mw-ta" id="mw-ght" rows="3" readonly hidden aria-label="The note to post"></textarea></li>
        <li><b>Make a public gist with it</b><div class="mw-sr"><a class="btn sm" href="https://gist.github.com/" target="_blank" rel="noopener">${ico('external', 14)}Open GitHub Gist</a></div><small>Paste the note, choose "Create public gist".</small></li>
        <li><b>Paste the gist's link</b><input class="input" id="mw-ghu" placeholder="https://gist.github.com/…" aria-label="The gist's link" spellcheck="false"></li></ol>
      <p class="mw-fine">Checking it opens the gist from this browser. The tribe's computer never calls GitHub.</p>
      <p class="mw-err" id="mw-err" role="alert"></p>
      <div class="mw-sf"><button type="button" class="btn" data-mw="sheetclose">Cancel</button><button type="button" class="btn primary" data-mw="ghlinkgo">Link</button></div>`, 'Link GitHub');
  }
  async function ghCopy() {
    const err = $('#mw-err', sheet), ta = $('#mw-ght', sheet);
    try {
      ghDraft = await ID().githubStatement($('#mw-ghl', sheet).value); ta.value = ghDraft.text; err.textContent = '';
      try { await navigator.clipboard.writeText(ghDraft.text); toast('The note is copied.'); } catch { ta.hidden = false; ta.select(); }
    } catch (e) { err.textContent = ghWhy(e.message); }
  }
  async function ghLink() {
    const err = $('#mw-err', sheet), btn = sheet.querySelector('[data-mw="ghlinkgo"]'); btn.disabled = true;
    try { const g = await ID().linkGithub($('#mw-ghu', sheet).value); closeSheet(); toast(`GitHub @${g.login} is linked to your Tribe ID.`); drawList(); }
    catch (e) { err.textContent = ghWhy(e.message); } finally { if (btn.isConnected) btn.disabled = false; }
  }
  async function ghCheck(mid, btn) {
    const m = member(mid); btn.disabled = true;
    const r = await ID().checkGithub(mid); btn.disabled = false;
    toast(r.ok ? `Checked: GitHub @${r.login} posted ${first(m && m.name)}'s Tribe ID.` : `Couldn't confirm ${first(m && m.name)}'s GitHub link. ${ghWhy(r.why)}`, r.ok ? undefined : 'warn');
  }

  const lockNote = '<p class="mw-fine">The file is locked with your passphrase and saved only where you put it. Nothing is sent to the tribe or to TribeCode. Without the passphrase nobody can open it, us included.</p>';
  function backupSheet() {
    openSheet(`<span class="eyebrow">Your Tribe ID</span><h3>Save a backup</h3>
      <p class="mw-fine">Keep this file to bring the same ID back after clearing this browser, or to use it on another device. No account needed.</p>
      <input class="input" id="mw-bp1" type="password" autocomplete="new-password" placeholder="Passphrase (8 or more characters)" aria-label="Passphrase">
      <input class="input" id="mw-bp2" type="password" autocomplete="new-password" placeholder="The passphrase again" aria-label="The passphrase again">
      ${lockNote}<p class="mw-err" id="mw-err" role="alert"></p>
      <div class="mw-sf"><button type="button" class="btn" data-mw="sheetclose">Cancel</button><button type="button" class="btn primary" data-mw="idbackupgo">${ico('download', 14)}Save backup file</button></div>`, 'Save a backup');
  }
  async function doBackup() {
    const p1 = $('#mw-bp1', sheet).value, p2 = $('#mw-bp2', sheet).value, err = $('#mw-err', sheet);
    if (p1.length < 8) { err.textContent = 'Use 8 or more characters.'; return $('#mw-bp1', sheet).focus(); }
    if (p1 !== p2) { err.textContent = 'The two passphrases are different.'; return $('#mw-bp2', sheet).focus(); }
    try {
      const { text, name } = await ID().backup(p1);
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })), a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
      closeSheet(); toast('Backup saved. Keep the file and the passphrase somewhere safe.'); drawList();
    } catch (e) { err.textContent = e.message === 'no-id' ? "This device doesn't have an ID yet." : 'That did not work. Try again.'; }
  }
  function restoreSheet() {
    openSheet(`<span class="eyebrow">Your Tribe ID</span><h3>Restore from backup</h3>
      <button type="button" class="btn sm mw-file" data-mw="idpick">${ico('upload', 14)}Choose the backup file</button><input type="file" id="mw-rf" accept=".json,.tribeid,application/json" hidden>
      <textarea class="input mw-ta" id="mw-rt" rows="3" spellcheck="false" placeholder="…or paste what is in the file" aria-label="The backup file's text"></textarea>
      <input class="input" id="mw-rp" type="password" autocomplete="current-password" placeholder="Passphrase" aria-label="Passphrase">
      <p class="mw-fine">The ID on this device is replaced by the one in the backup. Friends who added that ID will see you again.</p>
      <p class="mw-err" id="mw-err" role="alert"></p>
      <div class="mw-sf"><button type="button" class="btn" data-mw="sheetclose">Cancel</button><button type="button" class="btn primary" data-mw="idrestorego">Restore</button></div>`, 'Restore from backup');
    const f = $('#mw-rf', sheet); f.addEventListener('change', async () => { const file = f.files && f.files[0]; if (file && file.size < 20000) { $('#mw-rt', sheet).value = await file.text(); $('#mw-rp', sheet).focus(); } });
  }
  async function doRestore() {
    const err = $('#mw-err', sheet), text = $('#mw-rt', sheet).value, pass = $('#mw-rp', sheet).value;
    if (!text.trim()) { err.textContent = 'Choose the backup file first.'; return; }
    try { const r = await ID().restore(text, pass); closeSheet(); toast(`Your Tribe ID ${ID().short(r.id)} is back on this device.`); drawList(); }
    catch (e) { err.textContent = e.message === 'wrong-pass' ? "That passphrase doesn't open this backup." : e.message === 'unsupported' ? "This browser can't hold a Tribe ID." : "That isn't a Tribe ID backup file."; }
  }

  // ---------- clicks ----------
  function onClick(e) {
    const t = e.target;
    const tb = t.closest('.mw-tabs [data-tab]'); if (tb) { tab = tb.dataset.tab; setPref('tab', tab); return drawList(); }
    const op = t.closest('[data-open]'); if (op) return openThread(op.dataset.open);
    const sb = t.closest('[data-star]'); if (sb) return star(sb.dataset.star);
    const gc = t.closest('[data-ghcheck]'); if (gc) return ghCheck(gc.dataset.ghcheck, gc);
    const fg = t.closest('[data-forget]'); if (fg) { ID().forget(fg.dataset.forget); return drawList(); }
    const br = t.closest('[data-brain]'); if (br) { const k = br.dataset.brain; return k === 'host' ? saveBrain('host') : k === 'key' ? brainSheet('key') : brainSheet('transfer', { from: k }); }
    const pv = t.closest('[data-prov]'); if (pv) { sheet.querySelectorAll('[data-prov]').forEach(b => { b.classList.toggle('on', b === pv); b.setAttribute('aria-checked', String(b === pv)); }); return; }
    const a = t.closest('[data-mw]'); if (!a) return;
    const k = a.dataset.mw;
    if (k === 'close') return close();
    if (k === 'back') return backToList();
    if (k === 'call' || k === 'video' || k === 'screen' || k === 'notes') return call(k);
    if (k === 'full') { const id = cur; close(); if (window.TribeApp) window.TribeApp.show('chat'); return setTimeout(() => DM() && DM().open(id), 120); }
    if (k === 'emoji') return window.TribeEmoji && window.TribeEmoji.open({ anchor: a, title: 'Emoji', onPick: em => { const i = $('#mw-input', el); if (!i) return; const p = i.selectionStart == null ? i.value.length : i.selectionStart; i.value = i.value.slice(0, p) + em + i.value.slice(i.selectionEnd == null ? p : i.selectionEnd); i.focus(); i.selectionStart = i.selectionEnd = p + em.length; } });
    if (k === 'brain' || k === 'newhelper') return brainSheet('pick');
    if (k === 'brainback') return brainSheet('pick');
    if (k === 'sheetclose') return closeSheet();
    if (k === 'copyprompt') { const T = window.TribeSession, txt = T && T.transferPrompt ? T.transferPrompt() : ''; return navigator.clipboard.writeText(txt).then(() => { a.lastChild.textContent = 'Copied'; }).catch(() => { const ta = $('#mw-brainta', sheet); if (ta && !ta.value) { ta.value = txt; ta.select(); } }); }
    if (k === 'savebrain') return saveBrain('transfer', a.dataset.from);
    if (k === 'savekey') return saveBrain('key');
    if (k === 'agent') { close(); return window.TribeApp && window.TribeApp.openInvite && window.TribeApp.openInvite({ who: 'agent' }); }
    if (k === 'copyid') return copyId();
    if (k === 'qr') return showQr();
    if (k === 'idbackup') return backupSheet();
    if (k === 'idbackupgo') return doBackup();
    if (k === 'idmove') return window.TribeDevLink.open();
    if (k === 'idrestore') return restoreSheet();
    if (k === 'idrestorego') return doRestore();
    if (k === 'ghlink') return ghSheet();
    if (k === 'ghcopy') return ghCopy();
    if (k === 'ghlinkgo') return ghLink();
    if (k === 'ghunlink') return ID().unlinkGithub().then(() => { toast('GitHub is unlinked.'); drawList(); }).catch(e => toast(e.message));
    if (k === 'idpick') return sheet && $('#mw-rf', sheet).click();
    if (k === 'invite') { close(); return window.TribeApp && window.TribeApp.openInvite && window.TribeApp.openInvite({ who: 'friend' }); }
    if (k === 'around') { close(); return window.TribePeoplePanel && window.TribePeoplePanel.open({ tab: 'tribe', q: '' }); }
  }
  async function star(id) {
    const on = !friends.has(id);
    try { friends = new Set((await C.api('/friends', { method: 'PUT', body: { id, on } })).friends || []); } catch (e) { toast(e.message); }
    drawList();
  }

  // ---------- open / close ----------
  function open(o = {}) {
    build(); if (o.tab) tab = o.tab; else if (!isOpen) tab = prefs().tab === 'friends' && !o.with ? 'friends' : 'chats';
    opener = document.activeElement && document.activeElement !== document.body ? document.activeElement : $('#ppl-btn');
    if (window.TribePeoplePanel && window.TribePeoplePanel.isOpen()) window.TribePeoplePanel.close();
    const was = isOpen; isOpen = true; el.hidden = false; document.body.classList.add('mw-on');
    const b = $('#ppl-btn'); if (b) b.setAttribute('aria-expanded', 'true');
    if (!was) {
      const win = $('.mw-win', el), r = b && b.getBoundingClientRect();   // it grows from the button that opened it
      if (r && r.width && !phone()) win.style.transformOrigin = `${Math.round(r.left + r.width / 2 - (innerWidth - Math.min(920, innerWidth - 48)) / 2)}px ${Math.round(r.top - (innerHeight - Math.min(620, innerHeight - 48)) / 2)}px`;
      el.classList.remove('in'); requestAnimationFrame(() => el.classList.add('in'));
      q = ''; $('#mw-q', el).value = '';
      if (!cur) $('#mw-main', el).innerHTML = hint();
    }
    drawList(); load();
    if (ID() && !ID().id()) ID().ready().then(() => ID().publish()).then(() => { if (isOpen) drawList(); });
    if (o.with) openThread(o.with); else if (!was) setTimeout(() => { const w = $('.mw-win', el); if (w && !phone()) $('#mw-q', el).focus(); else if (w) w.focus(); }, 30);
  }
  function close() {
    if (!isOpen) return; isOpen = false; closeSheet();
    el.classList.remove('in'); el.hidden = true; document.body.classList.remove('mw-on');
    const b = $('#ppl-btn'); if (b) b.setAttribute('aria-expanded', 'false');
    if (window.TribeEmoji && window.TribeEmoji.isOpen()) window.TribeEmoji.close();
    if (opener && opener.focus && document.contains(opener)) { try { opener.focus(); } catch {} }
  }
  const showing = ch => isOpen && !!cur && chanWith(cur) === ch && document.visibilityState !== 'hidden';

  // ---------- the button's badge: unread direct messages ----------
  function badge() {
    const total = DM() ? DM().total() : 0;
    { const r = $('#nn-messages-all'); if (r) { r.textContent = total ? (total > 99 ? '99+' : String(total)) : ''; r.classList.toggle('hot', !!total); } }   // Home's Messages row (shell.js)
    const b = $('#ppl-btn'); if (!b) return;
    let n = $('#mw-unread', b);
    if (!n) { n = document.createElement('span'); n.id = 'mw-unread'; n.className = 'mw-unread'; b.appendChild(n); }
    n.textContent = total > 99 ? '99+' : String(total); n.hidden = !total;
    b.classList.toggle('has-unread', !!total);
  }

  // ---------- events ----------
  C.on('chat', ({ channel, message }) => {
    if (!String(channel).startsWith('dm-')) return;
    const c = convos.find(x => x.channel === channel);
    if (c) c.last = message; else { const other = members().find(m => m.id !== meId() && chanWith(m.id) === channel); if (other) convos.unshift({ channel, with: other.id, last: message, incoming: [] }); }
    if (isOpen && cur && chanWith(cur) === channel) {
      const list = $('#mw-chat', el); if (list) {
        if (message.cid && pending.has(message.cid)) { pending.get(message.cid).remove(); pending.delete(message.cid); }
        const s = list.querySelector('.mw-start, .mw-empty'); if (s) s.remove();
        if (!list.querySelector(`.msg[data-id="${CSS.escape(message.id)}"]`)) list.insertAdjacentHTML('beforeend', X().html(message, channel));
        X().regroup(list); list.scrollTop = list.scrollHeight; mark(message, channel);
      }
      const t = $('#mw-typing', el); if (t) t.textContent = '';
    }
    if (isOpen) drawList();
    setTimeout(badge, 0);
  });
  C.on('ws', m => {
    if (m.type !== 'typing' || !isOpen || !cur || m.by === meId() || m.channel !== chanWith(cur)) return;
    const t = $('#mw-typing', el); if (!t) return; t.textContent = m.stop ? '' : `${first(m.name)} is typing…`;
    clearTimeout(t._t); t._t = setTimeout(() => { t.textContent = ''; }, 4000);
  });
  C.on('outbox-failed', ({ item }) => { const p = item && item.body && pending.get(item.body.cid); if (p) { p.classList.add('failed'); p.querySelector('small').textContent = "Didn't send"; } });
  C.on('presence', () => { if (isOpen) { drawList(); if (cur && !member(cur)) backToList(); else if (cur) drawHead(); } });
  C.on('status', s => { if (s && s.status === 'online' && isOpen) load(); });
  if (DM() && DM().on) DM().on(badge);
  if (window.TribeID && window.TribeID.on) window.TribeID.on(() => { if (isOpen && tab === 'friends') drawList(); });
  addEventListener('resize', () => { if (isOpen && !phone() && !cur) $('#mw-main', el).innerHTML = hint(); });
  setTimeout(badge, 900);

  if (window.TribePalette && window.TribePalette.register) window.TribePalette.register(() => [
    { kind: 'Action', label: 'Friends and direct messages', keys: 'messages dm direct friends chat call tribe id helper', run: () => open({ tab: 'chats' }) },
    { kind: 'Action', label: 'My Tribe ID', keys: 'tribe id identity key add friend qr', run: () => open({ tab: 'friends' }) }]);

  window.TribeMessages = { open, close, toggle: () => (isOpen ? close() : open()), isOpen: () => isOpen, showing, badge };
})();
