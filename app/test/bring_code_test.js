// Code made in a browser before the tribe was shared arrives on the host (server/flintfree.js bring(), sent by
// app/ui/setuplocal.js): a game from a sentence runs there as it was, sending it twice adds nothing, a second game gets
// its own folder, the project's own files are never written over, nothing lands outside the project or in a hidden
// folder, a repository brought in on a phone keeps the edits that were never pushed, a computer without git keeps the
// game all the same, and only people who may add code can send it.
// Usage: node app/test/bring_code_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const ROOT = path.resolve(__dirname, '..', '..'), STARTERS = path.join(ROOT, 'app', 'ui', 'starters');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bring-')), outside = path.join(tmp, 'outside'); fs.mkdirSync(outside);
const game = id => Object.fromEntries(fs.readdirSync(path.join(STARTERS, id)).map(f => [f, fs.readFileSync(path.join(STARTERS, id, f), 'utf8')]));
const gitId = t => crypto.createHash('sha1').update(`blob ${Buffer.byteLength(t)}\0${t}`).digest('hex');
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=Maya', '-c', 'user.email=maya@example.com', '-c', 'init.defaultBranch=main', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

async function host(name, env = {}) {
  const port = 7600 + Math.floor(Math.random() * 390), base = `http://127.0.0.1:${port}`, dir = path.join(tmp, name);
  const srv = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js'), '--port', String(port), '--dir', dir, '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: tmp, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_RELAY: 'off', ...env }, stdio: 'ignore' });
  for (let i = 0; i < 120; i++) { try { await fetch(base + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
  const as = tok => async (p, method = 'GET', body, project) => { const r = await fetch(base + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...(project ? { 'X-Project': project } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
  const me = as((await as('')('/bootstrap', 'POST', { name: 'Maya' })).token);
  const repo = async pid => ((await me('/projects')).projects.find(p => p.id === pid) || {}).repo || path.join(dir, 'workspaces', pid);
  const page = async (pid, rel = '') => { const t = await me('/preview/token', 'POST', {}, pid); return (await fetch(base + t.path + rel)).text(); };
  return { srv, dir, as, me, page, repo, project: async n => { const r = await me('/projects', 'POST', { name: n }); return (r.project || r).id; } };
}

(async () => {
  const servers = [];
  try {
    // ---------- a git server with one repository on it, for the tribe that came with a GitHub repo ----------
    const hub = path.join(tmp, 'hub'), seed = path.join(tmp, 'seed'); fs.mkdirSync(path.join(hub, 'maya'), { recursive: true }); fs.mkdirSync(seed);
    const was = { 'index.html': '<h1>Arcade</h1>\n', 'app.js': 'let speed = 1;\n', 'news.md': 'Old news\n' };
    git(seed, 'init', '-q'); for (const [f, t] of Object.entries(was)) fs.writeFileSync(path.join(seed, f), t); git(seed, 'add', '-A'); git(seed, 'commit', '-qm', 'Arcade');
    fs.writeFileSync(path.join(seed, 'news.md'), 'News from GitHub\n'); git(seed, 'commit', '-qam', 'News'); git(tmp, 'clone', '-q', '--bare', seed, path.join(hub, 'maya', 'arcade.git'));

    const h = await host('tribe', { TRIBE_GITHUB_GIT: hub }); servers.push(h.srv);
    const snake = game('snake'), pid = await h.project('Snake Game'), bring = (p, b, who = h.me) => who(`/projects/${p}/flint/bring`, 'POST', b);

    // ---------- 1. a game made from a sentence: its files are the project's code, and it runs ----------
    let r = await bring(pid, { name: 'Snake Game', files: snake });
    assert.equal(r.status, 200, JSON.stringify(r)); assert.equal(r.dir, ''); assert.ok(!r.again && r.files.includes('snake.js') && !r.files.includes('README.md'), JSON.stringify(r));
    const repo = await h.repo(pid), read = f => fs.readFileSync(path.join(repo, f), 'utf8');
    assert.equal(read('config.js'), snake['config.js']); assert.match(read('README.md'), /^# Snake Game/, 'the project keeps its own README');
    const st = (await h.me('/preview', 'GET', undefined, pid)).preview; assert.ok(st.hasRepo && st.hasIndex, JSON.stringify(st));
    assert.match(await h.page(pid), /snake\.js/); assert.match(git(repo, 'log', '-1', '--format=%an: %s'), /^Maya: Snake Game, made in a browser before this tribe was shared/);
    const commits = () => Number(git(repo, 'rev-list', '--count', 'HEAD')), n = commits();

    // ---------- 2. sent again (the connection dropped, Try again): nothing is added ----------
    r = await bring(pid, { name: 'Snake Game', files: snake }); assert.ok(r.again && !r.files.length, JSON.stringify(r)); assert.equal(commits(), n);

    // ---------- 3. a second game gets a folder of its own, and only one ----------
    const breakout = game('breakout');
    for (const again of [false, true]) { r = await bring(pid, { name: 'Brick Party!', files: breakout }); assert.equal(r.dir, 'builds/brick-party', JSON.stringify(r)); assert.equal(r.again, again); }
    assert.equal(read('index.html'), snake['index.html'], 'the first game is untouched'); assert.match(await h.page(pid, 'builds/brick-party/'), /game\.js/);
    assert.ok(fs.existsSync(path.join(repo, 'builds/brick-party/LICENSE')) && read('builds/brick-party/README.md') === breakout['README.md'], 'its own README and LICENSE travel with it');

    // ---------- 4. only plain files inside the project ----------
    const bad = ['../out.js', 'a/../../out.js', '/etc/out.js', '.env', '.git/hooks/post-commit', 'git~1/config', '\u200c.git/config', '.claude/settings.json', 'node_modules/x.js', 'C:\\out.js', 'a//b.js', 'trail. ', 'new\nline.js', 'x'.repeat(130) + '.js'];
    r = await bring(pid, { name: 'Bad', files: Object.fromEntries(bad.map(f => [f, 'x'])) }); assert.equal(r.status, 400, JSON.stringify(r));
    r = await bring(pid, { name: 'Mixed', files: { ...Object.fromEntries(bad.map(f => [f, 'x'])), 'notes/ok.txt': 'fine' } }); assert.deepEqual([r.files, r.skipped.length], [['notes/ok.txt'], bad.length], JSON.stringify(r));
    assert.ok(!fs.existsSync(path.join(repo, '.env')) && !fs.existsSync(path.join(repo, '.git/hooks/post-commit')) && !fs.existsSync(path.join(path.dirname(repo), 'out.js')));
    for (const files of [null, [], 'x', {}]) assert.equal((await bring(pid, { name: 'None', files })).status, 400);
    if (process.platform !== 'win32') {   // a link in the project that leads out of it is never written through
      fs.symlinkSync(outside, path.join(repo, 'art')); r = await bring(pid, { name: 'Art', files: { 'art/a.txt': 'A' } });
      assert.equal(r.dir, 'builds/art', JSON.stringify(r)); assert.equal(read('builds/art/art/a.txt'), 'A'); assert.deepEqual(fs.readdirSync(outside), []);
    }

    // ---------- 5. the tribe had a GitHub repository in it: linked here too, with the edits that were never pushed ----------
    r = await h.me('/import/solo', 'POST', { draftId: 'd-arcade0001', projects: [{ name: 'Arcade', github: { repo: 'maya/arcade' } }] }); assert.equal(r.projects[0].repo, 'connecting', JSON.stringify(r));
    const ap = r.projects[0].id, from = Object.fromEntries(Object.entries(was).map(([f, t]) => [f, gitId(t)]));
    r = await bring(ap, { name: 'Arcade', from, files: { 'index.html': was['index.html'], 'app.js': 'let speed = 2;\n', 'news.md': 'My own news\n', 'extra.js': 'new' } });
    const arcade = await h.repo(ap), at = f => fs.readFileSync(path.join(arcade, f), 'utf8');
    assert.equal(git(arcade, 'remote', 'get-url', 'origin'), path.join(hub, 'maya', 'arcade.git'), 'the same repository');
    assert.equal(at('app.js'), 'let speed = 2;\n', 'an edit that was never pushed'); assert.equal(at('extra.js'), 'new', 'a file written in the browser');
    assert.equal(at('news.md'), 'News from GitHub\n', 'changed on GitHub since: not written over'); assert.equal(at('from-browser/news.md'), 'My own news\n', 'and the edit is kept beside it');
    assert.deepEqual(r.files.sort(), ['app.js', 'extra.js', 'from-browser/news.md'], JSON.stringify(r));
    // … and when the repository can't be fetched, the copy from the browser is the project's code
    r = await h.me('/import/solo', 'POST', { draftId: 'd-arcade0002', projects: [{ name: 'Gone', github: { repo: 'maya/gone' } }] });
    const gone = r.projects[0].id; r = await bring(gone, { name: 'Gone', from, files: was }); assert.deepEqual(r.files.sort(), Object.keys(was).sort(), JSON.stringify(r)); assert.match(await h.page(gone), /Arcade/);

    // ---------- 6. who may send code ----------
    const join = async role => { const inv = (await h.me('/invites', 'POST', { role })).invite; return h.as((await h.as('')('/join', 'POST', { name: 'Noor', code: inv.code })).token); };
    assert.equal((await bring(pid, { name: 'X', files: { 'x.js': '1' } }, h.as(''))).status, 401);
    const noor = await join('builder'), bare = await h.project('Empty'); r = await bring(bare, { name: 'X', files: { 'x.js': '1' } }, noor); assert.equal(r.status, 403, JSON.stringify(r));
    r = await bring(pid, { name: 'X', files: { 'x.js': '1' } }, await join('spectator')); assert.ok(r.status === 403 || r.status === 404, JSON.stringify(r)); assert.ok(!fs.existsSync(path.join(repo, 'x.js')));

    // ---------- 7. a computer without git ----------
    const none = path.join(tmp, 'nobin'); fs.mkdirSync(none); const h2 = await host('nogit', { PATH: none, Path: none }); servers.push(h2.srv);
    const p2 = await h2.project('Snake Game'); assert.equal((await h2.me(`/projects/${p2}/setup/repo`, 'POST', {})).status, 422, 'there really is no git here');
    r = await bring(p2, { name: 'Snake Game', files: snake }, h2.me); assert.equal(r.status, 200, JSON.stringify(r));
    assert.match(await h2.page(p2), /snake\.js/); r = await bring(p2, { name: 'Snake Game', files: snake }, h2.me); assert.ok(r.again, JSON.stringify(r));
    console.log('bring code ok: a game made in a browser runs on the host, twice adds nothing, a second one gets its own folder, only plain files inside the project, GitHub edits kept, no git needed, only builders');
  } finally { servers.forEach(s => s.kill()); await new Promise(r => setTimeout(r, 200)); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} }
})().catch(e => { console.error(e); process.exit(1); });
