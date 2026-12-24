// TribeCode relay (docs/ONE-LINK-TRIBE.md wave 2): every tribe gets https://<name>.<ROOT_DOMAIN> with nothing to install.
//
// The host's tribe server dials OUT to its tribe's Durable Object over one WebSocket (server/relaylink.js). Friends'
// requests to <name>.<ROOT_DOMAIN> reach that Durable Object, which sends them down the host's socket and streams the
// answers back. Friends' own WebSockets (/ws) are carried over the same socket. The relay keeps no tribe data: only the
// name, the host's public key, while a request is in flight its bytes, for a tribe made from an idea the public counts
// its host shares (people, agents, tasks done and open, when it was last active), and what the tribe published with a
// play link, so the link stays online (play.mjs, docs/PLAY-LINKS.md).
//
// Frames on the host socket (JSON text):
//   relay -> host  hello {nonce}            host -> relay  auth {key, sig}   (Ed25519 over "tribecode-relay:<name>:<nonce>")
//                                           TribeCode Cloud adds farm: HMAC-SHA256(FARM_TOKEN, "tribecode-farm:<name>:<nonce>")
//   relay -> host  ready {name, url}
//   relay -> host  req {id, m, u, h, b}     host -> relay  head {id, s, h}, chunk {id, b}, end {id}  (b = base64)
//   relay -> host  open {id, u, h}          both ways      msg {id, d}, close {id, code}
//                                           host -> relay  pub {s}   (a tribe's public counts, or null: docs/TRIBE-ORIGIN.md)
//                                           host -> relay  pnew, play {list}, pfile {h, q, b | end | fail}
//                                           host -> relay  jam {s}   (open game jams: docs/OPEN-JAMS.md); jamok {ok} back
//   relay -> host  pget {h, q}, kept {slugs}   (published play links: docs/PLAY-LINKS.md)
// The first host to authenticate claims the name; after that only the same key can be the host, and for a cloud tribe
// only TribeCode Cloud.
//
// Not a general proxy: only the tribe's own host is ever behind a name, and requests go nowhere else.

import { WorkerEntrypoint } from 'cloudflare:workers';
import { Plays, playRoom } from './play.mjs';   // play links that stay online (docs/PLAY-LINKS.md)
import { Jams, FROM as JAM } from './jam.mjs';   // open game jams between tribes (docs/OPEN-JAMS.md)
import { ghAuth } from './ghauth.mjs';   // GitHub web sign-in broker on auth.<ROOT_DOMAIN> (docs/GITHUB-CONNECT.md)

const MAX_BODY = 12 << 20;       // a request body the relay will carry: the app's 8 MB files, sent as base64 (a third more)
const WAIT_MS = 30_000;          // time for the host to start answering
const NAME = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
const RESERVED = new Set(['www', 'api', 'relay', 'app', 'admin', 'mail', 'status', 'docs', 'help', 'about', 'tribecode', 'flint', 'j', 't', 's', 'm', 'auth']);
const HOP = new Set(['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'te', 'trailer', 'proxy-authorization', 'proxy-authenticate', 'host', 'content-length']);

const b64 = buf => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s || ''), c => c.charCodeAt(0));
const b64url = s => unb64(String(s || '').replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s || '').length + 3) % 4));

export function tribeName(url, env, headers) {
  const host = url.hostname.toLowerCase(), root = String(env.ROOT_DOMAIN || '').toLowerCase();
  if (env.DEV === '1' && headers.get('x-relay-tribe')) return headers.get('x-relay-tribe').toLowerCase();   // local tests only
  if (root && host.endsWith('.' + root)) { const n = host.slice(0, -root.length - 1); return n.includes('.') ? '' : n; }
  return '';
}

