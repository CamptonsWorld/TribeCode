// Your own creations (docs/TRIBE-AGENTS-SEAMLESS.md super wave 6b), on a real tribe server with a real repo: a creation
// lives on its own line and never touches main; only its maker writes it; it is private until shared; its preview shows
// its own files; asking to add puts its new and changed files on the maker's waiting line (nothing deleted from main).
// Usage: node app/test/makes_live_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 7400 + Math.floor(Math.random() * 200), B = `http://127.0.0.1:${PORT}`;
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'makes-'));
  const repo = path.join(dir, 'repo'); fs.mkdirSync(repo); fs.writeFileSync(path.join(repo, 'index.html'), '<h1>shared</h1>'); fs.writeFileSync(path.join(repo, 'keep.txt'), 'keep');
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: repo }).toString().trim(); g('init', '-q', '-b', 'main'); g('add', '-A'); g('commit', '-qm', 'one');
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9', '--repo', repo], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1' }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 150)); } }
    const host = (await (await fetch(B + '/api/bootstrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Maya' }) })).json()).token;
    const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + host };
    const pj = await (await fetch(B + '/api/projects', { headers: H })).json(); const pid = (Array.isArray(pj) ? pj : pj.projects)[0].id; H['X-Project'] = pid;
    const code = (await (await fetch(B + '/api/invites', { method: 'POST', headers: H, body: '{}' })).json()).invite.code;
    const sam = (await (await fetch(B + '/api/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, name: 'Sam' }) })).json()).token;
    const S = { ...H, Authorization: 'Bearer ' + sam };
    const api = async (hd, p, m = 'GET', body) => { const r = await fetch(B + `/api/projects/${pid}/living/makes${p}`, { method: m, headers: hd, ...(body ? { body: JSON.stringify(body) } : {}) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, t }; };
    const mainSha = g('rev-parse', 'main');

    let r = await api(H, '', 'POST', { title: 'Space race', from: 'main' }); assert.equal(r.s, 200, r.t);
    const id = r.j.id; assert.match(id, /^mine\/maya\/space-race$/);
    r = await api(H, '', 'POST', { title: 'Space race', from: 'blank' }); assert.equal(r.j.id, 'mine/maya/space-race-2', 'a second one with the same name gets its own id');
    const [, k, sl] = id.split('/');
    r = await api(H, `/${k}/${sl}/file`, 'PUT', { path: 'index.html', text: '<h1>rockets</h1>' }); assert.equal(r.s, 200, r.t);
    r = await api(H, `/${k}/${sl}/file`, 'PUT', { path: 'ship.js', text: 'go()' }); assert.equal(r.s, 200, r.t);
    assert.equal(g('rev-parse', 'main'), mainSha, 'main never moves');
    assert.equal(fs.readFileSync(path.join(repo, 'index.html'), 'utf8'), '<h1>shared</h1>', 'the working files never change');

    // private until shared
    assert.equal((await api(S, '')).j.shared.length, 0, 'Sam does not see it yet');
    r = await fetch(B + '/api/preview/token', { method: 'POST', headers: S, body: JSON.stringify({ line: id }) }); assert.equal(r.status, 404, 'nor its preview');
    r = await api(S, `/${k}/${sl}/file`, 'PUT', { path: 'index.html', text: 'x' }); assert.equal(r.s, 404, 'nor can Sam write it');
    r = await api(H, `/${k}/${sl}/share`, 'POST', { shared: true }); assert.equal(r.j.shared, true);
    const st = (await api(S, '')).j; assert.equal(st.shared.length, 1); assert.equal(st.shared[0].byName, 'Maya');
    r = await api(S, `/${k}/${sl}/file`, 'PUT', { path: 'index.html', text: 'x' }); assert.equal(r.s, 403, 'shared is not writable by others');
    const tk = await (await fetch(B + '/api/preview/token', { method: 'POST', headers: S, body: JSON.stringify({ line: id }) })).json();
    assert.match(await (await fetch(new URL(tk.path || tk.url, B).href.replace(/^http:\/\/[^/]+/, B))).text(), /rockets/, 'its preview shows its own files');
    const mainTk = await (await fetch(B + '/api/preview/token', { method: 'POST', headers: S, body: '{}' })).json();
    assert.match(await (await fetch(new URL(mainTk.path || mainTk.url, B).href.replace(/^http:\/\/[^/]+/, B))).text(), /shared/, 'the main preview is untouched');

    // ask to add: new and changed files only; the host's rule is everyone, so it goes straight in
    r = await api(H, `/${k}/${sl}/ask`, 'POST', { message: 'Rockets' }); assert.equal(r.s, 200, r.t); assert.equal(r.j.files, 2);
    assert.equal(g('show', 'main:index.html'), '<h1>rockets</h1>'); assert.equal(g('show', 'main:ship.js'), 'go()'); assert.equal(g('show', 'main:keep.txt'), 'keep', 'nothing deleted from main');
    // remove: put aside, not lost
    r = await api(H, `/${k}/${sl}/remove`, 'POST', {}); assert.equal(r.j.removed, true);
    assert.ok(!(await api(H, '')).j.mine.some(x => x.id === id)); assert.match(g('for-each-ref', '--format=%(refname)', 'refs/tribe/discarded'), /space-race/);
    console.log('makes_live_test: passed');
  } finally { srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
