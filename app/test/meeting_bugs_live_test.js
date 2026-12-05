// The UCPS test meeting (2026-12-04) bugs, against a real server in a test tribe where everyone votes:
// a guest's @flint request gets the guest's own yes; someone who joins after a card was made can still vote; a card has a
// deadline so it never hangs; "@my-claude" from a guest whose only helper is an office pet goes to the host's Claude (or a
// Flint card), never to the pet; a multi-line feature list to @flint becomes a request card, not a Guide snippet.
// Usage: node app/test/meeting_bugs_live_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function start(dir, port, env = {}) {
  return spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(port), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', ...env }, stdio: process.env.TL_DEBUG ? 'inherit' : 'ignore' });
}
async function up(B) { for (let i = 0; i < 160; i++) { try { if ((await fetch(B + '/api/health')).ok) return; } catch {} await sleep(150); } throw new Error('server did not start'); }
const api = (B, tok) => async (p, method = 'GET', body) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, ...j }; };
const waitFor = async (fn, n = 40) => { for (let i = 0; i < n; i++) { const v = await fn(); if (v) return v; await sleep(250); } return null; };

(async () => {
  const dir = fs.mkdtempSync(path.join(require('./tmpbase'), 'meet-'));
  const PORT = 7800 + Math.floor(Math.random() * 60), B = `http://localhost:${PORT}`;
  const live = path.join(dir, 'desktop'); fs.mkdirSync(live);
  const srv = start(dir, PORT, { TRIBE_TEST_TRIBE: '1', TRIBE_TEST_LIVE_DIR: live });
  try {
    await up(B);
    const t = await api(B)('/host/test-tribe', 'POST', { name: 'Camp', decide: 'everyone', online: false });
    assert.equal(t.status, 200, JSON.stringify(t));
    const host = api(B, t.token);
    const join = async name => { const j = await api(B)('/join', 'POST', { code: t.test.code, name }); assert.equal(j.status, 200, JSON.stringify(j)); return { id: j.member.id, call: api(B, j.token) }; };
    const gus = await join('Gus'), gusss = await join('Gusss');
    assert.equal((await gusss.call('/pets', 'POST', { name: 'Guibben', personality: 'playful' })).status, 200);
    const msgs = async () => (await host('/chat/general')).messages || [];

    // 1. a guest's @flint request: one card, the guest's yes already in, and a deadline
    assert.equal((await gusss.call('/chat/general', 'POST', { text: '@flint Make the font a rounded arial' })).status, 200);
    const card = await waitFor(async () => (await msgs()).find(x => x.by === 'flint' && x.vote));
    assert.ok(card, 'Flint posts a card'); if (process.env.TL_DEBUG) console.log(JSON.stringify(card.vote));
    assert.equal(card.vote.ballots[gusss.id], 'yes', 'the asker\'s own yes is in');
    assert.ok(card.vote.deadline, 'a request card has a deadline, so it never hangs');

    // 2. Dani joins later and can still vote on it
    const dani = await join('Dani');
    const dv = await dani.call('/chat/general/vote/' + card.id + '/cast', 'POST', { option: 'yes' });
    assert.equal(dv.status, 200, 'a late joiner votes: ' + JSON.stringify(dv));

    // 3. "@my-claude" from a guest whose only helper is a pet: never the offline pet
    await sleep(1700);
    assert.equal((await gusss.call('/chat/general', 'POST', { text: 'Ability to click the letters to go to them\n\nNew order of slides\n- W, D, K, T\n\n@my-claude' })).status, 200);
    await sleep(1500);
    const after = await msgs();
    assert.ok(!after.some(x => x.by === 'tribecode' && /Guibben is offline/.test(x.text || '')), 'not sent to the pet');
    const c2 = after.filter(x => x.vote && x.vote.request && /Ability to click the letters/.test(x.vote.q));
    assert.equal(c2.length, 1, 'it becomes one request card: ' + JSON.stringify(after.slice(-3).map(x => [x.by, (x.text || '').slice(0, 80)])));

    // 4. a multi-line feature list to @flint is a request, not a Guide snippet
    await sleep(1700);
    assert.equal((await gus.call('/chat/general', 'POST', { text: 'Static intensity on slide 6\n\nJournal / Quiz / navigation tool\n\n@flint' })).status, 200);
    const c3 = await waitFor(async () => (await msgs()).find(x => x.vote && x.vote.request && /Static intensity/.test(x.vote.q)));
    assert.ok(c3, 'a request card for the list');
    assert.ok(!(await msgs()).some(x => x.by === 'flint' && /From the Guide/.test(x.text || '')), 'no unrelated Guide answer');
    console.log('meeting_bugs_live_test: passed');
  } finally { srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
