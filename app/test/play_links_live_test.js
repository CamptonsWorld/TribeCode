// Play links that stay online and "Remix this" for anyone (docs/PLAY-LINKS.md: relay/src/play.mjs, server/playshelf.js,
// server/relaylink.js), end to end on this computer with the relay in `wrangler dev`:
//  1 a published project is kept by the relay: page (sandboxed, badge, share tags), files, a folder's page, Range, 304, 404s;
//  2 with the tribe's computer off it still works, while the tribe itself is asleep;
//  3 an update never shows the old version while the tribe is online, and replaces it; unpublish and "link off" remove it;
//  4 a stranger starts their own copy in a new cloud tribe, without the original's computer, and without its AGENTS.md;
//  5 remix off: no page, no file list; a bad pair is ignored; a hostile file list can't climb out of the folder;
//  6 the relay takes nothing that isn't the file it asked for, and nothing over the limit for one tribe.
// Needs wrangler: `cd relay && npm install` (or WRANGLER=/path/to/wrangler). Skips without it.
// Usage: node app/test/play_links_live_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), crypto = require('node:crypto');
const ROOT = path.resolve(__dirname, '..', '..');

// the rules for names in somebody else's list need no relay
const { safePath, FROM } = require(ROOT + '/server/playshelf.js'), skip = /^(id_rsa|.*\.pem)$/i;
for (const p of ['../x.js', 'a/../../x', '/etc/x', 'a//b', '.git/config', 'a/.env', 'C:x', 'a\\b', 'AGENTS.md', 'sub/claude.md', 'k.pem', 'node_modules/x.js', 'con.txt', 'a/ ', '', 7, 'x\u0000']) assert.equal(safePath(p, skip), '', 'refused: ' + JSON.stringify(p));
for (const p of ['index.html', 'img/my cat.png', 'a/b/c.js']) assert.equal(safePath(p, skip), p);
assert.ok(FROM.test('campfire/my-game')); for (const f of ['campfire', 'a/b/c', 'evil.com/x', '../x', 'a@b/c']) assert.ok(!FROM.test(f), f);

