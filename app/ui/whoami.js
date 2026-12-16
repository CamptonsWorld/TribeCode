// "Who am I here?" (docs/SIGN-IN-PLAIN.md, USER-JOURNEY item 9): one sheet that says, in plain words, who this
// person is in this tribe and what lets them in. Four rows, each a yes or a no with one line on what it is for:
//   you (name and role) · this device (the key it holds) · a sign-in you can use anywhere · your Tribe ID.
// It is a map: every button opens the screen that already owns that thing (devlink.js, Settings › Account & sign-in,
// accounts.js). Nothing is stored and nothing on the server changes.
//
//   window.TribeWhoAmI = { open(anchor), close(), rows() -> Promise<rows>, verdict(rows) }
(function () {
  'use strict';
  const C = window.TribeClient;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = (s, v) => { let t = window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) || s : s; if (v) for (const k in v) t = t.split('{' + k + '}').join(v[k]); return t; };
  const svg = (k, s = 16) => (window.TribeIcons ? window.TribeIcons.svg(k, s) : '');
  const isPhone = () => matchMedia('(max-width: 820px)').matches;
  const desktop = () => !!window.__TAURI__;
  const solo = () => !!(window.TribeOffline && window.TribeOffline.solo && window.TribeOffline.solo());
  const live = () => !solo() && !!(C && C.hasToken && C.hasToken() && C.connected && C.connected());
  const here = () => (desktop() ? T('this app') : isPhone() ? T('this phone') : T('this browser'));
  const ROLE = { host: 'the owner', admin: 'an admin', mod: 'a moderator', builder: 'a builder', spectator: 'looking around (you can read, not change things)', agent: 'an AI helper' };
  const NAMES = { github: 'GitHub', google: 'Google', discord: 'Discord', apple: 'Apple' };
  const settingsName = () => { try { return JSON.parse(localStorage.getItem('tribecode.settings.v1') || '{}').name || ''; } catch { return ''; } };

  // ---------- the four rows ----------
  async function rows() {
    const st = (C && C.state && C.state()) || {}, me = st.me || null, tribe = (st.tribe && st.tribe.name) || T('this tribe');
    const A = window.TribeAccounts;
    const ID = window.TribeID, tid = ID && ID.id ? ID.id() : '';
    const out = [];
    if (!live() || !me) {   // no tribe: the name is this browser's, and nothing is signed in
      const name = (me && me.name) || settingsName();
      out.push({ id: 'you', yes: true, icon: 'user', title: name ? T('You are {name}', { name }) : T('You have no name here yet'),
        text: solo() ? T('You are working only in {here}. Nobody else can see this until you start or join a tribe.', { here: here() }) : T('You are not in a tribe on {here} yet.', { here: here() }) });
      out.push({ id: 'device', yes: false, icon: 'device', title: T('This device'), text: T('Nothing to sign in to yet. Your name and work are saved in {here} only.', { here: here() }),
        acts: [['start', solo() ? T('Move it into a tribe') : T('Start or join a tribe'), true]] });
      if (A && A.signedAs && A.signedAs()) out.push({ id: 'signin', yes: true, safe: true, icon: 'key', title: T('A sign-in you can use anywhere'), text: T('Signed in as {name}.', { name: A.signedAs() }), acts: [['account', T('Account settings')]] });
      else out.push({ id: 'signin', yes: false, icon: 'key', title: T('A sign-in you can use anywhere'), text: T('Not needed until you are in a tribe.') });
      out.push(idRow(tid));
      return out;
    }
    const role = ROLE[me.role] || ROLE.builder, hostHere = me.role === 'host' && (desktop() || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname));
    out.push({ id: 'you', yes: true, icon: 'user', title: T('You are {name}', { name: me.name }), text: T('In {tribe} you are {role}.', { tribe, role: T(role) }) });
    out.push({ id: 'device', yes: true, icon: 'device', title: T('This device'),
      text: hostHere ? T('{tribe} runs on this computer, so you are always let in here.', { tribe }) : T('{here} holds the key that lets you in. Clearing its saved data, or losing the device, removes the key.', { here: here().replace(/^./, c => c.toUpperCase()) }),
      acts: window.TribeDevLink ? [['another', T('Sign in on another device')]] : [] });
    let mine = { linked: [], providers: [] }; try { mine = (await C.api('/oauth/me')) || mine; } catch {}
    const linked = (mine.linked || []).map(l => NAMES[l.provider] || l.provider), on = (mine.providers || []).map(p => p.name || NAMES[p.id] || p.id);
    const signedAs = A && A.signedAs ? A.signedAs() : '';
    if (linked.length || signedAs) out.push({ id: 'signin', yes: true, safe: true, icon: 'key', title: T('A sign-in you can use anywhere'),
      text: [signedAs ? T('Signed in as {name}.', { name: signedAs }) : '', linked.length ? T('Linked: {list}.', { list: linked.join(', ') }) : '', T('It gets you back in from any device.')].filter(Boolean).join(' '), acts: [['account', T('Account settings')]] });
    else out.push({ id: 'signin', yes: false, icon: 'key', title: T('A sign-in you can use anywhere'),
      text: on.length ? T('Not set up. Link {list} and you can get back in from any device.', { list: on.join(', ') })
        : me.role === 'host' ? T('Not set up. You can turn on GitHub, Google or Discord sign-in for this tribe, or sign in on a second device now.')
          : T('Not set up. If you lose this device, the owner of {tribe} has to let you back in.', { tribe }),
      acts: [['account', on.length ? T('Link one') : T('Account settings'), on.length > 0]] });
    out.push(idRow(tid));
    return out;
  }
  function idRow(tid) {
    const ID = window.TribeID;
    if (tid) return { id: 'tribeid', yes: true, icon: 'shield', title: T('Your Tribe ID'), text: T('{id} · your own ID. It shows friends that your direct messages are really from you. It is saved on this device.', { id: ID.short(tid) }) };
    return { id: 'tribeid', yes: false, icon: 'shield', title: T('Your Tribe ID'), text: ID && ID.supported ? T('Not made yet. It is made the first time you open your direct messages.') : T('Not available here. It needs a secure (https) address.') };
  }
  // One sentence that answers the question. Amber when one device is the only way in.
  function verdict(list) {
    const by = k => list.find(r => r.id === k) || {};
    if (!by('device').yes) return { tone: 'warn', text: solo() ? T('You are a guest in {here}. Nothing here is signed in.', { here: here() }) : T('You are not in a tribe yet.') };
    if (by('signin').safe) return { tone: 'ok', text: T('You are signed in, and you can get back in from any device.') };
    return { tone: 'warn', text: T('You are signed in on this device only. Add a second way in so you cannot be locked out.') };
  }

  // ---------- the sheet ----------
  let st = null;
  function close() {
    if (!st) return; const s = st; st = null;
    document.removeEventListener('keydown', onKey, true); s.el.remove(); s.scrim.remove();
    try { s.back && s.back.focus && s.back.focus(); } catch {}
  }
  function onKey(e) { if (e.key === 'Escape' && st) { e.stopPropagation(); close(); } }
  const head = () => `<header class="who-h"><h2 id="who-t">${esc(T('Who am I here?'))}</h2><button class="tb-icon" data-who="close" aria-label="${esc(T('Close'))}">${svg('x', 18)}</button></header>`;
  function html(list) {
    const v = verdict(list);
    const li = list.map(r => `<li class="who-row ${r.yes ? '' : 'is-no'}" data-who-row="${r.id}" data-yes="${r.yes ? 1 : 0}"><span class="who-ic" aria-hidden="true">${svg(r.icon, 16)}</span><b>${esc(r.title)}</b>
      <span class="who-yn">${esc(r.id === 'you' ? '' : r.yes ? T('Yes') : T('No'))}</span><p>${esc(r.text)}</p>
      ${(r.acts || []).length ? `<span class="who-acts">${r.acts.map(([k, l, pr]) => `<button type="button" class="btn sm ${pr ? 'primary' : ''}" data-who="${k}">${esc(l)}</button>`).join('')}</span>` : ''}</li>`).join('');
    return `${head()}
      <p class="who-verdict is-${v.tone}" id="who-verdict"><span class="who-dot" aria-hidden="true"></span><span>${esc(v.text)}</span></p>
      <ul class="who-rows">${li}</ul>
      <p class="who-note">${esc(T('Nobody needs an account. The device’s key is enough. The other rows are extra ways to prove it is you.'))}</p>
      <div class="who-foot"><button class="btn ghost" data-who="close">${esc(T('Done'))}</button></div>`;
  }
  function run(k) {
    close();
    if (k === 'another') return window.TribeDevLink && window.TribeDevLink.open();
    if (k === 'account') return window.TribeSettings && window.TribeSettings.open('account');
    if (k === 'start') return solo() && window.TribeLocalSetup && window.TribeLocalSetup.where ? window.TribeLocalSetup.where() : window.TribeApp && window.TribeApp.openInvite && window.TribeApp.openInvite();   // a project in this browser: where should it live?
  }
  async function open(anchor) {
    close();
    const scrim = document.createElement('div'); scrim.className = 'who-scrim'; scrim.onclick = close;
    const el = document.createElement('div'); el.className = 'who' + (isPhone() ? ' sheet' : ''); el.id = 'who';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'who-t');
    el.innerHTML = `${head()}<p class="who-note" id="who-loading">${esc(T('Looking…'))}</p>`;
    document.body.append(scrim, el);
    st = { el, scrim, back: (anchor && anchor.focus ? anchor : null) || document.activeElement };
    document.addEventListener('keydown', onKey, true);
    el.addEventListener('click', e => { const b = e.target.closest('[data-who]'); if (b && st) run(b.dataset.who); });
    const list = await rows();
    if (st) st.el.innerHTML = html(list);
    const x = st && st.el.querySelector('[data-who="close"]'); if (x) x.focus();
  }

  (window.TribePaletteActions = window.TribePaletteActions || []).push(() => [{ kind: 'Action', label: T('Who am I here?'), keys: 'who am i signed in logged in account guest sign-in login identity tribe id device key', icon: 'i-users', run: () => open() }]);

  window.TribeWhoAmI = { open, close, rows, verdict };
})();
