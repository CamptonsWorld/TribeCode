// The session's app for everyone (docs/SESSION-LINKS.md, 2026-12-06): a guest opens the UCPS app full screen in its own
// tab, that tab reloads by itself when the folder changes (a released change), and Download saves one HTML file with
// the page's stylesheet and script inlined (no preview live-reload helper inside).
// Usage: node app/test/session_app_copy_test.js
'use strict';
process.env.TRIBE_LOOK_STILL ??= '0';   // about what opens by itself (docs/BATCH-TESTING.md)
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const api = (B, tok) => async (p, method = 'GET', body) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, ...j }; };

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ssncopy-'));
  const app = path.join(dir, 'UCPS Theater'); fs.mkdirSync(app);
  fs.writeFileSync(path.join(app, 'index.html'), '<!doctype html><meta charset="utf-8"><title>UCPS Theater</title><link rel="stylesheet" href="styles.css"><body><h1 id="t">Curtain up</h1><script src="app.js"></script></body>');
  fs.writeFileSync(path.join(app, 'styles.css'), 'h1{color:gold}');
  fs.writeFileSync(path.join(app, 'app.js'), 'document.title="UCPS ready";');
  const PORT = 8200 + Math.floor(Math.random() * 80), B = `http://localhost:${PORT}`;
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'],
    { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_TEST_TRIBE: '1', TRIBE_TEST_LIVE: '0' }, stdio: process.env.TL_DEBUG ? 'inherit' : 'ignore' });
  const b = await chromium.launch(); const errs = [];
  try {
    for (let i = 0; i < 160; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch {} await sleep(150); }
    const t = await api(B)('/host/test-tribe', 'POST', { name: 'Campton', from: { folder: app }, code: 'ucps', days: 30, decide: 'everyone', online: false });
    assert.equal(t.status, 200, JSON.stringify(t));
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true }); const fp = await ctx.newPage(); fp.on('pageerror', e => errs.push(String(e)));
    await fp.goto(B + '/join/ucps'); await fp.waitForSelector('#form:not(.hidden)'); await fp.fill('#name', 'Dani'); await fp.click('#go');
    await fp.waitForSelector('.ssn-guide', { timeout: 30000 }); await fp.keyboard.press('Escape').catch(() => {});
    await fp.evaluate(() => document.querySelectorAll('.ssn-sheet, .ssn-guide').forEach(e => e.closest('.ssn-ov, .ssn-root, body > div') && e.remove()));
    await fp.waitForSelector('.ssn-bar [data-sb="app"]', { timeout: 15000 });
    const appMenu = async () => { await fp.evaluate(() => { document.querySelector('.ssn-amenu') || document.querySelector('.ssn-bar [data-sb="app"]').click(); }); await fp.waitForSelector('.ssn-amenu [data-am="save"]'); };
    await appMenu();

    // Download: one HTML file, stylesheet and script inside, no live-reload helper
    const [dl] = await Promise.all([fp.waitForEvent('download', { timeout: 20000 }), fp.evaluate(() => document.querySelector('.ssn-amenu [data-am="save"]').click())]);
    const html = fs.readFileSync(await dl.path(), 'utf8');
    assert.match(dl.suggestedFilename(), /\.html$/);
    assert.match(html, /h1\{color:gold\}/, 'the stylesheet is inlined');
    assert.match(html, /UCPS ready/, 'the script is inlined');
    assert.doesNotMatch(html, /<link[^>]+styles\.css|src="app\.js"/, 'no links back to the host');
    assert.doesNotMatch(html, /__tribe\/live|__tcReload/, 'no preview agent');

    // Full screen: the live app in its own tab, which reloads when the folder changes
    await appMenu();
    const [tab] = await Promise.all([ctx.waitForEvent('page', { timeout: 20000 }), fp.evaluate(() => document.querySelector('.ssn-amenu [data-am="full"]').click())]);
    await tab.waitForSelector('#t', { timeout: 20000 }); assert.equal(await tab.textContent('#t'), 'Curtain up');
    await sleep(1500);
    fs.writeFileSync(path.join(app, 'index.html'), fs.readFileSync(path.join(app, 'index.html'), 'utf8').replace('Curtain up', 'Encore'));
    await tab.waitForFunction(() => document.querySelector('#t') && document.querySelector('#t').textContent === 'Encore', null, { timeout: 20000 });

    // phones: the same two under More
    const ph = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
    await ph.goto(B + '/join/ucps'); await ph.waitForSelector('#form:not(.hidden)'); await ph.fill('#name', 'Jen'); await ph.click('#go');
    await ph.waitForSelector('#ssn-tabs [data-st="more"]', { timeout: 30000 });
    await ph.evaluate(() => TribeSession && document.querySelector('#ssn-tabs [data-st="more"]').click());
    await ph.waitForSelector('.ssn-mi[data-m="full"]'); assert.ok(await ph.$('.ssn-mi[data-m="save"]'));
    assert.deepEqual(errs, []);
    console.log('session_app_copy_test: ok');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
