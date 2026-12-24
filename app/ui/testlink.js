// Test link (docs/TEST-LINK.md): one link for a group chat that lasts a set time, lets friends in as guests, opens on
// one project, and stops with End test (server/testlink.js).
//   The sheet   Sharing › Friends › Test link (tribeladder.js), or TribeTestLink.open(): what it opens on (the project's
//               live app, the chat or a call), how long (2 hours, today, 3 days), Make link. While one runs: the link
//               with Copy and QR, the time left, who joined, End test.
//   The strip   while a test runs, the host and admins see one slim line under the title bar: "Test link · 5 h left ·
//               2 guests", Copy and End test. In the TribeCode Test app it is always there, so the link is never lost.
// Public: window.TribeTestLink = { open(), close(), refresh(), state() }
(function () {
  'use strict';
  const C = () => window.TribeClient;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (m, k) => (window.TribeApp && window.TribeApp.toast ? window.TribeApp.toast(m, k) : null);
  const ico = (n, s) => (window.TribeIcons && window.TribeIcons.has && window.TribeIcons.has(n) ? window.TribeIcons.svg(n, s || 16) : '');
  let st = { test: null, canRun: false, testTribe: false }, sh = null, strip = null, tick = 0;
  const OPENS = [['tribe', 'The tribe'], ['app', 'Live app'], ['call', 'A call']];   // the tribe: the whole TribeCode on Messages, one tribe (session links)
  const LASTS = [['2h', '2 hours'], ['today', 'Today'], ['3d', '3 days']];
  let pick = { opens: 'tribe', lasts: 'today' };
  // "today" runs to midnight here (at least an hour, so a late-night test still gets one)
  const hoursFor = k => (k === '2h' ? 2 : k === '3d' ? 72 : Math.max(1, (new Date(new Date().setHours(24, 0, 0, 0)) - Date.now()) / 3600000));
  function left(iso) {
    const ms = Date.parse(iso) - Date.now(); if (!(ms > 0)) return 'ended';
    const m = Math.round(ms / 60000); if (m < 60) return `${m} min left`;
    const h = Math.floor(m / 60); return h >= 48 ? `${Math.round(h / 24)} days left` : `${h} h${m % 60 && h < 10 ? ' ' + (m % 60) + ' min' : ''} left`;
  }
  const projName = () => { const s = C() && C().state && C().state(); const pid = C() && C().project && C().project(); const p = ((s && s.projects) || []).find(x => x.id === pid); return p ? p.name : 'this project'; };

  async function refresh() {
    if (!C() || !C().hasToken || !C().hasToken()) return;
    try { st = await C().api('/testlink'); } catch (e) { st = { test: null, canRun: false, err: e.message }; }
    paintStrip(); if (sh) draw();
  }
  // ---------- the sheet ----------
  function close() { if (sh) { const s = sh; sh = null; s.close(); } }
  function open() {
    if (!window.TribeUI || !window.TribeUI.sheet) return;
    if (window.TribeLadder) window.TribeLadder.close();
    close();
    if (window.TribeNextOpts && window.TribeOffline && window.TribeOffline.solo && window.TribeOffline.solo()) return window.TribeNextOpts.sheet('friends');   // kept only in this browser: nobody can get in yet
    sh = window.TribeUI.sheet({ id: 'tst-sheet', eyebrow: 'Sharing', title: 'Test link', body: '<div class="tst" id="tst"></div>', onClose: () => { sh = null; } });
    draw(); refresh();
    return sh;
  }
  const seg = (k, cur, opts, label) => `<div class="tst-seg" role="radiogroup" aria-label="${esc(label)}">${opts.map(([v, l]) => `<button type="button" role="radio" data-tst-${k}="${v}" aria-checked="${v === cur}" class="${v === cur ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
  function draw() {
    const root = sh && sh.el.querySelector('#tst'); if (!root) return;
    const t = st.test;
    if (!st.canRun) { root.innerHTML = `<p class="tst-lead">${esc(st.err || 'Only the host or an admin makes test links.')}</p>`; return; }
    if (!t) {
      root.innerHTML = `<p class="tst-lead">One link for a group chat. Friends join in their browser as guests, with no account or download, and it opens on <b>${esc(projName())}</b>.</p>
        <div class="tst-f"><label>Opens on</label>${seg('opens', pick.opens, OPENS, 'Opens on')}</div>
        <div class="tst-f"><label>Lasts</label>${seg('lasts', pick.lasts, LASTS, 'Lasts')}</div>
        <p class="tst-fine">Guests can look, chat, call, react and suggest, and bring their own AI. They can't change the main app or invite anyone. When it ends they're signed out, and what they wrote stays.</p>
        <div class="tst-foot"><button type="button" class="btn primary" id="tst-make">Make link</button></div>`;
      root.querySelectorAll('[data-tst-opens]').forEach(b => b.onclick = () => { pick.opens = b.dataset.tstOpens; draw(); });
      root.querySelectorAll('[data-tst-lasts]').forEach(b => b.onclick = () => { pick.lasts = b.dataset.tstLasts; draw(); });
      root.querySelector('#tst-make').onclick = make;
      return;
    }
    const guests = t.guests || [];
    const local = t.reach === 'local' || t.reach === 'wifi';
    root.innerHTML = `<div class="tst-now"><span class="tst-dot" aria-hidden="true"></span><div><b>${esc(t.project ? t.project.name : 'Test')}</b><small id="tst-left">${esc(left(t.ends))} · opens on the ${esc(({ tribe: 'whole tribe', app: 'live app', chat: 'chat', call: 'call' })[t.opens] || 'live app')}</small></div></div>
      <div class="tst-link"><input class="input" id="tst-url" readonly value="${esc(t.link)}" aria-label="Test link"><button type="button" class="btn primary" id="tst-copy">Copy</button></div>
      ${local ? `<p class="tst-warn">This link only works on your Wi-Fi. For friends anywhere, and for calls, make it permanent: click the status line at the bottom left, then Make it permanent.</p>` : ''}
      <div class="tst-qr" id="tst-qr">${window.TribeQR ? window.TribeQR.svg(t.link) : ''}</div>
      <div class="tst-f"><label>Who joined</label><div class="tst-who">${guests.length ? guests.map(g => `<span class="tst-g"><i style="background:${esc(g.color || 'var(--live)')}"></i>${esc(g.name)}</span>`).join('') : '<span class="tst-fine">Nobody yet. Paste the link in your group chat.</span>'}</div></div>
      <div class="tst-foot"><button type="button" class="btn" id="tst-end">End test</button></div>`;
    root.querySelector('#tst-copy').onclick = () => copy(t.link);
    root.querySelector('#tst-end').onclick = end;
  }
  async function make() {
    const b = sh && sh.el.querySelector('#tst-make'); if (b) { b.disabled = true; b.textContent = 'Making…'; }
    try { const r = await C().api('/testlink', { method: 'POST', body: { project: C().project(), hours: hoursFor(pick.lasts), opens: pick.opens } }); st.test = r.test; draw(); paintStrip(); }
    catch (e) { toast(e.message, 'warn'); if (b) { b.disabled = false; b.textContent = 'Make link'; } }
  }
  async function end() {
    try { const r = await C().api('/testlink', { method: 'DELETE' }); st.test = null; toast(r.signedOut ? `Test ended. ${r.signedOut} guest${r.signedOut === 1 ? ' was' : 's were'} signed out.` : 'Test ended.'); }
    catch (e) { toast(e.message, 'warn'); }
    draw(); paintStrip();
  }
  function copy(text) {
    const done = () => toast('Test link copied. Paste it in your group chat.');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => { fallback(text); done(); }); else { fallback(text); done(); }
  }
  function fallback(text) { const i = document.createElement('textarea'); i.value = text; document.body.appendChild(i); i.select(); try { document.execCommand('copy'); } catch {} i.remove(); }

  // ---------- the strip ----------
  function paintStrip() {
    const t = st.test, show = !!(t && st.canRun);
    if (!show) { if (strip) { strip.remove(); strip = null; } document.documentElement.classList.remove('has-tst-strip'); return; }
    if (!strip) {
      strip = document.createElement('div'); strip.id = 'tst-strip'; strip.className = 'tst-strip'; strip.setAttribute('role', 'status');
      const main = document.getElementById('main'); if (main) main.prepend(strip); else document.body.prepend(strip);
    }
    const main = strip.parentElement; if (main && main.id === 'main') {   // edge to edge, whatever padding this view gives the page
      const cs = getComputedStyle(main); strip.style.margin = `-${cs.paddingTop} -${cs.paddingRight} 16px -${cs.paddingLeft}`;
    }
    const n = (t.guests || []).length;
    strip.innerHTML = `<span class="tst-dot" aria-hidden="true"></span><b>${st.testTribe ? 'Test tribe' : 'Test link'}</b><span class="tst-sl">${esc(left(t.ends))}${n ? ` · ${n} guest${n === 1 ? '' : 's'}` : ''}</span>
      <span class="tst-sp"></span><button type="button" class="btn sm" data-tls="copy">${ico('copy', 14)}Copy link</button><button type="button" class="btn sm" data-tls="open">Details</button><button type="button" class="btn sm" data-tls="end">End test</button>`;
    strip.querySelector('[data-tls="copy"]').onclick = () => copy(t.link);
    strip.querySelector('[data-tls="open"]').onclick = open;
    strip.querySelector('[data-tls="end"]').onclick = end;
    document.documentElement.classList.add('has-tst-strip');
  }

  function boot() {
    const c = C(); if (!c || !c.on) return;
    c.on('hello', () => refresh());
    c.on('presence', () => { clearTimeout(tick); tick = setTimeout(refresh, 800); });   // a guest joined or left
    setInterval(() => { if (st.test) { if (Date.parse(st.test.ends) <= Date.now()) refresh(); else { paintStrip(); const l = sh && sh.el.querySelector('#tst-left'); if (l) draw(); } } }, 30000);
    if (/[?&]testlink=1/.test(location.search)) setTimeout(open, 1200);   // the TribeCode Test app opens on the link
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else setTimeout(boot, 0);
  window.TribeTestLink = { open, close, refresh, state: () => st };
})();
