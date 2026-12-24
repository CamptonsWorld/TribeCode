// Calls around the huddle (server/index.js keeps the roster and relays WebRTC signaling): everything else a
// call needs that isn't audio/video itself. All of it is small JSON over the tribe WebSocket.
//   call-react   { emoji }                  floating reactions, to everyone in the call
//   call-pointer { x, y, kind, to?, pts? }  laser / pen strokes on someone's shared screen (0..1 coordinates)
//   call-chat    { text }                   in-call chat (kept with the call, shown in history)
//   call-poll    { q, options } | { poll, vote }   a quick poll inside the call
//   call-rec     { on }                     someone started/stopped recording: everyone is told, chat gets a line
//   call-present { on }                     "follow me": present TribeCode itself (no screen capture needed)
//   call-ring    { to }                     ring a teammate; unanswered after 30 s = a missed-call notification (and a DM line for a DM call)
//   call-decline { to }                     "Not now" on a ring: the caller is told right away (p13b)
//   call-lock    { on }  call-admit { id }  a lobby: when locked, newcomers knock and someone in the call lets them in
// HTTP:
//   GET  /api/calls/ice        -> { iceServers, lanOnly }  what peers use to connect (TURN for phones on cellular)
//   GET  /api/calls/config     PUT (host): { lanOnly, stun: [url], turn: [{ urls, username, credential }], relay }
//   POST /api/calls/relay-test (host) -> { ok, provider, turn, error }   asks the relay for passwords now (docs/TEST-LINK.md)
// Calls that work anywhere: a relay key (Cloudflare TURN, recommended; or Metered Open Relay) lives only here. The server
// trades it for short-lived relay passwords and hands those out with /ice, so the key never reaches anyone's browser.
//   relay: { provider: 'cloudflare', keyId, token } | { provider: 'metered', app, apiKey } | { provider: 'none' }
//   GET  /api/calls/history    -> { calls: [{ id, project, started, ended, people, chat, recordings, polls }] }
'use strict';

const DEFAULT_STUN = ['stun:stun.l.google.com:19302'];
const EMOJI = new Set(['👍', '👏', '🎉', '😂', '❤️', '🔥', '🙌', '🤔', '✋', '👀', '🚀', '✅']);

