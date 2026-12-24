// The project's home is its preview (docs/TRIBE-AGENTS-SEAMLESS.md wave 3 part two), in a real tribe in Chromium: Home
// shows the band, the live app and the side column; Today folds the dashboard away and opens it again; whose version
// appears once a change waits; it fits a phone. TRIBE_SHOTS_DIR=<dir> keeps frames (f000.png…) for a GIF.
// Usage: node app/test/project_home_test.js
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 7650 + Math.floor(Math.random() * 300), B = `http://localhost:${PORT}`, OUT = process.env.TRIBE_SHOTS_DIR || '';
let n = 0; const shot = async (pg, k = 1) => { if (!OUT) return; for (let i = 0; i < k; i++) await pg.screenshot({ path: path.join(OUT, `f${String(n++).padStart(3, '0')}.png`) }); };
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phome-'));
  const repo = path.join(dir, 'repo'); fs.mkdirSync(repo);
  const page = (t, c) => `<!doctype html><body style="margin:0;font:600 30px system-ui;background:${c};color:#fff;display:grid;place-items:center;height:100vh"><div style="text-align:center">Lantern Run<br><span style="font-size:17px;font-weight:400">${t}</span></div></body>`;
  fs.writeFileSync(path.join(repo, 'index.html'), page('The shared version', '#1d3557'));
  const g = (...a) => execFileSync('git', ['-c', 'user.name=Sam', '-c', 'user.email=s@t', ...a], { cwd: repo }); g('init', '-q', '-b', 'main'); g('add', '-A'); g('commit', '-qm', 'First playable level');
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9', '--repo', repo], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1' }, stdio: 'ignore' });
  const b = await chromium.launch();
  try {
    for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 150)); } }
    let pg; const folded = () => pg.evaluate(() => [...document.querySelector('#pj-overview').children].filter(e => !e.matches('.ph-slot') && e.offsetParent !== null && e.offsetHeight > 0).length === 0);
    pg = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
    await pg.addInitScript(() => { try { if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'Maya', onboarded: true, tour: { done: true } })); } catch (e) {} });
    await pg.goto(B + '/?skipIntro=1'); await pg.waitForFunction('window.TribeClient && TribeClient.connected() && window.TribeProjectHome', null, { timeout: 25000 });
    await pg.waitForSelector('#pj-home-slot .ph-frame', { timeout: 20000 }); await pg.waitForTimeout(1200);
    assert.ok(await pg.$eval('#pj-overview', e => e.classList.contains('has-home')), 'home is the preview');
    assert.equal(await folded(), true, 'Today is folded');
    assert.match(await pg.$eval('.ph-side', e => e.textContent), /First playable level/, 'what is new lists the latest change');
    await shot(pg, 6);
    await pg.click('.ph-band [data-ph="today"]'); await pg.waitForTimeout(500);
    assert.equal(await folded(), false, 'Today opens');
    await shot(pg, 5);
    await pg.evaluate(() => scrollTo(0, 0)); await pg.click('.ph-band [data-ph="today"]'); await pg.waitForTimeout(400);
    assert.equal(await folded(), true, 'and folds again');
    await pg.evaluate(p => TribeClient.api('/code/file', { method: 'PUT', body: { path: 'index.html', text: p, message: 'Brighter lanterns', wait: true } }), page('Maya’s change: brighter lanterns', '#c2410c'));
    await pg.waitForFunction(() => document.querySelectorAll('.ph-whos [data-ph-who]').length === 2, null, { timeout: 15000 }); await pg.waitForTimeout(1000);
    await shot(pg, 6);
    const before = await pg.$eval('.ph-frame', f => f.src);
    await pg.click('.ph-whos [data-ph-who]:not([data-ph-who=""])'); await pg.waitForFunction(was => { const f = document.querySelector('.ph-frame'); return f && f.src !== was; }, before, { timeout: 10000 }); await pg.waitForTimeout(1200);
    assert.match(await (await fetch((await pg.$eval('.ph-frame', f => f.src)).replace(/^http:\/\/[^/]+/, B))).text(), /brighter lanterns/);
    await shot(pg, 8);
    await pg.click('.ph-whos [data-ph-who=""]'); await pg.waitForTimeout(1500); await shot(pg, 6);
    // super wave 6a: the Design Studio row sits right under Dashboard and opens on the same live app
    assert.equal(await pg.$eval('#nest-overview', e => e.nextElementSibling && e.nextElementSibling.id), 'nest-canvas', 'Studio is right under Dashboard');
    await pg.click('#nest-canvas'); await pg.waitForSelector('#dfl-home-slot .ph-frame', { state: 'visible', timeout: 15000 }); await pg.waitForTimeout(1200);
    assert.ok(await pg.$('#dfl-home-slot [data-ph="dash"]'), 'the Studio band goes back to the Dashboard');
    assert.ok(await pg.$('#dfl [data-kind]'), 'making something new sits under the app');
    // super wave 6d: Report a bug from the stage says where it was seen
    await pg.click('#dfl-home-slot [data-ph="bug"]'); await pg.waitForSelector('#bug-what', { state: 'visible', timeout: 8000 });
    await pg.fill('#bug-what', 'The lantern flickers'); await shot(pg, 3);
    await pg.click('#invite-modal [data-close]'); await pg.waitForTimeout(300);
    // super wave 6c: the Studio makes apps and games; website, whiteboard, slides and the rest are under + Add
    assert.deepEqual(await pg.$$eval('#dfl .dfl-kinds [data-kind]', b => b.map(x => x.dataset.kind).sort()), ['app', 'game']);
    await pg.click('#dfl-add'); await pg.waitForSelector('#wg-picker [data-cat="make"][data-wadd="slides"]', { state: 'visible', timeout: 8000 });
    assert.equal(await pg.$$eval('#wg-picker .wgx-make [data-wadd]', b => b.length), 7, 'seven makers on the Make shelf');
    await shot(pg, 4);
    await pg.click('#wg-picker [data-wadd="slides"]'); await pg.waitForTimeout(800);
    assert.ok((await pg.evaluate(() => TribeClient.api(`/projects/${encodeURIComponent(TribeClient.project())}/widgets`))).widgets.some(w => w.key === 'slides'), 'Slides is a row for the whole tribe');
    await shot(pg, 6);
    // super wave 6b: a tab of your own, kept apart from the tribe's app
    await pg.click('#dfl-home-slot [data-ph="new"]'); await pg.fill('#dfl-home-slot [data-ph-new] input', 'Moon base');
    let was = await pg.$eval('#dfl-home-slot .ph-frame', f => f.src);
    await pg.click('#dfl-home-slot [data-ph-new] button[value="blank"]');
    await pg.waitForFunction(w => { const f = document.querySelector('#dfl-home-slot .ph-frame'); return f && f.src !== w && document.querySelector('#dfl-home-slot .ph-make'); }, was, { timeout: 15000 }); await pg.waitForTimeout(1200);
    assert.match(await (await fetch((await pg.$eval('#dfl-home-slot .ph-frame', f => f.src)).replace(/^http:\/\/[^/]+/, B))).text(), /Moon base/, 'the new tab shows its own page');
    assert.match(await pg.$eval('#dfl-home-slot .ph-tab[aria-selected="true"]', e => e.textContent), /Moon base.*just you/);
    await shot(pg, 6);
    await pg.click('#dfl-home-slot [data-ph-mk="share"]'); await pg.waitForFunction(() => /shared/.test((document.querySelector('#dfl-home-slot .ph-tab[aria-selected="true"]') || {}).textContent || ''), null, { timeout: 10000 });
    await shot(pg, 4);
    was = await pg.$eval('#dfl-home-slot .ph-frame', f => f.src);
    await pg.click('#dfl-home-slot [data-ph-tab=""]'); await pg.waitForFunction(w => document.querySelector('#dfl-home-slot .ph-frame').src !== w, was, { timeout: 10000 });
    assert.equal(await pg.$('#dfl-home-slot .ph-make'), null, 'the tribe\'s app has no creation card');
    await pg.click('#dfl-home-slot [data-ph="dash"]'); await pg.waitForSelector('#pj-home-slot .ph-frame', { state: 'visible', timeout: 10000 });
    // opened again, or from another project: every frame is that project's own page, its app in place from the first one.
    // The rest of the dashboard never shows for a moment to fold away again, nor the last project's page under this name
    await pg.addInitScript(() => { const seen = window.__seen = []; (function tick() {
      const o = document.querySelector('#pj-overview');
      if (o && o.offsetParent !== null && [...o.children].some(e => e.offsetHeight > 0)) {
        const slot = o.querySelector('.ph-slot:not([hidden]) .ph-name'), name = (slot || o.querySelector('#pj-name') || {}).textContent || '', rest = [...o.children].some(e => !e.matches('.ph-slot') && e.offsetHeight > 0);
        const now = name.trim() + (slot ? ', its app' : '') + (rest ? ', the rest' : ''); if (seen[seen.length - 1] !== now) seen.push(now);
      }
      requestAnimationFrame(tick);
    })(); });
    const first = await pg.evaluate(() => TribeClient.project()), name = await pg.$eval('#pj-home-slot .ph-name', e => e.textContent.trim());
    await pg.reload(); await pg.waitForSelector('#pj-home-slot iframe.ph-frame', { state: 'visible', timeout: 20000 }); await pg.waitForTimeout(800);
    assert.deepEqual(await pg.evaluate(() => window.__seen), [`${name}, its app`], 'after a reload');
    const second = await pg.evaluate(() => TribeClient.api('/projects', { method: 'POST', body: { name: 'Picnic' } }).then(r => (r.project || r).id));
    for (const [id, want] of [[second, 'Picnic, the rest'], [first, `${name}, its app`], [second, 'Picnic, the rest'], [first, `${name}, its app`]]) {
      await pg.evaluate(p => { window.__seen.length = 0; TribeProjects.switchTo(p); }, id);
      await pg.waitForFunction(w => window.__seen.at(-1) === w, want, { timeout: 10000 }); await pg.waitForTimeout(600);
      const seen = await pg.evaluate(() => window.__seen); assert.deepEqual(seen.slice(seen[0] === want ? 0 : 1), [want], `the way to ${want}: ${seen.join(' | ')}`);   // the first frame can still be the page you leave
    }
    await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(700);
    assert.equal(await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'fits a phone');
    if (OUT) await pg.screenshot({ path: path.join(OUT, 'phone.png') });
    assert.deepEqual(errs, []);
    console.log('project_home_test: passed');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
