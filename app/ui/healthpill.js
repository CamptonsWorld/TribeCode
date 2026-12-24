// The health pill: quiet when all is well, there when it matters. Reconnecting, waking up, offline, or messages waiting in
// the outbox show as a small pill (top bar on a computer, a chip at the top on phones). Tap it to try again now.
//   window.TribeHealth = { refresh() }
(function () {
  'use strict';
  const C = () => window.TribeClient; if (!C() || !C().on) return;
  const pill = document.createElement('button');
  pill.id = 'health-pill'; pill.className = 'health-pill hidden'; pill.type = 'button'; pill.setAttribute('aria-live', 'polite');
  const right = document.querySelector('.titlebar .tb-right');
  if (right && !matchMedia('(max-width: 820px)').matches) right.prepend(pill); else document.body.appendChild(pill);
  let status = 'offline', since = Date.now(), timer = null;
  let away = Date.now();   // when this page opened, or lost its line: for the first moment it says nothing, a pill that comes and goes tells nobody anything
  const GRACE = 1500;
  function paint() {
    const c = C(), waiting = c.outbox ? c.outbox().length : 0, has = c.hasToken && c.hasToken();
    let kind = '', text = '';
    if (!has || (window.TribeOffline && window.TribeOffline.asleep && window.TribeOffline.asleep())) { pill.classList.add('hidden'); return; }   // the tour's blank slate holds a token before its fake socket opens
    // p10: the same words as the status line under your name (tribestatus.js); this pill only shows when something needs attention
    const D = window.TribeStatus && window.TribeStatus.now();
    if (status !== 'online' && !waiting && navigator.onLine !== false && Date.now() - away < GRACE) { clearTimeout(paint.t); paint.t = setTimeout(paint, GRACE + 50 - (Date.now() - away)); }
    else if (status === 'online' && waiting) { kind = 'warn'; text = `${waiting} waiting to send`; }
    else if (status !== 'online' && D && D.tone !== 'live') { kind = D.tone === 'off' ? 'off' : 'warn'; text = D.label; }   // exactly what the line under your name says
    else if (status === 'reconnecting' || status === 'connecting') { kind = 'warn'; text = Date.now() - since > 8000 ? 'Waking up the tribe…' : 'Reconnecting…'; }
    else if (status === 'offline') { kind = 'off'; text = waiting ? `Offline · ${waiting} waiting` : 'Offline'; }
    pill.className = `health-pill ${kind}${text ? '' : ' hidden'}`;
    pill.innerHTML = text ? `<span class="hl-dot" aria-hidden="true"></span><span>${text}</span>` : '';
    pill.title = text ? ((D && D.sub ? D.sub + ' · ' : '') + 'Tap to try again now') : '';
  }
  pill.onclick = () => { const c = C(); if (c.flush) c.flush(); if (!c.connected() && c.connect) c.connect(); pill.classList.add('tap'); setTimeout(() => pill.classList.remove('tap'), 300); };
  C().on('status', s => { if (s.status !== status) { if (status === 'online') away = Date.now(); status = s.status; since = Date.now(); } paint(); clearInterval(timer); if (status !== 'online') timer = setInterval(paint, 3000); });
  C().on('outbox', paint);
  addEventListener('online', () => { status = (C().state() || {}).status || status; paint(); setTimeout(() => { status = (C().state() || {}).status || status; paint(); }, 1500); });
  addEventListener('offline', () => { status = 'offline'; paint(); });
  const hook = () => { if (window.TribeStatus && window.TribeStatus.on) window.TribeStatus.on(paint); else setTimeout(hook, 200); }; hook();   // redraw whenever the shared status changes
  window.TribeHealth = { refresh: paint };
})();
