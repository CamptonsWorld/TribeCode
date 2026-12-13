// Session links: a friend who joined before comes back on a new address or device (docs/SESSION-LINKS.md, 2026-12-06).
// The same name on the session's link offers "Continue as Jen": the same member (helper, messages) with a fresh key, and
// a "back, on a new device" line in chat. "I'm someone else" makes a new person. The API without a confirm hands out no key.
// Usage: node app/test/session_welcome_back_test.js
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const api = (B, tok) => async (p, method = 'GET', body) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, ...j }; };

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ssnback-'));
  const app = path.join(dir, 'UCPS Theater'); fs.mkdirSync(app); fs.writeFileSync(path.join(app, 'index.html'), '<!doctype html><title>UCPS</title><h1>UCPS</h1>');
  const PORT = 8300 + Math.floor(Math.random() * 80), B = `http://localhost:${PORT}`;
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'],
    { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_TEST_TRIBE: '1', TRIBE_TEST_LIVE: '0' }, stdio: process.env.TL_DEBUG ? 'inherit' : 'ignore' });
  const b = await chromium.launch();
  try {
    for (let i = 0; i < 160; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch {} await sleep(150); }
    const t = await api(B)('/host/test-tribe', 'POST', { name: 'Campton', from: { folder: app }, code: 'ucps', days: 30, decide: 'everyone', online: false });
    assert.equal(t.status, 200, JSON.stringify(t)); const host = api(B, t.token);
    const first = await api(B)('/join', 'POST', { code: 'ucps', name: 'Jen' }); assert.ok(first.token); const jenId = first.member.id;
    await api(B, first.token)('/chat/general', 'POST', { text: 'hi from the first day' });

    // the API alone: a matching name gets the question, never a key
    const ask = await api(B)('/join', 'POST', { code: 'ucps', name: ' jen ' });
    assert.equal(ask.returning, true); assert.equal(ask.token, undefined); assert.equal(ask.member.id, jenId);
    // 2026-12-12 (UCPS): a longer name finds the same person by first name, and the join page lists who joined before
    const full = await api(B)('/join', 'POST', { code: 'ucps', name: 'Jen Laird' }); assert.equal(full.returning, true, 'Jen Laird finds Jen'); assert.equal(full.member.id, jenId);
    const inv = await api(B)('/invites/ucps'); assert.deepEqual((inv.back || []).map(m => m.name), ['Jen'], 'the join page can offer "Been here before? Tap your name"');

    // a new browser (a new address after a restart): Continue as Jen
    const pg = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    await pg.goto(B + '/join/ucps'); await pg.waitForSelector('#form:not(.hidden)'); await pg.waitForSelector('#back-box [data-back="Jen"]'); await pg.click('#back-box [data-back="Jen"]');   // tap your name
    await pg.waitForSelector('#wb-yes', { timeout: 15000 }); assert.match(await pg.textContent('h1'), /Jen from before/);
    await pg.click('#wb-yes'); await pg.waitForFunction(() => location.pathname === '/' || /\/m\//.test(location.pathname), null, { timeout: 20000 });
    const tok = await pg.evaluate(() => JSON.parse(localStorage.getItem('tribecode.settings.v1') || '{}').server.token);
    assert.equal((await api(B, tok)('/me')).member ? (await api(B, tok)('/me')).member.id : (await api(B, tok)('/me')).id, jenId, 'the same Jen');
    const msgs = (await host('/chat/general?limit=50')).messages || [];
    assert.ok(msgs.some(m => /Jen is back, on a new device/.test(m.text || '')), 'everyone sees she came back');
    assert.equal((await host('/members')).members.filter(m => m.name === 'Jen').length, 1, 'no second Jen');

    // someone else with the same name
    const pg2 = await (await b.newContext()).newPage();
    await pg2.goto(B + '/join/ucps'); await pg2.waitForSelector('#form:not(.hidden)'); await pg2.fill('#name', 'Jen'); await pg2.click('#go');
    await pg2.waitForSelector('#wb-new', { timeout: 15000 }); await pg2.click('#wb-new');
    await pg2.waitForFunction(() => location.pathname !== '/join/ucps', null, { timeout: 20000 });
    assert.equal((await host('/members')).members.filter(m => /^Jen/.test(m.name) && m.role !== 'agent').length, 2, 'a new person');
    console.log('session_welcome_back_test: ok');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
