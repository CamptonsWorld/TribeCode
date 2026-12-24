// Modern chat basics (Campton, 2026-12-06): a message shows at once looking like a sent one, with a small clock where
// the tick goes, and only gets its tick when the server has it (never a faded copy saying "Sending…", never twice);
// one hover toolbar holds reactions and actions; the living catalog lists shared pictures and links; Flint greets
// plainly and truthfully when no AI is on.
// Usage: node app/test/chat_optimistic_catalog_test.js
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const api = (B, tok) => async (p, method = 'GET', body) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, ...j }; };
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chatopt-'));
  const app = path.join(dir, 'UCPS Theater'); fs.mkdirSync(app); fs.writeFileSync(path.join(app, 'index.html'), '<h1>hi</h1>');
  const PORT = 8500 + (+process.env.TRIBE_PORT_OFFSET || 0) + Math.floor(Math.random() * 60), B = `http://localhost:${PORT}`;
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'],
    { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_TEST_TRIBE: '1', TRIBE_TEST_LIVE: '0' }, stdio: process.env.TL_DEBUG ? 'inherit' : 'ignore' });
  const b = await chromium.launch(); const errs = [];
  try {
    for (let i = 0; i < 160; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch {} await sleep(150); }
    const t = await api(B)('/host/test-tribe', 'POST', { name: 'Campton', from: { folder: app }, code: 'ucps', days: 30, decide: 'everyone', online: false });
    assert.equal(t.status, 200, JSON.stringify(t));
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    await ctx.addInitScript(([bb, tok]) => { try { localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'Campton', onboarded: true, theme: 'dark', server: { url: bb, token: tok }, checklist: { setup: true }, tour: { done: true } })); localStorage.setItem('tribecode.intro.v1', 'seen'); } catch {} }, [B, t.token]);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e)));
    await p.goto(B + '/?skipIntro=1'); await p.waitForFunction('window.TribeClient && TribeClient.connected() && window.TribeChatX', null, { timeout: 25000 });
    await p.evaluate(() => TribeShell.go('chat')); await p.waitForSelector('#chat-input'); await sleep(800);

    // optimistic send: hold the server's answer for a moment
    let release; const held = new Promise(r => { release = r; });
    await p.route('**/api/chat/**', async route => { if (route.request().method() === 'POST' && /curtain gold/.test(route.request().postData() || '')) { await held; } await route.continue().catch(() => {}); });
    await p.fill('#chat-input', 'Make the curtain gold'); await p.press('#chat-input', 'Enter');
    await p.waitForSelector('#chat-list .msg.pending .tk-wait', { timeout: 5000 });
    const look = await p.evaluate(() => { const el = document.querySelector('#chat-list .msg.pending'); return { op: getComputedStyle(el).opacity, text: el.textContent }; });
    assert.equal(look.op, '1', 'the waiting message is not faded'); assert.doesNotMatch(look.text, /Sending/, 'no "Sending…" text');
    assert.equal(await p.$$eval('#chat-list .msg .tk:not(.tk-wait)', xs => xs.filter(x => x.closest('.msg').textContent.includes('curtain gold')).length), 0, 'no tick before the server has it');
    release();
    await p.waitForFunction(() => { const ms = [...document.querySelectorAll('#chat-list .msg')].filter(m => m.textContent.includes('Make the curtain gold')); return ms.length === 1 && !ms[0].classList.contains('pending') && ms[0].querySelector('.tk:not(.tk-wait)'); }, null, { timeout: 10000 });
    await sleep(1200);
    assert.equal(await p.$$eval('#chat-list .msg', xs => xs.filter(m => m.textContent.includes('Make the curtain gold')).length), 1, 'shown once, with its tick');

    // one hover toolbar: reactions and the row's actions
    const row = await p.$('#chat-list .msg.mine:not(.pending)'); const bx = await row.boundingBox(); await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await sleep(300);
    await p.waitForSelector('#qr-bar:not(.hidden) [data-q="actions"]', { timeout: 4000 });

    // Flint, no AI on: a plain, honest greeting
    const H = api(B, t.token);
    await H('/chat/general', 'POST', { text: '@flint' });
    await p.waitForFunction(() => [...document.querySelectorAll('#chat-list .msg.flint-msg')].some(m => /Hi Campton/.test(m.textContent)), null, { timeout: 20000 });
    const fl = await p.$$eval('#chat-list .msg.flint-msg p', xs => xs.map(x => x.textContent).join(' '));
    assert.doesNotMatch(fl, /!/, 'no exclamation marks'); assert.doesNotMatch(fl, /From the Guide/, 'no raw guide dump');

    // the catalog: a link and a picture
    await H('/chat/general', 'POST', { text: 'Look at this https://example.com/theater for the curtain' });
    await H('/chat/general/images', 'POST', { items: [{ data: PNG, mime: 'image/png' }], text: 'The gold I mean' });
    let cat = { items: [] }; for (let i = 0; i < 30 && cat.items.length < 2; i++) { cat = await H('/chat/general/catalog'); await sleep(300); }
    assert.deepEqual(cat.items.map(x => x.kind).sort(), ['image', 'link']);
    assert.equal((await H('/chat/dm-x-y/catalog')).status >= 400, true, 'private chats are not catalogued');
    await p.evaluate(() => TribeCatalog.open()); await p.waitForSelector('.cat .cat-it'); assert.equal((await p.$$('.cat .cat-it')).length, 2);
    await p.click('.cat [data-f="link"]'); assert.equal((await p.$$('.cat .cat-it')).length, 1);
    if (process.env.TRIBE_SHOTS_DIR) await p.screenshot({ path: path.join(process.env.TRIBE_SHOTS_DIR, 'catalog.png') });
    assert.deepEqual(errs.filter(e => !/sandboxed/.test(e)), []);
    console.log('chat_optimistic_catalog_test: ok');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
