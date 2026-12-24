#!/usr/bin/env node
// The relay's side of TribeCode Cloud's saves (relay/src/index.js, docs/SCAN-FIXES.md section 4), without Cloudflare: its
// TribeFarm object with a pretend container and clock, and its FarmStore with a pretend bucket.
//   - a quiet farm is stopped only when it says every tribe is saved; a "no" keeps it on, and it is asked again
//   - a farm that never gets everything saved is stopped after a day, one that doesn't answer after five minutes
//   - a deploy restarts the farm the same way: not while something is unsaved, awake tribes or not
//   - an archive that comes in parts replaces the old one only when the last part is in
// And how the relay knows a cloud tribe (section 6): its host, the real server/relaylink.js, proves it has the farm's token.
//   - without the token a tribe works as before, but doesn't count as one TribeCode Cloud runs, whatever it says
//   - when the farm's object doesn't answer, the relay hangs up and the host dials again
//   - once TribeCode Cloud runs a tribe, nobody else answers for its name, not even with the tribe's own key
// Usage: node app/test/farm_hold_test.js
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), crypto = require('node:crypto'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const ROOT = path.join(__dirname, '..', '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'farm-hold-'));
// Node has no 'cloudflare:workers': the relay's code, with that one import pointed at a stand-in
fs.cpSync(path.join(ROOT, 'relay', 'src'), dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'stand-in.mjs'), 'export class WorkerEntrypoint { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }\n');
for (const f of fs.readdirSync(dir)) { const p = path.join(dir, f), s = fs.readFileSync(p, 'utf8'); if (s.includes('cloudflare:workers')) fs.writeFileSync(p, s.replaceAll('cloudflare:workers', './stand-in.mjs')); }
fs.renameSync(path.join(dir, 'index.js'), path.join(dir, 'index.mjs'));
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const MIN = 60_000, HOUR = 60 * MIN, now = Date.now; let shift = 0; Date.now = () => now() + shift;
const said = []; console.error = (...a) => said.push(a.join(' ')); const log = console.log; console.log = () => {};

(async () => {
  const { TribeFarm, FarmStore, TribeRelay } = await import(pathToFileURL(path.join(dir, 'index.mjs')));
  function farm({ version = 'v1', idle = 21 * MIN } = {}) {
    const kept = new Map([['token', 't'], ['ver', 'v1'], ['last', Date.now() - idle]]), f = { asked: 0, signals: [], alarm: 0, awake: 0, flush: () => new Response('{"ok":true}') };
    const box = { running: true, signal: s => { f.signals.push(s); box.running = false; }, destroy: () => { box.running = false; },
      getTcpPort: () => ({ fetch: async url => { if (url.endsWith('/state')) return Response.json({ awake: f.awake }); f.asked++; return f.flush(); } }) };
    const storage = { get: async k => kept.get(k), put: async (k, v) => { kept.set(k, v); }, delete: async k => kept.delete(k), setAlarm: async t => { f.alarm = t; }, deleteAlarm: async () => { f.alarm = 0; } };
    f.box = box; f.kept = kept; f.it = new TribeFarm({ container: box, storage, exports: {} }, { CF_VERSION: { id: version } });
    f.minute = async () => { shift += MIN; f.alarm = 0; await f.it.alarm(); };
    return f;
  }
  const no = () => new Response('{"ok":false,"unsaved":["lantern since 2026-12-23"]}', { status: 503 });

  // ---- a quiet farm ----
  let f = farm(); await f.minute();
  ok(f.asked === 1 && f.signals[0] === 15 && !f.box.running, 'everything saved: a quiet farm stops');
  f = farm({ idle: 5 * MIN }); await f.minute(); ok(!f.asked && f.box.running && f.alarm, 'a farm in use is left alone');
  f = farm(); f.flush = no; await f.minute();
  ok(f.asked === 1 && f.box.running && !f.signals.length && Math.abs(f.alarm - Date.now() - MIN) < 2000, 'something is not saved: it stays on and is asked again in a minute');
  ok(/staying on.*lantern since/.test(said.at(-1)), 'and the log names the tribe');
  for (let i = 0; i < 90; i++) await f.minute();
  ok(f.asked === 91 && f.box.running, 'an hour and a half later it still stays on');
  f.flush = () => new Response('{"ok":true}'); await f.minute(); ok(!f.box.running && !f.kept.has('unsaved'), 'saved at last: it stops');

  f = farm(); f.flush = no; await f.minute(); shift += 24 * HOUR - 3 * MIN; await f.minute(); ok(f.box.running, 'just under a day of trying');
  await f.minute(); await f.minute(); ok(!f.box.running && /never saved/.test(said.at(-1)), 'after a day it stops, and the log says what was lost');
  f = farm(); f.flush = () => { throw new Error('refused'); }; for (let i = 0; i < 5; i++) await f.minute();
  ok(f.box.running, 'a farm that does not answer gets five minutes'); await f.minute(); ok(!f.box.running, 'and is stopped then');

  // ---- a deploy ----
  f = farm({ version: 'v2', idle: 0 }); f.flush = no; await f.minute(); ok(f.asked === 1 && f.box.running, 'a new version waits for work that is not saved, with every tribe asleep');
  f.kept.set('last', Date.now()); f.flush = () => new Response('{"ok":true}'); await f.minute(); ok(!f.box.running, 'and restarts the farm when it is');
  f = farm({ version: 'v2', idle: 0 }); f.awake = 2; await f.minute(); ok(!f.asked && f.box.running, 'people are in: first a few minutes'); f.kept.set('last', Date.now() + HOUR);
  f.flush = no; for (let i = 0; i < 4; i++) await f.minute(); ok(f.asked && f.box.running && f.kept.has('oldSince'), 'then it asks, and a "no" is respected');
  const was = f.asked; await f.it.rollIfOld(); await f.it.rollIfOld(); ok(f.asked === was, 'not at every request, only every minute');
  f.flush = () => new Response('{"ok":true}'); await f.minute(); ok(!f.box.running && !f.kept.has('oldSince'), 'saved: the new version starts');

  // ---- the store ----
  let stamp = 1700000000000, big = 0; const bucket = new Map(), open = new Map(), R2 = {
    get: async k => (bucket.has(k) ? { body: bucket.get(k), uploaded: new Date(stamp) } : null), head: async k => (bucket.has(k) ? { uploaded: new Date(stamp) } : null), put: async (k, v) => { bucket.set(k, Buffer.from(v)); }, delete: async k => { for (const x of [k].flat()) bucket.delete(x); },
    list: async ({ prefix }) => ({ objects: [...bucket.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key, size: big || bucket.get(key).length, uploaded: new Date(stamp) })) }),
    createMultipartUpload: async k => { const id = 'u' + open.size; open.set(id, new Map()); return { key: k, uploadId: id }; },
    resumeMultipartUpload: (k, id) => ({ uploadPart: async (i, v) => { open.get(id).set(i, Buffer.from(v)); return { partNumber: i, etag: 'e' + i }; }, complete: async ps => { bucket.set(k, Buffer.concat(ps.map(p => open.get(id).get(p.partNumber)))); } }) };
  const starter = { idFromName: n => n, get: () => ({ fetch: async (u, o) => new Response(null, { status: o.headers['x-farm-token'] === 'the farm' ? 204 : 403 }) }) };   // the object that started the farm knows its token
  const store = new FarmStore({}, { TRIBES: R2, FARM: starter }), ask = (token, method, p, body) => store.fetch(new Request('http://store.internal/' + p, { method, body, headers: { 'x-farm-token': token } })), call = (...a) => ask('the farm', ...a);
  const K = 'tribes/lantern.tar.gz', text = async p => (await call('GET', p)).text();
  ok((await call('PUT', K, 'old')).status === 204 && await text(K) === 'old', 'one request saves a small archive');
  const id = (await (await call('POST', K + '?parts')).json()).upload, parts = [];
  for (const [i, t] of ['a big ', 'archive'].entries()) parts.push(await (await call('PUT', `${K}?upload=${id}&part=${i + 1}`, t)).json());
  ok(await text(K) === 'old', 'half way, the old archive is still the one');
  for (const [m, p, b] of [['PUT', `${K}?upload=${id}&part=1`, 'x'], ['POST', `${K}?upload=${id}`, '[]'], ['POST', K + '?parts', '']]) ok((await ask('a tribe', m, p, b)).status === 403, `only the farm may: ${m} a part`);
  ok((await call('POST', `${K}?upload=${id}`, JSON.stringify(parts))).status === 204 && await text(K) === 'a big archive', 'the last call puts the new one in its place');
  for (const [m, p] of [['PUT', 'other.txt'], ['POST', 'other.txt?parts'], ['GET', 'tribes/../farm.json']]) ok((await call(m, p, m === 'GET' ? undefined : 'x')).status === 404, `${m} ${p} is no key here`);
  ok((await call('DELETE', K)).status === 405 && bucket.has(K), 'and nobody deletes a tribe');

  // restore points (docs/RESTORE-POINTS.md)
  const PT = 'points/lantern/', list = async (m = 'GET') => (await (await call(m, PT)).json()).points;
  ok((await call('POST', 'points/nobody/')).status === 404 && !(await list()).length, 'nothing saved, nothing to keep'); bucket.set('points/lantern-two/1700000000000.tar.gz', Buffer.from('x'));
  const s0 = stamp; for (let i = 0; i < 9; i++) { bucket.set(K, Buffer.from('day ' + i)); stamp = s0 + i * 1000; await list('POST'); }
  let ps = await list(); ok(ps.length === 7 && ps[0].at === s0 + 8000 && ps[6].at === s0 + 2000 && await text(`${PT}${ps[6].at}.tar.gz`) === 'day 2' && await text(K) === 'day 8', 'the last seven stay, each as the archive was then');
  ok(bucket.has('points/lantern-two/1700000000000.tar.gz'), 'another tribe’s are left alone');
  big = 300 * 1048576; ps = await list('POST'); ok(ps.length === 1, 'big ones: fewer are kept, but always the newest'); big = 0;
  const one = `${PT}${ps[0].at}.tar.gz`; for (const [m, p, code] of [['PUT', one, 405], ['DELETE', one, 405], ['POST', one + '?parts', 405], ['DELETE', PT, 405], ['GET', 'points/', 404], ['GET', PT + 'x.tar.gz', 404]]) ok((await call(m, p, m === 'PUT' ? 'x' : undefined)).status === code, `${m} ${p}: ${code}`);
  ok((await ask('a tribe', 'POST', PT)).status === 403 && (await ask('a tribe', 'GET', one)).status === 403, 'only the farm may');

  // ---- who runs a tribe ----
  const TOKEN = 'the-farm-token', box = farm(), wsx = require(path.join(ROOT, 'server', 'ws.js')), relayLink = require(path.join(ROOT, 'server', 'relaylink.js')); box.kept.set('token', TOKEN);
  const proves = async (secret, what, name = 'lantern', nonce = 'n1') => (await (await box.it.fetch(new Request('https://farm/proof', { method: 'POST', body: JSON.stringify({ name, nonce, proof: secret === null ? what : crypto.createHmac('sha256', secret).update(what).digest('base64url') }) }))).json()).ok;
  ok(await proves(TOKEN, 'tribecode-farm:lantern:n1') === true, 'the farm knows its own proof');
  for (const [secret, what, why] of [['another', 'tribecode-farm:lantern:n1', 'another token'], [TOKEN, 'tribecode-farm:other:n1', 'another tribe'], [TOKEN, 'tribecode-farm:lantern:n0', 'an old question'], [null, '%%%', 'nonsense'], [null, undefined, 'nothing']]) ok(await proves(secret, what) === false, 'not with ' + why);
  box.kept.delete('token'); ok(await proves('undefined', 'tribecode-farm:lantern:n1') === false, 'no farm was ever started: nobody is one'); box.kept.set('token', TOKEN);

  let asks = 0, away = false; const FARM = { idFromName: x => x, get: () => ({ fetch: async (u, o) => { asks++; if (away) throw new Error('the object is restarting'); return box.it.fetch(new Request(u, o)); } }) };
  const relays = new Map(), at = name => { if (!relays.has(name)) { const kept = new Map(), socks = new Set(), storage = { get: async k => kept.get(k), put: async (k, v) => { for (const [a, b] of typeof k === 'string' ? [[k, v]] : Object.entries(k)) kept.set(a, b); }, delete: async k => kept.delete(k) };
    relays.set(name, { kept, socks, env: { FARM, ROOT_DOMAIN: 'tribecode.test' }, state: { storage, getWebSockets: () => [...socks] } }); relays.get(name).it = new TribeRelay(relays.get(name).state, relays.get(name).env); } return relays.get(name); };
  const srv = http.createServer().on('upgrade', (req, sock) => {   // the relay's front door: one socket for each host
    const name = req.headers['x-relay-tribe'], t = at(name), s = wsx.accept(req, sock); let mine = { role: 'host', nonce: crypto.randomUUID(), name, authed: false };
    const w = { readyState: 1, send: m => s.send(JSON.parse(m)), close: (code, why) => { t.closed = code; w.readyState = 3; t.socks.delete(w); s.close(code, why); }, serializeAttachment: a => { mine = a; }, deserializeAttachment: () => mine };
    t.socks.add(w); s.on('message', m => t.it.webSocketMessage(w, JSON.stringify(m))); s.on('close', () => { w.readyState = 3; t.socks.delete(w); }); w.send(JSON.stringify({ t: 'hello', nonce: mine.nonce, name }));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const links = [], online = async (name, secret) => { const kv = new Map(), l = relayLink({ store: { readJSON: k => kv.get(k) || null, writeJSON: (k, v) => kv.set(k, v) }, port: 9, env: false, dev: `http://127.0.0.1:${srv.address().port}`, relay: 'tribecode.test', farm: secret }); l.keys = () => kv.get('.tribe/relay.json'); links.push(l); l.start(name); return l.whenOnline(8000); };
  const status = async name => (await at(name).it.fetch(new Request('https://relay/_relay/status', { headers: { 'x-relay-name': name } }))).json();
  ok(await online('lantern', TOKEN), 'the farm brings a tribe online'); let st = await status('lantern'); ok(st.online && st.cloud === true && at('lantern').kept.get('cloud') === true, 'the relay knows it runs in the cloud, and may wake it');
  ok(await online('home', false), 'a tribe on somebody’s computer comes online'); st = await status('home'); ok(st.online && st.cloud === false && !at('home').kept.has('cloud') && asks === 1, 'as an ordinary one, and the farm isn’t asked');
  for (const [name, says] of [['says-so', true], ['guesses', 'guess']]) {
    const t = at(name), keys = crypto.generateKeyPairSync('ed25519'); let mine = { role: 'host', nonce: 'n', name }; const w = { readyState: 1, sent: [], send: m => w.sent.push(JSON.parse(m)), close: code => { w.code = code; }, serializeAttachment: a => { mine = a; }, deserializeAttachment: () => mine }; t.socks.add(w);
    await t.it.auth(w, mine, { t: 'auth', key: keys.publicKey.export({ format: 'jwk' }).x, sig: crypto.sign(null, Buffer.from(`tribecode-relay:${name}:n`), keys.privateKey).toString('base64url'), farm: says });
    st = await status(name); ok(w.sent[0].t === 'ready' && st.online && st.cloud === false && !t.kept.has('cloud'), `a host that only says it (${says}) is an ordinary one`);
  }
  away = true; await online('sleepy', TOKEN);
  ok(at('sleepy').closed === 1013 && !(await status('sleepy')).online && !at('sleepy').kept.has('key'), 'no answer from the farm: the relay hangs up instead of taking it for an ordinary tribe');
  away = false; for (let i = 0; i < 100 && !(await status('sleepy')).online; i++) await new Promise(r => setTimeout(r, 50));
  ok((await status('sleepy')).cloud === true, 'and the host dials again');
  // the same key, from somewhere else: the name stays with TribeCode Cloud, and with the farm's own connection
  const dial = async (name, keys, farm) => {
    const t = at(name), nonce = crypto.randomUUID(); let mine = { role: 'host', nonce, name }; const w = { readyState: 1, sent: [], send: m => w.sent.push(JSON.parse(m)), close: code => { w.code = code; w.readyState = 3; t.socks.delete(w); }, serializeAttachment: a => { mine = a; }, deserializeAttachment: () => mine }; t.socks.add(w);
    await t.it.auth(w, mine, { t: 'auth', key: keys.publicKey, sig: crypto.sign(null, Buffer.from(`tribecode-relay:${name}:${nonce}`), keys.privateKey).toString('base64url'), ...(farm ? { farm: farm === true ? true : crypto.createHmac('sha256', farm).update(`tribecode-farm:${name}:${nonce}`).digest('base64url') } : {}) });
    return w;
  };
  const kept = links[0].keys(), stays = at('lantern').it.host();
  for (const [farm, why] of [[false, 'says nothing'], [true, 'only says it'], ['another token', 'proves it with another token']]) { const w = await dial('lantern', kept, farm); ok(w.code === 4003 && !w.sent.length && at('lantern').it.host() === stays, `a cloud tribe's key opens nothing for a host that ${why}`); }
  ok((await status('lantern')).cloud === true && links[0].status().online, 'the tribe stays online all the while');
  let w = await dial('lantern', kept, TOKEN); ok(w.sent[0].t === 'ready' && at('lantern').it.host() === w, 'TribeCode Cloud itself comes back with it');
  w = await dial('home', links[1].keys(), false); ok(w.sent[0].t === 'ready' && at('home').it.host() === w, 'and a tribe on somebody’s computer moves with its key, as before');
  at('lantern').env.FARM_OFF = '1'; ok(!(await at('lantern').it.isCloud('lantern')), 'a relay with no farm has no cloud tribes');
  for (const l of links) l.stop(); srv.close(); srv.closeAllConnections();
  log(`farm_hold_test: OK (${n} checks)`); fs.rmSync(dir, { recursive: true, force: true });
})().catch(e => { log(e); process.exit(1); });
