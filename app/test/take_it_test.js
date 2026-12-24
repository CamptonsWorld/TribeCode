// Take it (docs/TAKE-IT.md; server/takeit.js, app/ui/takeit-core.js, app/ui/takeit.js). Host Camp (a lead, with an AI of
// his own) and builder Maya (no AI) in the project "Game".
//   1. The core: the brief (mcp and copy), the card line for each way, the 2-hour nudge.
//   2. Server: by hand (Maya can't take it twice), copy (the brief comes back), Send to my AI (the brief lands in the private
//      thread; work_update notes it; work_done moves it to Review and tells Camp; another task's work_done is refused),
//      the tribe's AI (an open ask the next AI takes), Hand back (open again, with the reason; the AI is told to stop), no
//      AI of your own (Send to my AI says connect one), a bug taken through its task.
//   3. Browser: the task board row says Take it; the sheet offers the ways; Copy shows the brief; the row then says who and
//      how, Done and Hand back; Hand back opens it again. The Overview's Needs you shows what Camp's AI finished.
// Usage: node app/test/take_it_test.js      (TAKEIT_SHOTS=<folder> saves screenshots)
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const K = require(path.join(ROOT, 'app/ui/takeit-core.js'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SHOTS = process.env.TAKEIT_SHOTS || '';
const ok = m => console.log('ok ', m);

// ---------- 1. the core ----------
{
  const t = { id: 't-1', title: 'Fix the curtain', body: 'It sticks halfway.', subtasks: [{ t: 'Find why', done: true }, { t: 'Fix it' }] };
  const m = K.brief(t, { mode: 'mcp', principles: '- Keep it simple.' });
  assert.match(m, /^# Fix the curtain/); assert.match(m, /It sticks halfway/); assert.match(m, /- \[x\] Find why/); assert.match(m, /Keep it simple/);
  assert.match(m, /work_update \(id "t-1"\)/); assert.match(m, /work_done/);
  const c = K.brief(t, { mode: 'copy', by: 'Camp Wilkins' });
  assert.doesNotMatch(c, /work_done/); assert.match(c, /Reply with "Done"/); assert.match(c, /so Camp can mark it done/);
  const names = { camp: 'Camp', maya: 'Maya', px: "Camp's Pixel", fl: 'Flint · laptop' }, nameOf = id => names[id] || '';
  const how = (took, extra = {}) => K.how({ took, ...extra }, { nameOf, meId: 'camp' });
  assert.equal(how({ how: 'me', by: 'camp' }).text, 'You · by hand');
  assert.equal(how({ how: 'me', by: 'maya' }).text, 'Maya · by hand');
  assert.equal(how({ how: 'copy', by: 'maya' }).text, 'Maya · with an AI');
  assert.equal(how({ how: 'ai', by: 'camp', agent: 'px' }).text, 'Your AI · Pixel');
  assert.equal(how({ how: 'ai', by: 'maya', agent: 'px' }).text, "Maya's AI · Pixel");
  assert.equal(how({ how: 'tribe', by: 'maya' }).text, 'Waiting for a tribe AI');
  assert.equal(how({ how: 'tribe', by: 'maya' }, { assignee: 'fl' }).text, 'Flint · tribe AI');
  assert.equal(K.how({}, {}), null);
  const old = new Date(Date.now() - K.NUDGE_MS - 60_000).toISOString(), fresh = new Date().toISOString();
  assert.equal(K.stale({ status: 'doing', took: { how: 'ai', at: old } }), true, 'quiet for over 2 hours');
  assert.equal(K.stale({ status: 'doing', took: { how: 'ai', at: old, last: fresh } }), false, 'a progress note resets it');
  assert.equal(K.stale({ status: 'review', took: { how: 'ai', at: old } }), false, 'finished work is not stuck');
  assert.equal(K.stale({ status: 'doing', took: { how: 'me', at: old } }), false, 'by hand is never nudged');
  ok('core: the brief, the card line for each way, the 2-hour nudge');
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takeit-')), home = path.join(dir, 'home'), folder = path.join(home, 'Game');
  fs.mkdirSync(folder, { recursive: true });
  const PORT = 8640 + Number(process.env.TRIBE_PORT_OFFSET || 0), B = `http://localhost:${PORT}`;
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'],
    { env: { ...process.env, HOME: home, USERPROFILE: home, TRIBE_TEST: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_NO_GH: '1', TRIBE_NO_REVEAL: '1', TRIBE_STORE_SETTLE_MS: '400' }, stdio: process.env.TK_DEBUG ? 'inherit' : 'ignore' });
  const SYS = '/usr/bin/google-chrome';
  const b = await chromium.launch(fs.existsSync(SYS) ? { executablePath: SYS, args: ['--no-proxy-server'] } : {}); const errs = [];
  let pid = '';
  const api = async (p, method = 'GET', body, tok) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...(pid ? { 'X-Project': pid } : {}) }, body: body ? JSON.stringify(body) : undefined }); const j = await r.json().catch(() => ({})); return { status: r.status, ...j }; };
  const must = async (...a) => { const r = await api(...a); assert.equal(r.status, 200, `${a[1] || 'GET'} ${a[0]}: ${JSON.stringify(r).slice(0, 300)}`); return r; };
  const mcp = async (tok, method, params = {}) => { const r = await fetch(B + '/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: 'Bearer ' + tok, ...(pid ? { 'X-Project': pid } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }); const j = await r.json(); return j.result || j; };
  const call = async (tok, name, args = {}) => { const r = await mcp(tok, 'tools/call', { name, arguments: args }); return { err: !!r.isError, text: (r.content || [{}])[0].text || JSON.stringify(r) }; };
  const until = async (fn, what, ms = 15000) => { const end = Date.now() + ms; for (;;) { let v = null; try { v = await fn(); } catch {} if (v) return v; if (Date.now() > end) throw new Error('timed out: ' + what); await sleep(200); } };
  const shot = async (pg, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
  try {
    for (let i = 0; i < 200; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch {} await sleep(150); }
    const camp = (await must('/bootstrap', 'POST', { name: 'Camp' })).token;
    pid = (await must('/projects', 'POST', { name: 'Game' }, camp)).project.id;
    await must(`/projects/${pid}/folder`, 'PUT', { path: '~/Game', gitInit: true }, camp);
    const inv = (await must('/invites', 'POST', { role: 'builder', maxUses: 1, project: pid }, camp)).invite;
    const maya = (await must('/join', 'POST', { code: inv.code, name: 'Maya' })).token;
    const key = (await must('/invite-agent', 'POST', { kind: 'claude', preset: 'build' }, camp)).token;
    await mcp(key, 'initialize', { protocolVersion: '2025-06-18' });
    const tools = (await mcp(key, 'tools/list')).tools.map(t => t.name);
    assert.ok(tools.includes('work_update') && tools.includes('work_done'), 'the AI gets work_update and work_done');
    const task = async title => (await must('/tasks', 'POST', { title, body: `Notes for ${title}.` }, camp)).task;
    const get = async id => (await must('/tasks', 'GET', null, camp)).tasks.find(t => t.id === id);
    const take = (id, how, tok = camp) => api(`/tasks/${id}/take`, 'POST', { how }, tok);

    // by hand
    const t1 = await task('Paint the stage');
    let r = await take(t1.id, 'me'); assert.equal(r.status, 200, JSON.stringify(r));
    assert.equal(r.task.status, 'doing'); assert.equal(r.task.took.how, 'me'); assert.equal(r.task.doer, 'me');
    const campId = r.task.assignee;
    r = await take(t1.id, 'me', maya); assert.equal(r.status, 409); assert.match(r.error || '', /Camp already has this/);
    ok('by hand: it is yours and in progress; nobody takes it twice');

    // copy for any AI
    const t2 = await task('Write the lobby sign');
    r = await take(t2.id, 'copy', maya); assert.equal(r.status, 200, JSON.stringify(r));
    assert.equal(r.task.took.how, 'copy'); assert.match(r.brief, /^# Write the lobby sign/); assert.match(r.brief, /Notes for Write the lobby sign/); assert.match(r.brief, /Reply with "Done"/); assert.match(r.brief, /## Our principles/);
    ok('copy for any AI: the brief comes back with the notes and the principles');

    // Send to my AI
    const t3 = await task('Fix the curtain');
    r = await take(t3.id, 'ai'); assert.equal(r.status, 200, JSON.stringify(r));
    const aiId = r.task.assignee; assert.notEqual(aiId, campId); assert.equal(r.task.doer, 'agent'); assert.equal(r.task.took.agent, aiId); assert.equal(r.task.status, 'doing');
    const th = await must(`/yoke/${encodeURIComponent(aiId)}`, 'GET', null, camp);
    const sent = th.messages.find(x => x.by === 'owner' && /Fix the curtain/.test(x.text)); assert.ok(sent, 'the brief is in the private thread');
    assert.match(sent.text, new RegExp(`work_done`)); assert.match(sent.text, new RegExp(t3.id));
    const inbox = await call(key, 'my_inbox'); assert.match(inbox.text, /Fix the curtain/, 'the AI reads it with my_inbox');
    r = await take(t3.id, 'ai', maya); assert.equal(r.status, 409, 'Maya can\'t take what Camp\'s AI has');
    let c = await call(key, 'work_update', { id: t3.id, note: 'Found it: the rope is too short' }); assert.ok(!c.err, c.text);
    let t = await get(t3.id); assert.equal(t.progress.length, 1); assert.equal(t.progress[0].text, 'Found it: the rope is too short'); assert.ok(t.took.last);
    c = await call(key, 'work_done', { id: t1.id, note: 'not mine' }); assert.ok(c.err, 'an AI can\'t finish a task it does not have'); assert.match(c.text, /not yours/);
    c = await call(key, 'work_done', { id: t3.id, note: 'Made the rope longer' }); assert.ok(!c.err, c.text); assert.match(c.text, /in Review/);
    t = await get(t3.id); assert.equal(t.status, 'review', 'AI work stops at Review'); assert.equal(t.progress[1].text, 'Done: Made the rope longer'); assert.ok(t.took.doneAt);
    const inb = await must('/notifications', 'GET', null, camp).catch(() => null);
    if (inb && Array.isArray(inb.notifications || inb.items)) assert.ok((inb.notifications || inb.items).some(n => /finished a task/.test(n.title || '')), 'Camp is told');
    ok('Send to my AI: the brief lands in the private thread; work_update notes it; work_done moves it to Review');

    // the tribe's AI
    const t4 = await task('Tune the lights');
    r = await take(t4.id, 'tribe', maya); assert.equal(r.status, 200, JSON.stringify(r));
    assert.equal(r.task.assignee, null); assert.equal(r.task.doer, 'agent'); assert.ok(r.task.took.handoff);
    const asks = (await must('/coord/asks', 'GET', null, camp)).asks; const ask = asks.find(a => a.task === t4.id); assert.ok(ask, 'an open ask for the tribe\'s AI');
    c = await call(key, 'take_handoff', { id: ask.id }); assert.ok(!c.err, c.text);
    t = await get(t4.id); assert.equal(t.assignee, aiId, 'the AI that takes the ask has the task'); assert.equal(t.status, 'doing');
    ok('the tribe\'s AI: an open ask; the AI that takes it has the task');

    // no AI of your own
    const t5 = await task('Record the song');
    r = await take(t5.id, 'ai', maya); assert.equal(r.status, 400); assert.match(r.error || '', /Connect your AI first/);
    ok('Send to my AI without an AI says to connect one');

    // Hand back
    r = await api(`/tasks/${t2.id}/handback`, 'POST', { reason: 'Out of time' }, camp); assert.equal(r.status, 200, 'a lead may hand back anyone\'s work');
    r = await api(`/tasks/${t1.id}/handback`, 'POST', {}, maya); assert.equal(r.status, 403, 'Maya can\'t hand back Camp\'s work');
    const t6 = await task('Sweep the floor'); await take(t6.id, 'ai');
    r = await api(`/tasks/${t6.id}/handback`, 'POST', { reason: 'I will do it' }, camp); assert.equal(r.status, 200);
    assert.equal(r.task.status, 'backlog'); assert.equal(r.task.assignee, null); assert.equal(r.task.took, undefined); assert.equal(r.task.handedBack.reason, 'I will do it');
    const th2 = await must(`/yoke/${encodeURIComponent(aiId)}`, 'GET', null, camp); assert.ok(th2.messages.some(x => /Stop working on "Sweep the floor"/.test(x.text)), 'the AI is told to stop');
    ok('Hand back: open again with the reason; the AI is told to stop; only who has it or a lead');

    // a bug, through its task
    const bug = { id: (await must('/lanes/items', 'POST', { lane: 'bug', title: 'The trapdoor squeaks' }, maya)).id };
    const bt = (await must(`/bugs/${bug.id}/task`, 'POST', {}, maya)).task;
    r = await take(bt.id, 'me', maya); assert.equal(r.status, 200);
    const lb = await until(async () => (await must('/lanes', 'GET', null, maya)).lanes.bugs.find(x => x.id === bug.id && x.assignee), 'the bug follows its task');
    assert.equal(lb.assigneeName, 'Maya'); assert.equal(lb.task, bt.id);
    ok('a bug is taken through its task, and shows who is on it');

    // ---------- 3. the browser ----------
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
    await ctx.addInitScript(([n, base, tk, p]) => { try { localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: n, onboarded: true, theme: 'dark', tour: { done: true }, checklist: { setup: true }, server: { url: base, token: tk } })); localStorage.setItem('tribecode.project:' + base, p); localStorage.setItem('tribecode.firstrun.done', '1'); localStorage.setItem('tribecode.lane', 'task'); } catch (e) {} }, ['Camp', B, camp, pid]);
    const cp = await ctx.newPage(); cp.on('pageerror', e => errs.push(`Camp: ${e}`));
    await cp.goto(B + '/?skipIntro=1', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await cp.waitForFunction(p => window.TribeClient && TribeClient.connected() && window.TribeLanes && window.TribeTakeIt && TribeClient.project && TribeClient.project() === p, pid, { timeout: 40000 });
    if (await cp.evaluate(() => document.body.dataset.view) !== 'tasks') await cp.evaluate(() => TribeApp.show('tasks'));
    await cp.evaluate(() => TribeLanes.lane('task'));
    const trow = title => cp.locator('#board .tk-row', { hasText: title }).first();
    await trow('Record the song').waitFor({ timeout: 15000 });
    assert.equal((await trow('Record the song').locator('[data-qa="take"]').innerText()).trim(), 'Take it');
    await trow('Record the song').locator('[data-qa="take"]').click();
    await cp.waitForSelector('#tki-sheet .tki-opt[data-how="me"]');
    assert.equal(await cp.locator('#tki-sheet .tki-opt').count(), 3, 'three ways, plus the tribe\'s AI');
    assert.equal(await cp.locator('#tki-sheet .tki-opt[data-how="ai"]').isDisabled(), false, 'Camp has an AI, so Send to it is on');
    assert.match(await cp.innerText('#tki-sheet'), /Ask the tribe’s AI/); assert.match(await cp.innerText('#tki-sheet'), /Give it to someone/);
    await shot(cp, '01-sheet');
    await cp.click('#tki-sheet .tki-opt[data-how="copy"]');
    await cp.waitForSelector('#tki-sheet .tki-text');
    assert.match(await cp.inputValue('#tki-sheet .tki-text'), /^# Record the song/);
    await shot(cp, '02-brief');
    await cp.click('#tki-sheet [data-close]');
    await cp.waitForFunction(() => { const r = [...document.querySelectorAll('#board .tk-row')].find(x => /Record the song/.test(x.innerText)); return r && /You · with an AI/.test(r.innerText) && r.querySelector('[data-qa="handback"]'); }, null, { timeout: 10000 });
    assert.equal((await trow('Record the song').locator('[data-qa="review"]').innerText()).trim(), 'Done');
    await trow('Record the song').locator('[data-qa="handback"]').click();
    await cp.waitForSelector('#tki-back input[name="reason"]'); await cp.fill('#tki-back input[name="reason"]', 'Maya sings better');
    await cp.click('#tki-back [type="submit"]');
    await cp.waitForFunction(() => { const r = [...document.querySelectorAll('#board .tk-row')].find(x => /Record the song/.test(x.innerText)); return r && r.querySelector('[data-qa="take"]') && /Handed back by Camp/.test(r.innerText); }, null, { timeout: 10000 });
    ok('browser: Take it, the sheet, Copy shows the brief, who and how on the row, Done and Hand back');

    await cp.evaluate(() => TribeLanes.lane('dash'));
    await cp.waitForSelector('#lanes-dash:not([hidden]) #ln-needs');
    const need = cp.locator('#ln-needs .ln-drow', { hasText: 'Fix the curtain' }); await need.waitFor({ timeout: 10000 });
    assert.match(await need.innerText(), /finished · check it/); assert.equal((await need.locator('[data-act="open"]').innerText()).trim(), 'Check it');
    await shot(cp, '03-needs-you');
    ok('Overview: Needs you shows what Camp\'s AI finished, to check');

    assert.deepEqual(errs, [], 'no page errors');
    console.log('\ntake_it_test: all passed');
  } finally { await b.close().catch(() => {}); srv.kill(); await sleep(300); try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }
})().catch(e => { console.error(e); process.exit(1); });
