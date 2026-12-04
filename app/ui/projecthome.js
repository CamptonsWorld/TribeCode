// The project's home is its preview (docs/TRIBE-AGENTS-SEAMLESS.md wave 3, part two; sketch:
// docs/screenshots/tribe-home-sketch.png). When the project has something to run, the top of Home is:
//   the band     the project's name · whose version (Everyone, Mine, each person or helper with a change waiting) ·
//                Ask · Invite · Keep a copy (desktop app, someone else's tribe) · Today
//   the stage    the live app at full size, sandboxed exactly like the preview pane (server/preview.js tokens)
//   the column   What's new in this version · Waiting for an OK (Look, and Approve for leads) · Today
// Today folds the rest of Home (the dashboard: Right now, messages, projects, helpers, friends) out of the way; the
// Today button opens it again. A project with nothing to run keeps the old Home untouched.
// It sits at the top of the project's dashboard (projects.js #pj-overview), which keeps the slot across redraws.
// The Design Studio shows the same stage on top (designflow.js, { studio: true }): there the band's last button goes to the Dashboard.
// Public: window.TribeProjectHome = { mount(slot, hubEl, { studio }), paint() }
(function () {
  'use strict';
  const C = window.TribeClient; if (!C) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const t = s => (window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) : s);
  const toast = m => (window.TribeApp && window.TribeApp.toast ? window.TribeApp.toast(m) : null);
  const ic = (n, sz = 15) => (window.TribeIcons && window.TribeIcons.has && window.TribeIcons.has(n) ? window.TribeIcons.svg(n, sz) : '');
  const SANDBOX = 'allow-scripts allow-forms allow-pointer-lock allow-popups';
  const ago = iso => { const s = (Date.now() - Date.parse(iso)) / 1000; if (!(s >= 0)) return ''; if (s < 90) return t('just now'); if (s < 3600) return `${Math.round(s / 60)} min`; if (s < 86400) return `${Math.round(s / 3600)} h`; return `${Math.round(s / 86400)} d`; };
  const todayKey = () => 'tribecode.home.today:' + (C.project() || '');

  const pid = () => C.project() || '';
  const live = new Set();   // every mounted home (the Dashboard's and the Studio's): each repaints on its own
  function make(slot, hub, opts) {
  let who = '', info = null, living = null, news = [], gen = 0;

  async function token() {
    try { info = await C.api('/preview/token', { method: 'POST', body: who ? { line: who } : {} }); }
    catch (e) { if (!who) throw e; who = ''; info = await C.api('/preview/token', { method: 'POST', body: {} }); }
    return info;
  }
  const abs = p => (/^https?:/.test(p) ? p : C.base() + p);

  async function load() {
    const mine = ++gen;
    let st = null; try { st = (await C.api('/preview')).preview; } catch { st = null; }
    if (mine !== gen) return null;
    if (!st || !st.hasRepo || !st.hasIndex) return null;   // nothing to run: the old Home stays as it was
    const [tk, lv, vs] = await Promise.all([token().catch(() => null), C.api(`/projects/${encodeURIComponent(pid())}/living`).catch(() => null), C.api(`/projects/${encodeURIComponent(pid())}/versions`).catch(() => null)]);
    if (mine !== gen || !tk) return null;
    living = lv || { waiting: [], can: {} };
    news = ((vs && vs.list) || []).slice(0, 4);
    return tk;
  }

  function bandHtml() {
    const p = ((window.TribeProjects && window.TribeProjects.list && window.TribeProjects.list()) || []).find(x => x.id === pid()) || {};
    const waiting = (living.waiting || []).filter(w => w.key);
    const chip = (key, name, sub) => `<button type="button" role="tab" class="ph-who" data-ph-who="${esc(key)}" aria-selected="${String(key === who)}"><b>${esc(name)}</b><small>${esc(sub)}</small></button>`;
    const whoRow = waiting.length ? `<div class="ph-whos" role="tablist" aria-label="${esc(t('Whose version'))}">${chip('', t('Everyone'), t('shared'))}${waiting.map(w => chip(w.key, w.mine ? t('Mine') : (w.byName || w.key), `${w.files} ${w.files === 1 ? t('change waiting') : t('changes waiting')}`)).join('')}</div>` : '';
    const copy = window.__TAURI__ && window.TribeDesktopFolder ? `<button type="button" class="btn sm" data-ph="copy">${esc(t('Keep a copy'))}</button>` : '';
    const n = (window.TribeDigest && window.TribeDigest.facts) ? window.TribeDigest.facts().length : 0;
    return `<div class="ph-band"><h2 class="ph-name">${esc(p.name || t('This project'))}</h2>${whoRow}<span class="ph-sp"></span>
      <button type="button" class="btn sm" data-ph="ask">${esc(t('Ask'))}</button><button type="button" class="btn sm" data-ph="invite">${esc(t('Invite'))}</button>${copy}
      ${opts.studio ? `<button type="button" class="btn sm" data-ph="dash">${esc(t('Dashboard'))}</button>` : `<button type="button" class="btn sm primary" data-ph="today" aria-expanded="false">${esc(t('Today'))}${n ? ` · ${n}` : ''}</button>`}</div>`;
  }
  function sideHtml() {
    const waiting = (living.waiting || []).filter(w => w.key), lead = !!(living.can && living.can.decide);
    const nw = news.length ? news.map(v => `<li><span>${esc(v.message || v.subject || '')}</span><small>${esc(v.author || '')}${v.at ? ` · ${esc(ago(v.at))}` : ''}</small></li>`).join('') : `<li class="ph-calm">${esc(t('Nothing new yet.'))}</li>`;
    const wt = waiting.length ? waiting.map(w => `<li><span><b>${esc(w.mine ? t('Mine') : (w.byName || w.key))}</b> · ${w.files} ${esc(w.files === 1 ? t('change') : t('changes'))}</span><span class="ph-acts"><button type="button" class="linkish" data-ph-look="${esc(w.key)}">${esc(t('Look'))}</button>${lead && !w.mine ? `<button type="button" class="linkish" data-ph-ok="${esc(w.key)}">${esc(t('Approve'))}</button>` : ''}</span></li>`).join('') : `<li class="ph-calm">${esc(t('Nothing is waiting.'))}</li>`;
    return `<aside class="ph-side"><section class="ph-card"><h3>${esc(t('What’s new in this version'))}</h3><ul>${nw}</ul></section>
      <section class="ph-card"><h3>${esc(t('Waiting for an OK'))}</h3><ul>${wt}</ul></section>
      ${opts.studio ? '' : `<section class="ph-card"><h3>${esc(t('Today'))}</h3><p>${esc(t('What needs you, messages, your projects, helpers and friends.'))}</p><button type="button" class="linkish" data-ph="today">${esc(t('Open Today'))}</button></section>`}</aside>`;
  }

  async function paint() {
    if (!slot || !slot.isConnected) return;
    if (!pid()) { slot.hidden = true; return; }
    const tk = await load();
    if (!slot.isConnected) return;
    if (!tk) { slot.innerHTML = ''; slot.hidden = true; if (hub) hub.classList.remove('has-home'); return; }
    let open = false; try { open = localStorage.getItem(todayKey()) === '1'; } catch {}
    slot.hidden = false;
    slot.innerHTML = `<div class="ph">${bandHtml()}<div class="ph-body"><div class="ph-stage"><iframe class="ph-frame" title="${esc(t('Your app, live'))}" sandbox="${SANDBOX}" referrerpolicy="no-referrer" allow="fullscreen; gamepad; autoplay"></iframe></div>${sideHtml()}</div></div>`;
    slot.querySelector('.ph-frame').src = abs(tk.path || tk.url);
    if (hub) { hub.classList.add('has-home'); hub.classList.toggle('today-open', open); }
    slot.querySelectorAll('[data-ph="today"]').forEach(b => b.setAttribute('aria-expanded', String(open)));
  }
  async function setWho(key) { if (key === who) return; who = key; paint(); }
  function today() {
    if (!hub) return; const open = !hub.classList.contains('today-open');
    hub.classList.toggle('today-open', open); try { localStorage.setItem(todayKey(), open ? '1' : '0'); } catch {}
    slot.querySelectorAll('[data-ph="today"]').forEach(b => b.setAttribute('aria-expanded', String(open)));
    if (open) { const d = slot.nextElementSibling; if (d) d.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }
  }

  function wire() {
    slot.hidden = true; slot.dataset.on = '1';
    slot.onclick = async e => {
      const w = e.target.closest('[data-ph-who]'); if (w) return setWho(w.dataset.phWho);
      const lk = e.target.closest('[data-ph-look]'); if (lk) return setWho(lk.dataset.phLook);
      const ok = e.target.closest('[data-ph-ok]');
      if (ok) { ok.disabled = true; try { await C.api(`/projects/${encodeURIComponent(pid())}/living/waiting/${encodeURIComponent(ok.dataset.phOk)}/approve`, { method: 'POST', body: {} }); toast(t('Approved. Everyone sees it now.')); if (who === ok.dataset.phOk) who = ''; } catch (er) { toast(er.message); } return paint(); }
      const b = e.target.closest('[data-ph]'); if (!b) return;
      const k = b.dataset.ph;
      if (k === 'today') return today();
      if (k === 'dash') return window.TribeApp && window.TribeApp.show && window.TribeApp.show('home');
      if (k === 'invite') return window.TribeInvite && window.TribeInvite.open({ who: 'friend' });
      if (k === 'copy') return window.TribeDesktopFolder && window.TribeDesktopFolder.saveCopy();
      if (k === 'ask') { if (window.TribePreview && window.TribePreview.open) return window.TribePreview.open(); }
    };
    paint();
  }

  const me = { paint, slot, reset() { who = ''; } };
  wire(); return me;
  }
  function mount(el, hubEl, opts = {}) {
    if (!el) return null; if (el._ph) return el._ph;
    for (const h of live) if (!h.slot.isConnected) live.delete(h);
    const h = make(el, hubEl || null, opts); el._ph = h; live.add(h); return h;
  }
  const each = fn => { for (const h of [...live]) { if (!h.slot.isConnected) live.delete(h); else fn(h); } };
  C.on('project', () => each(h => { h.reset(); h.paint(); }));
  C.on('ws', m => {
    if (!m || (m.project && m.project !== pid())) return;
    if (m.type === 'living' || m.type === 'versions') each(h => h.paint());
  });
  window.TribeProjectHome = { mount, paint: () => each(h => h.paint()) };
})();
