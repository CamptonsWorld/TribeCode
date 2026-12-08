// Where your tribe lives (p15, local-first): one memorable place that says whether your tribe is online, and the ladder
// of four optional steps for where it lives. Nothing here is required: a tribe on this computer is a real tribe.
//
//   The dot      a small ring on the tribe's circle at the top of the rail (and in the phone drawer): grey = only on this
//                computer, teal = online and friends can join, teal with a count = friends are here, hollow = offline.
//   The words    the status line under your name (userbar.js) and, on phones, a short line in the header: the same
//                words as the dot, from TribeStatus.describe() ("Just you · on this computer", "Online · friends can
//                join", "2 friends here", "Offline · saved here").
//   The sheet    "Sharing and backup" (docs/ONLINE-AND-SHARING.md): one place for going online, inviting, staying open and backup.
//                Clicking the dot, the words, the dashboard's Sharing card, Settings › Where your tribe runs or Ctrl K
//                opens it. One sentence says what is true now (Try again when it can't be reached), then two questions:
//                  Friends                    one link, from anywhere: Invite a friend (or Share this tribe when it is
//                                             only in this browser, which moves it to this computer first)
//                  When this computer is off  friends get in while it is on; to keep it open all the time, one of two
//                                             answers: Free cloud or Your own server
//                and one fold, "Backup and more": Backup on GitHub, the Desktop folder, a .tribe file, How we're
//                connected and Your copy. There is nothing else to choose.
// Public: window.TribeLadder = { open(step?), close(), current(), paint() }
(function () {
  'use strict';
  const C = () => window.TribeClient;
  const T = (s, v) => { let t = window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) || s : s; if (v) for (const k in v) t = t.split('{' + k + '}').join(v[k]); return t; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ico = (n, s) => (window.TribeIcons && window.TribeIcons.has && window.TribeIcons.has(n) ? window.TribeIcons.svg(n, s || 16) : `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`);
  const ST = () => window.TribeStatus;
  const OFF = () => window.TribeOffline;
  const solo = () => !!(OFF() && OFF().solo && OFF().solo());
  const demo = () => !!(OFF() && OFF().active && OFF().active() && !solo());
  const connected = () => !!(C() && C().hasToken && C().hasToken() && C().connected && C().connected()) && !solo() && !demo();
  const pidNow = () => (C() && C().project && C().project()) || '';
  const phone = () => matchMedia('(max-width: 820px)').matches;
  const D = () => (ST() && ST().now ? ST().now() : { key: 'none', label: T('Just you · on this computer'), sub: '', tone: 'quiet', ring: 'local' });

  // which rung you are on: only here (a), shared (b) or kept online all the time (d)
  function current(d) {
    d = d || D();
    if (d.key === 'cloud' || d.key === 'server' || d.key === 'waking') return 'd';
    if (d.ring === 'local' || d.key === 'none' || d.key === 'device' || d.key === 'demo') return 'a';
    return 'b';
  }

  // ---------- the dot on the tribe's circle and the phone header line ----------
  let dot = null, line = null;
  const ringWords = d => (d.ring === 'friends' ? T('Friends are here') : d.ring === 'online' ? T('Online') : d.ring === 'off' ? T('Offline') : d.ring === 'wait' ? T('Connecting…') : T('Only on this computer'));
  function build() {
    const logo = document.getElementById('rail-logo');
    if (logo && !dot) {
      dot = document.createElement('button'); dot.type = 'button'; dot.id = 'tlv-dot'; dot.className = 'tlv-dot';
      dot.innerHTML = '<span class="tlv-ring" aria-hidden="true"></span><span class="tlv-n" aria-hidden="true"></span>';
      dot.addEventListener('click', e => { e.stopPropagation(); open(); });
      logo.insertAdjacentElement('afterend', dot);
      if ('ResizeObserver' in window) new ResizeObserver(place).observe(logo);
      addEventListener('resize', place);
    }
    const bar = document.querySelector('.titlebar');
    if (bar && !line) {
      line = document.createElement('button'); line.type = 'button'; line.id = 'tlv-line'; line.className = 'tlv-line';
      line.innerHTML = '<span class="tlv-ring" aria-hidden="true"></span><span class="tlv-n" aria-hidden="true"></span><span class="tlv-w"></span>';
      line.addEventListener('click', e => { e.stopPropagation(); open(); });
      const brand = document.getElementById('tb-brand');
      if (brand) brand.insertAdjacentElement('afterend', line); else bar.appendChild(line);
    }
  }
  // the dot sits on the bottom-right edge of the tribe's circle, whatever size the rail draws it at
  function place() {
    const logo = document.getElementById('rail-logo'); if (!dot || !logo) return;
    dot.style.top = Math.round(logo.offsetTop + logo.offsetHeight - 15) + 'px';
    dot.style.left = Math.round(logo.offsetLeft + logo.offsetWidth - 17) + 'px';
  }
  function paint() {
    build();
    const d = D(), n = d.ring === 'friends' ? (d.count | 0) : 0;
    for (const el of [dot, line]) {
      if (!el) continue;
      el.dataset.ring = d.ring || 'local'; el.dataset.key = d.key;
      el.querySelector('.tlv-n').textContent = n ? String(n > 9 ? '9+' : n) : '';
      el.title = `${d.label}. ${T('Sharing and backup')}`;
      el.setAttribute('aria-label', `${d.label}. ${T('Sharing and backup')}`);
    }
    chatChip(d);
    if (line) line.querySelector('.tlv-w').textContent = String(d.label).split(' · ')[0];   // phones: the lead words ("Just you", "Online", "2 friends here", "Offline"); the whole line is its label
    if (dot) { dot.dataset.words = ringWords(d); place(); }
    if (sh && sh.el && sh.el.isConnected && sh.sig !== sig(d)) draw();
  }
  const sig = d => [d.key, d.label, d.ring, d.count | 0, d.sub].join('|');
  // p16: phones in a chat: the top bar is the tabs (mobile2.css), so the status moves to the channel's title line as a
  // small dot and a short word (the count when friends are here); it never sits on the icons. dm.js redraws that line,
  // so a light observer puts it back.
  let chip = null, chipObs = null, chipRaf = 0;
  function chatChip(d) {
    d = d || D();
    if (!chip) {
      chip = document.createElement('button'); chip.type = 'button'; chip.id = 'tlv-chat'; chip.className = 'tlv-chat';
      chip.innerHTML = '<span class="tlv-ring" aria-hidden="true"></span><span class="tlv-cw"></span>';
      chip.addEventListener('click', e => { e.stopPropagation(); open(); });
    }
    const n = d.ring === 'friends' ? (d.count | 0) : 0;
    chip.dataset.ring = d.ring || 'local';
    chip.querySelector('.tlv-cw').textContent = n ? String(n > 9 ? '9+' : n) : '';   // the dot says it; the count when friends are here (the words are its label)
    chip.setAttribute('aria-label', `${d.label}. ${T('Sharing and backup')}`); chip.title = d.label;
    const sw = document.getElementById('chan-switch');
    if (sw && chip.previousElementSibling !== sw) sw.insertAdjacentElement('afterend', chip);
    const v = document.getElementById('view-chat');
    if (v && !chipObs && 'MutationObserver' in window) { chipObs = new MutationObserver(() => { if (chipRaf) return; chipRaf = requestAnimationFrame(() => { chipRaf = 0; const s2 = document.getElementById('chan-switch'); if (s2 && chip.previousElementSibling !== s2) s2.insertAdjacentElement('afterend', chip); }); }); chipObs.observe(v, { childList: true, subtree: true }); }
  }

  // ---------- the sheet ----------
  let sh = null;
  function close() { if (sh) { const s = sh; sh = null; s.close(); } }
  function open(step) {
    if (!window.TribeUI || !window.TribeUI.sheet) return;
    if (ST() && ST().close) ST().close();
    if (sh) close();
    sh = window.TribeUI.sheet({ id: 'tlv-sheet', wide: true, eyebrow: 'Your tribe', title: 'Sharing and backup', body: '<div class="tlv" id="tlv"></div>', onClose: () => { sh = null; } });
    sh.el.classList.add('tlv-sheet');
    const k = ({ a: '', b: 'friends', c: 'more', github: 'more', d: 'away', cloud: 'away' })[step];   // the old ladder's step names still land in the right place
    sh.focus = k == null ? (step || '') : k;
    draw();
    if (sh.focus) { const c = sh.el.querySelector(`[data-tlv-q="${sh.focus}"], #tlv-${sh.focus}`); if (c) setTimeout(() => c.scrollIntoView({ block: 'nearest' }), 40); }
    return sh;
  }
  const tag = (t, k) => `<span class="tlv-tag"${k ? ` data-k="${k}"` : ''}>${esc(T(t))}</span>`;
  // one question per row: the icon, what it is, the one sentence that is true now, and the one button
  function row(k, icon, title, line1, act, body, state) {
    return `<section class="tlv-q" data-tlv-q="${k}"><span class="tlv-qi" aria-hidden="true">${ico(icon, 18)}</span>
      <div class="tlv-qt"><h4>${esc(T(title))}${state || ''}</h4><p>${esc(T(line1))}</p></div>
      <div class="tlv-qa">${act || ''}</div>${body ? `<div class="tlv-qb">${body}</div>` : ''}</section>`;
  }
  const runsTests = () => { const me = (C() && C().state && C().state().me) || {}; return me.role === 'host' || me.role === 'admin'; };   // feat/test-link (testlink.js)
  const btn = (k, t, primary, attr) => `<button type="button" class="btn${primary ? ' primary' : ''}" ${attr || 'data-tlv'}="${k}">${esc(T(t))}</button>`;
  function draw() {
    if (!sh || !sh.el) return;
    const root = sh.el.querySelector('#tlv'); if (!root) return;
    const d = D(); sh.sig = sig(d);
    const cur = current(d), shared = cur !== 'a', hasTok = connected(), TC = window.TribeCopy;
    const people = ((C() && C().state && C().state().members) || []).filter(m => m.role !== 'agent' && !m.guestExpired).length;
    // what is true right now: one sentence, and Try again when it can't be reached
    const off = d.tone === 'off' || d.tone === 'warn';
    const now = `<div class="tlv-now2" data-ring="${esc(d.ring || 'local')}"><span class="tlv-ring" aria-hidden="true"></span>
      <div><b id="tlv-label">${esc(d.label)}</b><p>${esc(d.sub || T('Everything works here, offline too.'))}${window.TribeHow && d.key !== 'demo' ? ` <button type="button" class="linkish" data-ts="how">${esc(T('How it works'))}</button>` : ''}</p></div>
      ${off ? btn('retry', 'Try again now', true, 'data-ts') : ''}</div>`;
    // 1 friends: one link, from anywhere
    const friends = row('friends', 'people', 'Friends',
      shared ? (people > 1 ? T('{n} people are in. Anyone with your link can join.', { n: people }) : 'Anyone with your link can join.') : 'Just you for now. Friends join with one link.',
      (shared ? btn('invite', 'Invite a friend', true) : btn('friends', 'Share this tribe', true, 'data-tlv-share')) + (window.TribeTestLink && hasTok && runsTests() ? btn('testlink', 'Test link') : ''),
      shared && window.TribePermalink ? window.TribePermalink.card() : '');
    // 2 open while this computer is off: the only real choice, and only two answers
    const always = cur === 'd';
    const opts = always ? '' : `<ul class="tlv-opts">
        ${window.TribeCloudHome && window.TribeLocalSetup ? `<li><b>${esc(T('Free cloud'))}</b><span>${esc(T('Free, with nothing to install. It naps when nobody is there.'))}</span>${btn('cloud', 'Set up', false)}</li>` : ''}
        <li><b>${esc(T('Your own server'))}</b><span>${esc(T('A computer or small server that stays on, set up with one command.'))}</span>${btn('server', 'Set up', false)}</li>
       </ul>`;
    const away = row('away', 'cloud', 'When this computer is off',
      always ? 'Your tribe stays open. Friends get in any time.' : 'Friends can get in while this computer is on. To keep it open all the time, pick one:',
      '', opts, always ? tag(d.key === 'server' ? 'Always-on server' : 'Free cloud', 'on') : '');
    // everything else, folded: backup and the details
    const gh = hasTok && window.TribeGitHubConnect && window.TribeGitHubConnect.backup;
    const more = `<details class="tlv-more" id="tlv-more"${sh.focus === 'more' ? ' open' : ''}><summary>${esc(T('Backup and more'))}</summary><div class="tlv-more-b">
        ${gh ? '<div class="tlv-gh" id="tlv-gh"></div>' : (window.TribeLocalSetup && solo() ? `<div class="tlv-row">${btn('github', 'Back up on GitHub')}</div>` : '')}
        ${hasTok && window.TribeDesktopFolder ? '<div class="tlv-desk" id="tlv-desk"></div>' : ''}
        <div class="tlv-row">${TC ? btn('save', 'Save as a .tribe file') + btn('load', 'Open a saved tribe') : ''}${hasTok ? btn('net', "How we're connected") : ''}${window.TribeShare && window.TribeShare.list && (hasTok || solo()) ? btn('folder', 'Folder and GitHub settings') : ''}</div>
        ${TC && TC.line && TC.line() ? `<small class="faint">${esc(TC.line())}</small>` : ''}
        ${ST() && ST().copySection ? ST().copySection(d) : ''}
      </div></details>`;
    root.innerHTML = `${now}<div class="tlv-qs">${friends}${away}</div>${more}`;
    wire(root);
  }
  function wire(root) {
    const q = s => root.querySelector(s), go = (k, fn) => { const b = q(`[data-tlv="${k}"]`); if (b) b.addEventListener('click', e => { e.preventDefault(); close(); fn(); }); };
    if (window.TribePermalink) window.TribePermalink.wire(root, close);   // feat/stablelinks: a permanent link
    if (ST() && ST().wire) ST().wire(root);   // Try again now, and Your copy's Send my changes / Get the latest
    go('save', () => window.TribeCopy.save());
    go('load', () => window.TribeCopy.open());
    go('invite', () => (window.TribeInvite ? window.TribeInvite.open() : window.TribeApp && window.TribeApp.openInvite && window.TribeApp.openInvite()));
    go('net', () => window.TribeNetMap && window.TribeNetMap.open());
    go('testlink', () => window.TribeTestLink.open());   // feat/test-link: a link for a group chat that ends by itself
    go('folder', () => setTimeout(() => window.TribeShare.list(), 0));   // after the sheet closes, so its outside-click doesn't shut the list
    go('github', () => window.TribeLocalSetup.choose('github'));
    go('server', () => window.TribeOwnServer && window.TribeOwnServer.open());
    go('cloud', () => window.TribeLocalSetup.choose('cloud'));
    const fill = () => {
      const dk = q('#tlv-desk'); if (dk && !dk.childElementCount) window.TribeDesktopFolder.line(dk, { pid: pidNow(), before: close });
      const g = q('#tlv-gh'); if (g && !g.childElementCount) window.TribeGitHubConnect.backup(g, { pid: pidNow(), before: close });
    };
    const m = q('#tlv-more'); if (m) { if (m.open) fill(); m.addEventListener('toggle', () => { if (m.open) fill(); sh && (sh.focus = m.open ? 'more' : ''); }); }
  }

  // "Share this tribe": the one action wherever something truly needs another person (a call, an invite, a friend's AI).
  // A tribe kept in this browser moves to this computer and comes back shared (sharecard.js online()); a tribe this
  // computer already runs opens the invite (link, QR, internet link).
  function share(feature) {
    close();
    if (solo() && window.TribeShare && window.TribeShare.online) return window.TribeShare.online(feature || 'friends');
    if (window.TribeInvite && window.TribeInvite.open) return window.TribeInvite.open(feature === 'agents' ? { who: 'claude' } : {});
    if (window.TribeApp && window.TribeApp.openInvite) return window.TribeApp.openInvite();
  }
  // the calm inline line a place draws instead of a pop-up: why, and the one button
  const shareLine = (why, feature) => `<div class="tlv-share" data-tlv-line="${esc(feature || 'friends')}" role="note"><span class="tlv-ring" data-ring="local" aria-hidden="true"></span><span class="tlv-share-t">${esc(why)}</span><button type="button" class="btn sm" data-tlv-share="${esc(feature || 'friends')}">${esc(T('Share this tribe'))}</button></div>`;
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-tlv-share]'); if (!b) return;
    e.preventDefault(); share(b.dataset.tlvShare);
  });

  // ---------- boot ----------
  function boot() {
    paint();
    const c = C(); if (c && c.on) ['status', 'presence', 'hello'].forEach(ev => c.on(ev, () => paint()));
    if (ST() && ST().on) ST().on(() => paint());
    addEventListener('tribe-local-home', () => paint());
    setInterval(() => { if (!document.hidden) paint(); }, 5000);   // perf: idle while the tab is hidden
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else setTimeout(boot, 0);
  window.TribeLadder = { open, close, current: () => current(), paint, share, shareLine, state: () => (sh ? { step: current() } : null) };
})();
