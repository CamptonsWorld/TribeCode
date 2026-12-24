// The 1.35 MB of extra translation rows (i18n-more.js) load only for people who read another language (perf audit
// 2026-12-08): an English page never asks for the file; a page in Spanish has the rows before it draws; picking French
// on an English page loads them then and translates.
// Usage: node app/test/i18n_lazy_test.js
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 8200 + Math.floor(Math.random() * 300), B = `http://localhost:${PORT}`;
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'i18nlazy-'));
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1' }, stdio: 'ignore' });
  const b = await chromium.launch();
  try {
    for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 150)); } }
    const open = async lang => {
      const ctx = await b.newContext(), pg = await ctx.newPage(), asked = [], errs = [];
      pg.on('request', r => { if (r.url().includes('i18n-more')) asked.push(r.url()); }); pg.on('pageerror', e => errs.push(String(e)));
      await pg.addInitScript(l => { localStorage.setItem('tribecode.lang', l); localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'Maya', onboarded: true, tour: { done: true } })); }, lang);
      await pg.goto(B + '/?skipIntro=1'); await pg.waitForLoadState('load');
      return { ctx, pg, asked, errs };
    };
    const en = await open('en');
    assert.equal(en.asked.length, 0, 'English never downloads the extra rows');
    assert.equal(await en.pg.evaluate(() => TribeI18n.t('Owner')), 'Owner');
    await en.pg.evaluate(() => TribeI18n.set('fr'));
    await en.pg.waitForFunction(() => TribeI18n.t('Owner') === 'Propriétaire', null, { timeout: 10000 });
    assert.equal(en.asked.length, 1, 'picked once, loaded once'); assert.match(en.asked[0], /\?v=\d+\.\d+\.\d+/, 'stamped like the page');
    assert.deepEqual(en.errs, []); await en.ctx.close();
    const es = await open('es');
    assert.equal(es.asked.length, 1);
    assert.equal(await es.pg.evaluate(() => TribeI18n.t('Owner')), 'Propietario', 'rows are there before the app draws');
    assert.deepEqual(es.errs, []); await es.ctx.close();
    console.log('i18n_lazy_test: passed');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
