#!/usr/bin/env node
// A tribe that moves from a PC into TribeCode Cloud, with the PC linked to it (docs/CLOUD-TRIBES.md).
// On this computer, against a fake store: a session tribe is packed (scripts/cloud-move.js), the farm moves it in from
// import/, the host's Claude can read and write the project through /api/link/files (nobody else can), the PC's folder
// and the cloud's copy stay in step both ways (scripts/cloud-link.js, the PC wins a clash), and the old server
// (TRIBE_MOVED_TO) hands a signed-in member's key to the new address, which takes only a real member key.
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), { spawn, execFileSync } = require('node:child_process');
const ROOT = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cloud-link-'));
const farmDir = path.join(tmp, 'farm'), src = path.join(tmp, 'theater'), data = path.join(src, '.tribecode-session');
fs.mkdirSync(src, { recursive: true });
fs.writeFileSync(path.join(src, 'index.html'), '<h1>Theater</h1>');
fs.writeFileSync(path.join(src, 'SESSION.md'), 'notes');
fs.writeFileSync(path.join(src, 'poster.bin'), require('node:crypto').randomBytes(12000));   // can't be squeezed: the archive is over one ~4 KB part on any tar
const base = { ...process.env, TRIBE_RELAY_DEV: 'http://127.0.0.1:9', TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', HOME: tmp, USERPROFILE: tmp, TRIBECODE_HOME: path.join(tmp, 'tchome'), TRIBE_RELAY: 'off' };

const objects = new Map();
const store = http.createServer((req, res) => {
  const key = decodeURIComponent(req.url.slice(1));
  if (key === 'import/' && req.method === 'GET') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ keys: [...objects.keys()].filter(k => k.startsWith('import/')) })); }
  if (req.method === 'PUT') { const parts = []; req.on('data', d => parts.push(d)); req.on('end', () => { objects.set(key, Buffer.concat(parts)); res.writeHead(204); res.end(); }); return; }
  if (req.method === 'DELETE') { objects.delete(key); res.writeHead(204); return res.end(); }
  const o = objects.get(key); if (!o) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'application/gzip' }); res.end(o);
});
let failed = 0;
const ok = (cond, what) => { console.log((cond ? '  ok   ' : '  FAIL ') + what); if (!cond) failed++; };
const port0 = 20000 + Math.floor(Math.random() * 12000);   // from 32768 on a connection may have it
const procs = [];
function server(port, env, extra = []) {
  const p = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js'), '--port', String(port), '--dir', data, '--repo', src, ...extra], { env: { ...base, TRIBE_TEST_TRIBE: '1', ...env }, stdio: 'ignore' });
  procs.push(p); return p;
}
async function up(port) { for (let i = 0; i < 200; i++) { try { const r = await fetch(`http://127.0.0.1:${port}/api/health`); if (r.status < 500) return true; } catch {} await new Promise(r => setTimeout(r, 100)); } return false; }
const api = async (port, p, { method = 'GET', body, token, headers = {} } = {}) => {
  const r = await fetch(`http://127.0.0.1:${port}/api${p}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), 'x-forwarded-for': '203.0.113.9', ...headers }, body: body ? JSON.stringify(body) : undefined });
  let j = {}; try { j = await r.json(); } catch {} return { status: r.status, j, r };
};

store.listen(0, '127.0.0.1', async () => {
  const STORE = `http://127.0.0.1:${store.address().port}`;
  let farm = null;
  try {
    // 1. the tribe on "the PC": set up, then stopped (its data must not change while it is packed)
    const pc = server(port0, {});
    ok(await up(port0), 'the PC tribe starts');
    const boot = await (await fetch(`http://127.0.0.1:${port0}/api/bootstrap`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Host', tribe: 'Test Theater' }) })).json();
    ok(!!boot.token, 'and gets a host');
    const hostKey = boot.token;
    pc.kill(); await new Promise(r => pc.once('exit', r));
    const pf = path.join(data, '.tribe', 'projects.json');
    ok(fs.existsSync(pf) && JSON.parse(fs.readFileSync(pf, 'utf8')).some(p => path.resolve(p.repo || '') === path.resolve(src)), 'its project is the theater folder');

    // 2. pack it
    const out = path.join(tmp, 'theater.tar.gz');
    execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'cloud-move.js'), 'pack', src, '--name', 'theater', '--out', out, '--part-mb', '0.004'], { env: base, stdio: 'ignore' });   // ~4 KB pieces: an uploader with a size limit
    const linkFile = path.join(base.TRIBECODE_HOME, 'cloud-link', 'theater.json');
    const parts = fs.readdirSync(tmp).filter(f => /^theater\.tar\.gz\.part\dof\d$/.test(f)).sort();
    ok(parts.length >= 2 && !fs.existsSync(out) && fs.existsSync(linkFile), 'cloud-move packs the tribe in parts and writes the link file on this PC');
    const link = JSON.parse(fs.readFileSync(linkFile, 'utf8'));
    ok(!Buffer.concat(parts.map(p => fs.readFileSync(path.join(tmp, p)))).includes(Buffer.from(link.token)), 'the archive never holds the link key itself');

    // 3. the farm moves it in
    const [last, ...rest] = [...parts].reverse();
    for (const p of rest) objects.set('import/' + p, fs.readFileSync(path.join(tmp, p)));
    Object.assign(process.env, { FARM_DIR: farmDir, FARM_STORE: STORE, FARM_PORT_BASE: String(port0 + 100), ...base });
    farm = require(path.join(ROOT, 'server', 'farm.js'));
    ok((await farm.importTribes()).length === 0 && !farm.reg().tribes.theater, 'a tribe with a part still missing waits');
    objects.set('import/' + last, fs.readFileSync(path.join(tmp, last)));
    const moved = await farm.importTribes();
    const tdir = path.join(farmDir, 'tribes', 'theater');
    ok(moved.includes('theater') && farm.reg().tribes.theater && farm.reg().tribes.theater.session, 'the farm moves it in as a session tribe');
    ok(![...objects.keys()].some(k => k.startsWith('import/')) && objects.has('tribes/theater.tar.gz'), 'the parts are joined, and deleted once the tribe is saved in the store');
    ok(JSON.parse(fs.readFileSync(path.join(tdir, '.tribe', 'projects.json'), 'utf8'))[0].repo === path.join(tdir, 'project'), 'its project points at the cloud copy');
    ok(fs.existsSync(path.join(tdir, 'project', 'index.html')), 'with the project files');
    const cport = await farm.wake('theater');
    ok((await api(cport, '/health')).status === 200, 'and the moved tribe runs');

    // 4. the link API: the host's own Claude only
    const lf = await api(cport, '/link/files', { token: link.token, headers: link.project ? { 'x-project': link.project.id } : {} });
    ok(lf.status === 200 && lf.j.files && lf.j.files['index.html'], 'the link key lists the project files');
    ok((await api(cport, '/link/files', { token: hostKey })).status === 403, 'a member key (even the host\'s) can\'t');
    await api(cport, '/link/files', { method: 'PUT', token: link.token, body: { files: [{ path: '../escape.txt', b64: 'eA==' }, { path: '.git/x', b64: 'eA==' }] } });
    ok(!fs.existsSync(path.join(tdir, 'escape.txt')) && !fs.existsSync(path.join(tdir, 'project', '.git', 'x')), 'paths outside the project or into .git are refused');

    // 5. in step both ways (the link file's address points at the farm tribe directly here)
    fs.writeFileSync(linkFile, JSON.stringify({ ...link, url: `http://127.0.0.1:${cport}` }));
    process.argv[2] = 'theater';
    const { make } = require(path.join(ROOT, 'scripts', 'cloud-link.js'));
    const s = make({ ...link, url: `http://127.0.0.1:${cport}` });
    await s.syncOnce();
    fs.writeFileSync(path.join(src, 'act2.html'), 'act two'); fs.writeFileSync(path.join(src, 'index.html'), '<h1>Theater v2</h1>');
    let r = await s.syncOnce();
    ok(fs.readFileSync(path.join(tdir, 'project', 'act2.html'), 'utf8') === 'act two' && fs.readFileSync(path.join(tdir, 'project', 'index.html'), 'utf8') === '<h1>Theater v2</h1>', 'an edit on the PC goes up');
    fs.writeFileSync(path.join(tdir, 'project', 'lobby.html'), 'from the cloud');
    fs.rmSync(path.join(tdir, 'project', 'act2.html'));
    r = await s.syncOnce();
    ok(fs.readFileSync(path.join(src, 'lobby.html'), 'utf8') === 'from the cloud' && !fs.existsSync(path.join(src, 'act2.html')), 'a change in the cloud comes down (new file, removed file)');
    fs.writeFileSync(path.join(src, 'SESSION.md'), 'pc wins'); fs.writeFileSync(path.join(tdir, 'project', 'SESSION.md'), 'cloud loses');
    r = await s.syncOnce();
    ok(r.clash && r.clash.includes('SESSION.md') && fs.readFileSync(path.join(tdir, 'project', 'SESSION.md'), 'utf8') === 'pc wins', 'changed on both sides: the PC\'s version wins');
    const cdir = path.join(base.TRIBECODE_HOME, 'cloud-link', 'conflicts');
    ok(fs.existsSync(cdir) && fs.readdirSync(cdir).some(d => fs.existsSync(path.join(cdir, d, 'SESSION.md'))), 'and the cloud\'s is kept aside');

    // 6. sign-ins move: the old server hands a signed-in browser's key over; the new one takes only real member keys
    const oport = port0 + 1;
    server(oport, { TRIBE_MOVED_TO: 'https://theater.tribecode.org' });
    ok(await up(oport), 'the old server starts in moved mode');
    const page = await (await fetch(`http://127.0.0.1:${oport}/`, { headers: { cookie: 'tribe_s=' + encodeURIComponent(hostKey) } })).text();
    ok(page.includes('theater.tribecode.org') && page.includes(JSON.stringify(hostKey)), 'a signed-in browser is sent to the new address with its key');
    const anon = await (await fetch(`http://127.0.0.1:${oport}/`)).text();
    ok(!anon.includes(hostKey) && anon.includes('theater.tribecode.org'), 'anyone else is just sent there');
    ok((await fetch(`http://127.0.0.1:${oport}/api/tasks`)).status === 410, 'the old API says it moved');
    const good = await api(cport, '/moved', { method: 'POST', body: { key: hostKey } });
    ok(good.status === 200 && /tribe_s=/.test(good.r.headers.get('set-cookie') || ''), 'the new address takes a moved member\'s key and signs the browser in');
    ok((await api(cport, '/moved', { method: 'POST', body: { key: 'nope' } })).status === 401, 'a made-up key is refused');
    ok((await api(cport, '/moved', { method: 'POST', body: { key: link.token } })).status === 401, 'the link key can\'t sign a browser in');
    ok((await (await fetch(`http://127.0.0.1:${cport}/moved`)).text()).includes('/api/moved'), 'the new address serves the moved page');
    // the small stand-alone old address (scripts/moved-server.js): no tribe data, none of the tribe's own work
    const mport = port0 + 2;
    procs.push(spawn(process.execPath, [path.join(ROOT, 'scripts', 'moved-server.js'), '--to', 'https://theater.tribecode.org', '--port', String(mport)], { env: { ...base, TRIBE_HOST: '127.0.0.1' }, stdio: 'ignore' }));
    ok(await up(mport), 'moved-server starts');
    const mp = await (await fetch(`http://127.0.0.1:${mport}/join/x`, { headers: { cookie: 'tribe_s=' + encodeURIComponent(hostKey) } })).text();
    ok(mp.includes(JSON.stringify(hostKey)) && mp.includes('theater.tribecode.org'), 'moved-server sends a signed-in browser on with its key');
    ok((await fetch(`http://127.0.0.1:${mport}/api/tasks`)).status === 410, 'and its API says it moved');

    // 7. quiet calls (the PC's agent polling): never wake a sleeping farm tribe, never count as use
    const wsx = require(path.join(ROOT, 'server', 'ws.js')), relayLink = require(path.join(ROOT, 'server', 'relaylink.js'));
    const frames = [];
    let hostSock = null;
    const fake = http.createServer().on('upgrade', (req, sock) => {
      const s = wsx.accept(req, sock); hostSock = s;
      s.on('message', m => {   // server/ws.js hands over parsed JSON
        if (m.t === 'auth') s.send({ t: 'ready', url: 'https://quiet.example' }); else frames.push(m); });
      s.send({ t: 'hello', nonce: 'n', name: 'quiet' });
    });
    await new Promise(r => fake.listen(0, '127.0.0.1', r));
    let woke = 0, isAwake = false;
    const kv = new Map(), kstore = { readJSON: k => kv.get(k) || null, writeJSON: (k, v) => kv.set(k, v) };
    const ql = relayLink({ store: kstore, port: () => { woke++; return cport; }, awake: () => isAwake, env: false, dev: `http://127.0.0.1:${fake.address().port}`, relay: 'tribecode.org' });
    ql.start('quiet');
    ok(await ql.whenOnline(5000), 'a farm-style relay link comes online');
    await new Promise(r => setTimeout(r, 1100));
    const idle0 = ql.idleFor();
    hostSock.send({ t: 'req', id: 'q1', m: 'GET', u: '/api/health', h: { 'x-tribe-quiet': '1' } });
    for (let i = 0; i < 50 && !frames.some(f => f.id === 'q1' && f.t === 'end'); i++) await new Promise(r => setTimeout(r, 50));
    const head = frames.find(f => f.id === 'q1' && f.t === 'head');
    ok(head && head.s === 503 && woke === 0, 'a quiet call to a sleeping tribe gets "asleep" and doesn\'t wake it');
    ok(ql.idleFor() >= idle0, 'and doesn\'t count as use');
    isAwake = true;
    hostSock.send({ t: 'req', id: 'q2', m: 'GET', u: '/api/health', h: { 'x-tribe-quiet': '1' } });
    for (let i = 0; i < 100 && !frames.some(f => f.id === 'q2' && f.t === 'end'); i++) await new Promise(r => setTimeout(r, 50));
    ok((frames.find(f => f.id === 'q2' && f.t === 'head') || {}).s === 200 && ql.idleFor() >= idle0, 'an awake tribe answers a quiet call, still without counting it as use');
    hostSock.send({ t: 'req', id: 'q3', m: 'GET', u: '/api/health', h: {} });
    for (let i = 0; i < 100 && !frames.some(f => f.id === 'q3' && f.t === 'end'); i++) await new Promise(r => setTimeout(r, 50));
    ok(ql.idleFor() < 1000, 'an ordinary call counts as use');
    ql.stop(); fake.close();
  } catch (e) { console.log('  FAIL ' + (e && e.stack || e)); failed++; }
  for (const p of procs) { try { p.kill(); } catch {} }
  try { if (farm) await farm.flush(); } catch {}
  store.close();
  console.log(failed ? `cloud_link_test: ${failed} failed` : 'cloud_link_test: all passed');
  process.exit(failed ? 1 : 0);
});
