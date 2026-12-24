// The dashboard stands still. projects.js writes a project's page as one text and other files fill places in it (the
// preview, Needs attention, Sharing and backup, ideas …), each after asking the tribe. This file puts the page on the screen:
//   put    draws only the parts that changed. What other files put in their places stays there, so the page doesn't shrink
//          and grow again whenever a friend does something, and a preview that runs goes on running
//   open   the page as this device last saw it, finished, before the tribe has answered. Once the answer is there, its
//          places keep showing what they had (faded, not to be clicked) until they are filled again
//   keep   notes the finished page, three seconds after it was drawn and again seven later, for what came last. Not when you
//          leave: whoever signs out or ends the demo has just had this device cleaned
// Public: window.TribeDashStill = { put(el, html, pid, all), open(el, pid), keep(), forget() }
(function () {
  'use strict';
  const PLACES = ['pj-home-slot', 'pj-band-slot', 'pj-crit-slot', 'pj-req-slot', 'pj-share-slot', 'pj-next-slot', 'pj-suggest-slot', 'pj-reco-slot', 'pb-dash',
    'pj-board-slot', 'pj-setup-slot', 'pj-insp-slot', 'pj-site-slot', 'pj-ws', 'pj-tools-slot', 'ock-sugg'];
  const KEY = 'tribecode.ovcache:', MOST = 8, BIG = 150000;   // the last eight pages: what waits to be sent (tribe.js) needs its room too
  const MARK = /^<!--(\d+) (\S+)-->/, of = () => String(window.TribeClient.signMark());   // when it was kept, and for which sign-in: nobody else on this device sees it (as chatkeep.js does)
  const at = (root, id) => (root.id === id ? root : root.querySelector('#' + id)), HOME = '<div class="ph-slot" id="pj-home-slot" hidden></div>';   // projecthome.js knows what goes there
  // a page's parts: its sections, and the preview and the column beside it as two of them
  const partsOf = root => [...root.children].flatMap(n => (n.classList.contains('pj-duo-wrap') ? [...n.firstElementChild.children] : [n]));
  let shown = null, timer = 0, late = 0;   // shown: the page on screen { pid, raw: its parts as text, live: the same parts as they stand there }

  function put(el, html, pid, all) {
    const t = document.createElement('template'); t.innerHTML = html;
    const next = partsOf(t.content), raw = next.map(n => n.outerHTML), was = shown, fresh = !el.classList.contains('from-cache');
    const same = fresh && el.dataset.ovPid === pid;
    if (same && !all && was && was.pid === pid && was.raw.length === raw.length && was.live.every(n => el.contains(n))) {
      next.forEach((n, i) => {
        const old = was.live[i]; if (raw[i] === was.raw[i]) { next[i] = old; return; }
        old.after(n); PLACES.forEach(id => { const a = at(old, id), b = at(n, id); if (a && b) b.replaceWith(a); }); old.remove();
      });
    } else {
      const look = fresh ? null : new Map(PLACES.map(id => [id, looks(at(el, id))])), old = document.createDocumentFragment();
      const app = same || !fresh ? [...el.children].find(n => n._ph) : null, i = app ? next.findIndex(n => n.id === app.id) : -1;   // the project's app may run already: moved, it would start again
      if (i >= 0) { next[i].remove(); next[i] = app; }
      old.append(...[...el.childNodes].filter(n => i < 0 || n !== app)); el.append(t.content);
      const share = at(old, 'pb-dash'), reco = at(el, 'pj-reco-slot');   // publish.js puts its card behind that place, not in it
      PLACES.forEach(id => { const a = at(old, id), b = at(el, id); if (!a || !b) return; if (same) b.replaceWith(a); else if (!fresh) standIn(a, b, look.get(id)); });
      if (share && reco) { if (same) reco.after(share); else if (!fresh) standIn(share, reco, look.get('pb-dash'), () => at(el, 'pb-dash')); }
      el.classList.remove('from-cache');
    }
    shown = { pid, raw, live: next }; el.dataset.ovPid = pid; el.removeAttribute('data-wait');
    clearTimeout(timer); clearTimeout(late); timer = setTimeout(keep, 3000); late = setTimeout(keep, 10000);
  }

  // What this device had of a place stands behind the empty one until that is filled (four seconds at most: maybe there is
  // nothing any more). Then its room is held a moment longer, for what comes in two steps, like a card and then the link in it.
  const looks = n => { if (!n || !n.firstElementChild) return null; const c = getComputedStyle(n); return { css: `margin:${c.margin};display:${c.display};grid-area:${c.gridArea};min-width:${c.minWidth}`, h: n.offsetHeight }; };
  function standIn(old, place, look, filled = () => place.firstChild) {
    if (!look || filled()) return;
    old.removeAttribute('id'); old.classList.add('pj-was'); old.style.cssText = look.css; old.inert = true; place.after(old);
    const done = () => { ob.disconnect(); if (old.isConnected && place.firstChild) { place.style.minHeight = look.h + 'px'; setTimeout(() => { place.style.minHeight = ''; }, 1500); } old.remove(); }, ob = new MutationObserver(() => filled() && done());
    ob.observe(place.parentNode, { childList: true }); ob.observe(place, { childList: true }); setTimeout(done, 4000);
  }

  function open(el, pid) {
    let c = ''; try { c = localStorage.getItem(KEY + pid) || ''; } catch {}
    if (((MARK.exec(c) || [])[2] || 0) !== of()) c = '';   // another sign-in's, or from before 2026-12-24: the page half built, with cards nobody sees any more
    el.innerHTML = c || HOME; el.dataset.ovPid = pid; shown = null;
    el.classList.toggle('from-cache', !!c); el.toggleAttribute('data-wait', !c);
  }

  function keep() {
    clearTimeout(timer); const el = document.getElementById('pj-overview'), OFF = window.TribeOffline;
    if (OFF && OFF.active()) return;   // the demo, or a tribe that is only in this browser: it answers at once
    if (!el || !shown || el.dataset.ovPid !== shown.pid || el.querySelector('.pj-vis-edit, .pj-name-in')) return;
    if (el.querySelector('.pj-was')) { timer = setTimeout(keep, 2000); return; }
    const c = document.implementation.createHTMLDocument('').importNode(el, true), all = (q, f) => c.querySelectorAll(q).forEach(f);   // a document of its own: nothing in it loads or runs
    all('#pj-home-slot', n => { n.outerHTML = HOME; });
    all('iframe, video, audio, canvas, img[src^="blob:"], #standup-go, #standup-text, #dropzone, #drops', n => n.remove());   // app.js owns the last four
    all('[hidden]', n => { n.innerHTML = n.querySelector('#fd') ? '<i id="fd"></i>' : ''; });   // styles ask whether Flint's card is there
    all('.fresh', n => n.classList.remove('fresh')); all('.db-stage', n => n.classList.remove('live', 'loading')); all('.db-live', n => { n.hidden = true; });   // the preview's picture stands in for the running one
    const kept = Object.keys(localStorage).filter(k => k.startsWith(KEY) && k !== KEY + shown.pid).map(k => [k, +(MARK.exec(localStorage.getItem(k)) || [])[1] || 0]).sort((a, b) => b[1] - a[1]);
    kept.forEach(([k, when], i) => { if (!when || i >= MOST - 1) localStorage.removeItem(k); });
    try { if (c.innerHTML.length > BIG) throw 0; localStorage.setItem(KEY + shown.pid, `<!--${Date.now()} ${of()}-->${c.innerHTML}`); } catch { localStorage.removeItem(KEY + shown.pid); }
  }
  // the tribe ended this device's sign-in, or somebody left it: what was kept goes
  function forget() {
    clearTimeout(timer); clearTimeout(late); shown = null; const el = document.getElementById('pj-overview'); if (el && el.classList.contains('from-cache')) el.innerHTML = '';
    for (const k of Object.keys(localStorage)) if (k.startsWith(KEY) && (MARK.exec(localStorage.getItem(k)) || [])[2] === of()) localStorage.removeItem(k);
  }
  addEventListener('tribe-signed-out', forget);

  window.TribeDashStill = { put, open, keep, forget };
  // the app opened on a dashboard before projects.js was there to draw it: now, not when the tribe has answered
  setTimeout(() => { const A = window.TribeApp, P = window.TribeProjects; if (A && P && A.view() === 'home' && !document.querySelector('#pj-overview > *')) P.onShow('home'); }, 0);
})();
