// The session link on a phone (docs/SESSION-LINKS.md, guest refresh wave 1 and 4): one row of labelled tabs at the
// bottom (Chat, Board, App, Agent or Panel, More), one header with the channel and the call, the rest under More; the
// host opens on Messages too; the sign-in survives cleared storage (HttpOnly cookie); after your first message a small
// banner offers the app once; an agent's pixel picture and its animated card from the .md sheet. TRIBE_SHOTS_DIR=<dir> keeps screenshots.
// Usage: node app/test/session_phone_test.js
'use strict';
process.env.TRIBE_LOOK_STILL ??= '0';   // about what opens by itself (docs/BATCH-TESTING.md)
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'), OUT = process.env.TRIBE_SHOTS_DIR || '';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = async (pg, name) => { if (OUT) await pg.screenshot({ path: path.join(OUT, name + '.png') }); };
const api = (B, tok) => async (p, method = 'GET', body) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, ...j }; };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' };

(async () => {
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ssnph-'));
  const app = path.join(dir, 'UCPS Theater'); fs.mkdirSync(app);
  fs.writeFileSync(path.join(app, 'index.html'), '<!doctype html><title>UCPS Theater</title><h1>UCPS Theater</h1>');
  const PORT = 8400 + Math.floor(Math.random() * 80), B = `http://localhost:${PORT}`;
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'],
    { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_TEST_TRIBE: '1', TRIBE_TEST_LIVE: '0' }, stdio: process.env.TL_DEBUG ? 'inherit' : 'ignore' });
  const b = await chromium.launch(); const errs = [];
  try {
    for (let i = 0; i < 160; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch {} await sleep(150); }
    const t = await api(B)('/host/test-tribe', 'POST', { name: 'Campton', from: { folder: app }, code: 'ucps', online: false });
    assert.equal(t.status, 200, JSON.stringify(t));
    const host = api(B, t.token);

    // a friend on a phone
    const ctx = await b.newContext(PHONE); const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push('jen: ' + e));
    await pg.goto(B + '/join/ucps'); await pg.waitForSelector('#form:not(.hidden)'); await pg.fill('#name', 'Jen'); await pg.click('#go');
    await pg.waitForSelector('.ssn-guide', { timeout: 30000 }); await pg.click('[data-g="skip"]'); await sleep(900);
    const tabs = await pg.$$eval('#ssn-tabs button', bs => bs.filter(b => b.offsetParent).map(b => b.textContent.trim()));
    assert.deepEqual(tabs, ['Chat', 'Work board', 'App', 'Agent', 'More'], 'labelled tabs: ' + tabs);
    assert.equal(await pg.evaluate(() => document.documentElement.scrollWidth), 390, 'nothing wider than the phone');
    const hidden = await pg.evaluate(() => ['.ab-spark', '[data-ms-chan]', '.cb-pins', '.cb-inv', 'header.titlebar', '#tabbar'].filter(s => { const e = document.querySelector(s); return e && e.offsetParent; }));
    assert.deepEqual(hidden, [], 'one clean header');
    const comp = await pg.evaluate(() => { const c = document.querySelector('#composer-mount').getBoundingClientRect(), t = document.querySelector('#ssn-tabs').getBoundingClientRect(); return c.bottom <= t.top + 1 && c.height > 30; });
    assert.ok(comp, 'the composer sits above the tabs');
    await shot(pg, 'ph-01-chat');
    await pg.evaluate(() => { const l = document.querySelector('#ins-later'); if (l) l.click(); });   // the Home Screen sheet can arrive late
    await pg.click('#ssn-tabs [data-st="more"]'); await pg.waitForSelector('.ssn-more');
    const items = await pg.$$eval('.ssn-more [data-m]', bs => bs.map(b => b.dataset.m));
    for (const k of ['search', 'pins', 'sum', 'bell', 'guide', 'install']) assert.ok(items.includes(k), 'More has ' + k);
    assert.ok(!items.includes('panel'), 'no Session panel for a guest');
    await shot(pg, 'ph-02-more'); await pg.click('.ssn-more [data-x]');
    await pg.click('#ssn-tabs [data-st="board"]'); await sleep(700);
    assert.equal(await pg.evaluate(() => document.querySelector('#ssn-tabs .on').dataset.st), 'board');
    await pg.click('#ssn-tabs [data-st="chat"]'); await sleep(500);

    // pixel pals: a pixel picture and an animated card from an agent's .md sheet
    const px = await pg.evaluate(md => { const a = window.TribePixel.avatar('🌟', '#F26B1D'), sp = window.TribePixel.sprite('🌟', '#F26B1D'), f = window.TribePixel.parse(md);
      window.TribeSession.helperCard({ id: 'x', name: 'Nova', color: '#F26B1D', doc: md, owner: 'Dani' }); return { a: a.slice(0, 22), len: a.length, frames: sp.frames, f }; },
      'TRIBECODE HELPER\nName: Nova\nPicture: 🌟 a gold star with a tiny top hat\nPersonality: playful, theatrical, kind\nHow you talk: Short and warm.\nMy taste for this project: gold, velvet curtains.\nThings to remember:\n- Dani hates tiny text\n- Act 2 needs a quiz\nNever: never spoil the ending.\nEND');
    assert.equal(px.a, 'data:image/png;base64,'); assert.ok(px.len > 500); assert.equal(px.frames, 4);
    assert.equal(px.f.glyph, '🌟'); assert.deepEqual(px.f.remember, ['Dani hates tiny text', 'Act 2 needs a quiz']); assert.equal(px.f.never, 'never spoil the ending.');
    await pg.waitForSelector('.pxp-card .pxp-sprite'); assert.match(await pg.textContent('.pxp-card'), /velvet curtains[\s\S]*tiny text/);
    await sleep(300); await shot(pg, 'ph-05-helper-card'); await pg.click('.ssn-card [data-x]');

    // first message: the app banner, once
    await pg.fill('#composer-mount [contenteditable], #composer-mount textarea', 'hi all').catch(async () => { await pg.click('#composer-mount'); await pg.keyboard.type('hi all'); });
    await pg.keyboard.press('Enter');
    await pg.waitForSelector('#ssn-get', { timeout: 8000 }); await shot(pg, 'ph-03-get-app');
    await pg.click('#ssn-get [data-g="x"]');
    assert.equal(await pg.evaluate(() => !!document.getElementById('ssn-get')), false);

    // the sign-in survives cleared storage
    await pg.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await pg.reload(); await sleep(2500);
    const who = await pg.evaluate(() => (window.TribeClient && window.TribeClient.state() && window.TribeClient.state().me || {}).name);
    assert.equal(who, 'Jen', 'still signed in after storage is cleared');
    await ctx.close();

    // the host on a phone, through their own link: opens on Messages, Panel in the tabs
    const hl = await host('/sessionlink/hostlink', 'POST', {});
    const hc = await b.newContext(PHONE); const hp = await hc.newPage(); hp.on('pageerror', e => errs.push('host: ' + e));
    await hp.goto(B + hl.path); await sleep(4500);
    assert.equal(await hp.evaluate(() => document.body.dataset.view), 'chat', 'the host opens on Messages');
    const htabs = await hp.$$eval('#ssn-tabs button', bs => bs.map(b => b.textContent.trim()));
    assert.deepEqual(htabs, ['Chat', 'Work board', 'App', 'Panel', 'More']);
    await hp.evaluate(() => { const l = document.querySelector('#ins-later'); if (l) l.click(); });
    await hp.click('#ssn-tabs [data-st="panel"]'); await hp.waitForSelector('.ssn-panel'); await sleep(600);
    assert.ok(await hp.evaluate(() => { const r = document.querySelector('.ssn-panel').getBoundingClientRect(); return r.width <= 390 && r.left >= 0; }), 'the panel fits the phone');
    await shot(hp, 'ph-04-host-panel');
    await hc.close();
    assert.deepEqual(errs, []);
    console.log('session_phone_test: passed');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
