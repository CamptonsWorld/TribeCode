// The Work board, every chip true, and the Storehouse (docs/WORK-BOARD-PLAN.md; server/lanes.js, server/storehouse.js,
// app/ui/lanes.js, app/ui/storehouse.js). Host Camp (a lead) and builder Maya in the project "Game" (a folder with history).
//   1. Requests: a request card made in chat ("@flint ...") shows with its stage. Maya's card is Voting with the count;
//      Camp's Approve on the board is the same vote as in chat; it becomes Being worked on with Open task, then Released
//      with See it. A saved ask becomes a task and leaves the lane. The lane never says nothing is waiting while a card is.
//   2. Decisions: a closed vote shows its result and counts and goes back to chat; a vote still open is listed as Being
//      decided; /decide shows the person; the time is the real one.
//   3. Plan: the plan as it stands (the vision's lines, milestones) sits above the proposed changes.
//   4. Bugs: Take it (by hand, docs/TAKE-IT.md), then Fixed; the fixed bug stays listed under Fixed lately.
//   5. Ideas: Make a task takes the idea off the list. Prompts: Use counts. All: the request card is in it.
//   6. Storehouse: the released request is Version 1 (who asked, who approved, who built it, the saved version), opens
//      History on that version; a lead closes the iteration (the saved version gets its name) and undoes it; Maya can't.
//   7. Phone 390: ten chips in one row that scrolls inside itself, no sideways page scroll, 36px targets.
//   8. Overview (docs/WORK-BOARD-DASHBOARD.md): the first chip and the default. Counts, Needs you with its buttons, a card per
//      lane, the task board under it; "add anything" guesses the kind (a bug, a task) and saves it there; phone fits.
// Usage: node app/test/work_board_test.js      (WORKBOARD_SHOTS=<folder> saves screenshots)
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SHOTS = process.env.WORKBOARD_SHOTS || '';
const ok = m => console.log('ok ', m);

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'workboard-')), home = path.join(dir, 'home'), folder = path.join(home, 'Game');
  fs.mkdirSync(folder, { recursive: true });
  const PORT = 8560 + Number(process.env.TRIBE_PORT_OFFSET || 0), B = `http://localhost:${PORT}`;
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'],
    { env: { ...process.env, HOME: home, USERPROFILE: home, TRIBE_TEST: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_NO_GH: '1', TRIBE_NO_REVEAL: '1', TRIBE_STORE_SETTLE_MS: '400', TRIBE_LIVING_SQUASH_MS: '200', TRIBE_VERSIONS_SAVE_MS: '200', TRIBE_CONTEXT_DEBOUNCE_MS: '200' }, stdio: process.env.WB_DEBUG ? 'inherit' : 'ignore' });
  const SYS = '/usr/bin/google-chrome';
  const b = await chromium.launch(fs.existsSync(SYS) ? { executablePath: SYS, args: ['--no-proxy-server'] } : {}); const errs = [];
  let pid = '';
  const api = async (p, method = 'GET', body, tok) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...(pid ? { 'X-Project': pid } : {}) }, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, ...j }; };
  const must = async (...a) => { const r = await api(...a); assert.equal(r.status, 200, `${a[1] || 'GET'} ${a[0]}: ${JSON.stringify(r).slice(0, 300)}`); return r; };
  const until = async (fn, what, ms = 15000) => { const end = Date.now() + ms; for (;;) { let v = null; try { v = await fn(); } catch {} if (v) return v; if (Date.now() > end) throw new Error('timed out: ' + what); await sleep(200); } };
  const shot = async (pg, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
  try {
    for (let i = 0; i < 200; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch {} await sleep(150); }
    const camp = (await must('/bootstrap', 'POST', { name: 'Camp' })).token;
    pid = (await must('/projects', 'POST', { name: 'Game' }, camp)).project.id;
    await must(`/projects/${pid}/folder`, 'PUT', { path: '~/Game', gitInit: true }, camp);
    const inv = (await must('/invites', 'POST', { role: 'builder', maxUses: 1, project: pid }, camp)).invite;
    const maya = (await must('/join', 'POST', { code: inv.code, name: 'Maya' })).token;
    await must('/code/file', 'PUT', { path: 'index.html', text: '<h1>Game</h1>\n' }, camp);
    const lanes = async (tok = camp) => (await must('/lanes', 'GET', null, tok)).lanes;
    const say = async (tok, text) => (await must('/chat/general', 'POST', { text }, tok)).message;

    // ---------- seed: one of everything ----------
    await say(maya, '@flint make the title gold');
    const card = await until(async () => (await lanes()).requests.find(r => /title gold/i.test(r.title)), 'the request card is read from chat');
    assert.equal(card.stage, 'vote'); assert.equal(card.yes, 1, 'the asker\'s own yes counts'); assert.equal(card.byName, 'Maya'); assert.equal(card.myVote, null); assert.equal(card.canVote, true);
    assert.deepEqual(card.link, { channel: 'general', msgId: card.id });
    await say(camp, '/vote Should the lobby be red? | Yes | No');
    await say(camp, '/decide Go with the gold theme');
    await must('/lanes/items', 'POST', { lane: 'bug', title: 'The curtain is stuck' }, maya);
    await must('/lanes/items', 'POST', { lane: 'idea', title: 'What if the lights dim' }, maya);
    await must('/lanes/items', 'POST', { lane: 'prompt', title: 'Scene brief', text: 'You are a stage manager. Write a brief.' }, camp);
    await must('/lanes/items', 'POST', { lane: 'plan', title: 'Act 2 before the lobby', text: 'The lobby can wait.' }, maya);
    await must('/lanes/items', 'POST', { lane: 'ask', title: 'Can someone record the song' }, maya);
    await must('/tasks', 'POST', { title: 'Paint the stage' }, camp);
    await must('/vision', 'PUT', { text: '# Vision\n\nA small theater game for four friends.\nIt runs in a browser.\n' }, camp);
    let L = await lanes();
    assert.equal(L.voting.length, 1, 'the open poll is listed'); assert.equal(L.voting[0].title, 'Should the lobby be red?'); assert.equal(L.voting[0].poll, true);
    const said = L.decisions.find(x => x.title === 'Go with the gold theme'); assert.ok(said, '/decide is a decision'); assert.equal(said.byName, 'Camp'); assert.equal(said.how, 'said');
    assert.ok(Date.now() - Date.parse(said.at) < 5 * 60_000, 'a decision carries the real time, not midnight: ' + said.at);
    ok('the server reads request cards, open votes and decisions as they are');

    // ---------- the browser ----------
    const page = async (tok, name, phone) => {
      const ctx = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1400, height: 900 }, isMobile: !!phone, hasTouch: !!phone, deviceScaleFactor: phone ? 2 : 1, permissions: ['clipboard-read', 'clipboard-write'] });
      await ctx.addInitScript(([n, base, t, p]) => { try { localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: n, onboarded: true, theme: 'dark', tour: { done: true }, checklist: { setup: true }, server: { url: base, token: t } })); localStorage.setItem('tribecode.project:' + base, p); localStorage.setItem('tribecode.firstrun.done', '1'); } catch (e) {} }, [name, B, tok, pid]);
      const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(`${name}: ${e}`));
      await pg.goto(B + '/?skipIntro=1', { waitUntil: 'domcontentloaded', timeout: 90000 });
      await pg.waitForFunction(p => window.TribeClient && TribeClient.connected() && window.TribeLanes && window.TribeStorehouse && TribeClient.project && TribeClient.project() === p, pid, { timeout: 40000 });
      if (phone) { try { await pg.click('#ins-later', { timeout: 1500 }); } catch {} }
      return pg;
    };
    const lane = async (pg, k) => {
      if (await pg.evaluate(() => document.body.dataset.view) !== 'tasks') { await pg.evaluate(() => TribeApp.show('tasks')); await pg.waitForSelector('#view-tasks:not(.hidden) #ln-chips', { timeout: 15000 }); }
      await pg.evaluate(k2 => TribeLanes.lane(k2), k); await pg.waitForSelector(`#view-tasks[data-lane="${k}"]`); if (k === 'dash') await pg.waitForSelector('#lanes-dash:not([hidden]) .ln-stats'); else if (k !== 'task') await pg.waitForSelector('#lanes-list:not([hidden])');
      await sleep(350);
    };
    const row = (pg, text) => pg.locator('#lanes-list .ln-row', { hasText: text }).first();
    const text = pg => pg.evaluate(() => document.querySelector('#lanes-list').innerText);
    const cp = await page(camp, 'Camp');

    // the chips: ten, Overview first and the storehouse last, and counts of what is open
    await lane(cp, 'request');
    assert.deepEqual(await cp.$$eval('#ln-chips [data-lane]', bs => bs.map(x => x.dataset.lane)), ['dash', 'all', 'task', 'request', 'idea', 'prompt', 'plan', 'bug', 'decision', 'store']);
    assert.equal((await cp.textContent('#ln-chips [data-lane="request"] .ln-n')).trim(), '2', 'Requests counts the open card and the saved ask');

    // 1. Requests
    let r = row(cp, 'Make the title gold'); await r.waitFor();
    assert.equal(await r.getAttribute('data-stage'), 'vote'); assert.match(await r.innerText(), /Maya asked · 1 of 2 needed to approve/);
    assert.doesNotMatch(await text(cp), /Nothing is waiting to be added/, 'no "nothing waiting" line while a request is waiting');
    await shot(cp, '01-requests-voting');
    await r.locator('[data-act="voteyes"]').click();
    r = cp.locator('#lanes-list .ln-row[data-stage="working"]', { hasText: 'Make the title gold' }); await r.waitFor({ timeout: 10000 });
    assert.match(await r.innerText(), /Flint is working on it/); assert.match(await r.innerText(), /Maya and Camp approved|Camp and Maya approved/);
    const chatCard = (await must('/chat/general?limit=60', 'GET', null, camp)).messages.find(m => m.id === card.id);
    assert.equal(chatCard.vote.status, 'passed', 'the board\'s Approve is the chat card\'s vote'); assert.equal(chatCard.vote.request.stage, 'working');
    const task = chatCard.vote.task; assert.ok(task, 'the approved request became a task');
    await r.locator('[data-act="cardtask"]').click(); await cp.waitForSelector('#view-tasks[data-lane="task"]');
    await cp.waitForFunction(id => window.TribeTasks.current && TribeTasks.current() === id, task.id, { timeout: 8000 }); await cp.evaluate(() => TribeTasks.close()); await sleep(300);
    ok('Requests: the chat card shows as Voting, Approve is the real vote, then Being worked on with its task');
    // the helper changes a file, then the task is done: Released
    await must('/code/file', 'PUT', { path: 'index.html', text: '<h1 style="color:gold">Game</h1>\n' }, camp); await sleep(900);
    await must('/tasks/' + task.id, 'PATCH', { status: 'done' }, camp);
    await lane(cp, 'request');
    r = cp.locator('#lanes-list .ln-row[data-stage="released"]', { hasText: 'Make the title gold' }); await r.waitFor({ timeout: 10000 });
    assert.match(await r.innerText(), /Released/); assert.ok(await r.locator('[data-act="seeit"]').count(), 'See it');
    // a saved ask: Make a task carries its words and takes it off the lane
    const before = (await must('/tasks', 'GET', null, camp)).tasks.length;
    await row(cp, 'Can someone record the song').locator('[data-act="totask"]').click();
    await cp.waitForFunction(() => !/Can someone record the song/.test(document.querySelector('#lanes-list').innerText), null, { timeout: 8000 });
    const tasks = (await must('/tasks', 'GET', null, camp)).tasks; assert.equal(tasks.length, before + 1); assert.ok(tasks.some(t => t.title === 'Can someone record the song'));
    assert.equal((await lanes()).asks.length, 0);
    // asking for something from the board
    await cp.fill('#ln-add-t', 'Can we get a poster'); await cp.click('#ln-add .ln-add-go'); await row(cp, 'Can we get a poster').waitFor({ timeout: 8000 });
    await shot(cp, '02-requests-released');
    ok('Requests: Released with See it; a saved ask becomes a task and leaves; the lane takes a new ask');

    // 2. Decisions
    await lane(cp, 'decision');
    r = row(cp, 'Should the lobby be red?'); await r.waitFor(); assert.match(await r.innerText(), /0 of 2 voted/); assert.ok(await r.locator('[data-act="govote"]').count(), 'an open vote says Vote in chat');
    r = row(cp, 'Make the title gold'); assert.match(await r.locator('.ln-result').innerText(), /Approved/); assert.match(await r.innerText(), /2 approve · 0 not yet/); assert.match(await r.innerText(), /Maya asked/);
    assert.doesNotMatch(await r.innerText(), /someone/i); assert.doesNotMatch(await r.innerText(), /\d+h ago/, 'a decision made now does not say hours ago');
    assert.ok(await r.locator('[data-see]').count(), 'a decided vote goes back to chat');
    assert.match(await row(cp, 'Go with the gold theme').innerText(), /Camp/);
    await shot(cp, '03-decisions');
    await cp.locator('#lanes-list .ln-row', { hasText: 'Should the lobby be red?' }).locator('[data-act="govote"]').click();
    await cp.waitForFunction(() => document.body.dataset.view === 'chat', null, { timeout: 8000 });
    // the poll closes (both vote Yes): it moves from Being decided to Decided, with the winning option
    const poll = (await lanes()).voting[0];
    await must(`/chat/general/vote/${poll.id}/cast`, 'POST', { option: 'o1' }, camp); await must(`/chat/general/vote/${poll.id}/cast`, 'POST', { option: 'o1' }, maya);
    await lane(cp, 'decision');
    await cp.waitForFunction(() => { const x = [...document.querySelectorAll('#lanes-list .ln-row')].find(e => /Should the lobby be red/.test(e.innerText)); return x && x.querySelector('.ln-result') && /Yes/.test(x.querySelector('.ln-result').innerText); }, null, { timeout: 10000 });
    assert.equal((await lanes()).voting.length, 0);
    ok('Decisions: results, counts, the person, the real time, back to chat; open votes are listed until they close');

    // 3. Plan
    await lane(cp, 'plan');
    await cp.waitForSelector('#ln-plan'); assert.match(await cp.innerText('#ln-plan-goal'), /A small theater game for four friends/);
    assert.ok(await cp.evaluate(() => document.querySelector('#ln-plan').getBoundingClientRect().top < document.querySelector('#ln-add').getBoundingClientRect().top), 'the plan sits above the form');
    assert.ok(await cp.evaluate(() => document.querySelector('#ln-add-x').getBoundingClientRect().height) < 140, 'the why box keeps its two lines');
    r = row(cp, 'Act 2 before the lobby'); await r.locator('[data-act="accept"]').click();
    await cp.waitForFunction(() => /Accepted by Camp/.test(document.querySelector('#lanes-list').innerText), null, { timeout: 8000 });
    assert.match((await must('/vision', 'GET', null, camp)).text, /## Plan updates[\s\S]*Act 2 before the lobby/);
    await shot(cp, '04-plan');
    ok('Plan: the plan as it stands on top, a proposed change accepted into it');

    // 4. Bugs
    await lane(cp, 'bug');
    r = row(cp, 'The curtain is stuck'); await r.locator('[data-act="take"]').click();
    await cp.waitForSelector('#tki-sheet .tki-opt[data-how="me"]', { timeout: 8000 }); await cp.click('#tki-sheet .tki-opt[data-how="me"]');
    await cp.waitForSelector('#lanes-list .ln-row [data-act="fixed"]', { timeout: 8000 }); assert.match(await row(cp, 'The curtain is stuck').innerText(), /Camp is on it/);
    await row(cp, 'The curtain is stuck').locator('[data-act="fixed"]').click();
    await cp.waitForFunction(() => /No open bugs\./.test(document.querySelector('#lanes-list').innerText) && /Fixed lately/i.test(document.querySelector('#lanes-list').innerText), null, { timeout: 8000 });
    assert.match(await row(cp, 'The curtain is stuck').innerText(), /fixed by Camp/); L = await lanes(); assert.equal(L.bugs.length, 0); assert.equal(L.fixed.length, 1);
    assert.equal(await cp.locator('#ln-chips [data-lane="bug"] .ln-n:not(.is-zero)').count(), 0, 'the Bugs chip counts open bugs only');
    ok('Bugs: Take it, then Fixed; the fixed bug stays under Fixed lately');

    // 5. Ideas, Prompts, All
    await lane(cp, 'idea');
    await row(cp, 'What if the lights dim').locator('[data-act="totask"]').click();
    await cp.waitForFunction(() => !/What if the lights dim/.test(document.querySelector('#lanes-list').innerText), null, { timeout: 8000 });
    assert.equal((await lanes()).ideas.length, 0, 'the idea left the list when it became a task'); assert.ok((await must('/tasks', 'GET', null, camp)).tasks.some(t => t.title === 'What if the lights dim'));
    await lane(cp, 'prompt'); await row(cp, 'Scene brief').locator('[data-act="use"]').click();
    await cp.waitForFunction(() => /used 1 time/.test(document.querySelector('#lanes-list').innerText), null, { timeout: 8000 });
    assert.equal(await cp.evaluate(() => window.__lnCopied), 'You are a stage manager. Write a brief.');
    await lane(cp, 'all'); const all = await text(cp);
    for (const t of ['Make the title gold', 'Paint the stage', 'Scene brief', 'Go with the gold theme', 'Can we get a poster']) assert.ok(all.includes(t), 'All has: ' + t);
    // an open task with nobody on it says Take it (docs/TAKE-IT.md); its sheet opens and closes
    await row(cp, 'Paint the stage').locator('[data-act="take"]').click(); await cp.waitForSelector('#tki-sheet .tki-opt'); await cp.click('#tki-sheet .ui-x'); await cp.waitForSelector('#tki-sheet', { state: 'detached' });
    await lane(cp, 'task');
    assert.ok(await cp.evaluate(() => { const b2 = document.querySelector('#board'); return b2 && b2.offsetParent !== null; }), 'Tasks shows the task board');
    await shot(cp, '05-all');
    ok('Ideas: Make a task takes the idea off; Prompts: Use copies and counts; All has the request card; Tasks is the board');

    // 6. Storehouse
    const st = await until(async () => { const s = await must('/lanes/storehouse', 'GET', null, camp); const v = s.iterations[0].entries.find(e => e.kind === 'version'); return v && v.sha ? s : null; }, 'the released request points to a saved version');
    const v1 = st.iterations[0].entries.find(e => e.kind === 'version');
    assert.equal(v1.n, 1); assert.equal(v1.askedBy, 'Maya'); assert.deepEqual(v1.approvedBy.slice().sort(), ['Camp', 'Maya']); assert.equal(v1.builtBy, 'Flint'); assert.match(v1.sha, /^[0-9a-f]{40}$/);
    assert.equal(st.iterations[0].open, true); assert.ok(st.totals.saves >= 2, 'saves: ' + st.totals.saves); assert.equal(st.totals.version, 1); assert.equal(st.totals.decision, 2, 'the approval of a request is in its version entry, not a second row'); assert.equal(st.totals.bug, 1); assert.equal(st.totals.plan, 1);
    assert.ok(!st.iterations[0].entries.some(e => e.kind === 'task' && /title gold/i.test(e.title)), 'a released request is a version, not also a task');
    await lane(cp, 'store'); await cp.waitForSelector('#sth .sth-top'); await cp.waitForSelector('#sth .sth-row[data-sth-kind="version"]');
    assert.match(await cp.innerText('#sth-h'), /Everything Game has made and decided/); assert.match(await cp.innerText('#sth-totals'), /1 version · \d+ decisions/);
    r = cp.locator('#sth .sth-row[data-sth-kind="version"]').first();
    assert.match(await r.innerText(), /Version 1: Make the title gold/); assert.match(await r.innerText(), /Maya asked/); assert.match(await r.innerText(), /approved/); assert.match(await r.innerText(), /Flint built it/);
    assert.equal((await r.locator('.sth-id').innerText()).trim(), v1.short);
    await shot(cp, '06-storehouse');
    await r.locator('[data-sth-see]').click(); await cp.waitForSelector('#vr #vr-detail'); await cp.waitForFunction(s => { const c = document.querySelector('#vr .vr-row[aria-current="true"]'); return c && c.dataset.sha === s; }, v1.sha, { timeout: 10000 });
    await cp.waitForFunction(() => /index\.html/.test(document.querySelector('#vr-detail').innerText), null, { timeout: 10000 });   // History opens on that version and shows what changed
    await shot(cp, '07-history-on-version');
    await cp.evaluate(() => TribeVersions.close()); await sleep(400);
    // Maya can't close an iteration; Camp can, and it names the saved version
    assert.equal((await api('/lanes/storehouse/iterations', 'POST', { name: 'First night' }, maya)).status, 403);
    await cp.click('#sth-close'); await cp.waitForSelector('#sth-sheet #sth-name'); assert.equal(await cp.inputValue('#sth-name'), 'Iteration 1');
    await cp.fill('#sth-name', 'First night'); await shot(cp, '08-close-iteration'); await cp.click('#sth-go');
    await cp.waitForSelector('#sth .sth-it[data-it]:not([data-it="now"])', { timeout: 10000 });
    let s2 = await must('/lanes/storehouse', 'GET', null, camp);
    assert.equal(s2.iterations.length, 2); assert.equal(s2.iterations[0].name, 'Iteration 2'); assert.equal(s2.iterations[0].entries.length, 0); assert.equal(s2.iterations[1].name, 'First night'); assert.equal(s2.iterations[1].counts.version, 1);
    const hist = await must(`/projects/${pid}/versions`, 'GET', null, camp); assert.ok(hist.list[0].tags.includes('First night'), 'the newest saved version carries the iteration\'s name in History: ' + JSON.stringify(hist.list[0].tags));
    assert.match(await cp.innerText('#sth-its'), /Now · Iteration 2/); assert.match(await cp.innerText('#sth-its'), /First night/); assert.match(await cp.innerText('#sth-its'), /kept in History as “First night”/);
    assert.equal((await api('/lanes/storehouse/iterations', 'POST', { name: 'first night' }, camp)).status, 409, 'two iterations can\'t share a name');
    await shot(cp, '09-two-iterations');
    await cp.click('#sth-undo'); await cp.waitForFunction(() => document.querySelectorAll('#sth .sth-it').length === 1, null, { timeout: 10000 });
    s2 = await must('/lanes/storehouse', 'GET', null, camp); assert.equal(s2.iterations.length, 1); assert.equal(s2.iterations[0].counts.version, 1);
    assert.deepEqual((await must(`/projects/${pid}/versions`, 'GET', null, camp)).list[0].tags, [], 'undo takes the name off again');
    ok('Storehouse: Version 1 with who asked, approved and built it; History opens on it; an iteration closes with a name and the close undoes');

    // 8. Overview
    await cp.evaluate(() => localStorage.removeItem('tribecode.lane'));
    await cp.reload(); await cp.waitForFunction(() => window.TribeClient && TribeClient.connected() && window.TribeLanes, null, { timeout: 40000 });
    if (await cp.evaluate(() => document.body.dataset.view) !== 'tasks') await cp.evaluate(() => TribeApp.show('tasks'));
    try { await cp.waitForSelector('#view-tasks[data-lane="dash"] #lanes-dash:not([hidden]) .ln-stats', { timeout: 15000 }); } catch (e) { console.log(await cp.evaluate(() => JSON.stringify({ v: document.body.dataset.view, lane: document.querySelector('#view-tasks').dataset.lane, dash: (document.querySelector('#lanes-dash') || {}).outerHTML?.slice(0, 300), cur: TribeLanes.lane() }))); console.log(errs); throw e; }
    assert.ok(await cp.isVisible('#board'), 'the task board stays under the Overview');
    assert.ok(await cp.isVisible('#ln-needs'), 'Needs you is on the Overview');
    for (const k of ['task', 'request', 'bug', 'decision', 'plan', 'idea', 'prompt', 'lately', 'store']) assert.equal(await cp.locator(`#lanes-dash .ln-card[data-card="${k}"]`).count(), 1, 'a card for ' + k);
    await cp.fill('#ln-qa-in', 'The lobby door is broken');
    assert.equal(await cp.getAttribute('#ln-qa [data-k="bug"]', 'aria-checked'), 'true', 'a broken thing is guessed as a bug');
    await cp.click('#ln-qa .ln-qa-go');
    await until(async () => (await lanes()).bugs.some(x => /lobby door is broken/i.test(x.title)), 'the bug is saved from the Overview');
    await cp.locator('#ln-needs .ln-drow', { hasText: 'The lobby door is broken' }).waitFor({ timeout: 10000 });
    assert.equal(await cp.locator('#ln-needs .ln-drow', { hasText: 'The lobby door is broken' }).locator('[data-act="take"]').count(), 1, 'Needs you has Take it');
    await cp.fill('#ln-qa-in', 'Paint the backdrop');
    assert.equal(await cp.getAttribute('#ln-qa [data-k="task"]', 'aria-checked'), 'true', 'plain words are a task');
    await cp.click('#ln-qa [data-k="idea"]'); assert.equal(await cp.getAttribute('#ln-qa [data-k="idea"]', 'aria-checked'), 'true', 'one tap changes the kind');
    await cp.click('#ln-qa [data-k="task"]'); await cp.click('#ln-qa .ln-qa-go');
    await until(async () => (await must('/tasks', 'GET', null, camp)).tasks.some(t => t.title === 'Paint the backdrop'), 'the task is saved from the Overview');
    await shot(cp, '12-overview');
    await cp.click('#lanes-dash .ln-card[data-card="bug"] [data-go="bug"]'); await cp.waitForSelector('#view-tasks[data-lane="bug"]');
    assert.equal(await cp.evaluate(() => localStorage.getItem('tribecode.lane')), 'bug');
    ok('Overview: counts, Needs you, a card per lane, the task board under it; add anything guesses a bug and a task and saves them');

    // 7. the phone
    const ph = await page(maya, 'Maya', true);
    await lane(ph, 'request'); await ph.waitForSelector('#lanes-list .ln-row');
    const m = await ph.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth, chips: document.querySelectorAll('#ln-chips .ln-chip').length, minH: Math.min(...[...document.querySelectorAll('#ln-chips .ln-chip, #lanes-list .btn')].map(e => e.getBoundingClientRect().height)) }));
    assert.ok(m.sw <= m.w + 1, 'no sideways scroll on a phone: ' + JSON.stringify(m)); assert.equal(m.chips, 10); assert.ok(m.minH >= 36, '36px targets: ' + m.minH);
    await shot(ph, '10-phone-requests');
    await lane(ph, 'store'); await ph.waitForSelector('#sth .sth-row[data-sth-kind="version"]');
    assert.equal(await ph.locator('#sth-close').count(), 0, 'a builder sees no Close this iteration');
    const m2 = await ph.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth })); assert.ok(m2.sw <= m2.w + 1, 'storehouse fits a phone: ' + JSON.stringify(m2));
    await shot(ph, '11-phone-storehouse');
    await lane(ph, 'dash');
    const m3 = await ph.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth })); assert.ok(m3.sw <= m3.w + 1, 'the Overview fits a phone: ' + JSON.stringify(m3));
    await shot(ph, '13-phone-overview');
    ok('phone: ten chips, one list, no sideways scroll, the storehouse reads the same');

    assert.deepEqual(errs, [], 'no page errors');
    console.log('\nwork_board_test: all passed');
  } finally { await b.close().catch(() => {}); srv.kill(); await sleep(300); try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }
})().catch(e => { console.error(e); process.exit(1); });
