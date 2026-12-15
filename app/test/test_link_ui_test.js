// Test link screens (docs/TEST-LINK.md), in Chromium against a real tribe: Sharing › Test link makes a link; the host
// sees the strip; a friend's join page says it's a test; Join lands on /try/<code> with the live app full screen and the
// slim bar; Chat opens the real TribeCode beside it; Settings › Calls offers the relay; the TribeCode Test app's first
// screen lists a project to copy in. TRIBE_SHOTS_DIR=<dir> keeps screenshots.
// Usage: node app/test/test_link_ui_test.js
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'), OUT = process.env.TRIBE_SHOTS_DIR || '';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = async (pg, name) => { if (OUT) await pg.screenshot({ path: path.join(OUT, name + '.png') }); };
function serve(dir, port, extra = [], env = {}) { return spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(port), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9', ...extra], { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', ...env }, stdio: 'ignore' }); }
async function up(B) { for (let i = 0; i < 160; i++) { try { if ((await fetch(B + '/api/health')).ok) return; } catch {} await sleep(150); } throw new Error('no server'); }
(async () => {
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tlui-'));
  const repo = path.join(dir, 'learn'); fs.mkdirSync(repo);
  fs.writeFileSync(path.join(repo, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Learn</title><body style="margin:0;font:18px system-ui;background:#FFF8EE;color:#2B2118"><header style="padding:28px 40px;background:#FFB86B"><h1 style="margin:0">Dani and Jen's learning experience</h1></header><main style="padding:32px 40px;display:grid;grid-template-columns:repeat(3,1fr);gap:18px">${['Fractions', 'Planets', 'Spanish'].map(t => `<div style="padding:22px;border:2px solid #2B2118;border-radius:14px;background:#fff"><h2 style="margin:0 0 6px">${t}</h2><p style="margin:0">Lesson 1 · 5 min</p></div>`).join('')}</main></body>`);
  const g = (...a) => execFileSync('git', ['-c', 'user.name=Sam', '-c', 'user.email=s@t', ...a], { cwd: repo }); g('init', '-q', '-b', 'main'); g('add', '-A'); g('commit', '-qm', 'First lessons');
  const PORT = 7800 + Math.floor(Math.random() * 40), B = `http://localhost:${PORT}`;
  const srv = serve(dir, PORT, ['--repo', repo]); let srv2 = null;
  const b = await chromium.launch();
  try {
    await up(B);
    const boot = await (await fetch(B + '/api/bootstrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Camp' }) })).json();
    const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + boot.token };
    const pid = (await (await fetch(B + '/api/projects', { headers: H })).json()).projects[0].id;
    // This test covers the strip, which a tribe has with the Test look off; with it on (the default, docs/TEST-TO-REAL-APP.md)
    // the host's link lives in the Tribe panel instead (app/test/e2e_tribe_look.py).
    assert.equal((await fetch(B + '/api/features', { method: 'POST', headers: H, body: JSON.stringify({ id: 'look', on: false }) })).status, 200);
    await fetch(B + '/api/projects/' + pid, { method: 'PATCH', headers: H, body: JSON.stringify({ name: "Dani and Jen's learning experience", emoji: '📚' }) }).catch(() => {});
    // the host
    const pg = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
    await pg.addInitScript(([bb, t, p]) => { localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'Camp', onboarded: true, theme: 'dark', server: { url: bb, token: t }, checklist: { setup: true }, tour: { done: true } })); localStorage.setItem('tribecode.project:' + bb, p); localStorage.setItem('tribecode.intro.v1', 'seen'); }, [B, boot.token, pid]);
    await pg.goto(B + '/?skipIntro=1'); await pg.waitForFunction('window.TribeClient && TribeClient.connected() && window.TribeLadder && window.TribeTestLink', null, { timeout: 25000 }); await sleep(1500);
    await pg.evaluate(() => TribeLadder.open('friends')); await pg.waitForSelector('[data-tlv="testlink"]', { timeout: 8000 });
    await shot(pg, '01-sharing-test-link-button');
    await pg.click('[data-tlv="testlink"]'); await pg.waitForSelector('#tst-make');
    await pg.click('[data-tst-lasts="today"]'); await pg.click('[data-tst-opens="app"]'); await shot(pg, '02-test-link-make');
    await pg.click('#tst-make'); await pg.waitForSelector('#tst-url', { timeout: 8000 });
    const code = (await pg.inputValue('#tst-url')).match(/\/join\/([A-Za-z0-9]+)/)[1];
    await shot(pg, '03-test-link-made');
    await pg.keyboard.press('Escape'); await pg.waitForSelector('#tst-strip'); await sleep(300);
    assert.match(await pg.textContent('#tst-strip'), /Test link/); await shot(pg, '04-host-strip');
    // a friend
    const fr = await b.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['camera', 'microphone'] }); const fp = await fr.newPage(); fp.on('pageerror', e => errs.push('friend: ' + e));
    await fp.goto(`${B}/join/${code}`); await fp.waitForSelector('#form:not(.hidden)'); await sleep(300);
    assert.match(await fp.textContent('#eyebrow'), /invited to test/); assert.match(await fp.textContent('#go'), /Join the test/);
    await fp.fill('#name', 'Riley'); await shot(fp, '05-friend-join-page');
    await fp.click('#go'); await fp.waitForSelector('#pet-f', { timeout: 15000 });   // bring an office pet
    await fp.fill('#pet-n', 'Nova'); await fp.click('[data-pp="playful"]'); await shot(fp, '05b-friend-brings-pet');
    await fp.click('#pet-go'); await fp.waitForURL(/\/try\//, { timeout: 15000 });
    await fp.waitForSelector('#tt-app iframe', { timeout: 15000 }); await sleep(2500);
    assert.match(await fp.textContent('#tt-name'), /learning experience|Dani/i); assert.match(await fp.textContent('#tt-left'), /left in this test/);
    await shot(fp, '06-friend-live-app');
    await fp.click('#tt-chat'); await fp.waitForFunction(() => { const f = document.querySelector('#tt-side iframe'); return f && f.contentWindow.TribeClient && f.contentWindow.TribeClient.connected(); }, null, { timeout: 25000 }); await sleep(2500);
    await shot(fp, '07-friend-chat-drawer');
    await fp.setViewportSize({ width: 390, height: 844 }); await fp.click('#tt-chat'); await sleep(400); await shot(fp, '08-friend-phone');
    assert.equal(await fp.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'fits a phone');
    // the host sees Riley, then ends the test
    await pg.evaluate(() => TribeTestLink.refresh()); await sleep(600); assert.match(await pg.textContent('#tst-strip'), /1 guest/);
    await shot(pg, '08b-host-before-end'); await pg.click('[data-tls="end"]'); await sleep(1200); assert.equal(await pg.$('#tst-strip'), null, 'the strip goes when the test ends');
    await fp.setViewportSize({ width: 1280, height: 800 }); await fp.reload(); await fp.waitForSelector('.tt-end', { timeout: 10000 }); await shot(fp, '09-friend-test-ended');
    // Settings › Calls
    await pg.evaluate(() => TribeSettings.open('admin')).catch(() => {}); await pg.waitForSelector('#set-relay .rl-opt', { timeout: 10000 });
    await pg.evaluate(() => document.querySelector('#set-relay-row').scrollIntoView({ block: 'center' })); await sleep(300); await shot(pg, '10-settings-calls-relay');
    await pg.keyboard.press('Escape');
    // the TribeCode Test app's first screen
    const real = path.join(dir, 'real'); fs.mkdirSync(path.join(real, '.tribe'), { recursive: true });
    fs.writeFileSync(path.join(real, '.tribe', 'projects.json'), JSON.stringify([{ id: 'learn', name: "Dani and Jen's learning experience", emoji: '📚', repo, members: {} }, { id: 'lantern', name: 'Lantern Run', emoji: '🏮', repo, members: {} }]));
    const P2 = PORT + 50, B2 = `http://localhost:${P2}`, d2 = path.join(dir, 't2'); fs.mkdirSync(d2);
    const htm = path.join(dir, 'downloads'); fs.mkdirSync(htm); fs.writeFileSync(path.join(htm, 'ucps-theater-v1.html'), '<!doctype html><html><head><title>UCPS Theater</title><style>body{background:#07060a;color:#e8b84a;font:28px serif;display:grid;place-items:center;height:100vh;margin:0}</style></head><body><h1>Build the equation of Reality</h1></body></html>');
    srv2 = serve(d2, P2, [], { TRIBE_TEST_TRIBE: '1', TRIBE_TEST_FROM: real, TRIBE_TEST_HTML: htm }); await up(B2);
    const tp = await b.newPage({ viewport: { width: 1280, height: 800 } }); tp.on('pageerror', e => errs.push('test app: ' + e));
    await tp.goto(B2 + '/test-start.html'); await tp.waitForSelector('#go'); await tp.fill('#nm', 'Camp'); await tp.fill('#pn', "Dani and Jen's learning experience"); await shot(tp, '11-test-app-start'); const was = await tp.evaluate(() => document.querySelector('input[name=p]:checked').value); await tp.check('input[name=p][value=folder]'); assert.equal(await tp.isVisible('#fp'), true, 'a folder on this computer'); await tp.fill('#fp', 'C:\\Users\\camp\\Desktop\\UCPS Theater'); await shot(tp, '11b-session-from-folder'); await tp.evaluate(v => { const r = [...document.querySelectorAll('input[name=p]')].find(x => x.value === v); r.checked = true; r.onchange(); }, was);
    await tp.click('#go'); await tp.waitForFunction('window.TribeClient && TribeClient.connected() && document.querySelector("#tst-strip")', null, { timeout: 30000 }); await sleep(1800);
    assert.match(await tp.textContent('#tst-strip'), /Test tribe/); await shot(tp, '12-test-app-ready');
    // the office pets pick up a request in Messages
    await tp.evaluate(() => TribeTestLink.close()); await tp.evaluate(() => window.TribeShell && TribeShell.go('chat')); await sleep(1200);
    await tp.evaluate(() => TribeClient.api('/chat/general', { method: 'POST', body: { text: '@gitcat add a starfield behind the title' } }));
    await tp.waitForFunction(() => /Gitcat is working on it/.test(document.body.innerText), null, { timeout: 15000 }).catch(async e => { await shot(tp, 'zz-fail'); console.log(await tp.evaluate(() => document.querySelector('#main') ? document.querySelector('#main').innerText.slice(-600) : '')); throw e; }); await sleep(800); await shot(tp, '13-pet-picks-up-request');
    // meeting mode: the side chat's Tribe chat tab is the group chat; the host asks Flint and it goes straight through
    await tp.evaluate(() => TribeSideChat.tab('main')); await tp.waitForSelector('#flint .sc-in');
    assert.equal(await tp.isVisible('#flint .sc-bring'), true, 'the host can bring everyone along');
    await sleep(1700); await tp.fill('#flint .sc-in', '@flint make the stars bigger'); await tp.press('#flint .sc-in', 'Enter');
    await tp.waitForFunction(() => /Flint is working on it/.test((document.querySelector('#flint .sc-list') || {}).innerText || ''), null, { timeout: 15000 }).catch(async e => { await shot(tp, 'zz-fail-sc'); console.log(await tp.evaluate(() => (document.querySelector('#flint') || {}).outerHTML.slice(0, 3000))); throw e; }); await sleep(600);
    await shot(tp, '18-side-chat-main');
    assert.equal(await tp.evaluate(() => [...document.querySelectorAll('#flint .sc-tab')].map(t => t.textContent).join('|')), 'Flint|Tribe chat');
    // ...and beside the preview: the host brings everyone there, and the group chat is one tab away from Flint
    await tp.click('#flint [data-bring="preview"]'); await tp.waitForSelector('.flint-mount[data-flctx="preview"] .sc-tabs', { timeout: 15000 });
    await tp.click('.flint-mount[data-flctx="preview"] [data-sct="main"]'); await tp.waitForFunction(() => /Make the stars bigger/.test((document.querySelector('.flint-mount[data-flctx="preview"] .sc-list') || {}).innerText || ''), null, { timeout: 8000 });
    await sleep(1200); await shot(tp, '19-preview-with-group-chat');
    assert.deepEqual(errs.filter(e => !/sandboxed and lacks the 'allow-same-origin'/.test(e)), []);   // the live app runs sandboxed (as on the Dashboard); its own storage reads fail there
    console.log('test_link_ui_test: passed');
  } finally { await b.close(); srv.kill(); if (srv2) srv2.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
