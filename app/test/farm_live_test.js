// TribeCode Cloud (server/farm.js): one server hosts many tribes behind the relay, nobody's computer on. End to end on this
// computer with the relay in `wrangler dev`: the start page answers through the relay; "Start my tribe" makes a tribe and
// signs its maker in (a /m/<key>/ link) at https://<name>.tribecode.org; a taken name is refused; the tribe sleeps when
// quiet and wakes on the next visit with its data; a friend joins; a farm restart keeps every tribe; tribecode.org/t/<name>
// forwards to the tribe.
// Needs wrangler (cd relay && npm install, or WRANGLER=...). Skips without it.
// Usage: node app/test/farm_live_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), zlib = require('node:zlib');
const ROOT = path.resolve(__dirname, '..', '..');
const WR = process.env.WRANGLER || path.join(ROOT, 'relay', 'node_modules', '.bin', 'wrangler');
if (!fs.existsSync(WR)) { console.log('farm_live_test: skipped (no wrangler; run npm install in relay/)'); process.exit(0); }
const RP = 8600 + Math.floor(Math.random() * 90), R = `http://127.0.0.1:${RP}`;
const wait = ms => new Promise(r => setTimeout(r, ms));
const via = (name, p, { method = 'GET', body, headers = {} } = {}) => new Promise((resolve, reject) => {
  const data = body === undefined ? null : Buffer.from(JSON.stringify(body));
  const req = http.request(R + p, { method, headers: { ...(name ? { 'x-relay-tribe': name } : {}), ...(data ? { 'content-type': 'application/json', 'content-length': data.length } : {}), ...headers } }, res => {
    const parts = []; res.on('data', d => parts.push(d)); res.on('end', () => { let raw = Buffer.concat(parts); if (/gzip/.test(res.headers['content-encoding'] || '')) raw = zlib.gunzipSync(raw); const t = raw.toString(); let j = null; try { j = JSON.parse(t); } catch {} resolve({ s: res.statusCode, h: res.headers, t, j }); });
  });
  req.on('error', reject); req.end(data || undefined);
});

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'farm-'));
  const wr = spawn(WR, ['dev', '--port', String(RP), '--ip', '127.0.0.1', '--var', 'DEV:1', '--enable-containers=false', '--var', 'FARM_OFF:1', '--persist-to', path.join(dir, 'wr')], { cwd: path.join(ROOT, 'relay'), env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, stdio: 'ignore' });
  const env = { ...process.env, HOME: dir, FARM_DIR: path.join(dir, 'farm'), TRIBE_RELAY_DEV: R, FARM_IDLE_MS: '4000', FARM_PORT_BASE: String(9100 + Math.floor(Math.random() * 500)), TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1' };
  const startFarm = () => spawn(process.execPath, [path.join(ROOT, 'server/farm.js')], { env, stdio: process.env.FARM_LOG ? 'inherit' : 'ignore' });
  let farm = null;
  try {
    for (let i = 0; i < 200; i++) { try { if ((await fetch(R + '/health')).ok) break; } catch {} await wait(200); }
    farm = startFarm();
    for (let i = 0; i < 100 && !((await via('start', '/_relay/status')).j || {}).online; i++) await wait(150);
    let r = await via('start', '/'); assert.equal(r.s, 200, r.t.slice(0, 200)); assert.match(r.t, /Start a tribe/);
    r = await via('start', '/api/check?name=Campfire Crew'); assert.deepEqual(r.j, { name: 'campfire-crew', free: true });
    // the app asks from another address (cloudhome.js): the browser's preflight and the answer both carry CORS
    assert.equal(r.h['access-control-allow-origin'], '*', 'check answers any origin');
    r = await via('start', '/api/create', { method: 'OPTIONS', headers: { origin: 'https://tribecode.org', 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' } });
    assert.equal(r.s, 204, 'preflight'); assert.equal(r.h['access-control-allow-origin'], '*'); assert.match(r.h['access-control-allow-headers'] || '', /content-type/i);

    // Start my tribe: the maker lands in it, signed in
    r = await via('start', '/api/create', { method: 'POST', body: { tribe: 'Campfire Crew', name: 'Camp' } });
    assert.equal(r.s, 200, r.t); assert.equal(r.j.url, 'https://campfire-crew.tribecode.org'); assert.equal(r.h['access-control-allow-origin'], '*'); assert.equal(r.j.share, 'https://tribecode.org/t/campfire-crew');
    const key = /\/m\/([^/]+)\//.exec(r.j.signin)[1];
    r = await via('campfire-crew', `/m/${key}/`); assert.equal(r.s, 200, 'the sign-in link opens the app'); assert.match(r.t, /<html/i);
    r = await via('campfire-crew', '/api/device-link/redeem', { method: 'POST', body: { key } }); assert.equal(r.s, 200, r.t);
    const camp = r.j.token; assert.equal(r.j.member.role, 'host', 'the maker is the host'); assert.equal(r.j.tribe.name, 'Campfire Crew');
    r = await via('start', '/api/check?name=campfire-crew'); assert.equal(r.j.free, false);
    r = await via('start', '/api/create', { method: 'POST', body: { tribe: 'campfire crew', name: 'Mallory' } }); assert.equal(r.s, 409, 'a taken name is refused');
    r = await via('start', '/api/create', { method: 'POST', body: { tribe: 'www', name: 'X' } }); assert.equal(r.s, 400, 'a reserved name is refused');

    // the link the start page showed is live from the start: tribecode.org/t/<name> leads here, and a friend gets the join page
    r = await via('campfire-crew', '/?door=1'); assert.equal(r.s, 302, r.t); assert.match(r.h.location, /^\/join\/[A-Za-z0-9]+$/); assert.notEqual(r.h.location, '/join/closed');
    r = await via('campfire-crew', '/api/invites/' + r.h.location.slice(6)); assert.equal(r.s, 200, r.t); assert.equal(r.j.tribe, 'Campfire Crew');

    // a friend joins; the tribe is never local to its own server
    r = await via('campfire-crew', '/api/invites', { method: 'POST', body: {}, headers: { authorization: 'Bearer ' + camp } }); assert.equal(r.s, 200, r.t);
    r = await via('campfire-crew', '/api/join', { method: 'POST', body: { code: r.j.invite.code, name: 'Jen' } }); assert.equal(r.s, 200, r.t);
    r = await via('campfire-crew', '/api/chat/general/send', { method: 'POST', body: { text: 'hi from the cloud' }, headers: { authorization: 'Bearer ' + camp } }); assert.equal(r.s, 200, r.t);
    r = await via('campfire-crew', '/api/health'); assert.equal(r.j.pid, undefined, 'not local');

    // quiet: it sleeps; the next visit wakes it with everything still there
    r = await via('start', '/api/health'); assert.equal(r.j.awake, 1);
    for (let i = 0; i < 80 && (await via('start', '/api/health')).j.awake; i++) await wait(250);
    assert.equal((await via('start', '/api/health')).j.awake, 0, 'asleep after a quiet while');
    assert.equal((await via('campfire-crew', '/_relay/status')).j.online, true, 'still reachable while asleep');
    r = await via('campfire-crew', '/api/chat/general', { headers: { authorization: 'Bearer ' + camp } }); assert.equal(r.s, 200, 'woke on a visit: ' + r.t.slice(0, 200));
    assert.ok(r.t.includes('hi from the cloud'), 'its messages are still there');

    // a farm restart keeps every tribe
    farm.kill('SIGTERM'); await new Promise(res => farm.once('exit', res));
    farm = startFarm();
    for (let i = 0; i < 100 && !((await via('campfire-crew', '/_relay/status')).j || {}).online; i++) await wait(150);
    r = await via('campfire-crew', '/api/me', { headers: { authorization: 'Bearer ' + camp } }); assert.equal(r.s, 200, 'back after a farm restart: ' + r.t.slice(0, 200));

    // tribecode.org/t/<name> forwards to the tribe
    r = await via(null, '/t/campfire-crew', { headers: { host: 'tribecode.org' } });
    if (r.s === 302) assert.equal(r.h.location, 'https://campfire-crew.tribecode.org/?door=1');
    else console.log('  (wrangler dev kept its own host name; /t/<name> forwarding not checked here)');
    console.log('farm_live_test: passed');
  } finally { if (farm) farm.kill('SIGTERM'); wr.kill(); await wait(500); }
})().catch(e => { console.error(e); process.exit(1); });
