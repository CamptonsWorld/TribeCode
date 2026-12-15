// Side chat (meeting mode): the right panel's Flint dock gets three tabs, so the group chat is there wherever Flint is.
//   Flint  Flint's own thread, as before (app/ui/flint.js), first and the default
//   Tribe chat  the project's group chat (everyone, Flint and the office pets), with request cards you can vote on in place
//   My AI  your own helper (your office pet or your connected Claude): its messages, and yours to it
// The host or an admin also gets "Bring everyone to Preview / Design Studio": everyone's app goes there, each with a
// "Stay here" undo (server: POST /api/bring, a `bring` event to the project).
// Public: window.TribeSideChat = { tab(name), bring(view) }.
(function () {
  const C = window.TribeClient; if (!C) return;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (m, k, a) => (window.TribeApp && window.TribeApp.toast ? window.TribeApp.toast(m, k, a) : console.log(m));
  const KEY = 'tribe.sidechat.tab';
  const ls = { get: c => { try { return localStorage.getItem(KEY + '.' + c); } catch { return null; } }, set: (c, v) => { try { localStorage.setItem(KEY + '.' + c, v); } catch {} } };
  const st = () => C.state() || {};
  const me = () => st().me || {};
  const members = () => st().members || [];
  const member = id => members().find(m => m.id === id);
  const lead = () => me().role === 'host' || me().role === 'admin';
  const first = n => String(n || '').split(/\s+/)[0];
  // your helper: the AI helper you connected (your Claude) first, else the pet you brought
  const myAi = () => { const mine = members().filter(m => m.role === 'agent' && m.owner && m.owner === me().id && !m.removed && !m.office); return mine.find(m => !m.pet) || mine[0] || null; };   // the office's own pets are everyone's, not yours
  const nameOf = id => id === 'flint' ? 'Flint' : id === 'tribecode' ? 'TribeCode' : (() => { const m = member(id); if (!m) return 'someone'; if (m.role === 'agent' && !m.pet && member(m.owner)) return `${first(member(m.owner).name)}'s Claude`; return m.name; })();
  const colorOf = id => id === 'flint' ? 'var(--ember, var(--accent))' : (member(id) || {}).color || 'var(--faint)';

  // Where the tabs go: the right panel's dock (#flint) and Flint beside the preview, the Design Studio and the
  // website designer (.flint-mount, Flint first so its own tools stay in front). Each place remembers its own tab.
  const PLACES = '#flint, .flint-mount[data-flctx="preview"], .flint-mount[data-flctx="canvas"], .flint-mount[data-flctx="designer"]';
  const ctxOf = h => h.id === 'flint' ? 'dock' : h.dataset.flctx;
  const tabs = {};
  const tabOf = h => { const c = ctxOf(h); if (tabs[c]) return tabs[c]; const s = ls.get(c); return (tabs[c] = s === 'flint' || s === 'main' || (s === 'ai' && myAi()) ? s : 'flint'); };   // Flint first everywhere (docs/HOME-AND-FLINT-PANE.md)
  let msgs = [], loaded = false, loading = null;

  async function load() {
    if (loading) return loading;
    loading = (async () => {
      try { const r = await C.api('/chat/general?limit=40'); msgs = (r.messages || []).filter(m => m && !m.deleted && !m.enc); loaded = true; } catch { msgs = []; }
      loading = null; draw();
    })();
    return loading;
  }

  function line(m) {
    const who = nameOf(m.by), c = colorOf(m.by), mine = m.by === me().id;
    const face = m.by === 'flint' ? '<img class="sc-av sc-flint" src="assets/flint.svg" alt="" width="20" height="20">' : `<span class="sc-av" style="--c:${esc(c)}">${esc(first(who).slice(0, 1).toUpperCase())}</span>`;
    const body = m.vote && window.TribeVotes ? window.TribeVotes.card(m, 'general') : `<div class="sc-t">${esc(m.text || (m.media ? 'Picture' : ''))}</div>`;
    return `<div class="sc-msg${mine ? ' mine' : ''}${m.vote ? ' has-vote' : ''}" data-id="${esc(m.id)}">${face}<div class="sc-b"><b class="sc-n">${esc(who)}</b>${body}</div></div>`;
  }
  function shown(tab) {
    if (tab !== 'ai') return msgs.slice(-40);
    const a = myAi(); if (!a) return [];
    const tag = new RegExp(`@${first(a.name).replace(/[^\w-]/g, '')}\\b`, 'i');
    return msgs.filter(m => m.by === a.id || (m.by === me().id && tag.test(m.text || '')) || (m.vote && m.vote.request && m.vote.request.pet === a.id)).slice(-40);
  }

  function draw() { document.querySelectorAll(PLACES).forEach(drawIn); }
  function drawIn(h) {
    const a = myAi();
    let tab = tabOf(h); if (tab === 'ai' && !a) tab = tabs[ctxOf(h)] = 'main';
    let bar = h.querySelector(':scope > .sc-tabs');
    if (!bar) {
      bar = document.createElement('div'); bar.className = 'sc-tabs'; bar.setAttribute('role', 'tablist'); bar.setAttribute('aria-label', 'Chat');
      const head = h.querySelector(':scope > .fl-head, :scope > .flm-head'); if (head) head.after(bar); else h.prepend(bar);
      bar.addEventListener('click', e => { const b = e.target.closest('[data-sct]'); if (b) setTab(b.dataset.sct, h); });
    }
    const sig = tab + '|' + (a ? a.id + a.name : '');
    if (bar.dataset.sig !== sig) {
      bar.dataset.sig = sig;
      bar.innerHTML = [['flint', 'Flint'], ['main', 'Tribe chat'], ...(a ? [['ai', first(a.name) || 'My AI']] : [])]
        .map(([k, l]) => `<button type="button" role="tab" class="sc-tab${tab === k ? ' on' : ''}" data-sct="${k}" aria-selected="${tab === k}">${esc(l)}</button>`).join('');
    }
    h.classList.toggle('sc-chat', tab !== 'flint');
    let pane = h.querySelector(':scope > .sc-pane');
    if (tab === 'flint') { if (pane) pane.hidden = true; return; }
    if (!pane) {
      pane = document.createElement('div'); pane.className = 'sc-pane';
      pane.innerHTML = `<div class="sc-bring" hidden><span>Bring everyone to</span><button type="button" class="sc-k" data-bring="preview">Preview</button><button type="button" class="sc-k" data-bring="canvas">Design Studio</button></div>
        <div class="sc-list" role="log" aria-live="polite" aria-label="Group chat"></div>
        <form class="fl-bar sc-form" autocomplete="off"><input class="fl-in sc-in" aria-label="Message"><button class="fl-ic fl-send" title="Send" aria-label="Send"><svg class="i" viewBox="0 0 24 24" style="width:16px;height:16px" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button></form>`;
      bar.after(pane);
      pane.querySelector('.sc-form').addEventListener('submit', e => { e.preventDefault(); sendNow(h); });
      pane.addEventListener('click', e => { const b = e.target.closest('[data-bring]'); if (b) bring(b.dataset.bring); });
    }
    pane.hidden = false;
    pane.querySelector('.sc-bring').hidden = !lead();
    const inp = pane.querySelector('.sc-in');
    inp.placeholder = tab === 'ai' ? `Ask ${first(a.name)}…` : 'Message everyone · @flint to ask Flint';
    if (!loaded && C.hasToken && C.hasToken()) { load(); return; }   // no tribe yet (or the demo was left): nothing to fetch, the empty line shows
    const list = pane.querySelector('.sc-list'), rows = shown(tab);
    const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
    list.innerHTML = rows.length ? rows.map(line).join('') : `<p class="sc-empty">${tab === 'ai' ? `Say something to ${esc(first(a.name))}. Ask for a change and it becomes a card everyone can approve.` : 'No messages yet. Say hi, or ask @flint for a change.'}</p>`;
    if (atEnd || !list.dataset.seen) { list.scrollTop = list.scrollHeight; list.dataset.seen = '1'; }
  }

  function setTab(k, h) {
    h = h || document.querySelector('#flint'); if (!h) return;
    tabs[ctxOf(h)] = k; ls.set(ctxOf(h), k); drawIn(h);
    const i = h.querySelector(k === 'flint' ? ':scope > .fl-bar .fl-in' : '.sc-in'); if (i) i.focus();
  }

  async function sendNow(h) {
    const inp = h.querySelector('.sc-in'); if (!inp) return;
    let text = inp.value.trim(); if (!text) return;
    const a = myAi();
    if (tabOf(h) === 'ai' && a && !new RegExp(`@${first(a.name).replace(/[^\w-]/g, '')}\\b`, 'i').test(text)) text = `@${first(a.name).toLowerCase()} ${text}`;
    inp.value = '';
    try { await C.api('/chat/general', { method: 'POST', body: { text } }); } catch (e) { inp.value = text; toast(e.message); }
  }

  // ---------- bring everyone along ----------
  const PLACE = { preview: 'the preview', canvas: 'the Design Studio', chat: 'Messages' };
  async function bring(view) {
    try { await C.api('/bring', { method: 'POST', body: { view } }); go(view); toast(`Everyone is going to ${PLACE[view]}.`); } catch (e) { toast(e.message); }
  }
  function go(view) {
    const S = window.TribeShell;
    if (view === 'preview') { if (window.TribePreview) window.TribePreview.open(); }
    else if (S) S.go(view);
  }
  function brought(m) {
    if (!m || m.by === me().id || m.project !== C.project()) return;
    const S = window.TribeShell, was = S && S.current ? S.current() : null, view = m.view;
    go(view);
    toast(`${first(m.name) || 'The host'} brought everyone to ${PLACE[view] || 'a screen'}.`, 'info', { label: 'Stay here', run: () => { if (view === 'preview') { const x = $('#preview-close'); if (x) x.click(); } if (was && S && was !== view) S.go(was); } });
  }

  // ---------- live ----------
  C.on('ws', m => {
    if (!m) return;
    if (m.type === 'bring') return brought(m);
    if ((m.type === 'chat' || m.type === 'chat-update') && m.channel === 'general' && m.message) {
      const i = msgs.findIndex(x => x.id === m.message.id);
      if (m.message.deleted) { if (i >= 0) msgs.splice(i, 1); }
      else if (i >= 0) msgs[i] = m.message; else if (m.type === 'chat') msgs.push(m.message);
      if (msgs.length > 120) msgs = msgs.slice(-80);
      draw();
    }
  });
  C.on('hello', () => { loaded = false; setTimeout(draw, 0); });
  C.on('presence', () => draw());
  C.on('project', () => { loaded = false; msgs = []; draw(); });
  // a Flint panel opened (the preview, the Design Studio, the website designer): give it the tabs too
  let t = 0;
  new MutationObserver(recs => { if (t) return; if (!recs.some(r => [...r.addedNodes].some(n => n.nodeType === 1 && (n.matches('.flint-mount, #flint') || n.querySelector('.flint-mount, #flint'))))) return; t = setTimeout(() => { t = 0; draw(); }, 60); })
    .observe(document.body, { childList: true, subtree: true });
  draw();

  window.TribeSideChat = { tab: setTab, bring, current: h => tabOf(h || document.querySelector('#flint')) };
})();
