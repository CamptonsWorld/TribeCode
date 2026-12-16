// Tidy up (docs/TIDY-PROJECTS.md, USER-JOURNEY item 8): one sheet to put projects away and get them back.
//   Flint's suggestions (empty, or quiet for 30 days), your projects with how busy each is, Archived with Bring back,
//   Recently deleted with Restore. Archive keeps everything; nothing here removes a project for good.
// The server does the work (GET /api/projects/_shelf, PATCH /api/projects/:id { archived }, POST …/_shelf/restore);
// a project that lives in this browser gets the same three from offline.js.
//
//   window.TribeTidy = { open(anchor), close(), archive(id), suggest(rows) -> rows, QUIET_DAYS }
(function () {
  'use strict';
  const C = window.TribeClient;
  const PJ = () => window.TribeProjects, SH = () => window.TribeShell;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = (s, v) => { let t = window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) || s : s; if (v) for (const k in v) t = t.split('{' + k + '}').join(v[k]); return t; };
  const svg = (k, s = 16) => (window.TribeIcons ? window.TribeIcons.svg(k, s) : '');
  const toast = (m, k, a) => window.TribeApp && window.TribeApp.toast && window.TribeApp.toast(m, k, a);
  const isPhone = () => matchMedia('(max-width: 820px)').matches;
  const QUIET_DAYS = 30, DAY = 864e5;
  const days = iso => { const t = Date.parse(iso); return Number.isFinite(t) ? Math.floor((Date.now() - t) / DAY) : null; };
  const ago = iso => { const d = days(iso); if (d == null) return ''; if (d < 1) return T('today'); if (d === 1) return T('yesterday'); if (d < 14) return T('{n} days ago', { n: d }); if (d < 70) return T('{n} weeks ago', { n: Math.round(d / 7) }); return T('{n} months ago', { n: Math.round(d / 30) }); };
  const face = p => { try { return PJ() && PJ().face ? PJ().face(p, 'sm') : ''; } catch { return ''; } };
  const n = (k, one, many) => (k === 1 ? T(one) : T(many, { n: k }));

  // What Flint would put away: a project with nothing in it (after its first day), or one nobody touched in 30 days.
  // Never the one you are in, never a pinned one, never one you may not archive.
  function suggest(rows) {
    const cur = PJ() && PJ().current && PJ().current(), pins = (SH() && SH().pins && SH().pins()) || [];
    if ((rows || []).length < 2) return [];
    return rows.filter(p => p.canTidy && p.id !== cur && !pins.includes(p.id)).map(p => {
      const b = p.busy || {}, age = days(p.created), last = days(b.lastAt);
      if (!b.tasks && !b.docs && !b.messages && age != null && age >= 1) return { ...p, why: T('Empty') };
      if ((last != null && last >= QUIET_DAYS) || (last == null && age != null && age >= QUIET_DAYS)) return { ...p, why: T('Nothing new since {when}', { when: ago(b.lastAt || p.created) }) };
      return null;
    }).filter(Boolean).slice(0, 3);
  }
  function busyLine(p) {
    const b = p.busy || {}, bits = [];
    if (b.open) bits.push(n(b.open, '1 open task', '{n} open tasks'));
    if (b.docs) bits.push(n(b.docs, '1 doc', '{n} docs'));
    if (!bits.length) bits.push(b.tasks || b.messages ? T('Nothing open') : T('Empty'));
    if (b.lastAt) bits.push(T('last touched {when}', { when: ago(b.lastAt) }));
    return bits.join(' · ');
  }

  // ---------- the sheet ----------
  let st = null;
  function close() {
    if (!st) return; const s = st; st = null;
    document.removeEventListener('keydown', onKey, true); s.el.remove(); s.scrim.remove();
    try { s.back && s.back.focus && s.back.focus(); } catch {}
  }
  function onKey(e) { if (e.key === 'Escape' && st) { e.stopPropagation(); close(); } }
  const head = () => `<header class="tidy-h"><h2 id="tidy-t">${esc(T('Tidy up'))}</h2><button class="tb-icon" data-tidy="close" aria-label="${esc(T('Close'))}">${svg('x', 18)}</button></header>`;
  const row = (p, sub, btn) => `<li class="tidy-row" data-tidy-row="${esc(p.id || p.key)}"><span class="tidy-face" aria-hidden="true">${face(p)}</span><b>${esc(p.name)}</b><p>${esc(sub)}</p>${btn || '<span></span>'}</li>`;
  const section = (id, title, items, note) => (items.length ? `<section class="tidy-sec" id="tidy-${id}" aria-label="${esc(title)}"><h3>${esc(title)}${id === 'yours' ? '' : ` <span class="tidy-n">${items.length}</span>`}</h3>${note ? `<p class="tidy-note">${esc(note)}</p>` : ''}<ul class="tidy-rows">${items.join('')}</ul></section>` : '');
  function html(d) {
    const cur = PJ() && PJ().current && PJ().current(), one = d.projects.length < 2;
    const arch = (p, primary) => (p.canTidy && !one ? `<button type="button" class="btn sm ${primary ? 'primary' : ''}" data-tidy="archive" data-id="${esc(p.id)}" aria-label="${esc(T('Archive {name}', { name: p.name }))}">${esc(T('Archive'))}</button>` : '');
    const sug = suggest(d.projects).map(p => row(p, p.why, arch(p, true)));
    const yours = d.projects.map(p => row(p, (p.id === cur ? T('You are here') + ' · ' : '') + busyLine(p), arch(p)));
    const archived = d.archived.map(p => row(p, p.at ? (p.by ? T('Archived {when} by {who}', { when: ago(p.at), who: p.by }) : T('Archived {when}', { when: ago(p.at) })) : T('Put away'),
      p.canTidy ? `<button type="button" class="btn sm" data-tidy="unarchive" data-id="${esc(p.id)}" aria-label="${esc(T('Bring back {name}', { name: p.name }))}">${esc(T('Bring back'))}</button>` : ''));
    const deleted = d.deleted.map(p => row(p, p.at ? (p.by ? T('Deleted {when} by {who}', { when: ago(p.at), who: p.by }) : T('Deleted {when}', { when: ago(p.at) })) : T('Deleted'),
      `<button type="button" class="btn sm" data-tidy="restore" data-key="${esc(p.key)}" aria-label="${esc(T('Restore {name}', { name: p.name }))}">${esc(T('Restore'))}</button>`));
    return `${head()}
      <p class="tidy-lead">${esc(T('Archive puts a project away and keeps everything in it. Bring it back any time.'))}</p>
      ${section('flint', T('Flint suggests'), sug, T('These look finished or unused. Nothing is put away until you choose it.'))}
      ${section('yours', T('Your projects'), yours, one ? T('This is your only project, so it stays.') : '')}
      ${section('archived', T('Archived'), archived)}
      ${section('deleted', T('Recently deleted'), deleted, T('A restored project comes back with its chat, tasks and docs.'))}
      ${!archived.length && !deleted.length ? `<p class="tidy-note tidy-none" id="tidy-none">${esc(T('Nothing is archived or deleted.'))}</p>` : ''}
      <p class="tidy-note tidy-tip">${esc(isPhone() ? T('To pin a project to the top, press and hold it in the project list.') : T('To change the order, drag a project in the side rail. To pin one to the top, right-click it.'))}</p>
      <div class="tidy-foot"><button class="btn ghost" data-tidy="close">${esc(T('Done'))}</button></div>`;
  }
  async function load() { const d = await C.api('/projects/_shelf'); return { projects: d.projects || [], archived: d.archived || [], deleted: d.deleted || [] }; }
  async function redraw() {
    if (!st) return;
    let d; try { d = await load(); } catch (e) { if (st) st.el.innerHTML = `${head()}<p class="tidy-note" id="tidy-err">${esc(T('The project list could not be loaded. Try again in a moment.'))}</p><div class="tidy-foot"><button class="btn ghost" data-tidy="close">${esc(T('Done'))}</button></div>`; return; }
    if (st) { st.data = d; st.el.innerHTML = html(d); }
  }
  const nameOf = (list, k, v) => ((list || []).find(x => x[k] === v) || {}).name || T('The project');

  // Archive one project. Used by the sheet, the project menu and the delete box. Undo is on the toast.
  async function archive(id, on = true) {
    const list = (PJ() && PJ().list && PJ().list()) || [], name = nameOf(st && st.data ? [...st.data.projects, ...st.data.archived] : list, 'id', id);
    try {
      const was = PJ() && PJ().current && PJ().current() === id;
      await C.api(`/projects/${encodeURIComponent(id)}`, { method: 'PATCH', body: { archived: !!on } });
      if (on && was && PJ().switchTo) { const next = list.find(x => x.id !== id); if (next) try { await PJ().switchTo(next.id, 'home'); } catch {} }
      if (PJ() && PJ().refresh) await PJ().refresh();
      if (on) toast(T('{name} is archived. Everything in it is kept.', { name }), 'ok', { label: T('Undo'), run: () => archive(id, false) });
      else toast(T('{name} is back in your projects.', { name }), 'ok');
      await redraw(); return true;
    } catch (e) { toast(e.message, 'err'); return false; }
  }
  async function restore(key) {
    const name = nameOf(st && st.data && st.data.deleted, 'key', key);
    try { await C.api('/projects/_shelf/restore', { method: 'POST', body: { key } }); if (PJ() && PJ().refresh) await PJ().refresh(); toast(T('{name} is back, with its chat, tasks and docs.', { name }), 'ok'); }
    catch (e) { toast(e.message, 'err'); }
    await redraw();
  }
  async function run(k, b) {
    if (k === 'close') return close();
    b.disabled = true;
    if (k === 'archive') await archive(b.dataset.id, true);
    else if (k === 'unarchive') await archive(b.dataset.id, false);
    else if (k === 'restore') await restore(b.dataset.key);
    const x = st && st.el.querySelector('[data-tidy="close"]'); if (x && !st.el.contains(document.activeElement)) x.focus();
  }
  async function open(anchor) {
    close();
    if (!C || !C.api) return;
    const scrim = document.createElement('div'); scrim.className = 'tidy-scrim'; scrim.onclick = close;
    const el = document.createElement('div'); el.className = 'tidy' + (isPhone() ? ' sheet' : ''); el.id = 'tidy';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'tidy-t');
    el.innerHTML = `${head()}<p class="tidy-note" id="tidy-loading">${esc(T('Looking at your projects…'))}</p>`;
    document.body.append(scrim, el);
    st = { el, scrim, data: null, back: (anchor && anchor.focus ? anchor : null) || document.activeElement };
    document.addEventListener('keydown', onKey, true);
    el.addEventListener('click', e => { const b = e.target.closest('[data-tidy]'); if (b && st) run(b.dataset.tidy, b); });
    await redraw();
    const x = st && st.el.querySelector('[data-tidy="close"]'); if (x) x.focus();
  }
  // Someone else archived, deleted or restored a project while the sheet is open
  if (C && C.on) C.on('ws', m => { if (st && m && (m.type === 'projects' || m.type === 'project-removed')) redraw(); });

  (window.TribePaletteActions = window.TribePaletteActions || []).push(() => [{ kind: 'Action', label: T('Tidy up projects'), keys: 'tidy clean archive archived deleted restore trash bring back projects put away', icon: 'i-folder', run: () => open() }]);

  window.TribeTidy = { open, close, archive, suggest, QUIET_DAYS };
})();
