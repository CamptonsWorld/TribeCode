// Whoever leaves the tribe comes off its code on GitHub (server/ghcollab.js, docs/SCAN-FIXES.md section 5), against the
// stand-in GitHub (fakegithub.js):
//   1. on: people get the repos of the projects they can open, plus the team code; a guest pass gets none; three people
//      linking GitHub at once are all remembered
//   2. off: removed, left, out of a project, made a spectator, a changed GitHub name; their saved sign-in is deleted
//   3. someone the owner added by hand stays, and is on the owner's list: "Take them off", "They can stay"
//   4. trouble: GitHub is away (tried again), refuses (the owner signs in better), still lets them in (an organization)
//   5. odd cases: one GitHub account for two people, two accounts for one, an invitation nobody accepted, leaving while
//      GitHub is still busy adding or signing in
//   6. after an update: people added or gone before TribeCode kept this list, and a job this computer didn't finish
//   7. a session tribe's friend is on the code until the link ends
// Usage: node app/test/ghcollab_leave_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 7760 + Math.floor(Math.random() * 40) + (Number(process.env.TRIBE_PORT_OFFSET) || 0), B = `http://127.0.0.1:${PORT}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const token = login => `ghp_${login}_` + 'k'.repeat(24);

(async () => {
  const fake = await require('./fakegithub').start(0), GH = `http://127.0.0.1:${fake.address().port}`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ghleave-')), T = path.join(dir, 'tribe');
  const file = rel => path.join(T, '.tribe', rel), json = rel => JSON.parse(fs.readFileSync(file(rel), 'utf8')), put = (rel, v) => fs.writeFileSync(file(rel), JSON.stringify(v));
  let srv = null, H = null;
  const boot = async (env = {}) => {
    srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', T, '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_RELAY: 'off', TRIBE_ACCOUNTS: '1', TRIBE_GITHUB_API: GH, TRIBE_GITHUB_CLIENT_ID: 'Ov23liTestClient1', ...env }, stdio: process.env.SHOW ? 'inherit' : 'ignore' });
    for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); return; } catch { await sleep(100); } }
    throw new Error('the tribe did not start');
  };
  const stop = () => new Promise(r => { srv.once('exit', r); srv.kill(); });
  const call = async (hd, p, m = 'GET', body) => { const r = await fetch(B + '/api' + p, { method: m, headers: hd, ...(body ? { body: JSON.stringify(body) } : {}) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, t }; };
  const ok = async (...a) => { const r = await call(...a); assert.equal(r.s, 200, `${a[2] || 'GET'} ${a[1]}: ${r.t}`); return r.j; };
  const gh = (p, body) => fetch(GH + '/_fake/' + p, { method: 'POST', body: JSON.stringify(body) });
  const github = async () => (await fetch(GH + '/_fake/state')).json();
  const on = async login => (await github()).collabs.filter(c => c.login === login).map(c => c.repo).sort();
  const until = async (what, fn, ms = 9000) => { let v; for (const end = Date.now() + ms; Date.now() < end; await sleep(60)) { v = await fn(); if (v) return v; } throw new Error('never happened: ' + what + ' ' + JSON.stringify(json('github-collab.json'), null, 1)); };
  const off = (login, but = []) => until(`${login} is on ${but.join(', ') || 'nothing'}`, async () => JSON.stringify(await on(login)) === JSON.stringify(but));
  let ip = 0;   // everyone joins from an address of their own: ten joins a minute from one is a flood
  const join = async (name, invite = {}) => {
    const code = (await ok(H, '/team/invites', 'POST', invite)).invite.code, j = await ok({ 'Content-Type': 'application/json', 'x-forwarded-for': `203.0.113.${++ip}` }, '/join', 'POST', { code, name });
    return { id: j.member.id, H: { ...H, Authorization: 'Bearer ' + j.token } };
  };
  const link = async (who, login, repos) => { await ok(who.H, '/github/token', 'POST', { token: token(login) }); if (repos) await off(login, repos); };
  const left = async () => (await ok(H, '/github/collab')).collab.left;
  const remove = who => ok(H, '/team/remove', 'POST', { member: who.id });
  const signIn = who => fs.existsSync(file(`secrets/${who.id}.json`));
  const ALL = ['camp/secret', 'camp/skate', 'camp/tools'];
  try {
    await boot();
    const first = await (await fetch(B + '/api/bootstrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Camp' }) })).json();
    H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + first.token };
    const projects = (await ok(H, '/projects')).projects, app = projects[0].id;
    const secret = (await ok(H, '/projects', 'POST', { name: 'Secret plans' })).project.id;
    await ok(H, '/github/token', 'POST', { token: token('camp') });

    // ---- 1. on
    const maya = await join('Maya'), sam = await join('Sam'), rae = await join('Rae', { project: app });
    await gh('collab', { repo: 'camp/skate', login: 'sam' });
    await gh('web', { slow: 40 });
    await Promise.all([link(maya, 'maya'), link(sam, 'sam'), link(rae, 'rae')]);   // before there is any code: nothing to add them to
    await ok(H, `/projects/${app}/sync`, 'PUT', { kind: 'github', repo: 'camp/skate' });
    await off('maya', ['camp/skate']); await off('rae', ['camp/skate']);
    await ok(H, `/projects/${secret}/sync`, 'PUT', { kind: 'github', repo: 'camp/secret' });
    await ok(H, '/github/collab', 'PUT', { repos: ['camp/tools'] });
    await off('maya', ALL); await off('sam', ALL); await off('rae', ['camp/skate', 'camp/tools']);
    await gh('web', { slow: 0 });
    let members = json('github-collab.json').members;
    assert.equal(members[maya.id].repos['camp/skate'].by, 'tribe'); assert.equal(members[sam.id].repos['camp/skate'].by, 'before', 'the owner had added Sam by hand');
    assert.equal(members[rae.id].uid > 0, true, 'the account number is remembered');
    assert.deepEqual((await ok(rae.H, '/github/collab')).collab.repos.sort(), ['camp/skate', 'camp/tools'], 'Rae never hears of the project she is not in');
    const theo = await join('Theo'); { const ms = json('members.json'); assert.ok(ms.some(m => m.id === theo.id)); }
    console.log('  1. on the code: their own projects and the team code');

    // ---- 2. off
    assert.deepEqual((await ok(H, `/team/remove?member=${maya.id}`)).comesOff.sort(), ALL, 'the window says what goes with her');
    assert.deepEqual((await ok(H, `/team/remove?member=${sam.id}`)).comesOff.sort(), ['camp/secret', 'camp/tools'], 'only what TribeCode added');
    assert.equal((await call(rae.H, `/team/remove?member=${maya.id}`)).s, 403);
    let me = await ok(maya.H, '/team/me'); assert.deepEqual(me.comesOff.sort(), ALL); assert.equal(me.github, true); assert.deepEqual(me.projects.find(p => p.id === secret).comesOff, ['camp/secret']);
    assert.ok(signIn(maya));
    await remove(maya); assert.ok(!signIn(maya), 'her saved sign-in is gone at once');
    await off('maya');
    assert.deepEqual(await left(), []);
    const log = (await ok(H, '/team/activity?kind=removed')).entries.filter(e => e.action === 'github-off'); assert.deepEqual(log.map(e => `${e.targetName} ${e.what}`).sort(), ALL.map(r => 'Maya ' + r));

    await ok(H, '/team/project', 'POST', { member: rae.id, project: app, on: false }); await off('rae', ['camp/tools']);
    await ok(H, '/team/project', 'POST', { member: rae.id, project: secret, on: true }); await off('rae', ['camp/secret', 'camp/tools']);
    await ok(H, '/team/role', 'POST', { member: rae.id, role: 'spectator' }); await off('rae');
    await ok(H, '/team/role', 'POST', { member: rae.id, role: 'builder' }); await off('rae', ['camp/secret', 'camp/tools']);
    await gh('rename', { from: 'rae', to: 'rae-new-name' }); assert.deepEqual(await on('rae-new-name'), ['camp/secret', 'camp/tools']);
    await remove(rae); await off('rae-new-name');
    const pat = await join('Pat'); await link(pat, 'pat', ALL);
    await ok(pat.H, '/account', 'DELETE', { confirm: 'DELETE' }); await off('pat'); assert.ok(!signIn(pat)); assert.ok(!JSON.stringify(json('github-collab.json')).includes('Pat'), 'nothing of theirs stays');
    assert.deepEqual(await left(), []);
    console.log('  2. off again: removed, out of a project, a spectator, under a new GitHub name, account deleted');

    // ---- 3. the ones TribeCode didn't add
    await ok(sam.H, '/team/leave', 'POST', {}); await off('sam', ['camp/skate']);
    let list = await until('Sam is on the owner’s list', async () => { const l = await left(); return l.length && l; });
    assert.deepEqual(list.map(x => [x.name, x.login, x.repo, x.why]), [['Sam', 'sam', 'camp/skate', 'ask']]);
    assert.ok((await ok(H, '/notify/inbox')).items.some(i => /Sam may still be on your code/.test(i.title) && i.view === 'members'), 'the owner hears of it');
    const ana = await join('Ana'); assert.equal((await ok(ana.H, '/github/collab')).collab.left, undefined, 'nobody else sees the list');
    assert.equal((await call(ana.H, '/github/collab', 'POST', { off: list[0] })).s, 403);
    let after = await ok(H, '/github/collab', 'POST', { off: list[0] }); assert.deepEqual(after.collab.left, []); await off('sam');
    await gh('collab', { repo: 'camp/skate', login: 'ana' }); await link(ana, 'ana', ALL); await remove(ana); await off('ana', ['camp/skate']);
    list = await until('Ana is on the list', async () => { const l = await left(); return l.length && l; });
    after = await ok(H, '/github/collab', 'POST', { keep: list[0] }); assert.deepEqual(after.collab.left, []); assert.deepEqual(await on('ana'), ['camp/skate'], 'she can stay');
    console.log('  3. added by hand: the owner decides');

    // ---- 4. trouble
    const kim = await join('Kim'); await link(kim, 'kim', ALL);
    await gh('web', { down: true }); await remove(kim); assert.ok(!signIn(kim));
    list = await until('GitHub is away', async () => { const l = await left(); return l.length === 3 && l; }); assert.ok(list.every(x => x.why === 'away'));
    assert.equal((await ok(H, '/notify/inbox')).items.filter(i => /Kim may still/.test(i.title)).length, 1, 'one notice, not three');
    await gh('web', { down: false }); await off('kim'); await until('the list is empty again', async () => !(await left()).length);

    const lee = await join('Lee'); await link(lee, 'lee', ALL); await gh('web', { sticky: ['camp/skate'] }); await remove(lee); await off('lee', ['camp/skate']);
    list = await until('GitHub still lets Lee in', async () => { const l = await left(); return l.length && l; }); assert.equal(list[0].why, 'still'); assert.equal(list[0].url, 'https://github.com/camp/skate/settings/access');
    await gh('web', { sticky: [] }); await fetch(GH + '/repos/camp/skate/collaborators/lee', { method: 'DELETE', headers: { Authorization: 'Bearer ' + token('camp') } });
    await sleep(400); await until('taken off on github.com: off the list too', async () => !(await left()).length);

    const max = await join('Max'); await link(max, 'max', ALL);
    await ok(H, '/github/token', 'POST', { token: 'ghu_camp_' + 'a'.repeat(24) });   // TribeCode's own GitHub app: may not manage people
    await remove(max); list = await until('GitHub refuses', async () => { const l = await left(); return l.length === 3 && l; }); assert.ok(list.every(x => x.why === 'refused')); assert.deepEqual(await on('max'), ALL);
    await ok(H, '/github/token', 'POST', { token: token('camp') }); await off('max'); await until('the list is empty', async () => !(await left()).length);

    const joy = await join('Joy'); await link(joy, 'joy', ALL); await ok(H, '/github/signout', 'POST');
    await remove(joy); list = await until('nobody is signed in', async () => { const l = await left(); return l.length === 3 && l; }); assert.ok(list.every(x => x.why === 'signin'));
    await ok(H, '/github/token', 'POST', { token: token('camp') }); await off('joy'); await until('the list is empty', async () => !(await left()).length);
    console.log('  4. trouble: tried again, and the owner is told');

    // ---- 5. odd cases
    const pc = await join('Noor'), phone = await join('Noor on the phone'); await link(pc, 'noor', ALL); await link(phone, 'noor', ALL);
    await remove(pc); await sleep(500); assert.deepEqual(await on('noor'), ALL, 'still here under her other name'); assert.deepEqual(await left(), []);
    await remove(phone); await off('noor'); assert.deepEqual(await left(), []);
    const two = await join('Uma'); await link(two, 'uma', ALL); await link(two, 'uma-work', ALL); await remove(two); await off('uma'); await off('uma-work');
    await gh('web', { noAccept: true }); const ivy = await join('Ivy'); await link(ivy, 'ivy'); await until('Ivy is invited', async () => (await github()).invites.filter(i => i.invitee === 'ivy').length === 3);
    await remove(ivy); await until('the invitations are taken back', async () => !(await github()).invites.length); await gh('web', { noAccept: false });
    const abe = await join('Abe'); await gh('web', { slow: 150 }); await link(abe, 'abe'); await sleep(60); await remove(abe); await sleep(1500); await gh('web', { slow: 0 }); await off('abe'); assert.equal((await github()).invites.length, 0);
    const zed = await join('Zed'); await gh('web', { slowUser: 400 }); const late = call(zed.H, '/github/token', 'POST', { token: token('zed') }); await sleep(120); await remove(zed); assert.equal((await late).s, 410); await gh('web', { slowUser: 0 });
    assert.ok(!signIn(zed), 'a sign-in that finishes after they left is not kept'); assert.deepEqual(await on('zed'), []);
    assert.deepEqual(await left(), []);
    console.log('  5. odd cases');

    // ---- 6. after an update
    const old = await join('Old friend'); await stop();
    for (const login of ['oldfriend', 'gonefriend', 'halfway']) await gh('collab', { repo: 'camp/skate', login });
    const st = json('github-collab.json'), at = new Date().toISOString();
    st.members[old.id] = { login: 'oldfriend', repos: { 'camp/skate': { state: 'member', at } } };   // as TribeCode wrote it before: not who added them
    st.members.m_gone = { login: 'gonefriend', repos: { 'camp/skate': { state: 'member', at } } };
    st.left = [{ id: 'm_half', name: 'Half', login: 'halfway', repo: 'camp/skate', by: 'tribe', state: 'member', at, how: 'todo' }];   // the computer stopped in the middle
    put('github-collab.json', st); put('former-members.json', [...json('former-members.json'), { id: 'm_gone', name: 'Gone friend', at }]);
    fs.writeFileSync(file(`secrets/${old.id}.json`), JSON.stringify({ githubToken: token('oldfriend'), githubLogin: 'oldfriend' })); fs.writeFileSync(file('secrets/m_gone.json'), JSON.stringify({ githubToken: token('gonefriend'), githubLogin: 'gonefriend' }));
    fs.writeFileSync(file('secrets/llm.json'), JSON.stringify({ keep: true }));
    await boot();
    await off('halfway'); list = await until('the one who left before is on the list', async () => { const l = await left(); return l.length && l; });
    assert.deepEqual(list.map(x => [x.name, x.repo, x.why]), [['Gone friend', 'camp/skate', 'ask']]); await until('their sign-in is gone', async () => !fs.existsSync(file('secrets/m_gone.json')));
    assert.ok(fs.existsSync(file('secrets/llm.json')) && signIn(old), 'nothing else in that folder is touched');
    await until('the friend who is still here gets the rest', async () => (await on('oldfriend')).length === 3);
    await remove(old); await off('oldfriend', ['camp/skate']); list = await until('TribeCode does not guess', async () => { const l = await left(); return l.length === 2 && l; });
    for (const x of list) await ok(H, '/github/collab', 'POST', { off: x }); assert.deepEqual(await left(), []); await off('oldfriend'); await off('gonefriend');
    console.log('  6. after an update: no guessing, and unfinished work is finished');

    // ---- 7. guest passes
    await ok(theo.H, '/github/token', 'POST', { token: token('theo') }); await off('theo', ALL); await stop();
    let ms = json('members.json'); ms.find(m => m.id === theo.id).guestUntil = new Date(Date.now() + 3600_000).toISOString(); put('members.json', ms); await boot();
    await off('theo'); assert.equal((await ok(theo.H, '/github')).github.nudge, false); assert.deepEqual((await ok(theo.H, '/github/collab')).collab.repos, [], 'a guest pass has no code'); await stop();
    ms = json('members.json'); ms.find(m => m.id === theo.id).guestUntil = new Date(Date.now() + 8000).toISOString(); put('members.json', ms); await boot({ TRIBE_TEST_TRIBE: '1' });
    await off('theo', ALL); await until('the link ended', async () => (await call(theo.H, '/github')).s === 401, 12_000); await off('theo'); await until('his sign-in is gone', async () => !signIn(theo));
    assert.deepEqual(await left(), []);
    console.log('  7. guests: none, and a session friend until the link ends');
    console.log('ghcollab_leave_test: passed');
  } finally { if (srv) srv.kill(); fake.close(); fake.closeAllConnections && fake.closeAllConnections(); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
