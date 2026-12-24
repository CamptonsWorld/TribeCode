// Flint core starter (docs/FLINT-CORE.md): a game or 3D project whose engineer picks "Flint core" gets templates/starter-flint
// and the flint-game build kit; other projects get what they got before. Names with quotes and backslashes keep the JSON
// files valid. The made game passes the engine's own check, a file with a mistake is refused, and two players share one
// world through the preview's link (that part needs Node 22 or newer, whose WebSocket client is built in).
// Usage: node app/test/flint_core_starter_live_test.js
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = 8300 + Math.floor(Math.random() * 400), GAME = PORT + 500, B = `http://127.0.0.1:${PORT}`;
const NAME = 'Tom & "Jerry" \\ Co';
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, what, ms = 15000) => { const end = Date.now() + ms; for (;;) { let v; try { v = await fn(); } catch {} if (v) return v; if (Date.now() > end) throw new Error('timed out: ' + what); await wait(100); } };

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tribe-flintcore-'));
  const env = { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1' }, socks = [];
  const srv = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js'), '--port', String(PORT), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'], { env, stdio: 'ignore' });
  let game = null;
  try {
    await until(async () => (await fetch(B + '/api/health')).ok, 'the server');
    let token = null;
    const api = async (p, method = 'GET', body, project) => {
      const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(project ? { 'X-Project': project } : {}) }, body: body ? JSON.stringify(body) : undefined });
      const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } if (!r.ok) throw new Error(`${p}: ${r.status} ${j.error || t}`); return j;
    };
    token = (await api('/bootstrap', 'POST', { name: 'Maya' })).token;
    const project = async (name, kind, vision) => {
      const p = await api('/projects', 'POST', { name, bio: 'A game with friends' }), id = (p.project || p).id;
      await api(`/projects/${id}/sense`, 'PUT', { kind }, id); await api('/vision', 'PUT', { text: vision }, id); return id;
    };
    const setup = id => api(`/projects/${id}/setup`, 'GET', undefined, id), kit = id => api(`/projects/${id}/buildkit`, 'GET', undefined, id);

    // ---- the pick chooses the starter and the kit, for games and 3D only ----
    const plain = await project('Plain Game', 'game', '# Plain Game\n\nJump over things.\n');
    assert.equal((await setup(plain)).starter.template, 'starter-game'); assert.equal((await kit(plain)).stack.id, '2d-game');
    for (const kind of ['game', '3d']) assert.ok(await project('Pick ' + kind, kind, '# P\n\nA game.\n').then(setup).then(s => s.roles.find(r => r.id === 'engineer').options.some(o => o.id === 'flint-core')), kind + ' offers Flint core');
    const site = await project('A Site', 'site', '# A Site\n\nBread.\n');
    await assert.rejects(api(`/projects/${site}/setup`, 'PUT', { role: 'engineer', choice: 'flint-core' }, site), /pick one/, 'a website does not offer it');

    const id = await project(NAME, 'game', `# Meadow\n\n## What\n\nFriends say "hi" \\ find gems & <run>\n`);
    await api(`/projects/${id}/setup`, 'PUT', { role: 'engineer', choice: 'flint-core' }, id);
    assert.equal((await setup(id)).starter.template, 'starter-flint');
    const k = await kit(id); assert.equal(k.stack.id, 'flint-game'); assert.deepEqual(k.importMap.imports, {}); assert.match(k.hint, /^Build kit \(Flint game\)/);
    await api(`/projects/${id}/sense`, 'PUT', { kind: 'site' }, id);
    assert.equal((await setup(id)).starter.template, 'starter-site', 'a project that turned into a website leaves the pick behind'); assert.equal((await kit(id)).stack.id, 'site');
    await api(`/projects/${id}/sense`, 'PUT', { kind: 'game' }, id);

    // ---- the starter ----
    await api(`/projects/${id}/setup/repo`, 'POST', {}, id);
    const made = await api(`/projects/${id}/setup/starter`, 'POST', {}, id); assert.equal(made.template, 'starter-flint');
    const repo = path.join(dir, 'tribe', 'workspaces', id), read = f => fs.readFileSync(path.join(repo, f), 'utf8');
    for (const f of ['game.json', 'AGENTS.md', 'LANES.json', 'flint/LICENSE', 'flint/src/sim.js', 'flint/node/cli.mjs']) assert.ok(fs.existsSync(path.join(repo, f)), f);
    const g = JSON.parse(read('game.json')); assert.equal(g.name, 'Tom &amp; &quot;Jerry&quot; &#92; Co'); assert.ok(!/\{\{|\\/.test(g.name + g.gist), g.gist);
    assert.ok(read('index.html').includes('<title>Tom &amp; &quot;Jerry&quot; &#92; Co</title>'));
    assert.equal(read('flint/src/sim.js').replace(/\r/g, ''), fs.readFileSync(path.join(ROOT, 'templates/starter-flint/flint/src/sim.js'), 'utf8').replace(/\r/g, ''), 'the engine is copied as it is');
    const ctx = await until(async () => { const c = String(await api('/context', 'GET', undefined, id)); return c.includes('## Build kit: Flint game') && c; }, 'the kit in TRIBE_CONTEXT.md', 25000);
    const part = ctx.slice(ctx.indexOf('## Build kit: Flint game')).split('\n## ')[0]; assert.ok(!part.includes('importmap') && part.includes('nothing to install') && part.includes('untrusted'), part);
    await api(`/projects/${id}/setup`, 'PUT', { role: 'engineer', choice: 'threejs' }, id); assert.equal((await kit(id)).stack.id, 'flint-game', 'the files that are there decide the kit');

    // ---- the engine's own check plays it to the end, and refuses a mistake ----
    const cli = (...a) => spawnSync(process.execPath, [path.join(repo, 'flint', 'node', 'cli.mjs'), ...a], { cwd: repo, encoding: 'utf8', timeout: 60000 });
    const c = cli('check', '--play'); assert.equal(c.status, 0, c.stdout + c.stderr); assert.match(c.stdout, /the tester won/); assert.ok(c.stdout.includes(NAME), 'the name reads as it was typed');
    const level = read('levels/one.json'); fs.writeFileSync(path.join(repo, 'levels/one.json'), '{ nope'); assert.equal(cli('check').status, 1, 'a broken file fails the check'); fs.writeFileSync(path.join(repo, 'levels/one.json'), level);
    const b = cli('build'); assert.equal(b.status, 0, b.stderr); assert.ok(!/(src|href)="(https?:|flint\/)/.test(read('dist/index.html')), 'the finished game is one file'); fs.rmSync(path.join(repo, 'dist'), { recursive: true });

    // ---- the ordinary preview shows the folder ----
    const link = () => api('/preview/token', 'POST', {}, id), t = await link(); assert.ok(t.hasIndex);
    const page = await (await fetch(B + t.path)).text(); assert.ok(page.includes('flint/src/boot.js') && !page.includes('flint-room'));

    // ---- a room: two players in one world through the preview link ----
    if (typeof WebSocket !== 'function') { console.log('flint_core_starter_live_test: passed (two players skipped: this Node has no WebSocket client)'); return; }
    game = spawn(process.execPath, [path.join(repo, 'flint', 'node', 'cli.mjs'), 'serve', '--port', String(GAME)], { cwd: repo, stdio: 'ignore' });
    await until(async () => (await fetch(`http://127.0.0.1:${GAME}/`)).ok, 'the room');
    await api('/preview/settings', 'PUT', { port: GAME }, id);
    const base = (await link()).path.split('?')[0].replace(/[^/]*$/, '');
    assert.ok((await (await fetch(B + base)).text()).includes('name="flint-room"'), 'the preview now shows the room');
    const player = name => { const p = { S: null, people: 0, news: [] }, ws = new WebSocket(B.replace('http', 'ws') + base + 'room'); socks.push(ws); ws.onopen = () => ws.send(JSON.stringify(['hi', name])); ws.onmessage = m => { const d = JSON.parse(m.data); if (d[0] === 'you') { p.slot = d[1]; p.S = d[3]; } if (d[0] === 'info') p.people = d[1].people.length; if (d[0] === 'def') p.name = d[1].files['game.json'].name; if (d[0] === 'news') p.news.push(d[1]); }; return p; };
    const one = player('Ada'), two = await until(() => one.S && player('Ben'), 'the first player'); await until(() => two.S && one.people === 2 && two.people === 2, 'two players in one room'); assert.notEqual(one.slot, two.slot);
    fs.writeFileSync(path.join(repo, 'levels/one.json'), '{ nope'); await until(() => one.news.some(n => /mistake/.test(n)), 'a mistake is refused while the game goes on'); assert.equal(one.name, undefined); fs.writeFileSync(path.join(repo, 'levels/one.json'), level);
    fs.writeFileSync(path.join(repo, 'game.json'), JSON.stringify({ ...g, name: 'Night Meadow' })); await until(() => one.name === 'Night Meadow' && two.name === 'Night Meadow', 'a saved change reaches both players');
    const edit = await fetch(`http://127.0.0.1:${GAME}/api/edit`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ops: [{ file: 'game.json', set: '/name', value: 'x' }] }) }); assert.equal(edit.status, 403, 'a player without the key cannot change the game');
    console.log('flint_core_starter_live_test: passed');
  } finally { for (const s of socks) try { s.close(); } catch {} if (game) game.kill(); srv.kill(); await wait(300); try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }
})().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
