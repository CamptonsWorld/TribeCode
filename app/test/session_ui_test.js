// The UCPS session link in Chromium, on a computer and a phone (docs/SESSION-LINKS.md): the join page reads as an
// invitation to build; Join opens the whole TribeCode on Messages with the four-panel guide; Bring my agent (name,
// a transferred brain from ChatGPT, or start fresh with a personality); the bar above Messages; a released request
// card's "Open the new version" opens the preview; the host's Session panel. TRIBE_SHOTS_DIR=<dir> keeps screenshots.
// Usage: node app/test/session_ui_test.js
'use strict';
process.env.TRIBE_LOOK_STILL ??= '0';   // about what opens by itself (docs/BATCH-TESTING.md)
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'), OUT = process.env.TRIBE_SHOTS_DIR || '';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = async (pg, name) => { if (OUT) await pg.screenshot({ path: path.join(OUT, name + '.png') }); };
const api = (B, tok) => async (p, method = 'GET', body) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, ...j }; };

(async () => {
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ssnui-'));
  const app = path.join(dir, 'UCPS Theater'); fs.mkdirSync(app);
  fs.writeFileSync(path.join(app, 'index.html'), '<!doctype html><meta charset="utf-8"><title>UCPS Theater</title><body style="margin:0;font:20px system-ui;background:#1B1020;color:#FFE9B0;display:grid;place-items:center;min-height:100vh"><div style="text-align:center"><h1 style="font-size:56px;margin:0">UCPS Theater</h1><p>Act 1 · The Lobby</p></div></body>');
  const PORT = 8100 + Math.floor(Math.random() * 80), B = `http://localhost:${PORT}`;
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'],
    { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_TEST_TRIBE: '1', TRIBE_TEST_LIVE: '0' }, stdio: process.env.TL_DEBUG ? 'inherit' : 'ignore' });
  const b = await chromium.launch(); const errs = [];
  try {
    for (let i = 0; i < 160; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch {} await sleep(150); }
    const t = await api(B)('/host/test-tribe', 'POST', { name: 'Campton', from: { folder: app }, code: 'ucps', days: 30, decide: 'everyone', online: false });
    assert.equal(t.status, 200, JSON.stringify(t));
    const host = api(B, t.token);

    // a friend on a computer
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['camera', 'microphone'] }); const fp = await ctx.newPage(); fp.on('pageerror', e => errs.push('dani: ' + e));
    await fp.goto(B + '/join/ucps'); await fp.waitForSelector('#form:not(.hidden)'); await sleep(300);
    assert.match(await fp.textContent('#lead'), /build/); assert.equal((await fp.textContent('#go')).trim(), 'Join');
    await fp.fill('#name', 'Dani'); await shot(fp, '30-join-page');
    await fp.click('#go'); await fp.waitForSelector('.ssn-guide', { timeout: 30000 }); await sleep(400);
    assert.equal(await fp.evaluate(() => document.body.dataset.view), 'chat', 'opens on Messages');
    assert.equal(await fp.evaluate(() => document.documentElement.classList.contains('session-guest')), true);
    await shot(fp, '31-guide-1');
    for (let i = 0; i < 3; i++) { await fp.click('[data-g="next"]'); await sleep(150); }
    await shot(fp, '32-guide-4');
    await fp.click('[data-g="next"]'); await fp.waitForSelector('.ssn-helper');
    // a transferred brain: copy the prompt into ChatGPT, paste back what it wrote
    await fp.click('[data-f="chatgpt"]'); await fp.click('[data-h="next"]'); await fp.waitForSelector('textarea[name="brain"]');
    assert.match(await fp.evaluate(() => TribeSession.transferPrompt()), /TRIBECODE HELPER[\s\S]*Name:[\s\S]*END/);
    await fp.fill('textarea[name="brain"]', 'TRIBECODE HELPER\nName: Nova\nPicture: 🌟 a gold star\nPersonality: playful, theatrical\nHow you talk: short and warm.\nAbout me: Dani loves theater and gold.\nEND');
    await fp.dispatchEvent('textarea[name="brain"]', 'input'); await fp.waitForSelector('.ssn-ok'); await shot(fp, '33-helper-brain');
    await fp.click('[data-h="next"]'); await fp.waitForSelector('.ssn-helper form');
    assert.equal(await fp.inputValue('.ssn-helper input[name="n"]'), 'Nova', 'the name comes from the profile');
    await fp.click('.ssn-helper [type=submit]');
    await fp.waitForSelector('.ssn-bar .ssn-chip', { timeout: 10000 }); await fp.waitForFunction(() => /Nova/.test(document.querySelector('.ssn-bar').textContent), null, { timeout: 10000 });
    await sleep(800); await shot(fp, '34-messages-with-helper');

    // a request card goes all the way to Released, and the card opens the new version
    await sleep(1700);
    await api(B, (await fp.evaluate(() => JSON.parse(localStorage.getItem('tribecode.settings.v1') || '{}').server.token)))('/chat/general', 'POST', { text: '@flint make the title gold' });
    let card = null; for (let i = 0; i < 40 && !card; i++) { card = ((await host('/chat/general?limit=40')).messages || []).find(m => m.vote && m.vote.request); await sleep(250); }
    assert.ok(card, 'a request card');
    const ok = await host(`/chat/general/vote/${card.id}/approve`, 'POST', {}); assert.equal(ok.status, 200);
    const tk = ok.message.vote.task; assert.ok(tk, 'it became a task');
    assert.equal((await host('/tasks/' + tk.id, 'PATCH', { status: 'done' })).status, 200);
    await fp.waitForSelector(`[data-vote="${card.id}"] [data-vt-new]`, { timeout: 10000 }); await sleep(300);
    await fp.evaluate(id => document.querySelector(`[data-vote="${id}"]`).scrollIntoView({ block: 'center' }), card.id);
    await fp.mouse.move(5, 5); await sleep(400);   // the message that scrolled under the mouse shows its reactions there, over the card
    await shot(fp, '35-released-card');
    await fp.click(`[data-vote="${card.id}"] [data-vt-new]`); await fp.waitForSelector('#preview:not(.hidden), .preview-open, #view-preview:not(.hidden)', { timeout: 10000 }).catch(() => {});
    await sleep(1500); await shot(fp, '36-new-version');

    // a friend on a phone
    const pc = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); const pp = await pc.newPage(); pp.on('pageerror', e => errs.push('jen: ' + e));
    await pp.goto(B + '/join/ucps'); await pp.waitForSelector('#form:not(.hidden)'); await pp.fill('#name', 'Jen'); await shot(pp, '37-phone-join');
    await pp.click('#go'); await pp.waitForSelector('.ssn-guide', { timeout: 30000 }); await sleep(400); await shot(pp, '38-phone-guide');
    await pp.click('[data-g="skip"]'); await sleep(300);
    await pp.evaluate(() => TribeSession.helper()); await pp.waitForSelector('.ssn-helper'); await pp.click('[data-f="fresh"]'); await pp.click('[data-h="next"]');
    await pp.waitForSelector('.ssn-helper form'); await pp.fill('.ssn-helper input[name="n"]', 'Lumina'); await pp.click('[data-p="wise"]'); await shot(pp, '39-phone-helper-fresh');
    await pp.click('.ssn-helper [type=submit]'); await pp.waitForFunction(() => /Lumina/.test((document.querySelector('.ssn-bar') || {}).textContent || ''), null, { timeout: 10000 });
    await sleep(600); await shot(pp, '40-phone-messages');
    assert.equal(await pp.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, 'fits a phone');

    // the host's Session panel
    const hp = await b.newPage({ viewport: { width: 1280, height: 860 } }); hp.on('pageerror', e => errs.push('host: ' + e));
    await hp.addInitScript(([bb, tok]) => { localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'Campton', onboarded: true, theme: 'dark', server: { url: bb, token: tok }, checklist: { setup: true }, tour: { done: true } })); localStorage.setItem('tribecode.intro.v1', 'seen'); }, [B, t.token]);
    await hp.goto(B + '/?skipIntro=1'); await hp.waitForFunction('window.TribeClient && TribeClient.connected() && window.TribeSession', null, { timeout: 25000 }); await sleep(1500);
    await sleep(1700); await host('/chat/general', 'POST', { text: '@flint add a quiz after act 2' }); await sleep(800);
    await hp.evaluate(() => TribeShell.go('chat')); await sleep(600);
    assert.equal(await hp.isVisible('.ssn-bar [data-sb="panel"]'), true, 'the host has the Session panel');
    await hp.click('.ssn-bar [data-sb="panel"]'); await hp.waitForSelector('.ssn-panel'); await sleep(300);
    await hp.click('[data-ssnmode="advanced"]'); await hp.evaluate(() => { document.querySelector('.ssn-sec[data-sec="notes"]').open = true; });   // notes live under Advanced
    await hp.fill('[data-nt="t"]', 'Meeting notes 4 Dec'); await hp.fill('[data-nt="x"]', 'Act 2 needs a quiz.\nDani wants a gold title.\nJen: a starfield on the curtain.');
    await shot(hp, '41-host-session-panel');
    await hp.click('[data-c="notes"]'); await sleep(600);
    assert.match(fs.readFileSync(path.join(app, 'SESSION.md'), 'utf8'), /starfield on the curtain/);
    assert.deepEqual(errs.filter(e => !/allow-same-origin|ResizeObserver/.test(e)), []);
    console.log('session_ui_test: passed');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
