// A tribe's dashboard, freshened (wave 3 of docs/HOME-AND-FLINT-PANE.md). With the Test look on (html.session-tribe):
//   - here now: the faces of who is in this tribe right now, and agents working (teal ring), beside the name
//   - the work, clear: Doing now · Up next · Done this week, each row with who has it, Take it on untaken work
//   - What's happening: the last few changes, newest on top, five at most; new ones fade in once
//   - Flint's card leaves the page: its Do this next is in Flint's pane (For this screen, flintpane.js reads
//     TribeDashFresh.suggestions()); the one next setup step stays, at the top of this block
// The old look keeps Flint's card (flintdash.js) untouched. projects.js calls mount() after each overview redraw.
//
// Public: window.TribeDashFresh = { on(), mount(root, ctx), refresh(), suggestions(), ctx() }
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const C = () => window.TribeClient, App = () => window.TribeApp, FD = () => window.TribeFlintDash;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const t = s => (window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) || s : s);
  const ico = (n, s = 14) => `<svg class="i" width="${s}" height="${s}" aria-hidden="true"><use href="#${n}"/></svg>`;
  const on = () => document.documentElement.classList.contains('session-tribe');
  const WEEK = 7 * 864e5, MAX = 4;
  const ago = iso => {
    const s = (Date.now() - Date.parse(iso)) / 1000; if (!isFinite(s) || s < 0) return '';
    return s < 60 ? t('just now') : s < 3600 ? `${Math.round(s / 60)} min` : s < 86400 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 86400)} d`;
  };

  let live = null, seen = new Set(), tasks = [];
  const members = () => ((C() && C().state && C().state().members) || []);
  const meId = () => (live && live.meId) || ((C() && C().state && C().state().me) || {}).id;
  const face = m => window.TribeProfiles && window.TribeProfiles.avatar ? window.TribeProfiles.avatar(m, 'dfr-av') : `<span class="pf-av dfr-av">${esc(([...String(m.name || '?')][0] || '?').toUpperCase())}</span>`;

  // ---------- here now ----------
  function hereList() {
    if (!live) return [];
    const pid = live.p.id, out = [];
    for (const m of members()) if (m.online && m.project === pid && m.role !== 'spectator') out.push({ m, work: m.role === 'agent' && m.state === 'work' });
    for (const a of (live.d && live.d.agents) || []) if (!out.some(x => x.m.name === a.name)) out.push({ m: { id: a.id || '', name: a.name, role: 'agent' }, work: true });
    return out;
  }
  function hereHtml() {
    const list = hereList(); if (!list.length) return '';
    const names = list.map(x => x.m.name + (x.m.id === meId() ? ` (${t('you')})` : '')).join(', ');
    return `<span class="dfr-here" role="group" aria-label="${esc(t('Here now') + ': ' + names)}"><span class="dfr-here-l">${esc(t('Here now'))}</span>${list.slice(0, 6).map(x =>
      `<button type="button" class="dfr-here-f${x.m.role === 'agent' ? ' ai' : ''}${x.work ? ' work' : ''}" data-dfr-who="${esc(x.m.id)}" title="${esc(x.m.name + (x.m.where ? ' · ' + x.m.where : x.work ? ' · ' + t('working') : ''))}">${face(x.m)}<i class="dfr-on" aria-hidden="true"></i></button>`).join('')}${list.length > 6 ? `<span class="dfr-here-more">+${list.length - 6}</span>` : ''}</span>`;
  }

  // ---------- the work ----------
  const owner = x => x.assignee ? members().find(m => m.id === x.assignee) || { id: x.assignee, name: x.assigneeName || '' } : null;
  function cols() {
    const live0 = tasks.filter(x => !x.archived && x.status !== 'declined');
    const by = (a, b) => (a.order || 0) - (b.order || 0) || String(a.created || '').localeCompare(String(b.created || ''));
    const doing = live0.filter(x => x.status === 'doing' || x.status === 'review').sort(by);
    const next = live0.filter(x => x.status !== 'done' && x.status !== 'doing' && x.status !== 'review').sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || by(a, b));
    const done = live0.filter(x => x.status === 'done' && Date.now() - Date.parse(x.updated || x.created || 0) < WEEK).sort((a, b) => String(b.updated || '').localeCompare(String(a.updated || '')));
    return [
      { k: 'doing', label: t('Doing now'), list: doing, none: t('Nobody is on anything yet') },
      { k: 'next', label: t('Up next'), list: next, none: t('Nothing waiting') },
      { k: 'done', label: t('Done this week'), list: done, none: t('Nothing finished yet this week') },
    ];
  }
  function rowHtml(x, k) {
    const o = owner(x), mine = o && o.id === meId();
    const who = o ? `<span class="dfr-who">${face(o)}<span>${esc(mine ? t('You') : o.name || t('Someone'))}</span></span>`
      : k === 'done' ? '' : `<button type="button" class="btn sm dfr-take" data-dfr-take="${esc(x.id)}">${esc(t('Take it'))}</button>`;
    return `<li class="dfr-task k-${k}${seen.has(x.id) ? '' : ' fresh'}" data-dfr-task="${esc(x.id)}"><button type="button" class="dfr-tt" data-dfr-open="${esc(x.id)}" title="${esc(x.title)}">${k === 'done' ? ico('i-check', 13) : ''}<span>${esc(x.title)}</span></button>${who}</li>`;
  }
  function workHtml() {
    const cs = cols(), any = cs.some(c => c.list.length);
    const body = any ? `<div class="dfr-cols">${cs.map(c => `<div class="dfr-col k-${c.k}"><h3 class="dfr-col-h"><span>${esc(c.label)}</span>${c.list.length ? `<b>${c.list.length}</b>` : ''}</h3>
        ${c.list.length ? `<ul class="dfr-list">${c.list.slice(0, MAX).map(x => rowHtml(x, c.k)).join('')}</ul>${c.list.length > MAX ? `<p class="dfr-more">${esc(t('and {n} more').replace('{n}', c.list.length - MAX))}</p>` : ''}` : `<p class="dfr-none">${esc(c.none)}</p>`}</div>`).join('')}</div>`
      : `<p class="dfr-calm">${esc(t('No tasks yet. Add the first small thing to build.'))}</p>`;
    return `<section class="sec dfr-sec dfr-work" id="dfr-work" aria-labelledby="dfr-work-t"><div class="sec-head"><span class="eyebrow">${esc(t('The work'))}</span><h2 id="dfr-work-t">${esc(t("Who's on what"))}</h2>
      <button type="button" class="linkish dfr-board" id="dfr-board">${esc(any ? t('Open the Work board') : t('Add a task'))}</button></div>${body}</section>`;
  }

  // ---------- what's happening ----------
  const TONE = { person: '--peer', agent: '--live', wait: '--amber', change: '--peer', task: '--live', doc: '--peer', commit: '--ember' };
  function feed() { return live && FD() && FD().updates ? FD().updates({ ...live, max: 5 }) : []; }
  function feedHtml() {
    const list = feed();
    const body = list.length ? `<ul class="dfr-feed">${list.map(u => { const key = u.t + '|' + (u.at || ''); const f = !seen.has(key); seen.add(key);
      return `<li class="dfr-ev${f ? ' fresh' : ''}" style="--t:var(${TONE[u.k] || '--muted'})"><i class="dfr-ev-dot" aria-hidden="true"></i><span class="dfr-ev-t">${esc(u.t)}</span>${u.at ? `<time datetime="${esc(u.at)}">${esc(ago(u.at))}</time>` : ''}</li>`; }).join('')}</ul>`
      : `<p class="dfr-calm">${esc(t('Quiet right now. Changes show up here as they happen.'))}</p>`;
    return body;
  }
  function happeningHtml() {
    return `<section class="sec dfr-sec dfr-happen" id="dfr-happen" aria-labelledby="dfr-happen-t"><div class="sec-head"><span class="eyebrow">${esc(t('Lately'))}</span><h2 id="dfr-happen-t">${esc(t("What's happening"))}</h2></div><div id="dfr-feed" aria-live="polite">${feedHtml()}</div></section>`;
  }

  // ---------- mount ----------
  function mount(root, ctx) {
    live = ctx; tasks = (ctx && ctx.tasks) || [];
    if (!on() || !root) return;
    const fd = root.querySelector('#pj-flint-slot');
    const anchor = fd || root.querySelector('.pj-duo-wrap'); if (!anchor) return;
    let box = root.querySelector('#pj-fresh');
    if (box) redraw(box);   // this part of the page stood still (dashstill.js)
    else { box = document.createElement('div'); box.id = 'pj-fresh'; box.className = 'dfr'; anchor.after(box); box.innerHTML = `<div class="dfr-step-slot"></div>${workHtml()}${happeningHtml()}`; }
    if (fd) fd.hidden = true;   // Flint's card: its Do this next is in Flint's pane now
    const step = fd && fd.querySelector('#pj-check'); if (step) box.querySelector('.dfr-step-slot').replaceChildren(step);   // the one next setup step stays
    // here now, beside the name
    const meta = root.querySelector('.pj-id .pj-meta');
    if (meta) { let h = root.querySelector('#dfr-here-slot'); if (!h) { h = document.createElement('span'); h.id = 'dfr-here-slot'; meta.after(h); } put(h, hereHtml()); }
    wire(root);
    tasks.forEach(x => seen.add(x.id));
    try { dispatchEvent(new CustomEvent('tribe:dash-fresh', { detail: { pid: ctx.p.id } })); } catch {}   // Flint's pane redraws For this screen
  }
  function wire(root) {
    const box = root.querySelector('#pj-fresh'); if (!box) return;
    const byId = id => tasks.find(x => x.id === id);
    box.querySelectorAll('[data-dfr-take]').forEach(b => b.onclick = () => take(byId(b.dataset.dfrTake), b));
    box.querySelectorAll('[data-dfr-open]').forEach(b => b.onclick = () => { App() && App().show('tasks'); const id = b.dataset.dfrOpen; setTimeout(() => window.TribeTasks && window.TribeTasks.open && (() => { try { window.TribeTasks.open(id); } catch {} })(), 400); });
    const wb = box.querySelector('#dfr-board'); if (wb) wb.onclick = () => App() && App().show('tasks');
    const here = root.querySelector('#dfr-here-slot');
    if (here) here.querySelectorAll('[data-dfr-who]').forEach(b => b.onclick = () => { const id = b.dataset.dfrWho; if (id && window.TribeProfiles && window.TribeProfiles.open) window.TribeProfiles.open(id, b); });
  }
  async function take(x, b) {
    if (!x) return;
    if (window.TribeTakeIt && window.TribeTakeIt.open) return window.TribeTakeIt.open(x, {});
    b.disabled = true;
    try { await C().api(`/tasks/${encodeURIComponent(x.id)}`, { method: 'PATCH', body: { assignee: meId(), status: 'doing' } }); App() && App().toast && App().toast(t("It's yours")); }
    catch (e) { b.disabled = false; App() && App().toast && App().toast(e.message || String(e)); }
  }

  const hash = str => { let x = 0; for (let i = 0; i < str.length; i++) x = (x * 31 + str.charCodeAt(i)) | 0; return x; };
  const put = (el, html) => { if (el._dfr !== html) { el.innerHTML = html; el._dfr = html; } };
  // only what changed is redrawn, so a presence ping doesn't replay the fades
  function redraw(box) {
    const w = box.querySelector('#dfr-work'), wh = workHtml(); if (w && w.dataset.h !== String(hash(wh))) { w.outerHTML = wh; const n = box.querySelector('#dfr-work'); if (n) n.dataset.h = String(hash(wh)); }
    const fe = box.querySelector('#dfr-feed'); if (fe) { const fh = feedHtml(); if ((fe._dfr || '').replace(/ fresh/g, '') !== fh.replace(/ fresh/g, '')) { fe.innerHTML = fh; } fe._dfr = fh; }
  }
  // live: tasks, presence and changes redraw the parts, not the page
  let busy = false;
  async function refresh() {
    const root = $('#pj-overview'); if (!on() || !live || !root || !root.querySelector('#pj-fresh') || busy) return;
    busy = true;
    try { tasks = (await C().api('/tasks')).tasks || tasks; } catch {}
    busy = false;
    const box = root.querySelector('#pj-fresh'); if (!box) return;
    redraw(box);
    const h = root.querySelector('#dfr-here-slot'); if (h) put(h, hereHtml());
    wire(root); tasks.forEach(x => seen.add(x.id));
  }
  let tm = null; const soon = () => { clearTimeout(tm); tm = setTimeout(refresh, 250); };
  const hook = () => { const C0 = C(); if (!C0 || !C0.on) return setTimeout(hook, 300); ['presence', 'task', 'doc', 'claims', 'outbox', 'outbox-sent'].forEach(e => C0.on(e, soon)); };
  hook();
  addEventListener('tribe-waiting', soon);
  setInterval(() => { if (!document.hidden && $('#pj-fresh')) { const fe = $('#dfr-feed'); if (fe && live) { const fh = feedHtml().replace(/ fresh/g, ''); fe.innerHTML = fh; fe._dfr = fh; } } }, 30000);   // "5 min" stays true

  // Flint's pane reads these for the tribe dashboard
  function suggestions() {
    if (!live || !FD() || !FD().suggestions) return [];
    return FD().suggestions(live).map(x => ({ id: x.id, label: x.t, sub: x.why, act: x.act }));
  }
  function run(act) {
    if (!act || !live) return;
    if (act.startsWith('go:')) return App() && App().show(act.slice(3));
    if (act === 'changes') return window.TribeChanges && window.TribeChanges.sheet && window.TribeChanges.sheet(live.p.id);
    if (act === 'creator') { const b = document.querySelector('#pj-band-slot [data-db="open"]'); if (b) b.click(); return; }
    if (act.startsWith('task:')) return C().api('/tasks', { method: 'POST', body: { title: act.slice(5), status: 'backlog' } }).then(() => { App() && App().toast && App().toast(t('Added to the task board')); soon(); }, e => App() && App().toast && App().toast(e.message || String(e)));
  }

  window.TribeDashFresh = { on, mount, refresh, suggestions, run, ctx: () => live };
})();
