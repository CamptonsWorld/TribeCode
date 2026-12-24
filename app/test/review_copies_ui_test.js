// Review copies screens (docs/REVIEW-COPIES.md), in Chromium against a real tribe: the list shows a copy up for review with
// everyone's faces; opening it plays the live app and the copy side by side (stacked with a switch on a phone); "Looks good"
// counts; the last yes makes it live. TRIBE_SHOTS_DIR=<dir> keeps screenshots.
// Usage: node app/test/review_copies_ui_test.js
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'), OUT = process.env.TRIBE_SHOTS_DIR || '';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = async (pg, name) => { if (OUT) await pg.screenshot({ path: path.join(OUT, name + '.png') }); };
(async () => {
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rvui-'));
  const repo = path.join(dir, 'theater'); fs.mkdirSync(repo);
  fs.writeFileSync(path.join(repo, 'index.html'), '<!doctype html><meta charset="utf-8"><title>Theater</title><body style="margin:0;font:18px system-ui;background:#FFF8EE;color:#2B2118"><h1 style="padding:24px">The stage</h1></body>\n');
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: repo }).toString().trim(); g('init', '-q', '-b', 'main'); g('add', '-A'); g('commit', '-qm', 'one');
  const PORT = 7900 + Math.floor(Math.random() * 60), B = `http://localhost:${PORT}`;
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9', '--repo', repo], { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1' }, stdio: 'ignore' });
  const b = await chromium.launch();
  try {
    for (let i = 0; i < 160; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch {} await sleep(150); }
    const boot = await (await fetch(B + '/api/bootstrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Campton' }) })).json();
    const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + boot.token };
    const pid = (await (await fetch(B + '/api/projects', { headers: H })).json()).projects[0].id; H['X-Project'] = pid;
    const code = (await (await fetch(B + '/api/invites', { method: 'POST', headers: H, body: '{}' })).json()).invite.code;
    const D = { ...H, Authorization: 'Bearer ' + (await (await fetch(B + '/api/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, name: 'Dani' }) })).json()).token };
    const api = (hd, p, m = 'GET', body) => fetch(B + `/api/projects/${pid}${p}`, { method: m, headers: hd, ...(body ? { body: JSON.stringify(body) } : {}) }).then(r => r.json());
    const made = await api(D, '/reviews', 'POST', { title: 'Bigger stage' }); const [, k, sl] = made.id.split('/');
    await api(D, `/living/makes/${k}/${sl}/file`, 'PUT', { path: 'index.html', text: '<!doctype html><meta charset="utf-8"><title>Theater</title><body style="margin:0;font:18px system-ui;background:#1d2433;color:#fff"><h1 style="padding:24px;font-size:64px">THE BIG STAGE</h1></body>\n' });
    await api(D, `/reviews/${k}/${sl}/ready`, 'POST', { note: 'Easier to see from the back row' });
    await api(D, `/reviews/${k}/${sl}/vote`, 'POST', { vote: 'up' });

    for (const [vw, name] of [[{ width: 390, height: 844 }, 'phone'], [{ width: 1400, height: 900 }, 'desktop']]) {
      const pg = await b.newPage({ viewport: vw }); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
      await pg.addInitScript(([bb, t, p]) => { if (window !== window.top) return; localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'Campton', onboarded: true, theme: 'dark', server: { url: bb, token: t }, checklist: { setup: true }, tour: { done: true } })); localStorage.setItem('tribecode.project:' + bb, p); localStorage.setItem('tribecode.intro.v1', 'seen'); }, [B, boot.token, pid]);
      await pg.goto(B + '/?skipIntro=1'); await pg.waitForFunction('window.TribeClient && TribeClient.connected() && window.TribeReview', null, { timeout: 25000 }); await sleep(800);
      if (name === 'phone') await pg.evaluate(() => TribeReview.open());
      else { await pg.evaluate(() => { TribePreview.open(); }); await pg.click('#pvw [data-act=more]'); await pg.click('#pvw-more [data-act=review]'); }   // on a computer: the preview's ⋯ menu
      await pg.waitForSelector('#rv-sheet .rv-copy');
      assert.match(await pg.textContent('#rv-sheet .rv-copy'), /Bigger stage/); assert.match(await pg.textContent('#rv-sheet .rv-copy'), /1 of 2 said yes/);
      await shot(pg, `review-list-${name}`);
      await pg.click('#rv-sheet .rv-copy'); await pg.waitForSelector('#rv-sheet [data-pane="copy"] iframe');
      const frames = await pg.$$eval('#rv-sheet .rv-pane', ps => ps.map(p => getComputedStyle(p).display !== 'none'));
      assert.deepEqual(frames, name === 'phone' ? [false, true] : [true, true], 'side by side on a computer; one at a time on a phone');
      await sleep(900); await shot(pg, `review-compare-${name}`);
      if (name === 'phone') { await pg.click('[data-rv-side="live"]'); assert.deepEqual(await pg.$$eval('#rv-sheet .rv-pane', ps => ps.map(p => getComputedStyle(p).display !== 'none')), [true, false]); continue; }
      await pg.click('[data-rv="up"]'); await pg.waitForFunction(() => /Live now/.test(document.querySelector('#rv-sheet').textContent), null, { timeout: 15000 });
      await shot(pg, 'review-live-desktop');
      assert.match(g('show', 'main:index.html'), /THE BIG STAGE/, 'the last yes made it live');
      assert.deepEqual(errs, []);
    }
    console.log('review_copies_ui_test: passed');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
