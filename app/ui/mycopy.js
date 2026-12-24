// A copy on your own computer, and your own line on GitHub (server/mycopy.js; wave 6 of
// docs/AI-HELPERS-AND-OVERSIGHT.md). It sits inside the Backup on GitHub card (ghconnect.js backup()) for every member
// of a project that is on GitHub:
//   Get a copy on your computer   Open in GitHub Desktop · See it on GitHub · the one line for people who use a terminal
//   Your own line             Connect your own GitHub (when not linked) · Start my own line · then where it is, the
//                             line for a terminal, and Ask to bring it in (GitHub's own page)
// Nothing here writes to the person's disk: GitHub Desktop or their terminal does that, with their own sign-in.
// It is folded shut until asked for, so the card stays short.
// Public: window.TribeMyCopy = { card(el, { pid, before, open }) }
(function () {
  'use strict';
  const C = () => window.TribeClient;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = m => window.TribeApp && window.TribeApp.toast && window.TribeApp.toast(m);
  const copy = async t => { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } };
  const cmd = (t, k) => `<div class="myc-cmd"><code data-myc-text="${k}">${esc(t)}</code><button type="button" class="btn" data-myc-copy="${k}">Copy</button></div>`;

  function html(v, open) {
    const ln = v.line;
    const line = !v.canLine || !ln ? '' : `<div class="myc-part" data-myc-line="${ln.onGitHub ? 'on' : v.linked ? 'ready' : 'link'}"><b>Your own line</b>
      ${ln.onGitHub ? `<p>Your line is <code>${esc(ln.name)}</code>. Work there on your computer. Nothing changes the main version until it is brought in.</p>
          <div class="myc-acts"><a class="btn primary" href="${esc(ln.ask)}" target="_blank" rel="noopener noreferrer" data-myc="ask">Ask to bring it in</a><a class="btn" href="${esc(ln.url)}" target="_blank" rel="noopener noreferrer">See my line</a></div>
          <details class="myc-term"><summary>With a terminal</summary>${cmd(ln.checkout, 'checkout')}</details>`
        : v.linked ? `<p>A line of your own on the tribe's project, named <code>${esc(ln.name)}</code>. It starts as a copy of the main version.</p>
          <div class="myc-acts"><button type="button" class="btn primary" data-myc="line">Start my own line</button></div>`
        : `<p>Connect your own GitHub and you get a line of your own on the tribe's project, named <code>${esc(ln.name)}</code>.</p>
          <div class="myc-acts"><button type="button" class="btn" data-myc="link">Connect your own GitHub</button></div>`}</div>`;
    return `<details class="myc"${open ? ' open' : ''}><summary class="myc-sum">Get a copy on your computer</summary>
      <div class="myc-part"><b>A copy on your computer</b>
        <p>Work on the project with your own tools. It stays linked to the tribe through GitHub.</p>
        <div class="myc-acts"><a class="btn" href="${esc(v.desktop)}" data-myc="desktop">Open in GitHub Desktop</a></div>
        <small class="faint">Needs <a href="https://desktop.github.com/" target="_blank" rel="noopener noreferrer">GitHub Desktop</a>, which is free. To get new changes later, press Fetch origin there.</small>
        <details class="myc-term"><summary>With a terminal</summary>${cmd(v.clone, 'clone')}</details></div>
      ${line}
      <p class="myc-msg faint" data-myc-msg role="status" aria-live="polite"></p></details>`;
  }

  async function card(el, o = {}) {
    if (!el || !o.pid || !(C() && C().connected && C().connected())) { if (el) el.innerHTML = ''; return; }
    const path = `/projects/${encodeURIComponent(o.pid)}/mycopy`;
    let v = null; try { v = await C().api(path); } catch { v = null; }
    if (!el.isConnected) return;
    if (!v || !v.onGitHub) { el.innerHTML = ''; return; }
    const draw = () => {
      const was = el.querySelector('details.myc'); el.innerHTML = html(v, !!(was && was.open) || !!o.open);
      el.querySelectorAll('[data-myc-copy]').forEach(b => b.onclick = async () => { const t = el.querySelector(`[data-myc-text="${b.dataset.mycCopy}"]`); const done = await copy(t ? t.textContent : ''); b.textContent = done ? 'Copied' : 'Select it and copy'; });
      const mk = el.querySelector('[data-myc="line"]'); if (mk) mk.onclick = async () => {
        mk.disabled = true; mk.textContent = 'Starting it…';
        try { v = await C().api(path + '/line', { method: 'POST', body: {} }); draw(); const m = el.querySelector('[data-myc-msg]'); if (m) m.textContent = 'Your line is on GitHub. Pick it in GitHub Desktop under Current branch.'; }
        catch (e) { mk.disabled = false; mk.textContent = 'Start my own line'; const m = el.querySelector('[data-myc-msg]'); if (m) m.textContent = e.message; else toast(e.message); }
      };
      const lk = el.querySelector('[data-myc="link"]'); if (lk) lk.onclick = () => { if (o.before) o.before(); const G = window.TribeGitHubConnect; if (G && G.open) G.open({ pid: o.pid, self: true }); };
    };
    draw();
  }

  window.TribeMyCopy = { card };
})();