function asleep(req, name) {
  const html = /text\/html/.test(req.headers.get('accept') || '');
  const line = 'This tribe’s computer is off or asleep right now. Anything you saved on this device is safe, and it will catch up when the tribe is back.';
  if (!html) return Response.json({ error: 'tribe offline', offline: true, tribe: name }, { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '15' } });
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${name} · TribeCode</title>`
    + `<body style="font:16px system-ui;background:#12151A;color:#E6E9EE;display:grid;place-items:center;min-height:90vh;margin:0;padding:24px;text-align:center"><div><p style="font-size:20px;margin:0 0 8px">${name}</p><p style="max-width:28em;color:#A9B1BC">${line}</p><p><a style="color:#E6E9EE" href="">Try again</a></p></div>`,
  { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '15' } });
}

// A cloud tribe (docs/CLOUD-TRIBES.md) whose farm is still starting: not "off", just a few more seconds.
function waking(req, name) {
  const html = /text\/html/.test(req.headers.get('accept') || '');
  if (!html) return Response.json({ error: 'tribe waking up', waking: true, tribe: name }, { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '3' } });
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="3"><title>${name} · TribeCode</title>`
    + `<body style="font:16px system-ui;background:#12151A;color:#E6E9EE;display:grid;place-items:center;min-height:90vh;margin:0;padding:24px;text-align:center"><div><p style="font-size:20px;margin:0 0 8px">${name}</p><p style="max-width:28em;color:#A9B1BC">Waking up your tribe… This takes a few seconds after it has been quiet for a while.</p></div>`,
  { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '3' } });
}
const pause = ms => new Promise(r => setTimeout(r, ms));
const WAKE_WAIT_MS = 25_000;     // how long a request waits for a waking cloud tribe
const TOUCH_MS = 60_000;         // a cloud tribe tells the farm it's in use at most this often
const FARM_IDLE_MS = 20 * 60_000; // the farm sleeps after this long with no use in any tribe
const FARM_ROLL_MS = 3 * 60_000;   // after a deploy, a busy farm moves to the new version at most this long after its first request
const FARM_HOLD_MS = 24 * 3600_000; // a farm with work it can't save stays on this long and keeps trying (about $1 for a day: docs/CLOUD-TRIBES.md)
const FARM_DEAF_MS = 5 * 60_000;   // and one that doesn't even answer, this long
const FARM_PORT = 8080;

export default {
  async fetch(req, env) {
    const url = new URL(req.url), name = tribeName(url, env, req.headers);
    if (url.pathname.startsWith('/gh/') && (!name || name === 'auth')) return ghAuth(req, env);
    // tribecode.org/t/<name> is the link people share: it forwards to the tribe's own host name. tribecode.org/start
    // opens TribeCode Cloud's "Start a tribe" page (server/farm.js).
    const root = String(env.ROOT_DOMAIN || 'tribecode.org').toLowerCase();
    if (url.hostname.toLowerCase() === root) {
      const t = /^\/t\/([a-z0-9-]{1,40})(\/.*)?$/i.exec(url.pathname);
      if (t) {
        const to = new URL(`https://${t[1].toLowerCase()}.${root}${t[2] || '/'}${url.search}`);
        if (to.pathname === '/') to.searchParams.set('door', '1');   // somebody new gets the join page (server/index.js door())
        return Response.redirect(to.href, 302);
      }
      if (/^\/start\/?$/.test(url.pathname)) return Response.redirect(`https://start.${root}/`, 302);
    }
    if (!name) {
      if (url.pathname === '/health') return Response.json({ ok: true, relay: 'tribecode' });
      return new Response('TribeCode relay. Open your tribe at https://<name>.' + (env.ROOT_DOMAIN || 'tribecode.org'), { status: 404 });
    }
    if (!NAME.test(name) || RESERVED.has(name)) return new Response('not a tribe name', { status: 404 });
    const stub = env.TRIBE.get(env.TRIBE.idFromName(name));
    const fwd = new Request(req); fwd.headers.set('x-relay-name', name);
    return stub.fetch(fwd);
  },
};

export class TribeRelay {
  constructor(state, env) {
    this.state = state; this.env = env;
    this.waiting = new Map();   // request id -> { resolve, writer, timer }
    this.seq = 0;
    this.plays = new Plays(state, env, (ws, o) => this.send(ws, o), name => this.jams.again(name));
    this.jams = new Jams(state, env, this.plays);
  }
  host() { return this.state.getWebSockets('host').find(ws => { const a = ws.deserializeAttachment() || {}; return a.authed && ws.readyState === 1; }) || null; }
  send(ws, o) { try { ws.send(JSON.stringify(o)); return true; } catch { return false; } }

