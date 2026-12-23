#!/usr/bin/env node
// TribeCode Cloud without a rented server (docs/CLOUD-TRIBES.md): the farm keeps tribe folders in a store while it sleeps.
// Against a fake store on this computer: a tribe wakes, is saved when it goes to sleep, its folder is wiped (as a
// container's disk is), and the next wake brings it back from the store with its data. Also: farm.json survives a wipe,
// a full farm makes room by putting the quietest tribe to sleep, open tabs or not, but never one people are using, and
// not for a tab that only reconnects; and a store that can't be read stops the farm instead of starting empty.
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), { spawn } = require('node:child_process');
const ROOT = path.join(__dirname, '..', '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'farm-store-'));
const objects = new Map();
let failGets = false;
const store = http.createServer((req, res) => {
  const key = req.url.slice(1);
  if (req.method === 'PUT') { const parts = []; req.on('data', d => parts.push(d)); req.on('end', () => { objects.set(key, Buffer.concat(parts)); res.writeHead(204); res.end(); }); return; }
  if (failGets) { res.writeHead(500); return res.end('down'); }
  const o = objects.get(key); if (!o) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'application/gzip' }); res.end(o);
});
let failed = 0;
const ok = (cond, what) => { console.log((cond ? '  ok   ' : '  FAIL ') + what); if (!cond) failed++; };

store.listen(0, '127.0.0.1', async () => {
  const STORE = `http://127.0.0.1:${store.address().port}`;
  Object.assign(process.env, { FARM_DIR: dir, FARM_STORE: STORE, TRIBE_RELAY_DEV: 'http://127.0.0.1:9', FARM_MAX_AWAKE: '2', FARM_QUIET_MS: '5000', TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', HOME: dir, USERPROFILE: dir, FARM_PORT_BASE: String(20000 + Math.floor(Math.random() * 20000)) });
  const farm = require(path.join(ROOT, 'server', 'farm.js'));
  const tribeDir = path.join(dir, 'tribes', 'campfire');
  try {
    const port = await farm.wake('campfire');
    const health = await fetch(`http://127.0.0.1:${port}/api/health`);
    ok(health.ok, 'a tribe wakes');
    fs.writeFileSync(path.join(tribeDir, 'NOTE.md'), 'kept across sleeps');
    await farm.sleep('campfire');
    ok(objects.has('tribes/campfire.tar.gz'), 'going to sleep saves the tribe to the store');
    fs.rmSync(tribeDir, { recursive: true, force: true });   // the container's disk is wiped
    ok(!fs.existsSync(tribeDir), 'its folder is gone from the disk');
    const port2 = await farm.wake('campfire');
    ok(fs.existsSync(path.join(tribeDir, 'NOTE.md')) && fs.readFileSync(path.join(tribeDir, 'NOTE.md'), 'utf8') === 'kept across sleeps', 'waking brings the folder back from the store');
    ok((await fetch(`http://127.0.0.1:${port2}/api/health`)).ok, 'and the restored tribe runs');
    await farm.flush();
    ok(!farm.running.size, 'flush puts every tribe to sleep');

    // full (two at once here): who makes room
    const use = (name, idle, quiet) => farm.links.set(name, { idleFor: () => idle, quietFor: () => quiet });
    const full = async (name, tab) => { try { await farm.wake(name, tab); return ''; } catch (e) { return e.message; } };
    await Promise.all([farm.wake('alpha'), farm.wake('bravo')]);
    use('alpha', 0, 1000); use('bravo', 0, 2000);   // both open, both in use
    ok(/full/.test(await full('charlie')) && farm.running.has('alpha') && farm.running.has('bravo'), 'full and everyone is busy: the next one waits, nobody is cut off');
    use('bravo', 0, 60_000);   // still open in a tab, but nobody has done anything for a while
    ok(/full/.test(await full('charlie', true)) && farm.running.has('bravo'), 'a tab that only reconnects makes nobody sleep');
    ok(await full('charlie') === '' && farm.running.has('alpha') && !farm.running.has('bravo') && farm.running.has('charlie'), 'a person gets in: the tribe with only a still tab sleeps');
    use('charlie', 120_000, 120_000); use('alpha', 0, 500_000);
    ok(await full('delta') === '' && farm.running.has('alpha') && !farm.running.has('charlie'), 'a tribe nobody has open goes first');
    farm.links.clear(); await farm.flush();

    // farm.json and the relay keys: saved, wiped, restored by a new farm process
    fs.writeFileSync(path.join(dir, 'farm.json'), JSON.stringify({ tribes: { campfire: { title: 'Campfire', created: new Date().toISOString(), code: 'x' } } }));
    fs.writeFileSync(path.join(dir, 'keys', 'campfire.json'), '{"name":"campfire"}');
    await farm.flush();
    ok(objects.has('farm.tar.gz'), 'flush saves farm.json and the keys');
    fs.rmSync(path.join(dir, 'farm.json')); fs.rmSync(path.join(dir, 'keys'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'keys'));
    ok(await farm.restore('farm.tar.gz', dir), 'the farm archive restores');
    ok(JSON.parse(fs.readFileSync(path.join(dir, 'farm.json'), 'utf8')).tribes.campfire && fs.existsSync(path.join(dir, 'keys', 'campfire.json')), 'with the tribe list and its key');

    // a store that can't be read: the farm process refuses to start rather than overwrite the store with nothing
    failGets = true;
    const code = await new Promise(resolve => { const p = spawn(process.execPath, [path.join(ROOT, 'server', 'farm.js')], { env: { ...process.env, FARM_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'farm-store-b-')) }, stdio: 'ignore' }); const t = setTimeout(() => { p.kill(); resolve('still running'); }, 15000); p.on('exit', c => { clearTimeout(t); resolve(c); }); });
    ok(code === 1, 'a farm that can’t read its store stops (exit 1) instead of starting empty');
  } catch (e) { console.log('  FAIL ' + (e && e.stack || e)); failed++; }
  try { await farm.flush(); } catch {}
  store.close();
  console.log(failed ? `farm_store_test: ${failed} failed` : 'farm_store_test: all passed');
  process.exit(failed ? 1 : 0);
});
