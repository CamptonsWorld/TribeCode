// Restore points of a cloud tribe (docs/RESTORE-POINTS.md): the list in Settings > Tribe & admin > Backups, and going
// back to one. Only the host of a tribe on TribeCode Cloud sees it; anywhere else the row stays hidden.
//   window.TribeRestorePoints = { mount(row) }
(function () {
  'use strict';
  const C = () => window.TribeClient;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const when = t => new Date(t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const size = b => (b >= 1048576 ? `${Math.round(b / 1048576)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
  const FAILED = 'It didn’t work, so nothing changed. Try again in a few minutes.';

  const failed = () => { if (!(box && box.isConnected) && window.TribeApp) window.TribeApp.toast(FAILED); };
  // Settings draws itself again when the tribe comes back, so what is going on is kept here, not in the row.
  let row = null, box = null, list = [], ask = 0, going = 0, note = '', failedAt = 0;
  const draw = () => {
    if (!box) return;
    box.innerHTML = `${note ? `<p class="rsp-note" role="status">${esc(note)}</p>` : ''}${!list.length ? '<p class="rsp-none">None yet. The first one is made after a day of use.</p>'
      : `<ul class="rsp-list">${list.map(p => `<li class="rsp-one"><span class="rsp-t"><b>${esc(when(p.at))}</b><small>${size(p.size)}</small></span>${ask === p.at ? '' : `<button type="button" class="btn sm" data-rsp="${p.at}"${going ? ' disabled' : ''}>Go back</button>`}
        ${ask === p.at ? `<div class="rsp-ask" role="group" aria-label="Go back to ${esc(when(p.at))}?"><p>Messages, tasks, docs and files made since then go away for everyone. People and sign-ins stay as they are, but each project’s own people list goes back too. How the tribe is now becomes a restore point, so you can undo this.</p>
          <div class="rsp-acts"><button type="button" class="btn" data-rsp-no>Cancel</button><button type="button" class="btn danger" data-rsp-yes="${p.at}">Go back to this</button></div></div>` : ''}</li>`).join('')}</ul>`}`;
  };
  const load = async () => { const r = await C().api('/cloud/points'); row.hidden = !r.on; list = r.points || []; return r; };
  async function go(at) {
    ask = 0; going = at; note = 'Going back… This page loads again when it’s done.'; draw();
    try { await C().api('/cloud/points/back', { method: 'POST', body: { at } }); } catch (e) { going = 0; note = e.message; return draw(); }
    // It works: the page loads again by itself (tribe.js, hello.era). It didn't: the tribe comes back as it was and says so.
    for (let i = 0; i < 100 && going === at; i++) {
      await new Promise(r => setTimeout(r, 3000));
      try { const r = await load(); if (r.last && r.last.at === at) { if (r.last.ok) return location.reload(); going = 0; note = FAILED; failedAt = Date.now(); failed(); return draw(); } } catch { /* asleep while it works */ }
    }
  }
  function mount(el) {
    if (!going && Date.now() - failedAt > 60_000) note = '';
    row = el; box = el.querySelector('.rsp'); ask = 0;
    box.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.rsp) { ask = Number(t.dataset.rsp); note = ''; draw(); const b = box.querySelector('[data-rsp-no]'); if (b) b.focus(); }
      else if (t.hasAttribute('data-rsp-no')) { const at = ask; ask = 0; draw(); const b = box.querySelector(`[data-rsp="${at}"]`); if (b) b.focus(); }
      else if (t.dataset.rspYes) go(Number(t.dataset.rspYes));
    });
    if (going) { row.hidden = false; draw(); }
    load().then(draw, () => { if (!going) row.hidden = true; });
  }
  window.TribeRestorePoints = { mount };
})();
