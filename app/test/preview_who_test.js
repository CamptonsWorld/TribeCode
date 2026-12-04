// The preview's "whose version" row (docs/TRIBE-AGENTS-SEAMLESS.md wave 3), in a real tribe in Chromium: hidden when
// nothing waits; with a waiting change it shows Everyone and Mine, and Mine loads that version.
// Usage: node app/test/preview_who_test.js   (TRIBE_SHOTS_DIR=<dir> keeps the screenshot)
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 7600 + Math.floor(Math.random() * 300), B = `http://localhost:${PORT}`, OUT = process.env.TRIBE_SHOTS_DIR || os.tmpdir();
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvwho-'));
  const repo = path.join(dir, 'repo'); fs.mkdirSync(repo); fs.writeFileSync(path.join(repo, 'index.html'), '<h1>shared</h1>');
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: repo }); g('init', '-q', '-b', 'main'); g('add', '-A'); g('commit', '-qm', 'one');
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9', '--repo', repo], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1' }, stdio: 'ignore' });
  const b = await chromium.launch();
  try {
    for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 150)); } }
    const pg = await b.newPage({ viewport: { width: 1360, height: 860 } }); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
    await pg.addInitScript(() => { try { if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'Maya', onboarded: true, tour: { done: true } })); } catch (e) {} });
    await pg.goto(B + '/?skipIntro=1'); await pg.waitForFunction('window.TribeClient && TribeClient.connected() && window.TribePreview', null, { timeout: 25000 });
    await pg.evaluate(() => TribePreview.open()); await pg.waitForSelector('#pvw-iframe', { timeout: 15000 }); await pg.waitForTimeout(800);
    assert.equal(await pg.$eval('#pvw-who', e => e.classList.contains('hidden')), true, 'hidden while nothing waits');
    const r = await pg.evaluate(() => TribeClient.api('/code/file', { method: 'PUT', body: { path: 'index.html', text: '<h1>mine</h1>', message: 'mine', wait: true } }));
    assert.ok(r, 'saved on my line');
    await pg.waitForFunction(() => { const w = document.querySelector('#pvw-who'); return w && !w.classList.contains('hidden') && w.querySelectorAll('[data-who]').length === 2; }, null, { timeout: 15000 });
    const before = await pg.$eval('#pvw-iframe', f => f.src);
    await pg.click('[data-who]:not([data-who=""])'); await pg.waitForFunction(was => document.querySelector('#pvw-iframe').src !== was, before, { timeout: 10000 });
    const after = await pg.$eval('#pvw-iframe', f => f.src);
    assert.match(await (await fetch(after.replace(/^http:\/\/[^/]+/, B))).text(), /mine/, 'Mine shows my waiting change');
    assert.match(await (await fetch(before.replace(/^http:\/\/[^/]+/, B))).text(), /shared/, 'Everyone is still the shared version');
    assert.equal(await pg.$eval('[data-who=""]', e => e.getAttribute('aria-selected')), 'false');
    await pg.waitForTimeout(500); await pg.screenshot({ path: path.join(OUT, 'preview-whose-version.png') });
    assert.deepEqual(errs, []);
    console.log('preview_who_test: passed');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
