#!/usr/bin/env node
// Where TribeCode Cloud keeps its tribes, for real (docs/SCAN-FIXES.md section 4): server/farm.js saves through the relay's
// FarmStore into R2, all on this computer with `wrangler dev`. A small tribe goes in one request and a big one in parts;
// after the farm's disk is wiped both come back as they were; an upload that stops half way leaves the old copy alone.
// Needs wrangler (cd relay && npm install, or WRANGLER=...). Skips without it.
// Usage: node app/test/farm_r2_live_test.js
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto'), { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..');
const WR = process.env.WRANGLER || path.join(ROOT, 'relay', 'node_modules', '.bin', 'wrangler');
if (!fs.existsSync(WR)) { console.log('farm_r2_live_test: skipped (no wrangler; run npm install in relay/)'); process.exit(0); }
const wait = ms => new Promise(r => setTimeout(r, ms)), P = 8700 + Math.floor(Math.random() * 90), STORE = `http://127.0.0.1:${P}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'farm-r2-'));
// FarmStore can only be reached from inside Cloudflare, so a tiny Worker of the test's own stands in for the container's way in
fs.writeFileSync(path.join(dir, 'door.mjs'), 'export default { fetch: (req, env) => env.STORE.fetch(req) };\n');
fs.writeFileSync(path.join(dir, 'wrangler.toml'), 'name = "store-door"\nmain = "door.mjs"\ncompatibility_date = "2026-11-01"\n[[services]]\nbinding = "STORE"\nservice = "tribecode-relay"\nentrypoint = "FarmStore"\n');
// the relay with its own settings, minus the container (that needs Docker)
const own = fs.readFileSync(path.join(ROOT, 'relay', 'wrangler.toml'), 'utf8').replace('main = "src/index.js"', `main = ${JSON.stringify(path.join(ROOT, 'relay', 'src', 'index.js'))}`);
fs.mkdirSync(path.join(dir, 'relay')); fs.writeFileSync(path.join(dir, 'relay', 'wrangler.toml'), own + '\n[dev]\nenable_containers = false\n');
let out = '';
const wr = spawn(WR, ['dev', '-c', path.join(dir, 'wrangler.toml'), '-c', path.join(dir, 'relay', 'wrangler.toml'), '--port', String(P), '--ip', '127.0.0.1', '--enable-containers=false', '--persist-to', path.join(dir, 'wr')],
  { cwd: dir, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' }, stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32' });
for (const s of [wr.stdout, wr.stderr]) s.on('data', d => { out = (out + d).slice(-4000); });
const stop = () => { try { process.kill(process.platform === 'win32' ? wr.pid : -wr.pid, 'SIGTERM'); } catch {} };

(async () => {
  try {
    let up = 0; for (let i = 0; i < 150 && up !== 404; i++) { up = await fetch(STORE + '/tribes/nobody.tar.gz').then(r => r.status, () => 0); if (up !== 404) await wait(200); }
    assert.equal(up, 404, 'the store answers: a tribe that was never saved is not there');
    Object.assign(process.env, { FARM_DIR: path.join(dir, 'data'), FARM_STORE: STORE, TRIBE_RELAY: 'off' });
    const farm = require(path.join(ROOT, 'server', 'farm.js')), at = name => path.join(dir, 'data', 'tribes', name), sum = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
    const back = async name => { fs.rmSync(path.join(dir, 'data', 'tribes'), { recursive: true, force: true }); assert.equal(await farm.restore(`tribes/${name}.tar.gz`, path.join(dir, 'data', 'tribes')), true); };

    fs.mkdirSync(at('small')); fs.writeFileSync(path.join(at('small'), 'NOTE.md'), 'hi');
    assert.equal(await farm.save('small'), true); await back('small'); assert.equal(fs.readFileSync(path.join(at('small'), 'NOTE.md'), 'utf8'), 'hi');
    console.log('ok  a small tribe: saved, wiped, back');

    fs.mkdirSync(at('big')); fs.writeFileSync(path.join(at('big'), 'film.mp4'), crypto.randomBytes(101 * 1048576)); const was = sum(path.join(at('big'), 'film.mp4'));
    assert.equal(await farm.save('big'), true, out); await back('big'); assert.equal(sum(path.join(at('big'), 'film.mp4')), was);
    console.log('ok  one over 100 MB: saved in parts, wiped, back byte for byte');

    const key = `${STORE}/tribes/small.tar.gz`, before = await (await fetch(key)).arrayBuffer(), id = (await (await fetch(key + '?parts', { method: 'POST' })).json()).upload;
    assert.equal((await fetch(`${key}?upload=${encodeURIComponent(id)}&part=1`, { method: 'PUT', body: Buffer.alloc(6 * 1048576) })).status, 200);
    assert.deepEqual(Buffer.from(await (await fetch(key)).arrayBuffer()), Buffer.from(before));
    assert.equal((await fetch(STORE + '/secrets.txt', { method: 'PUT', body: 'x' })).status, 404); assert.equal((await fetch(key, { method: 'DELETE' })).status, 405);
    console.log('ok  an upload that stops half way changes nothing, and only tribe archives have a place there');
    const pts = STORE + '/points/big/', made = (await (await fetch(pts, { method: 'POST' })).json()).points; assert.equal(made.length, 1); assert.equal((await (await fetch(pts, { method: 'POST' })).json()).points.length, 1);
    fs.writeFileSync(path.join(at('big'), 'film.mp4'), 'cut'); assert.equal(await farm.save('big'), true);
    assert.equal(await farm.restore(`points/big/${made[0].at}.tar.gz`, path.join(dir, 'then')), true); assert.equal(sum(path.join(dir, 'then', 'big', 'film.mp4')), was);
    console.log('ok  a restore point of the big one is copied inside the store, once, and opens byte for byte after the tribe changed');
    console.log('farm_r2_live_test: passed');
  } catch (e) { console.log(e, out.slice(-1500)); process.exitCode = 1; }
  stop(); await wait(300); fs.rmSync(dir, { recursive: true, force: true }); process.exit();
})();
