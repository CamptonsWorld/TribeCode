// Shared UI agents (feat/ui-consistent). The rules live in uikit.css; this file holds the two that need code.
//
//   TribeUI.empty(el, { title, line, action: { label, run }, how: { label, run }, center, bare, kind })
//     One empty state everywhere: a title, one line, one action, and an optional "How it works" link.
//     If nothing passes an action, a provider can offer one for that kind of place:
//       TribeUI.emptyAction = (kind, el) => ({ label, run }) | null      // set by the "what next" engine
//   TribeUI.emptyHTML(opts) -> the same thing as a string, for templates (buttons carry data-ui-empty="act|how";
//     call TribeUI.bindEmpty(el, opts) after inserting it).
//   TribeUI.layers() -> the sheets and panels open right now, topmost last.
//   const back = TribeUI.typed(el); … draw el again …; back()
//     A list that is drawn again keeps what somebody is writing in it: half a note, a tick, the cursor. typed(el, true): the
//     fields there save as you type, so what is drawn now is right, with somebody else's words in it too: only the cursor goes back.
//   One Esc rule: Esc closes the topmost open sheet or panel. Features keep their own handlers; this is the safety
//     net for the ones that have none (the chat's Details panel, one-off sheets), so no layer is left ignoring Esc.
(function () {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tr = s => (window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) || s : s);

  function emptyHTML(o) {
    o = o || {};
    const act = o.action || (typeof TribeUI.emptyAction === 'function' ? TribeUI.emptyAction(o.kind || '', null) : null);
    // Optional, for places that already have hooks: cls (extra classes), id, icon (trusted svg), tag ('li' inside a
    // list), action.attr (extra attributes on the button, e.g. 'data-goto-browse'), action.quiet (not the page's main action).
    const tag = o.tag === 'li' ? 'li' : 'div';
    // feat/learn: a place with no "How it works" of its own gets the quick guide for its kind (quickguides.js sets TribeUI.emptyHow)
    const how = o.how || (o.how !== false && typeof TribeUI.emptyHow === 'function' ? TribeUI.emptyHow(o.kind || '') : null);
    return `<${tag} class="ui-empty${o.center ? ' center' : ''}${o.bare ? ' bare' : ''}${o.cls ? ' ' + esc(o.cls) : ''}"${o.id ? ` id="${esc(o.id)}"` : ''} data-ui-kind="${esc(o.kind || '')}">
      ${o.icon ? `<span class="ui-empty-ic" aria-hidden="true">${o.icon}</span>` : ''}${o.title ? `<b>${esc(tr(o.title))}</b>` : ''}${o.line ? `<p>${esc(tr(o.line))}</p>` : ''}
      ${act || how ? `<div class="ui-empty-acts">${act ? `<button type="button" class="btn ${act.quiet ? 'sm' : 'primary'}" data-ui-empty="act"${act.attr ? ' ' + act.attr : ''}>${esc(tr(act.label))}</button>` : ''}${how ? `<button type="button" class="linkish" data-ui-empty="how"${how.attr ? ' ' + how.attr : ''}>${esc(tr(how.label || 'How it works'))}</button>` : ''}</div>` : ''}
    </${tag}>`;
  }
  function bindEmpty(el, o) {
    if (!el) return;
    o = o || {};
    const act = o.action || (typeof TribeUI.emptyAction === 'function' ? TribeUI.emptyAction(o.kind || '', el) : null);
    const a = el.querySelector('[data-ui-empty="act"]'), h = el.querySelector('[data-ui-empty="how"]');
    if (a && act && act.run) a.onclick = () => act.run();
    if (h && o.how && o.how.run) h.onclick = () => o.how.run();
  }
  function empty(el, o) { if (!el) return null; el.innerHTML = emptyHTML(o); bindEmpty(el, o); return el.firstElementChild; }

  // ---------- sheets: one header, one close, one scrim, one way in and out ----------
  //   TribeUI.sheet({ kind: 'steps' | 'decision', eyebrow, title, body (html or node), foot (html or node), id, wide,
  //                   onClose }) -> { el, scrim, body, foot, close(), setTitle(t) }
  //     'steps' is the bottom-sheet family (a bottom sheet on phones, a centred card on wider screens); 'decision'
  //     is the centred modal. Esc and a click on the scrim close it; Tab stays inside; focus returns where it was.
  //   TribeUI.adopt(card, { scrim, kind, onClose, trap }) -> { close() }
  //     For a sheet that draws its own box (the free-AI bridge, plans, History, Flint's page, website templates):
  //     it keeps its contents and takes the shared scrim colour, the way in, Esc, the focus trap and the way out.
  //   TribeUI.dismiss(nodes, done): the one way out. Plays the short leave on every node, then calls done().
  //     Nothing moves under reduced motion; automated browsers skip the wait so tests stay exact (as TribeMotion does).
  const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const OUT_MS = 140;   // --dur-quick
  const still = () => reduced() || (navigator.webdriver && !/[?&]uimotion=1/.test(location.search));
  if (still()) document.documentElement.classList.add('ui-still');   // uikit.css: no leave motion
  function dismiss(nodes, done) {
    nodes = (Array.isArray(nodes) ? nodes : [nodes]).filter(Boolean);
    if (still()) { if (done) done(); return; }
    nodes.forEach(n => n.classList.add('ui-out'));
    setTimeout(() => { nodes.forEach(n => n.classList.remove('ui-out')); if (done) done(); }, OUT_MS);
  }
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  function trapTab(card, e) {
    if (e.key !== 'Tab') return;
    const f = [...card.querySelectorAll(FOCUSABLE)].filter(x => x.offsetParent !== null); if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  function adopt(card, o) {
    o = o || {};
    if (!card) return { close() {} };
    card.classList.add('ui-sheet', o.kind === 'decision' ? 'ui-decision' : 'ui-steps');
    if (o.scrim) o.scrim.classList.add('ui-veil');
    if (card.__uiAdopted) return card.__uiAdopted;
    const close = () => { if (o.onClose) o.onClose(); };
    if (o.trap !== false) card.addEventListener('keydown', e => trapTab(card, e));
    card.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); close(); } });
    return (card.__uiAdopted = { close });
  }
  function sheet(o) {
    o = o || {};
    const back = document.activeElement;
    const scrim = document.createElement('div'); scrim.className = 'ui-scrim';
    const el = document.createElement('div'); el.className = 'ui-card' + (o.wide ? ' wide' : ''); if (o.id) el.id = o.id;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.tabIndex = -1;
    const hid = 'ui-h-' + Math.random().toString(36).slice(2, 8); el.setAttribute('aria-labelledby', hid);
    el.innerHTML = `<header class="ui-h"><div>${o.eyebrow ? `<span class="eyebrow">${esc(tr(o.eyebrow))}</span>` : ''}<h3 id="${hid}">${esc(tr(o.title || ''))}</h3></div><button type="button" class="ui-x" aria-label="${esc(tr('Close'))}"><svg class="ti-svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header><div class="ui-body"></div><footer class="ui-foot" hidden></footer>`;
    const body = el.querySelector('.ui-body'), foot = el.querySelector('.ui-foot');
    const put = (box, v) => { if (v == null) return; if (typeof v === 'string') box.innerHTML = v; else box.appendChild(v); box.hidden = false; };
    put(body, o.body); put(foot, o.foot);
    let open = true;
    const close = () => {
      if (!open) return; open = false;
      dismiss([el, scrim], () => { el.remove(); scrim.remove(); if (back && back.focus && document.contains(back)) back.focus({ preventScroll: true }); });
      if (o.onClose) o.onClose();
    };
    scrim.onclick = close; el.querySelector('.ui-x').onclick = close;
    adopt(el, { scrim, kind: o.kind, onClose: close });
    document.body.append(scrim, el);
    setTimeout(() => { const f = el.querySelector('.ui-body ' + FOCUSABLE.split(', ').join(', .ui-body ')) || el; f.focus({ preventScroll: true }); }, 30);
    return { el, scrim, body, foot, close, setTitle: t => { el.querySelector('h3').textContent = tr(t); } };
  }

  // ---------- questions ----------
  //   if (!await TribeUI.sure('Delete “{name}”? It goes for everyone.', { name: doc.title, yes: 'Delete' })) return;
  //   const name = await TribeUI.ask('Rename the board', { value: 'Ideas', yes: 'Rename' });      // null: never mind
  //   TribeUI.copy(text, 'Copy this link');      // where the clipboard is closed: the text, selected, to copy by hand
  //     The app's own "Are you sure?". The browser's confirm() and prompt() are not to be used: in the desktop app
  //     confirm() answers later, so `if (!confirm(…)) return` went on before anybody had said a word, and the Mac app
  //     shows neither. What stands after the question mark is the small print. { calm: true }: a yes loses nothing.
  function question(text, o, field) {
    return new Promise(done => {
      const whole = tr(text), [, title, line] = /^(.*?[?？])\s*(\S.*)$/s.exec(whole) || ['', whole, o.line || ''], say = s => esc(tr(s).replace(/\{(\w+)\}/g, (gap, k) => o[k] ?? gap));
      const d = document.createElement('dialog'), id = 'ui-ask-' + Math.random().toString(36).slice(2, 8); let down = null;
      d.className = 'ui-ask'; d.setAttribute('aria-labelledby', id); if (!field) d.setAttribute('role', 'alertdialog'); if (line) d.setAttribute('aria-describedby', id + 'p');
      d.innerHTML = `<form method="dialog"><h3 id="${id}">${say(title)}</h3>${line ? `<p id="${id}p">${say(line)}</p>` : ''}${field || ''}
        <div class="ui-foot">${o.only ? '' : `<button type="button" class="btn" data-ask="no">${esc(tr(o.no || 'Cancel'))}</button>`}<button class="btn ${o.calm ? 'primary' : 'danger'}" data-ask="yes" value="yes">${esc(tr(o.yes || 'OK'))}</button></div></form>`;
      const box = d.querySelector('input, textarea'), no = d.querySelector('[data-ask="no"]'), HEARD = ['keydown', 'keyup', 'pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'];
      // the page below hears nothing of it: no shortcut goes off, and no menu shuts because of a tap beside it
      const hold = e => {
        if (d !== [...document.querySelectorAll('.ui-ask')].pop()) return;
        e.stopImmediatePropagation(); if (e.type === 'pointerdown') down = e.target;
        if (e.type === 'click' ? (no && no.contains(e.target)) || (e.target === d && down === d) : e.type === 'keydown' && e.key === 'Escape') { e.preventDefault(); d.close(); }
      };
      HEARD.forEach(t => addEventListener(t, hold, true));
      d.onclose = () => { HEARD.forEach(t => removeEventListener(t, hold, true)); d.remove(); done(!d.returnValue ? null : box ? box.value : true); };
      document.body.append(d); d.showModal();
      if (box) { box.setAttribute('aria-labelledby', id); box.select(); } (box || (o.calm ? d.querySelector('[data-ask="yes"]') : no)).focus();
    });
  }
  const sure = async (text, o = {}) => !!await question(text, o);
  const ask = (text, o = {}) => question(text, { calm: true, yes: 'Save', ...o }, `<input class="input" maxlength="${o.max || 200}" value="${esc(o.value)}" placeholder="${esc(tr(o.hint || ''))}" autocomplete="off">`);
  const copy = (text, title = 'Copy this') => question(title, { calm: true, yes: 'Done', only: true }, `<textarea class="input" rows="${text.length > 90 || text.includes('\n') ? 8 : 2}" readonly>${esc(text)}</textarea>`);

  // ---------- drawing a part anew while somebody uses it ----------
  //   TribeUI.calm(el, draw)
  //     A click is a press and a release on the same button. A part that follows the tribe live waits with its drawing until
  //     the mouse is up again, or the click would hit nothing. And the button or empty field you are on keeps the focus, so
  //     what you type next lands in it. (A field with words in it is the page's own matter: it waits with its drawing.)
  //     A thing is known by its id and its data- values (data-id="t-1"). Its state and its place in the list belong in a class or
  //     in what is inside of it: they change, and it is still the same thing.
  const later = new Map(); let pressed = null;
  addEventListener('pointerdown', e => { pressed = e.target; }, true);
  const released = () => { pressed = null; if (later.size) setTimeout(() => { const l = [...later.values()]; later.clear(); l.forEach(f => f()); }, 0); };   // the click comes first
  ['pointerup', 'pointercancel'].forEach(t => addEventListener(t, released, true));
  function calm(el, draw) {
    if (pressed && el.contains(pressed)) { if (!later.size) setTimeout(() => { if (later.size) released(); }, 2000); later.set(el, draw); return; }   // a release that never came
    later.delete(el);
    const on = document.activeElement, field = on && on.matches('input, textarea, select'), name = x => { const l = trail(x), own = l.slice(0, l.indexOf(el)); return same(own) + place(own); };
    const was = on && on !== el && el.contains(on) && !(field && on.value) ? name(on) : '', html = was && on.outerHTML;
    draw();
    if (!was || on.isConnected || document.activeElement !== document.body) return;
    // the same button of the same thing, also when its words or its number changed. Two that look the same are nobody's: what you
    // press next would go to another one
    const all = [...el.querySelectorAll(on.localName)], only = l => (l.length === 1 ? l[0] : null);
    const n = only(all.filter(x => name(x) === was)) || (on.id || on.dataset.id || field ? only(all.filter(x => x.outerHTML === html)) : null);
    if (n) n.focus({ preventScroll: true });
  }
  // Every other part: when a button is drawn anew between the press and the release, the browser tells nobody, and the click
  // is lost. The button's new copy gets it: the same button of the same thing (ids and data- values up to the page, or else
  // the words), still under the pointer. A number says only where a thing stands in its list (data-i="2"), and something
  // else may stand there now: then the words have to be the same too.
  const trail = el => { const l = []; for (; el && el.dataset; el = el.parentElement) l.push(el); return l; };
  const same = l => (l[0].id || Object.keys(l[0].dataset).length ? '' : l.slice(0, 2).map(x => x.textContent).join('|')) + l.map(x => `<${x.localName}#${x.id}${JSON.stringify(x.dataset)}`).join('');
  const place = l => l.map(x => (Object.values(x.dataset).some(v => /^\d{1,3}$/.test(v)) ? x.textContent : '')).join('|');
  let held = null, clicked = null;
  addEventListener('pointerdown', e => {
    clicked = held = null; if (!e.isPrimary || e.button || !e.target.closest || e.target.closest('input:not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable], canvas')) return;
    const l = trail(e.target.closest('button, a, summary, label, [tabindex="0"]') || e.target); held = { trail: l, place: place(l), at: e.timeStamp };
  }, true);
  addEventListener('pointercancel', () => { held = null; }, true);
  addEventListener('click', e => { clicked = e.target; }, true);
  addEventListener('pointerup', e => {
    const h = held; held = null; if (!h || !h.trail.length || h.trail[0].isConnected || e.timeStamp - h.at > 700) return;   // longer than that is a hold, not a click
    setTimeout(() => {
      const was = same(h.trail), n = trail(document.elementFromPoint(e.clientX, e.clientY)).find((x, i, l) => x.localName === h.trail[0].localName && same(l.slice(i)) === was && place(l.slice(i)) === h.place);
      if (n && !(clicked && n.contains(clicked))) n.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: window, clientX: e.clientX, clientY: e.clientY }));
    }, e.pointerType === 'mouse' ? 0 : 350);   // a finger's own click may still be on its way
  }, true);
  // The page keeps its place. Safari's engine (an iPhone too, and the app on a Mac and on Linux) first lays a part with
  // container-type out without what is new in it. For that moment the page is short, and it jumped up whenever a card moved
  // on the Work board. A ruler beside the views holds the height until the new one is known.
  function holdPlace(main) {
    const box = document.createElement('div'), ruler = document.createElement('i'); box.className = 'ui-ruler'; box.setAttribute('aria-hidden', 'true'); box.append(ruler); main.prepend(box);
    const fit = () => { ruler.style.height = 0; const h = main.scrollHeight; if (h > main.clientHeight) ruler.style.height = h - (box.offsetTop - main.offsetTop - main.clientTop) + 'px'; };
    const sizes = new ResizeObserver(fit), follow = l => l.forEach(x => x.nodeType === 1 && x !== box && sizes.observe(x));
    follow([main, ...main.children]); new MutationObserver(l => l.forEach(m => follow([...m.addedNodes]))).observe(main, { childList: true });
  }
  { const main = document.getElementById('main'); if (main && window.ResizeObserver) holdPlace(main); }
  //   TribeUI.page(name)      which page is open. A new one opens at its top, not where the one before it was scrolled to.
  function page(name) {
    const main = document.getElementById('main'), b = document.body; if (b.dataset.view === name) return;
    b.dataset.view = name; if (main) main.scrollTop = 0;
  }

  // ---------- printing ----------
  //   TribeUI.print(html)      html: a whole page as text. Its own styles and @page rules count, its scripts don't run.
  //     The page waits in a layer that only the printer sees, and the printer sees nothing else of the app. A second window
  //     would do in most browsers, but the desktop app opens none, and the Mac app prints no frame.
  let paper = null;
  async function print(html) {
    if (paper) paper();
    const page = new DOMParser().parseFromString(html, 'text/html'), name = page.title, was = document.title, root = document.documentElement;
    page.querySelectorAll('script, link, iframe, object, embed').forEach(x => x.remove());
    const rules = [...page.querySelectorAll('style')].map(s => s.textContent.match(/@page[^{]*\{[^}]*\}/g) || []).flat();   // the paper's size counts only in the page itself
    const layer = document.createElement('div'), size = document.createElement('style'), own = document.createElement('style');
    layer.className = 'ui-print'; size.textContent = `@media print { ${rules.join(' ')} }`; own.textContent = ':host { all: initial; display: none; } @media print { :host { display: block; } }';
    layer.attachShadow({ mode: 'open' }).append(own, page.documentElement); document.body.append(layer, size);
    const pics = [...layer.shadowRoot.querySelectorAll('img')]; pics.forEach(i => { i.loading = 'eager'; });
    await Promise.race([Promise.all(pics.map(i => i.decode().catch(() => {}))), new Promise(go => setTimeout(go, 8000))]);
    root.classList.add('ui-paper'); if (name) document.title = name;   // the name of a saved PDF
    const now = document.title, mine = paper = () => { if (paper === mine) paper = null; layer.remove(); size.remove(); root.classList.remove('ui-paper'); if (document.title === now) document.title = was; };
    // The print window may still be open when print() is back, and draws the page again when its settings change. A press or
    // a key in the app says that it is gone.
    const over = () => { ['pointerdown', 'keydown'].forEach(t => removeEventListener(t, over, true)); setTimeout(() => { if (paper === mine) mine(); }, 5000); };
    setTimeout(() => ['pointerdown', 'keydown'].forEach(t => addEventListener(t, over, true)), 500);
    window.print();
  }

  // ---------- one Esc rule ----------
  // Layers Esc should close when their own code did not. Each entry: a selector, and how to close it.
  const click = sel => el => { const b = el.querySelector(sel); if (b) { b.click(); return true; } return false; };
  const LAYERS = [
    ['#frun', () => { if (window.TribeFlintRun && window.TribeFlintRun.active && window.TribeFlintRun.active()) { window.TribeFlintRun.stop(); return true; } return false; }],
    ['#info-panel, #pins-panel', el => { el.remove(); return true; }],
    ['.ui-card', click('.ui-x')],
    ['.modal:not(.hidden)', click('[data-close]')],
    ['.plp-scrim, .pm-scrim, .aib-scrim, .ab-scrim, .ac-scrim, .ad-scrim, .lg-scrim, .mk-scrim, .pp-scrim, .pf-scrim, .tl-scrim, .nx-scrim, .pl-scrim, .dfl-scrim',
      el => click('[data-close], [aria-label="Close"], .x, [class$="-x"]')(el) || (el.click(), true)],
  ];
  const shown = el => { if (!el || el.hidden) return false; const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden'; };
  // Which one lies on top: the z-index of the outermost box it stands in, then whichever comes later on the page.
  // Flint at work (#frun) stays the last one to close.
  const height = el => { let z = 0; if (el.id === 'frun') return -1; for (let n = el; n && n !== document.body; n = n.parentElement) { const v = parseInt(getComputedStyle(n).zIndex, 10); if (!isNaN(v)) z = v; } return z; };
  function layers() {
    const out = [];
    for (const [sel, close] of LAYERS) document.querySelectorAll(sel).forEach(el => { if (shown(el)) out.push({ el, close, z: height(el) }); });
    return out.sort((x, y) => x.z - y.z || (x.el.compareDocumentPosition(y.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  }
  // Runs last (window, bubble). If a feature's own handler already dealt with the key (it called preventDefault, or
  // the layer is gone a tick later), nothing happens here.
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
    const before = layers(); if (!before.length) return;
    const top = before[before.length - 1];
    setTimeout(() => { if (shown(top.el) && document.contains(top.el)) top.close(top.el); }, 0);
  });

  // A field is found again by the row it is in and what it is. Only what differs from how the page drew it is put back.
  function typed(root, saved) {
    const all = () => [...root.querySelectorAll('input:not([type=file]), textarea, select')], tick = x => /^(checkbox|radio)$/.test(x.type), on = document.activeElement, had = new Map();
    const name = x => { const r = x.closest('[data-id], [data-rq]'); return [r ? r.dataset.id || r.dataset.rq : '', x.tagName, x.type, x.name, x.id, x.dataset.cm || x.dataset.always || '', x.className].join('|'); };
    all().forEach(x => { if (x === on || (tick(x) ? x.checked !== x.defaultChecked : x.tagName !== 'SELECT' && x.value !== x.defaultValue)) had.set(name(x), { v: tick(x) ? x.checked : x.value, on: x === on, s: x.selectionStart, e: x.selectionEnd }); });
    return () => { if (had.size) all().forEach(x => {
      const h = had.get(name(x)); if (!h) return; let at = p => p;
      if (saved && (tick(x) || x.value)) { if (h.s != null && x.value !== h.v) { const op = window.TribeOT.diffLines(h.v, x.value); at = p => window.TribeOT.transformIndex(p, op); } }   // (an empty one is not part of what saves)
      else if (tick(x)) x.checked = h.v; else x.value = h.v;
      if (h.on && x !== document.activeElement) { x.focus({ preventScroll: true }); try { x.setSelectionRange(at(h.s), at(h.e)); } catch {} }
    }); };
  }

  // The day where this person is, "2026-12-25". toISOString() gives London's day: in an American evening that is tomorrow.
  const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const TribeUI = window.TribeUI = { today, empty, emptyHTML, bindEmpty, typed, layers, sheet, adopt, dismiss, sure, ask, copy, calm, page, print, emptyAction: null, emptyHow: (window.TribeUI && window.TribeUI.emptyHow) || null };
})();
