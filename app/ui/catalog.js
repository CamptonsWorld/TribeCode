// The chat's living catalog (server/catalog.js, Campton 2026-12-06): every picture and link shared in this chat, newest
// first, with what Flint knows about each one. Opens from the chat header's search row (Ctrl K "Catalog"), the Session
// panel and the phone's More menu. Filter: All, Pictures, Links. Tap an item to jump to its message.
// Public: window.TribeCatalog = { open(ch?) }
(function () {
  'use strict';
  const C = window.TribeClient; if (!C) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ico = n => (window.TribeIcons ? window.TribeIcons.svg(n, 16) : '');
  const cur = () => (window.TribeDM && window.TribeDM.current && window.TribeDM.current()) || 'general';
  const media = (ch, f) => { const u = `${C.base()}/api/chat/${encodeURIComponent(ch)}/media/${encodeURIComponent(f)}`; return window.TribeMedia ? window.TribeMedia.url(u) : u; };
  const thumb = u => `${C.base()}/api/embeds/img?u=${encodeURIComponent(u)}`;
  const ago = iso => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' }); };
  let root = null, timer = null;

  function close() { if (root) { root.remove(); root = null; } clearInterval(timer); }
  async function open(chArg) {
    let ch = chArg || cur(); if (/^dm-/.test(ch)) ch = 'general';   // private chats are never catalogued
    close();
    root = document.createElement('div'); root.className = 'cat-veil';
    root.innerHTML = `<section class="cat" role="dialog" aria-modal="true" aria-label="Catalog">
      <header class="cat-h"><div><small>Shared in this chat</small><h2>Catalog</h2></div>
        <div class="cat-f" role="radiogroup" aria-label="Show"><button type="button" data-f="all" aria-pressed="true">All</button><button type="button" data-f="image" aria-pressed="false">Pictures</button><button type="button" data-f="link" aria-pressed="false">Links</button></div>
        <button type="button" class="btn sm cat-x" data-x aria-label="Close">${ico('x')}</button></header>
      <p class="cat-lead">Flint reads every picture and link shared here and keeps one honest line about each, so it understands what you mean.</p>
      <div class="cat-list" aria-live="polite"><p class="cat-empty">Loading…</p></div></section>`;
    document.body.appendChild(root);
    let filter = 'all', items = [];
    const draw = () => {
      const list = root && root.querySelector('.cat-list'); if (!list) return;
      const shown = items.filter(x => filter === 'all' || x.kind === filter);
      list.innerHTML = shown.length ? shown.map(x => `<button type="button" class="cat-it" data-jump="${esc(x.msg)}">
          <span class="cat-th">${x.kind === 'image' ? `<img src="${esc(media(ch, x.file))}" alt="" loading="lazy">` : x.image ? `<img src="${esc(thumb(x.image))}" alt="" loading="lazy">` : ico('link')}</span>
          <span class="cat-tx"><b>${esc(x.kind === 'link' ? (x.title || x.url) : (x.title || 'Picture'))}</b>
            <small>${x.note ? esc(x.note) : x.kind === 'image' ? 'Flint looks at pictures when the host’s Claude is on.' : x.read ? 'The page gives no description.' : 'Reading the page…'}</small>
            <span class="cat-m">${esc(x.byName || '')} · ${esc(ago(x.at))}${x.site ? ` · ${esc(x.site)}` : ''}${x.by_ai ? ' · read by Flint' : ''}</span></span></button>`).join('')
        : `<p class="cat-empty">${filter === 'image' ? 'No pictures yet.' : filter === 'link' ? 'No links yet.' : 'Nothing shared yet. Pictures and links people share show up here.'}</p>`;
    };
    const load = async () => { try { const r = await C.api(`/chat/${encodeURIComponent(ch)}/catalog`); items = r.items || []; draw(); } catch (e) { const l = root && root.querySelector('.cat-list'); if (l) l.innerHTML = `<p class="cat-empty">${esc(e.message || 'Could not load the catalog.')}</p>`; } };
    root.addEventListener('click', e => {
      if (e.target === root || e.target.closest('[data-x]')) return close();
      const f = e.target.closest('[data-f]'); if (f) { filter = f.dataset.f; root.querySelectorAll('[data-f]').forEach(b => b.setAttribute('aria-pressed', String(b === f))); return draw(); }
      const j = e.target.closest('[data-jump]'); if (j) {
        const id = j.dataset.jump; close(); if (window.TribeShell) window.TribeShell.go('chat');
        setTimeout(() => { const el = document.querySelector(`.chat:not(.hidden) .msg[data-id="${CSS.escape(id)}"]`); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('cat-hit'); setTimeout(() => el.classList.remove('cat-hit'), 1600); } }, 250);
      }
    });
    const k = e => { if (e.key === 'Escape' && root) { close(); removeEventListener('keydown', k); } }; addEventListener('keydown', k);
    await load(); timer = setInterval(load, 8000);   // notes arrive as Flint reads
  }
  if (window.TribePalette && window.TribePalette.register) window.TribePalette.register(() => [{ kind: 'Action', label: 'Catalog: pictures and links shared in this chat', keys: 'catalog pictures images links shared media gallery flint', run: () => open() }]);
  window.TribeCatalog = { open };
})();
