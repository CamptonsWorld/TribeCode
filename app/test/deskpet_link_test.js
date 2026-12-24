// Reaching the desk pet from the app (docs/DESK-PET-PLAN.md wave 2): the Ctrl K entry "Open my desk pet", and "Take it
// to the desktop" on a friend's agent sheet, which fills the pet's name and pixel portrait and opens it.
// Usage: node app/test/deskpet_link_test.js   (TRIBE_SHOTS_DIR=<dir> keeps screenshots)
'use strict';
process.env.TRIBE_LOOK_STILL ??= '0';   // about what opens by itself (docs/BATCH-TESTING.md)
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SHOTS = process.env.TRIBE_SHOTS_DIR; const shot = (p, n) => SHOTS ? p.screenshot({ path: path.join(SHOTS, n + '.png') }) : null;

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dplink-'));
  const app = path.join(dir, 'UCPS Theater'); fs.mkdirSync(app);
  fs.writeFileSync(path.join(app, 'index.html'), '<!doctype html><title>UCPS</title><h1>Curtain up</h1>');
  const PORT = 8600 + (+process.env.TRIBE_PORT_OFFSET || 0) + Math.floor(Math.random() * 60), B = `http://localhost:${PORT}`;
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'],
    { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_TEST_TRIBE: '1', TRIBE_TEST_LIVE: '0' }, stdio: process.env.TL_DEBUG ? 'inherit' : 'ignore' });
  const b = await chromium.launch(); const errs = [];
  try {
    for (let i = 0; i < 160; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch {} await sleep(150); }
    const r = await fetch(B + '/api/host/test-tribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Campton', from: { folder: app }, code: 'ucps', days: 30, decide: 'everyone', online: false }) });
    assert.equal(r.status, 200);

    for (const [vw, vh, tag] of [[1400, 900, 'desk'], [390, 844, 'phone']]) {
      const ctx = await b.newContext({ viewport: { width: vw, height: vh }, ...(tag === 'phone' ? { isMobile: true, hasTouch: true } : {}) });
      const p = await ctx.newPage(); p.on('pageerror', e => errs.push(tag + ': ' + e));
      await p.goto(B + '/join/ucps'); await p.waitForSelector('#form:not(.hidden)'); await p.fill('#name', tag === 'phone' ? 'Jen' : 'Dani'); await p.click('#go');
      await p.waitForSelector('.ssn-guide', { timeout: 30000 }); await p.click('[data-g="skip"]'); await sleep(300);

      // the Ctrl K entry is there
      const labels = await p.evaluate(() => (window.TribePaletteActions || []).flatMap(f => f() || []).map(a => a.label));
      assert.ok(labels.includes('Open my desk pet'), 'palette entry: ' + labels.join(', '));

      // no agent yet: the sheet has no desktop link
      await p.evaluate(() => TribeSession.helper()); await p.waitForSelector('.ssn-helper'); await p.click('[data-f="fresh"]'); await p.click('[data-h="next"]');
      await p.waitForSelector('.ssn-helper form');
      assert.equal(await p.$('.ssn-helper [data-h="desk"]'), null, 'no link before the agent exists');
      const name = tag === 'phone' ? 'Lumina' : 'Pip';
      await p.fill('.ssn-helper input[name="n"]', name); await p.click('.ssn-helper [type=submit]');
      await p.waitForFunction(n => new RegExp(n).test((document.querySelector('.ssn-bar') || {}).textContent || ''), name, { timeout: 10000 });

      // with a helper: the link is there and fills the pet
      await p.waitForSelector('.ssn-helper', { state: 'detached', timeout: 10000 }).catch(() => {}); await sleep(800);
      await p.evaluate(() => TribeSession.helper()); await p.waitForSelector('.ssn-helper [data-h="desk"]'); await sleep(300);
      const box = await p.$eval('.ssn-helper [data-h="desk"]', el => { const r = el.getBoundingClientRect(); return { w: r.width, right: r.right }; });
      assert.ok(box.right <= vw, 'fits the screen');
      await shot(p, `dplink-${tag}-sheet`);
      const pop = ctx.waitForEvent('page', { timeout: 15000 });
      await p.click('.ssn-helper [data-h="desk"]');
      const pet = await pop; await pet.waitForLoadState('domcontentloaded');
      assert.match(pet.url(), /deskpet\.html/);
      const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('tribe.deskpet.v1')));
      assert.equal(saved.v, 1); assert.equal(saved.pet.name, name);
      assert.ok(saved.pet.portrait && saved.pet.portrait.px, 'a pixel portrait came along');
      if (name === 'Lumina') assert.equal(JSON.stringify(saved.pet.portrait.px), await p.evaluate(() => JSON.stringify(TribePortraitData.lumina.px)), 'Lumina gets her own portrait');
      await pet.waitForSelector('#deskpet', { timeout: 10000 }); await sleep(500);
      assert.match(await pet.textContent('body'), new RegExp(name), 'the pet window uses the agent\'s name');
      await shot(pet, `dplink-${tag}-pet`);
      await pet.close();

      // a second take keeps the pet's chats
      await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('tribe.deskpet.v1')); d.chats = [{ id: 'x', title: 'kept', msgs: [] }]; localStorage.setItem('tribe.deskpet.v1', JSON.stringify(d)); TribeDeskPetLink.seed({ name: 'Renamed' }); });
      const again = await p.evaluate(() => JSON.parse(localStorage.getItem('tribe.deskpet.v1')));
      assert.equal(again.pet.name, 'Renamed'); assert.equal(again.chats[0].title, 'kept'); assert.ok(again.pet.portrait.px, 'portrait kept');
      await ctx.close();
    }
    assert.deepEqual(errs, []);
    console.log('deskpet_link_test: ok');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
