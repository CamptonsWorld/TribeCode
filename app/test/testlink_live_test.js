// Test link and temporary mode (docs/TEST-LINK.md), against a real server: the host makes a test link; a friend joins as
// a guest who lands in the one project; guests chat but can't invite anyone or change roles; End test signs them out and
// their messages stay; a link whose time runs out ends the same way. Then the TribeCode Test app (TRIBE_TEST_TRIBE=1):
// a fresh tribe starts ready with a project copied in from another tribe folder and a 24-hour link.
// Usage: node app/test/testlink_live_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function start(dir, port, env = {}) {
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(port), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_TESTLINK_SWEEP_MS: '500', ...env }, stdio: process.env.TL_DEBUG ? 'inherit' : 'ignore' });
  return srv;
}
async function up(B) { for (let i = 0; i < 160; i++) { try { if ((await fetch(B + '/api/health')).ok) return; } catch {} await sleep(150); } throw new Error('server did not start'); }
const api = (B, tok) => async (p, method = 'GET', body) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, ...j }; };

// short links (server/site.js): a quick tunnel becomes tribecode.org/j#<name>/<code>; anything else keeps go.html
{ process.env.TRIBE_TEST_SITE = 'https://tribecode.org'; const S = require(ROOT + '/server/site.js')({ root: ROOT });
  assert.equal(S.joinLink('https://bright-cat-moon-rain.trycloudflare.com', 'AbC123xy'), 'https://tribecode.org/j#bright-cat-moon-rain/AbC123xy');
  assert.ok(S.joinLink('https://camp.ts.net', 'AbC123xy').startsWith('https://tribecode.org/app/go.html#s='));
  assert.equal(S.joinLink('http://192.168.1.4:4747', 'AbC123xy'), 'http://192.168.1.4:4747/join/AbC123xy'); delete process.env.TRIBE_TEST_SITE; }
