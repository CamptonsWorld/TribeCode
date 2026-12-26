// Review copies (server/reviews.js, docs/REVIEW-COPIES.md): try a change on a safe copy of the tribe's app at its own
// link, play it side by side with the live app, and it goes live only when everyone gives it a thumbs-up.
//   The list     each copy up for review (or still being made): who made it, what changed, everyone's faces with their
//                answer. Start one: "Make a review copy" (a copy of the live app; change it in the Design Studio tab or
//                ask your agent).
//   Compare      the live app and the copy side by side (stacked with a switch on phones), each sandboxed exactly like
//                the preview pane. Thumbs-up, or "Not yet" with a note. A change to the copy clears earlier answers.
//   Its maker    Ready for review · Bring in the latest (from the live app) · Take it back.
// Ways in: the preview's ⋯ menu, Ctrl K, More › Review copies (phones), asking Flint, "Put it up for review" on a creation in the Design Studio, a notification.
// Public: window.TribeReview = { open(id?) }
(function () {
  'use strict';
  const C = window.TribeClient; if (!C) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const t = s => (window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) : s);
  const toast = m => (window.TribeApp && window.TribeApp.toast ? window.TribeApp.toast(m) : null);
  const SANDBOX = 'allow-scripts allow-forms allow-pointer-lock allow-popups';
  const first = n => String(n || '').split(/\s+/)[0];
  const initials = n => (n || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?';
  const pid = () => C.project() || '';
  const url = (id, op) => { const [, k, sl] = String(id).split('/'); return `/projects/${encodeURIComponent(pid())}/reviews/${encodeURIComponent(k)}/${encodeURIComponent(sl)}/${op}`; };
  const abs = p => (/^https?:/.test(p) ? p : C.base() + p);

  let sh = null, data = null, cur = '', side = 'copy', busy = false, writing = '';

  async function load() { data = await C.api(`/projects/${encodeURIComponent(pid())}/reviews`); return data; }
  const copy = () => (data && data.copies.find(x => x.id === cur)) || null;

  function face(v) {
    const mark = v.vote === 'up' ? '✓' : v.vote === 'down' ? '✕' : '';
    return `<span class="rv-face ${v.vote ? 'rv-' + v.vote : ''}" title="${esc(v.name)}${v.vote === 'up' ? ': ' + t('yes') : v.vote === 'down' ? ': ' + t('not yet') + (v.note ? ' · ' + v.note : '') : ': ' + t('waiting')}">
      <i style="background:${esc(v.color || 'var(--surface-2)')}">${esc(initials(v.name))}</i>${mark ? `<b aria-hidden="true">${mark}</b>` : ''}<small>${esc(first(v.name))}</small></span>`;
  }
  const statusLine = c => c.status === 'promoted' ? t('Live now. Everyone said yes.')
    : c.conflict ? t('Everyone said yes, but the live app changed the same lines. Its maker brings in the latest, then it goes live.')
    : c.status === 'open' ? (c.everyone ? t('Everyone said yes.') : t('{n} of {all} said yes. It goes live when everyone does.').replace('{n}', c.ups).replace('{all}', c.need))
    : t('Still being made. Its maker puts it up for review when it’s ready.');

  function listHtml() {
    const cs = (data && data.copies) || [];
    const rows = cs.map(c => `<button type="button" class="rv-copy" data-rv-open="${esc(c.id)}">
        <span class="rv-rt"><b>${esc(c.title)}</b><small>${esc(c.byName || '')}${c.status === 'promoted' ? '' : ` · ${c.files.length === 1 ? t('1 file changed') : t('{n} files changed').replace('{n}', c.files.length)}`}</small><small class="rv-st">${esc(statusLine(c))}</small></span>
        <span class="rv-faces">${c.votes.map(face).join('')}</span></button>`).join('');
    const start = writing === 'new' ? `<form class="rv-new" data-rv-new><input class="input" name="t" maxlength="60" placeholder="${esc(t('What are you trying? e.g. Bigger stage'))}" aria-label="${esc(t('Name the copy'))}" required>
        <button type="submit" class="btn primary sm">${esc(t('Make the copy'))}</button><button type="button" class="btn sm" data-rv="cancel">${esc(t('Cancel'))}</button></form>`
      : `<button type="button" class="btn" data-rv="new">${esc(t('Make a review copy'))}</button>`;
    return `<p class="rv-lead">${esc(t('A review copy is a safe copy of the app at its own link. Play it beside the live app; it goes live only when everyone gives it a thumbs-up.'))}</p>
      ${rows ? `<div class="rv-list">${rows}</div>` : `<p class="rv-empty">${esc(t('No review copies yet.'))}</p>`}
      <div class="rv-acts">${start}</div>`;
  }

  async function frames(c) {
    const [a, b] = await Promise.all([C.api('/preview/token', { method: 'POST', body: {} }), C.api('/preview/token', { method: 'POST', body: { line: c.id } })]);
    return { live: abs(a.path || a.url), copy: abs(b.path || b.url) };
  }
  function compareHtml(c, src) {
    const me = c.votes.find(v => v.id === data.me) || null;
    const files = c.files.slice(0, 8).map(f => `<li><code>${esc(f.path)}</code> <small>+${f.add} −${f.del}</small></li>`).join('') + (c.files.length > 8 ? `<li><small>${esc(t('and'))} ${c.files.length - 8} ${esc(t('more'))}</small></li>` : '');
    const vote = c.canVote ? `<div class="rv-vote" role="group" aria-label="${esc(t('Your answer'))}">
        <button type="button" class="btn ${me && me.vote === 'up' ? 'primary' : ''}" data-rv="up" aria-pressed="${String(!!me && me.vote === 'up')}">${esc(t('Looks good'))}</button>
        <button type="button" class="btn ${me && me.vote === 'down' ? 'on' : ''}" data-rv="down" aria-pressed="${String(!!me && me.vote === 'down')}">${esc(t('Not yet'))}</button></div>
        ${writing === 'down' ? `<form class="rv-note" data-rv-note><input class="input" name="n" maxlength="300" placeholder="${esc(t('What should change? (optional)'))}" aria-label="${esc(t('What should change?'))}"><button type="submit" class="btn sm primary">${esc(t('Send'))}</button></form>` : ''}` : '';
    const own = c.mine && c.status !== 'promoted' ? `<div class="rv-own">
        ${c.status !== 'open' ? `<button type="button" class="btn primary sm" data-rv="ready">${esc(t('Ready for review'))}</button>` : `<button type="button" class="btn sm" data-rv="withdraw">${esc(t('Take it back'))}</button>`}
        ${c.behind ? `<button type="button" class="btn sm" data-rv="refresh">${esc(t('Bring in the latest'))} (${c.behind})</button>` : ''}
        <span class="rv-hint">${esc(t('Change it in the Design Studio tab, or ask your agent.'))}</span></div>` : '';
    const promote = c.canPromote && c.conflict === null && c.status === 'open' && c.everyone ? `<button type="button" class="btn primary sm" data-rv="promote">${esc(t('Make it live'))}</button>` : '';
    return `<div class="rv-top"><button type="button" class="btn sm" data-rv="back">← ${esc(t('All copies'))}</button>
        <div class="rv-seg" role="tablist" aria-label="${esc(t('Which version'))}"><button type="button" role="tab" data-rv-side="live" aria-selected="${String(side === 'live')}">${esc(t('Live'))}</button><button type="button" role="tab" data-rv-side="copy" aria-selected="${String(side === 'copy')}">${esc(t('Review copy'))}</button></div></div>
      <div class="rv-pair" data-side="${esc(side)}">
        <figure class="rv-pane" data-pane="live"><figcaption>${esc(t('Live'))}</figcaption><iframe title="${esc(t('The live app'))}" sandbox="${SANDBOX}" src="${esc(src.live)}"></iframe></figure>
        <figure class="rv-pane" data-pane="copy"><figcaption>${esc(c.title)} · ${esc(first(c.byName))}</figcaption><iframe title="${esc(t('The review copy'))}" sandbox="${SANDBOX}" src="${esc(src.copy)}"></iframe></figure>
      </div>
      <div class="rv-info">
        <div><p class="rv-st">${esc(statusLine(c))}</p>${c.note ? `<p class="rv-why">${esc(c.note)}</p>` : ''}<div class="rv-faces">${c.votes.map(face).join('')}</div>
          ${c.votes.filter(v => v.vote === 'down' && v.note).map(v => `<p class="rv-said"><b>${esc(first(v.name))}:</b> ${esc(v.note)}</p>`).join('')}</div>
        <div>${vote}${promote}${own}${files ? `<details class="rv-files"><summary>${esc(t('What changed'))}</summary><ul>${files}</ul></details>` : ''}</div>
      </div>`;
  }

  let src = null, srcTip = '';   // the copy's version the frames show: a newer one reloads them
  async function paint(keepFrames) {
    if (!sh) return;
    try { await load(); } catch (e) { sh.body.innerHTML = `<p class="rv-empty">${esc(e.message)}</p>`; return; }
    const c = copy(), put = fn => { const back = window.TribeUI.typed(sh.body); fn(); back(); };   // a friend votes, another copy comes: what you are writing stays
    if (cur && !c) cur = '';
    if (!cur) { src = null; sh.setTitle('Review copies'); sh.el.classList.remove('rv-wide'); put(() => { sh.body.innerHTML = listHtml(); }); const i = sh.body.querySelector('[data-rv-new] input'); if (i && i !== document.activeElement) i.focus(); return; }
    sh.setTitle(c.title); sh.el.classList.add('rv-wide');
    if (c.status === 'promoted') { sh.body.innerHTML = compareHtml(c, { live: 'about:blank', copy: 'about:blank' }); sh.body.querySelector('.rv-pair').remove(); return; }
    if (srcTip !== c.tip) keepFrames = false;
    if (!keepFrames || !src) { try { src = await frames(c); srcTip = c.tip; } catch (e) { sh.body.innerHTML = `<p class="rv-empty">${esc(e.message)}</p>`; return; } }
    const old = sh.body.querySelector('.rv-pair');
    if (keepFrames && old) {   // answers changed: keep both apps running, redraw the rest
      const tmp = document.createElement('div'); tmp.innerHTML = compareHtml(c, src);
      put(() => { tmp.querySelector('.rv-pair').replaceWith(old); sh.body.replaceChildren(...tmp.childNodes); });
    } else put(() => { sh.body.innerHTML = compareHtml(c, src); });
  }

  async function act(k, body) {
    if (busy) return; busy = true;
    try {
      const c = copy();
      if (k === 'up' || k === 'down') { const r = await C.api(url(c.id, 'vote'), { method: 'POST', body: { vote: k, note: body && body.note } }); writing = ''; if (r && r.promoted && r.promoted.promoted) toast(t('Everyone said yes. It’s live now.')); else if (r && r.promoted && r.promoted.conflict) toast(t('Everyone said yes, but the live app changed the same lines.')); }
      else if (k === 'ready') { await C.api(url(c.id, 'ready'), { method: 'POST', body: {} }); toast(t('Everyone is asked to have a look.')); }
      else await C.api(url(c.id, k), { method: 'POST', body: {} });
    } catch (e) { toast(e.message); }
    busy = false; paint(k === 'up' || k === 'down' || k === 'ready' || k === 'withdraw');
  }

  function open(id) {
    cur = id || ''; side = 'copy'; writing = ''; src = null;
    if (sh) { paint(); return; }
    if (window.TribeNextOpts && window.TribeOffline && window.TribeOffline.solo && window.TribeOffline.solo()) { window.TribeNextOpts.sheet('generic'); return; }
    sh = window.TribeUI.sheet({ id: 'rv-sheet', eyebrow: 'Review', title: 'Review copies', wide: true, body: '<p class="rv-empty">…</p>', onClose: () => { sh = null; } });
    sh.body.addEventListener('click', e => {
      const o = e.target.closest('[data-rv-open]'); if (o) { cur = o.dataset.rvOpen; side = 'copy'; writing = ''; src = null; paint(); return; }
      const s = e.target.closest('[data-rv-side]'); if (s) { side = s.dataset.rvSide; const p = sh.body.querySelector('.rv-pair'); if (p) p.dataset.side = side; sh.body.querySelectorAll('[data-rv-side]').forEach(b => b.setAttribute('aria-selected', String(b === s))); return; }
      const b = e.target.closest('[data-rv]'); if (!b) return;
      const k = b.dataset.rv;
      if (k === 'back') { cur = ''; writing = ''; return paint(); }
      if (k === 'new') { writing = 'new'; return paint(); }
      if (k === 'cancel') { writing = ''; return paint(); }
      if (k === 'down') { writing = 'down'; return paint(true); }
      act(k);
    });
    sh.body.addEventListener('submit', async e => {
      e.preventDefault();
      if (e.target.matches('[data-rv-note]')) return act('down', { note: e.target.n.value });
      if (e.target.matches('[data-rv-new]')) {
        const title = e.target.t.value.trim(); if (!title || busy) return; busy = true;
        try { const r = await C.api(`/projects/${encodeURIComponent(pid())}/reviews`, { method: 'POST', body: { title } }); cur = r.id; writing = ''; toast(t('Your copy is ready. Change it, then press Ready for review.')); }
        catch (er) { toast(er.message); }
        busy = false; paint();
      }
    });
    paint();
  }

  C.on('ws', m => { if (sh && m && (m.type === 'reviews' || m.type === 'living') && (!m.project || m.project === pid())) paint(true); });
  if (window.TribePalette && window.TribePalette.register) window.TribePalette.register(() => [{ kind: 'Action', label: 'Review copies', keys: 'review copy safe copy try a change side by side approve thumbs up', run: () => open() }]);
  window.TribeReview = { open };
})();
