// A tribe that runs on a computer moves with everything in it (app/ui/tribecopy.js move, docs/SCAN-FIXES.md section 2),
// the server's half, between two real servers. What leaves: GET /api/tribe/copy?one=…&code=1 has a project's files as they
// are now, edits that were never saved to git included, and never a key, a hidden file, what .gitignore leaves out, a file
// behind a link, or the tribe's own messages when they lie in the same folder; only the host gets it. What arrives: a
// project too big for one request comes in parts (POST /api/import/more), its files are its code as they were, its own
// README too (POST …/flint/bring, moved), and sending any of it again adds nothing.
// Usage: node app/test/move_code_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const ROOT = path.resolve(__dirname, '..', '..'), tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'move-')));
const gitId = t => crypto.createHash('sha1').update(`blob ${Buffer.byteLength(t)}\0${t}`).digest('hex');
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=Maya', '-c', 'user.email=maya@example.com', '-c', 'init.defaultBranch=main', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const write = (dir, files) => { for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); } };
const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 255, 254, 1]), SECRET = 'the lantern key';

async function host(dir, ...args) {
  const port = 7600 + Math.floor(Math.random() * 390), base = `http://127.0.0.1:${port}`;
  const srv = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js'), '--port', String(port), '--dir', dir, '--ollama', 'http://localhost:9', ...args], { env: { ...process.env, HOME: tmp, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_RELAY: 'off' }, stdio: 'ignore' });
  for (let i = 0; i < 120; i++) { try { await fetch(base + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
  const as = tok => async (p, method = 'GET', body, project) => { const r = await fetch(base + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...(project ? { 'X-Project': project } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
  const me = as((await as('')('/bootstrap', 'POST', { name: 'Maya', tribe: 'Lantern Crew' })).token);
  const join = async (name, role = 'builder') => as((await as('')('/join', 'POST', { name, code: (await me('/invites', 'POST', { role })).invite.code })).token);
  const code = async (pid, who = me) => { const r = await who(`/tribe/copy?one=${pid}&code=1`); return r.projects ? r.projects[0].code : r; };
  return { srv, dir, me, join, code, repo: pid => path.join(dir, 'workspaces', pid), project: async b => { const r = await me('/projects', 'POST', b); assert.ok(r.project, JSON.stringify(r)); return r.project.id; } };
}

(async () => {
  const servers = [];
  try {
    const a = await host(path.join(tmp, 'old')), b = await host(path.join(tmp, 'new')); servers.push(a.srv, b.srv);

    // ---------- 1. a folder with git: what is there now, and only what may travel ----------
    const work = path.join(tmp, 'work', 'quest'); write(work, { 'README.md': '# Quest, in my own words\n', '.gitignore': 'dist/\n', 'index.html': '<h1>Quest</h1>\n', 'old.js': '1', 'art/hero.png': PNG, 'notes with space.txt': 'ü\n' });
    git(work, 'init', '-q'); git(work, 'add', '-A'); git(work, 'commit', '-qm', 'Quest');
    write(work, { 'index.html': '<h1>Quest 2</h1>\n', 'new.js': 'let hp = 3;\n', 'dist/built.js': 'built', '.env': SECRET, '.claude/settings.json': SECRET, 'certs/server.key': SECRET, 'credentials.json': SECRET, 'node_modules/x/index.js': 'x' }); fs.rmSync(path.join(work, 'old.js'));
    write(tmp, { 'outside.txt': SECRET }); if (process.platform !== 'win32') { fs.symlinkSync(path.join(tmp, 'outside.txt'), path.join(work, 'link.txt')); fs.symlinkSync(tmp, path.join(work, 'up')); }
    write(work, { 'big.bin': Buffer.alloc((4 << 20) + 1) });
    const quest = await a.project({ path: work, name: 'Quest' }), out = await a.code(quest);
    assert.deepEqual(Object.keys(out.files).sort(), ['.gitignore', 'README.md', 'art/hero.png', 'index.html', 'new.js', 'notes with space.txt'], JSON.stringify(out.left));
    assert.equal(out.files['index.html'], '<h1>Quest 2</h1>\n', 'an edit that was never saved to git'); assert.deepEqual(Buffer.from(out.files['art/hero.png'].b64, 'base64'), PNG); assert.equal(out.files['notes with space.txt'], 'ü\n');
    for (const f of ['certs/server.key', 'credentials.json', 'big.bin']) assert.ok(out.left.includes(f), `${f} stays, and the sheet can say so: ${out.left}`);
    assert.ok(!JSON.stringify(out).includes(SECRET) && !JSON.stringify(out.files).includes(Buffer.from(SECRET).toString('base64')) && !('from' in out), 'no secret leaves');
    git(work, 'config', 'core.autocrlf', 'true'); write(work, { 'new.js': 'let hp = 3;\r\n' }); assert.equal((await a.code(quest)).files['new.js'], 'let hp = 3;\n', 'Windows line ends stay on Windows');

    // ---------- 2. a repository on GitHub: which files GitHub had, so an edit made here is known from one made there ----------
    git(work, 'config', 'core.autocrlf', 'false'); git(work, 'remote', 'add', 'origin', 'https://github.com/maya/quest.git'); git(work, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
    const gh = await a.code(quest); assert.equal(gh.github, 'maya/quest'); assert.equal(gh.from['index.html'], gitId('<h1>Quest</h1>\n')); assert.ok(gh.from['old.js'] && !('new.js' in gh.from));

    // ---------- 3. a folder without git, and one that holds the tribe itself: its messages never leave as code ----------
    const plain = path.join(tmp, 'work', 'plain'); write(plain, { 'index.html': 'plain', '.env': SECRET }); const pp = await a.project({ path: plain, name: 'Plain' });
    assert.deepEqual(Object.keys((await a.code(pp)).files), ['index.html']);
    const both = path.join(tmp, 'both'); write(both, { 'index.html': 'both' }); git(both, 'init', '-q'); const c = await host(path.join(both, 'tribe'), '--repo', both); servers.push(c.srv);
    await c.me('/chat/general', 'POST', { text: SECRET }); const bc = await c.code((await c.me('/projects')).projects[0].id);
    assert.deepEqual(Object.keys(bc.files || {}), ['index.html'], JSON.stringify(bc).slice(0, 400)); assert.ok(!JSON.stringify(bc).includes(SECRET));

    // ---------- 4. only the host ----------
    const noor = await a.join('Noor'); assert.equal((await a.code(quest, noor)).status, 403); assert.ok(!('code' in (await a.me(`/tribe/copy?one=${quest}`)).projects[0]), 'a saved copy has no code in it');

    // ---------- 5. in parts: a project that does not fit in one request ----------
    const tasks = (from, n) => Array.from({ length: n }, (_, i) => ({ title: `Task ${from + i}` })), first = { draftId: 'm-quest-0001', projects: [{ name: 'Quest', tasks: tasks(0, 300), docs: [], chat: [], parts: 2 }] };
    let r = await b.me('/import/solo', 'POST', first); const q = r.projects[0].id; assert.equal(r.projects[0].tasks, 300, JSON.stringify(r).slice(0, 300));
    const said = async () => (await b.me('/chat/general', 'GET', undefined, q)).messages.filter(m => /^Moved /.test(m.text)).map(m => m.text); assert.deepEqual(await said(), [], 'not said before all of it is here');
    const more = (o, who = b.me) => who('/import/more', 'POST', { draftId: 'm-quest-0001', project: q, ...o });
    r = await more({ part: 1, tasks: tasks(300, 300), docs: [{ title: 'Levels', body: 'One' }] }); assert.deepEqual([r.tasks, r.docs], [600, 1], JSON.stringify(r));
    r = await more({ part: 1, tasks: tasks(300, 300) }); assert.ok(r.again && r.tasks === 600, 'the same part again adds nothing');
    r = await more({ part: 2, chat: [{ by: 'me', text: 'hi' }, { by: 'friend', name: 'Noor', text: 'hello' }], last: true }); assert.deepEqual([r.tasks, r.docs, r.chat], [600, 1, 2]);
    assert.deepEqual(await said(), ['Moved **Quest** over from Maya’s device: 600 tasks, 1 doc and 2 messages.']);
    const there = (await b.me('/tasks', 'GET', undefined, q)).tasks; assert.deepEqual(there.map(t => t.title), tasks(0, 600).map(t => t.title), 'every task, in order'); assert.equal(new Set(there.map(t => t.id)).size, 600);
    r = await b.me('/import/solo', 'POST', first); assert.ok(r.again && r.projects[0].tasks === 600, 'the first request again answers what is here now');
    assert.equal((await more({ part: 3, tasks: tasks(0, 1) }, await b.join('Noor'))).status, 404, 'only the person who is moving it'); assert.equal((await b.me('/import/more', 'POST', { draftId: 'm-other-0001', project: q, part: 1, tasks: tasks(0, 1) })).status, 404);
    assert.equal((await b.me('/tasks', 'GET', undefined, q)).tasks.length, 600);

    // ---------- 6. its code arrives as it was, and is the project's code ----------
    const bring = files => b.me(`/projects/${q}/flint/bring`, 'POST', { name: 'Quest', files, moved: true });
    r = await bring({ ...out.files, '.env': SECRET, 'sub/.gitignore': 'x' }); assert.deepEqual([r.status, r.files.length, r.skipped.sort(), r.linked], [200, 6, ['.env', 'sub/.gitignore'], false], JSON.stringify(r));
    const at = f => fs.readFileSync(path.join(b.repo(q), f)); assert.deepEqual(at('art/hero.png'), PNG); assert.equal(String(at('README.md')), '# Quest, in my own words\n', 'its own README, not a new one'); assert.equal(String(at('.gitignore')), 'dist/\n'); assert.equal(String(at('index.html')), '<h1>Quest 2</h1>\n');
    assert.equal(git(b.repo(q), 'status', '--porcelain'), '', 'saved in git'); const commits = git(b.repo(q), 'rev-list', '--count', 'HEAD');
    r = await bring(out.files); assert.ok(r.again && !r.files.length, JSON.stringify(r)); assert.equal(git(b.repo(q), 'rev-list', '--count', 'HEAD'), commits);
    assert.ok(!fs.existsSync(path.join(b.repo(q), '.env')));
    console.log('move code ok: files as they are now, keys, hidden files, links and the tribe’s own messages stay, only for the host; 600 tasks in three requests arrive once and in order; the code is the project’s code there');
  } finally { servers.forEach(s => s.kill()); await new Promise(r => setTimeout(r, 200)); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} }
})().catch(e => { console.error(e); process.exit(1); });
