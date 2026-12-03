// Per-person previews (docs/TRIBE-AGENTS-SEAMLESS.md wave 3): a change that waits for an OK has its own preview, served
// from that person's line, while the main preview still shows the shared version.
// Usage: node app/test/preview_lines_live_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 7100 + Math.floor(Math.random() * 300), B = `http://127.0.0.1:${PORT}`;
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvlines-'));
  const repo = path.join(dir, 'repo'); fs.mkdirSync(repo); fs.writeFileSync(path.join(repo, 'index.html'), '<h1>shared</h1>');
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: repo }); g('init', '-q', '-b', 'main'); g('add', '-A'); g('commit', '-qm', 'one');
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9', '--repo', repo], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1' }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 150)); } }
    const host = (await (await fetch(B + '/api/bootstrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Maya' }) })).json()).token;
    const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + host };
    const pj = await (await fetch(B + '/api/projects', { headers: H })).json(); const pid = (Array.isArray(pj) ? pj : pj.projects)[0].id; H['X-Project'] = pid;
    let r = await fetch(B + '/api/code/file', { method: 'PUT', headers: H, body: JSON.stringify({ path: 'index.html', text: '<h1>mine</h1>', message: 'mine', wait: true }) }); assert.equal(r.status, 200, await r.text());
    const lv = await (await fetch(B + `/api/projects/${pid}/living`, { headers: H })).json();
    const key = (lv.mine && lv.mine.key) || (lv.waiting[0] && lv.waiting[0].key); assert.ok(key, 'a waiting line: ' + JSON.stringify(lv).slice(0, 300));
    const get = async body => { const t = await (await fetch(B + '/api/preview/token', { method: 'POST', headers: H, body: JSON.stringify(body || {}) })).json(); assert.ok(t.path || t.url, JSON.stringify(t)); const u = new URL(t.path || t.url, B); return (await fetch(B + u.pathname + u.search)).text(); };
    assert.match(await get(), /shared/, 'the main preview is the shared version');
    assert.match(await get({ line: key }), /mine/, 'my version shows my waiting change');
    r = await fetch(B + '/api/preview/token', { method: 'POST', headers: H, body: JSON.stringify({ line: 'nobody-here' }) }); assert.equal(r.status, 404, 'a line that is not waiting is refused');
    r = await fetch(B + '/api/preview/token', { method: 'POST', headers: H, body: JSON.stringify({ line: '../x' }) }); assert.equal(r.status, 404);
    console.log('preview_lines_live_test: passed');
  } finally { srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