  async fetch(req) {
    const url = new URL(req.url), name = req.headers.get('x-relay-name') || '';
    const upgrade = (req.headers.get('upgrade') || '').toLowerCase() === 'websocket';
    if (name === '_play') return playRoom(this.state, this.env, url);   // the one object that adds up what every tribe keeps; no request from outside can have this name
    if (name.startsWith(JAM)) { await this.jams.take(name.slice(JAM.length), await req.json()); return new Response('ok'); }   // another tribe's object; from outside the name is always the host name's
    if (url.pathname === '/_relay/host') {
      if (!upgrade) return new Response('websocket only', { status: 426 });
      const pair = new WebSocketPair(), nonce = b64(crypto.getRandomValues(new Uint8Array(24)));
      this.state.acceptWebSocket(pair[1], ['host']);
      pair[1].serializeAttachment({ role: 'host', nonce, name, authed: false });
      this.send(pair[1], { t: 'hello', nonce, name });
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    if (url.pathname === '/_relay/status') {
      const key = await this.state.storage.get('key'), h = this.host();   // cloud: TribeCode Cloud is behind this name right now (auth, below)
      return Response.json({ name, claimed: !!key, online: !!h, cloud: !!h && !!h.deserializeAttachment().farm }, { headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' } });
    }
    // A tribe made for an idea (docs/TRIBE-ORIGIN.md wave 3): its last counts, for the idea page. Answered here, so reading
    // it never wakes the tribe or the farm. 404 when the tribe has none or its host turned it off.
    if (url.pathname === '/_relay/progress') {
      const pub = await this.state.storage.get('pub'), h = { 'Cache-Control': 'public, max-age=60', 'Access-Control-Allow-Origin': '*' };
      return pub ? Response.json({ name, ...pub }, { headers: h }) : Response.json({ error: 'no progress', name }, { status: 404, headers: h });
    }
    // What a tribe published (docs/PLAY-LINKS.md) is answered here: with the tribe's computer off, and without waking a cloud one.
    if (!upgrade && (url.pathname.startsWith('/play/') || url.pathname.startsWith('/_relay/play/'))) { const kept = await this.plays.serve(req, url, name, !!this.host()); if (kept) return kept; }
    if (!upgrade) { const jam = await this.jams.serve(req, url, name); if (jam) return jam; }   // the same for the open jam it runs
    let host = this.host();
    const cloud = await this.isCloud(name);
    // A friend's live socket never wakes the farm by itself (an open tab would keep it awake forever); their next request does.
    if (upgrade) {
      if (!host) return new Response(cloud ? 'tribe waking up' : 'tribe offline', { status: 503 });
      if (cloud) this.touchFarm();
      const pair = new WebSocketPair(), id = 'w' + (++this.seq).toString(36) + Date.now().toString(36);
      this.state.acceptWebSocket(pair[1], ['f:' + id]);
      pair[1].serializeAttachment({ role: 'friend', id });
      this.send(host, { t: 'open', id, u: url.pathname + url.search, h: this.headersOf(req) });
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    // A quiet call (x-tribe-quiet: 1, the host's PC polling a cloud tribe: docs/CLOUD-HOME-PC-LINK.md) never wakes the farm and never counts as use.
    const quiet = req.headers.get('x-tribe-quiet') === '1';
    if (!host && cloud && quiet) return Response.json({ error: 'asleep', asleep: true }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    if (!host && cloud) { host = await this.wakeFarm(); if (!host) return waking(req, name); }
    if (!host) return asleep(req, name);
    if (cloud && !quiet) this.touchFarm();
    const len = Number(req.headers.get('content-length') || 0);
    if (len > MAX_BODY) return new Response('too large', { status: 413 });
    const body = req.body ? new Uint8Array(await req.arrayBuffer()) : null;
    if (body && body.length > MAX_BODY) return new Response('too large', { status: 413 });
    const id = 'r' + (++this.seq).toString(36) + Date.now().toString(36);
    const head = new Promise(resolve => {
      const timer = setTimeout(() => { this.waiting.delete(id); resolve(null); }, cloud ? 90_000 : WAIT_MS);   // a cloud tribe may still be starting its server
      this.waiting.set(id, { resolve, timer, writer: null });
    });
    if (!this.send(host, { t: 'req', id, m: req.method, u: url.pathname + url.search, h: this.headersOf(req), b: body && body.length ? b64(body) : '' })) { this.waiting.delete(id); return asleep(req, name); }
    const res = await head;
    return res || asleep(req, name);
  }

  // ---------- cloud tribes (docs/CLOUD-TRIBES.md): the farm runs in a container that sleeps ----------
  async isCloud(name) {
    if (!this.env.FARM || this.env.FARM_OFF === '1') return false;   // no container here (local tests: --enable-containers=false --var FARM_OFF:1)
    if (this.cloud === undefined) this.cloud = name === (this.env.FARM_START || 'start') || !!(await this.state.storage.get('cloud'));
    return this.cloud;
  }
  farm() { return this.env.FARM.get(this.env.FARM.idFromName('farm')); }
  touchFarm() {
    const now = Date.now(); if (now - (this.touched || 0) < TOUCH_MS) return;
    this.touched = now;
    this.farm().fetch('https://farm/touch', { method: 'POST' }).catch(() => { this.touched = 0; });
  }
  async wakeFarm() {
    this.touched = Date.now();
    try { await this.farm().fetch('https://farm/wake', { method: 'POST' }); } catch { return null; }
    for (let t = 0; t < WAKE_WAIT_MS; t += 250) { const h = this.host(); if (h) return h; await pause(250); }
    return null;
  }

  headersOf(req) {
    const h = {};
    for (const [k, v] of req.headers) if (!HOP.has(k) && !k.startsWith('x-relay-') && !k.startsWith('cf-') && k !== 'x-forwarded-for' && k !== 'x-real-ip') h[k] = v;
    h['x-forwarded-for'] = req.headers.get('cf-connecting-ip') || '0.0.0.0';   // the host must never take a relayed request for its own
    h['x-forwarded-proto'] = 'https';
    h['x-forwarded-host'] = new URL(req.url).host;
    return h;
  }

  async webSocketMessage(ws, raw) {
    const a = ws.deserializeAttachment() || {};
    if (a.role === 'friend') { const host = this.host(); if (host && this.cloud) this.touchFarm(); if (host) this.send(host, { t: 'msg', id: a.id, d: typeof raw === 'string' ? raw : b64(raw), bin: typeof raw !== 'string' }); else ws.close(1013, 'tribe offline'); return; }
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!a.authed) return this.auth(ws, a, m);
    if (m.t === 'head') {
      const w = this.waiting.get(m.id); if (!w) return;
      clearTimeout(w.timer);
      const { readable, writable } = new TransformStream(); w.writer = writable.getWriter();
      const headers = new Headers(); for (const [k, v] of Object.entries(m.h || {})) if (!HOP.has(k.toLowerCase())) { try { Array.isArray(v) ? v.forEach(x => headers.append(k, x)) : headers.set(k, v); } catch {} }
      const nobody = m.s === 204 || m.s === 304 || m.s < 200;
      w.resolve(new Response(nobody ? null : readable, { status: m.s, headers, encodeBody: 'manual' }));   // the host already gzipped it when asked: pass the bytes as they are
      if (nobody) { this.waiting.delete(m.id); try { w.writer.close(); } catch {} }
      return;
    }
    if (m.t === 'chunk') { const w = this.waiting.get(m.id); if (w && w.writer) w.writer.write(unb64(m.b)).catch(() => this.cancel(ws, m.id)); return; }
    if (m.t === 'end') { const w = this.waiting.get(m.id); if (w) { this.waiting.delete(m.id); if (w.writer) w.writer.close().catch(() => {}); else { clearTimeout(w.timer); w.resolve(null); } } return; }
    if (m.t === 'msg') { const f = this.state.getWebSockets('f:' + m.id)[0]; if (f) { try { f.send(m.bin ? unb64(m.d) : m.d); } catch {} } return; }
    if (m.t === 'close') { const f = this.state.getWebSockets('f:' + m.id)[0]; if (f) { try { f.close(m.code || 1000, 'closed by the tribe'); } catch {} } return; }
    if (m.t === 'pub') return this.pub(m.s);
    if (m.t === 'pnew') return this.plays.soon();
    if (m.t === 'play') return this.plays.list(ws, a.name, m.list);
    if (m.t === 'jam') { let ok = true; try { await this.jams.said(a.name, m.s); } catch { ok = false; } return this.send(ws, { t: 'jamok', ok }); }
    if (m.t === 'pfile') return this.plays.file(ws, m);
  }
  // The host's public counts (server/relaylink.js): only these fields, whole numbers, times and an https link; null clears.
  async pub(s) {
    if (!s || typeof s !== 'object') return this.state.storage.delete('pub');
    const n = v => Math.max(0, Math.min(1e6, Math.floor(Number(v)) || 0));
    const t = v => { const ms = Date.parse(String(v || '')); return Number.isFinite(ms) ? new Date(ms).toISOString() : ''; };
    let source = ''; try { const u = new URL(String(s.source || '')); if (u.protocol === 'https:' && !u.username && !u.password && u.href.length <= 300) source = u.href; } catch {}
    await this.state.storage.put('pub', { people: n(s.people), agents: n(s.agents), done: n(s.done), open: n(s.open), active: t(s.active), started: t(s.started), source, at: new Date().toISOString() });
  }
  cancel(ws, id) { this.waiting.delete(id); this.send(ws, { t: 'cancel', id }); }

  async auth(ws, a, m) {
    if (m.t !== 'auth' || typeof m.key !== 'string' || typeof m.sig !== 'string') return ws.close(4001, 'auth first');
    let ok = false;
    try {
      const key = await crypto.subtle.importKey('raw', b64url(m.key), { name: 'Ed25519' }, false, ['verify']);
      ok = await crypto.subtle.verify({ name: 'Ed25519' }, key, b64url(m.sig), new TextEncoder().encode(`tribecode-relay:${a.name}:${a.nonce}`));
    } catch {}
    if (!ok) return ws.close(4003, 'bad signature');
    // TribeCode Cloud's own farm proves itself with the token its container was started with. Without an answer from the
    // farm's object the link is closed, and the farm dials again in a moment: a cloud tribe must never pass for an ordinary one.
    let farm = false;
    if (typeof m.farm === 'string' && this.env.FARM && this.env.FARM_OFF !== '1') {
      try { farm = (await (await this.farm().fetch('https://farm/proof', { method: 'POST', body: JSON.stringify({ name: a.name, nonce: a.nonce, proof: m.farm }) })).json()).ok === true; }
      catch { return ws.close(1013, 'try again'); }
    }
    const stored = await this.state.storage.get('key'), cloud = await this.state.storage.get('cloud');
    if (stored && stored !== m.key) return ws.close(4009, 'this name belongs to another tribe');
    // Once TribeCode Cloud runs a tribe, only TribeCode Cloud answers for its name: the tribe's key alone is not enough.
    if (cloud && !farm) return ws.close(4003, 'only TribeCode Cloud answers for this name');
    if (!stored) await this.state.storage.put({ key: m.key, claimed: new Date().toISOString() });
    if (farm && !cloud) { await this.state.storage.put('cloud', true); this.cloud = true; }   // the relay may wake it
    for (const old of this.state.getWebSockets('host')) if (old !== ws && (old.deserializeAttachment() || {}).authed) { try { old.close(4010, 'replaced by a newer connection'); } catch {} }
    ws.serializeAttachment({ ...a, authed: true, ...(farm ? { farm: true } : {}) });
    const root = this.env.ROOT_DOMAIN || 'tribecode.org';
    this.send(ws, { t: 'ready', name: a.name, url: `https://${a.name}.${root}` });
  }

  async webSocketClose(ws, code) {
    const a = ws.deserializeAttachment() || {};
    if (a.role === 'friend') { const host = this.host(); if (host) this.send(host, { t: 'close', id: a.id, code }); return; }
    if (a.role === 'host' && a.authed && !this.host()) {
      for (const f of this.state.getWebSockets()) { const fa = f.deserializeAttachment() || {}; if (fa.role === 'friend') { try { f.close(1012, 'the tribe went offline'); } catch {} } }
      for (const [id, w] of this.waiting) { clearTimeout(w.timer); if (w.writer) w.writer.abort().catch(() => {}); else w.resolve(null); this.waiting.delete(id); }
    }
  }
  webSocketError(ws) { return this.webSocketClose(ws, 1011); }
}

// ---------- TribeCode Cloud without a rented server (docs/CLOUD-TRIBES.md) ----------
// The farm (server/farm.js) runs in one Cloudflare Container owned by this object. A request for a cloud tribe that has no
// host starts it; after FARM_IDLE_MS with no use in any tribe it is asked to save everything and stopped. Its disk is
// wiped on every stop, so tribe folders are kept in R2 through FarmStore.

// http://store.internal/<key> inside the container: tribe archives in the TRIBES bucket. Only these keys exist, and only
// the farm itself may ask: it sends the token its container was started with (x-farm-token), which no tribe is given.
// import/<name>.tar.gz: a tribe moved in from someone's PC (docs/CLOUD-HOME-PC-LINK.md), put in the bucket by hand; GET import/
// lists them, and the farm deletes each once it is moved in.
// points/<name>/<when>.tar.gz: a tribe's restore points (docs/RESTORE-POINTS.md), copies of its archive made here: POST
// points/<name>/ copies the archive as it is now and drops the oldest, GET points/<name>/ lists them.
const POINTS = /^points\/([a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?)\/$/, POINTS_KEPT = 7, POINTS_BYTES = 500 * 1048576;
const STORE_KEY = /^(farm\.tar\.gz|(?:tribes|import)\/[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?\.tar\.gz|import\/[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?\.tar\.gz\.part[1-9]of[1-9]|points\/[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?\/\d{13}\.tar\.gz)$/;
export class FarmStore extends WorkerEntrypoint {
  async fetch(req) {
    if (!(await this.fromFarm(req.headers.get('x-farm-token') || ''))) return new Response('only for the farm', { status: 403 });
    const url = new URL(req.url), key = decodeURIComponent(url.pathname.slice(1)), id = url.searchParams.get('upload'), meta = { httpMetadata: { contentType: 'application/gzip' } };
    if (key === 'import/' && req.method === 'GET') {
      const l = await this.env.TRIBES.list({ prefix: 'import/', limit: 100 });
      return Response.json({ keys: l.objects.map(o => o.key).filter(k => STORE_KEY.test(k)) });
    }
    const of = POINTS.exec(key); if (of) return this.points(req.method, key, of[1], meta);
    if (!STORE_KEY.test(key)) return new Response('no such key', { status: 404 });
    if (key.startsWith('points/') && req.method !== 'GET') return new Response('GET only', { status: 405 });
    if (req.method === 'GET') { const o = await this.env.TRIBES.get(key); return o ? new Response(o.body, { headers: { 'Content-Type': 'application/gzip' } }) : new Response('not found', { status: 404 }); }
    // An archive too big for one request (100 MB out of a container, 128 MB of memory here) comes in parts: POST ?parts starts
    // it, PUT ?upload=<id>&part=<n> brings one, POST ?upload=<id> puts them together. Until then the old archive stays, and
    // R2 drops an upload that never finished after a week.
    if (req.method === 'POST' && url.searchParams.has('parts')) return Response.json({ upload: (await this.env.TRIBES.createMultipartUpload(key, meta)).uploadId });
    if (req.method === 'POST' && id) { await this.env.TRIBES.resumeMultipartUpload(key, id).complete(await req.json()); return new Response(null, { status: 204 }); }
    if (req.method === 'PUT' && id) { const p = await this.env.TRIBES.resumeMultipartUpload(key, id).uploadPart(Number(url.searchParams.get('part')), await req.arrayBuffer()); return Response.json({ partNumber: p.partNumber, etag: p.etag }); }
    if (req.method === 'PUT') { await this.env.TRIBES.put(key, await req.arrayBuffer(), meta); return new Response(null, { status: 204 }); }
    if (req.method === 'DELETE' && key.startsWith('import/')) { await this.env.TRIBES.delete(key); return new Response(null, { status: 204 }); }
    return new Response('GET, PUT or DELETE', { status: 405 });
  }
  async points(method, prefix, name, meta) {
    if (method !== 'GET' && method !== 'POST') return new Response('GET or POST', { status: 405 });
    if (method === 'POST') {
      const from = `tribes/${name}.tar.gz`, o = await this.env.TRIBES.head(from); if (!o) return new Response('not found', { status: 404 });
      const key = `${prefix}${o.uploaded.getTime()}.tar.gz`;
      if (!(await this.env.TRIBES.head(key))) await this.env.TRIBES.put(key, (await this.env.TRIBES.get(from)).body, meta);   // streamed: it can be bigger than this Worker's memory
    }
    const all = (await this.env.TRIBES.list({ prefix, limit: 100 })).objects.filter(o => STORE_KEY.test(o.key)).map(o => ({ key: o.key, at: Number(o.key.slice(prefix.length, -7)), size: o.size, made: o.uploaded.getTime() })).sort((a, b) => b.at - a.at);
    let bytes = 0; const kept = all.filter((p, i) => { bytes += p.size; return !i || (i < POINTS_KEPT && bytes <= POINTS_BYTES); }), gone = all.filter(p => !kept.includes(p));
    if (method === 'POST' && gone.length) await this.env.TRIBES.delete(gone.map(p => p.key));
    return Response.json({ points: kept.map(({ at, size, made }) => ({ at, size, made })) });
  }
  async fromFarm(token) {   // the object that started the farm knows its token; it is asked again if a deploy just replaced it
    for (let i = 0; ; i++) {
      try { return (await this.env.FARM.get(this.env.FARM.idFromName('farm')).fetch('https://farm/store', { headers: { 'x-farm-token': token } })).ok; }
      catch (e) { if (i === 2) throw e; await pause(300 * 3 ** i); }
    }
  }
}

export class TribeFarm {
  constructor(state, env) { this.state = state; this.env = env; this.starting = null; }
  get box() { return this.state.container; }

  async fetch(req) {
    const p = new URL(req.url).pathname;
    if (p === '/wake' || p === '/touch') {
      await this.state.storage.put('last', Date.now());
      await this.rollIfOld();
      if (p === '/wake' || !this.box.running) await this.ensure();
      return Response.json({ ok: true, running: this.box.running });
    }
    if (p === '/proof') {   // a host says it is this farm (TribeRelay.auth): only the container has the token
      const { name, nonce, proof } = await req.json(), token = await this.state.storage.get('token'), bytes = t => new TextEncoder().encode(t);
      let ok = false;
      if (token) try { ok = await crypto.subtle.verify('HMAC', await crypto.subtle.importKey('raw', bytes(token), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']), b64url(proof), bytes(`tribecode-farm:${name}:${nonce}`)); } catch {}
      return Response.json({ ok });
    }
    if (p === '/store') {   // is this the farm asking for its store (FarmStore)?
      // A farm from before the token sends none and keeps saving until it is replaced. Once this container's farm has sent
      // it (its first act is to read the store, before any tribe runs), nothing else gets in without it.
      const { token, strict } = Object.fromEntries(await this.state.storage.get(['token', 'strict'])), given = req.headers.get('x-farm-token') || '', right = !!token && given === token;
      if (right && !strict) await this.state.storage.put('strict', true);
      return new Response(null, { status: right || (!given && !strict) ? 204 : 403 });
    }
    if (p === '/state') return Response.json({ running: this.box.running, last: (await this.state.storage.get('last')) || 0 });
    return new Response('not found', { status: 404 });
  }

  ensure() {
    if (this.box.running) return Promise.resolve();
    if (this.starting) return this.starting;
    this.starting = (async () => {
      try { await this.box.interceptOutboundHttp('store.internal', this.state.exports.FarmStore); } catch (e) { if (!/already/i.test(String(e && e.message))) throw e; }
      const token = b64(crypto.getRandomValues(new Uint8Array(24)));
      await this.state.storage.put({ token, strict: false });
      console.log('farm: starting (' + (this.env.FARM_INSTANCE || 'basic') + ', version ' + this.version() + ')');
      this.box.start({
        image: this.box.images.base,
        instance: this.env.FARM_INSTANCE || 'basic',   // 1/4 vCPU, 1 GiB: about 5 awake tribes (FARM_MAX_AWAKE)
        enableInternet: true,   // the farm dials out to the relay like any host
        entrypoint: ['node', 'server/farm.js'],
        env: { FARM_CONTAINER: '1', FARM_DIR: '/data', FARM_HTTP_PORT: String(FARM_PORT), FARM_MAX_AWAKE: String(this.env.FARM_MAX_AWAKE || 5),
          FARM_START_NAME: this.env.FARM_START || 'start', TRIBE_RELAY: this.env.ROOT_DOMAIN || 'tribecode.org', FARM_TOKEN: token },
      });
      this.box.monitor().catch(() => {}).finally(() => { this.state.storage.deleteAlarm().catch(() => {}); });
      try { this.box.setInactivityTimeout(FARM_IDLE_MS + 10 * 60_000); } catch {}
      await this.state.storage.put('ver', this.version()); await this.state.storage.delete('unsaved');
      await this.state.storage.setAlarm(Date.now() + 60_000);
    })().finally(() => { this.starting = null; });
    return this.starting;
  }

  // After a deploy, a farm started by an older version moves to the new one at its first quiet moment (no tribe awake),
  // instead of waiting for every tribe to go quiet for FARM_IDLE_MS.
  version() { return (this.env.CF_VERSION && this.env.CF_VERSION.id) || ''; }
  async rollIfOld() {
    if (!this.box.running || !this.version()) return;
    const ver = await this.state.storage.get('ver');
    if (ver === this.version()) return;   // none stored: started before versions were kept, so it's old too
    let awake = 0;
    try { const r = await this.farmCall('/_farm/state'); if (!r.ok) throw new Error('state ' + r.status); awake = (await r.json()).awake; }
    catch (e) { if (ver) { console.log('farm: no state from the old farm (' + e.message + '); waiting for it to go idle'); return; } }   // only the very first farm (no version kept) is stopped blind
    // a deploy reaches everyone within FARM_ROLL_MS even while a tribe stays busy: every tribe is saved to R2 first
    // (stopFarm), then the farm restarts on the new version and the next request wakes each tribe again (a short reconnect)
    if (awake) {
      const since = (await this.state.storage.get('oldSince')) || 0;
      if (!since || since.v !== this.version()) { await this.state.storage.put('oldSince', { v: this.version(), at: Date.now() }); return; }
      if (Date.now() - since.at < FARM_ROLL_MS) return;
    }
    if (!(await this.stopFarm())) return;
    await this.state.storage.delete('oldSince');
    console.log('farm: started by an older version (' + (ver || 'none') + '); restarting it on ' + this.version() + (awake ? ' (' + awake + ' awake, saved first)' : ''));
  }
  // False: something isn't saved, so it stays on. The next minute asks again.
  async stopFarm() {
    if (!(await this.allSaved())) return false;
    try { this.box.signal(15); } catch {}
    for (let t = 0; t < 10_000 && this.box.running; t += 250) await pause(250);
    if (this.box.running) { try { this.box.destroy(); } catch {} }
    return true;
  }
  // Is every tribe in R2? Stopping wipes the farm's disk, so "no" keeps it on, for FARM_HOLD_MS at most: a farm that can
  // never stop would cost money for ever, and no update would reach it.
  async allSaved() {
    if (Date.now() < (this.askAgain || 0)) return false;
    let why = '', limit = FARM_HOLD_MS;
    try {
      const r = await this.farmCall('/_farm/flush', { method: 'POST' });
      if (r.ok) { await this.state.storage.delete('unsaved'); return true; }
      why = (await r.text()).slice(0, 400);
    } catch (e) { why = 'no answer: ' + (e && e.message); limit = FARM_DEAF_MS; }
    const since = (await this.state.storage.get('unsaved')) || Date.now();
    await this.state.storage.put('unsaved', since);
    if (Date.now() - since >= limit) { console.error('farm: stopping with work that was never saved, after ' + Math.round((Date.now() - since) / 60_000) + ' minutes of trying (' + why + ')'); await this.state.storage.delete('unsaved'); return true; }
    console.error('farm: staying on, because not everything is saved yet (' + why + ')');
    this.askAgain = Date.now() + 45_000;
    return false;
  }

  // The container's own port can be reached only from this object; the token proves a call came from here (the network may
  // add x-forwarded-for, so the farm can't rely on that header's absence).
  async farmCall(path, init = {}) {
    const token = (await this.state.storage.get('token')) || '';
    return this.box.getTcpPort(FARM_PORT).fetch('http://farm' + path, { ...init, headers: { ...(init.headers || {}), 'x-farm-token': token } });
  }

  async alarm() {
    if (!this.box.running) return;
    await this.rollIfOld();   // a deploy lands within FARM_ROLL_MS even if nobody makes a request
    if (!this.box.running) return;
    const last = (await this.state.storage.get('last')) || 0;
    if (Date.now() - last < FARM_IDLE_MS) return this.state.storage.setAlarm(Date.now() + 60_000);
    if (!(await this.stopFarm())) return this.state.storage.setAlarm(Date.now() + 60_000);
  }
}