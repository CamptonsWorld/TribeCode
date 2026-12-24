#!/usr/bin/env node
// TribeCode Cloud without a rented server (docs/CLOUD-TRIBES.md): the farm keeps tribe folders in a store while it sleeps.
// Against a fake store on this computer: a tribe wakes, is saved when it goes to sleep, its folder is wiped (as a
// container's disk is), and the next wake brings it back from the store with its data. Also: farm.json survives a wipe,
// a full farm makes room by putting the quietest tribe to sleep, open tabs or not, but never one people are using, and
// not for a tab that only reconnects; and a store that can't be read stops the farm instead of starting empty.
// A save that fails (docs/SCAN-FIXES.md section 4): it is tried again, the farm says it can't stop yet, nobody is put to
// sleep for nothing, the people in the tribe hear of it, and the work is in the store once it is back. An archive too big
// for one request goes in parts. A missing or half saved copy never becomes an empty tribe.
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), crypto = require('node:crypto'), { spawn, execFileSync } = require('node:child_process');
const ROOT = path.join(__dirname, '..', '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'farm-store-'));
const objects = new Map();
let failGets = false, failPuts = 0, calls = [];   // failPuts: how many writes to refuse from here on
const uploads = new Map(), LIMIT = 100 * 1048576;   // as Cloudflare does with a request out of a container
const store = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://store'), key = u.pathname.slice(1), id = u.searchParams.get('upload');
  const answer = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(o ? JSON.stringify(o) : undefined); };
  if (key.startsWith('points/')) { req.resume(); return req.method === 'GET' ? answer(200, { points: [] }) : answer(404); }   // restore points: farm_points_test.js
  if (req.method === 'PUT' || req.method === 'POST') {
    const chunks = []; req.on('data', d => chunks.push(d)); req.on('end', () => {
      const body = Buffer.concat(chunks); calls.push(`${req.method} ${key}${id ? ' part ' + (u.searchParams.get('part') || 'end') : ''}`);
      if (failPuts > 0) { failPuts--; return answer(500); }
      if (body.length > LIMIT) return answer(413);
      if (u.searchParams.has('parts')) { const n = 'u' + uploads.size; uploads.set(n, new Map()); return answer(200, { upload: n }); }
      if (id && req.method === 'PUT') { const n = Number(u.searchParams.get('part')); uploads.get(id).set(n, body); return answer(200, { partNumber: n, etag: 'e' + n }); }
      if (id) { const up = uploads.get(id); objects.set(key, Buffer.concat(JSON.parse(body).map(p => { if (p.etag !== 'e' + p.partNumber) throw new Error('wrong part'); return up.get(p.partNumber); }))); return answer(204); }
      objects.set(key, body); answer(204);
    });
    return;
  }
  if (failGets) { res.writeHead(500); return res.end('down'); }
  const o = objects.get(key); if (!o) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'application/gzip' }); res.end(o);
});
let failed = 0;
const ok = (cond, what) => { console.log((cond ? '  ok   ' : '  FAIL ') + what); if (!cond) failed++; };

