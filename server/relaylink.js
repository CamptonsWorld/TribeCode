// The tribe's permanent link through the TribeCode relay (docs/ONE-LINK-TRIBE.md wave 2, relay/src/index.js).
//
// The tribe server dials OUT to wss://<name>.<root>/_relay/host and keeps that one socket open. Friends' requests come
// down it and are replayed against this server on 127.0.0.1, always with X-Forwarded-For set, so the server never takes
// a relayed request for its own (isLocal in server/index.js). Answers stream back in chunks (Server-Sent Events work).
// Friends' WebSockets are carried too. Reconnects by itself with backoff; nothing to install, no account.
//
// Proof of the name: an Ed25519 key made on first use and kept in the tribe folder (.tribe/relay.json). The relay gives
// the name to the first key that signs for it, and only that key after.
//
// Zero dependencies: a small WebSocket client (masked frames, text, ping/pong, close) is below.
'use strict';
const crypto = require('node:crypto'), http = require('node:http'), https = require('node:https'), { EventEmitter } = require('node:events');

const CHUNK = 256 << 10;
const NAME = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
const b64u = buf => Buffer.from(buf).toString('base64url');

// ---------- a minimal WebSocket client ----------
function connect(url, headers = {}) {
  const ev = new EventEmitter(), u = new URL(url), key = crypto.randomBytes(16).toString('base64');
  const lib = u.protocol === 'wss:' ? https : http;
  const req = lib.request({ host: u.hostname, port: u.port || (u.protocol === 'wss:' ? 443 : 80), path: u.pathname + u.search, servername: u.hostname,
    headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': key, ...headers } });
  let sock = null, buf = Buffer.alloc(0), frags = [], closed = false, queue = [];
  const done = (code, why) => { if (closed) return; closed = true; try { sock && sock.destroy(); } catch {} ev.emit('close', code || 1006, why || ''); };
  const frame = (op, data) => {
    const p = Buffer.isBuffer(data) ? data : Buffer.from(String(data)), mask = crypto.randomBytes(4), n = p.length;
    const head = n < 126 ? Buffer.from([0x80 | op, 0x80 | n]) : n < 65536 ? Buffer.from([0x80 | op, 0x80 | 126, n >> 8, n & 255]) : Buffer.concat([Buffer.from([0x80 | op, 0x80 | 127]), (() => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(n)); return b; })()]);
    const out = Buffer.alloc(n); for (let i = 0; i < n; i++) out[i] = p[i] ^ mask[i & 3];
    return Buffer.concat([head, mask, out]);
  };
  ev.send = s => { if (closed) return; if (!sock) { queue.push(s); return; } try { sock.write(frame(0x1, s)); } catch { done(1006); } };   // sent before the socket opens: kept and sent on open
  ev.close = (code = 1000) => { if (!closed && sock) { try { const b = Buffer.alloc(2); b.writeUInt16BE(code); sock.write(frame(0x8, b)); } catch {} } done(code, 'closed here'); };
  req.on('upgrade', (res, s, head) => {
    const want = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    if (res.headers['sec-websocket-accept'] !== want) { s.destroy(); return done(1002, 'bad handshake'); }
    sock = s; s.setNoDelay(true);
    s.on('data', d => { buf = Buffer.concat([buf, d]); parse(); });
    s.on('close', () => done(1006)); s.on('error', () => done(1006));
    if (head && head.length) { buf = Buffer.concat([buf, head]); }
    ev.emit('open'); for (const q of queue.splice(0)) ev.send(q); parse();
  });
  req.on('response', res => { res.resume(); done(1002, 'HTTP ' + res.statusCode); });
  req.on('error', e => done(1006, e.message));
  req.setTimeout(20_000, () => { req.destroy(); done(1006, 'timeout'); });
  req.end();
  function parse() {
    while (buf.length >= 2) {
      const fin = buf[0] & 0x80, op = buf[0] & 0x0f; let n = buf[1] & 0x7f, at = 2;
      if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); at = 4; } else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); at = 10; }
      if (n > 64 << 20) return done(1009, 'too big');
      if (buf.length < at + n) return;
      const p = buf.subarray(at, at + n); buf = buf.subarray(at + n);
      if (op === 0x8) { done(p.length >= 2 ? p.readUInt16BE(0) : 1005, p.subarray(2).toString()); return; }
      if (op === 0x9) { try { sock.write(frame(0xA, p)); } catch {} continue; }
      if (op === 0xA) continue;
      frags.push(Buffer.from(p));
      if (fin) { const msg = Buffer.concat(frags); frags = []; ev.emit('message', msg.toString()); }
    }
  }
  return ev;
}

