// The UCPS session link, end to end against a real server in a session tribe (docs/SESSION-LINKS.md):
//   a named link (code "ucps", 30 days) and no one-year tribe invite; a guest joins, sees it is a session tribe and has the
//   Board; brings a helper with a persona that thinks with their own key (pet-think to their browser, POST /api/pets/say);
//   chat; a request card the host turns down at once; the host's panel (link, helpers, waiting cards, meeting notes into
//   SESSION.md); joining the call, leaving it and coming back within a minute (no second "started a huddle"); the helper
//   steps aside (DELETE /api/pets).
// Usage: node app/test/session_guest_live_test.js
'use strict';
if (typeof WebSocket === 'undefined' && !process.execArgv.includes('--experimental-websocket')) {   // Node 20 has WebSocket behind a flag
  const r = require('node:child_process').spawnSync(process.execPath, ['--experimental-websocket', '--no-warnings', __filename], { stdio: 'inherit' });
  process.exit(r.status == null ? 1 : r.status);
}
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const api = (B, tok) => async (p, method = 'GET', body) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, ...j }; };
const waitFor = async (fn, n = 40) => { for (let i = 0; i < n; i++) { const v = await fn(); if (v) return v; await sleep(250); } return null; };
function socket(B, tok) {
  const s = new WebSocket(B.replace('http', 'ws') + '/ws?token=' + encodeURIComponent(tok)), got = [];
  s.onmessage = e => { try { got.push(JSON.parse(e.data)); } catch {} };
  return new Promise((res, rej) => { s.onopen = () => res({ s, got, send: m => s.send(JSON.stringify(m)), close: () => s.close() }); s.onerror = rej; });
}

