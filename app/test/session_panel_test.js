// The Session panel and the bar above Messages, calmer (docs/SESSION-PANEL-PLAN.md, 2026-12-06): the bar is one slim
// row with an App menu (see it, full screen, download a copy); the panel has a hero card for the link, Simple and
// Advanced, and sections that fold away and are remembered; Download a copy is in the preview's More menu too.
// Usage: node app/test/session_panel_test.js   (TRIBE_SHOTS_DIR=<dir> keeps screenshots)
'use strict';
process.env.TRIBE_LOOK_STILL ??= '0';   // about what opens by itself (docs/BATCH-TESTING.md)
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SHOTS = process.env.TRIBE_SHOTS_DIR; const shot = (p, n) => SHOTS ? p.screenshot({ path: path.join(SHOTS, n + '.png') }) : null;
const api = (B, tok) => async (p, method = 'GET', body) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, ...j }; };

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ssnpanel-'));
  const app = path.join(dir, 'UCPS Theater'); fs.mkdirSync(app);
  fs.writeFileSync(path.join(app, 'index.html'), '<!doctype html><title>UCPS</title><h1>Curtain up</h1>');
  const PORT = 8400 + (+process.env.TRIBE_PORT_OFFSET || 0) + Math.floor(Math.random() * 60), B = `http://localhost:${PORT}`;
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'],
    { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_TEST_TRIBE: '1', TRIBE_TEST_LIVE: '0' }, stdio: process.env.TL_DEBUG ? 'inherit' : 'ignore' });
  const b = await chromium.launch(); const errs = [];
  try {
    for (let i = 0; i < 160; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch {} await sleep(150); }
    const t = await api(B)('/host/test-tribe', 'POST', { name: 'Campton', from: { folder: app }, code: 'ucps', days: 30, decide: 'everyone', online: false });
    assert.equal(t.status, 200, JSON.stringify(t));
    const signIn = async ctx => { await ctx.addInitScript(([bb, tok]) => { try { localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'Campton', onboarded: true, theme: 'dark', server: { url: bb, token: tok }, checklist: { setup: true }, tour: { done: true } })); localStorage.setItem('tribecode.intro.v1', 'seen'); } catch {} }, [B, t.token]); };

    // a guest joins: the bar is one slim row
    const g = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage(); g.on('pageerror', e => errs.push('guest ' + e));
    await g.goto(B + '/join/ucps'); await g.waitForSelector('#form:not(.hidden)'); await g.fill('#name', 'Dani'); await g.click('#go');
    await g.waitForSelector('.ssn-guide', { timeout: 30000 }); await g.keyboard.press('Escape');
    await g.waitForSelector('.ssn-bar [data-sb="helper"]', { timeout: 15000 });
    // option B of the chat-header mock-up: on a computer the bar is the top of the sidebar, and the chat header keeps only the channel
    const box = await g.evaluate(() => { const b = document.querySelector('.ssn-bar'), h = document.querySelector('.ssn-sh'); return { side: !!b.closest('#tour-side'), cls: b.classList.contains('ssn-side'), h: Math.round(h.getBoundingClientRect().height), inChat: !!document.querySelector('#view-chat .ssn-bar') }; });
    assert.equal(box.side, true, 'the bar is in the sidebar'); assert.equal(box.cls, true); assert.equal(box.inChat, false, 'nothing above the chat header');
    assert.ok(box.h >= 44 && box.h <= 60, 'the name row is one slim row: ' + box.h);
    assert.equal(await g.$('.ssn-bar [data-sb="panel"]'), null, 'guests have no Session button');
    await g.click('.ssn-bar [data-sb="app"]'); await g.waitForSelector('.ssn-amenu');
    assert.deepEqual(await g.$$eval('.ssn-amenu [data-am]', xs => xs.map(x => x.dataset.am)), ['preview', 'full', 'save', 'guide']);
    await shot(g, 'ssn-bar-menu'); await g.keyboard.press('Escape'); assert.equal(await g.$('.ssn-amenu'), null, 'Escape closes the menu');

    // the host's panel
    const hc = await b.newContext({ viewport: { width: 1400, height: 900 } }); await signIn(hc); const h = await hc.newPage(); h.on('pageerror', e => errs.push('host ' + e));
    await h.goto(B + '/?skipIntro=1'); await h.waitForFunction('window.TribeClient && TribeClient.connected() && window.TribeSession && document.documentElement.classList.contains("session-tribe")', null, { timeout: 25000 });
    await h.evaluate(() => TribeShell.go('chat')); await h.waitForSelector('.ssn-bar [data-sb="panel"]', { timeout: 15000 });
    // the bottom-left profile bar keeps your real picture (it used to fall back to your initial a few seconds after load)
    assert.equal((await api(B, t.token)('/profile', 'PATCH', { avatar: { kind: 'maker', spec: { s: 2, h: 3, hc: 4, e: 1, m: 0, x: 1, sh: 2 }, tint: 'teal' } })).status, 200);
    await h.waitForSelector('#userbar #pf-face svg', { timeout: 10000 }); await sleep(3600);   // past the 3 s repaint
    assert.ok(await h.$('#userbar #pf-face svg'), 'the profile bar still shows the picture after a repaint');
    assert.equal(await h.$eval('#userbar #pf-face', e => e.dataset.pfSig === e.querySelector('svg').outerHTML || !!e.dataset.pfSig), true);
    assert.ok(await h.$('#userbar .pf-dot'), 'with a status dot');
    await h.click('.ssn-bar [data-sb="panel"]'); await h.waitForSelector('.ssn-panel .ssn-hero');
    assert.ok(await h.$('.ssn-hero [data-c="copy"]'), 'the link is the hero');
    const vis = sel => h.evaluate(s => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }, sel);
    assert.equal(await vis('.ssn-sec[data-sec="wait"]'), true); assert.equal(await vis('.ssn-sec[data-sec="people"]'), true);
    assert.equal(await vis('.ssn-sec[data-sec="recs"]'), false, 'Simple hides Recommended'); assert.equal(await vis('.ssn-sec[data-sec="notes"]'), false, 'Simple hides notes');
    assert.equal(await h.$eval('.ssn-sec[data-sec="wait"]', d => d.open), true, 'Waiting for you is open');
    assert.equal(await h.$eval('.ssn-sec[data-sec="people"]', d => d.open), false, 'People is folded');
    assert.match(await h.textContent('.ssn-sec[data-sec="people"] summary'), /Dani/, 'a folded section still says who');
    await shot(h, 'ssn-panel-simple');
    await h.click('.ssn-sec[data-sec="people"] summary'); await h.click('[data-ssnmode="advanced"]');
    assert.equal(await vis('.ssn-sec[data-sec="recs"]'), true, 'Advanced shows Recommended'); assert.equal(await vis('.ssn-sec[data-sec="brain"]'), true);
    await shot(h, 'ssn-panel-advanced');
    await h.click('[data-x]'); await sleep(200); await h.click('.ssn-bar [data-sb="panel"]'); await h.waitForSelector('.ssn-panel .ssn-hero');
    assert.equal(await h.$eval('.ssn-panel', e => e.classList.contains('adv')), true, 'Advanced is remembered');
    assert.equal(await h.$eval('.ssn-sec[data-sec="people"]', d => d.open), true, 'an opened section is remembered');
    await h.click('[data-ssnmode="simple"]'); await h.click('[data-x]');

    // the preview's More menu has Download a copy (every tribe)
    await h.evaluate(() => TribePreview.open()); await h.waitForSelector('#pvw [data-act="savecopy"]', { state: 'attached', timeout: 15000 });

    // phone: the panel fills the screen and folds the same way
    const pc = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await signIn(pc); const p = await pc.newPage();
    await p.goto(B + '/?skipIntro=1'); await p.waitForFunction('window.TribeSession && document.documentElement.classList.contains("session-tribe")', null, { timeout: 25000 });
    await p.evaluate(() => TribeSession.panel()); await p.waitForSelector('.ssn-panel .ssn-sec');
    const ov = await p.evaluate(() => document.querySelector('.ssn-panel').scrollWidth - document.querySelector('.ssn-panel').clientWidth); assert.ok(ov <= 1, 'no sideways scroll on a phone');
    const tap = await p.$eval('.ssn-sec summary', e => e.getBoundingClientRect().height); assert.ok(tap >= 44, 'section rows are easy to tap');
    await shot(p, 'ssn-panel-phone');
    assert.deepEqual(errs.filter(e => !/sandboxed/.test(e)), []);
    console.log('session_panel_test: ok');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
