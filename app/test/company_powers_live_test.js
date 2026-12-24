// Company's approval rule and C-suite powers (docs/TRIBE-AGENTS-SEAMLESS.md wave 7), on a real tribe server with a repo:
// with "vote on changes" every change waits for the council; a role holding "Executive decision" (changes.final) can
// settle it outright; without that power the same person is refused.
// Usage: node app/test/company_powers_live_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 7600 + Math.floor(Math.random() * 40), B = `http://127.0.0.1:${PORT}`;
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'copowers-'));
  const repo = path.join(dir, 'repo'); fs.mkdirSync(repo); fs.writeFileSync(path.join(repo, 'index.html'), '<h1>shared</h1>');
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: repo }).toString().trim(); g('init', '-q', '-b', 'main'); g('add', '-A'); g('commit', '-qm', 'one');
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9', '--repo', repo], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_LIVING_SQUASH_MS: '1' }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 150)); } }
    const boot = await (await fetch(B + '/api/bootstrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Maya' }) })).json();
    const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + boot.token };
    const pj = await (await fetch(B + '/api/projects', { headers: H })).json(); const pid = (Array.isArray(pj) ? pj : pj.projects)[0].id; H['X-Project'] = pid;
    const join = async name => { const code = (await (await fetch(B + '/api/invites', { method: 'POST', headers: H, body: '{}' })).json()).invite.code; const j = await (await fetch(B + '/api/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, name }) })).json(); return { id: j.member.id, H: { ...H, Authorization: 'Bearer ' + j.token } }; };
    const sam = await join('Sam'), jo = await join('Jo');
    const mayaId = (boot.member || {}).id || (await (await fetch(B + '/api/state', { headers: H })).json()).me?.id;
    const call = async (hd, p, m = 'GET', body) => { const r = await fetch(B + '/api' + p, { method: m, headers: hd, ...(body ? { body: JSON.stringify(body) } : {}) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, t }; };
    const powers = async caps => { const r = await call(H, '/groupstyle', 'PUT', { style: 'custom', main: 'nobody', roles: [{ id: 'cs-exec', name: 'Executive', caps, members: [sam.id] }], council: { members: [mayaId], need: 'majority' } }); assert.equal(r.s, 200, r.t); };
    assert.ok(mayaId, 'the host id'); let r = await call(H, `/projects/${pid}/living`, 'PUT', { rule: 'nobody', vote: true }); assert.equal(r.s, 200, r.t); assert.equal(r.j.vote, true);
    r = await call(sam.H, `/projects/${pid}/living`, 'PUT', { vote: false }); assert.equal(r.s, 403, 'only a lead changes how changes are decided');
    const change = async (text) => {
      let x = await call(jo.H, '/code/file', 'PUT', { path: 'index.html', text, message: text, wait: true }); assert.equal(x.s, 200, x.t);
      x = await call(jo.H, `/projects/${pid}/living/send`, 'POST', { message: text }); assert.equal(x.s, 200, x.t); assert.ok(x.j.asked, 'it waits for the vote: ' + x.t);
      const list = (await call(H, '/approvals')).j; const all = Array.isArray(list) ? list : list.approvals || list.list || [];
      const a = all.find(y => y.kind === 'living-merge' && y.status === 'pending'); assert.ok(a, 'a pending change: ' + JSON.stringify(list).slice(0, 300)); assert.equal(a.risk, 'high', 'voted on'); assert.deepEqual(a.to, [mayaId], 'the council (Maya) votes');
      return a;
    };
    // without the Executive decision power, Sam (not on the council) is refused
    await powers(['chat.moderate']);
    let a = await change('<h1>one</h1>');
    r = await call(sam.H, `/approvals/${a.id}/approve`, 'POST', {}); assert.equal(r.s, 403, 'no power, no decision: ' + r.t);
    // with it, Sam settles the vote outright
    await powers(['changes.final', 'approvals.approve', 'repo.merge']);
    r = await call(sam.H, `/approvals/${a.id}/approve`, 'POST', {}); assert.equal(r.s, 200, r.t); assert.equal(r.j.status || (r.j.approval || {}).status, 'approved');
    for (let i = 0; i < 40 && g('show', 'main:index.html') !== '<h1>one</h1>'; i++) await new Promise(res => setTimeout(res, 150));
    assert.equal(g('show', 'main:index.html'), '<h1>one</h1>', 'the change is in the main app');
    console.log('company_powers_live_test: passed');
  } finally { srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
