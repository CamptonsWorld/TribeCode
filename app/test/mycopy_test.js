// A copy on your own computer, and your own line on GitHub (server/mycopy.js, wave 6 of
// docs/AI-HELPERS-AND-OVERSIGHT.md), against a fake GitHub (fakegithub.js):
//  1 a project that is not on GitHub says so, names the owner, and makes no line;
//  2 once it is on GitHub every member sees its address, the GitHub Desktop link and the line for a terminal;
//  3 a member with no GitHub link of their own is asked to connect first;
//  4 with their own link the line people/<name> is made from the main version, as them, and making it twice is fine;
//  5 an AI helper and a spectator-style caller get no line; no answer carries a sign-in.
// Usage: node app/test/mycopy_test.js
'use strict';
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 7800 + Math.floor(Math.random() * 60), B = `http://127.0.0.1:${PORT}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let n = 0; const ok = (c, m) => { n++; if (!c) throw new Error('FAIL: ' + m); };
(async () => {
  const fake = await require('./fakegithub').start(0), GHAPI = `http://127.0.0.1:${fake.address().port}`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mycopy-'));
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_GITHUB_API: GHAPI, TRIBE_GITHUB_GIT: path.join(dir, 'gh'), TRIBE_CLAUDE_BIN: path.join(dir, 'none') }, stdio: 'ignore' });
  for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); break; } catch { await sleep(150); } }
  try {
    const boot = await (await fetch(B + '/api/bootstrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Camp' }) })).json();
    const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + boot.token };
    const call = async (hd, p, m = 'GET', body) => { const r = await fetch(B + '/api' + p, { method: m, headers: hd, ...(body ? { body: JSON.stringify(body) } : {}) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, t }; };
    const join = async name => { const code = (await call(H, '/invites', 'POST', {})).j.invite.code; const j = (await call({ 'Content-Type': 'application/json' }, '/join', 'POST', { code, name })).j; return { id: j.member.id, H: { ...H, Authorization: 'Bearer ' + j.token } }; };
    const pid = ((await call(H, '/projects')).j.projects || [])[0].id;
    const M = `/projects/${pid}/mycopy`;
    const dani = await join('Dani Lee');

    // 1
    let r = await call(dani.H, M);
    ok(r.s === 200 && r.j.onGitHub === false && r.j.owner === 'Camp' && !r.j.line && !r.j.url, 'not on GitHub: said plainly, with the owner\'s name: ' + r.t);
    r = await call(dani.H, M + '/line', 'POST');
    ok(r.s === 409 && /not on GitHub yet/.test(r.t) && /Camp/.test(r.t), 'no line for a project that is not on GitHub');

    // the owner links GitHub and turns the backup on; the main version exists there
    r = await call(H, '/github/token', 'POST', { token: 'ghp_CamptonsWorld_' + 'x'.repeat(24) }); ok(r.s === 200, 'the owner links GitHub: ' + r.t);
    fs.mkdirSync(path.join(dir, 'gh', 'CamptonsWorld'), { recursive: true });
    require('node:child_process').execFileSync('git', ['init', '-q', '--bare', '-b', 'main', path.join(dir, 'gh', 'CamptonsWorld', 'Game.git')]);
    r = await call(H, `/projects/${pid}/sync`, 'PUT', { kind: 'github', repo: 'CamptonsWorld/Game', branch: 'main' }); ok(r.s === 200, 'the project is put on GitHub: ' + r.t.slice(0, 200));
    await fetch(GHAPI + '/_fake/inject', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ line: 'main', path: 'index.html', text: '<h1>Game</h1>', login: 'CamptonsWorld' }) });

    // 2 + 3
    r = await call(dani.H, M);
    ok(r.j.onGitHub && r.j.repo === 'CamptonsWorld/Game' && r.j.url === 'https://github.com/CamptonsWorld/Game', 'a member sees where it is on GitHub: ' + r.t);
    ok(r.j.desktop === 'x-github-client://openRepo/https://github.com/CamptonsWorld/Game' && r.j.clone === 'git clone https://github.com/CamptonsWorld/Game.git', 'with the GitHub Desktop link and the terminal line');
    ok(r.j.linked === false && r.j.line && r.j.line.name === 'people/dani-lee' && r.j.line.onGitHub === false, 'her line has a name and is not on GitHub yet');
    r = await call(dani.H, M + '/line', 'POST');
    ok(r.s === 409 && /Connect your own GitHub first/.test(r.t), 'no line without her own GitHub link (never the owner\'s)');
    let st = await (await fetch(GHAPI + '/_fake/state')).json();
    ok(!Object.keys(st.refs).some(k => /^people\//.test(k)), 'nothing was made on GitHub');

    // 4
    r = await call(dani.H, '/github/token', 'POST', { token: 'ghp_DaniDownloads_' + 'y'.repeat(24) }); ok(r.s === 200, 'Dani links her GitHub');
    r = await call(dani.H, M + '/line', 'POST');
    ok(r.s === 200 && r.j.line.onGitHub === true && r.j.line.made === true, 'her line is made: ' + r.t);
    ok(r.j.line.url === 'https://github.com/CamptonsWorld/Game/tree/people/dani-lee' && r.j.line.ask === 'https://github.com/CamptonsWorld/Game/compare/main...people/dani-lee?expand=1', 'with where to see it and where to ask to bring it in');
    ok(r.j.line.checkout === 'git fetch origin && git switch people/dani-lee', 'and the line for a terminal');
    st = await (await fetch(GHAPI + '/_fake/state')).json();
    ok(st.refs['people/dani-lee'] === st.refs.main, 'it starts at the main version');
    ok(st.writes.some(w => w.line === 'people/dani-lee' && w.login === 'DaniDownloads'), 'and was made with her own sign-in: ' + JSON.stringify(st.writes));
    r = await call(dani.H, M + '/line', 'POST'); ok(r.s === 200 && r.j.line.onGitHub && !r.j.line.made, 'asking again changes nothing');
    r = await call(dani.H, M); ok(r.j.linked === true && r.j.line.onGitHub === true, 'and it shows as there afterwards');
    ok(!/ghp_/.test(r.t), 'no sign-in in any answer');

    // 5
    const inv = (await call(H, '/invite-agent', 'POST', { kind: 'cursor', preset: 'build' })).j;
    const AH = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + inv.token };
    r = await call(AH, M); ok(r.s === 200 && r.j.line === null && r.j.canLine === false, 'an AI helper has no line of its own here: ' + r.t.slice(0, 160));
    r = await call(AH, M + '/line', 'POST'); ok(r.s === 403 || r.s === 401, 'and cannot make one (' + r.s + ')');
    r = await call({ 'Content-Type': 'application/json' }, M); ok(r.s === 401, 'members only');
    console.log(`mycopy_test: ${n} checks passed`);
  } finally { srv.kill(); fake.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }
})().catch(e => { console.error(e.message); process.exit(1); });
