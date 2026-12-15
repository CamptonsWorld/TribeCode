// The Test/UCPS behaviours, per tribe (server/sessionfeatures.js, docs/TEST-TO-REAL-APP.md step 2).
// A normal tribe starts with every feature off, exactly as before; the host turns one on and it stays on after a restart;
// a member can't; a session tribe (TRIBE_TEST_TRIBE=1) has them all on and can't turn them off. One behaviour is checked
// end to end: a pet is an "AI helper" with aiHelper on and an "Office pet" without it.
// Usage: node app/test/session_features_live_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 7690 + Math.floor(Math.random() * 40), B = `http://127.0.0.1:${PORT}`;
const F = require(ROOT + '/server/sessionfeatures');
(async () => {
  assert.throws(() => F.on('nope'), /unknown feature/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sessfeat-'));
  let srv = null;
  const start = async (extra = {}) => { srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_TEST_TRIBE: '', ...extra }, stdio: 'ignore' });
    for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 150)); } } };
  const stop = async () => { srv.kill(); await new Promise(res => srv.once('exit', res)); };
  const call = async (hd, p, m = 'GET', body) => { const r = await fetch(B + '/api' + p, { method: m, headers: hd, ...(body ? { body: JSON.stringify(body) } : {}) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, t }; };
  // what the tribe's chat says: every chat file in the tribe folder, newest lines last
  const said = () => { const out = []; const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (/chat[\\/][^\\/]+\.jsonl$/.test(f)) out.push(fs.readFileSync(f, 'utf8')); } }; walk(dir + '/tribe'); return out.join('\n'); };
  const state = list => Object.fromEntries(list.map(f => [f.id, f.on]));
  await start();
  try {
    const boot = await (await fetch(B + '/api/bootstrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Camp' }) })).json();
    const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + boot.token };
    const code = (await call(H, '/invites', 'POST', {})).j.invite.code;
    const jen = (await call({ 'Content-Type': 'application/json' }, '/join', 'POST', { code, name: 'Jen' })).j;
    const J = { ...H, Authorization: 'Bearer ' + jen.token };

    let r = await call(H, '/features'); assert.equal(r.s, 200, r.t);
    assert.deepEqual(Object.keys(state(r.j.features)).sort(), F.FEATURES.map(f => f.id).sort());
    assert.ok(r.j.features.every(f => f.on === F.DEFAULTS[f.id] && f.forced === false), 'a normal tribe starts with the defaults: ' + r.t);
    assert.deepEqual(F.FEATURES.filter(f => F.DEFAULTS[f.id]).map(f => f.id).sort(), ['brain', 'errorLog', 'hostHelper', 'requestCards', 'sessionMd'], 'step 3, batches 1 and 2: on for every tribe');
    r = await call(H, '/pets', 'POST', { name: 'Pip', personality: 'cheerful' }); assert.equal(r.s, 200, r.t);
    assert.match(said(), /Camp brought an office pet, Pip/, 'aiHelper off: an office pet');

    // requestCards (on for every tribe): a friend asks for a change from the preview and it becomes a card in the main chat
    r = await call(J, '/sessionlink/request', 'POST', { text: 'make the title bigger' }); assert.equal(r.s, 200, 'a request card in a normal tribe: ' + r.t); assert.ok(r.j.card);
    r = await call(H, '/features', 'POST', { id: 'requestCards', on: false }); assert.equal(state(r.j.features).requestCards, false);
    r = await call(J, '/sessionlink/request', 'POST', { text: 'make the title bigger' }); assert.equal(r.s, 404, 'off again: ' + r.t);
    r = await call(H, '/features', 'POST', { id: 'requestCards', on: true });
    r = await call(J, '/features', 'POST', { id: 'aiHelper', on: true }); assert.equal(r.s, 403, 'a member can\'t: ' + r.t);
    r = await call(H, '/features', 'POST', { id: 'nope', on: true }); assert.equal(r.s, 400, r.t);
    r = await call(H, '/features', 'POST', { id: 'aiHelper', on: true }); assert.equal(r.s, 200, r.t);
    assert.equal(state(r.j.features).aiHelper, true); assert.equal(state(r.j.features).friendTools, false, 'only that one');
    r = await call(H, '/features', 'POST', { id: 'brain', on: false }); assert.equal(state(r.j.features).brain, false, 'a host can turn a default off');
    r = await call(J, '/pets', 'POST', { name: 'Nova', personality: 'cheerful' }); assert.equal(r.s, 200, r.t);
    assert.match(said(), /Jen brought their AI helper, Nova/, 'aiHelper on: an AI helper');

    await stop(); await start();
    r = await call(H, '/features'); assert.equal(state(r.j.features).aiHelper, true, 'kept after a restart');

    await stop(); await start({ TRIBE_TEST_TRIBE: '1' });
    r = await call(H, '/features'); assert.ok(r.j.features.every(f => f.on && f.forced), 'a session tribe has all on: ' + r.t);
    r = await call(H, '/features', 'POST', { id: 'brain', on: false }); assert.equal(r.s, 409, r.t);
    console.log('session_features_live_test: passed');
  } finally { srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
