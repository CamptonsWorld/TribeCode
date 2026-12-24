// Review copies (docs/REVIEW-COPIES.md), on a real tribe server with a real repo: a copy at its own link never touches the
// live app; it goes live only when every person says yes; a change to the copy clears earlier answers; "not yet" says why
// in the chat; its maker brings in the live app's latest; when both changed the same lines nothing changes.
// Usage: node app/test/review_copies_live_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const lf = s => s.replace(/\r\n/g, '\n');   // git on Windows may write the live files with CRLF (core.autocrlf)
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 7700 + Math.floor(Math.random() * 200), B = `http://127.0.0.1:${PORT}`;
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reviews-'));
  const repo = path.join(dir, 'repo'); fs.mkdirSync(repo); fs.writeFileSync(path.join(repo, 'index.html'), '<h1>stage</h1>\n'); fs.writeFileSync(path.join(repo, 'keep.txt'), 'keep');
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: repo }).toString().trim(); g('init', '-q', '-b', 'main'); g('add', '-A'); g('commit', '-qm', 'one');
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9', '--repo', repo], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1' }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 150)); } }
    const host = (await (await fetch(B + '/api/bootstrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Campton' }) })).json()).token;
    const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + host };
    const pj = await (await fetch(B + '/api/projects', { headers: H })).json(); const pid = (Array.isArray(pj) ? pj : pj.projects)[0].id; H['X-Project'] = pid;
    const join = async name => { const code = (await (await fetch(B + '/api/invites', { method: 'POST', headers: H, body: '{}' })).json()).invite.code; const tk = (await (await fetch(B + '/api/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, name }) })).json()).token; return { ...H, Authorization: 'Bearer ' + tk }; };
    const D = await join('Dani'), J = await join('Jen');
    const api = async (hd, p, m = 'GET', body) => { const r = await fetch(B + `/api/projects/${pid}${p}`, { method: m, headers: hd, ...(body ? { body: JSON.stringify(body) } : {}) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, t }; };
    const chat = async () => ((await (await fetch(B + '/api/chat/general?limit=50', { headers: H })).json()).messages || []).map(m => m.text).join('\n');
    const mainSha = g('rev-parse', 'main');

    // Dani makes a copy and changes it: the live app never moves
    let r = await api(D, '/reviews', 'POST', { title: 'Bigger stage' }); assert.equal(r.s, 200, r.t);
    const id = r.j.id, [, k, sl] = id.split('/'), rv = op => `/reviews/${k}/${sl}/${op}`;
    r = await api(D, `/living/makes/${k}/${sl}/file`, 'PUT', { path: 'index.html', text: '<h1>BIG stage</h1>\n' }); assert.equal(r.s, 200, r.t);
    assert.equal(g('rev-parse', 'main'), mainSha, 'main never moves'); assert.equal(fs.readFileSync(path.join(repo, 'index.html'), 'utf8'), '<h1>stage</h1>\n', 'the live files never change');
    r = await api(J, '/reviews'); assert.equal(r.j.copies.length, 0, 'Jen does not see a copy still being made');
    r = await api(D, rv('vote'), 'POST', { vote: 'up' }); assert.equal(r.s, 409, 'no votes before it is up for review: ' + r.t);
    r = await api(J, rv('ready'), 'POST', {}); assert.equal(r.s, 404, 'only its maker puts it up (Jen cannot even see it yet)');

    // up for review: everyone sees it, at its own link, beside the live one
    r = await api(D, rv('ready'), 'POST', { note: 'Easier to see from the back row' }); assert.equal(r.s, 200, r.t); assert.equal(r.j.status, 'open'); assert.equal(r.j.need, 3, 'Campton, Dani and Jen all decide');
    assert.match(await chat(), /Dani put “Bigger stage” up for review: Easier to see/);
    r = await api(J, '/reviews'); assert.equal(r.j.copies.length, 1); assert.deepEqual(r.j.copies[0].files.map(f => f.path), ['index.html']);
    const tk = await (await fetch(B + '/api/preview/token', { method: 'POST', headers: J, body: JSON.stringify({ line: id }) })).json();
    assert.match(await (await fetch(B + (tk.path || new URL(tk.url).pathname))).text(), /BIG stage/, 'the copy plays at its own link');

    // two of three said yes: still not live
    r = await api(D, rv('vote'), 'POST', { vote: 'up' }); assert.equal(r.j.ups, 1);
    r = await api(H, rv('vote'), 'POST', { vote: 'up' }); assert.equal(r.j.ups, 2); assert.equal(r.j.everyone, false);
    r = await api(H, rv('promote'), 'POST', {}); assert.equal(r.s, 409, 'cannot go live while Jen has not said yes'); assert.match(r.j.error, /Jen/);
    assert.equal(g('rev-parse', 'main'), mainSha);
    // not yet, with a note: the chat hears why
    r = await api(J, rv('vote'), 'POST', { vote: 'down', note: 'The curtain covers the title' }); assert.equal(r.j.everyone, false);
    assert.match(await chat(), /Jen says not yet on “Bigger stage”: The curtain covers the title/);
    // Dani changes the copy: every earlier answer is cleared (nobody approves what they never saw)
    r = await api(D, `/living/makes/${k}/${sl}/file`, 'PUT', { path: 'index.html', text: '<h1>BIG stage, curtain up</h1>\n' }); assert.equal(r.s, 200, r.t);
    r = await api(D, '/reviews'); assert.equal(r.j.copies[0].ups, 0, 'a change clears the answers'); assert.ok(r.j.copies[0].votes.every(v => v.vote === null));
    // everyone says yes: it goes live on the last yes
    await api(D, rv('vote'), 'POST', { vote: 'up' }); await api(H, rv('vote'), 'POST', { vote: 'up' });
    r = await api(J, rv('vote'), 'POST', { vote: 'up' }); assert.equal(r.s, 200, r.t); assert.equal(r.j.promoted && r.j.promoted.promoted, true, 'live on the last yes: ' + r.t);
    assert.equal(g('show', 'main:index.html'), '<h1>BIG stage, curtain up</h1>'); assert.equal(lf(fs.readFileSync(path.join(repo, 'index.html'), 'utf8')), '<h1>BIG stage, curtain up</h1>\n', 'the live files changed');
    assert.equal(g('show', 'main:keep.txt'), 'keep'); assert.match(g('log', '-1', '--format=%s', 'main'), /Bigger stage: everyone said yes \(Campton, Dani, Jen\)|everyone said yes/);
    assert.match(await chat(), /“Bigger stage” is live now/);
    assert.match(g('for-each-ref', '--format=%(refname)', 'refs/tribe/promoted'), /bigger-stage/, 'the copy is kept aside, not lost');
    r = await api(D, rv('vote'), 'POST', { vote: 'up' }); assert.equal(r.s, 404, 'a live copy is done');

    // a plain folder without git: the copy starts from the files as they are now, also before anything was saved in the app
    const plain = path.join(dir, 'plain'); fs.mkdirSync(plain); fs.writeFileSync(path.join(plain, 'index.html'), '<h1>one owl</h1>\n'); fs.writeFileSync(path.join(plain, '.env'), 'KEY=1');
    const P2 = { ...H, 'X-Project': (await (await fetch(B + '/api/projects', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Lantern', path: plain }) })).json()).project.id };
    const copy = async title => { const c = await (await fetch(B + `/api/projects/${P2['X-Project']}/reviews`, { method: 'POST', headers: P2, body: JSON.stringify({ title }) })).json(); const t = await (await fetch(B + '/api/preview/token', { method: 'POST', headers: P2, body: JSON.stringify({ line: c.id }) })).json(); return (await fetch(B + (t.path || new URL(t.url).pathname))).text(); };
    assert.match(await copy('One'), /one owl/, 'not an empty page');
    fs.writeFileSync(path.join(plain, 'index.html'), '<h1>two owls</h1>\n'); assert.match(await copy('Two'), /two owls/, 'with what another editor changed since');
    assert.ok(!execFileSync('git', ['--git-dir', path.join(plain, '.tribe', 'history'), 'ls-tree', '-r', '--name-only', 'main']).toString().includes('.env'), 'and never a key');

    // bring in the latest, and the same lines changed on both sides
    r = await api(D, '/reviews', 'POST', { title: 'Lights' }); const id2 = r.j.id, [, k2, s2] = id2.split('/'), rv2 = op => `/reviews/${k2}/${s2}/${op}`;
    await api(D, `/living/makes/${k2}/${s2}/file`, 'PUT', { path: 'lights.js', text: 'on()' });
    fs.writeFileSync(path.join(repo, 'notes.txt'), 'from the live side'); g('add', '-A'); g('commit', '-qm', 'live note');
    r = await api(D, '/reviews'); assert.equal(r.j.copies.find(c => c.id === id2).behind, 1, 'the copy is one live version behind');
    r = await api(J, rv2('refresh'), 'POST', {}); assert.ok([403, 404].includes(r.s), 'only its maker brings in the latest');
    r = await api(D, rv2('refresh'), 'POST', {}); assert.equal(r.s, 200, r.t); assert.equal(r.j.refreshed, true);
    r = await api(D, '/reviews'); const c2 = r.j.copies.find(c => c.id === id2); assert.equal(c2.behind, 0); assert.deepEqual(c2.files.map(f => f.path), ['lights.js'], 'the latest came in; only its own change is left');
    await api(D, `/living/makes/${k2}/${s2}/file`, 'PUT', { path: 'index.html', text: '<h1>dim</h1>\n' });
    fs.writeFileSync(path.join(repo, 'index.html'), '<h1>bright</h1>\n'); g('add', '-A'); g('commit', '-qm', 'live title');
    const before = g('rev-parse', 'main');
    await api(D, rv2('ready'), 'POST', {}); await api(D, rv2('vote'), 'POST', { vote: 'up' }); await api(H, rv2('vote'), 'POST', { vote: 'up' });
    r = await api(J, rv2('vote'), 'POST', { vote: 'up' }); assert.equal(r.j.promoted.promoted, false); assert.deepEqual(r.j.promoted.conflict.files, ['index.html']);
    assert.equal(g('rev-parse', 'main'), before, 'nothing changed on a conflict'); assert.equal(fs.readFileSync(path.join(repo, 'index.html'), 'utf8'), '<h1>bright</h1>\n');
    assert.equal(g('status', '--porcelain'), '', 'the live folder is left clean');
    r = await api(D, rv2('refresh'), 'POST', {}); assert.equal(r.s, 409, 'refresh says the same lines changed'); assert.match(r.j.error, /index\.html/);
    console.log('review_copies_live_test: passed');
  } finally { srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