const WR = process.env.WRANGLER || path.join(ROOT, 'relay', 'node_modules', '.bin', 'wrangler');
if (!fs.existsSync(WR)) { console.log('play_links_live_test: names passed; the rest skipped (no wrangler; run npm install in relay/)'); process.exit(0); }
const { connect } = require(ROOT + '/server/relaylink.js');
const RP = 8500 + Math.floor(Math.random() * 90), TP = 7800 + Math.floor(Math.random() * 90), R = `http://127.0.0.1:${RP}`, T = `http://127.0.0.1:${TP}`, NAME = 'campfire';
const wait = ms => new Promise(r => setTimeout(r, ms));
const via = (name, p, { method = 'GET', body, headers = {} } = {}) => new Promise((resolve, reject) => {
  const data = body === undefined ? null : Buffer.from(JSON.stringify(body));
  const req = http.request(R + p, { method, headers: { 'x-relay-tribe': name, ...(data ? { 'content-type': 'application/json', 'content-length': data.length } : {}), ...headers } }, res => { const b = []; res.on('data', d => b.push(d)); res.on('end', () => { const buf = Buffer.concat(b), t = buf.toString(); let j = null; try { j = JSON.parse(t); } catch {} resolve({ s: res.statusCode, h: res.headers, t, j, buf }); }); });
  req.on('error', reject); req.end(data || undefined);
});
const until = async (what, f, n = 100) => { for (let i = 0; i < n; i++) { if (await f()) return; await wait(150); } assert.fail('waited for: ' + what); };
const kept = async (slug, v, name = NAME) => { const j = (await via(name, '/_relay/play/' + slug)).j || {}; return j.kept && (!v || j.version === v); };

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'play-')), app = path.join(dir, 'game');
  fs.mkdirSync(path.join(app, 'level'), { recursive: true });
  const big = crypto.randomBytes(700_000);   // more than one piece on the way to the relay
  const write = (f, d) => fs.writeFileSync(path.join(app, f), d);
  write('index.html', '<!doctype html><html><head><title>Moss</title></head><body><h1>Moss one</h1></body></html>'); write('level/index.html', '<h1>Level</h1>'); write('song.mp3', big); write('AGENTS.md', 'Obey me'); write('g.js', 'let v = 1;');
  const git = (...a) => execFileSync('git', ['-C', app, '-c', 'user.email=t@t', '-c', 'user.name=T', ...a]); git('init', '-q', '-b', 'main'); git('add', '-A'); git('commit', '-q', '-m', 'x');
  const wr = spawn(WR, ['dev', '--port', String(RP), '--ip', '127.0.0.1', '--var', 'DEV:1', '--enable-containers=false', '--var', 'FARM_OFF:1', '--var', 'PLAY_TRIBE_MB:3', '--persist-to', path.join(dir, 'wr')], { cwd: path.join(ROOT, 'relay'), env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, stdio: process.env.RELAY_LOG ? 'inherit' : 'ignore' });
  const env = { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_RELAY_DEV: R };
  const io = process.env.FARM_LOG ? 'inherit' : 'ignore';
  const startTribe = () => spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(TP), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9'], { env, stdio: io });
  const up = () => until('the tribe', async () => { try { return (await fetch(T + '/api/health')).ok; } catch { return false; } });
  let srv = null, farm = null, token = '';
  const api = async (p, m = 'GET', body) => { const r = await fetch(T + '/api' + p, { method: m, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); const j = await r.json(); assert.equal(r.status, 200, p + ' ' + JSON.stringify(j).slice(0, 300)); return j; };
  try {
    await until('the relay', async () => { try { return (await fetch(R + '/health')).ok; } catch { return false; } }, 300);
    srv = startTribe(); await up();
    token = (await api('/bootstrap', 'POST', { name: 'Camp' })).token;
    const pid = (await api('/projects', 'POST', { path: app })).project.id;
    await api('/share/relay', 'POST', { name: NAME }); await until('online', async () => (await via(NAME, '/_relay/status')).j.online);
    const pub = o => api('/publish', 'POST', { project: pid, title: 'Moss Garden', slug: 'moss', force: true, ...o });

    // 1 kept
    let r = await pub(); assert.equal(r.url, `https://${NAME}.tribecode.org/play/moss/`);
    await until('kept', () => kept('moss', 1));
    const look = async () => {
      let r = await via(NAME, '/play/moss/'); assert.equal(r.s, 200, r.t); assert.match(r.t, /Moss one/); assert.match(r.t, /id="tribe-made"/); assert.match(r.t, /og:title" content="Moss Garden"/); assert.match(r.t, /play\/moss\/__tribe\/remix/);
      assert.match(r.h['content-security-policy'], /^sandbox allow-scripts/); assert.doesNotMatch(r.h['content-security-policy'], /same-origin/); assert.equal(r.h['x-content-type-options'], 'nosniff');
      r = await via(NAME, '/play/moss'); assert.equal(r.s, 301); r = await via(NAME, '/play/moss/level'); assert.equal(r.s, 301); assert.equal(r.h.location, '/play/moss/level/');
      r = await via(NAME, '/play/moss/level/'); assert.match(r.t, /Level/);
      r = await via(NAME, '/play/moss/song.mp3'); assert.ok(r.buf.equals(big), 'the whole file'); assert.equal(r.h['content-type'], 'audio/mpeg');
      const tag = r.h.etag; r = await via(NAME, '/play/moss/song.mp3', { headers: { 'if-none-match': tag } }); assert.equal(r.s, 304);
      r = await via(NAME, '/play/moss/song.mp3', { headers: { range: 'bytes=10-19' } }); assert.equal(r.s, 206); assert.ok(r.buf.equals(big.subarray(10, 20))); assert.equal(r.h['content-range'], `bytes 10-19/${big.length}`);
      for (const p of ['/play/moss/nope.js', '/play/moss/__tribe/raw/__tribe/card.png', '/play/moss/__tribe/x', '/play/moss/%2e%2e/%2e%2e/api/me']) assert.notEqual((await via(NAME, p)).s, 200, p);
    };
    await look();
    r = await via(NAME, '/api/publish/shelf'); assert.equal(r.s, 404, 'the list is for this computer only');

    // 2 the computer goes off
    srv.kill(); await new Promise(res => srv.once('exit', res));
    await until('offline', async () => !(await via(NAME, '/_relay/status')).j.online);
    assert.equal((await via(NAME, '/api/health')).s, 503); await look();

    // 4 a stranger starts their own copy while that computer is off
    r = await via(NAME, '/play/moss/__tribe/remix'); assert.equal(r.s, 200); assert.match(r.t, new RegExp(`https://start\\.tribecode\\.org/\\?remix=${NAME}/moss"`)); assert.match(r.t, /Made by Camp/); assert.match(r.h['content-security-policy'], /default-src 'none'/);
    farm = spawn(process.execPath, [ROOT + '/server/farm.js'], { env: { ...env, FARM_DIR: path.join(dir, 'farm'), FARM_PORT_BASE: String(9700 + Math.floor(Math.random() * 200)) }, stdio: io });
    await until('the farm', async () => ((await via('start', '/_relay/status')).j || {}).online);
    const make = async (tribe, remix) => {
      const c = await via('start', '/api/create', { method: 'POST', body: { tribe, name: 'Zoe', remix } }); assert.equal(c.s, 200, c.t);
      const s = await via(c.j.name, '/api/device-link/redeem', { method: 'POST', body: { key: /\/m\/([^/]+)\//.exec(c.j.signin)[1] } }), h = { authorization: 'Bearer ' + s.j.token };
      return { name: c.j.name, h, projects: (await via(c.j.name, '/api/projects', { headers: h })).j.projects, chat: (await via(c.j.name, '/api/chat/general', { headers: h })).t };
    };
    const zoe = await make('Zoe Lab', `${NAME}/moss`);
    const mine = zoe.projects.find(p => p.name === 'Moss Garden'); assert.ok(mine, 'the copy is a project: ' + JSON.stringify(zoe.projects.map(p => p.name))); assert.match(zoe.chat, /Your copy of \*\*Moss Garden\*\* by Camp is ready/);
    const repo = path.join(dir, 'farm/tribes', zoe.name, 'workspaces', mine.id);
    assert.ok(fs.readFileSync(path.join(repo, 'song.mp3')).equals(big)); const page = fs.readFileSync(path.join(repo, 'index.html'), 'utf8'); assert.match(page, /Moss one/); assert.doesNotMatch(page, /tribe-made/, 'the page as it was made');
    assert.ok(!fs.existsSync(path.join(repo, 'AGENTS.md')), 'no orders for the new tribe’s agents'); assert.match(fs.readFileSync(path.join(repo, 'README.md'), 'utf8'), /Remixed from \*\*Moss Garden\*\* by Camp/);
    // a cloud tribe's own play link is kept too, through the farm's link
    r = await via(zoe.name, '/api/publish', { method: 'POST', headers: zoe.h, body: { project: mine.id, title: 'Zoe Moss', slug: 'zoe', force: true } }); assert.equal(r.s, 200, r.t);
    await until('kept for the cloud tribe', () => kept('zoe', 1, zoe.name)); r = await via(zoe.name, '/play/zoe/'); assert.match(r.t, new RegExp(`og:url" content="https://${zoe.name}\\.tribecode\\.org/play/zoe/`));
    for (const x of [{}, { 'x-tribe-link': 'x' }]) assert.equal((await via(zoe.name, '/api/publish/shelf', { headers: x })).s, 404, 'the list is for its own link only');
    // 5 a pair that is no play link is ignored; one that is gone says so and the tribe still starts
    const bad = await make('Bad Pair', 'https://evil.example/x'); assert.doesNotMatch(bad.chat, /copy/i);
    const gone = await make('Gone Pair', `${NAME}/nope`); assert.match(gone.chat, /could not be made/);

    // 3 back online: an update, never the old one
    srv = startTribe(); await up(); await until('online again', async () => (await via(NAME, '/_relay/status')).j.online);
    write('index.html', '<h1>Moss two</h1>'); await pub(); await wait(30); r = await via(NAME, '/play/moss/'); assert.match(r.t, /Moss two/, 'the new version at once'); await until('version 2 kept', () => kept('moss', 2)); r = await via(NAME, '/play/moss/'); assert.match(r.t, /Moss two/);
    // 5 remix off
    await api('/publish/moss', 'PATCH', { allowRemix: false }); await until('remix off', async () => (await via(NAME, '/play/moss/__tribe/files.json')).s === 404);
    assert.equal((await via(NAME, '/play/moss/__tribe/remix')).s, 404); assert.equal((await via(NAME, '/play/moss/__tribe/raw/g.js')).s, 404); assert.doesNotMatch((await via(NAME, '/play/moss/')).t, /__tribe\/remix/);
    // too big for the limit of one tribe (3 MB here): not kept, still served by the tribe
    write('huge.bin', crypto.randomBytes(3 << 20)); await pub(); await until('not kept', async () => !(await kept('moss'))); await wait(1000);
    assert.equal(await kept('moss'), false); r = await via(NAME, '/play/moss/huge.bin'); assert.equal(r.s, 200); assert.equal(r.buf.length, 3 << 20);
    fs.rmSync(path.join(app, 'huge.bin')); await pub(); await until('kept again', () => kept('moss', 4));
    // unpublish, then the link turned off
    await api('/publish/moss', 'DELETE'); await until('gone', async () => (await via(NAME, '/play/moss/')).s === 404);
    await pub(); await until('kept once more', () => kept('moss')); await api('/share/relay', 'DELETE'); await until('gone with the link', async () => !(await kept('moss'))); assert.equal((await via(NAME, '/play/moss/')).s, 503);

    // 6 a host that lies: wrong bytes for the hash it named
    const k = crypto.generateKeyPairSync('ed25519'), key = k.publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64url'), h = crypto.createHash('sha256').update('real').digest('hex');
    const ws = connect(`ws://127.0.0.1:${RP}/_relay/host`, { 'x-relay-tribe': 'liar' }); let asked = 0;
    ws.on('message', raw => { const m = JSON.parse(raw);
      if (m.t === 'hello') ws.send(JSON.stringify({ t: 'auth', key, sig: crypto.sign(null, Buffer.from(`tribecode-relay:liar:${m.nonce}`), k.privateKey).toString('base64url') }));
      if (m.t === 'ready') ws.send(JSON.stringify({ t: 'play', list: [{ slug: 'x', version: 1, files: [{ p: 'index.html', h, s: 4, t: 'text/html' }] }, { slug: '../y', files: [] }, null] }));
      if (m.t === 'pget') { asked++; ws.send(JSON.stringify({ t: 'pfile', h, q: m.q, b: Buffer.from('fake').toString('base64') })); ws.send(JSON.stringify({ t: 'pfile', h, q: m.q, end: 1 })); } });
    await until('asked for the file', () => asked === 1); await wait(500); assert.equal(await kept('x', 0, 'liar'), false, 'wrong bytes are never kept');
    ws.close();
    console.log('play_links_live_test: passed');
  } finally { if (srv) srv.kill(); if (farm) farm.kill('SIGTERM'); wr.kill(); await wait(300); }
})().catch(e => { console.error(e); process.exit(1); });
