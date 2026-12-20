// A tribe made for an idea shares its progress through the relay (docs/TRIBE-ORIGIN.md wave 3: server/relaylink.js,
// relay/src/index.js), end to end on this computer with the relay in `wrangler dev`:
//  1 a tribe bootstrapped from a World of Ideas idea, linked to the relay, has its counts at /_relay/progress (CORS open,
//    counts only), and they follow a new task;
//  2 the host turns it off: the relay answers 404 at once; on again: back;
//  3 with the tribe's server gone the relay still answers (an idea page never wakes a tribe);
//  4 the relay keeps only its own fields from a host: whole numbers, times and an https link, nothing else;
//  5 a tribe that never shared any: 404.
// Needs wrangler: `cd relay && npm install` (or WRANGLER=/path/to/wrangler). Skips without it.
// Usage: node app/test/tribe_progress_relay_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const ROOT = path.resolve(__dirname, '..', '..');
const WR = process.env.WRANGLER || path.join(ROOT, 'relay', 'node_modules', '.bin', 'wrangler');
if (!fs.existsSync(WR)) { console.log('tribe_progress_relay_test: skipped (no wrangler; run npm install in relay/)'); process.exit(0); }
const RP = 8800 + Math.floor(Math.random() * 90), TP = 7780 + Math.floor(Math.random() * 40), R = `http://127.0.0.1:${RP}`, T = `http://127.0.0.1:${TP}`;
const NAME = 'tool-library', IDEA = 'https://worldofideas.earth/i/4c78f7e6-98f1-db51-1416-01497e283d33';
const wait = ms => new Promise(r => setTimeout(r, ms));
const via = async (p, name = NAME) => { const r = await fetch(R + p, { headers: { 'x-relay-tribe': name } }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, h: r.headers, j, t }; };
const direct = async (p, m = 'GET', body, token) => { const r = await fetch(T + '/api' + p, { method: m, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, t }; };
const until = async (fn, ms = 15000) => { for (let t = 0; t < ms; t += 200) { const v = await fn(); if (v) return v; await wait(200); } return fn(); };

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'progress-'));
  const wr = spawn(WR, ['dev', '--port', String(RP), '--ip', '127.0.0.1', '--var', 'DEV:1', '--enable-containers=false', '--var', 'FARM_OFF:1', '--persist-to', path.join(dir, 'wr')], { cwd: path.join(ROOT, 'relay'), env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, stdio: 'ignore' });
  let srv = null, fake = null, link = null;
  try {
    for (let i = 0; i < 200; i++) { try { if ((await fetch(R + '/health')).ok) break; } catch {} await wait(200); }
    srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(TP), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_RELAY_DEV: R, TRIBE_PUB_MS: '1000' }, stdio: 'ignore' });
    for (let i = 0; i < 120; i++) { try { await fetch(T + '/api/health'); break; } catch { await wait(150); } }
    const host = (await direct('/bootstrap', 'POST', { name: 'Maya', tribe: 'Tool library', about: 'Borrow a drill instead of buying one.', source: IDEA })).j.token; assert.ok(host, 'the host');
    // 5 first: nothing shared yet
    let r = await via('/_relay/progress'); assert.equal(r.s, 404); assert.equal(r.h.get('access-control-allow-origin'), '*');

    // 1
    r = await direct('/share/relay', 'POST', { name: NAME }, host); assert.equal(r.s, 200, r.t);
    r = await until(async () => { const x = await via('/_relay/progress'); return x.s === 200 && x; });
    assert.ok(r, 'the counts reach the relay');
    assert.equal(r.h.get('access-control-allow-origin'), '*', 'any site may read it');
    assert.match(r.h.get('cache-control') || '', /max-age=60/);
    assert.equal(r.j.name, NAME); assert.equal(r.j.people, 1); assert.equal(r.j.agents, 0); assert.equal(r.j.open, 0); assert.equal(r.j.source, IDEA);
    assert.deepEqual(Object.keys(r.j).sort(), ['active', 'agents', 'at', 'done', 'name', 'open', 'people', 'source', 'started'], 'counts only: ' + r.t);
    assert.ok(!r.t.includes('Maya') && !r.t.includes('drill'), 'no names or words');
    assert.equal((await direct('/tasks', 'POST', { title: 'Sign-up page' }, host)).s, 200);
    r = await until(async () => { const x = await via('/_relay/progress'); return x.j && x.j.open === 1 && x; });
    assert.ok(r, 'a new task shows within a check');

    // 2
    assert.equal((await direct('/origin', 'POST', { public: false }, host)).s, 200);
    r = await until(async () => { const x = await via('/_relay/progress'); return x.s === 404 && x; }, 8000);
    assert.ok(r, 'turned off: the relay forgets it');
    assert.equal((await direct('/origin', 'POST', { public: true }, host)).s, 200);
    r = await until(async () => { const x = await via('/_relay/progress'); return x.s === 200 && x; }, 8000);
    assert.ok(r && r.j.open === 1, 'on again');

    // 3
    srv.kill(); await new Promise(res => srv.once('exit', res)); srv = null;
    await until(async () => !(await via('/_relay/status')).j.online, 8000);
    r = await via('/_relay/progress'); assert.equal(r.s, 200, 'still there while the tribe is off'); assert.equal(r.j.open, 1);
    assert.equal((await via('/api/health')).s, 503, 'and the tribe itself is asleep');

    // 4: a host that sends more than counts
    fake = http.createServer((q, s) => { s.writeHead(200, { 'content-type': 'application/json' }); s.end(JSON.stringify({ people: '7.9', agents: -3, done: 'lots', open: 1e12, active: 'yesterday', started: '2026-12-01T00:00:00Z', source: 'javascript:alert(1)', name: 'Mallory', secret: 'x'.repeat(5000) })); });
    await new Promise(res => fake.listen(0, '127.0.0.1', res));
    process.env.TRIBE_PUB_MS = '1000';
    link = require(ROOT + '/server/relaylink.js')({ store: { readJSON: () => null, writeJSON: () => {} }, port: fake.address().port, dev: R, env: false });
    link.start('sneaky');
    r = await until(async () => { const x = await via('/_relay/progress', 'sneaky'); return x.s === 200 && x; });
    assert.ok(r, 'the relay took it');
    assert.deepEqual({ ...r.j, at: 0 }, { name: 'sneaky', people: 7, agents: 0, done: 0, open: 1e6, active: '', started: '2026-12-01T00:00:00.000Z', source: '', at: 0 }, 'only its own fields, cleaned: ' + r.t);
    console.log('tribe_progress_relay_test: passed');
  } finally { if (link) link.stop(); if (fake) fake.close(); if (srv) srv.kill(); wr.kill(); }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
