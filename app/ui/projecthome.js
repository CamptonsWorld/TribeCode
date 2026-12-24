// The project's home is its preview (docs/TRIBE-AGENTS-SEAMLESS.md wave 3, part two; sketch:
// docs/screenshots/tribe-home-sketch.png). When the project has something to run, the top of Home is:
//   the band     the project's name · whose version (Everyone, Mine, each person or agent with a change waiting) ·
//                Ask · Invite · Keep a copy (desktop app, someone else's tribe) · Today
//   the stage    the live app at full size, sandboxed exactly like the preview pane (server/preview.js tokens)
//   the column   What's new in this version · Waiting for an OK (Look, and Approve for leads) · Today
// Today folds the rest of Home (the dashboard: Right now, messages, projects, helpers, friends) out of the way; the
// Today button opens it again. A project with nothing to run keeps the old Home untouched.
// It sits at the top of the project's dashboard (projects.js #pj-overview), which keeps the slot across redraws.
// The Design Studio shows the same stage on top (designflow.js, { studio: true }): there the band's last button goes to the Dashboard.
// Public: window.TribeProjectHome = { mount(slot, hubEl, { studio }), paint(), today() } (today: the rest of the dashboard, open)
(function () {
  'use strict';
  const C = window.TribeClient; if (!C) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const t = s => (window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) : s);
  const toast = m => (window.TribeApp && window.TribeApp.toast ? window.TribeApp.toast(m) : null);
  const ic = (n, sz = 15) => (window.TribeIcons && window.TribeIcons.has && window.TribeIcons.has(n) ? window.TribeIcons.svg(n, sz) : '');
  const SANDBOX = 'allow-scripts allow-forms allow-pointer-lock allow-popups';
  const ago = iso => { const s = (Date.now() - Date.parse(iso)) / 1000; if (!(s >= 0)) return ''; if (s < 90) return t('just now'); if (s < 3600) return `${Math.round(s / 60)} min`; if (s < 86400) return `${Math.round(s / 3600)} h`; return `${Math.round(s / 86400)} d`; };
  const here = () => C.lastProject() || '';   // the project on screen, also before the tribe has said so
  const todayKey = () => 'tribecode.home.today:' + here();
  const appKey = () => 'tribecode.home.app:' + here();   // this project had something to run, last time
  const kept = k => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };
  const keep = (k, on) => { try { on ? localStorage.setItem(k, '1') : localStorage.removeItem(k); } catch {} };

  const pid = () => C.project() || '';
  const watching = () => ((C.state().me) || {}).role === 'spectator';   // somebody who only watches can't invite
  const live = new Set();   // every mounted home (the Dashboard's and the Studio's): each repaints on its own
  function make(slot, hub, opts) {
  let who = '', info = null, living = null, news = [], gen = 0, shown = '', tab = '', makes = { mine: [], shared: [] }, adding = false, waits = false;   // tab: the Studio's open creation (mine/<key>/<slug>), '' = the tribe's app

  async function token() {
    try { info = await C.api('/preview/token', { method: 'POST', body: (tab || who) ? { line: tab || who } : {} }); }
    catch (e) { if (!tab && !who) throw e; who = ''; tab = ''; info = await C.api('/preview/token', { method: 'POST', body: {} }); }
    return info;
  }
  const abs = p => (/^https?:/.test(p) ? p : C.base() + p);

  // null: nothing to run. undefined: a newer paint is on its way, this one has nothing to say any more
  async function load() {
    const mine = ++gen;
    let st = null; try { st = (await C.api('/preview')).preview; } catch { st = null; }
    if (mine !== gen) return undefined;
    if (!st || !st.hasRepo || !st.hasIndex) { if (st) keep(appKey(), false); return null; }   // nothing to run: the old Home stays as it was
    if (slot.hidden) { keep(appKey(), true); shown = ''; place(); }   // something to run: its place at once, not when the app is here
    const [tk, lv, vs] = await Promise.all([token().catch(() => null), C.api(`/projects/${encodeURIComponent(pid())}/living`).catch(() => null), C.api(`/projects/${encodeURIComponent(pid())}/versions`).catch(() => null)]);
    if (mine !== gen) return undefined;
    if (!tk) return null;
    keep(appKey(), true);
    living = lv || { waiting: [], can: {} };
    if (opts.studio) { try { makes = await C.api(`/projects/${encodeURIComponent(pid())}/living/makes`); } catch { makes = { mine: [], shared: [] }; } if (tab && ![...makes.mine, ...makes.shared].some(m => m.id === tab)) { tab = ''; } }
    news = ((vs && vs.list) || []).slice(0, 4);
    return tk;
  }

  // super wave 6b: the Studio's tabs. The tribe's app first, then your creations, then the ones others shared.
  const curMake = () => [...makes.mine, ...makes.shared].find(m => m.id === tab) || null;
  // super wave 6d: Beginner sees one tab (the tribe's app) until they have a creation of their own; tabs come with Intermediate
  // a tribe that lives in this browser has the one app: creations need a host (whose answer has an address in local)
  const inBrowser = () => !!info && info.local === true;
  const tabsOn = () => !inBrowser() && (!(window.TribeMode && window.TribeMode.get && window.TribeMode.get() === 'beginner') || makes.mine.length > 0);
  function tabsHtml() {
    if (!opts.studio || !tabsOn()) return '';
    const tb = (id, name, sub) => `<button type="button" role="tab" class="ph-tab" data-ph-tab="${esc(id)}" aria-selected="${String(id === tab)}"><b>${esc(name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</button>`;
    const add = adding ? `<form class="ph-newtab" data-ph-new><input class="input" name="t" maxlength="60" placeholder="${esc(t('Name your idea'))}" aria-label="${esc(t('Name your idea'))}" required>
        <button type="submit" class="btn sm primary" name="from" value="main">${esc(t('Copy the tribe’s app'))}</button><button type="submit" class="btn sm" name="from" value="blank">${esc(t('Start blank'))}</button><button type="button" class="btn sm" data-ph="newx">${esc(t('Cancel'))}</button></form>`
      : `<button type="button" class="ph-tab ph-tab-add" data-ph="new">+ ${esc(t('New tab'))}</button>`;
    return `<div class="ph-tabs" role="tablist" aria-label="${esc(t('The tribe’s app and your creations'))}">${tb('', t('The tribe’s app'), t('main'))}${makes.mine.map(m => tb(m.id, m.title, m.shared ? t('yours · shared') : t('yours · just you'))).join('')}${makes.shared.map(m => tb(m.id, m.title, (m.byName || '') + ' · ' + t('shared'))).join('')}${add}</div>`;
  }
  function makeCard() {
    const m = curMake(); if (!m) return '';
    const own = !!m.mine;
    const state = m.asked ? t('Asked to add to the main app') : m.shared ? t('Shared with the tribe') : t('Just you');
    return `<section class="ph-card ph-make"><h3>${esc(t('This creation'))}</h3><p><b>${esc(m.title)}</b> · ${esc(own ? state : t('by {name}').replace('{name}', () => m.byName || ''))}</p>
      ${own ? `<span class="ph-acts ph-make-acts"><button type="button" class="linkish" data-ph-mk="share">${esc(m.shared ? t('Keep it to me') : t('Share with the tribe'))}</button><button type="button" class="linkish" data-ph-mk="ask">${esc(t('Ask to add to the main app'))}</button>${window.TribeReview ? `<button type="button" class="linkish" data-ph-mk="review">${esc(m.review && m.review.status === 'open' ? t('See the review') : t('Put it up for review'))}</button>` : ''}<button type="button" class="linkish" data-ph-mk="remove">${esc(t('Remove'))}</button></span>
      <p class="ph-hint">${esc(t('Your agent can build it: ask it to use creation_write with {id}.')).replace('{id}', () => `<code>${esc(m.id)}</code>`)}</p>` : ''}</section>`;
  }
  function bandHtml() {
    const P = window.TribeProjects, p = [...(P ? P.list() : []), ...(P ? P.cachedList() : [])].find(x => x.id === here()) || {};
    const waiting = (living.waiting || []).filter(w => w.key);
    const chip = (key, name, sub) => `<button type="button" role="tab" class="ph-who" data-ph-who="${esc(key)}" aria-selected="${String(key === who)}"><b>${esc(name)}</b><small>${esc(sub)}</small></button>`;
    const whoRow = waiting.length && !tab ? `<div class="ph-whos" role="tablist" aria-label="${esc(t('Whose version'))}">${chip('', t('Everyone'), t('shared'))}${waiting.map(w => chip(w.key, w.mine ? t('Mine') : (w.byName || w.key), w.files === 1 ? t('1 change waiting') : t('{n} changes waiting').replace('{n}', w.files))).join('')}</div>` : '';
    const copy = window.__TAURI__ && window.TribeDesktopFolder ? `<button type="button" class="btn sm" data-ph="copy">${esc(t('Keep a copy'))}</button>` : '';
    const n = (window.TribeDigest && window.TribeDigest.facts) ? window.TribeDigest.facts().length : 0;
    return `<div class="ph-band"><h2 class="ph-name">${esc(p.name || t('This project'))}</h2>${whoRow}<span class="ph-sp"></span>
      ${opts.studio && window.TribeBugs && !inBrowser() ? `<button type="button" class="btn sm" data-ph="bug">${esc(t('Report a bug'))}</button>` : ''}<button type="button" class="btn sm" data-ph="ask">${esc(t('Ask'))}</button>${watching() ? '' : `<button type="button" class="btn sm" data-ph="invite">${esc(t('Invite'))}</button>`}${copy}
      ${opts.studio ? `<button type="button" class="btn sm" data-ph="dash">${esc(t('Dashboard'))}</button>` : `<button type="button" class="btn sm primary" data-ph="today" aria-expanded="false">${esc(t('Today'))}${n ? ` · ${n}` : ''}</button>`}</div>`;
  }
  function sideHtml() {
    const waiting = (living.waiting || []).filter(w => w.key), lead = !!(living.can && living.can.decide);
    const nw = news.length ? news.map(v => `<li><span>${esc(v.message || v.subject || '')}</span><small>${esc(v.author || '')}${v.at ? ` · ${esc(ago(v.at))}` : ''}</small></li>`).join('') : `<li class="ph-calm">${esc(t('Nothing new yet.'))}</li>`;
    const wt = waiting.length ? waiting.map(w => `<li><span><b>${esc(w.mine ? t('Mine') : (w.byName || w.key))}</b> · ${w.files} ${esc(w.files === 1 ? t('change') : t('changes'))}</span><span class="ph-acts"><button type="button" class="linkish" data-ph-look="${esc(w.key)}">${esc(t('Look'))}</button>${lead && !w.mine ? `<button type="button" class="linkish" data-ph-ok="${esc(w.key)}">${esc(t('Approve'))}</button>` : ''}</span></li>`).join('') : `<li class="ph-calm">${esc(t('Nothing is waiting.'))}</li>`;
    const sg = opts.studio && !tab && window.TribeSuggest && window.TribeSuggest.count && window.TribeSuggest.count() ? '<section class="ph-card ph-sugg" id="ph-sugg-slot"></section>' : '';   // super wave 6d: the tribe's suggestions beside the app
    return `<aside class="ph-side">${makeCard()}${sg}<section class="ph-card"><h3>${esc(t('What’s new in this version'))}</h3><ul>${nw}</ul></section>
      <section class="ph-card"><h3>${esc(t('Waiting for an OK'))}</h3><ul>${wt}</ul></section>
      ${opts.studio ? '' : `<section class="ph-card"><h3>${esc(t('Today'))}</h3><p>${esc(t('What needs you, messages, your projects, agents and friends.'))}</p><button type="button" class="linkish" data-ph="today">${esc(t('Open Today'))}</button></section>`}</aside>`;
  }

  function fold(on) {
    if (!hub) return; const open = on && kept(todayKey());
    hub.classList.toggle('has-home', on); hub.classList.toggle('today-open', open);
    slot.querySelectorAll('[data-ph="today"]').forEach(b => b.setAttribute('aria-expanded', String(open)));
  }
  // Another project than the one on screen: its own place at once, empty until its app is here. So the rest of the
  // dashboard doesn't show for a moment and fold away again, and one project's app never stands under another's name.
  function place() {
    if (shown === here()) return; shown = here();
    const had = kept(appKey()); living = { waiting: [], can: {} };
    slot.hidden = !had; slot.innerHTML = had ? `<div class="ph" aria-busy="true">${bandHtml()}<div class="ph-body"><div class="ph-stage"><div class="ph-frame is-empty"></div></div><aside class="ph-side"></aside></div></div>` : '';
    fold(had);
  }
  async function paint() {
    if (!slot || !slot.isConnected) return;
    if (!here()) { slot.hidden = true; return; }
    if (hub && hub.dataset.ovPid !== here()) return;   // the page is still the last project's: it's about to be drawn anew, with its own place (projects.js)
    place(); waits = !pid(); if (waits) return;   // the tribe hasn't answered yet: the app comes into its place then
    const tk = await load();
    if (!slot.isConnected || tk === undefined) return;
    if (!tk) { slot.innerHTML = ''; slot.hidden = true; fold(false); return; }
    slot.hidden = false;
    slot.innerHTML = `<div class="ph">${tabsHtml()}${bandHtml()}<div class="ph-body"><div class="ph-stage"><iframe class="ph-frame" title="${esc(t('Your app, live'))}" sandbox="${SANDBOX}" referrerpolicy="no-referrer" allow="fullscreen; gamepad; autoplay"></iframe></div>${sideHtml()}</div></div>`;
    const f = slot.querySelector('.ph-frame');
    if (tk.html) f.srcdoc = window.TribeFrameRun ? window.TribeFrameRun.wrap(tk.html) : tk.html; else f.src = abs(tk.path || tk.url);   // html: a tribe that lives in this browser has no address, the page itself comes (phonelocal.js)
    { const sg = slot.querySelector('#ph-sugg-slot'); if (sg && window.TribeSuggest.panel) window.TribeSuggest.panel(sg, { compact: true, max: 2, title: t('Suggestions') }); }
    fold(true);
  }
  async function setWho(key) { if (key === who) return; who = key; paint(); }
  function today(on) {
    if (!hub || (on && !hub.classList.contains('has-home'))) return; const open = on || !hub.classList.contains('today-open');
    hub.classList.toggle('today-open', open); try { localStorage.setItem(todayKey(), open ? '1' : '0'); } catch {}
    slot.querySelectorAll('[data-ph="today"]').forEach(b => b.setAttribute('aria-expanded', String(open)));
    if (open) { const d = slot.nextElementSibling; if (d) d.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }
  }

  const mkUrl = (id, op) => { const [, k, sl] = id.split('/'); return `/projects/${encodeURIComponent(pid())}/living/makes/${encodeURIComponent(k)}/${encodeURIComponent(sl)}/${op}`; };
  async function makeAct(op, btn) {
    const m = curMake(); if (!m) return;
    if (op === 'review') {   // review copies (reviewcopy.js): side by side with the live app, live when everyone says yes
      try { if (!(m.review && m.review.status === 'open')) await C.api(`/projects/${encodeURIComponent(pid())}/reviews`, { method: 'POST', body: { id: m.id } }); } catch (er) { return toast(er.message); }
      return window.TribeReview.open(m.id);
    }
    btn.disabled = true;
    try {
      if (op === 'share') { await C.api(mkUrl(m.id, 'share'), { method: 'POST', body: { shared: !m.shared } }); toast(m.shared ? t('Only you see it now.') : t('Shared. Everyone in the tribe can open it.')); }
      if (op === 'ask') { const r = await C.api(mkUrl(m.id, 'ask'), { method: 'POST', body: { message: `Add ${m.title}` } }); toast(r && r.added ? t('Added to the main app.') : t('Asked. It waits for an OK.')); }
      if (op === 'remove') { await C.api(mkUrl(m.id, 'remove'), { method: 'POST', body: {} }); tab = ''; toast(t('Put aside. It can be brought back.')); }
    } catch (er) { toast(er.message); }
    return paint();
  }
  function wire() {
    slot.hidden = true; slot.dataset.on = '1';
    slot.addEventListener('submit', async e => {
      const f = e.target.closest('[data-ph-new]'); if (!f) return; e.preventDefault();
      const from = (e.submitter && e.submitter.value) || 'main', title = f.querySelector('input').value.trim(); if (!title) return;
      try { const r = await C.api(`/projects/${encodeURIComponent(pid())}/living/makes`, { method: 'POST', body: { title, from } }); tab = r.id; adding = false; who = ''; } catch (er) { toast(er.message); }
      paint();
    });
    slot.onclick = async e => {
      const w = e.target.closest('[data-ph-who]'); if (w) return setWho(w.dataset.phWho);
      const tb = e.target.closest('[data-ph-tab]'); if (tb) { if (tb.dataset.phTab !== tab) { tab = tb.dataset.phTab; who = ''; paint(); } return; }
      const mk = e.target.closest('[data-ph-mk]'); if (mk) return makeAct(mk.dataset.phMk, mk);
      const lk = e.target.closest('[data-ph-look]'); if (lk) return setWho(lk.dataset.phLook);
      const ok = e.target.closest('[data-ph-ok]');
      if (ok) { ok.disabled = true; try { await C.api(`/projects/${encodeURIComponent(pid())}/living/waiting/${encodeURIComponent(ok.dataset.phOk)}/approve`, { method: 'POST', body: {} }); toast(t('Approved. Everyone sees it now.')); if (who === ok.dataset.phOk) who = ''; } catch (er) { toast(er.message); } return paint(); }
      const b = e.target.closest('[data-ph]'); if (!b) return;
      const k = b.dataset.ph;
      if (k === 'today') return today();
      if (k === 'new') { adding = true; paint().then(() => { const i = slot.querySelector('[data-ph-new] input'); if (i) i.focus(); }); return; }
      if (k === 'newx') { adding = false; return paint(); }
      if (k === 'bug') { const m = curMake(); return window.TribeBugs.capture({ context: `Design Studio · ${m ? `${m.title} (${m.mine ? 'my tab' : (m.byName || '') + '’s tab'}, ${m.id})` : 'the tribe’s app'}${who ? ` · ${who}’s waiting version` : ''}` }); }   // super wave 6d
      if (k === 'dash') return window.TribeApp && window.TribeApp.show && window.TribeApp.show('home');
      if (k === 'invite') return window.TribeInvite && window.TribeInvite.open({ who: 'friend' });
      if (k === 'copy') return window.TribeDesktopFolder && window.TribeDesktopFolder.saveCopy();
      if (k === 'ask') { if (window.TribePreview && window.TribePreview.open) return window.TribePreview.open(); }
    };
    paint();
  }

  const me = { paint, slot, today, reset() { who = ''; }, wake() { if (waits && pid()) paint(); } };
  wire(); return me;
  }
  function mount(el, hubEl, opts = {}) {
    if (!el) return null; if (el._ph) return el._ph;
    for (const h of live) if (!h.slot.isConnected) live.delete(h);
    const h = make(el, hubEl || null, opts); el._ph = h; live.add(h); return h;
  }
  const each = fn => { for (const h of [...live]) { if (!h.slot.isConnected) live.delete(h); else fn(h); } };
  C.on('project', () => each(h => { h.reset(); h.paint(); }));
  C.on('presence', () => each(h => h.wake()));   // the tribe's first answer
  C.on('ws', m => {
    if (!m || (m.project && m.project !== pid())) return;
    if (m.type === 'living' || m.type === 'versions' || (m.type === 'repo' && m.local)) each(h => h.paint());   // local: a file changed in this browser (a host's page reloads itself)
  });
  window.TribeProjectHome = { mount, paint: () => each(h => h.paint()), today: () => each(h => h.today(true)) };
})();
