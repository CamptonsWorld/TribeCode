// One reminder to link GitHub (feat/gh-nudge, docs/GITHUB-CONNECT.md). Shown once per person, ever, and only in a tribe
// that has code on GitHub, once the first screens (Make it yours, What do you want to make?) are done: after they open the
// tribe, a calm card bottom right (a bottom sheet on phones) says what linking does (you're on the tribe's code at once),
// with the sign-in block right there (github.js: a short code approved on github.com), a "No GitHub account? Make one
// free" link, and Skip. Showing it tells the host (POST /api/github/nudge), so it never comes back, on any device.
// Once linked, the card says which repos they were added to (GET /api/github/collab). It needs a GitHub client id on
// the host (config/github-client-id). Automated browsers never see it unless the address has ?ghnudge=1.
// Settings › GitHub › Team code (owner only): team(el) edits the repos people are added to and shows who is on them.
// Public: window.TribeGhNudge = { show(force), team(el) }
(function () {
  'use strict';
  const C = () => window.TribeClient;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = s => { try { return (window.TribeI18n && window.TribeI18n.t && window.TribeI18n.t(s, s)) || s; } catch { return s; } };
  const X = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const flag = () => { try { return new URLSearchParams(location.search).get('ghnudge'); } catch { return null; } };
  const allowed = () => flag() === '1' || (flag() !== '0' && !navigator.webdriver);
  let card = null, shown = false;

  function close() { if (!card) return; const c = card; card = null; removeEventListener('tribe:github', linked); c.remove(); }
  async function linked() {
    if (!card) return;
    const box = card.querySelector('.ghn-done'); if (!box) return;
    let repos = [];
    for (let i = 0; i < 6 && card; i++) {   // the server adds them in the background: give it a few seconds
      try { const v = (await C().api('/github/collab')).collab; repos = Object.entries((v.me && v.me.repos) || {}); if (repos.length && repos.every(([, r]) => r.state !== 'waiting' || i > 2)) break; } catch {}
      await new Promise(r => setTimeout(r, 1500));
    }
    if (!card) return;
    const line = ([n, r]) => `<li><a href="https://github.com/${esc(n)}" target="_blank" rel="noopener noreferrer">${esc(n)}</a> <small>${r.state === 'member' ? T("you're in") : r.state === 'invited' ? `<a href="${esc(r.url || `https://github.com/${n}/invitations`)}" target="_blank" rel="noopener noreferrer">${T('accept the invite')}</a>` : esc(r.error || T('waiting for the owner'))}</small></li>`;
    box.hidden = false;
    box.innerHTML = repos.length ? `<p class="ghn-lead">${T("You're on the tribe's code:")}</p><ul class="ghn-repos">${repos.map(line).join('')}</ul>` : `<p class="ghn-lead">${T('GitHub is linked. New code places the tribe adds will include you on their own.')}</p>`;
    const foot = card.querySelector('.ghn-acts'); if (foot) foot.innerHTML = `<button type="button" class="btn primary" data-ghn="close">${T('Done')}</button>`;
    card.querySelector('[data-ghn="close"]').onclick = close;
  }
  function show(force) {
    if (card || (shown && !force) || !window.TribeGitHub) return;
    shown = true;
    card = document.createElement('div');
    card.className = 'ghn'; card.id = 'ghn'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-labelledby', 'ghn-h'); card.tabIndex = -1;
    card.innerHTML = `<button type="button" class="ghn-x" data-ghn="skip" aria-label="${esc(T('Skip'))}">${X}</button>
      <span class="eyebrow">GitHub</span><h2 id="ghn-h">${T('Link your GitHub')}</h2>
      <p class="ghn-lead">${T("Link it once and you're on the tribe's code right away. No invite emails, no waiting.")}</p>
      <div class="ghn-sign" id="ghn-sign"></div>
      <div class="ghn-done" hidden></div>
      <p class="ghn-note">${T('No GitHub account?')} <a href="https://github.com/signup" target="_blank" rel="noopener noreferrer">${T('Make one free')}</a>${T(', then come back and tap Connect GitHub.')}</p>
      <div class="ghn-acts"><button type="button" class="btn ghost" data-ghn="skip">${T('Skip')}</button></div>`;
    document.body.appendChild(card);
    window.TribeGitHub.mount(card.querySelector('#ghn-sign'));
    card.querySelectorAll('[data-ghn="skip"]').forEach(b => b.onclick = close);
    card.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    addEventListener('tribe:github', linked);
    C().api('/github/nudge', { method: 'POST' }).catch(() => {});   // seen: never again
  }

  // a first screen, a guide, a sheet or a card is up (the ids flinttour.js waits for, plus sheets and the newcomer guide)
  const BUSY = '#pz, #fr-start, #fr-hi, #fg-intro, #wl, #intro, .ui-card, .sn, .modal, [role="dialog"][aria-modal="true"]';
  const busy = () => [...document.querySelectorAll(BUSY)].some(e => e.getClientRects().length)
    || !!(window.TribePersonalize && window.TribePersonalize.pending && window.TribePersonalize.pending());

  // after the tribe opens: ask the host once whether this person should see it
  async function check() {
    if (!allowed()) return;
    for (let i = 0; i < 40; i++) {
      const c = C();
      if (c && c.connected && c.connected() && c.state && c.state().me) break;
      await new Promise(r => setTimeout(r, 1500));
    }
    const c = C(); if (!c || !c.connected || !c.connected()) return;
    await new Promise(r => setTimeout(r, 2500));   // let the tribe settle first; never on top of a sheet
    let g = null; try { g = (await c.api('/github')).github; } catch {}
    if (!g || !g.nudge || g.signedIn) return;
    for (let i = 0; busy(); i++) { if (i >= 300) return; await new Promise(r => setTimeout(r, 2000)); }   // one thing at a time; still busy after ten minutes: next visit
    show();
  }
  // Settings › GitHub › Team code (the owner): the repos members are added to, and who is on them
  async function team(el) {
    const draw = v => {
      const who = (v.members || []).filter(m => m.login).map(m => `<li>${esc(m.name)} <small>@${esc(m.login)} · ${Object.values(m.repos).every(r => r.state === 'member') && Object.keys(m.repos).length ? T("on the code") : esc((Object.values(m.repos).find(r => r.state !== 'member') || {}).error || T('invited'))}</small></li>`).join('');
      el.innerHTML = `<div class="ghn-team"><div class="gh-line"><input class="input" id="ghn-repos" value="${esc((v.teamRepos || []).join(', '))}" placeholder="owner/name, owner/other" spellcheck="false" aria-label="${esc(T('Team repos'))}"><button type="button" class="btn" id="ghn-save">${T('Save')}</button></div>
        <small>${v.owner.ready ? T('Adding people with your GitHub sign-in.') : T('Sign in to GitHub above first: people are added with your sign-in.')} ${v.repos.length ? esc(T('Now:')) + ' ' + v.repos.map(esc).join(', ') : ''}</small>
        ${who ? `<ul class="ghn-repos">${who}</ul>` : ''}</div>`;
      el.querySelector('#ghn-save').onclick = async () => {
        try { draw((await C().api('/github/collab', { method: 'PUT', body: { repos: el.querySelector('#ghn-repos').value.split(/[\s,]+/).filter(Boolean) } })).collab); window.TribeApp && window.TribeApp.toast && window.TribeApp.toast(T('Saved. Members with GitHub linked are being added.')); }
        catch (e) { window.TribeApp && window.TribeApp.toast && window.TribeApp.toast(e.message); }
      };
    };
    try { draw((await C().api('/github/collab')).collab); } catch (e) { el.textContent = e.message; }
  }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', check); else check();
  window.TribeGhNudge = { show, team };
})();
