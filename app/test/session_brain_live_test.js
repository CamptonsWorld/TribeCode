// Transferred brains and the host's tools in a session tribe (docs/SESSION-LINKS.md), against a real server:
//   a guest's helper gets its profile from their own ChatGPT (pasted, no key) and thinks on the host's computer through
//   the host's Claude (GET /api/pets/thinking -> POST /api/pets/say), in the main chat and in its private DM; a change
//   asked in the DM becomes a card in the main chat; recommended actions (the host asks, their Claude answers, anyone puts
//   one to a vote); the host's push-through; the host makes a friend an admin.
// Usage: node app/test/session_brain_live_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const api = (B, tok, extra = {}) => async (p, method = 'GET', body) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, ...j }; };
const waitFor = async (fn, n = 60) => { for (let i = 0; i < n; i++) { const v = await fn(); if (v) return v; await sleep(250); } return null; };
const PROFILE = `TRIBECODE HELPER
Name: Nova
Picture: 🌟 a gold star with a tiny top hat
Personality: playful, theatrical, kind
How you talk: Short and warm, with a pun now and then.
About me: Dani loves theater, gold and big reveals.
My taste for this project: gold, deep purple, velvet curtains.
How you help me: I turn Dani's ideas into small clear changes.
Things to remember:
- Dani hates tiny text
Never: never spoil the ending.
END`;

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ssnb-'));
  const app = path.join(dir, 'UCPS Theater'); fs.mkdirSync(app);
  fs.writeFileSync(path.join(app, 'index.html'), '<!doctype html><title>UCPS Theater</title><h1>Hi</h1>');
  const PORT = 8300 + Math.floor(Math.random() * 80), B = `http://localhost:${PORT}`;
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'],
    { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_TEST_TRIBE: '1', TRIBE_TEST_LIVE: '0', TRIBE_BRAINS_DIR: path.join(dir, 'Brains') }, stdio: process.env.TL_DEBUG ? 'inherit' : 'ignore' });
  try {
    for (let i = 0; i < 160; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch {} await sleep(150); }
    const t = await api(B)('/host/test-tribe', 'POST', { name: 'Campton', from: { folder: app }, code: 'ucps', days: 30, decide: 'everyone', online: false });
    assert.equal(t.status, 200, JSON.stringify(t));
    const host = api(B, t.token);
    const hc = await api(B)('/host/claude-helper', 'POST', {}); assert.equal(hc.status, 200, JSON.stringify(hc));
    const claude = api(B, hc.token);
    const j = await api(B)('/join', 'POST', { code: 'ucps', name: 'Dani' }); assert.equal(j.status, 200);
    const dani = api(B, j.token), daniId = j.member.id;
    const jj = await api(B)('/join', 'POST', { code: 'ucps', name: 'Jen' }); const jen = api(B, jj.token), jenId = jj.member.id;

    // 1. Nova's brain, transferred from Dani's ChatGPT (no key)
    const pet = await dani('/pets', 'POST', { name: 'Nova', personality: 'playful', about: 'playful, theatrical, kind' }); assert.equal(pet.status, 200);
    const br = await dani('/pets', 'PATCH', { brain: 'hosted', profile: PROFILE, from: 'chatgpt', shared: 'https://example.com/ucps-moodboard' }); assert.equal(br.brain, 'hosted');
    assert.equal((await dani('/pets/thinking')).status, 403, 'guests never see the hosted queue');
    assert.equal((await claude('/pets/thinking')).status, 200);   // the host's Claude is running (this poll marks it ready)

    // 2. @nova in the main chat: the host's Claude gets the whole profile and answers as Nova
    assert.equal((await dani('/chat/general', 'POST', { text: '@nova what colour should the title be?' })).status, 200);
    const q = await waitFor(async () => ((await claude('/pets/thinking')).thinks || [])[0]);
    assert.ok(q, 'the host\'s Claude is asked'); assert.equal(q.name, 'Nova'); assert.match(q.system, /velvet curtains/); assert.match(q.system, /moodboard/); assert.equal(q.dm, false);
    const said = await claude('/pets/say', 'POST', { think: q.think, text: 'Gold, like a curtain call.' }); assert.equal(said.status, 200, JSON.stringify(said));
    const msgs = async (ch = 'general') => (await host(`/chat/${ch}?limit=80`)).messages || [];
    const nova = (await msgs()).find(m => m.by === pet.pet.id && /curtain call/.test(m.text || ''));
    assert.ok(nova, 'Nova answers in the main chat'); assert.match(nova.via, /Dani's brain/);
    assert.equal((await claude('/pets/say', 'POST', { think: q.think, text: 'again' })).status, 410);

    // 3. Nova's private chat: it answers there, knowing the group chat; a change asked there becomes a card in Messages
    const dm = 'dm-' + [daniId, pet.pet.id].sort().join('-');
    await sleep(1700);
    assert.equal((await dani('/chat/' + dm, 'POST', { text: 'what did we decide about the title?' })).status, 200);
    const q2 = await waitFor(async () => ((await claude('/pets/thinking')).thinks || [])[0]);
    assert.ok(q2 && q2.dm, 'a private question'); assert.match(q2.prompt, /curtain call/, 'it knows the group chat');
    await claude('/pets/say', 'POST', { think: q2.think, text: 'Gold. Want me to put it to the group?' });
    const inDm = await waitFor(async () => ((await dani('/chat/' + dm + '?limit=20')).messages || []).find(m => m.by === pet.pet.id && /Gold\./.test(m.text || '')));
    assert.ok(inDm, 'Nova answers in the private chat');
    assert.equal((await jen('/chat/' + dm + '?limit=5')).status, 403, 'nobody else reads it');
    await sleep(1700);
    assert.equal((await dani('/chat/' + dm, 'POST', { text: 'make the title gold' })).status, 200);
    const card = await waitFor(async () => (await msgs()).find(m => m.vote && m.vote.request && /title gold/i.test(m.vote.q)));
    assert.ok(card, 'the change is a card in the main chat'); assert.equal(card.vote.request.by, daniId);
    // the host's Claude writes a short plan on the card before people vote
    const pj = await waitFor(async () => ((await claude('/pets/thinking')).plans || []).find(p => p.card === card.id));
    assert.ok(pj, 'a plan is asked for'); assert.match(pj.q, /title gold/i);
    assert.equal((await claude('/sessionlink/plan', 'POST', { card: card.id, steps: '- Make the h1 gold in styles.css\n- Thicken the letters for the back row' })).status, 200);
    const planned = (await msgs()).find(m => m.id === card.id); assert.deepEqual(planned.vote.request.plan, ['Make the h1 gold in styles.css', 'Thicken the letters for the back row']);
    assert.equal((await dani('/sessionlink/plan', 'POST', { card: card.id, steps: 'x' })).status, 403, 'only the host side writes plans');

    // 4. recommended actions: the host asks, their Claude answers, Jen puts one to a vote
    const ask = await host('/sessionlink/recommend', 'POST', { ask: true }); assert.equal(ask.status, 202, JSON.stringify(ask));
    assert.equal((await claude('/pets/thinking')).recommend, true);
    const saved = await claude('/sessionlink/recommend', 'POST', { items: '- Add a quiz after act 2 | Dani and Nova talked about it\n- Light the lobby doors | Jen said act 1 is dark', by: 'Claude' });
    assert.equal(saved.status, 200, JSON.stringify(saved)); assert.equal(saved.items.length, 2);
    const list = await jen('/sessionlink/recommend'); assert.equal(list.items.length, 2, 'everyone sees them on the Work board');
    const quiz = list.items.find(i => /quiz/.test(i.title));
    assert.equal((await jen('/recommended/' + quiz.id, 'POST', { push: true })).status, 200);
    const qc = await waitFor(async () => (await msgs()).find(m => m.vote && m.vote.request && /quiz/i.test(m.vote.q)));
    assert.ok(qc, 'a card'); assert.equal(qc.vote.status, 'open', 'a friend can\'t push through: it is a vote');
    assert.equal((await jen('/sessionlink/recommend')).items.length, 1, 'used up');

    // 4b. the living brain: the host taps Refresh now, their Claude reads the chat and writes it; BRAIN.md and every helper get it
    assert.equal((await dani('/sessionlink/brain')).status, 403, 'guests do not open the panel');
    assert.equal((await host('/sessionlink/brain', 'POST', { ask: true })).status, 202);
    const bj = await waitFor(async () => (await claude('/pets/thinking')).brain);
    assert.ok(bj, 'the brain is asked for'); assert.match(bj.chat, /curtain call/, 'it reads the chat'); assert.equal(bj.project, 'UCPS Theater');
    assert.equal((await claude('/sessionlink/brain', 'POST', { text: '## Where it stands\n- Title goes gold\n## Who wants what\n- Dani: gold curtains', by: 'Claude' })).status, 200);
    const gb = await host('/sessionlink/brain'); assert.match(gb.text, /Title goes gold/); assert.equal(gb.asked, false);
    assert.match(fs.readFileSync(path.join(app, 'BRAIN.md'), 'utf8'), /Title goes gold/, 'BRAIN.md next to the app');
    assert.equal((await jen('/chat/general', 'POST', { text: '@nova where are we?' })).status, 200);
    const q3 = await waitFor(async () => ((await claude('/pets/thinking')).thinks || [])[0]);
    assert.ok(q3 && /Title goes gold/.test(q3.system), 'the helper thinks with the living brain');
    await claude('/pets/say', 'POST', { think: q3.think, text: 'Gold title, curtains next.' });

    // 4c. Flint is the host's own helper here: @flint thinks through the host's Claude, lean (living brain + last lines)
    await sleep(1700); assert.equal((await jen('/chat/general', 'POST', { text: '@flint did you see the curtain idea?' })).status, 200);
    const fq = await waitFor(async () => ((await claude('/pets/thinking')).thinks || []).find(x => x.flint));
    assert.ok(fq, 'the host\'s Claude thinks for Flint'); assert.equal(fq.name, 'Flint'); assert.match(fq.system, /Campton's own AI helper/); assert.match(fq.system, /Title goes gold/);
    assert.ok(fq.prompt.length < 4000, 'a lean prompt: ' + fq.prompt.length);
    assert.equal((await claude('/pets/say', 'POST', { think: fq.think, text: 'Yes, velvet curtains in gold.' })).status, 200);
    const fm = await waitFor(async () => (await msgs()).find(m => m.by === 'flint' && /velvet curtains in gold/.test(m.text || '')));
    assert.ok(fm, 'Flint answers in the chat'); assert.match(fm.via, /Campton's Claude/);

    // 5. the host pushes a change through, at once
    const push = await host('/sessionlink/push', 'POST', { text: 'Make the curtain open slower' }); assert.equal(push.status, 200, JSON.stringify(push));
    const pc = await waitFor(async () => (await msgs()).find(m => m.id === push.card));
    assert.ok(pc && pc.vote.status !== 'open', 'pushed through, no vote');
    assert.equal((await dani('/sessionlink/push', 'POST', { text: 'x' })).status, 403);

    // 5b. a friend's change from the preview (phone or computer) is a card too
    const pr = await jen('/sessionlink/request', 'POST', { text: 'Light the lobby doors a little' }); assert.equal(pr.status, 200, JSON.stringify(pr));
    const prc = (await msgs()).find(m => m.id === pr.card); assert.ok(prc && prc.vote.status === 'open', 'a vote, not an edit');

    // 6. the host makes Jen an admin: she gets the panel
    assert.equal((await jen('/sessionlink')).status, 403);
    const as = await host('/perms/assign', 'POST', { member: jenId, role: 'admin' }); assert.equal(as.status, 200, JSON.stringify(as));
    assert.equal((await jen('/sessionlink')).status, 200, 'an admin uses the panel');
    // 7. the host's own link: same session, opens as the host on another device; an admin has none
    assert.equal((await jen('/sessionlink/hostlink', 'POST', {})).status, 403, 'only the host has a host link');
    const hl = await host('/sessionlink/hostlink', 'POST', {}); assert.equal(hl.status, 200); assert.match(hl.path, /^\/m\/[\w-]+\/$/);
    const rd = await api(B)('/device-link/redeem', 'POST', { key: hl.path.split('/')[2] }); assert.equal(rd.status, 200, JSON.stringify(rd)); assert.equal(rd.member.role, 'host', 'the link opens as the host');
    // 8. in the helper's DM: rename and remember; the push-through carries the chat
    await sleep(1800); assert.equal((await dani('/chat/' + dm, 'POST', { text: 'call yourself Nova Star' })).status, 200);
    assert.ok(await waitFor(async () => ((await host('/chat/general?limit=40')).messages || []).find(m => /Nova is now Nova Star/.test(m.text || ''))), 'renamed from the DM');
    await sleep(1800); assert.equal((await dani('/chat/' + dm, 'POST', { text: 'remember I love gold curtains' })).status, 200);
    assert.ok(await waitFor(async () => ((await host('/sessionlink')).helpers || []).find(h => /gold curtains/.test(h.bio))), 'the memory joins its persona');
    assert.match(pc.vote.request.text || '', /What the group has been saying/, 'the push-through carries the chat');
    const bf = fs.readdirSync(path.join(dir, 'Brains')); assert.equal(bf.length, 1, 'one brain file: ' + bf); assert.match(bf[0], /^Dani - Nova\.md$/);
    assert.match(fs.readFileSync(path.join(dir, 'Brains', bf[0]), 'utf8'), /# Nova Star[\s\S]*gold curtains/, 'kept current through a rename and a memory');
    console.log('session_brain_live_test: passed');
  } finally { srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