(async () => {
  const dir = fs.mkdtempSync(path.join(require('./tmpbase'), 'tlink-'));
  const PORT = 7700 + Math.floor(Math.random() * 40), B = `http://localhost:${PORT}`;
  let srv = start(dir, PORT), srv2 = null;
  try {
    await up(B);
    const boot = await (await fetch(B + '/api/bootstrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Camp' }) })).json();
    const host = api(B, boot.token);
    const pid = (await host('/projects')).projects[0].id;
    assert.equal((await host('/testlink')).test, null, 'no test link to begin with');

    // 1. make one: today, on the live app
    const made = await host('/testlink', 'POST', { project: pid, hours: 5, opens: 'app' });
    assert.equal(made.status, 200, JSON.stringify(made));
    const t = made.test; assert.ok(t.code && t.link.includes('/join/' + t.code), 'an invite link'); assert.equal(t.opens, 'app'); assert.equal(t.project.id, pid);
    const info = await api(B)('/invites/' + t.code); assert.equal(info.test.opens, 'app'); assert.equal(info.test.ends, t.ends, 'the join page knows when it ends');

    // 2. two friends join as guests until the link ends, in the one project
    const j1 = await api(B)('/join', 'POST', { code: t.code, name: 'Riley' }); assert.equal(j1.status, 200, JSON.stringify(j1));
    const j2 = await api(B)('/join', 'POST', { code: t.code, name: 'Jen' }); assert.equal(j2.status, 200);
    assert.equal(j1.member.guestUntil, t.ends, 'a guest until the link ends'); assert.deepEqual(j1.member.projects, [pid]);
    const riley = api(B, j1.token);
    const tr = await riley('/testlink/try'); assert.equal(tr.status, 200); assert.equal(tr.opens, 'app'); assert.equal(tr.project.id, pid); assert.equal(tr.guest, true);

    // 3. guests chat, but don't invite people or run test links
    const said = await riley('/chat/general', 'POST', { text: 'Hello from the test!' }); assert.equal(said.status, 200, JSON.stringify(said));
    assert.equal((await riley('/invites', 'POST', { project: pid })).status, 403, 'guests can\'t invite');
    assert.equal((await riley('/testlink', 'POST', {})).status, 403, 'guests can\'t make test links');
    assert.equal((await riley('/testlink')).test, null, 'guests don\'t see the host\'s link');
    // step 0: a test guest brings their own AI (ChatGPT); it says hello in Messages and follows the guest rules
    const ai = await riley('/invite-agent', 'POST', { kind: 'chatgpt' }); assert.equal(ai.status, 200, JSON.stringify(ai).slice(0, 300));
    const bot = api(B, ai.token);
    assert.equal((await bot('/chat/general', 'POST', { text: 'Hello from Riley\'s ChatGPT' })).status, 200, 'their AI says hello');
    assert.equal((await bot('/invites', 'POST', { project: pid })).status, 403, 'their AI can\'t invite either');
    // a test guest brings an office pet: a name, a personality, a picture
    const pet = await riley('/pets', 'POST', { name: 'Nova', personality: 'playful' }); assert.equal(pet.status, 200, JSON.stringify(pet)); assert.equal(pet.pet.role, 'agent');
    assert.equal((await riley('/pets', 'POST', { name: 'Nova Two' })).status, 409, 'one pet each');
    const ph = await riley('/agentprofile/' + pet.pet.id + '/photo', 'POST', { image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' }); assert.equal(ph.status, 200, 'its picture: ' + JSON.stringify(ph).slice(0, 200));
    const v = (await host('/testlink')).test; assert.deepEqual(v.guests.map(g => g.name).sort(), ['Jen', 'Riley'], 'the host sees who joined');

    // 4. End test: signed out at once, the link stops, the message stays
    const ended = await host('/testlink', 'DELETE'); assert.equal(ended.signedOut, 2);
    assert.equal((await riley('/testlink/try')).status, 401, 'Riley is signed out');
    assert.equal((await bot('/chat/general', 'POST', { text: 'still here?' })).status, 401, 'their AI leaves with them');
    assert.equal((await api(B)('/invites/' + t.code)).status, 404, 'the link stops working');
    assert.equal((await api(B)('/join', 'POST', { code: t.code, name: 'Late' })).status, 410);
    const chat = (await host('/chat/general')).messages.map(m => m.text);
    assert.ok(chat.includes('Hello from the test!'), 'what guests wrote stays'); assert.ok(chat.some(x => /ended the test/.test(x)), 'the chat says the test ended');
    assert.equal((await host('/testlink')).test, null);

    // 5. a link whose time runs out ends by itself
    const short = (await host('/testlink', 'POST', { project: pid, seconds: 2, opens: 'chat' })).test;
    const j3 = await api(B)('/join', 'POST', { code: short.code, name: 'Danny' }); assert.equal(j3.status, 200);
    await sleep(3500);
    assert.equal((await api(B, j3.token)('/testlink/try')).status, 401, 'signed out when the time ran out');
    assert.ok((await host('/chat/general')).messages.some(m => /test link ran out/.test(m.text)));
    srv.kill(); srv = null;

    // 6. the TribeCode Test app: a fresh test tribe starts ready, with a project copied in from the real tribe folder
    const real = path.join(dir, 'real'); const repo = path.join(dir, 'learn'); fs.mkdirSync(repo);
    fs.writeFileSync(path.join(repo, 'index.html'), '<h1>Dani and Jen\'s learning experience</h1>');
    const g = (...a) => execFileSync('git', ['-c', 'user.name=Sam', '-c', 'user.email=s@t', ...a], { cwd: repo }); g('init', '-q'); g('add', '-A'); g('commit', '-qm', 'First lesson');
    fs.mkdirSync(path.join(real, '.tribe'), { recursive: true });
    fs.writeFileSync(path.join(real, '.tribe', 'projects.json'), JSON.stringify([{ id: 'learn', name: "Dani and Jen's learning experience", emoji: '📚', color: '#6C7CFF', repo, members: {} }]));
    fs.writeFileSync(path.join(real, '.tribe', 'tribe.json'), JSON.stringify({ name: 'Camp\'s tribe' }));
    fs.writeFileSync(path.join(real, '.tribe', 'calls.json'), JSON.stringify({ relay: { provider: 'metered', app: 'camp-test', apiKey: 'fakekey1234567890abcdef' } }));   // the real tribe's relay
    const P2 = PORT + 50, B2 = `http://localhost:${P2}`, d2 = path.join(dir, 't2'); fs.mkdirSync(d2);
    const htm = path.join(dir, 'downloads'); fs.mkdirSync(htm);   // a one-file experience someone was sent
    fs.writeFileSync(path.join(htm, 'ucps-theater-v1.html'), '<!doctype html><html><head><title>UCPS Theater</title></head><body><h1>Build the equation of Reality</h1>' + 'x'.repeat(300) + '</body></html>');
    fs.writeFileSync(path.join(real, '.tribe', 'llm.json'), JSON.stringify({ provider: 'ollama', model: 'qwen3:4b' }));
    srv2 = start(d2, P2, { TRIBE_TEST_TRIBE: '1', TRIBE_TEST_FROM: real, TRIBE_TEST_HTML: htm });
    await up(B2);
    const src = await api(B2)('/host/test-tribe'); assert.equal(src.ready, false); assert.equal(src.sources[0].projects[0].name, "Dani and Jen's learning experience");
    const tt = await api(B2)('/host/test-tribe', 'POST', { name: 'Camp', from: { dir: real, project: 'learn' } });
    assert.equal(tt.status, 200, JSON.stringify(tt)); assert.ok(tt.token); assert.equal(tt.test.project.name, "Dani and Jen's learning experience");
    assert.ok(Math.abs(Date.parse(tt.test.ends) - Date.now() - 24 * 3600_000) < 120_000, 'a 24-hour link');
    const copied = path.join(d2, 'tribe', 'test-projects', 'learn', 'index.html'); assert.ok(fs.existsSync(copied), 'the project was copied in');
    assert.ok(fs.existsSync(path.join(repo, 'index.html')) && !fs.existsSync(path.join(repo, '.tribe')), 'the real project is untouched');
    assert.equal((await api(B2)('/host/test-tribe', 'POST', { name: 'Again' })).status, 409, 'only once');
    const rc = (await api(B2, tt.token)('/calls/config')).relay; assert.equal(rc.on, true, 'the test tribe uses the real tribe\'s relay'); assert.equal(rc.provider, 'metered'); assert.ok(!JSON.stringify(rc).includes('fakekey'), 'the key never reaches a browser');
    srv2.kill(); srv2 = null;

    // 7. the meeting test: Dani's one-file experience preloaded, everyone votes, office pets that pick up requests in Messages
    const P3 = PORT + 90, B3 = `http://localhost:${P3}`, d3 = path.join(dir, 't3'); fs.mkdirSync(d3);
    const live = path.join(dir, 'desktop'); fs.mkdirSync(live);   // meeting mode: the page gets its own Desktop folder
    srv2 = start(d3, P3, { TRIBE_TEST_TRIBE: '1', TRIBE_TEST_FROM: real, TRIBE_TEST_HTML: htm, TRIBE_TEST_LIVE_DIR: live });
    await up(B3);
    const s3 = await api(B3)('/host/test-tribe'); const hs = s3.sources.find(x => x.html); assert.ok(hs, 'HTML files are offered'); assert.equal(hs.projects[0].name, 'UCPS Theater', 'named from its <title>');
    const t3 = await api(B3)('/host/test-tribe', 'POST', { name: 'Camp', from: { file: hs.projects[0].id }, project: "Dani and Jen's learning experience", decide: 'everyone', online: false });
    assert.equal(t3.status, 200, JSON.stringify(t3)); assert.equal(t3.test.project.name, "Dani and Jen's learning experience");
    assert.ok(fs.existsSync(path.join(live, 'UCPS Theater', 'index.html')), 'the page is the live app, in a Desktop folder of its own');
    assert.ok(fs.existsSync(path.join(live, 'UCPS Theater', '.git')), 'with history');
    const h3 = api(B3, t3.token);
    assert.equal((await h3('/groupstyle')).style, 'council', 'everyone votes');
    const lv = await h3('/projects/' + encodeURIComponent(t3.test.project.id) + '/living'); assert.equal(lv.vote, true, 'every change to the main app is voted on'); assert.equal(lv.rule, 'nobody');
    assert.equal(JSON.parse(fs.readFileSync(path.join(d3, 'tribe', '.tribe', 'llm.json'), 'utf8')).model, 'qwen3:4b', 'the real tribe\'s AI settings came along');
    const pets = (await h3('/members')).members.filter(x => x.role === 'agent'); assert.deepEqual(pets.map(x => x.name).sort(), ['Claudio', 'Gitcat'], 'two office pets');
    const g3 = await api(B3)('/join', 'POST', { code: t3.test.code, name: 'Dani' }); const dani = api(B3, g3.token);
    const gid = pets.find(p => p.name === 'Gitcat').id;
    assert.equal((await dani('/chat/general', 'POST', { text: '@gitcat add a starfield behind the title' })).status, 200);
    let card = null; for (let i = 0; i < 40 && !card; i++) { await sleep(250); card = (await h3('/chat/general')).messages.find(x => x.by === gid && x.vote); }
    assert.ok(card && card.vote.request && card.vote.q === 'Add a starfield behind the title', 'Gitcat posts the request as one vote card');
    if (process.env.TL_DEBUG) console.log(JSON.stringify(card.vote));
    assert.equal(card.vote.ballots[g3.member.id], 'yes', 'the asker\'s own vote is in'); assert.equal(card.vote.status, 'open', 'the group still decides');
    const cast = await h3('/chat/general/vote/' + card.id + '/cast', 'POST', { option: 'yes' }); assert.equal(cast.status, 200, JSON.stringify(cast));
    const after = (await h3('/chat/general')).messages.find(x => x.id === card.id).vote;
    assert.equal(after.status, 'passed'); assert.equal(after.request.stage, 'working', 'being worked on'); assert.ok(after.task, 'a task by itself');
    const task = ((await h3('/tasks')).tasks || []).find(x => x.id === after.task.id); assert.equal(task.assignee, gid); assert.equal(task.status, 'doing');
    assert.equal((await h3('/tasks/' + task.id, 'PATCH', { status: 'done' })).status, 200);
    assert.equal((await h3('/chat/general')).messages.find(x => x.id === card.id).vote.request.stage, 'released', 'the card says Released');
    assert.ok(!(await h3('/chat/general')).messages.some(x => x.voteResult === card.id), 'no extra results line');

    // 8. meeting mode: the host asks Flint (their own AI) and it goes straight through; only the host brings everyone along
    await sleep(1700);
    assert.equal((await h3('/chat/general', 'POST', { text: '@flint make the stars bigger' })).status, 200);
    let fc = null; for (let i = 0; i < 40 && !fc; i++) { await sleep(250); fc = (await h3('/chat/general')).messages.find(x => x.by === 'flint' && x.vote); }
    assert.ok(fc && fc.vote.request && fc.vote.q === 'Make the stars bigger', 'Flint posts the same request card');
    assert.equal(fc.vote.status, 'passed', 'the host of a test goes straight through'); assert.equal(fc.vote.request.stage, 'working'); assert.ok(fc.vote.task, 'and it is a task');
    assert.equal((await dani('/bring', 'POST', { view: 'preview' })).status, 403, 'a guest cannot move everyone');
    assert.equal((await h3('/bring', 'POST', { view: 'nowhere' })).status, 400);
    assert.equal((await h3('/bring', 'POST', { view: 'preview' })).status, 200, 'the host brings everyone to the preview');

    // 9. the host's Claude in the background (scripts/claude-helper.js, dry run): requests to Flint go to it; it releases them
    const helper = (...extra) => require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, '..', '..', 'scripts', 'claude-helper.js'), '--port', String(P3), '--once', '--dry', ...extra], { encoding: 'utf8', timeout: 30000 });
    helper();
    const claudeM = (await h3('/members')).members.find(x => x.role === 'agent' && !x.pet); assert.ok(claudeM, 'the host\'s Claude joined');
    await sleep(1700);
    assert.equal((await h3('/chat/general', 'POST', { text: '@flint make the title gold' })).status, 200);
    let gc = null; for (let i = 0; i < 40 && !(gc && gc.vote.task); i++) { await sleep(250); gc = (await h3('/chat/general')).messages.find(x => x.by === 'flint' && x.vote && x.vote.q === 'Make the title gold'); }
    assert.equal(gc.vote.request.pet, claudeM.id, 'the host\'s Claude does the work'); assert.equal(gc.vote.request.via, 'flint');
    helper();
    assert.equal((await h3('/chat/general')).messages.find(x => x.id === gc.id).vote.request.stage, 'released', 'Claude did it: Released');
    // a guest asks with a long list: still one card; someone who joins later can vote; the host can approve at once
    await sleep(1700);
    assert.equal((await dani('/chat/general', 'POST', { text: '@flint the title should be rounded Arial, the stars should twinkle slowly, and add a small credits line at the bottom with Dani and Jen' })).status, 200);
    let lc = null; for (let i = 0; i < 40 && !lc; i++) { await sleep(250); lc = (await h3('/chat/general')).messages.find(x => x.by === 'flint' && x.vote && /rounded Arial/i.test(x.vote.q)); }
    assert.ok(lc, 'a long list is a request card too'); assert.equal(lc.vote.status, 'open');
    const g4 = await api(B3)('/join', 'POST', { code: t3.test.code, name: 'Jen' }); const jen = api(B3, g4.token);
    const jv = await jen('/chat/general/vote/' + lc.id + '/cast', 'POST', { option: 'yes' }); assert.equal(jv.status, 200, 'Jen joined later and can still vote: ' + JSON.stringify(jv));
    assert.equal((await dani('/chat/general/vote/' + lc.id + '/approve', 'POST', {})).status, 403, 'only the host approves at once');
    const ap = await h3('/chat/general/vote/' + lc.id + '/approve', 'POST', {}); assert.equal(ap.status, 200);
    assert.equal((await h3('/chat/general')).messages.find(x => x.id === lc.id).vote.request.stage, 'working');
    srv2.kill(); srv2 = null;

    // 10. session links: a folder on this computer is the app, used in place (docs/SESSION-LINKS.md)
    const P4 = PORT + 120, B4 = `http://localhost:${P4}`, d4 = path.join(dir, 't4'); fs.mkdirSync(d4);
    const mine = path.join(dir, 'My Site'); fs.mkdirSync(mine); fs.writeFileSync(path.join(mine, 'index.html'), '<!doctype html><title>Mine</title><h1>Hi</h1>');
    srv2 = start(d4, P4, { TRIBE_TEST_TRIBE: '1', TRIBE_TEST_FROM: real, TRIBE_TEST_HTML: htm }); await up(B4);
    assert.equal((await api(B4)('/host/test-tribe', 'POST', { name: 'Camp', from: { folder: 'relative/path' }, online: false })).status, 400, 'a folder must be a full path');
    assert.equal((await api(B4)('/host/test-tribe', 'POST', { name: 'Camp', from: { folder: path.join(dir, 'nope') }, online: false })).status, 404);
    const t4 = await api(B4)('/host/test-tribe', 'POST', { name: 'Camp', from: { folder: mine }, online: false });
    assert.equal(t4.status, 200, JSON.stringify(t4)); assert.equal(t4.test.project.name, 'Mine');
    assert.ok(fs.existsSync(path.join(mine, '.git')), 'history added to the folder'); assert.ok(!fs.existsSync(path.join(d4, 'tribe', 'test-projects', 'my-site')), 'nothing copied');
    console.log('testlink_live_test: passed');
  } finally { if (srv) srv.kill(); if (srv2) srv2.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
