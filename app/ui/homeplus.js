// Home, wave 2 (docs/HOME-AND-FLINT-PANE.md): two sections on your personal Home (hub.js gives them slots).
//   Your tasks     the open tasks given to you or taken by you, across every project you can see (GET /api/hub/tasks):
//                  doing first, then due, five at most, each with its project's face, a tick to finish it (Undo in the
//                  toast) and Open. Under them one line: how many open tasks nobody has taken, and Open the Work board.
//   Your helper's  your own AI helper (your connected Claude first, else your office pet): its face, what it is doing
//   room           (working on X, waiting for your OK, resting), its last line to you, and Talk to it / Give it a task
//                  (both open the My AI tab beside Flint, or a direct message). With none: one line and "Bring your AI".
// Works with no AI (it is all the tribe's own data). Offline: the last list this device saw.
// Public: window.TribeHomePlus = { mount(tasksSlot, helperSlot), refresh(), data(), helperId() }
(function () {
  'use strict';
  const C = window.TribeClient; if (!C) return;
  const PJ = () => window.TribeProjects, App = () => window.TribeApp, G = () => window.TribeDigest, H = () => window.TribeHub;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const t = s => (window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) || s : s);
  const fill = (s, o) => t(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] == null ? '' : String(o[k])));
  const ico = (id, sz = 14) => `<svg class="i" style="width:${sz}px;height:${sz}px" aria-hidden="true"><use href="#${id}"/></svg>`;
  const toast = (m, k, a) => App() && App().toast(m, k, a);
  const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  const me = () => (C.state() || {}).me || {};
  const first = n => String(n || '').trim().split(/\s+/)[0];
  const KEY = () => `tribecode.homeTasks:${C.base()}:${me().id || ''}`;
  const projects = () => (PJ() && PJ().list()) || [];
  const pOf = id => projects().find(p => p.id === id) || null;
  const SHOW = 5;

  let slots = { t: null, h: null }, data = null, fromCache = false, busy = null, leaving = new Set();

  // ---------- Your tasks ----------
  async function load() {
    if (!C.hasToken()) { data = { mine: [], open: 0 }; return; }
    try { data = await C.api('/hub/tasks'); fromCache = false; ls.set(KEY(), data); }
    catch { const c = ls.get(KEY(), null); if (c) { data = c; fromCache = true; } else if (!data) data = { mine: [], open: 0 }; }
  }
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  function dueWord(due) {
    if (!due) return '';
    const td = today(); if (due < td) return t('Late');
    if (due === td) return t('Due today');
    const d = new Date(due + 'T12:00:00'), days = Math.round((d - new Date(td + 'T12:00:00')) / 864e5);
    return days === 1 ? t('Due tomorrow') : days < 7 ? fill('Due {day}', { day: d.toLocaleDateString([], { weekday: 'short' }) }) : fill('Due {day}', { day: d.toLocaleDateString([], { month: 'short', day: 'numeric' }) });
  }
  const STATUS = { doing: 'Doing', review: 'In review' };
  function taskRow(x, i) {
    const p = pOf(x.project), face = p && PJ().face ? PJ().face(p, 'sm') : '<span class="hp-noface" aria-hidden="true"></span>';
    const due = dueWord(x.due), late = x.due && x.due < today();
    const bits = [STATUS[x.status] ? t(STATUS[x.status]) : t('Up next'), x.projectName, due].filter(Boolean);
    return `<li class="hp-task${x.status === 'doing' || x.status === 'review' ? ' doing' : ''}${late ? ' late' : ''}${leaving.has(x.id) ? ' leaving' : ''}" data-hp-i="${i}">
      <button type="button" class="hp-tick" data-hp-done="${i}" aria-label="${esc(fill('Mark {title} done', { title: x.title }))}" title="${esc(t('Mark done'))}">${ico('i-check', 16)}</button>
      ${face}<button type="button" class="hp-tx" data-hp-open="${i}"><b>${esc(x.title)}</b><small>${bits.map(b => esc(b)).join(' · ')}</small></button>
      <button type="button" class="btn sm hp-open" data-hp-open="${i}">${esc(t('Open'))}</button></li>`;
  }
  function tasksHtml() {
    if (!data) return `<section class="sec hub-sec hp-tasks" id="hp-tasks"><div class="sec-head"><span class="eyebrow">${esc(t('Your tasks'))}</span><h2>${esc(t('What you are on'))}</h2></div><div class="hh-empty faint">${esc(t('Loading…'))}</div></section>`;
    const list = data.mine || [], n = list.length;
    const openLine = data.open ? `<p class="hp-openline">${ico('i-inbox', 14)}<span>${esc(data.open === 1 ? t('1 open task nobody has taken') : fill('{n} open tasks nobody has taken', { n: data.open }))}</span><button type="button" class="linkish" id="hp-board">${esc(t('Open the Work board'))}</button></p>` : '';
    const body = n ? `<ul class="dash-list hp-list">${list.slice(0, SHOW).map(taskRow).join('')}</ul>${n > SHOW ? `<p class="hp-more faint">${esc(fill('{n} more on your Work boards', { n: n - SHOW }))}</p>` : ''}`
      : `<p class="hp-calm">${ico('i-check', 15)}<span>${esc(data.open ? t('Nothing on your plate. Take one when you are ready.') : t('Nothing on your plate. New tasks for you show up here.'))}</span></p>`;
    return `<section class="sec hub-sec hp-tasks" id="hp-tasks" aria-labelledby="hp-tasks-t">
      <div class="sec-head"><span class="eyebrow">${esc(t('Your tasks'))}${n ? ` · ${n}` : ''}</span><h2 id="hp-tasks-t">${esc(t('What you are on'))}</h2>${fromCache ? `<span class="hh-off">${esc(t('Saved on this device'))}</span>` : ''}</div>
      ${body}${openLine}</section>`;
  }
  async function openTask(x) {
    if (!x) return;
    try { if (PJ() && PJ().switchTo && x.project !== C.project()) await PJ().switchTo(x.project, 'tasks'); else if (App()) App().show('tasks'); } catch {}
    setTimeout(() => { if (window.TribeTasks && window.TribeTasks.open) try { window.TribeTasks.open(x.id); } catch {} }, 400);
  }
  async function done(x) {
    if (!x || leaving.has(x.id)) return;
    const was = x.status;
    leaving.add(x.id); drawTasks();
    try {
      await C.api('/tasks/' + encodeURIComponent(x.id), { method: 'PATCH', body: { status: 'done' }, project: x.project });
      toast(fill('Done: {title}', { title: x.title }), 'ok', { label: t('Undo'), run: async () => { try { await C.api('/tasks/' + encodeURIComponent(x.id), { method: 'PATCH', body: { status: was }, project: x.project }); } catch (e) { toast(e.message); } refresh(true); } });
      setTimeout(() => { leaving.delete(x.id); if (data) data.mine = (data.mine || []).filter(y => y.id !== x.id); drawTasks(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220);
    } catch (e) { leaving.delete(x.id); drawTasks(); toast(e.message); }
  }
  function drawTasks() {
    const el = slots.t; if (!el || !el.isConnected) return;
    const html = tasksHtml(); if (el.__h === html) return; el.__h = html; el.innerHTML = html;
    const list = (data && data.mine) || [];
    el.querySelectorAll('[data-hp-open]').forEach(b => b.onclick = () => openTask(list[+b.dataset.hpOpen]));
    el.querySelectorAll('[data-hp-done]').forEach(b => b.onclick = () => done(list[+b.dataset.hpDone]));
    const wb = el.querySelector('#hp-board'); if (wb) wb.onclick = async () => { const pid = data.openIn || C.project(); try { if (pid && pid !== C.project() && PJ()) await PJ().switchTo(pid, 'tasks'); else App().show('tasks'); } catch {} };
  }

  // ---------- Your helper's room ----------
  const members = () => (C.state() || {}).members || [];
  // your connected AI first, else the pet you brought (the office's own pets are everyone's)
  function helper() { const id = me().id; if (!id) return null; const mine = members().filter(m => m.role === 'agent' && m.owner === id && !m.removed && !m.office); return mine.find(m => !m.pet) || mine[0] || null; }
  function helperState(a) {
    const d = G() ? G().data() : {}, hub = H() && H().data ? H().data() || {} : {};
    const fl = (((hub.fleet || {}).agents) || []).find(x => x.id === a.id) || {};
    const wait = (d.approvals || []).find(x => x.by === a.id);
    if (wait) return ['wait', fill('Waiting for your OK: {what}', { what: wait.title })];
    const doing = fl.doing || a.doing || a.where && a.where !== 'Home' && a.online && a.where;
    if (a.online && doing) return ['work', fill('Working on {what}', { what: doing })];
    if (a.online) return ['work', t('Here and ready')];
    return ['rest', t('Resting')];
  }
  function lastLine(a) {
    const rows = window.TribeHomeHub && window.TribeHomeHub.rows ? window.TribeHomeHub.rows() : [];
    const r = rows.find(x => x.kind === 'dm' && x.with === a.id && x.last && x.last.by === a.id);
    return r && !r.last.enc ? r.last.text : '';
  }
  function helperHtml() {
    if (!C.hasToken()) return '';
    const a = helper(), m = me();
    if (!a) {
      if (m.role === 'spectator' || !window.TribeInviteAgent) return '';
      return `<section class="sec hub-sec hp-room hp-none" id="hp-room" aria-labelledby="hp-room-t"><div class="sec-head"><span class="eyebrow">${esc(t('Your helper'))}</span><h2 id="hp-room-t">${esc(t("Your helper's room"))}</h2></div>
        <div class="hp-room-card"><span class="hp-room-face none" aria-hidden="true">${ico('i-robot', 22)}</span><div class="hp-room-tx"><b>${esc(t('No helper yet'))}</b><small>${esc(t('Bring the AI you already use. It gets a desk here and works next to you.'))}</small></div>
        <div class="hp-room-acts"><button type="button" class="btn sm primary" id="hp-bring">${esc(t('Bring your AI'))}</button></div></div></section>`;
    }
    const [k, line] = helperState(a), last = lastLine(a);
    const P = window.TribeProfiles, face = P && P.avatar ? P.avatar(a, 'hp-room-av') : `<span class="hp-room-av">${ico('i-sparkle', 18)}</span>`;
    return `<section class="sec hub-sec hp-room" id="hp-room" aria-labelledby="hp-room-t"><div class="sec-head"><span class="eyebrow">${esc(t('Your helper'))}</span><h2 id="hp-room-t">${esc(t("Your helper's room"))}</h2></div>
      <div class="hp-room-card k-${k}"><span class="hp-room-face${k === 'work' ? ' on' : ''}">${face}</span>
        <div class="hp-room-tx"><b>${esc(a.name)}</b><small class="hp-room-st"><i class="hp-room-dot" aria-hidden="true"></i>${esc(line)}</small>${last ? `<p class="hp-room-last">${esc(last)}</p>` : ''}</div>
        <div class="hp-room-acts"><button type="button" class="btn sm primary" id="hp-talk">${ico('i-chat', 13)}${esc(t('Talk to it'))}</button><button type="button" class="btn sm" id="hp-give">${ico('i-check', 13)}${esc(t('Give it a task'))}</button></div></div></section>`;
  }
  function talk(prefix) {
    const a = helper(); if (!a) return;
    const S = window.TribeSideChat, wide = !matchMedia('(max-width: 820px)').matches;
    if (S && wide && document.querySelector('#flint')) {
      if (document.body.classList.contains('panel-off')) { const tg = document.querySelector('#panel-toggle'); if (tg) tg.click(); }
      S.tab('ai'); const i = document.querySelector('#flint .sc-in');
      if (i) { if (prefix) { i.value = prefix; i.setSelectionRange(prefix.length, prefix.length); } i.focus(); return; }
    }
    if (window.TribeDM && window.TribeDM.open) window.TribeDM.open(a.id);
  }
  function drawHelper() {
    const el = slots.h; if (!el || !el.isConnected) return;
    const html = helperHtml(); if (el.__h === html) return; el.__h = html; el.innerHTML = html;
    const b = el.querySelector('#hp-bring'); if (b) b.onclick = () => window.TribeInviteAgent.open();
    const tk = el.querySelector('#hp-talk'); if (tk) tk.onclick = () => talk('');
    const gv = el.querySelector('#hp-give'); if (gv) gv.onclick = () => talk(t('Please take this on: '));
  }

  // ---------- refresh, live ----------
  async function refresh(force) {
    if (busy) return busy;
    busy = (async () => { if (force || !data || fromCache) await load(); drawTasks(); drawHelper(); })().finally(() => { busy = null; });
    return busy;
  }
  function mount(ts, hs) {
    slots = { t: ts, h: hs }; if (ts) ts.__h = ''; if (hs) hs.__h = '';
    if (!data) { const c = ls.get(KEY(), null); if (c) { data = c; fromCache = true; } }
    drawTasks(); drawHelper(); refresh(true);
  }
  let rt; const soon = (ms = 500) => { clearTimeout(rt); rt = setTimeout(() => { if ((slots.t && slots.t.isConnected) || (slots.h && slots.h.isConnected)) refresh(true); }, ms); };
  C.on('ws', m => { if (m && (m.type === 'task' || m.type === 'tasks')) soon(); });
  let pt; C.on('presence', () => { clearTimeout(pt); pt = setTimeout(drawHelper, 400); });
  C.on('chat', () => { clearTimeout(pt); pt = setTimeout(drawHelper, 1200); });   // its last line (after Messages has reloaded)
  if (G() && G().on) G().on(() => { clearTimeout(pt); pt = setTimeout(drawHelper, 300); });

  window.TribeHomePlus = { mount, refresh, data: () => data, helperId: () => (helper() || {}).id || '' };
})();
