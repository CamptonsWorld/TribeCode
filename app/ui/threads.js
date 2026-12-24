// Reply threads and links to a message (docs/REPLY-THREADS.md). "3 replies" under a message that was answered opens the
// Replies panel (a sheet on phones): the first message, every answer, a box to reply. The answers stay in the chat too.
// "Copy link" in a message's menu gives <tribe address>/#/msg/<project>/<channel>/<id>, which opens the tribe at that message.
// Public: window.TribeThreads = { open(channel, id), close(), mark(list), go(channel, id), menuItems(m, ch), menuAct(act, m, ch), link(m, ch) }
(function () {
  'use strict';
  const C = window.TribeClient; if (!C) return;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = s => (window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) : s);
  const toast = t => window.TribeApp && window.TribeApp.toast(t);
  const X = () => window.TribeChatX;
  const icon = n => `<svg class="i" aria-hidden="true"><use href="#${n}"/></svg>`;
  const count = n => T(n === 1 ? '1 reply' : '{n} replies').replace('{n}', n);
  const isDm = ch => /^dm-/.test(ch);
  const HASH = /#\/msg\/([\w.-]{1,80})\/([\w.-]{1,120})\/([\w-]{6,40})$/;
  let at = null, seq = 0, sending = false;   // at: { ch, id, root, ids } of the open panel

  // ---------- "3 replies" (from the messages on screen; chatx calls this whenever the list changes) ----------
  function mark(list) {
    if (at && list.closest('#thread-panel')) return;
    const up = new Map(), els = new Map(), n = new Map();
    for (const el of list.querySelectorAll('.msg[data-id]')) {
      els.set(el.dataset.id, el);
      const q = el.querySelector('.quote[data-jump]'); if (q) up.set(el.dataset.id, q.dataset.jump);
    }
    for (const id of up.keys()) { let r = id, k = 0; while (up.has(r) && els.has(up.get(r)) && k++ < 200) r = up.get(r); if (r !== id) n.set(r, (n.get(r) || 0) + 1); }
    for (const [id, el] of els) {
      const c = el.querySelector('.thr-chip'), k = n.get(id) || 0;
      if (!k) { if (c) c.remove(); continue; }
      const t = count(k); if (c) { const s = c.lastElementChild; if (s.textContent !== t) s.textContent = t; continue; }
      const mb = el.querySelector('.mb'); if (mb) mb.insertAdjacentHTML('beforeend', `<button type="button" class="thr-chip" data-thread="${esc(id)}">${icon('i-reply')}<span>${esc(t)}</span></button>`);
    }
  }

  // ---------- the panel ----------
  function close() { seq++; at = null; const p = $('#thread-panel'); if (p) p.remove(); }
  async function open(ch, id) {
    close();
    const p = document.createElement('div'); p.id = 'thread-panel'; p.className = 'pins-panel thr-panel'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', T('Replies'));
    p.innerHTML = `<div class="pp-h"><b>${esc(T('Replies'))}</b><button type="button" class="pp-x" aria-label="${esc(T('Close'))}">${icon('i-x')}</button></div><div class="chat thr-list" id="thr-list" aria-live="polite"></div>
      <form class="thr-form" id="thr-form" autocomplete="off"><input class="input" id="th-input" maxlength="4000" placeholder="${esc(T('Reply'))}" aria-label="${esc(T('Reply'))}"><button class="btn primary" type="submit">${esc(T('Send'))}</button></form>`;
    document.body.appendChild(p);
    p.querySelector('.pp-x').onclick = close;
    p.querySelector('#thr-form').onsubmit = send;
    at = { ch, id, root: id, ids: new Set([id]) };
    if (await load(true) && !matchMedia('(max-width: 820px)').matches) { const i = $('#th-input'); if (i) i.focus(); }
  }
  async function load(first) {
    const a = at, n = ++seq; if (!a) return false;
    let r; try { r = await C.api(`/chat/${encodeURIComponent(a.ch)}/thread/${encodeURIComponent(a.id)}`); } catch (e) { if (first && at === a) { close(); toast(e.message); } return false; }
    const l = $('#thr-list'); if (n !== seq || at !== a || !l) return false;
    a.root = r.root.id; a.ids = new Set([r.root.id, ...r.replies.map(m => m.id)]);
    const end = first || l.scrollHeight - l.scrollTop - l.clientHeight < 80;
    l.innerHTML = X().html(r.root, a.ch) + (r.replies.length ? `<div class="thr-n">${esc(count(r.replies.length))}</div>` : '') + r.replies.map(m => X().html(m, a.ch)).join('');
    X().regroup(l); l.querySelectorAll('.day-sep, .time-sep').forEach(s => s.remove());
    l.querySelectorAll('.quote[data-jump]').forEach(q => { if (q.dataset.jump === a.root) q.dataset.root = '1'; });   // everything here answers the first message: only a reply to a reply says so
    const f = $('#thr-form'); if (f) f.hidden = !!(r.root.enc || r.root.deleted) || window.TribeE2E.status(a.ch) === 'private' || (C.state().me || {}).role === 'spectator';
    if (end) l.scrollTop = l.scrollHeight;
    return true;
  }
  async function send(e) {
    e.preventDefault();
    const i = $('#th-input'), text = i.value.trim(); if (!text || !at || sending) return;
    sending = true; i.value = '';
    try { await C.api(`/chat/${encodeURIComponent(at.ch)}/send`, { method: 'POST', body: { text, replyTo: at.root } }); await load(true); }
    catch (err) { if (i.isConnected) i.value = text; toast(err.message); }
    finally { sending = false; if (i.isConnected) i.focus(); }
  }
  let later = null;
  C.on('chat', ({ message }) => { if (at && message.replyTo && at.ids.has(message.replyTo.id)) { clearTimeout(later); later = setTimeout(() => load(false), 60); } });
  C.on('project', close);

  // ---------- links to a message ----------
  const home = ch => ch === 'general' || !!(window.TribeChannels && window.TribeChannels.list().some(c => c.id === ch));   // a channel others can open
  async function link(m, ch) {
    let base = C.base();
    if (/\/\/(localhost|127\.0\.0\.1)(:|$)/.test(base)) { try { const pick = ((await C.api('/health')).lan || [])[0]; if (pick) base = pick.url; } catch {} }   // an address friends can reach
    return `${String(base).replace(/\/+$/, '')}/#/msg/${encodeURIComponent(C.project())}/${encodeURIComponent(ch)}/${encodeURIComponent(m.id)}`;
  }
  function go(ch, id, project) {
    if (!window.TribeMsgSearch) return;
    const D = window.TribeDM, other = isDm(ch) && (C.state().members || []).find(x => D && D.channelWith(x.id) === ch);
    return window.TribeMsgSearch.jump({ id, ch, project: project || C.project(), kind: ch === 'general' ? 'general' : other ? 'dm' : 'channel', with: other ? other.id : '' });
  }
  function follow(hash) {
    const h = HASH.exec(hash); if (!h) return false;
    const [project, ch, id] = h.slice(1).map(decodeURIComponent);
    if (!(C.state().projects || []).some(p => p.id === project)) { toast(T('That message is in a project you are not in.')); return true; }
    go(ch, id, project); return true;
  }
  const fromHash = () => {
    if (!HASH.test(location.hash) || !C.connected() || !C.state().me) return;
    const h = location.hash; history.replaceState(null, '', location.pathname + location.search);   // so a reload, or pressing the same link again, works
    follow(h);
  };
  addEventListener('hashchange', fromHash);
  C.on('hello', () => setTimeout(fromHash, 400));   // after the app has picked its first screen
  document.addEventListener('click', e => {
    const t = e.target.closest ? e.target : null; if (!t) return;
    const chip = t.closest('.thr-chip'); if (chip) { e.preventDefault(); return open(window.TribeDM ? window.TribeDM.current() : 'general', chip.dataset.thread); }
    const a = t.closest('.msg a[href*="#/msg/"]'), h = a && HASH.exec(a.href);
    if (h && (C.state().projects || []).some(p => p.id === decodeURIComponent(h[1]))) { e.preventDefault(); follow(a.href); }   // a link to this tribe, whichever address it was copied from
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && at && !$('#msg-menu')) close(); });

  // ---------- the message menu (chatx.js) ----------
  const item = (act, ic, label) => `<button role="menuitem" data-act="${act}">${icon(ic)}${esc(T(label))}</button>`;
  function menuItems(m, ch) {
    const el = document.querySelector(`.chat:not(.hidden) .msg[data-id="${CSS.escape(m.id)}"]`);
    return (m.replyTo || (el && el.querySelector('.thr-chip')) ? item('th-open', 'i-chat', 'See replies') : '') + (home(ch) ? item('th-link', 'i-link', 'Copy link') : '');
  }
  async function menuAct(act, m, ch) {
    if (act === 'th-open') return open(ch, m.id);
    const u = await link(m, ch);
    try { await navigator.clipboard.writeText(u); toast(T('Link copied')); } catch { window.TribeUI.copy(u, 'Copy this link'); }
  }
  window.TribeThreads = { open, close, mark, go, menuItems, menuAct, link };
})();
