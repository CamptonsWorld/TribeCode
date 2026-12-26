// Connection to the tribe server: REST + WebSocket with auto-reconnect.
(function () {
  const S = window.TribeStore;
  const CAME = location.hash;   // the address somebody opened, before the app writes its own
  const listeners = {};
  let sock = null, retry = 0, state = { status: 'offline', members: [], me: null, tribe: null };

  const emit = (t, d) => [...(listeners[t] || [])].forEach(fn => { try { fn(d); } catch (e) { console.error(e); } });

  function base() {
    // A page served by a TribeCode server talks to that server. The Windows desktop app's own page is also http
    // (http://tauri.localhost), but that origin is the app's bundled files, not a server: every API call there came
    // back as index.html, so sign-in silently failed. The desktop app uses its saved server (its own on :4747).
    // feat/stablelinks: a page whose own address stopped answering may have switched to another address of the same tribe.
    if (/^https?:$/.test(location.protocol) && !/(^|\.)tauri\.localhost$/i.test(location.hostname)) { const o = window.TribeAddr && window.TribeAddr.override(); return o ? o.to : location.origin; }
    return (S.get().server && S.get().server.url) || 'http://localhost:4747';
  }
  const token = () => (S.get().server && S.get().server.token) || '';
  // a short mark of this sign-in: what a device keeps (copies.js, chatkeep.js, standIn below) is only for the sign-in that saw it
  function signMark() { let h = 5381; for (const c of token()) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h.toString(36); }

  // Project rooms: every call says which project it is about (the server scopes tasks, docs, chat… to it).
  const projKey = () => 'tribecode.project:' + base();
  const project = () => state.project || null;
  // The one that was open last, until the tribe has said which one it is now. Two tabs of one browser can be in two projects:
  // when the other tab opens one, this tab notes what it has open itself, for its next start.
  const tabKey = () => 'tribecode.tab:' + base();
  function lastProject() {
    if (state.project) return state.project; if (!token()) return null;
    try { const last = localStorage.getItem(projKey()), [theirs, mine, of] = JSON.parse(sessionStorage.getItem(tabKey()) || '[]'); return (theirs && theirs === last && of === signMark() ? mine : last) || null; } catch { return null; }
  }
  addEventListener('storage', e => { if (e.key === projKey() && e.newValue && state.project) try { sessionStorage.setItem(tabKey(), JSON.stringify([e.newValue, state.project, signMark()])); } catch {} });
  const T = s => (window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) || s : s);
  const noAnswer = () => Object.assign(new Error(T('Your tribe can’t be reached right now. Try again when it’s back.')), { offline: true });
  // Several parts of the page ask for the same thing at the same moment (opening a project asked for its changes 16 times).
  // The same question shares one answer while that is on its way. When this device sent something or the tribe said something
  // in between, the answer may be from before that: whoever joined later asks again. Everybody reads it for themselves, so one
  // part can't change what another one got.
  const asked = new Map(); let turn = 0;
  const moved = () => { turn++; asked.clear(); };
  async function share(key, ask) {
    for (let i = 0; i < 3; i++) {
      const a = asked.get(key), t = turn; if (!a || Date.now() - a.at > 4000) break;
      const r = await a.all; if (t === turn) return r;
    }
    const it = { at: Date.now(), res: ask() }, over = () => { if (asked.get(key) === it) asked.delete(key); };
    it.all = it.res.then(r => r.said.then(() => r, () => r)); it.all.then(over, over); asked.set(key, it);
    return it.res;
  }
  // A project that opens asks about sixty things, and a browser sends six at a time: what you look at goes first.
  const FRONT = /^\/(chat\/|channels|docs\b|dash\/band|coord\/plan|lanes$|preview|(projects|tasks)(\?|$)|projects\/[^/]+\/(pulse|sync|living|versions|company|site-config|app-config)(\?|$))/;
  let opened = 0;   // when this project was opened
  async function api(path, { method = 'GET', body, project: pj, keepalive, now } = {}) {
    const pid = pj || project();
    // awaywork.js: a task or a page the tribe can't take right now waits in the outbox; whoever asked gets it back as it will be
    const AW = method !== 'GET' && !now && token() && window.TribeAway && window.TribeAway.takes(method, path) ? window.TribeAway : null;
    if (AW && method === 'POST') body = { cid: cid(), ...body };   // the tribe makes it once, also when its answer got lost and it is asked again
    if (AW && state.status !== 'online') return AW.wait(method, path, body, pid);
    if (method === 'GET' && /^\/docs\/w-[\w-]+$/.test(path)) { const d = window.TribeAway.doc(path.slice(6), pid); if (d) return { doc: d }; }   // a page that still waits
    const text = body ? JSON.stringify(body) : undefined;
    // p12 (copies.js): what you can see is kept on this device, and read from there when the tribe can't be reached
    const CP = method === 'GET' && !now && window.TribeCopies && window.TribeCopies.copyable(path) ? window.TribeCopies : null;
    const copy = () => { const c = CP && (CP.read(base(), pid || lastProject(), path) || CP.read(base(), pid, path)); return c && window.TribeAway ? window.TribeAway.over(path, c, pid) : c; };
    const send = () => fetch(base() + '/api' + path, {
      method, headers: { 'Content-Type': 'application/json', ...(token() ? { Authorization: 'Bearer ' + token() } : {}), ...(pid ? { 'X-Project': pid } : {}) },
      body: text, ...(keepalive && (!text || text.length < 60000) ? { keepalive: true } : {}),   // feat/site-v2: a save that outlives the page
      ...(method === 'GET' && Date.now() - opened < 3000 && !FRONT.test(path) ? { priority: 'low' } : {}),
    }).then(r => { const said = r.text(); said.catch(() => {}); return { ok: r.ok, status: r.status, statusText: r.statusText, said }; });
    if (method !== 'GET') moved();
    let res, said;
    try {
      const ask = method === 'GET' && !now ? share([base(), token(), pid, path].join(' '), send) : send();
      // out of reach, and there is a copy: a computer that is off can take a minute to not answer, so don't wait for that
      res = await (CP && state.status !== 'online' && copy() ? Promise.race([ask, new Promise((ok, no) => setTimeout(no, 1500))]) : ask);
      said = await res.said.catch(e => { if (res.ok) throw e; return ''; });   // the line broke in the middle of the answer
    } catch { const c = copy(); if (c) return c; if (AW) return AW.wait(method, path, body, pid); throw noAnswer(); }
    if (res.status === 502 || res.status === 503 || res.status === 504 || res.status === 530) { const c = copy(); if (c) return c; if (AW) return AW.wait(method, path, body, pid); throw Object.assign(noAnswer(), { status: res.status }); }   // a tunnel answering for a computer that is off
    let data = {}; try { data = JSON.parse(said); } catch {}
    if (method !== 'GET') moved();   // asked while this was on its way: that answer may not have it yet
    if (res.ok && window.TribeCopies) { if (CP) CP.keep(base(), pid, path, data); else if (method !== 'GET') window.TribeCopies.touch(); }
    if (res.status === 402 && data && data.need) { try { window.dispatchEvent(new CustomEvent('tribe-402', { detail: data })); } catch {} }   // harden: the server's plan/credits gate -> the plans pop-out (premium.js)
    if (res.status === 403 && data && data.need) { try { window.dispatchEvent(new CustomEvent('tribe-403', { detail: data })); } catch {} }   // feat/group-styles: the refusal says who can do it -> the "Ask them" bar (groupstyle.js)
    if (!res.ok) throw Object.assign(new Error(data.error || res.statusText), { status: res.status, data });
    return data;
  }

  // ---------- the outbox: actions show at once and send in order, even while the server is waking up ----------
  // Each item is { id, path, method, body, kind, ch, at, of, was }. Network trouble (no answer, 5xx, 429) keeps it queued and retries;
  // a real refusal (4xx) drops it and tells the page ('outbox-failed'). Kept per server in localStorage, so a reload keeps it.
  const OB = () => 'tribecode.outbox:' + base();
  const obLoad = () => { try { const a = JSON.parse(localStorage.getItem(OB()) || '[]'); return Array.isArray(a) ? a.slice(0, 2000) : []; } catch { return []; } };
  let outbox = null, others = [], obOf = '', flushing = false, flushTimer = null, refused = 0;
  // Yours. What somebody else wrote on this device waits until they are signed in again: you don't see it, and it never goes in your name.
  const who = () => (state.me || (last() || {}).me || {}).id || '';
  function ob() {
    const of = who(); if (outbox && obOf === of) return outbox;
    const all = outbox ? outbox.concat(others).sort((a, b) => a.at - b.at) : obLoad(); obOf = of;
    others = all.filter(notMine); return (outbox = all.filter(it => !notMine(it)));
  }
  const notMine = it => !!it.of && it.of !== obOf;
  const gone = id => { outbox = ob().filter(x => x.id !== id); others = others.filter(x => x.id !== id); };
  function obStore() {
    const text = JSON.stringify(ob().concat(others));
    try { localStorage.setItem(OB(), text); } catch { try { window.TribeCopies.makeRoom(); localStorage.setItem(OB(), text); } catch {} }   // this device is full: what you wrote goes before copies of what the tribe has
  }
  function obSave() { obStore(); emit('outbox', ob()); }
  // Two windows of the app on one device: both know what waits, and one of them sends it (flush).
  const wins = window.BroadcastChannel ? new BroadcastChannel('tribecode.outbox') : null;
  const tell = (what, it, r) => { if (wins) try { wins.postMessage({ at: OB(), what, it, r }); } catch {} };
  let going = '';   // what the other window is sending right now
  if (wins) wins.onmessage = ({ data: { at, what, it, r } }) => {
    if (at !== OB()) return; if (what === 'goes') { going = it.id; return; } if (going === it.id) going = '';
    const l = ob(), i = l.findIndex(x => x.id === it.id), had = i >= 0;
    if (what === 'waits') { if (had) l[i] = it; else (notMine(it) ? others : l).push(it); if (!flushing) { clearTimeout(flushTimer); flushTimer = setTimeout(flush, 4000); } }   // that window may be closed before it has sent it
    else { gone(it.id); if (had && what === 'sent') { made(it, r); emit('outbox-sent', { item: it, result: r }); } }
    emit('outbox', ob());
  };
  const cid = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  function queue(path, body = {}, { method = 'POST', kind = 'action', ch = null, label = '', project: pj, was } = {}) {   // was: what a changed page started from (awaywork.js)
    const item = { id: body.cid || cid(), path, method, body: { ...body, cid: body.cid || undefined }, kind, ch, at: Date.now(), of: who() || undefined, project: pj || lastProject(), ...(label ? { label: String(label).slice(0, 80) } : {}), ...(was ? { was } : {}) };
    ob().push(item); obSave(); tell('waits', item); flush(); return item;
  }
  const sending = id => going === id || (flushing && (ob()[0] || {}).id === id);   // on its way right now: too late to change it
  function amend(id, body, was) { const it = ob().find(x => x.id === id); if (!it || sending(id)) return false; Object.assign(it.body, body); if (was) it.was = was; obSave(); tell('waits', it); flush(); return true; }
  // Something made while the tribe was away has a real name now: what waits for it goes to that one.
  function made(it, r) {
    const name = it.method === 'POST' && r && ((r.task && r.task.id) || (r.doc && r.doc.slug)), was = '/w-' + it.body.cid;
    if (name) for (const x of ob()) if (x.path.endsWith(was)) x.path = x.path.slice(0, -was.length) + '/' + name;
  }
  async function flush() {
    if (flushing || !ob().length || !token() || revoked === token()) return; flushing = true; clearTimeout(flushTimer);
    // one window at a time. One that has been at it for this long was put to sleep in the middle of it (a phone does that)
    try { await (navigator.locks ? navigator.locks.request(OB(), { ifAvailable: true }, mine => { if (mine || ++refused > 10) { refused = 0; return sendAll(); } }) : sendAll()); } catch {}
    flushing = false; if (ob().length) flushTimer = setTimeout(flush, 4000);
  }
  async function sendAll() {
    while (ob().length) {
      const it = ob()[0]; tell('goes', it);
      try {
        // some of it may have reached the tribe already: look first, then put the two together (awaywork.js settle)
        if (it.was && it.was.sent) throw Object.assign(new Error('look'), { status: 409, data: await api(it.path, { project: it.project, now: true }) });
        const r = await api(it.path, { method: it.method, body: it.body, project: it.project, now: true }); gone(it.id); made(it, r); obStore(); tell('sent', it, r); emit('outbox-sent', { item: it, result: r }); emit('outbox', ob());
        if (retryTimer) connect();   // the tribe is back: no need to wait for the next try
      } catch (e) {
        if (!e.status || e.status >= 500 || e.status === 429 || e.status === 401) { tell('waits', it); break; }   // offline or waking up: try again soon. Signed out: it waits until you are back
        gone(it.id); obStore(); tell('gone', it); emit('outbox-failed', { item: it, error: e.message, status: e.status, data: e.data }); emit('outbox', ob());
      }
    }
  }
  addEventListener('online', () => { flush(); if (token() && state.status !== 'online') { retry = 0; connect(); } });   // network back: reconnect now, not after the back-off

  function setStatus(s) { state.status = s; emit('status', state); if (s === 'online') setTimeout(flush, 200); }

  let retryTimer = null, revoked = '';   // revoked: the key the server refused (tribe-signed-out)
  // ---------- cloud save (server/cloudsave.js): this device keeps a sealed copy of the tribe ----------
  // A free cloud host wipes its files when it naps. Whoever comes back first puts the tribe back from their copy;
  // later arrivals add what they have. If nobody here has a copy yet, we wait calmly instead of signing you out.
  const CS = () => 'tribecode.cloudsave:' + base();
  let cloud = false, saveTimer = null, saveEvery = null, waiting = false;
  const readCopy = () => { try { return JSON.parse(localStorage.getItem(CS()) || 'null'); } catch { return null; } };
  async function cloudRevive() {
    let h; try { h = await api('/health'); } catch { return 'down'; }
    cloud = !!h.cloud;
    if (!h.cloud || !h.cloudSave || h.members > 0) return 'ok';
    const copy = readCopy(); if (!copy || !copy.files) return 'empty';
    try { await api('/cloud/restore', { method: 'POST', body: { files: copy.files, sigs: copy.sigs } }); note('😴 Your tribe had a nap. Brought everything back from this device.'); return 'restored'; }
    catch { return 'empty'; }
  }
  async function cloudSave() {
    if (!cloud || !token()) return;
    try { const s = await api('/cloud/snapshot'); if (s && s.enabled) localStorage.setItem(CS(), JSON.stringify({ at: s.at, files: s.files, sigs: s.sigs })); } catch {}
  }
  const cloudSoon = () => { if (!cloud) return; clearTimeout(saveTimer); saveTimer = setTimeout(cloudSave, 15000); };
  async function cloudJoined() {   // after each sign-in: add what this device has, then refresh its copy every minute
    if (!cloud) return;
    const copy = readCopy();
    if (copy && copy.files) { try { await api('/cloud/merge', { method: 'POST', body: { files: copy.files, sigs: copy.sigs } }); } catch {} }
    cloudSave(); if (!saveEvery) saveEvery = setInterval(cloudSave, 60000);
  }
  function note(text, opts = {}) {
    let el = document.getElementById('cloud-note');
    if (!el) { el = document.createElement('div'); el.id = 'cloud-note'; el.setAttribute('role', 'status'); el.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:9999;max-width:min(560px,calc(100vw - 32px));padding:12px 16px;border-radius:12px;background:#1E242D;border:1px solid #F26B1D;color:#F8FAFC;font:500 14px/1.45 Inter,system-ui,sans-serif;display:flex;gap:12px;align-items:center;box-shadow:0 8px 24px rgba(0,0,0,.35)'; document.body.appendChild(el); }
    el.innerHTML = ''; const t = document.createElement('span'); t.textContent = text; el.appendChild(t);
    if (opts.action) { const b = document.createElement('button'); b.textContent = opts.action[0]; b.style.cssText = 'flex:none;padding:6px 10px;border-radius:8px;border:1px solid #45403D;background:transparent;color:inherit;font:inherit;cursor:pointer'; b.onclick = opts.action[1]; el.appendChild(b); }
    clearTimeout(note.t); if (!opts.stay) note.t = setTimeout(() => el.remove(), 6000);
  }
  async function waitForTribe() {   // the tribe woke up empty and this device has no copy: wait for a friend's copy
    if (waiting) return; waiting = true;
    note('😴 The tribe is waking up. Waiting for a friend whose device has the saved copy…', { stay: true, action: ['Start fresh', async () => { if (await window.TribeUI.sure('Start a fresh tribe? You will need the setup code, and old messages come back only when a friend with a saved copy opens TribeCode.', { yes: 'Start fresh' })) { S.set({ server: { url: base(), token: '' } }); location.reload(); } }] });
    for (let i = 0; i < 360; i++) {
      await new Promise(r => setTimeout(r, 5000));
      try { const h = await api('/health'); if (h.members > 0) break; } catch {}
    }
    waiting = false; const el = document.getElementById('cloud-note'); if (el) el.remove();
  }

  // ---------- feat/stablelinks: the address book (addrbook.js) ----------
  // While connected, remember the tribe's addresses. When this one stops answering, quietly try the others and move to
  // the first that proves it is the same tribe. The outbox and the room you were in come along.
  const A = () => window.TribeAddr;
  let failing = false, lastFailover = 0;
  function learnAddresses(tribe, addresses) {
    const id = tribe && tribe.id; if (!A() || !id) return;
    A().learn(id, { name: tribe.name, addresses, good: base() });
    state.tribeId = id; emit('addresses', addresses || []);
  }
  function moveTo(u) {
    const items = ob().concat(others); const pj = lastProject();
    const oldOb = OB(), from = base();
    A().use(u, state.tribeId || (A().entry(null, from) || {}).tribeId, S);
    if (base() === from) return false;
    outbox = null; const here = ob(), ids = new Set(here.concat(others).map(x => x.id));
    items.forEach(x => { if (!ids.has(x.id)) (x.of && x.of !== obOf ? others : here).push(x); }); obSave();
    try { if (oldOb !== OB()) localStorage.removeItem(oldOb); if (pj) localStorage.setItem(projKey(), pj); } catch {}
    emit('address-switched', { from, to: base() });
    return true;
  }
  function tryOtherAddresses(me) {
    if (!A() || failing || cloud || Date.now() - lastFailover < 8000) return;
    failing = true;
    A().failover(base(), token(), state.tribeId).then(u => {
      failing = false; lastFailover = Date.now();
      if (u && state.status !== 'online' && token() && moveTo(u)) { retry = 0; connect(); }
      else emit('status', state);   // the words may change (moved to a new address)
    }).catch(() => { failing = false; lastFailover = Date.now(); });
  }

  // ---------- opened while the tribe's computer is off ----------
  // Who you are, who is in the tribe and its name stay on this device from the last hello. When nobody answers, they stand
  // in with the project that was open last, so a fresh start shows what a page that stayed open would (docs/COPIES.md).
  const LAST = () => 'tribecode.last:' + base();
  function rememberTribe() {
    clearTimeout(rememberTribe.t);
    rememberTribe.t = setTimeout(() => { if (state.me && !state.stoodIn) try { localStorage.setItem(LAST(), JSON.stringify({ of: signMark(), me: state.me, tribe: state.tribe, members: state.members })); } catch {} }, 1000);
  }
  let lastK = null;   // { me, tribe, members }: only for the sign-in it was kept for
  function last() {
    if (!token()) return null; if (lastK && lastK.of === signMark()) return lastK;
    try { const k = JSON.parse(localStorage.getItem(LAST()) || 'null'); lastK = k && k.of === signMark() && k.me && Array.isArray(k.members) ? k : null; } catch { lastK = null; }
    return lastK;
  }
  function standIn() {
    const k = state.me ? null : last(); if (!k) return;
    Object.assign(state, { stoodIn: true, me: k.me, tribe: k.tribe, members: k.members.map(m => ({ ...m, online: false })), project: lastProject() });
    const pj = window.TribeCopies && window.TribeCopies.peek(state.project, '/projects'); if (pj && Array.isArray(pj.projects)) state.projects = pj.projects;
    emit('presence', state.members);
  }
  if (token()) setTimeout(() => { if (!state.me) { standIn(); if (state.me) emit('status', state); } }, 4000);   // a computer that is off can take a minute to not answer

  // Your own name, color, picture or role changed while you are in (here, on your other device, or a host made you an admin):
  // `me` takes it from the list of people at once, not after the next reload.
  const MINE = ['name', 'color', 'role', 'mode', 'projects', 'guest', 'guestUntil', 'testLink', 'avatar', 'mutedUntil'];   // server/index.js publicMember()
  function freshMe() {
    const me = state.me, now = me && (state.members || []).find(m => m.id === me.id); if (!now) return;
    const was = JSON.stringify(MINE.map(k => me[k]));
    for (const k of MINE) if (now[k] === undefined) delete me[k]; else me[k] = now[k];
    if (JSON.stringify(MINE.map(k => me[k])) !== was) setTimeout(() => emit('me', me), 0);   // after everybody has the new list
  }

  let seenEra = '';   // which life of the tribe this page shows (hello.era)
  let seenBoot = 0;   // fix/dev-refresh: the dev server's boot stamp (hello.boot), only sent by `--dev`
  function devReload() {
    const busy = (window.TribeDocs && window.TribeDocs.isDirty()) || (window.TribeHuddle && window.TribeHuddle.inCall());
    if (busy) window.TribeApp && window.TribeApp.toast('A new version is ready. It loads when you finish what you are doing.');
    else setTimeout(() => location.reload(), 300);
  }
  // What you made alone can move into a real tribe while the page stays open. From the moment the key is that tribe's, every
  // question goes there: the project you had open in the last one isn't one of its. (A new key for the same tribe changes nothing.)
  let at = { base: base(), token: token() };
  S.on(() => {
    if (!token()) return;
    const was = at, alone = x => x.token === 'offline-demo'; at = { base: base(), token: token() };
    if (!was.token || was.token === at.token || (was.base === at.base && !alone(was) && !alone(at))) return;
    state.project = null; state.project = lastProject();
    state.projects = []; emit('other-tribe', null);
  });
  function connect() {
    clearTimeout(retryTimer); retryTimer = null;
    // Replacing a socket: detach it first, or its close event would schedule yet another connect()
    // that closes the new socket, and so on (a reconnect loop whenever connect() ran twice).
    if (sock) { const old = sock; sock = null; old.onclose = old.onmessage = old.onopen = null; try { old.close(); } catch {} }
    if (!token()) { setStatus('offline'); return; }
    setStatus('connecting');
    const want = lastProject();   // a break in the line leaves you where you are, also when another tab went on to another project
    const url = base().replace(/^http/, 'ws') + '/ws?token=' + encodeURIComponent(token()) + (want ? '&project=' + encodeURIComponent(want) : '');
    // feat/offline-demo: in the offline demo tribe the socket is a pretend one (app/ui/offline.js)
    const me = sock = (window.TribeOffline && window.TribeOffline.active() ? window.TribeOffline.socket(url) : new WebSocket(url));
    sock.onopen = () => { retry = 0; setStatus('online'); sendActivity(); };
    sock.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      // who is where, or typing: nothing the tribe has. Your own move to another project comes back as `presence`.
      if (!/^(place|typing|cursor)$/.test(m.type) && !(m.type === 'presence' && Date.now() - opened < 1000)) moved();
      emit('ws', m);   // every message, for feature modules (captions, typing, DMs…)
      // the tribe went back to a restore point (server/goback.js): this page still shows what was undone, so it starts again
      if (m.type === 'hello' && m.tribe) { const e = m.tribe.id + ':' + (m.era || 0); if (seenEra && seenEra !== e && seenEra.startsWith(m.tribe.id + ':')) { location.reload(); return; } seenEra = e; }
      const wasIn = m.type === 'hello' && state.tribe && m.tribe && state.tribe.id === m.tribe.id ? state.project : null;
      if (m.type === 'hello') { setProject(m.project, m.projects); learnAddresses(m.tribe, m.addresses); }
      if (m.type === 'addresses' && m.tribeId) learnAddresses({ ...(state.tribe || {}), id: m.tribeId }, m.addresses);
      if (m.type === 'chat' && m.message && m.message.cid) document.querySelectorAll(`.msg.pending[data-cid="${CSS.escape(m.message.cid)}"]`).forEach(el => el.remove());   // the outbox's instant bubble -> the real one
      if (m.type === 'hello') cloudJoined();   // cloud save: add this device's copy, then keep it fresh
      else if (cloud && (m.type === 'chat' || m.type === 'task' || m.type === 'doc' || m.type === 'presence')) cloudSoon();
      if (m.type === 'project-switched') { setProject(m.project); emit('project', state.project); }
      if (m.type === 'projects' || m.type === 'project-pulse') emit(m.type, m);
      if (m.type === 'hello') { state.huddle = m.huddle || []; emit('huddle', state.huddle); state.me = m.member; state.tribe = m.tribe; state.members = m.members; state.stoodIn = false; rememberTribe(); emit('hello', m); emit('presence', state.members); if (wasIn && wasIn !== state.project) emit('project-gone', wasIn); }   // deleted while this page was cut off (projects.js)
      if (m.type === 'presence') { state.members = m.members; freshMe(); rememberTribe(); emit('presence', state.members); }
      if (m.type === 'tribe' && m.tribe) { state.tribe = m.tribe; rememberTribe(); emit('tribe', m.tribe); }
      if (m.type === 'chat') emit('chat', m);
      if (m.type === 'task') emit('task', m.task);
      if (m.type === 'task-removed') emit('task-removed', m.id);
      if (m.type === 'proposal') emit('proposal', m.proposal);
      if (m.type === 'milestones') emit('milestones', m.milestones);
      if (m.type === 'doc') emit('doc', m.doc);
      if (m.type === 'bug') emit('bug', m.bug);
      if (['repo', 'repo-activity', 'repo-settings', 'change', 'context'].includes(m.type)) emit(m.type, m); // app/ui/repo.js
      if (m.type === 'notification' || m.type === 'approval') emit(m.type, m);   // notify.js
      if (m.type === 'dev-reload') devReload();
      // fix/dev-refresh: a dev server (scripts/live.js) that restarted after a pull says so with a new boot stamp: reload once,
      // so the page never keeps running the old screens against the new server
      if (m.type === 'hello' && m.boot) { if (seenBoot && seenBoot !== m.boot) devReload(); seenBoot = m.boot; }
      if (m.type === 'huddle') { state.huddle = m.members; emit('huddle', m.members); }
      if (m.type === 'rtc') emit('rtc', m);
      if (m.type === 'claims') { state.claims = m.claims; emit('claims', m.claims); }
      if (m.type === 'doc-summary') emit('doc-summary', m);
      if (m.type === 'doc-removed') emit('doc-removed', m.slug);
      if (['doc-state', 'doc-op', 'doc-ack', 'doc-cursor', 'doc-peers', 'doc-title', 'doc-error'].includes(m.type)) emit(m.type, m);
    };
    sock.onclose = () => {
      if (sock !== me) return;   // an old socket we already replaced
      standIn();
      setStatus(token() ? 'reconnecting' : 'offline');
      if (!token()) return;
      // The key stopped working (signed out from another device, removed from the tribe): say so once and stop
      // knocking, instead of "Reconnecting…" for ever. The server must answer 401 itself; a network error keeps retrying.
      if (retry >= 2 && !cloud) {
        const t = token();
        fetch(base() + '/api/me', { headers: { Authorization: 'Bearer ' + t } }).then(r => {
          if (r.status !== 401 || sock !== me || token() !== t) return;
          clearTimeout(retryTimer); retryTimer = null; revoked = t; setStatus('offline');
          try { window.dispatchEvent(new CustomEvent('tribe-signed-out')); } catch {}
        }).catch(() => {});
      }
      if (retry >= 2) tryOtherAddresses(me);   // feat/stablelinks
      const wait = Math.min(15000, 500 * 2 ** retry++);
      retryTimer = setTimeout(() => (cloud ? cloudRevive().then(r => (r === 'empty' ? waitForTribe() : null)) : Promise.resolve()).finally(connect), wait);   // cloud: the host may have napped
    };
  }

  function setProject(pid, list) {
    if (list) state.projects = list;
    opened = Date.now();
    state.project = pid || null;
    try { if (pid) { localStorage.setItem(projKey(), pid); sessionStorage.removeItem(tabKey()); } } catch {}
  }
  // Switch rooms: the server moves this socket, then everything reloads for the new project.
  function switchProject(pid) {
    if (!pid || pid === state.project) return Promise.resolve(false);
    if (!(sock && sock.readyState === 1)) { setProject(pid); emit('project', pid); return Promise.resolve(true); }
    return new Promise(resolve => {
      const list = (listeners.project = listeners.project || []);
      const done = p => { if (p !== pid) return; list.splice(list.indexOf(done), 1); resolve(true); };
      list.unshift(done);   // resolve before the UI reloads, so callers can follow up with show()
      sock.send(JSON.stringify({ type: 'project', id: pid }));
      setTimeout(() => { const i = list.indexOf(done); if (i >= 0) { list.splice(i, 1); resolve(false); } }, 4000);
    });
  }

  let where = 'Home';
  function sendActivity(w) { if (w) where = w; if (sock && sock.readyState === 1) sock.send(JSON.stringify({ type: 'activity', where })); }

  // Called after first-run setup on the host machine (UI served by the server, no token yet).
  // defer: an empty local tribe (no members yet, not a cloud server) is not claimed on open. The person sees their
  // Dashboard first and becomes host when they start their first project (app.js startFirst). Returns 'fresh'.
  // 'door': on the way to the join page.
  // Signed out, a guest or a TEST account on this device (accounts.js): nothing signs in on its own (the boot's auto-claim,
  // the sign-in cookie, the host reclaim). A person's own click (Start your first project, Log in) still does.
  const autoBlocked = () => { try { const a = JSON.parse(localStorage.getItem('tribecode.accounts.v1') || 'null'); return !!a && !!a.mode && a.mode !== 'signedin'; } catch { return false; } };
  async function ensureMember(opts) {
    const { name, color, reclaim = false, defer = false } = opts || {};
    if (!token() && autoBlocked() && (reclaim || 'defer' in (opts || {}))) return 'signedout';
    if (token()) {   // cloud: a napping host comes back empty; restore from this device, or wait for a friend's copy
      const r = await cloudRevive(); if (r === 'empty') await waitForTribe();
      return 'member';
    }
    try {
      const h = await api('/health'); cloud = !!h.cloud;
      if (h.members === 0) {
        if (defer && !h.cloud) { window.__tribeFresh = true; return 'fresh'; }
        window.__tribeFresh = false;
        const body = { name, color };
        if (h.cloud) {   // a new cloud tribe server: the first person claims it with its setup code (docs/CLOUD.md)
          const sc = await window.TribeUI.ask('Enter the setup code to become the host', { line: 'This is a new TribeCode cloud server. The code is TRIBE_SETUP_CODE in your hosting dashboard, or in the server log.', yes: 'Continue' });
          if (!sc) return false;
          body.setupCode = sc.trim();
          if (!body.name || /^(me|you|host)$/i.test(body.name)) body.name = (await window.TribeUI.ask('What’s your name? Friends see it in chat.', { yes: 'Continue', max: 32 }) || 'Host').trim().slice(0, 32) || 'Host';
        }
        const r = await api('/bootstrap', { method: 'POST', body });
        S.set({ server: { url: base(), token: r.token }, ...(h.cloud ? { name: r.member.name, color: r.member.color } : {}) });
        if (h.cloud) { try { if (window.__tribeCloseIntro && document.getElementById('intro')) window.__tribeCloseIntro(); localStorage.setItem('tribecode.intro.v1', 'seen'); } catch {} }   // claimed: straight into the tribe, no intro slides
        connect();
        return 'host';
      }
      // the sign-in backup (an HttpOnly cookie from when this browser joined or signed in): storage was cleared, not the account
      const ss = await api('/session').catch(() => null);
      if (ss && ss.token && ss.member) { S.set({ server: { url: base(), token: ss.token }, name: ss.member.name, color: ss.member.color, onboarded: true }); connect(); return 'member'; }
      if (reclaim) {   // the desktop app on the host computer: sign back in as the host (server checks it's really this machine)
        const r = await api('/host/reclaim', { method: 'POST', body: {} }).catch(e => { window.__authError = `Signing back in as the host failed: ${e.message || e}`; return null; });
        if (r && r.token) { S.set({ server: { url: base(), token: r.token }, name: r.member.name, color: r.member.color }); connect(); return 'reclaimed'; }
      }
      // Somebody this tribe doesn't know, at its own address (docs/SCAN-FIXES.md section 3), when the app opens: to the join
      // page, with the message link they came with. The server picks the page (server/index.js door()).
      if (h.door !== undefined && 'defer' in (opts || {}) && base() === location.origin && location.pathname === '/' && !location.search && /^(#\/.*)?$/.test(CAME)) {
        location.replace('/?door=1' + (/^#\/msg\//.test(CAME) ? CAME : '')); return 'door';
      }
    } catch (e) { window.__authError = `Could not sign in to the TribeCode server at ${base()}: ${e && e.message || e}`; }
    return false;
  }

  window.TribeClient = {
    api, connect, ensureMember, base, sendActivity, switchProject, project, lastProject, last, signMark,
    on(t, fn) { (listeners[t] = listeners[t] || []).push(fn); },
    state: () => state,
    setProjects(list) { state.projects = list; },   // projects.js fetched them again: one was made, renamed or removed, and 40 other files look its name up here
    connected: () => state.status === 'online',
    hasToken: () => !!token(),
    send(obj) { if (sock && sock.readyState === 1) { sock.send(JSON.stringify(obj)); return true; } return false; },
    queue, outbox: () => ob().slice(), flush, newId: cid, sending, amend,
    // the GitHub mailbox (ghmailbox.js): an item it delivered through GitHub leaves the outbox; what it read shows as if live
    unqueue(id) { const it = ob().find(x => x.id === id); if (it) { gone(id); obSave(); tell('gone', it); } },
    inject(m) {
      if (!m || (m.type !== 'chat' && m.type !== 'task')) return;
      emit('ws', m);
      if (m.type === 'chat' && m.message && m.message.cid) document.querySelectorAll(`.msg.pending[data-cid="${CSS.escape(m.message.cid)}"]`).forEach(el => el.remove());
      if (m.type === 'chat') emit('chat', m); else emit('task', m.task);
    },
    announce(text) { if (sock && sock.readyState === 1) sock.send(JSON.stringify({ type: 'announce', text })); },
    async probe() { try { return await api('/health'); } catch { return null; } },
    moved: () => !!(A() && state.status !== 'online' && A().moved(state.tribeId, base())),   // feat/stablelinks
  };
})();