(async () => {
  const dir = fs.mkdtempSync(path.join(require('./tmpbase'), 'ssn-'));
  const app = path.join(dir, 'UCPS Theater'); fs.mkdirSync(app);
  fs.writeFileSync(path.join(app, 'index.html'), '<!doctype html><title>UCPS Theater</title><style>h1{color:red}</style><h1>Hi</h1><script>document.title += "!"</script>');
  const PORT = 7900 + Math.floor(Math.random() * 80), B = `http://localhost:${PORT}`;
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'],
    { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_TEST_TRIBE: '1', TRIBE_SESSION_MD: '1', TRIBE_TEST_LIVE: '0', TRIBE_TESTLINK_SWEEP_MS: '600000' }, stdio: process.env.TL_DEBUG ? 'inherit' : 'ignore' });
  const socks = [];
  try {
    for (let i = 0; i < 160; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch {} await sleep(150); }
    // 1. a named link that lasts 30 days, from a folder on this computer
    const t = await api(B)('/host/test-tribe', 'POST', { name: 'Campton', from: { folder: app }, code: 'ucps', days: 30, decide: 'everyone', online: false });
    assert.equal(t.status, 200, JSON.stringify(t));
    assert.equal(t.test.code, 'ucps'); assert.equal(t.test.opens, 'tribe'); assert.equal(t.test.named, true);
    assert.ok(Date.parse(t.test.ends) - Date.now() > 29 * 86400_000, 'lasts 30 days');
    const host = api(B, t.token);
    assert.equal((await host('/tribe-link')).on, false, 'no one-year tribe invite in a session tribe');

    // 2. a guest joins: a session tribe, opens on the tribe, and the Work board is theirs to use
    const info = await api(B)('/join/ucps'); if (info.test) assert.equal(info.test.opens, 'tribe');
    const j = await api(B)('/join', 'POST', { code: 'ucps', name: 'Dani' }); assert.equal(j.status, 200, JSON.stringify(j));
    const dani = api(B, j.token), daniId = j.member.id;
    const tl = await dani('/testlink'); assert.equal(tl.testTribe, true); assert.equal(tl.canRun, false);
    const task = await dani('/tasks', 'POST', { title: 'Sketch the lobby' }); assert.ok(task.status === 200 || task.status === 201, 'a guest uses the Work board: ' + JSON.stringify(task));

    // 3. her helper, with a persona, thinking with her own key (her browser answers for it)
    const pet = await dani('/pets', 'POST', { name: 'Nova', personality: 'playful', about: 'A theater nerd who loves gold and puns.' }); assert.equal(pet.status, 200, JSON.stringify(pet));
    const br = await dani('/pets', 'PATCH', { brain: 'openai' }); assert.equal(br.brain, 'openai');
    const ds = await socket(B, j.token); socks.push(ds); await sleep(300);
    assert.equal((await dani('/chat/general', 'POST', { text: '@nova what colour should the title be?' })).status, 200);
    const ask = await waitFor(() => ds.got.find(m => m.type === 'pet-think'));
    assert.ok(ask, 'her browser is asked to think for Nova'); assert.match(ask.system, /Nova/); assert.match(ask.system, /theater nerd/, 'the persona rides along');
    const said = await dani('/pets/say', 'POST', { think: ask.think, text: 'Gold, like a curtain call.', via: 'ChatGPT' }); assert.equal(said.status, 200, JSON.stringify(said));
    assert.equal((await dani('/pets/say', 'POST', { think: ask.think, text: 'again' })).status, 410, 'one answer per question');
    const msgs = async () => (await host('/chat/general?limit=60')).messages || [];
    const nova = (await msgs()).find(m => m.by === pet.pet.id && /curtain call/.test(m.text || ''));
    assert.ok(nova, 'Nova answers in the main chat'); assert.equal(nova.via, 'ChatGPT');

    // 4. a request card, and the host's panel: waiting, Not yet, helpers, notes into SESSION.md
    await sleep(1700);
    assert.equal((await dani('/chat/general', 'POST', { text: '@flint make the title gold' })).status, 200);
    const card = await waitFor(async () => (await msgs()).find(m => m.vote && m.vote.request && /title gold/i.test(m.vote.q)));
    assert.ok(card, 'a request card');
    const p1 = await host('/sessionlink'); assert.equal(p1.status, 200);
    assert.ok(p1.open.some(r => r.id === card.id), 'the card waits in the panel');
    assert.ok(p1.helpers.some(h => h.name === 'Nova' && h.brain === 'ChatGPT key' && /theater nerd/.test(h.bio)), 'Nova in the panel');
    assert.equal((await dani('/chat/general/vote/' + card.id + '/decline', 'POST', {})).status, 403, 'only the host says not yet at once');
    const no = await host('/chat/general/vote/' + card.id + '/decline', 'POST', {}); assert.equal(no.status, 200); assert.equal(no.message.vote.status, 'failed');
    assert.equal((await host('/sessionlink/notes', 'POST', { title: 'Meeting notes', text: 'Act 2 needs a quiz.\nDani: gold title.' })).status, 200);
    const md = fs.readFileSync(path.join(app, 'SESSION.md'), 'utf8');
    assert.match(md, /Act 2 needs a quiz/); assert.match(md, /Dani joined/); assert.match(md, /Helper \*\*Nova\*\*/); assert.match(md, /title gold/i);
    assert.equal((await dani('/sessionlink')).status, 403, 'guests have no control panel');

    // 5. the call: join, leave, come back within a minute (the same huddle, no second announcement), host joins
    ds.send({ type: 'huddle-join', muted: true });
    assert.ok(await waitFor(() => ds.got.find(m => m.type === 'huddle' && (m.members || []).some(x => x.id === daniId))), 'Dani is in the call');
    ds.send({ type: 'huddle-leave' });
    assert.ok(await waitFor(() => ds.got.find(m => m.type === 'huddle' && !(m.members || []).length)), 'Dani left the call');
    ds.send({ type: 'huddle-join', muted: true });
    const hs = await socket(B, t.token); socks.push(hs); await sleep(200); hs.send({ type: 'huddle-join', muted: true });
    assert.ok(await waitFor(() => hs.got.find(m => m.type === 'huddle' && (m.members || []).length === 2)), 'both in the call');
    await sleep(400);
    const started = (await msgs()).filter(m => m.by === 'tribecode' && /started a huddle/.test(m.text || ''));
    assert.equal(started.length, 1, 'one "started a huddle", not one per rejoin');
    hs.send({ type: 'huddle-leave' }); ds.send({ type: 'huddle-leave' });
    assert.ok(await waitFor(() => ds.got.slice(-3).find(m => m.type === 'huddle' && !(m.members || []).length)), 'everyone left');

    // 6. the helper steps aside for a connected AI
    const gone = await dani('/pets', 'DELETE'); assert.equal(gone.removed, pet.pet.id);
    assert.equal((await dani('/pets', 'POST', { name: 'Nova', personality: 'calm' })).status, 200, 'the name is free again');
    console.log('session_guest_live_test: passed');
  } finally { for (const s of socks) try { s.close(); } catch {} srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
