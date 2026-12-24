// Safety never waits for a vote (docs/ONE-LINK-TRIBE.md wave 0): under a council the owner can still remove someone from
// the tribe, an admin can still remove someone from a project, and a council member who isn't an admin can't do it alone.
// Usage: node app/test/council_remove_live_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 7640 + Math.floor(Math.random() * 40), B = `http://127.0.0.1:${PORT}`;
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'councilrm-'));
  const start = async () => { const s = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1' }, stdio: 'ignore' });
    for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 150)); } } return s; };
  let srv = await start();
  try {
    const boot = await (await fetch(B + '/api/bootstrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Camp' }) })).json();
    const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + boot.token };
    const call = async (hd, p, m = 'GET', body) => { const r = await fetch(B + '/api' + p, { method: m, headers: hd, ...(body ? { body: JSON.stringify(body) } : {}) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, t }; };
    const join = async name => { const code = (await call(H, '/invites', 'POST', {})).j.invite.code; const j = (await call({ 'Content-Type': 'application/json' }, '/join', 'POST', { code, name })).j; return { id: j.member.id, H: { ...H, Authorization: 'Bearer ' + j.token } }; };
    const jen = await join('Jen'), dani = await join('Dani'), sam = await join('Sam');
    const pj = await call(H, '/projects'); const pid = (Array.isArray(pj.j) ? pj.j : pj.j.projects)[0].id;
    let r = await call(H, '/team/role', 'POST', { member: jen.id, role: 'admin' }); assert.equal(r.s, 200, 'Jen becomes an admin: ' + r.t);
    // then the whole tribe is run by a council
    srv.kill(); await new Promise(res => srv.once('exit', res));
    fs.writeFileSync(dir + '/tribe/.tribe/groupstyle.json', JSON.stringify({ tribe: { style: 'council' } })); srv = await start();
    r = await call(H, '/groupstyle'); assert.equal(r.j.style, 'council', r.t);
    r = await call(dani.H, '/team/remove', 'POST', { member: sam.id }); assert.equal(r.s, 403, 'a council member alone is refused: ' + r.t);
    r = await call({ ...jen.H, 'X-Project': pid }, '/perms/remove', 'POST', { member: dani.id, project: pid }); assert.equal(r.s, 200, 'an admin removes someone from a council project: ' + r.t);
    r = await call(H, '/team/remove', 'POST', { member: sam.id }); assert.equal(r.s, 200, 'the owner removes someone from a council tribe: ' + r.t); assert.equal(r.j.removed, sam.id);
    console.log('council_remove_live_test: passed');
  } finally { srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
