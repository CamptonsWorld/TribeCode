// Changes: what every agent changed, and what is waiting (server/aichanges.js; wave 7 of
// docs/AI-HELPERS-AND-OVERSIGHT.md). A view of the Agents page (coord.js draws it for the 'changes' tab).
//   The agents   All first, then each agent with whose it is and how many changes wait. Yours come first.
//   The list      newest first: went in · waiting for an OK · sent back · needs a person, with the project, the
//                 number of files and when. A line marks what is new since you last looked.
//   One agent    its person, awake or asleep, and this week's totals.
//   Differences   a row opens the real differences in the Versions sheet (versions.js), where Restore and Approve live.
//   Deciding      on the row itself (docs/AGENTS-AREA.md): Approve or Ask for changes on what waits, Undo on what went
//                 in (that one change; what came after it stays), each only for who may.
//   Catching up   a line at the top says what happened since you last looked, by whom.
//   Moving        J and K (or the arrows) step through the list, Enter opens the one you are on.
// It records nothing new. Public: window.TribeAIChanges = { render(el), open() }
(function () {
  'use strict';
  const C = () => window.TribeClient;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = (s, v) => { let t = window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) || s : s; if (v) for (const k in v) t = t.split('{' + k + '}').join(v[k]); return t; };
  const toast = m => window.TribeApp && window.TribeApp.toast && window.TribeApp.toast(m);
  const ago = iso => { const s = (Date.now() - Date.parse(iso)) / 1000; if (!isFinite(s)) return ''; if (s < 60) return T('now'); if (s < 3600) return T('{n} min ago', { n: Math.floor(s / 60) }); if (s < 86400) return T('{n} h ago', { n: Math.floor(s / 3600) }); return T('{n} d ago', { n: Math.floor(s / 86400) }); };
  const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const STATE = { in: 'Went in', waiting: 'Waiting for an OK', back: 'Sent back', clash: 'Needs a person', undone: 'Undone' };
  const SHOW = [['all', 'All'], ['waiting', 'Waiting'], ['in', 'Went in'], ['back', 'Sent back']];
  let st = { agent: '', show: 'all', project: '', at: 0, data: null, note: '', noteText: '' }, seenTimer = 0, root = null;

  const rowsOf = d => d.changes.filter(c => (!st.agent || c.agent === st.agent) && (!st.project || c.project === st.project) && (st.show === 'all' || c.state === st.show || (st.show === 'waiting' && c.state === 'clash')));
  const whose = a => (a.mine ? 'Yours' : `${a.ownerName}'s`);

  function whoHtml(d) {
    const waitingAll = d.changes.filter(c => c.state === 'waiting' || c.state === 'clash').length;
    const one = (id, name, sub, n, color) => `<button type="button" role="option" class="aich-ai${st.agent === id ? ' on' : ''}" data-aich-ai="${esc(id)}" aria-selected="${st.agent === id}">
      <span class="aich-dot" style="${color ? `background:${esc(color)}` : ''}" aria-hidden="true"></span><span class="aich-ai-t"><b>${esc(name)}</b><small>${esc(sub)}</small></span>${n ? `<span class="aich-n" title="${n} waiting">${n}</span>` : ''}</button>`;
    return `<div class="aich-who" role="listbox" aria-label="Agents">${one('', 'All agents', d.agents.length === 1 ? T('1 agent') : T('{n} agents', { n: d.agents.length }), waitingAll, '')}
      ${d.agents.map(a => one(a.id, a.name, `${whose(a)}${a.removed ? ' · removed' : a.paused ? ' · paused' : ''}`, a.counts.waiting, a.color)).join('')}</div>`;
  }
  function headHtml(d) {
    const a = st.agent && d.agents.find(x => x.id === st.agent);
    if (!a) return `<div class="aich-head"><h2>All agents</h2><p class="faint">Everything an AI changed in the projects you can see, newest first.</p></div>`;
    const awake = a.removed ? 'removed' : a.paused ? 'paused' : a.online ? 'awake' : 'asleep';
    return `<div class="aich-head"><h2>${esc(a.name)}</h2>
      <p class="faint"><span data-aich-awake="${awake}">${esc(a.mine ? 'Your agent' : `${a.ownerName}'s agent`)} · ${awake}</span> · This week: ${a.counts.in} went in, ${a.counts.waiting} waiting, ${a.counts.back} sent back, ${plural(a.counts.files, 'file')}</p>
      ${window.TribeAiCan && window.TribeAiCan.open && !a.removed ? `<button type="button" class="btn" data-aich-card="${esc(a.id)}">What it can do</button>` : ''}</div>`;
  }
  // what happened since you last looked, in one line: how many, by whom, and what of it waits
  function catchUp(d) {
    const seen = Date.parse(d.seen) || 0, l = seen ? d.changes.filter(c => Date.parse(c.at) > seen) : []; if (!l.length) return '';
    const who = [...new Set(l.map(c => c.agentName))], by = who.length <= 2 ? who.join(T(' and ')) : T('{n} agents', { n: who.length });
    const w = l.filter(c => c.state === 'waiting' || c.state === 'clash').length;
    return `<section class="aich-since" data-aich-since><b>${esc(l.length === 1 ? T('1 change since you last looked, by {who}', { who: by }) : T('{n} changes since you last looked, by {who}', { n: l.length, who: by }))}</b><span>${esc(w ? (w === 1 ? T('1 waits for an OK') : T('{n} wait for an OK', { n: w })) : T('Nothing in it waits for you'))}</span></section>`;
  }
  // what you can do with a change, beside its row
  function actsHtml(c) {
    const V = window.TribeAgentView; if (!V) return '';
    const b = (k, l, cls = '') => `<button type="button" class="btn sm${cls}" data-aich-do="${k}" data-id="${esc(c.id)}">${esc(T(l))}</button>`;
    const l = [c.state === 'waiting' && c.canDecide ? b('approve', 'Approve', ' primary') + b('changes', 'Ask for changes') : '', c.canUndo ? b('undo', 'Undo') : ''].join('');
    return l ? `<div class="aich-acts">${l}</div>${st.note === c.id ? V.noteForm(`data-aich-note="${esc(c.id)}"`) : ''}` : '';
  }
  function listHtml(d) {
    const rows = rowsOf(d), seen = Date.parse(d.seen) || 0;
    if (!d.agents.length) return `<div class="coord-empty"><b>No agent yet</b><span>When someone's agent changes something, it shows up here.</span></div><div class="aich-empty-acts"><button type="button" class="btn primary" data-aich-add>Add an agent</button></div>`;
    if (!rows.length) return `<div class="coord-empty"><b>${d.changes.length ? 'Nothing matches' : 'Nothing yet'}</b><span>${d.changes.length ? 'Try All, or another agent.' : 'When an agent saves a file in a project, it shows up in this list.'}</span></div>`;
    let marked = false;
    const out = [];
    const anyNew = seen && rows.some(c => Date.parse(c.at) > seen);
    if (anyNew) out.push(`<li class="aich-mark" data-aich-mark="new" role="presentation">New since you last looked</li>`);
    for (const c of rows) {
      if (anyNew && !marked && !(Date.parse(c.at) > seen)) { marked = true; out.push('<li class="aich-mark" data-aich-mark="old" role="presentation">Earlier</li>'); }
      const sub = [st.agent ? '' : `${c.agentName}${c.ownerName ? ` (${c.ownerName}'s)` : ''}`, d.projects.length > 1 || !st.project ? c.projectName : '', T(c.files === 1 ? '1 file' : '{n} files', { n: c.files || 0 }), ago(c.at)].filter(Boolean).join(' · ');
      out.push(`<li><button type="button" class="aich-row" data-aich-id="${esc(c.id)}">
        <span class="aich-pill" data-s="${c.state}">${STATE[c.state] || c.state}</span>
        <span class="aich-row-t"><b>${esc(window.TribeAgentView ? window.TribeAgentView.titleOf(c) : c.title || 'A change')}</b><small>${esc(sub)}${c.note ? ` · “${esc(c.note)}”` : ''}</small></span>
        <span class="aich-go" aria-hidden="true">See the differences</span></button>${actsHtml(c)}</li>`);
    }
    return `<ul class="aich-list" aria-label="Changes">${out.join('')}</ul><p class="aich-keys faint">J and K move through the list. Enter opens the differences.</p>`;
  }
  function html(d) {
    return `<div class="aich" data-aich>${whoHtml(d)}
      <section class="aich-main">${catchUp(d)}${headHtml(d)}
        <div class="aich-bar"><div class="aich-show" role="radiogroup" aria-label="Show">${SHOW.map(([k, l]) => `<button type="button" role="radio" class="aich-chip${st.show === k ? ' on' : ''}" data-aich-show="${k}" aria-checked="${st.show === k}">${l}</button>`).join('')}</div>
          ${d.projects.length > 1 ? `<select class="input aich-proj" data-aich-proj aria-label="Project"><option value="">Every project</option>${d.projects.map(p => `<option value="${esc(p.id)}"${st.project === p.id ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select>` : ''}
          <button type="button" class="btn aich-fresh" data-aich-refresh>Refresh</button></div>
        <div class="aich-body" data-aich-body>${listHtml(d)}</div></section></div>`;
  }

  function openChange(c) {
    const V = window.TribeVersions; if (!V || !V.open) return;
    V.open(c.project, c.kind === 'waiting' ? { waiting: c.key } : { sha: c.sha });
  }

  function wire(el) {
    const d = st.data, paint = () => { const swap = () => { el.innerHTML = html(st.data); wire(el); }; (window.TribeMotion && window.TribeMotion.swap ? window.TribeMotion.swap(swap) : swap()); };
    el.querySelectorAll('[data-aich-ai]').forEach(b => b.onclick = () => { st.agent = b.dataset.aichAi; paint(); });
    el.querySelectorAll('[data-aich-show]').forEach(b => b.onclick = () => { st.show = b.dataset.aichShow; paint(); });
    const pj = el.querySelector('[data-aich-proj]'); if (pj) pj.onchange = () => { st.project = pj.value; paint(); };
    const rf = el.querySelector('[data-aich-refresh]'); if (rf) rf.onclick = () => render(el);
    const add = el.querySelector('[data-aich-add]'); if (add) add.onclick = () => window.TribeInviteAgent && window.TribeInviteAgent.open && window.TribeInviteAgent.open();
    const card = el.querySelector('[data-aich-card]'); if (card) card.onclick = () => window.TribeAiCan.open(card.dataset.aichCard);
    const act = async (b, fn, done) => {
      const on = el.contains(document.activeElement), at = rows().findIndex(r => r.parentElement.contains(b)); b.disabled = true;
      try { await fn(); if (done) toast(T(done)); await render(el); } catch (e) { toast(e.message); if (b.isConnected) b.disabled = false; return; }
      const l = rows(), r = l[Math.min(at, l.length - 1)]; if (r && on && document.activeElement === document.body) r.focus({ preventScroll: true });   // the button you pressed is gone: J goes on from this place
    };
    el.querySelectorAll('[data-aich-do]').forEach(b => b.onclick = () => {
      const c = d.changes.find(x => x.id === b.dataset.id), V = window.TribeAgentView, k = b.dataset.aichDo; if (!c || !V) return;
      if (k === 'undo') return act(b, () => V.undo(c));
      if (k === 'approve') return act(b, () => V.decide({ key: c.key, project: c.project }, 'approve'), V.DONE.approve);
      st.note = st.note === c.id ? '' : c.id; st.noteText = ''; el.innerHTML = html(st.data); wire(el); const i = el.querySelector('[data-aich-note] input'); if (i) i.focus();
    });
    const nf = el.querySelector('[data-aich-note]');
    if (nf) {
      const i = nf.querySelector('input'); i.value = st.noteText; i.oninput = () => { st.noteText = i.value; };
      nf.onsubmit = e => { e.preventDefault(); const c = d.changes.find(x => x.id === nf.dataset.aichNote); if (c) act(nf.querySelector('button'), async () => { await window.TribeAgentView.decide({ key: c.key, project: c.project }, 'changes', i.value); st.note = st.noteText = ''; }, window.TribeAgentView.DONE.changes); };
    }
    const rows = () => [...el.querySelectorAll('.aich-row')];
    const byId = id => d.changes.find(c => c.id === id);
    rows().forEach(r => r.onclick = () => { const c = byId(r.dataset.aichId); if (c) openChange(c); });
    // J / K and the arrows step through the list (not while typing somewhere)
    el.onkeydown = e => {
      if (e.target.closest('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase(), down = k === 'j' || k === 'arrowdown', up = k === 'k' || k === 'arrowup'; if (!down && !up) return;
      const list = rows(); if (!list.length) return;
      const at = list.indexOf(document.activeElement), next = at < 0 ? (down ? 0 : list.length - 1) : Math.max(0, Math.min(list.length - 1, at + (down ? 1 : -1)));
      e.preventDefault(); list[next].focus(); list[next].scrollIntoView({ block: 'nearest' });
    };
  }

  async function render(el) {
    if (!el) return;
    root = el;
    if (!el.querySelector('[data-aich]')) el.innerHTML = '<div class="coord-empty"><span>Loading the changes…</span></div>';
    const d = await C().api('/ai-changes');
    if (!el.isConnected) return;
    st.data = d; if (st.agent && !d.agents.some(a => a.id === st.agent)) st.agent = ''; if (st.project && !d.projects.some(p => p.id === st.project)) st.project = '';
    window.TribeUI.calm(el, () => {
      if (!el.isConnected || window.TribeCoord.tab() !== 'changes') return;   // another tab was opened meanwhile
      const typing = el.querySelector('[data-aich-note] input') === document.activeElement && document.activeElement;
      el.innerHTML = html(st.data); wire(el);
      if (typing) { const i = el.querySelector('[data-aich-note] input'); if (i) i.focus(); }
    });
    // they have looked: the "new" line stays for this visit, and moves up the next time
    clearTimeout(seenTimer); seenTimer = setTimeout(() => { if (el.isConnected && el.querySelector('[data-aich]')) C().api('/ai-changes/seen', { method: 'POST', body: {} }).catch(() => {}); }, 1500);
  }
  // an undo brought back from its toast: the list on screen follows
  document.addEventListener('tribe-ai-changes', () => { if (root && root.isConnected && root.querySelector('[data-aich]')) render(root).catch(() => {}); });
  const open = (o = {}) => { if (o.agent !== undefined) st.agent = o.agent || ''; if (window.TribeCoord && window.TribeCoord.open) window.TribeCoord.open('changes'); };

  window.TribeAIChanges = { render, open };
})();
