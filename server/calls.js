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
//   GET  /api/calls/config     PUT (host): { lanOnly, stun: [url], turn: [{ urls, username, credential }], cloudflare: { keyId, token } | null }
//   POST /api/calls/relay-test (host)  -> { ok, servers } | { ok:false, error }   tries the Cloudflare relay now
// The Cloudflare relay (tribe chat wave 2, docs/TRIBE-CHAT.md; the same Realtime TURN key Lens Relay uses): the key id
// sits in .tribe/calls.json, the API token in .tribe/secrets/cloudflare-turn.json (0600, never sent to a browser).
// /ice asks Cloudflare for short-lived credentials (24 h) and keeps them until an hour before they run out.
//   GET  /api/calls/history    -> { calls: [{ id, project, started, ended, people, chat, recordings, polls }] }
'use strict';

const DEFAULT_STUN = ['stun:stun.l.google.com:19302'];
const EMOJI = new Set(['👍', '👏', '🎉', '😂', '❤️', '🔥', '🙌', '🤔', '✋', '👀', '🚀', '✅']);

module.exports = function calls({ store, id, str, huddle, sendTo, broadcast, postChat, bus, nameOf, getProject, canSee, getDm = () => null, dmName = null }) {
  const CFG = '.tribe/calls.json';
  const HIST = 'calls/history.jsonl';
  try { require('node:fs').mkdirSync(store.p('calls'), { recursive: true }); } catch {}
  let cfg = { lanOnly: false, stun: DEFAULT_STUN, turn: [], ...store.readJSON(CFG, {}) };
  let cur = null;               // the call in progress: { id, project, started, people:Set, chat:[], polls:[], recordings:[], locked, admitted:Set, presenting }
  const rings = new Map();      // to -> { by, at, timer }
  const members = () => [...huddle.keys()];
  const toCall = msg => { for (const mid of members()) sendTo(mid, msg); };
  const chan = () => (cur && cur.dm) || getDm() || 'general';   // p13b: a DM call's notices stay in that DM

  const CF_SECRET = '.tribe/secrets/cloudflare-turn.json';
  const CF_API = process.env.TRIBE_TEST_CF_API || 'https://rtc.live.cloudflare.com/v1/turn/keys';
  const fsx = require('node:fs'), pathx = require('node:path');
  const cfToken = () => { try { return String(JSON.parse(fsx.readFileSync(store.p(CF_SECRET), 'utf8')).token || ''); } catch { return ''; } };
  function cfSaveToken(tok) {
    const file = store.p(CF_SECRET), dir = pathx.dirname(file);
    fsx.mkdirSync(dir, { recursive: true, mode: 0o700 }); try { fsx.chmodSync(dir, 0o700); } catch {}
    if (!tok) { try { fsx.unlinkSync(file); } catch {} return; }
    fsx.writeFileSync(file, JSON.stringify({ token: tok }), { mode: 0o600 }); try { fsx.chmodSync(file, 0o600); } catch {}
  }
  let cfCache = null;   // { at, until, servers }
  async function cfServers(force = false) {
    const key = cfg.cloudflare && cfg.cloudflare.keyId, tok = cfToken(); if (!key || !tok) return null;
    if (!force && cfCache && cfCache.key === key && Date.now() < cfCache.until - 3600_000) return cfCache.servers;
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
    let r; try { r = await fetch(`${CF_API}/${encodeURIComponent(key)}/credentials/generate-ice-servers`, { method: 'POST', signal: ctl.signal, headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: 86400 }) }); } finally { clearTimeout(t); }
    if (!r.ok) throw Object.assign(new Error(r.status === 401 || r.status === 403 ? 'Cloudflare did not accept the token. Check the Turn Token ID and API Token.' : `Cloudflare answered ${r.status}`), { status: 502 });
    const j = await r.json(), raw = Array.isArray(j.iceServers) ? j.iceServers : j.iceServers ? [j.iceServers] : [];
    const servers = raw.filter(x => x && x.urls).map(x => ({ urls: [].concat(x.urls).map(u => String(u).slice(0, 200)).filter(u => /^(stun|turns?):/.test(u)).slice(0, 8), ...(x.username ? { username: String(x.username).slice(0, 300), credential: String(x.credential || '').slice(0, 300) } : {}) })).filter(x => x.urls.length);
    cfCache = { key, until: Date.now() + 86400_000, servers };
    return servers;
  }
  async function ice() {
    if (cfg.lanOnly) return { iceServers: [], lanOnly: true };
    const s = [];
    if (cfg.stun && cfg.stun.length) s.push({ urls: cfg.stun.slice(0, 4) });
    for (const t of cfg.turn || []) if (t && t.urls) s.push({ urls: t.urls, username: t.username || undefined, credential: t.credential || undefined });
    let relay = false;
    try { const cf = await cfServers(); if (cf && cf.length) { s.push(...cf); relay = true; } } catch (e) { console.error('  calls: Cloudflare relay: ' + e.message); }
    return { iceServers: s, lanOnly: false, relay: relay || (cfg.turn || []).length > 0 };
  }
  function setConfig(b = {}) {
    if (typeof b.lanOnly === 'boolean') cfg.lanOnly = b.lanOnly;
    if (Array.isArray(b.stun)) cfg.stun = b.stun.map(u => str(u, 200)).filter(u => /^stuns?:/.test(u)).slice(0, 4);
    if (Array.isArray(b.turn)) cfg.turn = b.turn.filter(t => t && typeof t === 'object').map(t => ({ urls: [].concat(t.urls || []).map(u => str(u, 200)).filter(u => /^turns?:/.test(u)).slice(0, 4), username: str(t.username || '', 120), credential: str(t.credential || '', 200) })).filter(t => t.urls.length).slice(0, 3);
    if (b.cloudflare === null) { delete cfg.cloudflare; cfSaveToken(''); cfCache = null; }
    else if (b.cloudflare && typeof b.cloudflare === 'object') {
      const keyId = str(b.cloudflare.keyId || '', 80).trim();
      if (/^[A-Za-z0-9_-]{8,80}$/.test(keyId)) { cfg.cloudflare = { keyId }; cfCache = null; }
      const tok = str(b.cloudflare.token || '', 200).trim();
      if (tok && /^[A-Za-z0-9_.-]{16,200}$/.test(tok)) { cfSaveToken(tok); cfCache = null; }
    }
    store.writeJSON(CFG, cfg);
    return publicCfg(true);
  }
  const publicCfg = host => ({ lanOnly: cfg.lanOnly, stun: cfg.stun, cloudflare: cfg.cloudflare ? { keyId: host ? cfg.cloudflare.keyId : '', token: !!cfToken() } : null, turn: (cfg.turn || []).map(t => ({ urls: t.urls, username: t.username, credential: host ? t.credential : (t.credential ? '••••' : '') })) });

  // ---------- the call's lifetime (index.js tells us when the roster changes) ----------
  function changed() {
    const ids = members();
    if (ids.length && !cur) {
      cur = { id: `c-${new Date().toISOString().slice(0, 10)}-${id(5).replace(/[^A-Za-z0-9]/g, 'x')}`, project: getProject(), started: new Date().toISOString(), people: new Set(), chat: [], polls: [], recordings: [], locked: false, admitted: new Set(), presenting: null, dm: getDm() || null };
    }
    if (cur) for (const m of ids) { cur.people.add(m); const r = rings.get(m); if (r) { clearTimeout(r.timer); rings.delete(m); } }
    if (cur && cur.presenting && !ids.includes(cur.presenting)) { cur.presenting = null; toCall({ type: 'call-present', by: null, on: false }); }
    if (!ids.length && cur) {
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
    if (m === 'GET' && b === 'ice') return ice().then(x => send(res, 200, x));
    if (m === 'POST' && b === 'relay-test') {
      if (me.role !== 'host') return fail(res, 403, 'only the tribe owner sets up the relay');
      return cfServers(true).then(sv => send(res, 200, sv ? { ok: true, servers: sv.length } : { ok: false, error: 'Add the Turn Token ID and API Token first.' })).catch(e => send(res, 200, { ok: false, error: e.message }));
    }
    if (b === 'config') {
      if (m === 'GET') return send(res, 200, publicCfg(me.role === 'host'));
      if (m === 'PUT') { if (me.role !== 'host') return fail(res, 403, 'only the host sets up call relays'); return readBody(req).then(body => send(res, 200, setConfig(body))); }
    }
    if (m === 'GET' && b === 'history') {
      const list = store.readJSONL(HIST, 200).filter(c => !c.project || canSee(me.id, c.project)).filter(c => c.people.includes(me.id) || (me.role === 'host' && !c.dm)).reverse().slice(0, 50)
        .map(c => ({ ...c, names: c.people.map(nameOf) }));
      return send(res, 200, { calls: list, live: cur && (!cur.dm || cur.people.has(me.id)) ? { id: cur.id, started: cur.started, people: members(), names: members().map(nameOf) } : null });
    }
    return null;
  }

  return { handle, route, changed, canJoin, ice, state };
};
