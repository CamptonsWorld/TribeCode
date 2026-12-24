// The preview shows what the tribe made (server/preview.js, server/designfiles.js): a project with no page in its code
// shows the app from App Creator, else the website from the website designer. Checks both kinds of project (no code
// folder at all, and a code folder with no page yet), that open previews hear about a save, that nothing else in the
// folder is served, that those pages are changed in their editor and never on the page, that a review copy shows them as
// well, and that a page in the code wins.
// Usage: node app/test/preview_made_live_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 7300 + Math.floor(Math.random() * 280), B = `http://127.0.0.1:${PORT}`;
const S = require('../ui/sitecfg.js'), A = require('../ui/appcreator-core.js');
const site = name => { const c = S.normalize({ name }); c.name = name; c.pages[0].blocks = [{ id: 'b1', type: 'hero', props: { title: name } }]; return S.normalize(c); };
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvmade-')), code = path.join(dir, 'code'); fs.mkdirSync(code); fs.writeFileSync(path.join(code, 'README.md'), '# Notes\n');
  for (const a of [['init', '-q'], ['add', '-A'], ['-c', 'user.name=Maya', '-c', 'user.email=maya@example.com', 'commit', '-qm', 'Notes']]) execFileSync('git', a, { cwd: code });
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_RELAY: 'off', TRIBE_DESIGNFILES_MS: '30' }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 150)); } }
    let tok = '', pid = '';
    const api = async (p, method = 'GET', body) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...(pid ? { 'X-Project': pid } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
    const until = async (fn, what) => { for (let i = 0; i < 100; i++) { const v = await fn(); if (v) return v; await new Promise(r => setTimeout(r, 60)); } throw new Error('waited too long for ' + what); };
    const status = async () => (await api('/preview')).preview, link = async () => (await api('/preview/token', 'POST', {})).path;
    const open = async (rel = '') => { const r = await fetch(B + (await link()) + rel, { redirect: 'manual' }); return { status: r.status, type: r.headers.get('content-type') || '', csp: r.headers.get('content-security-policy') || '', text: await r.text() }; };
    const beat = async () => Number((await (await fetch(B + (await link()) + '__tribe/live?poll=1')).text()).slice(1));
    tok = (await api('/bootstrap', 'POST', { name: 'Maya' })).token; pid = (await api('/projects')).projects[0].id;
    const mine = path.join(dir, 'tribe', 'projects', pid);

    // ---- a project with no code folder: nothing made yet
    let s = await status(); assert.deepEqual([s.hasRepo, s.hasIndex, s.made], [false, false, null], JSON.stringify(s));
    let r = await open(); assert.equal(r.status, 404); assert.match(r.text, /No index\.html yet/);

    // ---- a website: it shows, sandboxed like any preview, and a later save reaches the pages that are open
    r = await api(`/projects/${pid}/site-config`, 'PUT', { config: site('Lantern Bakery'), base: 0 }); assert.equal(r.status, 200, JSON.stringify(r));
    s = await until(async () => { const x = await status(); return x.made && x; }, 'the website to show'); assert.deepEqual([s.made, s.hasRepo, s.hasIndex], ['site', false, false], 'made is its own answer: the code still has no page');
    r = await open(); assert.equal(r.status, 200); assert.match(r.text, /Lantern Bakery/); assert.match(r.csp, /^sandbox /); assert.match(r.text, /data-tribe-preview/, 'live reload is in the page');
    const was = await beat(), rev = (await api(`/projects/${pid}/site-config`)).rev;
    await api(`/projects/${pid}/site-config`, 'PUT', { config: site('Ember Bakery'), base: rev });
    await until(async () => (await beat()) > was, 'open previews to hear about the save'); assert.match((await open()).text, /Ember Bakery/);

    // ---- only the website is served, not the rest of the project's folder
    fs.writeFileSync(path.join(mine, 'private-notes.md'), 'not for the preview'); fs.writeFileSync(path.join(mine, 'site', '.env'), 'KEY=1');
    for (const p of ['../private-notes.md', '%2e%2e/private-notes.md', '..%2fprivate-notes.md', '.env', 'private-notes.md']) { r = await open(p); assert.ok(r.status === 403 || r.status === 404, p + ' -> ' + r.status); assert.ok(!/not for the preview|KEY=1/.test(r.text), p); }

    // ---- it changes in the designer, not on the page: no edit writes over it, and Flint doesn't start a second website
    const before = fs.readFileSync(path.join(mine, 'site', 'index.html'), 'utf8');
    for (const [what, body] of [['edit', { before: 'Ember Bakery', after: 'Hacked', tag: 'h1' }], ['props', { pick: { tag: 'h1', text: 'Ember Bakery' }, set: { color: '#ff0000' } }], ['flint', { ask: 'make it bigger', pick: { tag: 'h1', text: 'Ember Bakery' } }]]) {
      r = await api('/preview/' + what, 'POST', { href: await link(), ...body }); assert.equal(r.status, 409, what + ': ' + JSON.stringify(r)); assert.match(r.error, /website designer/); }
    assert.equal(fs.readFileSync(path.join(mine, 'site', 'index.html'), 'utf8'), before, 'the page is as the designer wrote it');
    r = await api(`/projects/${pid}/website/flint`, 'POST', { ask: 'make the headline say Hello' }); assert.equal(r.status, 409, JSON.stringify(r)); assert.match(r.error, /website designer/);
    r = (await api(`/projects/${pid}/website`)).website; assert.equal(r.gen.draft, null, 'no second website'); assert.equal(r.started.kind, 'designer'); assert.ok(r.previewUrl);

    // ---- an app as well: the app is what runs
    r = await api(`/projects/${pid}/app-config`, 'PUT', { config: A.normalize(A.template('habits')), base: 0 }); assert.equal(r.status, 200, JSON.stringify(r));
    await until(async () => (await status()).made === 'app', 'the app to show'); r = await open(); assert.equal(r.status, 200); assert.match(r.text, /app\.js/); assert.equal((await open('app.js')).status, 200, 'the app\'s own files load');
    r = await api('/preview/edit', 'POST', { href: await link(), before: 'x', after: 'y' }); assert.equal(r.status, 409); assert.match(r.error, /App Creator/);

    // ---- a friend who joins sees the same
    const inv = (await api('/invites', 'POST', { role: 'builder' })).invite, host = tok; tok = ''; r = await api('/join', 'POST', { name: 'Noor', code: inv.code }); tok = r.token; assert.ok(tok && tok !== host, 'joined: ' + JSON.stringify(r));
    s = await status(); assert.equal(s.made, 'app'); assert.equal((await open()).status, 200); tok = host;

    // ---- a project with a code folder but no page in it: the same website shows, until the code has a page
    const p2 = await api('/projects', 'POST', { name: 'Fern Cafe', path: code }); pid = (p2.project || p2).id; assert.ok(pid, JSON.stringify(p2));
    s = await status(); assert.deepEqual([s.hasRepo, s.hasIndex, s.made], [true, false, null], JSON.stringify(s));
    await api(`/projects/${pid}/site-config`, 'PUT', { config: site('Fern Cafe'), base: 0 });
    s = await until(async () => { const x = await status(); return x.made && x; }, 'the second website'); assert.deepEqual([s.made, s.hasRepo, s.hasIndex, s.root], ['site', true, false, null]); assert.match((await open()).text, /Fern Cafe/);
    // a review copy of it shows the website too, and the copy's own page once it has one; the live one stays as it is
    const mk = await api(`/projects/${pid}/living/makes`, 'POST', { title: 'Bigger hero', from: 'main' }), copy = mk.make || mk.creation || mk; assert.equal(mk.status, 200, JSON.stringify(mk));
    const seen = async () => (await fetch(B + (await api('/preview/token', 'POST', { line: copy.id })).path)).text();
    assert.match(await seen(), /Fern Cafe/); r = await api(`/projects/${pid}/living/makes/${copy.key}/${copy.slug}/file`, 'PUT', { path: 'index.html', text: '<h1>The copy</h1>' }); assert.equal(r.status, 200, JSON.stringify(r));
    assert.match(await seen(), /The copy/); assert.match((await open()).text, /Fern Cafe/);

    const heard = await beat(); fs.writeFileSync(path.join(code, 'index.html'), '<h1>From the code</h1>');
    await until(async () => (await beat()) > heard, 'open previews to hear about the first page in the code');
    s = await status(); assert.deepEqual([s.made, s.hasIndex, s.root], [null, true, '.']); assert.match((await open()).text, /From the code/); assert.equal((await api('/preview/edit', 'POST', { href: await link(), before: 'From the code', after: 'Edited here', tag: 'h1' })).status, 200, 'the code\'s own page is still edited in place');
    // a folder the host picked stays the answer, page or no page
    r = await api('/preview/settings', 'PUT', { root: 'dist' }); assert.equal(r.status, 200, JSON.stringify(r)); s = await status(); assert.deepEqual([s.made, s.root], [null, 'dist']); assert.equal((await open()).status, 404);
    console.log('preview_made_live_test: passed');
  } finally { srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
