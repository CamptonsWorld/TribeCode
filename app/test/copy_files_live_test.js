// Live check for "Keep a copy on this computer" (docs/TRIBE-AGENTS-SEAMLESS.md wave 2): a tribe with a real repo serves
// versions/latest/tar, and this computer's TribeCode unpacks it into the copy folder on the Desktop.
// Usage: node app/test/copy_files_live_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 7500 + Math.floor(Math.random() * 300), B = `http://127.0.0.1:${PORT}`;
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'copylive-')); fs.mkdirSync(dir + '/Desktop');
  const repo = path.join(dir, 'repo'); fs.mkdirSync(path.join(repo, 'js'), { recursive: true }); fs.writeFileSync(path.join(repo, 'index.html'), 'hi'); fs.writeFileSync(path.join(repo, 'js', 'a.js'), 'x=1');
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: repo }); g('init', '-q'); g('add', '-A'); g('commit', '-qm', 'one');
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9', '--repo', repo], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_DESKTOP: dir + '/Desktop' }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 150)); } }
    const host = (await (await fetch(B + '/api/bootstrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Maya' }) })).json()).token;
    const pj = await (await fetch(B + '/api/projects', { headers: { Authorization: 'Bearer ' + host } })).json(); const list = Array.isArray(pj) ? pj : pj.projects;
    const vr = await fetch(B + '/api/projects/' + list[0].id + '/versions/latest/tar', { headers: { Authorization: 'Bearer ' + host } });
    assert.equal(vr.status, 200); assert.equal(vr.headers.get('content-type'), 'application/x-tar');
    assert.equal((await fetch(B + '/api/projects/' + list[0].id + '/versions/latest/tar')).status, 401, 'members only');
    const tar = Buffer.from(await vr.arrayBuffer());
    let r = await fetch(B + '/api/tribe/desktop/save-files?from=http%3A%2F%2Ffar&project=Game', { method: 'POST', body: tar }); assert.equal(r.status, 409, 'needs the copy folder first');
    r = await fetch(B + '/api/tribe/desktop/save-copy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ copy: { format: 'tribecode-tribe', tribe: { name: 'Pals' }, projects: [{ id: 'x', name: 'Game' }] }, from: 'http://far' }) }); assert.equal(r.status, 200);
    r = await fetch(B + '/api/tribe/desktop/save-files?from=http%3A%2F%2Ffar&project=Game', { method: 'POST', headers: { 'Content-Type': 'application/x-tar' }, body: tar });
    const d = await r.json(); assert.equal(r.status, 200, JSON.stringify(d)); assert.equal(d.written, 2);
    assert.equal(fs.readFileSync(path.join(dir, 'Desktop', 'Pals', 'Game', 'js', 'a.js'), 'utf8'), 'x=1');
    // work in the copy (offline or not), then send it: it waits on the person's own line for an OK
    fs.writeFileSync(path.join(dir, 'Desktop', 'Pals', 'Game', 'js', 'a.js'), 'x=2'); fs.writeFileSync(path.join(dir, 'Desktop', 'Pals', 'Game', 'new.txt'), 'hello');
    const Q = 'from=http%3A%2F%2Ffar&project=Game';
    let ch = await (await fetch(B + '/api/tribe/desktop/changes?' + Q)).json();
    assert.deepEqual(ch.files.map(f => f.path).sort(), ['js/a.js', 'new.txt']);
    for (const f of ch.files) { const w = await fetch(B + '/api/code/file', { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + host, 'X-Project': list[0].id }, body: JSON.stringify({ path: f.path, text: f.text, message: 'mine', wait: true }) }); assert.equal(w.status, 200, await w.text()); }
    r = await fetch(B + '/api/tribe/desktop/sent?' + Q, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ files: ch.files.map(f => ({ path: f.path, hash: f.hash })) }) }); assert.equal(r.status, 200);
    ch = await (await fetch(B + '/api/tribe/desktop/changes?' + Q)).json(); assert.equal(ch.files.length, 0, 'sent once');
    assert.equal(fs.readFileSync(path.join(repo, 'js', 'a.js'), 'utf8'), 'x=1', 'the shared version waits for an OK');
    console.log('copy_files_live_test: passed');
  } finally { srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