store.listen(0, '127.0.0.1', async () => {
  const STORE = `http://127.0.0.1:${store.address().port}`;
  Object.assign(process.env, { FARM_DIR: dir, FARM_STORE: STORE, TRIBE_RELAY_DEV: 'http://127.0.0.1:9', FARM_MAX_AWAKE: '2', FARM_QUIET_MS: '5000', FARM_TELL_MS: '1', TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', HOME: dir, USERPROFILE: dir, FARM_PORT_BASE: String(20000 + Math.floor(Math.random() * 12000)) });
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

    // its program is stopped from outside while it wakes (out of memory, for one)
    const t0 = Date.now(), waking = full('echo'); for (let i = 0; i < 200 && !(farm.running.get('echo') || {}).child; i++) await new Promise(r => setTimeout(r, 10));
    farm.running.get('echo').child.kill('SIGKILL');
    ok(/could not start/.test(await waking) && Date.now() - t0 < 10_000, 'whoever waits hears it at once, not after a minute and a half');
    ok(await full('echo') === '', 'and the next visit wakes it');
    await farm.flush();

    // farm.json and the relay keys: saved, wiped, restored by a new farm process
    fs.writeFileSync(path.join(dir, 'farm.json'), JSON.stringify({ tribes: { campfire: { title: 'Campfire', created: new Date().toISOString(), code: 'x' } } }));
    fs.writeFileSync(path.join(dir, 'keys', 'campfire.json'), '{"name":"campfire"}');
    await farm.flush();
    ok(objects.has('farm.tar.gz'), 'flush saves farm.json and the keys');
    fs.rmSync(path.join(dir, 'farm.json')); fs.rmSync(path.join(dir, 'keys'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'keys'));
    ok(await farm.restore('farm.tar.gz', dir), 'the farm archive restores');
    ok(JSON.parse(fs.readFileSync(path.join(dir, 'farm.json'), 'utf8')).tribes.campfire && fs.existsSync(path.join(dir, 'keys', 'campfire.json')), 'with the tribe list and its key');

    // ---- a save that fails (docs/SCAN-FIXES.md section 4) ----
    const inStore = name => { const t = path.join(dir, 'look-' + crypto.randomBytes(3).toString('hex')); fs.mkdirSync(t); fs.writeFileSync(t + '.tgz', objects.get(`tribes/${name}.tar.gz`)); execFileSync('tar', ['-xzf', t + '.tgz', '-C', t]); return path.join(t, name); };
    const api = async (at, p, o, token) => (await fetch(`http://127.0.0.1:${at}/api${p}`, { method: o ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: o ? JSON.stringify(o) : undefined })).json();
    farm.reg().tribes.lantern = { title: 'Lantern', created: new Date().toISOString(), code: 'lamp' }; fs.mkdirSync(path.join(dir, 'tribes', 'lantern'), { recursive: true });
    let at = await farm.wake('lantern');
    const camp = (await api(at, '/bootstrap', { name: 'Camp', tribe: 'Lantern', setupCode: 'lamp' })).token, note = path.join(dir, 'tribes', 'lantern', 'NOTE.md');
    fs.writeFileSync(note, 'one'); failPuts = 1; calls = [];
    ok(await farm.save('lantern') === true && calls.length === 2 && !farm.unsaved.size, 'one refused write is tried again at once');
    ok((await api(at, '/tribe/folder', null, camp)).unsavedSince === 0, 'and nobody is bothered with it');
    fs.writeFileSync(note, 'two'); failPuts = Infinity;
    ok(await farm.save('lantern') === false && farm.unsaved.has('lantern'), 'a save that keeps failing says so');
    await farm.save('lantern');   // the next try, a minute later on the live farm
    ok((await api(at, '/tribe/folder', null, camp)).unsavedSince > 0, 'the people in the tribe hear that it can’t be saved');
    ok(await farm.flush() === false && farm.running.has('lantern'), 'the farm says it can’t stop yet, and nobody is put to sleep for nothing');
    ok(await farm.sleep('lantern') === false && fs.readFileSync(note, 'utf8') === 'two' && farm.unsaved.has('lantern'), 'a tribe that goes to sleep unsaved keeps its folder and stays on the list');
    ok(fs.readFileSync(path.join(inStore('lantern'), 'NOTE.md'), 'utf8') === 'one', 'the store still has the copy before it');
    at = await farm.wake('lantern'); for (let i = 0; i < 40 && !(await api(at, '/tribe/folder', null, camp)).unsavedSince; i++) await new Promise(r => setTimeout(r, 50));
    ok((await api(at, '/tribe/folder', null, camp)).unsavedSince > 0, 'and when it wakes, its people still hear it');
    failPuts = 0;
    ok(await farm.save('lantern') === true && !farm.unsaved.size, 'the store is back: saved');
    for (let i = 0; i < 40 && (await api(at, '/tribe/folder', null, camp)).unsavedSince; i++) await new Promise(r => setTimeout(r, 50));
    ok((await api(at, '/tribe/folder', null, camp)).unsavedSince === 0, 'and the notice goes away');
    ok(await farm.flush() === true && !farm.running.size && fs.readFileSync(path.join(inStore('lantern'), 'NOTE.md'), 'utf8') === 'two', 'now the farm may stop, and the newest work is in the store');

    // too big for one request
    const big = crypto.randomBytes(LIMIT + 1048576), sum = b => crypto.createHash('sha256').update(b).digest('hex');
    fs.writeFileSync(path.join(dir, 'tribes', 'lantern', 'film.mp4'), big); calls = [];
    ok(await farm.save('lantern') === true && calls.length === 9 && calls.at(-1) === 'POST tribes/lantern.tar.gz part end', 'a tribe over 100 MB is saved in parts: ' + calls.length + ' calls');
    fs.rmSync(path.join(dir, 'tribes', 'lantern'), { recursive: true, force: true });
    await farm.wake('lantern'); ok(sum(fs.readFileSync(path.join(dir, 'tribes', 'lantern', 'film.mp4'))) === sum(big), 'and comes back whole');
    fs.rmSync(path.join(dir, 'tribes', 'lantern', 'film.mp4')); await farm.sleep('lantern');

    // a saved copy that is missing, or arrives half
    const why = async name => { try { await farm.wake(name); return ''; } catch (e) { return e.message; } }, folder = name => fs.existsSync(path.join(dir, 'tribes', name));
    farm.reg().tribes.ghost = { title: 'Ghost', code: 'x' };
    ok(/can’t find this tribe’s saved copy/.test(await why('ghost')) && !folder('ghost') && !farm.running.has('ghost'), 'a tribe whose saved copy is gone is not opened as an empty one');
    farm.reg().tribes.half = { title: 'Half', code: 'x' }; const whole = objects.get('tribes/lantern.tar.gz'); objects.set('tribes/half.tar.gz', whole.subarray(0, whole.length >> 1));
    ok(/can’t open this tribe’s saved copy/.test(await why('half')) && !folder('half'), 'half a copy is never taken for the tribe’s folder');
    failGets = true; fs.rmSync(path.join(dir, 'tribes', 'lantern'), { recursive: true, force: true });
    ok(/can’t open this tribe’s saved copy/.test(await why('lantern')) && !folder('lantern'), 'a store that does not answer: wait, not an empty tribe');
    failGets = false; ok(await why('lantern') === '' && fs.readFileSync(note, 'utf8') === 'two', 'and it opens when the store answers');
    await farm.flush();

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
