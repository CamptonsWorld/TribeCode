// The permanent link through the TribeCode relay (docs/ONE-LINK-TRIBE.md wave 2: relay/src/index.js, server/relaylink.js),
// end to end on this computer: the relay runs in `wrangler dev`, the tribe server dials out to it, and a friend reaches the
// tribe only through the relay: the page and its bundles, the API (never taken for a local request), joining with an
// invite, the live socket (a chat message arrives), a second tribe can't take the name, and with the host gone the
// relay answers "asleep" instead of hanging.
// Needs wrangler: `cd relay && npm install` (or WRANGLER=/path/to/wrangler). Skips without it.
// Usage: node app/test/relay_live_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), zlib = require('node:zlib');
const ROOT = path.resolve(__dirname, '..', '..');
const WR = process.env.WRANGLER || path.join(ROOT, 'relay', 'node_modules', '.bin', 'wrangler');
if (!fs.existsSync(WR)) { console.log('relay_live_test: skipped (no wrangler; run npm install in relay/)'); process.exit(0); }
const { connect } = require(ROOT + '/server/relaylink.js');
const RP = 8700 + Math.floor(Math.random() * 90), TP = 7720 + Math.floor(Math.random() * 40), R = `http://127.0.0.1:${RP}`, T = `http://127.0.0.1:${TP}`;
const NAME = 'campfire';
const wait = ms => new Promise(r => setTimeout(r, ms));
// through the relay: the tribe's name goes in a header in dev (in production it is the host name)
const via = (p, { method = 'GET', body, headers = {}, name = NAME } = {}) => new Promise((resolve, reject) => {
  const data = body === undefined ? null : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  const req = http.request(R + p, { method, headers: { 'x-relay-tribe': name, ...(data ? { 'content-type': 'application/json', 'content-length': data.length } : {}), ...headers } }, res => {
    const parts = []; res.on('data', d => parts.push(d)); res.on('end', () => { let raw = Buffer.concat(parts); if (/gzip/.test(res.headers['content-encoding'] || '')) raw = zlib.gunzipSync(raw); const t = raw.toString(); let j = null; try { j = JSON.parse(t); } catch {} resolve({ s: res.statusCode, h: res.headers, t, j }); });
  });
  req.on('error', reject); req.end(data || undefined);
});
const direct = async (p, m = 'GET', body, token) => { const r = await fetch(T + '/api' + p, { method: m, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, t }; };

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-'));
  const wr = spawn(WR, ['dev', '--port', String(RP), '--ip', '127.0.0.1', '--var', 'DEV:1', '--enable-containers=false', '--var', 'FARM_OFF:1', '--persist-to', path.join(dir, 'wr')], { cwd: path.join(ROOT, 'relay'), env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, stdio: 'ignore' });
  let srv = null;
  try {
    for (let i = 0; i < 200; i++) { try { if ((await fetch(R + '/health')).ok) break; } catch {} await wait(200); }
    srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(TP), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_RELAY_DEV: R }, stdio: 'ignore' });
    for (let i = 0; i < 120; i++) { try { await fetch(T + '/api/health'); break; } catch { await wait(150); } }
    const host = (await direct('/bootstrap', 'POST', { name: 'Camp' })).j.token; assert.ok(host, 'the host');

    // not online yet: the relay says the tribe is asleep, for pages and for the API
    let r = await via('/', { headers: { accept: 'text/html' } }); assert.equal(r.s, 503); assert.match(r.t, /off or asleep/);
    r = await via('/api/health'); assert.equal(r.s, 503); assert.equal(r.j.offline, true);

    // a friend can't turn it on; the host can
    r = await direct('/share/relay', 'POST', { name: NAME }); assert.equal(r.s, 401);
    r = await direct('/share/relay', 'POST', { name: 'Not a name!' }, host); assert.equal(r.s, 400, r.t);
    r = await direct('/share/relay', 'POST', { name: NAME }, host); assert.equal(r.s, 200, r.t); assert.equal(r.j.on, true);
    for (let i = 0; i < 100 && !(await direct('/share/relay', 'GET', null, host)).j.online; i++) await wait(150);
    r = await direct('/share/relay', 'GET', null, host); assert.equal(r.j.online, true, 'online: ' + r.t); assert.equal(r.j.url, `https://${NAME}.tribecode.org`);
    assert.equal((await via('/_relay/status')).j.online, true);

    // the page and its bundles, through the relay
    r = await via('/'); assert.equal(r.s, 200); assert.match(r.t, /shell-\d+\.[0-9a-f]{12}\.js/, 'the bundled page');
    const bundle = /src="(shell-\d+\.[0-9a-f]{12}\.js)"/.exec(r.t)[1];
    r = await via('/' + bundle); assert.equal(r.s, 200); assert.ok(r.t.length > 100000, 'a whole bundle streams through: ' + r.t.length);
    // a relayed request is never the host's own
    r = await via('/api/health'); assert.equal(r.s, 200); assert.equal(r.j.pid, undefined, 'not local'); assert.equal(r.j.user, undefined);
    r = await via('/api/bootstrap', { method: 'POST', body: { name: 'Mallory' } }); assert.notEqual(r.s, 200, 'no bootstrap through the relay');
    // the tribe's public address is the relay's now: invite links use it
    r = await direct('/invites', 'POST', {}, host); const code = r.j.invite.code;
    // a friend joins through the relay and talks live
    r = await via('/api/join', { method: 'POST', body: { code, name: 'Jen' } }); assert.equal(r.s, 200, r.t); const jen = r.j.token;
    r = await via('/api/me', { headers: { authorization: 'Bearer ' + jen } }); assert.equal(r.s, 200, r.t);
    const got = [];
    const sock = connect(`ws://127.0.0.1:${RP}/ws?token=${encodeURIComponent(jen)}`, { 'x-relay-tribe': NAME });
    sock.on('message', m => { try { got.push(JSON.parse(m)); } catch {} });
    for (let i = 0; i < 100 && !got.some(m => m.type === 'hello'); i++) await wait(100);
    assert.ok(got.some(m => m.type === 'hello'), 'the live socket opens through the relay: ' + JSON.stringify(got).slice(0, 200));
    r = await direct('/chat/general/send', 'POST', { text: 'hello through the relay' }, host); assert.equal(r.s, 200, r.t);
    for (let i = 0; i < 100 && !JSON.stringify(got).includes('hello through the relay'); i++) await wait(100);
    assert.ok(JSON.stringify(got).includes('hello through the relay'), 'a chat message arrives live');
    sock.close();

    // a file as big as the app allows (8 MB, a third more once it is base64) goes through; much more is refused
    r = await via('/api/chat/general/file', { method: 'POST', body: { data: Buffer.alloc(8 << 20, 7).toString('base64'), name: 'big.bin', mime: 'application/octet-stream' }, headers: { authorization: 'Bearer ' + jen } });
    assert.equal(r.s, 200, 'an 8 MB file: ' + r.s + ' ' + r.t.slice(0, 200));
    // (only the size is sent: a relay that hangs up halfway through the bytes would break the test's own socket)
    r = await new Promise((resolve, reject) => { const q = http.request(R + '/api/chat/general/file', { method: 'POST', headers: { 'x-relay-tribe': NAME, authorization: 'Bearer ' + jen, 'content-length': 13 << 20 } }, x => { resolve({ s: x.statusCode }); q.destroy(); }); q.on('error', reject); q.flushHeaders(); }); assert.equal(r.s, 413);

    // another tribe can't take the name
    const other = require(ROOT + '/server/relaylink.js')({ store: { readJSON: () => null, writeJSON: () => {} }, port: TP, relay: 'tribecode.org', dev: R });
    other.start(NAME);
    for (let i = 0; i < 100 && !other.status().error; i++) await wait(100);
    assert.match(other.status().error, /another tribe/); assert.equal(other.status().on, false);
    assert.equal((await via('/_relay/status')).j.online, true, 'the real host is still the host');

    // the host turns it off: the relay answers at once that the tribe is asleep
    r = await direct('/share/relay', 'DELETE', null, host); assert.equal(r.s, 200); assert.equal(r.j.on, false);
    for (let i = 0; i < 50 && (await via('/_relay/status')).j.online; i++) await wait(100);
    r = await via('/api/health'); assert.equal(r.s, 503);
    // "Share beyond my Wi-Fi" tries the relay first: the permanent link, nothing installed
    r = await direct('/share/public', 'POST', {}, host); assert.equal(r.s, 200, r.t); assert.equal(r.j.provider, 'relay', r.t); assert.equal(r.j.url, `https://${NAME}.tribecode.org`);
    r = await direct('/share/public', 'GET', null, host); assert.equal(r.j.provider, 'relay');
    r = await direct('/share/public', 'DELETE', null, host); assert.equal(r.s, 200, r.t);
    for (let i = 0; i < 50 && (await via('/_relay/status')).j.online; i++) await wait(100);
    assert.equal((await via('/_relay/status')).j.online, false, 'off again');
    // and back on after a restart: the same key keeps the name
    srv.kill(); await new Promise(res => srv.once('exit', res));
    r = null;
    srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(TP), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_RELAY_DEV: R }, stdio: 'ignore' });
    for (let i = 0; i < 120; i++) { try { await fetch(T + '/api/health'); break; } catch { await wait(150); } }
    r = await direct('/share/relay', 'POST', { name: NAME }, host); assert.equal(r.s, 200, r.t);
    for (let i = 0; i < 100 && !(await via('/_relay/status')).j.online; i++) await wait(150);
    r = await via('/api/health'); assert.equal(r.s, 200, 'back after a restart, same name');
    // an always-on cloud server: TRIBE_RELAY_NAME starts the link at boot, and TRIBE_RELAY_KEY keeps the name after a wiped disk
    process.env.TRIBE_RELAY_KEY = require('node:crypto').generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64');
    process.env.TRIBE_RELAY_NAME = 'always-on';
    const blank = () => ({ readJSON: () => null, writeJSON: () => {} });
    const lk = path.join(ROOT, 'server/relaylink.js');
    let cloud = require(lk)({ store: blank(), port: TP, dev: R });
    assert.equal(await cloud.whenOnline(8000) || (await wait(300), cloud.status().online), true, 'started by itself: ' + JSON.stringify(cloud.status()));
    cloud.stop();
    cloud = require(lk)({ store: blank(), port: TP, dev: R });   // the disk was wiped: no relay.json, same key from the environment
    for (let i = 0; i < 80 && !cloud.status().online; i++) await wait(100);
    assert.equal(cloud.status().online, true, 'the same name after a wipe: ' + JSON.stringify(cloud.status()));
    assert.equal((await via('/api/health', { name: 'always-on' })).s, 200);
    cloud.stop(); delete process.env.TRIBE_RELAY_NAME; delete process.env.TRIBE_RELAY_KEY;
    console.log('relay_live_test: passed');
  } finally { if (srv) srv.kill(); wr.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