module.exports = function calls({ store, id, str, huddle, sendTo, broadcast, postChat, bus, nameOf, getProject, canSee, getDm = () => null, dmName = null, fetchImpl = (...a) => fetch(...a), now = () => Date.now() }) {
  const CFG = '.tribe/calls.json';
  const HIST = 'calls/history.jsonl';
  try { require('node:fs').mkdirSync(store.p('calls'), { recursive: true }); } catch {}
  let cfg = { lanOnly: false, stun: DEFAULT_STUN, turn: [], ...store.readJSON(CFG, {}) };
  let cur = null;               // the call in progress: { id, project, started, people:Set, chat:[], polls:[], recordings:[], locked, admitted:Set, presenting }
  const rings = new Map();      // to -> { by, at, timer }
  const members = () => [...huddle.keys()];
  const toCall = msg => { for (const mid of members()) sendTo(mid, msg); };
  const chan = () => (cur && cur.dm) || getDm() || 'general';   // p13b: a DM call's notices stay in that DM

  function ice() {
    if (cfg.lanOnly) return { iceServers: [], lanOnly: true };
    const s = [];
    if (cfg.stun && cfg.stun.length) s.push({ urls: cfg.stun.slice(0, 4) });
    for (const t of cfg.turn || []) if (t && t.urls) s.push({ urls: t.urls, username: t.username || undefined, credential: t.credential || undefined });
    return { iceServers: s, lanOnly: false };
  }
  function setConfig(b = {}) {
    if (typeof b.lanOnly === 'boolean') cfg.lanOnly = b.lanOnly;
    if (Array.isArray(b.stun)) cfg.stun = b.stun.map(u => str(u, 200)).filter(u => /^stuns?:/.test(u)).slice(0, 4);
    if (b.relay) setRelay(b.relay);   // may throw a plain-words 400
    if (Array.isArray(b.turn)) cfg.turn = b.turn.filter(t => t && typeof t === 'object').map(t => ({ urls: [].concat(t.urls || []).map(u => str(u, 200)).filter(u => /^turns?:/.test(u)).slice(0, 4), username: str(t.username || '', 120), credential: str(t.credential || '', 200) })).filter(t => t.urls.length).slice(0, 3);
    store.writeJSON(CFG, cfg);
    return publicCfg(true);
  }
  const publicCfg = host => ({ lanOnly: cfg.lanOnly, stun: cfg.stun, turn: (cfg.turn || []).map(t => ({ urls: t.urls, username: t.username, credential: host ? t.credential : (t.credential ? '••••' : '') })), relay: relayView(host) });

  // ---------- the relay (feat/calls-relay) ----------
  const RELAY_BASE = { cloudflare: process.env.TRIBE_TEST === '1' && process.env.TRIBE_RELAY_CF_BASE || 'https://rtc.live.cloudflare.com', metered: app => (process.env.TRIBE_TEST === '1' && process.env.TRIBE_RELAY_METERED_BASE) || `https://${app}.metered.live` };
  const TOKEN_RE = /^[A-Za-z0-9_\-.]{8,200}$/;
  let relayCache = { servers: null, until: 0, err: '' };
  const relayOn = () => { const r = cfg.relay || {}; return r.provider === 'cloudflare' ? !!(r.keyId && r.token) : r.provider === 'metered' ? !!(r.app && r.apiKey) : false; };
  function relayView(host) {
    const r = cfg.relay || {}; if (!relayOn()) return { provider: 'none', on: false };
    const out = { provider: r.provider, on: true, checked: r.checked || null, ok: r.ok === undefined ? null : !!r.ok };
    if (host) { if (r.provider === 'cloudflare') out.keyId = r.keyId; else out.app = r.app; out.secret = 'saved'; }   // the token or API key itself never leaves this server
    return out;
  }
  function setRelay(b) {
    if (!b || typeof b !== 'object') return;
    const prev = cfg.relay || {};
    if (b.provider === 'none') { cfg.relay = { provider: 'none' }; relayCache = { servers: null, until: 0, err: '' }; return; }
    if (b.provider === 'cloudflare') {
      const keyId = str(b.keyId || prev.keyId || '', 80).trim(), token = String(b.token || '').trim() || (prev.provider === 'cloudflare' ? prev.token : '');
      if (!TOKEN_RE.test(keyId)) throw Object.assign(new Error('That Turn Token ID doesn\'t look right. Copy it again from Cloudflare.'), { status: 400 });
      if (!TOKEN_RE.test(token || '')) throw Object.assign(new Error('That API token doesn\'t look right. Copy it again from Cloudflare.'), { status: 400 });
      cfg.relay = { provider: 'cloudflare', keyId, token };
    } else if (b.provider === 'metered') {
      const app = str(b.app || prev.app || '', 63).trim().toLowerCase().replace(/\.metered\.live.*$/, '').replace(/^https?:\/\//, ''), apiKey = String(b.apiKey || '').trim() || (prev.provider === 'metered' ? prev.apiKey : '');
      if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(app)) throw Object.assign(new Error('Use the app name from your Metered address (the part before .metered.live).'), { status: 400 });
      if (!TOKEN_RE.test(apiKey || '')) throw Object.assign(new Error('That API key doesn\'t look right. Copy it again from Metered.'), { status: 400 });
      cfg.relay = { provider: 'metered', app, apiKey };
    } else return;
    relayCache = { servers: null, until: 0, err: '' };
  }
  const urlsOf = s => [].concat(s && (s.urls || s.url) || []).map(String);
  // Cloudflare: POST …/v1/turn/keys/<id>/credentials/generate-ice-servers { ttl } -> { iceServers: [...] } (201)
  // Metered:    GET https://<app>.metered.live/api/v1/turn/credentials?apiKey=<key> -> [...]
  async function fetchRelay() {
    const r = cfg.relay || {}, ac = new AbortController(), t = setTimeout(() => ac.abort(), 8000);
    try {
      let list;
      if (r.provider === 'cloudflare') {
        const res = await fetchImpl(`${RELAY_BASE.cloudflare}/v1/turn/keys/${encodeURIComponent(r.keyId)}/credentials/generate-ice-servers`, { method: 'POST', headers: { Authorization: `Bearer ${r.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: 86400 }), signal: ac.signal });
        if (res.status === 401 || res.status === 403 || res.status === 404) throw new Error('Cloudflare didn\'t accept the key. Check the Turn Token ID and API token.');
        if (!res.ok) throw new Error(`Cloudflare answered ${res.status}. Try again in a minute.`);
        const d = await res.json(); list = Array.isArray(d.iceServers) ? d.iceServers : d.iceServers ? [d.iceServers] : [];
      } else {
        const res = await fetchImpl(`${RELAY_BASE.metered(r.app)}/api/v1/turn/credentials?apiKey=${encodeURIComponent(r.apiKey)}`, { signal: ac.signal });
        if (res.status === 401 || res.status === 400) throw new Error('Metered didn\'t accept the API key. Check it and the app name.');
        if (!res.ok) throw new Error(`Metered answered ${res.status}. Try again in a minute.`);
        const d = await res.json(); list = Array.isArray(d) ? d : Array.isArray(d.iceServers) ? d.iceServers : [];
      }
      // browsers refuse port 53, so those addresses only slow the connection down
      list = list.map(s => ({ ...s, urls: urlsOf(s).filter(u => /^(stuns?|turns?):/.test(u) && !/:53(\?|$)/.test(u)) })).filter(s => s.urls.length)
        .map(s => ({ urls: s.urls, ...(s.username ? { username: String(s.username) } : {}), ...(s.credential ? { credential: String(s.credential) } : {}) }));
      if (!list.some(s => s.urls.some(u => /^turns?:/.test(u)) && s.credential)) throw new Error('The relay answered without relay passwords.');
      return list;
    } catch (e) { throw new Error(e.name === 'AbortError' ? 'The relay didn\'t answer in 8 seconds. Check this computer\'s internet.' : /fetch failed|ENOTFOUND|ECONN/i.test(e.message) ? 'Couldn\'t reach the relay. Check this computer\'s internet.' : e.message); }
    finally { clearTimeout(t); }
  }
  // passwords last a day (Cloudflare) or the account's setting (Metered); ask again well before they end
  async function relayServers(force = false) {
    if (!relayOn()) return [];
    if (!force && relayCache.servers && now() < relayCache.until) return relayCache.servers;
    if (!force && relayCache.err && now() < relayCache.until) return [];
    try { const list = await fetchRelay(); relayCache = { servers: list, until: now() + (cfg.relay.provider === 'cloudflare' ? 20 : 6) * 3600_000, err: '' }; return list; }
    catch (e) { relayCache = { servers: null, until: now() + 60_000, err: e.message }; throw e; }
  }
  async function iceWithRelay() {
    const base = ice(); if (base.lanOnly || !relayOn()) return { ...base, relay: false };
    try { const r = await relayServers(); return { iceServers: [...base.iceServers, ...r], lanOnly: false, relay: r.length > 0 }; }
    catch { return { ...base, relay: false }; }
  }
  async function testRelay() {
    if (!relayOn()) return { ok: false, provider: 'none', error: 'Add a relay key first.' };
    const r = cfg.relay;
    try { const list = await relayServers(true); r.checked = new Date(now()).toISOString(); r.ok = true; store.writeJSON(CFG, cfg); return { ok: true, provider: r.provider, turn: list.reduce((n, s) => n + s.urls.filter(u => /^turns?:/.test(u)).length, 0) }; }
    catch (e) { r.checked = new Date(now()).toISOString(); r.ok = false; store.writeJSON(CFG, cfg); return { ok: false, provider: r.provider, error: e.message }; }
  }

  // ---------- the call's lifetime (index.js tells us when the roster changes) ----------
  // A reload or a dropped connection empties the call for a moment (UCPS meeting: it restarted when a friend joined). It
  // waits GRACE before it ends, so whoever comes straight back is in the SAME call (one history entry, one announcement).
  const GRACE = Math.max(0, process.env.TRIBE_CALL_GRACE_MS !== undefined ? Number(process.env.TRIBE_CALL_GRACE_MS) || 0 : process.env.TRIBE_TEST ? 0 : 20_000); let ending = null;
  function changed() {
    const ids = members();
    if (ids.length && ending) { clearTimeout(ending); ending = null; if (cur && (getDm() || null) !== (cur.dm || null)) finish(); }   // a different call (a DM) is a new one
    if (ids.length && !cur) {
      cur = { id: `c-${new Date().toISOString().slice(0, 10)}-${id(5).replace(/[^A-Za-z0-9]/g, 'x')}`, project: getProject(), started: new Date().toISOString(), people: new Set(), chat: [], polls: [], recordings: [], locked: false, admitted: new Set(), presenting: null, dm: getDm() || null };
    }
    if (cur) for (const m of ids) { cur.people.add(m); const r = rings.get(m); if (r) { clearTimeout(r.timer); rings.delete(m); } }
    if (cur && cur.presenting && !ids.includes(cur.presenting)) { cur.presenting = null; toCall({ type: 'call-present', by: null, on: false }); }
    if (!ids.length && cur && GRACE && !ending) { ending = setTimeout(() => { ending = null; if (!members().length) finish(); }, GRACE); if (ending.unref) ending.unref(); }
    else if (!ids.length && cur && !GRACE) finish();
  }
  function finish() {
    if (cur) {
      const rec = { id: cur.id, project: cur.project, dm: cur.dm || null, started: cur.started, ended: new Date().toISOString(), people: [...cur.people], chat: cur.chat.slice(-200), polls: cur.polls, recordings: cur.recordings };
      if (rec.people.length) store.appendJSONL(HIST, rec);
      cur = null;
    }
  }
  const state = () => cur ? { type: 'call-state', id: cur.id, locked: cur.locked, presenting: cur.presenting, polls: cur.polls, chat: cur.chat.slice(-50), recording: cur.recordings.filter(r => !r.ended).map(r => r.by) } : { type: 'call-state', id: null };
  const push = () => toCall(state());

  // A locked call: only people already in, or let in, can join (index.js asks before adding someone).
  function canJoin(me) {
    if (!cur || !cur.locked || !huddle.size) return true;
    if (cur.admitted.has(me.id)) return true;
    toCall({ type: 'call-knock', id: me.id, name: me.name });
    return false;
  }

  function handle(s, me, msg) {
    const t = msg && msg.type; if (typeof t !== 'string' || !t.startsWith('call-')) return false;
    const inCall = huddle.has(me.id);
    if (t === 'call-sync') { s.send(inCall || !cur ? state() : { type: 'call-state', id: cur.id, locked: cur.locked }); return true; }
    if (t === 'call-ring') {
      const to = str(msg.to, 60); if (!to || to === me.id || huddle.has(to) || !canSee(to)) return true;
      const prev = rings.get(to); if (prev) clearTimeout(prev.timer);
      const dm = getDm(); if (dm && dmName && dmName(me.id, to) !== dm) return true;   // a private call rings only its other person
      sendTo(to, { type: 'call-ring', by: me.id, name: me.name, dm: dm || null, video: !!msg.video });
      bus.notify({ type: 'huddle', to: [to], priority: 'high', from: me.id, title: `${me.name} is calling you`, body: 'Tap to answer.', view: 'call' });
      const timer = setTimeout(() => {
        rings.delete(to); if (huddle.has(to)) return;
        sendTo(to, { type: 'call-missed', by: me.id, name: me.name, dm: dm || null });
        sendTo(me.id, { type: 'call-noanswer', to, name: nameOf(to) });
        bus.notify({ type: 'huddle', to: [to], priority: 'normal', from: me.id, title: `Missed call from ${me.name}`, body: 'Call back from the sidebar.', view: 'call' });
        if (dmName) postChat(dmName(me.id, to), 'tribecode', `📞 Missed call from ${me.name}`, { call: { missed: true, by: me.id } });
      }, Number(process.env.TRIBE_RING_MS) || 30_000);
      if (timer.unref) timer.unref();
      rings.set(to, { by: me.id, at: Date.now(), timer });
      return true;
    }
    if (t === 'call-decline') {   // "Not now": stop ringing and tell the caller
      const by = str(msg.to, 60), r = rings.get(me.id); if (!r || r.by !== by) return true;
      clearTimeout(r.timer); rings.delete(me.id);
      sendTo(by, { type: 'call-declined', by: me.id, name: me.name });
      if (dmName) postChat(dmName(me.id, by), 'tribecode', `📞 ${me.name} couldn't take the call from ${nameOf(by)}`, { call: { declined: true, by } });
      return true;
    }
    if (!inCall || !cur) return true;
    if (t === 'call-react') { const e = String(msg.emoji || ''); if (EMOJI.has(e)) toCall({ type: 'call-react', by: me.id, emoji: e }); return true; }
    if (t === 'call-pointer') {
      const n = v => Math.max(0, Math.min(1, Number(v) || 0));
      const out = { type: 'call-pointer', by: me.id, to: str(msg.to || '', 60), kind: ['laser', 'pen', 'clear'].includes(msg.kind) ? msg.kind : 'laser', x: n(msg.x), y: n(msg.y) };
      if (Array.isArray(msg.pts)) out.pts = msg.pts.slice(0, 200).map(p => [n(p && p[0]), n(p && p[1])]);
      for (const mid of members()) if (mid !== me.id) sendTo(mid, out);
      return true;
    }
    if (t === 'call-chat') {
      const text = str(msg.text, 600); if (!text) return true;
      const line = { id: id(6), by: me.id, name: me.name, text, at: new Date().toISOString() };
      cur.chat.push(line); if (cur.chat.length > 400) cur.chat.shift();
      toCall({ type: 'call-chat', ...line });
      return true;
    }
    if (t === 'call-poll') {
      if (msg.q) {
        const opts = (Array.isArray(msg.options) ? msg.options : []).map(o => str(o, 60)).filter(Boolean).slice(0, 6);
        if (opts.length < 2) return true;
        cur.polls.push({ id: 'p' + id(5).replace(/[^A-Za-z0-9]/g, 'x'), q: str(msg.q, 160), by: me.id, options: opts, votes: {}, closed: false });
      } else if (msg.poll) {
        const p = cur.polls.find(x => x.id === msg.poll); if (!p || p.closed) return true;
        if (msg.close && p.by === me.id) p.closed = true;
        else { const k = Number(msg.vote); if (Number.isInteger(k) && k >= 0 && k < p.options.length) p.votes[me.id] = k; }
      }
      push(); return true;
    }
    if (t === 'call-rec') {
      if (msg.on) {
        if (!cur.recordings.some(r => r.by === me.id && !r.ended)) cur.recordings.push({ by: me.id, started: new Date().toISOString(), ended: null, file: null });
        postChat(chan(), 'tribecode', `🔴 ${me.name} started recording the huddle. Everyone in it can see the red dot.`);
      } else {
        const r = cur.recordings.find(x => x.by === me.id && !x.ended);
        if (r) { r.ended = new Date().toISOString(); r.file = str(msg.file || '', 120) || null; }
        postChat(chan(), 'tribecode', `⏹ ${me.name} stopped recording${msg.file ? '. The recording is in Files.' : '.'}`);
      }
      push(); return true;
    }
    if (t === 'call-present') { cur.presenting = msg.on ? me.id : (cur.presenting === me.id ? null : cur.presenting); toCall({ type: 'call-present', by: cur.presenting, name: cur.presenting ? me.name : '', on: !!cur.presenting, view: str(msg.view || '', 40) }); return true; }
    if (t === 'call-lock') { cur.locked = !!msg.on; if (cur.locked) for (const m of members()) cur.admitted.add(m); push(); return true; }
    if (t === 'call-admit') { const who = str(msg.id, 60); if (who) { cur.admitted.add(who); sendTo(who, { type: 'call-admitted', by: me.id }); } return true; }
    return true;
  }

  function route(req, res, { m, a, b, me, readBody, send, fail }) {
    if (a !== 'calls') return null;
    if (m === 'GET' && b === 'ice') return iceWithRelay().then(x => send(res, 200, x));
    if (b === 'config') {
      if (m === 'GET') return send(res, 200, publicCfg(me.role === 'host'));
      if (m === 'PUT') { if (me.role !== 'host') return fail(res, 403, 'only the host sets up call relays'); return readBody(req).then(body => send(res, 200, setConfig(body))).catch(e => fail(res, e.status || 400, e.message)); }
    }
    if (b === 'relay-test' && m === 'POST') { if (me.role !== 'host') return fail(res, 403, 'only the host sets up call relays'); return testRelay().then(x => send(res, 200, x)); }
    if (m === 'GET' && b === 'history') {
      const list = store.readJSONL(HIST, 200).filter(c => !c.project || canSee(me.id, c.project)).filter(c => c.people.includes(me.id) || (me.role === 'host' && !c.dm)).reverse().slice(0, 50)
        .map(c => ({ ...c, names: c.people.map(nameOf) }));
      return send(res, 200, { calls: list, live: cur && (!cur.dm || cur.people.has(me.id)) ? { id: cur.id, started: cur.started, people: members(), names: members().map(nameOf) } : null });
    }
    return null;
  }

  // feat/test-link: the TribeCode Test app starts with the relay the real tribe already has (the key stays on this computer)
  function adoptRelay(r) { if (!r || relayOn()) return false; try { setRelay(r); store.writeJSON(CFG, cfg); return relayOn(); } catch { return false; } }
  return { handle, route, changed, canJoin, ice, iceWithRelay, testRelay, adoptRelay, state };
};
