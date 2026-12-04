// The invite sheet says what inviting shares (docs/TRIBE-AGENTS-SEAMLESS.md wave 2) in one line, it fits a phone, and the
// invite link has a plain-text version for AI helpers (/join/<code>.md).
// and it fits a phone. Usage: node app/test/invite_note_test.js (TRIBE_SHOTS_DIR=<dir> keeps the screenshots)
'use strict';
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const fs = require('fs'), os = require('os'), path = require('path');
const assert = require('node:assert/strict');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 7300 + Math.floor(Math.random() * 400), B = `http://localhost:${PORT}`, OUT = process.env.TRIBE_SHOTS_DIR || os.tmpdir();
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'note-'));
  const srv = spawn('node', [ROOT + '/server/index.js', '--port', PORT, '--dir', dir + '/tribe', '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1' }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 150)); } }
    const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1280, height: 860 } });
    const errs = []; pg.on('pageerror', e => errs.push(String(e)));
    await pg.addInitScript(() => { try { if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'Maya', onboarded: true, tour: { done: true } })); } catch (e) {} });
    await pg.goto(B + '/?skipIntro=1'); await pg.waitForFunction('window.TribeClient && TribeClient.connected() && window.TribeInvite', null, { timeout: 25000 });
    await pg.evaluate(() => TribeInvite.open({ who: 'friend' })); await pg.waitForSelector('#io-note', { timeout: 8000 });
    const open1 = await pg.$eval('#io-note', e => e.open); await pg.waitForTimeout(600);
    await pg.screenshot({ path: OUT + '/invite-note-first.png' });
    await pg.evaluate(() => TribeInvite.close()); await pg.waitForTimeout(300);
    await pg.evaluate(() => TribeInvite.open({ who: 'friend' })); await pg.waitForSelector('#io-note');
    const open2 = await pg.$eval('#io-note', e => e.open); await pg.waitForTimeout(600);
    await pg.screenshot({ path: OUT + '/invite-note-after.png' });
    await pg.evaluate(() => TribeInvite.close()); const ph = pg; await ph.setViewportSize({ width: 390, height: 844 }); await ph.waitForTimeout(500);
    await ph.evaluate(() => TribeInvite.open({ who: 'friend' })); await ph.waitForSelector('#io-note'); await ph.waitForTimeout(600);
    const over = await ph.evaluate(() => document.documentElement.scrollWidth > innerWidth); await ph.screenshot({ path: OUT + '/invite-note-phone.png' });
    assert.equal(open1, false, 'one line, even the first time (Invite stays one step)'); assert.equal(open2, false, 'one line after that'); assert.equal(over, false, 'fits a phone'); assert.deepEqual(errs, []);
    // the same link, for an AI helper: a plain-text guide that points at the MCP address and never asks for a key
    const tl = await pg.evaluate(() => TribeClient.api('/tribe-link')), code = (tl.link || '').split('/join/')[1] || '';
    const mdr = await fetch(B + '/join/' + code + '.md'), md = await mdr.text();
    assert.equal(mdr.status, 200, 'the guide answers'); assert.match(mdr.headers.get('content-type'), /text\/markdown/); assert.match(md, /\/mcp`/); assert.match(md, /get_guide/);
    const red = await fetch(B + tl.short.replace(/^https?:\/\/[^/]+/, ''), { headers: { Accept: 'text/markdown' } });
    assert.match(await red.text(), /^# Join /, 'the tribe link itself answers an agent in markdown');
    assert.equal((await fetch(B + '/join/NOPE123.md')).status, 410, 'an old code says so');
    assert.match(await (await fetch(B + '/join/' + code)).text(), new RegExp(code + '\\.md'), 'the join page links its text version');
    console.log('invite_note_test: passed');
    await b.close();
  } finally { srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
