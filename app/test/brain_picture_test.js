// A helper's picture from the Brains folder (session links, 2026-12-06): "<owner> - <helper>.png" next to its brain
// .md becomes that helper's picture for everyone; a newer file replaces it.
// Usage: node app/test/brain_picture_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const api = (B, tok) => async (p, method = 'GET', body) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, ...j }; };
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brainpic-')), brains = path.join(dir, 'Brains'), app = path.join(dir, 'UCPS'); fs.mkdirSync(brains); fs.mkdirSync(app); fs.writeFileSync(path.join(app, 'index.html'), 'hi');
  const PORT = 8600 + Math.floor(Math.random() * 60), B = `http://localhost:${PORT}`;
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'],
    { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_TEST_TRIBE: '1', TRIBE_TEST_LIVE: '0', TRIBE_BRAINS_DIR: brains }, stdio: process.env.TL_DEBUG ? 'inherit' : 'ignore' });
  try {
    for (let i = 0; i < 160; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch {} await sleep(150); }
    const t = await api(B)('/host/test-tribe', 'POST', { name: 'Campton', from: { folder: app }, code: 'ucps', days: 30, decide: 'everyone', online: false });
    const j = await api(B)('/join', 'POST', { code: 'ucps', name: 'Jen' }); assert.ok(j.token, JSON.stringify(j));
    const pet = (await api(B, j.token)('/pets', 'POST', { name: 'Nova', personality: 'curious', color: '#C2185B' })).pet; assert.ok(pet && pet.id);
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    fs.writeFileSync(path.join(brains, 'Jen - Nova.png'), png);
    let kind = ''; for (let i = 0; i < 50 && kind !== 'photo'; i++) { await sleep(500); const pr = await api(B, t.token)('/profile/' + encodeURIComponent(pet.id)); kind = pr.profile && pr.profile.avatar && pr.profile.avatar.kind || ''; }
    assert.equal(kind, 'photo', 'Nova has her picture from the Brains folder');
    console.log('brain_picture_test: ok');
  } finally { srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