// ---------- the link ----------
// port: this server's port, or (for server/farm.js) an async function that wakes the tribe and returns its port.
// env: false when a farm drives this link (the tribe's name and key come from the farm, not this process's environment).
// key: what the farm gave this tribe's server to know this link by (TRIBE_LINK_KEY).
// farm: that farm runs in a Cloudflare Container the relay can start (docs/CLOUD-TRIBES.md): its token, to prove it.
module.exports = function relayLink({ store, port, log = () => {}, onChange = () => {}, relay = process.env.TRIBE_RELAY || 'tribecode.org', dev = process.env.TRIBE_RELAY_DEV || '', env = true, farm = false, awake = null, key: linkKey = '' }) {
  const portNow = tab => Promise.resolve(typeof port === 'function' ? port(tab) : port);   // tab: only a live socket asks (an open tab), not a person's request
  const asLink = { 'x-tribe-ping': '1', ...(linkKey ? { 'x-tribe-link': linkKey } : {}) };   // on a farm the tribe's server knows its own link by this
  let lastUse = Date.now();
  const FILE = '.tribe/relay.json';
  let cfg = store.readJSON(FILE, null) || {};
  let ws = null, state = { on: false, online: false, url: '', name: cfg.name || '', error: '' }, retry = 0, timer = null, fails = 0;
  const local = new Map();   // friend websocket id -> local socket
  const save = () => store.writeJSON(FILE, cfg);
  // A cloud server whose disk can be wiped keeps its name with TRIBE_RELAY_KEY (node scripts/dev/relay-key.js makes one).
  function envKey() {
    const raw = env ? String(process.env.TRIBE_RELAY_KEY || '').trim() : ''; if (!raw) return null;
    try {
      const priv = raw.includes('BEGIN') ? crypto.createPrivateKey(raw) : crypto.createPrivateKey({ key: Buffer.from(raw, 'base64'), format: 'der', type: 'pkcs8' });
      return { privateKey: priv.export({ type: 'pkcs8', format: 'pem' }), publicKey: b64u(crypto.createPublicKey(priv).export({ type: 'spki', format: 'der' }).subarray(-32)) };
    } catch { log('relay: TRIBE_RELAY_KEY is not an Ed25519 key; ignoring it'); return null; }
  }
  function keys() {
    const k = envKey(); if (k) { cfg.privateKey = k.privateKey; cfg.publicKey = k.publicKey; return cfg; }
    if (!cfg.privateKey) {
      const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
      cfg.privateKey = privateKey.export({ type: 'pkcs8', format: 'pem' });
      cfg.publicKey = b64u(publicKey.export({ type: 'spki', format: 'der' }).subarray(-32));   // the raw 32-byte key
      save();
    }
    return cfg;
  }
  // dev: "http://127.0.0.1:8787" talks to `wrangler dev` with the name in a header instead of the host name
  const target = name => (dev ? dev.replace(/^http/, 'ws') + '/_relay/host' : `wss://${name}.${relay}/_relay/host`);

  function start(name) {
    name = String(name || cfg.name || '').toLowerCase();
    if (!NAME.test(name)) throw Object.assign(new Error('pick a name: letters, numbers and dashes, up to 40'), { status: 400 });
    keys(); cfg.name = name; cfg.on = true; save();
    state = { ...state, on: true, name, error: '' };
    open();
    return status();
  }
  function stop() {
    cfg.on = false; save(); clearTimeout(timer);
    const was = state.online; state = { ...state, on: false, online: false }; if (was) onChange();
    if (ws) { if (was) { ws.send(JSON.stringify({ t: 'play', list: [] })); ws.send(JSON.stringify({ t: 'jam', s: null })); } try { ws.close(1000); } catch {} ws = null; }
    return status();
  }
  function open() {
    clearTimeout(timer);
    if (!cfg.on || relay === 'off') return;   // TRIBE_RELAY=off: never (a farm's tribe: the farm holds its link)
    const me = ws = connect(target(cfg.name), dev ? { 'x-relay-tribe': cfg.name } : {});
    me.on('message', raw => { if (me === ws) onFrame(me, raw); });
    me.on('close', (code, why) => {
      if (me !== ws) return;
      const was = state.online; ws = null; state.online = false; fails++; if (was) onChange();
      for (const s of local.values()) { try { s.destroy(); } catch {} } local.clear();
      if (code === 4009) { state.error = 'This name belongs to another tribe. Pick another one.'; cfg.on = false; save(); log('relay: ' + state.error); return; }
      if (code === 4003) state.error = 'The relay did not accept this tribe’s key.';
      else if (!state.error || state.online === false) state.error = why && code !== 1000 ? `Can't reach the relay (${why}). Trying again…` : '';
      const wait = Math.min(60_000, 1000 * 2 ** Math.min(retry++, 6)) + Math.floor(Math.random() * 500);
      timer = setTimeout(open, wait); if (timer.unref) timer.unref();
    });
  }
  function onFrame(me, raw) {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'hello') {
      const sig = crypto.sign(null, Buffer.from(`tribecode-relay:${cfg.name}:${m.nonce}`), cfg.privateKey);
      return me.send(JSON.stringify({ t: 'auth', key: cfg.publicKey, sig: b64u(sig), ...(farm ? { farm: crypto.createHmac('sha256', farm).update(`tribecode-farm:${cfg.name}:${m.nonce}`).digest('base64url') } : {}) }));
    }
    if (m.t === 'ready') { retry = 0; state = { ...state, online: true, url: m.url, error: '' }; cfg.url = m.url; save(); log('relay: online at ' + m.url); onChange(); pubSent = undefined; playSent = ''; jamSent = ''; pubSoon(); return; }
    if (m.t === 'pget') return playFile(me, String(m.h || ''), m.q);
    if (m.t === 'kept') { playSent = playWait; if (Array.isArray(m.slugs) && m.slugs.length) log(`relay: keeping ${m.slugs.length} play link${m.slugs.length > 1 ? 's' : ''} online`); return; }
    if (m.t === 'jamok') { if (!m.ok) { jamSent = ''; const t = setTimeout(jamCheck, 20_000); if (t.unref) t.unref(); } return; }
    if (m.t === 'req') return request(me, m);
    if (m.t === 'open') return openLocal(me, m);
    if (m.t === 'msg') { lastUse = Date.now(); const s = local.get(m.id); if (s && s.sendText) s.sendText(m.bin ? Buffer.from(m.d, 'base64') : m.d); return; }
    if (m.t === 'close') { const s = local.get(m.id); if (s) { local.delete(m.id); try { s.close(); } catch {} } return; }
  }
  const forwarded = h => ({ ...h, 'x-forwarded-for': h['x-forwarded-for'] || '0.0.0.0', 'x-forwarded-proto': 'https', 'x-tribe-relay': '1' });   // never local
  const failed = (me, id, status, text) => { me.send(JSON.stringify({ t: 'head', id, s: status, h: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } })); me.send(JSON.stringify({ t: 'chunk', id, b: Buffer.from(text).toString('base64') })); me.send(JSON.stringify({ t: 'end', id })); };
  function request(me, m) {
    // A quiet call (the host's PC polling: docs/CLOUD-TRIBES.md) doesn't count as use and never wakes a sleeping farm tribe.
    const quiet = !!m.h && m.h['x-tribe-quiet'] === '1';
    if (quiet && awake && !awake()) {
      me.send(JSON.stringify({ t: 'head', id: m.id, s: 503, h: { 'content-type': 'application/json', 'cache-control': 'no-store' } }));
      me.send(JSON.stringify({ t: 'chunk', id: m.id, b: Buffer.from('{"error":"asleep","asleep":true}').toString('base64') }));
      return me.send(JSON.stringify({ t: 'end', id: m.id }));
    }
    if (!quiet) lastUse = Date.now();
    portNow().then(p => forward(me, m, p), e => failed(me, m.id, 503, (e && e.message) || 'This tribe is waking up. Try again in a moment.'));
  }
  function forward(me, m, port) {
    const body = m.b ? Buffer.from(m.b, 'base64') : null;
    const req = http.request({ host: '127.0.0.1', port, method: m.m, path: m.u, headers: { ...forwarded(m.h || {}), ...(body ? { 'content-length': body.length } : {}) } }, res => {
      const pubs = m.m !== 'GET' && /^\/api\/(publish|approvals|jam)\b(?!\/check)/.test(m.u) || (/^\/mcp\b/.test(m.u) && !!body && body.includes('jam_submit'));   // published or taken down through the link
      if (pubs) playSoon(me);   // said before the answer, so whoever pressed Update is never shown the old one
      me.send(JSON.stringify({ t: 'head', id: m.id, s: res.statusCode, h: res.headers }));
      let pending = [];
      const flush = () => { if (pending.length) { me.send(JSON.stringify({ t: 'chunk', id: m.id, b: Buffer.concat(pending).toString('base64') })); pending = []; } };
      let size = 0;
      res.on('data', d => { pending.push(d); size += d.length; if (size >= CHUNK || /event-stream/.test(res.headers['content-type'] || '')) { flush(); size = 0; } });
      res.on('end', () => { flush(); me.send(JSON.stringify({ t: 'end', id: m.id })); if (pubs) { playCheck(); jamCheck(); } });
      res.on('error', () => me.send(JSON.stringify({ t: 'end', id: m.id })));
    });
    req.on('error', () => { me.send(JSON.stringify({ t: 'head', id: m.id, s: 502, h: { 'content-type': 'text/plain' } })); me.send(JSON.stringify({ t: 'end', id: m.id })); });
    req.setTimeout(120_000, () => req.destroy());
    req.end(body || undefined);
  }
  function openLocal(me, m) {
    lastUse = Date.now();
    portNow(true).then(p => openOn(me, m, p), () => me.send(JSON.stringify({ t: 'close', id: m.id, code: 1013 })));
  }
  function openOn(me, m, port) {
    const s = connect(`ws://127.0.0.1:${port}${m.u}`, forwarded(Object.fromEntries(Object.entries(m.h || {}).filter(([k]) => !/^sec-websocket|^upgrade$|^connection$/i.test(k)))));
    s.sendText = d => s.send(d);
    local.set(m.id, s);
    s.on('message', d => me.send(JSON.stringify({ t: 'msg', id: m.id, d })));
    s.on('close', code => { if (local.get(m.id) === s) { local.delete(m.id); me.send(JSON.stringify({ t: 'close', id: m.id, code: code === 1006 ? 1011 : code })); } });
  }
  function status() { return { on: !!cfg.on, online: state.online, name: cfg.name || '', url: state.url || cfg.url || '', error: state.error || '', relay }; }

  // Public progress (docs/TRIBE-ORIGIN.md wave 3): a tribe made for an idea tells the relay its counts (GET
  // /api/origin/progress on this computer), and the relay keeps the last ones for the idea page, so reading them never
  // wakes the tribe. Only while the tribe is awake, and only when they changed; a 404 (no idea, or the host turned it
  // off) clears them. A relay from before this ignores the frame.
  const PUB_MS = Number(process.env.TRIBE_PUB_MS) || 5 * 60_000;
  let pubSent, pubTimer = null, pubBusy = false;
  const pubSoon = () => { clearTimeout(pubTimer); pubTimer = setTimeout(() => { pubCheck(); playCheck(); jamCheck(); }, Math.min(PUB_MS, 3000)); if (pubTimer.unref) pubTimer.unref(); };
  const readLocal = (p, at) => new Promise(resolve => {
    const r = http.get({ host: '127.0.0.1', port: p, path: at, headers: asLink, timeout: 5000 }, res => {
      const parts = []; res.on('data', d => parts.push(d));
      res.on('end', () => { if (res.statusCode === 404) return resolve(null); if (res.statusCode !== 200) return resolve(undefined); try { resolve(JSON.parse(Buffer.concat(parts).toString())); } catch { resolve(undefined); } });
    });
    r.on('error', () => resolve(undefined)); r.on('timeout', () => { r.destroy(); resolve(undefined); });
  });
  async function pubCheck() {
    const me = ws;
    if (!me || !state.online || pubBusy || (awake && !awake())) return;
    pubBusy = true;
    try {
      const s = await readLocal(await portNow(), '/api/origin/progress');
      if (s === undefined || me !== ws || !state.online) return;
      const key = JSON.stringify(s); if (key === pubSent) return;
      me.send(JSON.stringify({ t: 'pub', s })); pubSent = key;
    } catch {} finally { pubBusy = false; }
  }
  // Play links that stay online (docs/PLAY-LINKS.md): what is published goes to the relay, which keeps it and answers
  // /play/<slug>/ itself. The list is sent when it changed; the relay then asks for each file it lacks (pget) and says
  // kept. Until it does, the next check sends the list again. A relay from before this ignores the frame.
  let playSent = '', playWait = '', playBusy = false, playAgain = false;
  const playSoon = me => { if (me && state.online) me.send(JSON.stringify({ t: 'pnew' })); };   // something changed: until the list comes, visitors get the tribe's own copy
  async function playCheck() {
    const me = ws;
    if (!me || !state.online || (awake && !awake())) return;
    if (playBusy) { playAgain = true; return; }
    playBusy = true;
    try {
      const s = await readLocal(await portNow(), '/api/publish/shelf');
      if (!s || !Array.isArray(s.list) || me !== ws || !state.online) return;   // an older tribe, or one still starting: nothing to say
      const key = crypto.createHash('sha1').update(JSON.stringify(s.list)).digest('hex'); if (key === playSent) return;
      playWait = key; me.send(JSON.stringify({ t: 'play', list: s.list }));
    } catch {} finally { playBusy = false; if (playAgain) { playAgain = false; setTimeout(playCheck, 50); } }
  }
  // Open game jams (docs/OPEN-JAMS.md): the jam this tribe runs, and what it has in another one's, as one frame that
  // replaces the last. Sent when it changed; a relay from before this ignores it.
  let jamSent = 'null', jamBusy = false, jamAgain = false;
  async function jamCheck() {
    const me = ws;
    if (!me || !state.online || (awake && !awake())) return;
    if (jamBusy) { jamAgain = true; return; }
    jamBusy = true;
    try {
      const s = await readLocal(await portNow(), '/api/jam/shelf');
      if (!s || me !== ws || !state.online) return;
      const key = JSON.stringify(s); if (key === jamSent) return;
      jamSent = key; me.send(JSON.stringify({ t: 'jam', s }));
    } catch {} finally { jamBusy = false; if (jamAgain) { jamAgain = false; setTimeout(jamCheck, 50); } }
  }
  async function playFile(me, h, q) {
    const fail = () => me.send(JSON.stringify({ t: 'pfile', h, q, fail: 1 }));
    if (!/^[0-9a-f]{64}$/.test(h) || (awake && !awake())) return fail();
    try {
      const r = http.get({ host: '127.0.0.1', port: await portNow(), path: '/api/publish/shelf/' + h, headers: asLink, timeout: 30_000 }, res => {
        if (res.statusCode !== 200) { res.resume(); return fail(); }
        let hold = [], n = 0; const flush = () => { if (n) me.send(JSON.stringify({ t: 'pfile', h, q, b: Buffer.concat(hold).toString('base64') })); hold = []; n = 0; };
        res.on('data', d => { hold.push(d); n += d.length; if (n >= CHUNK) flush(); });
        res.on('end', () => { flush(); me.send(JSON.stringify({ t: 'pfile', h, q, end: 1 })); });
        res.on('error', fail);
      });
      r.on('error', fail); r.on('timeout', () => r.destroy());
    } catch { fail(); }
  }
  const pubEvery = setInterval(() => { pubCheck(); playCheck(); jamCheck(); }, PUB_MS); if (pubEvery.unref) pubEvery.unref();

  // An always-on server names its link in its settings: TRIBE_RELAY_NAME=ucps starts it at boot (TRIBE_RELAY=off wins).
  const envName = env ? String(process.env.TRIBE_RELAY_NAME || '').trim().toLowerCase() : '';
  if (process.env.TRIBE_RELAY !== 'off' && NAME.test(envName)) setTimeout(() => { try { start(envName); } catch (e) { log('relay: ' + e.message); } }, 0);
  else if (cfg.on && cfg.name) setTimeout(open, 0);
  // Resolves true once online; false after ms, or as soon as a try fails (so "Share beyond my Wi-Fi" falls back quickly).
  async function whenOnline(ms = 8000) { const f0 = fails; for (let t = 0; t < ms && cfg.on && !state.online && fails === f0; t += 100) await new Promise(r => setTimeout(r, 100)); return state.online; }
  // For the farm: when this tribe was last used, and whether a friend's live socket is open now.
  const idleFor = () => (local.size ? 0 : Date.now() - lastUse);
  // Since anyone last did something, open tabs or not: what the farm goes by when it is full and has to make room.
  const quietFor = () => Date.now() - lastUse;
  return { start, stop, status, whenOnline, idleFor, quietFor, publicUrl: () => (state.online ? state.url : ''), pubNow: pubSoon, playNow: () => { playSoon(ws); playCheck(); }, jamNow: () => { jamCheck(); } };
};
module.exports.connect = connect;
