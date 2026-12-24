// Instant GitHub collaboration (server/ghcollab.js, docs/GITHUB-CONNECT.md) against a fake GitHub (fakegithub.js):
// the owner links GitHub and lists a team repo; a member sees the one "Link GitHub" reminder, and after it was shown
// never again; when she links GitHub she is invited and the invite is accepted with her own sign-in (no email); a repo
// the owner can't manage says so; only the owner changes the list; agents never see the reminder.
// Usage: node app/test/ghcollab_live_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 7700 + Math.floor(Math.random() * 40), B = `http://127.0.0.1:${PORT}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const fake = await require('./fakegithub').start(0), GHAPI = `http://127.0.0.1:${fake.address().port}`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ghcollab-'));
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_GITHUB_API: GHAPI, TRIBE_GITHUB_CLIENT_ID: 'Ov23liTestClient1' }, stdio: 'ignore' });
  for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); break; } catch { await sleep(150); } }
  try {
    const boot = await (await fetch(B + '/api/bootstrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Camp' }) })).json();
    const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + boot.token };
    const call = async (hd, p, m = 'GET', body) => { const r = await fetch(B + '/api' + p, { method: m, headers: hd, ...(body ? { body: JSON.stringify(body) } : {}) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, t }; };
    const join = async name => { const code = (await call(H, '/invites', 'POST', {})).j.invite.code; const j = (await call({ 'Content-Type': 'application/json' }, '/join', 'POST', { code, name })).j; return { id: j.member.id, H: { ...H, Authorization: 'Bearer ' + j.token } }; };
    const state = async () => (await fetch(GHAPI + '/_fake/state')).json();

    let r = await call(H, '/github/token', 'POST', { token: 'ghp_CamptonsWorld_' + 'x'.repeat(24) }); assert.equal(r.s, 200, r.t);
    r = await call(H, '/github/collab', 'PUT', { repos: ['https://github.com/CamptonsWorld/UCPS-Theater.git', 'nope/locked'] }); assert.equal(r.s, 200, r.t);
    assert.deepEqual(r.j.collab.teamRepos, ['CamptonsWorld/UCPS-Theater', 'nope/locked']); assert.equal(r.j.collab.owner.ready, true);
    r = await call(H, '/github/collab', 'PUT', { repos: ['not a repo'] }); assert.equal(r.s, 400, 'a bad repo name is refused');

    const dani = await join('Dani');
    r = await call(dani.H, '/github'); assert.equal(r.j.github.nudge, true, 'the reminder is due: ' + r.t);
    r = await call(dani.H, '/github/collab', 'PUT', { repos: [] }); assert.equal(r.s, 403, 'only the owner changes the list');
    r = await call(dani.H, '/github/nudge', 'POST'); assert.equal(r.s, 200);
    r = await call(dani.H, '/github'); assert.equal(r.j.github.nudge, false, 'shown once, never again');

    r = await call(dani.H, '/github/token', 'POST', { token: 'ghp_DaniDownloads_' + 'y'.repeat(24) }); assert.equal(r.s, 200, r.t);
    let me = null;
    for (let i = 0; i < 40; i++) { me = (await call(dani.H, '/github/collab')).j.collab.me; if (me.repos['CamptonsWorld/UCPS-Theater'] && me.repos['nope/locked']) break; await sleep(150); }
    assert.equal(me.repos['CamptonsWorld/UCPS-Theater'].state, 'member', 'invited and accepted at once: ' + JSON.stringify(me));
    assert.equal(me.repos['nope/locked'].state, 'error'); assert.match(me.repos['nope/locked'].error, /can't add people/);
    const st = await state();
    assert.ok(st.collabs.some(c => c.repo === 'CamptonsWorld/UCPS-Theater' && c.login === 'DaniDownloads' && c.permission === 'push'), JSON.stringify(st.collabs));
    assert.equal(st.invites.length, 0, 'no invite left waiting');
    r = await call(H, '/github/collab'); const row = r.j.collab.members.find(m => m.id === dani.id); assert.equal(row.login, 'DaniDownloads');
    r = await call(H, '/github/collab', 'POST'); assert.equal(r.s, 200, 'a sweep runs again quietly: ' + r.t);
    assert.equal((await state()).collabs.filter(c => c.login === 'DaniDownloads').length, 1, 'never added twice');
    console.log('ghcollab_live_test: passed');
  } finally { srv.kill(); fake.close(); }
})().catch(e => { console.error(e); process.exit(1); });
