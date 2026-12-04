// The sidebar, tidied: the row is called Agents, the Messages fold-out lights the conversation that is really open
// (a DM lights its row, not #general), only lists conversations (the agents' room is the Agents row), shows your own
// agent by its short name, and the Code and Add rows line up with the rows above them.
// Usage: node app/test/sidebar_tidy_live_test.js
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 7640 + Math.floor(Math.random() * 40), B = `http://127.0.0.1:${PORT}`;
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbtidy-')); const repo = path.join(dir, 'repo'); fs.mkdirSync(repo); fs.writeFileSync(path.join(repo, 'index.html'), '<h1>x</h1>');
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: repo }); g('init', '-q', '-b', 'main'); g('add', '-A'); g('commit', '-qm', 'one');
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9', '--repo', repo], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1' }, stdio: 'ignore' });
  let br;
  try {
    for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 150)); } }
    const boot = await (await fetch(B + '/api/bootstrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Maya' }) })).json();
    const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + boot.token };
    const pj = await (await fetch(B + '/api/projects', { headers: H })).json(); const pid = (Array.isArray(pj) ? pj : pj.projects)[0].id;
    const code = (await (await fetch(B + '/api/invites', { method: 'POST', headers: H, body: '{}' })).json()).invite.code;
    await fetch(B + '/api/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, name: 'Sam' }) });
    br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 1280, height: 820 } });
    await pg.addInitScript(([b, t, p]) => { localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'Maya', onboarded: true, theme: 'dark', server: { url: b, token: t }, checklist: { setup: true }, tour: { done: true } })); localStorage.setItem('tribecode.project:' + b, p); }, [B, boot.token, pid]);
    await pg.goto(B + '/'); await pg.waitForSelector('#nest-chat', { state: 'visible', timeout: 20000 }); await pg.waitForSelector('#pin-repo .nest-row', { timeout: 15000 });
    assert.equal((await pg.innerText('#nest-ws-agents')).trim(), 'Agents', 'the row is called Agents');
    // your own agent, as the server names it ("Claude (demo) · Maya"), shows by its short name
    await pg.evaluate(() => { const s = TribeClient.state(); s.members.push({ id: 'agent-maya-t1', name: 'Claude (demo) · Maya', label: 'Claude (demo)', role: 'agent', owner: s.me.id, color: '#38C6B1', online: true }); });
    await pg.click('#streams-toggle'); await pg.waitForSelector('#nest-streams [data-stream="general"]');
    const labels = await pg.$$eval('#nest-streams .nest-row', els => els.map(e => e.innerText.replace(/\s+/g, ' ').trim()));
    assert.ok(labels.includes('Claude (demo)') && labels.includes('Sam'), 'short names: ' + JSON.stringify(labels));
    assert.equal(await pg.locator('#nest-streams [data-stream="agents"]').count(), 0, 'the agents room is the Agents row');
    const lit = () => pg.$$eval('#nest-streams .nest-row.on', els => els.map(e => e.innerText.replace(/\s+/g, ' ').trim()));
    await pg.click('#nest-streams [data-stream="general"]'); await pg.waitForFunction(() => document.body.dataset.view === 'chat');
    await pg.waitForTimeout(400); assert.deepEqual(await lit(), ['# general']);
    const sam = await pg.$eval('#nest-streams .nest-row:has-text("Sam")', e => e.dataset.stream);
    await pg.click(`#nest-streams [data-stream="${sam}"]`); await pg.waitForFunction(() => String(TribeDM.current()).startsWith('dm-'));
    await pg.waitForFunction(() => [...document.querySelectorAll('#nest-streams .nest-row.on')].map(e => e.innerText.trim()).join() === 'Sam', null, { timeout: 4000 }).catch(() => {});
    assert.deepEqual(await lit(), ['Sam'], 'the DM lights, #general does not');
    // Code and Add line up with the rows above: same icon size, label at the same x
    const box = sel => pg.$eval(sel, e => { const i = e.querySelector('svg').getBoundingClientRect(); const t = [...e.querySelectorAll('span')].find(x => x.textContent.trim()).getBoundingClientRect(); return [Math.round(i.left), Math.round(i.width), Math.round(t.left)]; });
    const ref = await box('#nest-ws-agents');
    assert.deepEqual(await box('#pin-repo .nest-row'), ref, 'Code lines up'); assert.deepEqual(await box('#nest-add'), ref, 'Add lines up');
    console.log('sidebar_tidy_live_test: passed');
  } finally { if (br) await br.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
