// Free cloud, the one way (docs/CLOUD.md, docs/CLOUD-FRONT-DOOR.md part B). Every place that offers "Free cloud" shows
// these same fields and calls connect(): setuplocal.js (Where should it live?), phonehost.js (the phone chooser) and
// tribenew.js (the create flow).
//
//   First: TribeCode Cloud. One field, the tribe's name. connect({ cloud }) asks the farm (server/farm.js, POST
//   start.tribecode.org/api/create) for a new tribe and redeems its sign-in link, so the person is its host with nothing
//   to install and no second account. localStorage 'tribecode.cloud.start' points it at another farm (tests).
//   Under "Use my own Render account instead": the older way, below.
//
//   One button opens Render's deploy page for this repository. The person brings back two things: the address Render
//   gave them and the setup code. connect() then claims the empty cloud tribe for them (POST /api/bootstrap with the
//   code), so there is no "open the address, make yourself host, make an invite link, paste it back" any more.
//   A cloud tribe that already has people: paste an invite link in the same box and leave the code empty.
//
//   A tribe made here whose move did not finish (a dropped connection, a closed page) is remembered on this device, so
//   Try again goes on with it instead of finding its name taken. The screen calls done(server) when everything arrived.
//
//   A tribe that already runs on a computer or a server moves with its own button, TribeCopy.move() (tribecopy.js):
//   every screen with a Free cloud button asks running() first, so none of them opens an empty tribe instead.
//
// Public: window.TribeCloudHome = { RENDER, SUB, NEW, fields(prefix, values), wire(root, prefix, moveBtn), read(root, prefix), connect({ value, code, name, color }), done(server), running(), address(raw) }
//   values: { cloud, value, code } what is filled in, { lead, facts: [] } other words on top
(function () {
  'use strict';
  const RENDER = 'https://render.com/deploy?repo=https://github.com/CamptonsWorld/TribeCode';
  const START = () => { let v = ''; try { v = localStorage.getItem('tribecode.cloud.start') || ''; } catch {} return (v || 'https://start.tribecode.org').replace(/\/+$/, ''); };
  const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  // The row's one-line description wherever Free cloud is offered: what it gives and its limit, in one breath.
  const SUB = 'Online when your computer is off. Free, and it naps when nobody is there';
  const NEW = 'A new tribe in TribeCode Cloud, so friends can get in while your computer is off.';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tr = s => (window.TribeI18n && window.TribeI18n.t ? (window.TribeI18n.t(s, s) || s) : s);
  const OFF = () => window.TribeOffline, solo = () => !!(OFF() && OFF().solo && OFF().solo());
  const realFetch = (u, o) => (OFF() && OFF().realFetch ? OFF().realFetch(u, o) : fetch(u, o));
  const running = () => { const C = window.TribeClient; return !solo() && !(OFF() && OFF().active && OFF().active()) && !!(C && C.hasToken && C.hasToken() && window.TribeCopy); };

  // "https://tribecode-ab12.onrender.com/" or "tribecode-ab12.onrender.com" -> the origin; anything else -> ''.
  function address(raw) {
    let v = String(raw || '').trim(); if (!v) return '';
    if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
    try { const u = new URL(v); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') || /^(localhost|127\.0\.0\.1)$/.test(u.hostname) ? u.origin : ''; } catch { return ''; }
  }
  function invite(raw) {
    const P = window.TribePhoneHost; if (P && P.parseInvite) return P.parseInvite(raw);
    const m = String(raw || '').trim().match(/^(https?:\/\/[^/\s]+)\/join\/([A-Za-z0-9]{3,16})\/?$/); return m ? { server: m[1], code: m[2] } : null;
  }

  // The same words and fields everywhere. p is the id prefix of the screen that shows them (su, ph, tn).
  const FACTS = ['Free while TribeCode Cloud is new, with nothing to install and no other account.', 'It sleeps when nobody is there and wakes in a few seconds. It is saved before it sleeps.',
    'It is kept on TribeCode’s servers. Your code is safest with a GitHub backup too.'];
  function fields(p, v = {}) {
    const own = !!(v.value || v.code);
    return `<p class="ph-lead ch-lead">${tr(v.lead || 'Your tribe moves to TribeCode Cloud, so friends can get in while your computer is off.')}</p>
      <ul class="ch-facts">${(v.facts || FACTS).map(f => `<li>${tr(f)}</li>`).join('')}</ul>
      <label class="ph-lab" for="${p}-cname">${tr('Name your tribe')}</label>
      <input class="input" id="${p}-cname" maxlength="48" autocomplete="off" placeholder="Campfire Crew" value="${esc(v.cloud || '')}">
      <p class="ph-note ch-link" id="${p}-clink" aria-live="polite"></p>
      <p class="ph-note" id="${p}-cany" hidden>${tr("Anyone with this link picks a name and they're in.")}</p>
      <details class="ch-own" id="${p}-own"${own ? ' open' : ''}><summary>${tr('Use my own Render account instead')}</summary>
      <ul class="ch-facts">
        <li>${tr('It naps after 15 minutes with nobody there, and takes about a minute to wake.')}</li>
        <li>${tr('A nap wipes its files. Each person’s browser keeps a copy and puts it back. Your code is safest on GitHub.')}</li>
        <li>${tr('It runs in your own free Render account.')}</li>
      </ul>
      <div class="ph-acts ch-go"><a class="btn" id="${p}-render" href="${RENDER}" target="_blank" rel="noopener">${tr('Set up free cloud')}</a></div>
      <p class="ph-note">${tr('Render opens in a new tab. Sign in, tap Apply and wait a few minutes for the first build. Then bring two things back here.')}</p>
      <label class="ph-lab" for="${p}-addr">${tr('Your cloud address')}</label>
      <input class="input" id="${p}-addr" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://tribecode-xxxx.onrender.com" value="${esc(v.value || '')}">
      <label class="ph-lab" for="${p}-code">${tr('Setup code')}</label>
      <input class="input" id="${p}-code" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(v.code || '')}">
      <p class="ph-note">${tr('The code is TRIBE_SETUP_CODE in the Environment tab of your Render service. Already has people? Paste an invite link from it as the address and leave the code empty.')}</p>
      </details>`;
  }
  // One main button at a time. TribeCode Cloud: the screen's own Move button. With "my own Render account" open:
  // Set up first; once an address is typed, the Move button takes over.
  function wire(root, p, moveBtn) {
    const a = root.querySelector(`#${p}-addr`), go = root.querySelector(`#${p}-render`), own = root.querySelector(`#${p}-own`), cn = root.querySelector(`#${p}-cname`), link = root.querySelector(`#${p}-clink`), any = root.querySelector(`#${p}-cany`);
    if (!a || !go) return;
    const sync = () => {
      const render = !!(own && own.open) && !a.value.trim();
      go.classList.toggle('primary', render); if (moveBtn) moveBtn.classList.toggle('primary', !render);
      if (link && cn) { const s = slug(cn.value); link.textContent = s ? `${tr('Your link:')} tribecode.org/t/${s}` : ''; if (any) any.hidden = !s; }
    };
    a.addEventListener('input', sync); if (cn) cn.addEventListener('input', sync); if (own) own.addEventListener('toggle', sync); sync();
  }
  // What the person filled in. With "my own Render account" open it is the address and code; otherwise the tribe's name.
  const read = (root, p) => {
    const val = id => ((root.querySelector(`#${p}-${id}`) || {}).value || '').trim(), own = root.querySelector(`#${p}-own`);
    return own && !own.open ? { value: '', code: '', cloud: val('cname') } : { value: val('addr'), code: val('code'), cloud: null };
  };

  const offline = e => /Failed to fetch|NetworkError|Load failed/i.test(String(e && e.message));
  const json = (url, o) => realFetch(url, o).then(async r => ({ r, d: await r.json().catch(() => ({})) }));
  const POST = body => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  // ---------- a tribe that was made, and whose move did not finish yet ----------
  const MADE = 'tribecode.cloud.made', WEEK = 7 * 864e5;
  const madeAll = () => { try { return JSON.parse(localStorage.getItem(MADE) || '{}') || {}; } catch { return {}; } };
  function keep(k, v) {
    const all = madeAll(); for (const x of Object.keys(all)) if (!(Date.now() - all[x].at < WEEK)) delete all[x];
    if (v) all[k] = { ...v, at: Date.now() }; else delete all[k];
    try { localStorage.setItem(MADE, JSON.stringify(all)); } catch {}
  }
  function done(server) { const all = madeAll(); for (const k of Object.keys(all)) if (all[k].server === server) keep(k, null); }
  // what is moving: the tribe in this browser, or the one this page is signed in to
  const moving = () => { const C = window.TribeClient; return solo() ? 'browser' : C && C.hasToken && C.hasToken() && C.base ? C.base() : 'new'; };
  // Is the sign-in it gave this person still good? false: that tribe is gone or knows nobody by this key, so start over.
  async function known(k) {
    const m = madeAll()[k]; if (!m || !m.token) return null;
    let x; try { x = await json(m.server + '/api/me', { headers: { Authorization: 'Bearer ' + m.token }, cache: 'no-store' }); } catch { return m; }   // no answer now: what comes next says so in its own words
    if ([401, 403, 404, 410].includes(x.r.status)) { keep(k, null); return null; }
    return m;
  }

  // Answers { server, token, claimed } (claimed: this person is now its host) or throws an Error with a plain sentence.
  // err.field is 'addr' or 'code': which box to put the cursor in.
  // TribeCode Cloud: the farm makes the tribe and answers with a sign-in link; redeeming it makes this person its host.
  async function makeCloud(title, who) {
    const bad = (msg, field) => Object.assign(new Error(tr(msg)), { field: field || 'cname' });
    if (!slug(title) || slug(title).length < 3) throw bad('Give your tribe a name, 3 letters or more.');
    const k = `${START()} ${slug(title)} ${moving()}`; let m = await known(k) || madeAll()[k];
    if (!m) {
      let x; try { x = await json(START() + '/api/create', POST({ tribe: title, name: who })); }
      catch (e) { throw bad('Couldn’t reach TribeCode Cloud. Check your connection and try again in a minute.'); }
      const j = x.d; if (!x.r.ok || !j.url || !j.signin) throw Object.assign(new Error(j.error || tr('TribeCode Cloud didn’t answer as expected. Try again in a minute.')), { field: 'cname', taken: !!j.taken });
      keep(k, m = { server: j.url, share: j.share, signin: j.signin });
    }
    const key = (/\/m\/([^/]+)\//.exec(m.signin) || [])[1];
    for (let i = 0; i < 4 && !m.token; i++) {   // the new tribe may still be waking behind its link
      const x = await json(m.server + '/api/device-link/redeem', POST({ key })).catch(() => null);
      if (x && x.d.token) keep(k, m = { ...m, token: x.d.token });
      else if (x && x.r.status === 404 && x.d.error) { keep(k, null); break; }   // it answers, and does not know this link: nothing to go on with
      else await new Promise(ok => setTimeout(ok, 1500));
    }
    if (!m.token) throw Object.assign(new Error(`${tr('Your tribe is made, but signing in took too long. Open it here:')} ${m.signin}`), { field: 'cname' });
    return { server: m.server, token: m.token, claimed: true, share: m.share, cloud: true };
  }

  async function connect({ value, code, name, color, cloud } = {}) {
    const bad = (msg, field) => Object.assign(new Error(tr(msg)), { field });
    const who = name && name !== 'Me' ? name : 'Host';
    if (cloud != null && !String(value || '').trim()) return makeCloud(String(cloud), who);
    const inv = invite(value), at = inv ? `${inv.server}/join/${inv.code}` : address(value), k = `${at} ${moving()}`;
    const m = at ? await known(k) : null; if (m) return { server: m.server, token: m.token, claimed: !!m.claimed };
    const joined = (server, token, claimed) => { keep(k, { server, token, claimed }); return { server, token, claimed }; };
    if (inv) {
      let x; try { x = await json(`${inv.server}/api/join`, POST({ code: inv.code, name: who, color })); }
      catch (e) { throw bad('Couldn’t reach that cloud tribe. It may be waking up: try again in a minute.', 'addr'); }
      if (!x.r.ok || !x.d.token) throw Object.assign(new Error(x.d.error || tr('That invite didn’t work. Make a fresh link in your cloud tribe and paste it again.')), { field: 'addr' });
      return joined(inv.server, x.d.token, false);
    }
    const server = at;
    if (!server) throw bad('Paste the address Render gave you, like https://tribecode-xxxx.onrender.com', 'addr');
    let h = null;
    try { const r = await realFetch(server + '/api/health', { cache: 'no-store' }); h = r.ok ? await r.json().catch(() => null) : null; } catch { h = null; }
    if (!h || !h.ok) throw bad('Nothing answered at that address yet. The first build takes a few minutes, and a napping server takes about a minute to wake. Try again shortly.', 'addr');
    if (h.members) throw bad('That cloud tribe already has a host. Paste an invite link from it as the address instead.', 'addr');
    if (!code) throw bad('Enter the setup code. It is TRIBE_SETUP_CODE in the Environment tab of your Render service.', 'code');
    let x; try { x = await json(server + '/api/bootstrap', POST({ name: who, color, setupCode: code })); }
    catch (e) { throw bad(offline(e) ? 'Couldn’t reach your cloud tribe. Try again in a minute.' : String(e.message || e), 'addr'); }
    if (x.r.status === 403) throw bad('That setup code is not right. Copy TRIBE_SETUP_CODE from the Environment tab of your Render service.', 'code');
    if (!x.r.ok || !x.d.token) throw Object.assign(new Error(x.d.error || `${tr('The server said')} ${x.r.status}.`), { field: 'addr' });
    return joined(server, x.d.token, true);
  }

  window.TribeCloudHome = { RENDER, SUB, NEW, fields, wire, read, connect, done, running, address, slug };
})();
