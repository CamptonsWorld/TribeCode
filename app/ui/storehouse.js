// The storehouse (docs/WORK-BOARD-PLAN.md, wave 2; server/storehouse.js): the Work board's last chip. Everything the
// project has made and decided, grouped into iterations. Each released request is a numbered version of the project
// (what changed, who asked, who approved, who built it, and the saved version it points to). A lead closes the open
// iteration with a name; that name is put on the newest saved version in History, and the last close can be undone.
// Looking back and going back happen in History (app/ui/versions.js), which this opens on the right version: the
// storehouse never restores anything itself.
// It reuses the Work board's row look (.ln-row in lanes.css); only the top line and the iteration folds are its own.
// Public: window.TribeStorehouse = { mount(el, { project, canLead }), refresh(), data() }
(function () {
  'use strict';
  const C = window.TribeClient; if (!C) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n, s = 15) => (window.TribeIcons ? window.TribeIcons.svg(n, s, 'ln-i') : '');
  const toast = (m, k) => window.TribeApp && window.TribeApp.toast && window.TribeApp.toast(m, k);
  const first = n => String(n || '').trim().split(/\s+/)[0] || '';
  const names = l => (l.length <= 2 ? l.join(' and ') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
  const plural = (n, w, ws) => `${n} ${n === 1 ? w : ws || w + 's'}`;
  const day = t => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
  const ICON = { version: 'shelf', decision: 'vote', task: 'check', bug: 'bug', plan: 'map', milestone: 'flag' };
  const WORD = { version: ['version'], decision: ['decision'], task: ['task done', 'tasks done'], bug: ['bug fixed', 'bugs fixed'], plan: ['plan change'], milestone: ['milestone'] };
  const OPENKEY = 'tribecode.storehouse.open';
  let host = null, opt = {}, d = null, sig = '', loading = null;
  const openSet = () => { try { return new Set(JSON.parse(sessionStorage.getItem(OPENKEY) || '["now"]')); } catch { return new Set(['now']); } };
  const keepOpen = set => { try { sessionStorage.setItem(OPENKEY, JSON.stringify([...set])); } catch {} };

  async function load() {
    if (!host || !host.isConnected) return;
    if (loading) return loading;
    loading = (async () => { try { d = await C.api('/lanes/storehouse'); } catch (e) { d = { error: e.message }; } draw(); })().finally(() => { loading = null; });
    return loading;
  }
  const counts = c => Object.keys(WORD).filter(k => c[k]).map(k => plural(c[k], ...WORD[k])).join(' · ');

  function rowHtml(e) {
    const title = e.kind === 'version' ? `Version ${e.n}: ${e.title}` : e.title;
    const meta = (e.kind === 'version'
      ? [e.askedBy ? `${first(e.askedBy)} asked` : '', e.approvedBy && e.approvedBy.length ? `${names(e.approvedBy.map(first))} approved` : '', e.builtBy ? `${first(e.builtBy)} built it` : '', e.files ? `${plural(e.files, 'file')} changed` : '', day(e.at)]
      : e.kind === 'decision' ? [e.counts, e.byName ? (e.how === 'vote' ? `${first(e.byName)} asked` : first(e.byName)) : '', day(e.at)]
      : e.kind === 'task' ? [e.byName ? `done by ${first(e.byName)}` : 'done', day(e.at)]
      : e.kind === 'bug' ? [e.byName ? `fixed by ${first(e.byName)}` : 'fixed', day(e.at)]
      : [e.byName ? `by ${first(e.byName)}` : '', day(e.at)]).filter(Boolean).join(' · ');
    const acts = e.kind === 'version' ? (e.sha ? `<button type="button" class="btn sm" data-sth-see="${esc(e.sha)}">See what changed</button>` : `<span class="ln-state">No saved version</span>`) : '';
    return `<article class="ln-row sth-row" role="listitem" data-ln="${esc(e.kind)}" data-sth-kind="${esc(e.kind)}" data-id="${esc(e.id)}">
      <span class="ln-ico" aria-hidden="true">${ic(ICON[e.kind] || 'list', 16)}</span>
      <div class="ln-main"><b class="ln-t">${esc(title)}</b>
        <span class="ln-meta">${e.result ? `<span class="ln-lane ln-result">${esc(e.result)}</span>` : ''}<span>${esc(meta)}</span>${e.short ? `<code class="sth-id" title="The saved version this points to">${esc(e.short)}</code>` : ''}${e.link ? `<button type="button" class="linkish ln-see" data-sth-chat="${esc(e.link.channel)}/${esc(e.link.msgId)}">See in chat</button>` : ''}</span></div>
      <div class="ln-acts">${acts}</div></article>`;
  }
  function iterHtml(it, i, open) {
    const c = counts(it.counts), n = it.entries.length;
    const span = it.open ? (it.start ? `since ${day(it.start)}` : 'so far') : `${it.start ? `${day(it.start)} to ` : 'until '}${day(it.end)}`;
    const foot = [it.saves ? `The files were saved ${plural(it.saves, 'time')} in this stretch.` : '', it.more ? `${plural(it.more, 'older thing')} not shown.` : ''].filter(Boolean).join(' ');
    const closedLine = it.open ? '' : `<p class="faint sth-closed">Closed${it.closedByName ? ` by ${esc(first(it.closedByName))}` : ''} on ${esc(day(it.end))}.${it.sha ? (it.named ? ` The project as it was then is kept in History as “${esc(it.name)}”.` : ' The project as it was then is kept in History.') : ''}</p>`;
    const btns = it.open
      ? (d.can && d.can.close ? `<button type="button" class="btn sm" id="sth-close">${ic('flag', 14)}Close this iteration</button>` : '')
      : `${it.sha ? `<button type="button" class="btn sm" data-sth-see="${esc(it.sha)}">Open it in History</button>` : ''}${i === (d.iterations[0].open ? 1 : 0) && d.can && d.can.undo ? `<button type="button" class="btn sm" id="sth-undo">Undo close</button>` : ''}`;
    return `<details class="sth-it" data-it="${esc(it.id)}"${open.has(it.id) ? ' open' : ''}>
      <summary class="sth-sum"><span class="sth-chev" aria-hidden="true">${ic('chev', 14)}</span><b class="sth-name">${it.open ? `Now · ${esc(it.name)}` : esc(it.name)}</b><span class="sth-span">${esc([span, c || 'nothing yet'].join(' · '))}</span></summary>
      <div class="sth-body">${closedLine}${btns ? `<div class="sth-btns">${btns}</div>` : ''}
        ${n ? `<div class="ln-list" role="list">${it.entries.map(rowHtml).join('')}</div>` : `<p class="faint ln-none">${it.open ? 'Nothing in this iteration yet. A released request, a decision, a finished task or a fixed bug lands here by itself.' : 'Nothing was finished in this iteration.'}</p>`}
        ${foot ? `<p class="faint sth-foot">${esc(foot)}</p>` : ''}</div></details>`;
  }
  function draw() {
    if (!host || !host.isConnected) return;
    if (!d) { host.innerHTML = '<p class="faint ln-none">Opening the storehouse…</p>'; return; }
    if (d.error) { host.innerHTML = `<p class="faint ln-none">${esc(d.error)}</p>`; return; }
    const s = JSON.stringify(d); if (s === sig && host.firstChild) return; sig = s;
    const t = d.totals, h = d.history || {}, open = openSet();
    const line = [counts(t), t.saves ? plural(t.saves, 'save') : ''].filter(Boolean).join(' · ');
    const histLine = h.kind ? (h.latest ? `The files were last saved ${day(h.latest.at)}${h.dirty ? `, and ${plural(h.dirty, 'file')} changed since` : ''}.` : 'The files have no saved version yet.') : 'This project has no folder yet, so there are no saved versions of files to go back to. Everything else is still kept here.';
    host.innerHTML = `<section class="sth-top" aria-labelledby="sth-h"><div class="sth-top-main"><span class="eyebrow">Storehouse</span><h2 class="sth-h" id="sth-h">Everything ${esc(d.name)} has made and decided</h2>
        <p class="sth-line" id="sth-totals">${esc(line || 'Nothing is kept yet.')}</p><p class="faint sth-hist" id="sth-hist">${esc(histLine)}</p></div>
        ${h.kind ? `<button type="button" class="btn sm" id="sth-history">${ic('clock', 14)}Open History</button>` : ''}</section>
      <div class="sth-its" id="sth-its">${d.iterations.map((it, i) => iterHtml(it, i, open)).join('')}</div>`;
    wire();
  }
  const pid = () => opt.project || (C.project && C.project()) || '';
  function seeVersion(sha) { const V = window.TribeVersions; if (V && V.open) V.open(pid(), { sha }); else toast('History is still loading.'); }
  function wire() {
    host.querySelectorAll('.sth-it').forEach(el => el.addEventListener('toggle', () => { const o = openSet(); if (el.open) o.add(el.dataset.it); else o.delete(el.dataset.it); keepOpen(o); }));
    host.querySelectorAll('[data-sth-see]').forEach(b => b.onclick = () => seeVersion(b.dataset.sthSee));
    host.querySelectorAll('[data-sth-chat]').forEach(b => b.onclick = () => { const [ch, id] = b.dataset.sthChat.split('/'); if (window.TribeLanes && window.TribeLanes.jump) window.TribeLanes.jump(ch, id); });
    const hi = host.querySelector('#sth-history'); if (hi) hi.onclick = () => { const V = window.TribeVersions; if (V && V.open) V.open(pid()); };
    const cl = host.querySelector('#sth-close'); if (cl) cl.onclick = closeSheet;
    const un = host.querySelector('#sth-undo'); if (un) un.onclick = async () => { un.disabled = true; try { const r = await C.api('/lanes/storehouse/iterations/last', { method: 'DELETE' }); toast(`“${r.undone}” is open again.`, 'ok'); sig = ''; await load(); } catch (e) { toast(e.message, 'err'); un.disabled = false; } };
  }
  function closeSheet() {
    const now = (d.iterations || []).find(it => it.open) || { name: 'Iteration' }, h = d.history || {};
    const sh = window.TribeUI.sheet({ kind: 'decision', eyebrow: 'Storehouse', title: 'Close this iteration', id: 'sth-sheet',
      body: `<label class="ln-flag-l"><span class="faint">Its name</span><input class="input" id="sth-name" maxlength="60" value="${esc(now.name)}" autocomplete="off"></label>
        <p class="faint sth-note">${h.latest ? 'The newest saved version of the files gets this name in History, so the project can be put back to this point later.' : 'There is no saved version of the files yet, so only the list is kept.'} A new iteration starts now. You can undo this.</p>`,
      foot: '<button type="button" class="btn" id="sth-no">Cancel</button><button type="button" class="btn primary" id="sth-go">Close it</button>' });
    const inp = sh.el.querySelector('#sth-name'), go = sh.el.querySelector('#sth-go');
    const run = async () => {
      go.disabled = true;
      try { const r = await C.api('/lanes/storehouse/iterations', { method: 'POST', body: { name: inp.value.trim() } }); sh.close(); toast(`“${r.iteration.name}” is closed. A new iteration starts now.`, 'ok'); const o = openSet(); o.add('now'); o.add(r.iteration.id); keepOpen(o); sig = ''; await load(); }
      catch (e) { toast(e.message, 'err'); go.disabled = false; }
    };
    go.onclick = run; sh.el.querySelector('#sth-no').onclick = () => sh.close();
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); run(); } };
    setTimeout(() => { try { inp.select(); } catch {} }, 60);
  }

  function mount(el, o = {}) {
    if (!el) return;
    if (host !== el) { host = el; sig = ''; d = null; }
    opt = o; draw(); return load();
  }
  if (C.on) {
    C.on('ws', m => { if (!m || !host || !host.isConnected) return; if (['storehouse', 'lanes', 'versions', 'task', 'bug', 'milestones'].includes(m.type) || (m.type === 'chat-update' && m.message && m.message.vote)) { clearTimeout(load.t); load.t = setTimeout(load, 400); } });
    C.on('project', () => { d = null; sig = ''; });
  }
  window.TribeStorehouse = { mount, refresh: () => { sig = ''; return load(); }, data: () => d };
})();
