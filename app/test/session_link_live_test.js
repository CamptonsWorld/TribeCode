// Session links (docs/SESSION-LINKS.md), end to end with the real script: a folder on "my computer" becomes a session,
// the folder is the app (no copy), its keys stay in .tribecode-session (git ignores it), friends join, a request card is
// asked and approved, SESSION.md in the folder grows with all of it, and `end` stops the link with the saved host key.
// Usage: node app/test/session_link_live_test.js
'use strict';
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const api = (B, tok) => async (p, method = 'GET', body) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, ...j }; };

(async () => {
  const home = fs.mkdtempSync(path.join(require('./tmpbase'), 'sess-'));
  const folder = path.join(home, 'Desktop', 'UCPS Theater'); fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'index.html'), '<!doctype html><title>UCPS Theater</title><h1>Hello</h1>' + ' '.repeat(300));
  const env = { ...process.env, HOME: home, USERPROFILE: home, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_TEST_FROM: path.join(home, 'none'), TRIBE_TEST_HTML: path.join(home, 'none') };
  const port = 7900 + Math.floor(Math.random() * 60);
  const run = (...a) => execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'session-link.js'), ...a], { env, encoding: 'utf8', timeout: 90_000 });
  let pid = null;
  try {
    const out = run('start', folder, '--name', 'Camp', '--port', String(port), '--detach', '--local');
    assert.match(out, /Friends join with: +http/, out);
    const st = JSON.parse(fs.readFileSync(path.join(folder, '.tribecode-session', 'host.json'), 'utf8')); pid = st.pid;
    assert.ok(st.hostToken, 'the host key is saved in the session folder');
    assert.ok(fs.readFileSync(path.join(folder, '.gitignore'), 'utf8').includes('.tribecode-session/'), 'git ignores the session data');
    assert.ok(fs.existsSync(path.join(folder, '.git')), 'the folder got history');
    assert.equal(execFileSync('git', ['-C', folder, 'ls-files'], { encoding: 'utf8' }).includes('.tribecode-session'), false, 'no keys in git');
    const B = `http://localhost:${port}`, host = api(B, st.hostToken);
    const proj = JSON.parse(fs.readFileSync(path.join(folder, '.tribecode-session', '.tribe', 'projects.json'), 'utf8'))[0]; assert.equal(path.resolve(proj.repo || ''), path.resolve(folder), 'the folder IS the app (no copy)');
    const t = (await host('/testlink')).test; assert.ok(t && t.code, 'a link is running');
    const j = await api(B)('/join', 'POST', { code: t.code, name: 'Gus' }); assert.equal(j.status, 200);
    const gus = api(B, j.token);
    assert.equal((await gus('/chat/general', 'POST', { text: '@flint make the title gold' })).status, 200);
    let card = null; for (let i = 0; i < 40 && !card; i++) { await sleep(250); card = ((await host('/chat/general')).messages || []).find(x => x.by === 'flint' && x.vote); }
    assert.ok(card, 'a request card');
    assert.equal((await host('/chat/general/vote/' + card.id + '/cast', 'POST', { option: 'yes' })).status, 200);
    await sleep(500);
    const md = fs.readFileSync(path.join(folder, 'SESSION.md'), 'utf8');
    assert.match(md, /^# SESSION\.md/, 'a header for AIs'); assert.match(md, /## Session \d{4}-\d\d-\d\d: UCPS Theater/);
    assert.match(md, /Gus joined/); assert.match(md, /\*\*Request\*\* from Gus: "Make the title gold"/); assert.match(md, /\*\*Approved\*\*: "Make the title gold"/);
    assert.ok(!/[A-Za-z0-9_-]{32,}/.test(md), 'no keys in SESSION.md');
    const c = run('claude', folder); assert.match(c, /claude mcp add --transport http tribecode-session/);
    const e = run('end', folder); assert.match(e, /Ended\. 1 guest signed out.*Link running now: none/, e);
    assert.match(fs.readFileSync(path.join(folder, 'SESSION.md'), 'utf8'), /The host ended the session/);
    assert.equal((await gus('/testlink/try')).status, 401, 'the guest is signed out');
    console.log('session_link_live_test: passed');
  } finally { if (pid) try { process.kill(pid); } catch {} }
})().catch(e => { console.error(e); process.exit(1); });
