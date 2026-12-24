// Flint's pane (docs/HOME-AND-FLINT-PANE.md, wave 1): with the tribe look on, the whole right panel is Flint.
//   Header      Flint's face, his name and one line saying where he thinks (flint.js keeps [data-flst] current). With
//               no AI the line is followed by "Give Flint a brain", the one place that asks for it. Clear and Hide.
//   For this    up to three things for the screen you're on, each one click (ask Flint, fill his box, start a note,
//   screen      or one of Home's insights). Folds, remembered per device.
//   Tabs        Flint · Tribe chat · My AI (sidechat.js), Flint first.
//   The talk    Flint's thread fills the rest, his composer at the bottom. An empty thread says hello (flintgreet.js).
// What used to stack above him moves out: Background helpers go to Agents (Working on), Connect your AI is Flint's
// "Give Flint a brain" line and the Dashboard's next step, notes are in For this screen, AI Insights become For this
// screen on Home. Phones are unchanged (Flint is a full-screen sheet). With the look off nothing here runs.
// Public: window.TribeFlintPane = { on(), items(view), refresh() }
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = s => (window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) || s : s);
  const ico = (id, sz = 16) => `<svg class="i" style="width:${sz}px;height:${sz}px" aria-hidden="true"><use href="#${id}"/></svg>`;
  const F = () => window.TribeFlint, H = () => window.TribeHub;
  const FOLD = 'tribecode.flintpane.forFolded';
  const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  const on = () => document.documentElement.classList.contains('session-tribe');
  const view = () => document.body.dataset.view || '';

  // ---------- what each screen offers ----------
  const toFlint = () => { if (window.TribeSideChat) try { window.TribeSideChat.tab('flint'); } catch {} };
  const ask = q => () => { toFlint(); if (F()) F().ask(q); };
  const fill = q => () => { toFlint(); if (F()) F().prefill(q); };
  const note = () => (H() && H().startNote ? H().startNote() : fill('note: ')());
  const NEXT = { icon: 'i-sparkle', label: 'What should I do next?', sub: 'Your task, and what is next for the tribe', run: ask('what should i do next?') };
  const NEWS = { icon: 'i-chat', label: 'Catch me up', sub: 'What changed while you were away', run: ask("what's new?") };
  const NOTE = { icon: 'i-quill', label: 'Start a note', sub: 'Lands in your files', run: note };
  const TASK = { icon: 'i-check', label: 'Make a task', sub: 'Straight onto the Work board', run: fill('task: ') };
  const BY_VIEW = {
    home: [NEXT, NEWS, NOTE],
    chat: [NEWS, { icon: 'i-search', label: 'What did we decide?', sub: 'Searches chat, notes and captures', run: fill('what did we decide about ') }, TASK],
    docs: [{ icon: 'i-doc', label: 'Write a doc', sub: 'A page, plan or write-up', run: fill('write a doc about ') }, { icon: 'i-grid', label: 'Make a sheet', sub: 'A table with working formulas', run: fill('make a sheet for ') }, NOTE],
    tasks: [NEXT, TASK, { icon: 'i-robot', label: 'Prompt for my agent', sub: 'Keeps it in your part of the code', run: ask('copy a prompt for my ai') }],
    designflow: [{ icon: 'i-canvas', label: 'Describe a screen', sub: 'Flint sketches it for you', run: fill('make a screen for ') }, { icon: 'i-spark', label: 'Grow my idea', sub: 'Turns a sentence into a plan', run: ask('grow my idea') }, NEXT],
  };
  function items(v) {
    v = v || view();
    if (v === 'hub') {
      const ins = H() && H().insightItems ? H().insightItems().filter(x => x.id !== 'h:model').slice(0, 2) : [];   // no AI: the header's own line says so
      const list = ins.map(x => ({ icon: x.kind === 'health' ? 'i-net' : x.kind === 'issue' ? 'i-bug' : 'i-sparkle', label: x.title, sub: x.label || '', run: x.run }));
      return [...list, { icon: 'i-sun', label: 'Plan my day', sub: 'Your tasks and meetings, in order', run: ask('plan my day') }, NOTE].slice(0, 3);
    }
    if (v === 'home' && window.TribeDashFresh && window.TribeDashFresh.on()) {   // a tribe's dashboard: Flint's Do this next lives here now (dashfresh.js)
      const DF = window.TribeDashFresh, ico0 = { changes: 'i-git', review: 'i-check', unread: 'i-chat', mine: 'i-play', creator: 'i-sparkle' };
      const sug = DF.suggestions().map(x => ({ icon: ico0[x.id] || 'i-sparkle', label: x.label, sub: x.sub, run: () => DF.run(x.act) }));
      return [...sug.slice(0, 2), NEXT, NEWS].filter((x, i, a) => a.findIndex(y => y.label === x.label) === i).slice(0, 3);
    }
    return (BY_VIEW[v] || [NEXT, NEWS]).slice(0, 3);
  }

  // ---------- the pane ----------
  let built = false, rows = [];
  function build() {
    const dock = $('#flint'), panel = $('#tour-room'); if (!dock || !panel) return false;
    document.body.classList.add('flp');
    dock.classList.add('flp-dock'); dock.classList.remove('folded');
    if (!dock.querySelector(':scope > .flp-head')) {
      const head = document.createElement('header'); head.className = 'flp-head';
      head.innerHTML = `<span class="flp-face"><img src="assets/flint.svg" alt="" width="28" height="28"></span>
        <div class="flp-id"><b class="flp-name">Flint</b><span class="fl-st flp-st" data-flst></span></div>
        <button type="button" class="fl-x flp-clear" title="${esc(T('Clear the thread'))}" aria-label="${esc(T('Clear the thread'))}" hidden>${ico('i-refresh', 15)}</button>
        <button type="button" class="fl-x flp-hide" title="${esc(T('Hide Flint'))}" aria-label="${esc(T('Hide Flint'))}">${ico('i-x', 15)}</button>`;
      const brain = document.createElement('button'); brain.type = 'button'; brain.className = 'flp-brain'; brain.hidden = true;
      brain.innerHTML = `${ico('i-brain', 14)}<span>${esc(T('Give Flint a brain'))}</span>`;
      brain.onclick = () => (window.TribeBrain ? window.TribeBrain.open() : window.TribeSettings && window.TribeSettings.open());
      const forBox = document.createElement('section'); forBox.className = 'flp-for'; forBox.setAttribute('aria-label', T('For this screen'));
      forBox.innerHTML = `<button type="button" class="flp-for-h" aria-expanded="true" aria-controls="flp-for-list"><span>${esc(T('For this screen'))}</span>${ico('i-chev', 14)}</button><div class="flp-for-list" id="flp-for-list"></div>`;
      dock.prepend(head); head.after(brain); brain.after(forBox);
      const old = dock.querySelector(':scope > .fl-head [data-flst]'); head.querySelector('[data-flst]').textContent = old ? old.textContent : '';
      head.querySelector('.flp-clear').onclick = () => { const c = $('#fl-clear'); if (c) c.click(); else if (F()) F().clear(); };
      head.querySelector('.flp-hide').onclick = () => { const t = $('#panel-toggle'); if (t) t.click(); else { const x = $('#panel-close'); if (x) x.click(); } };
      forBox.querySelector('.flp-for-h').onclick = () => setFold(!forBox.classList.contains('folded'));
      forBox.querySelector('.flp-for-list').addEventListener('click', e => { const b = e.target.closest('[data-flpi]'); if (!b) return; const it = rows[+b.dataset.flpi]; if (it && it.run) it.run(); });
      // the "no AI" line: flint.js marks [data-flst] .ok when a brain answers
      const st = head.querySelector('[data-flst]');
      const sync = () => { brain.hidden = st.classList.contains('ok'); head.querySelector('.flp-clear').hidden = !dock.classList.contains('has-msgs'); };
      new MutationObserver(sync).observe(st, { attributes: true, attributeFilter: ['class'] });
      new MutationObserver(sync).observe(dock, { attributes: true, attributeFilter: ['class'] });
      sync();
    }
    setFold(ls.get(FOLD, false) === true, true);
    built = true; refresh();
    return true;
  }
  function unbuild() {
    if (!built) return; built = false;
    document.body.classList.remove('flp');
    const dock = $('#flint'); if (dock) { dock.classList.remove('flp-dock'); dock.querySelectorAll(':scope > .flp-head, :scope > .flp-brain, :scope > .flp-for').forEach(e => e.remove()); }
  }
  function setFold(f, quiet) {
    const box = $('#flint .flp-for'); if (!box) return;
    box.classList.toggle('folded', f); box.querySelector('.flp-for-h').setAttribute('aria-expanded', String(!f));
    if (!quiet) ls.set(FOLD, f);
  }
  function refresh() {
    if (!built) return;
    const dock = $('#flint'); if (!dock) return;
    const list = dock.querySelector('.flp-for-list');
    rows = items();
    const sig = view() + '|' + rows.map(r => r.label).join('|');
    if (list && list.dataset.sig !== sig) {
      list.dataset.sig = sig;
      list.innerHTML = rows.map((r, i) => `<button type="button" class="flp-row" data-flpi="${i}">${ico(r.icon, 16)}<span class="flp-row-t"><b>${esc(T(r.label))}</b>${r.sub ? `<small>${esc(T(r.sub))}</small>` : ''}</span></button>`).join('');
    }
    // Background helpers: on Agents, under Working on
    const hp = $('#room-helpers'), work = $('#ao-work');
    if (hp && work && hp.nextElementSibling !== work) work.before(hp);
  }

  // ---------- when ----------
  function check() { if (on()) { if (!built || !$('#flint .flp-head')) build(); else refresh(); } else unbuild(); }
  let soon = 0; const later = () => { clearTimeout(soon); soon = setTimeout(check, 80); };
  new MutationObserver(later).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(later).observe(document.body, { attributes: true, attributeFilter: ['data-view'] });
  new MutationObserver(recs => { if (recs.some(r => [...r.addedNodes].some(n => n.nodeType === 1 && (n.id === 'flint' || n.id === 'room-helpers' || (n.querySelector && n.querySelector('#ao-work')))))) later(); })
    .observe(document.body, { childList: true, subtree: true });
  addEventListener('tribe:insights', later);
  addEventListener('tribe:dash-fresh', later);
  addEventListener('tribe-waiting', later);   // somebody's change waits for your OK (changes.js)
  check();

  window.TribeFlintPane = { on: () => built, items, refresh: check };
})();
