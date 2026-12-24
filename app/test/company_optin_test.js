// Company is turned on, never the default (docs/TRIBE-AGENTS-SEAMLESS.md wave 7), in a real tribe in Chromium: no Company
// row at first; + Add offers it; the first screen is only "Turn on Company"; the setup starts with how changes reach the
// main app; C-suite adds the powers step; finishing writes the rule (a vote, the Executive on the council) and the row appears.
// Usage: node app/test/company_optin_test.js   (TRIBE_SHOTS_DIR=<dir> keeps frames for a GIF)
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 7660 + Math.floor(Math.random() * 30), B = `http://localhost:${PORT}`, OUT = process.env.TRIBE_SHOTS_DIR || '';
let n = 0; const shot = async (pg, k = 1) => { if (!OUT) return; for (let i = 0; i < k; i++) await pg.screenshot({ path: path.join(OUT, `c${String(n++).padStart(3, '0')}.png`) }); };
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coopt-'));
  const repo = path.join(dir, 'repo'); fs.mkdirSync(repo); fs.writeFileSync(path.join(repo, 'index.html'), '<h1>Lantern Run</h1>');
  const g = (...a) => execFileSync('git', ['-c', 'user.name=Sam', '-c', 'user.email=s@t', ...a], { cwd: repo }); g('init', '-q', '-b', 'main'); g('add', '-A'); g('commit', '-qm', 'First playable level');
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9', '--repo', repo], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1' }, stdio: 'ignore' });
  const b = await chromium.launch();
  try {
    for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 150)); } }
    const pg = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
    await pg.addInitScript(() => { try { if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'Maya', onboarded: true, tour: { done: true } })); } catch (e) {} });
    await pg.goto(B + '/?skipIntro=1'); await pg.waitForFunction('window.TribeClient && TribeClient.connected() && TribeClient.project() && window.TribeCompany', null, { timeout: 25000 }); await pg.waitForTimeout(3000);
    assert.equal(await pg.evaluate(() => { const r = document.getElementById('nest-company'); return !!(r && !r.classList.contains('hidden') && r.offsetParent); }), false, 'no Company row until it is turned on');
    await pg.evaluate(() => TribeWidgets.openPicker()); await pg.waitForSelector('#wg-picker [data-wadd="company"]', { timeout: 8000 });
    await pg.click('#wg-picker [data-wadd="company"]'); await pg.waitForSelector('#wg-company', { timeout: 8000 });
    await pg.click('#wg-company'); await pg.waitForSelector('.co-off #co-make', { timeout: 10000 }); await pg.waitForTimeout(500);
    assert.equal(await pg.$('.co-ig-row'), null, 'the first screen shows no board options');
    await shot(pg, 5);
    await pg.click('#co-make'); await pg.waitForSelector('[data-how]', { timeout: 8000 });
    assert.equal(await pg.$$eval('[data-how]', x => x.length), 4); assert.match(await pg.textContent('#cs-q'), /How should changes reach the main app/);
    await shot(pg, 6);
    await pg.click('[data-how="csuite"]'); await pg.waitForSelector('[data-tpl]'); await shot(pg, 2);
    await pg.click('[data-tpl]'); await pg.waitForSelector('#cs-name'); await pg.click('#cs-next');
    await pg.waitForSelector('#co-setup[data-step="who"]'); assert.equal(await pg.$('#cs-style'), null, 'the final say was already decided'); await pg.click('#cs-next');
    await pg.waitForSelector('#co-setup[data-step="powers"]'); assert.equal(await pg.$$eval('.co-pw', x => x.length), 3, 'three C-suite roles');
    assert.equal(await pg.$$eval('[data-power^="exec:"]:checked', x => x.length), 5, 'the Executive starts with every power');
    await pg.uncheck('[data-power="build:vote"]'); await shot(pg, 8);
    await pg.click('#cs-next'); await pg.waitForSelector('#co-setup[data-step="check"]'); assert.match(await pg.textContent('#cs-next'), /Turn on Company/);
    await pg.click('#cs-next'); await pg.waitForFunction(() => { const r = document.getElementById('nest-company') || document.getElementById('wg-company'); return r && r.offsetParent && !document.querySelector('#co-setup'); }, null, { timeout: 15000 }); await pg.waitForTimeout(1200);
    await shot(pg, 6);
    const st = await pg.evaluate(async () => ({ lv: await TribeClient.api(`/projects/${encodeURIComponent(TribeClient.project())}/living`), gs: await TribeClient.api('/groupstyle', { project: TribeClient.project() }) }));
    assert.equal(st.lv.vote, true, 'the Executive votes on changes'); assert.equal(st.lv.rule, 'nobody');
    const gs = st.gs.style || st.gs; assert.equal(gs.style || st.gs.style, 'custom');
    const roles = (gs.roles || st.gs.roles || []); const exec = roles.find(r => r.id === 'cs-exec'); assert.ok(exec && exec.caps.includes('changes.final') && exec.caps.includes('chat.moderate'), JSON.stringify(roles).slice(0, 300));
    const build = roles.find(r => r.id === 'cs-build'); assert.ok(build && !build.caps.includes('changes.final'));
    // wave 7c: the slim board first: who's doing what, the roles and the moderators; the rest under More
    if (!(await pg.$('.co-v2'))) { await pg.click('#nest-company, #wg-company'); }
    await pg.waitForSelector('#co-board-slot .cbo-row', { timeout: 10000 });
    const row = await pg.$eval('#co-board-slot .cbo-row', e => e.textContent); assert.match(row, /Maya/); assert.match(row, /Executive/); assert.match(row, /Moderator/);
    assert.equal(await pg.$eval('#co-more', e => e.open), false, 'role cards, money and the rest wait under More');
    await pg.evaluate(() => scrollTo(0, 0)); await shot(pg, 6);
    await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(500);
    assert.equal(await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'fits a phone');
    assert.deepEqual(errs, []);
    console.log('company_optin_test: passed');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
