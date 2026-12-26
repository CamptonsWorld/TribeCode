// Things that save themselves while somebody works on them, changed by two people (or two devices of one person) at the same
// time: both changes stay (app/ui/merge.js keep(), docs/COPIES.md "Two people change the same thing"). Before this, whoever saved
// last wiped out what the other one had done since, without a word.
// Usage: node app/test/two_people_test.js
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..', '..'), sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tribe-records-')), port = 8850 + Math.floor(Math.random() * 200) + Number(process.env.TRIBE_PORT_OFFSET || 0), B = `http://127.0.0.1:${port}`;
  const srv = spawn(process.execPath, [path.join(root, 'server', 'index.js'), '--port', String(port), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1' }, stdio: 'ignore' });
  let PID = '';
  const call = async (p, method, token, body) => { const r = await fetch(B + p, { method, headers: { 'Content-Type': 'application/json', ...(PID ? { 'X-Project': PID } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body && JSON.stringify(body) }); return { s: r.status, ...(await r.json().catch(() => ({}))) }; };
  const tool = async (token, name, args) => { const r = await call('/mcp', 'POST', token, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args || {} } }); return { bad: !!(r.result && r.result.isError), text: ((r.result && r.result.content) || []).map(c => c.text).join('\n') }; };
  const copy = v => JSON.parse(JSON.stringify(v)), done = [], ok = what => done.push(what);
  try {
    for (let i = 0; i < 100; i++) { try { await fetch(B + '/api/health'); break; } catch { await sleep(150); } }
    const maya = (await call('/api/bootstrap', 'POST', '', { name: 'Maya' })).token;
    PID = (await call('/api/projects', 'POST', maya, { name: 'Game' })).project.id;
    const code = (await call('/api/invites', 'POST', maya, {})).invite.code, sam = (await call('/api/join', 'POST', '', { code, name: 'Sam' })).token;

    // ---------- your notes, on two devices ----------
    {
      const get = async () => (await call('/api/scratch', 'GET', maya)).notes, put = (notes, had) => call('/api/scratch', 'PUT', maya, { notes, had }), see = l => l.map(n => n.text);
      let r = await put([{ id: 'n-aaaaaaaa', text: 'milk' }, { id: 'n-bbbbbbbb', text: 'call Sam' }], []); assert.equal(r.s, 200); assert.ok(r.rev);
      const pc = copy(r.notes), had = pc.map(n => n.id);   // the computer has both notes, and goes to sleep
      await put([{ id: 'n-cccccccc', text: 'written on the phone' }, ...pc.map(n => ({ id: n.id, text: n.text === 'milk' ? 'milk\nbread' : n.text, was: n.text }))], had);
      r = await put([{ id: 'n-aaaaaaaa', text: 'milk', }, { id: 'n-bbbbbbbb', text: 'call Sam at 5', was: 'call Sam' }], had);   // it wakes up with its old list and saves
      assert.deepEqual(see(r.notes), ['written on the phone', 'milk\nbread', 'call Sam at 5']); assert.deepEqual(see(await get()), see(r.notes)); ok('a note from the phone, a line added there and a line changed here');
      r = await put([{ id: 'n-aaaaaaaa', text: 'milk\neggs', was: 'milk' }, { id: 'n-bbbbbbbb', text: 'call Sam at 5' }, { id: 'n-cccccccc', text: 'written on the phone' }], ['n-aaaaaaaa', 'n-bbbbbbbb', 'n-cccccccc']);
      assert.equal((await get()).find(n => n.id === 'n-aaaaaaaa').text, 'milk\nbread\neggs'); ok('a line on each device at the same place: both');
      await put([{ id: 'n-bbbbbbbb', text: 'call Sam at 5' }, { id: 'n-cccccccc', text: 'written on the phone' }], ['n-aaaaaaaa', 'n-bbbbbbbb', 'n-cccccccc']);   // the phone deletes the first note
      r = await put([{ id: 'n-aaaaaaaa', text: 'milk\nbread\neggs' }, { id: 'n-bbbbbbbb', text: 'call Sam at 5' }, { id: 'n-cccccccc', text: 'written on the phone' }], ['n-aaaaaaaa', 'n-bbbbbbbb', 'n-cccccccc']);
      assert.deepEqual(see(r.notes), ['call Sam at 5', 'written on the phone']); ok('deleted on the phone: it stays deleted');
      r = await put([{ id: 'n-aaaaaaaa', text: 'milk\nbread\neggs\nflour', was: 'milk\nbread\neggs' }, { id: 'n-bbbbbbbb', text: 'call Sam at 5' }], ['n-aaaaaaaa', 'n-bbbbbbbb', 'n-cccccccc']);
      assert.deepEqual(see(r.notes), ['milk\nbread\neggs\nflour', 'call Sam at 5']); ok('deleted on the phone and written in here since: it comes back');
      const same = await put(r.notes.map(n => ({ id: n.id, text: n.text })), r.notes.map(n => n.id)); assert.equal(same.rev, r.rev); assert.equal(same.notes[0].updated, r.notes[0].updated); ok('nothing new, nothing changes');
      assert.deepEqual(see((await call('/api/scratch', 'PUT', maya, { notes: [{ text: 'an app from before' }] })).notes), ['an app from before']); ok('an app from before this: the list as it sends it');
      assert.deepEqual((await call('/api/scratch', 'GET', sam)).notes, [], 'nobody else sees them');
    }
    // ---------- the Launch kit ----------
    {
      const at = `/api/projects/${PID}/launchkit`, get = async () => (await call(at, 'GET', maya)).kit; let kit = await get();
      kit = (await call(at, 'PUT', maya, { kit: { ...kit, slides: ['one', 'two', 'three'].map(caption => ({ src: null, caption, sub: '' })), text: { ...kit.text, description: 'First line\nSecond line\nThird line' } } })).kit;
      const a = copy(kit), b = copy(kit); a.slides[0].caption = 'ONE'; a.text.description = 'FIRST line\nSecond line\nThird line'; a.checks.x = true; a.style = 's05';
      b.slides[2].sub = 'below three'; b.slides.push({ src: null, caption: 'four', sub: '' }); b.text.description = 'First line\nSecond line\nTHIRD line'; b.text.name = 'Leaf';
      await call(at, 'PUT', maya, { kit: a, was: kit }); const r = await call(at, 'PUT', sam, { kit: b, was: kit }); assert.equal(r.s, 200);
      assert.deepEqual(r.kit.slides.map(s => [s.caption, s.sub]), [['ONE', ''], ['two', ''], ['three', 'below three'], ['four', '']]);
      assert.equal(r.kit.text.description, 'FIRST line\nSecond line\nTHIRD line'); assert.equal(r.kit.text.name, 'Leaf'); assert.equal(r.kit.style, 's05'); assert.deepEqual(await get(), r.kit); ok('Launch kit: slides, store text and style from two people');
      const t = copy(r.kit); t.text.name = 'Leaf by Maya'; const u = copy(r.kit); u.text.name = 'Leaf by Sam'; await call(at, 'PUT', maya, { kit: t, was: r.kit }); assert.equal((await call(at, 'PUT', sam, { kit: u, was: r.kit })).kit.text.name, 'Leaf by Sam'); ok('the very same field: whoever saves last');
    }
    // ---------- Motion Studio ----------
    {
      const at = `/api/projects/${PID}/motion/intro`, Kit = require('../ui/motionsocial.js'), doc = Kit.normalize(Kit.make('ui-reel', { name: 'Intro' })), put = (who, d, was) => call(at, 'PUT', who, { doc: d, was });
      let r = await put(maya, doc); assert.equal(r.s, 200); const was = r.doc, a = copy(was), b = copy(was); assert.ok(was.states.length > 2, 'a few states');
      a.name = 'Intro by Maya'; a.states[0].text = 'Hello'; b.bpm = was.bpm + 10; b.states[was.states.length - 1].text = 'Bye';
      await put(maya, a, was); r = await put(sam, b, was); assert.equal(r.with, 'Maya');
      assert.deepEqual([r.doc.name, r.doc.states[0].text, r.doc.states[was.states.length - 1].text, r.doc.bpm], ['Intro by Maya', 'Hello', 'Bye', was.bpm + 10]); ok('Motion Studio: two states, the name and the tempo from two people');
      const inv = await call('/api/invite-agent', 'POST', maya, { kind: 'cursor', preset: 'own' }), key = inv.token; await call('/mcp', 'POST', key, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } });
      const read = JSON.parse((await tool(key, 'motion_read', { key: 'intro' })).text); await put(sam, { ...copy(r.doc), name: 'Sam’s name' }, r.doc); read.states[0].text = 'Hello from the AI';
      const t = await tool(key, 'motion_write', { key: 'intro', doc: read }); assert.match(t.text, /Sam changed it since you read it/); const now = (await call(at, 'GET', maya)).doc; assert.deepEqual([now.name, now.states[0].text], ['Sam’s name', 'Hello from the AI']); ok('an AI that sends the whole graphic takes nobody’s change back out');
    }
    // ---------- a website made from a template ----------
    {
      assert.equal((await call(`/api/projects/${PID}/setup/repo`, 'POST', maya, {})).s, 200); const at = `/api/projects/${PID}/site-data`, tpl = (await call('/api/site-library', 'GET', maya)).templates[0].id;
      const made = await call(`/api/projects/${PID}/site-library`, 'POST', maya, { template: tpl, name: 'Leaf' }); assert.equal(made.s, 200, JSON.stringify(made).slice(0, 200));
      const was = (await call(`${at}?dir=${made.dir}`, 'GET', maya)).data, words = (was.form || []).filter(f => !/list|image|lines/.test(f.type || '') && typeof was[f.key] === 'string').map(f => f.key).slice(0, 2); assert.equal(words.length, 2);
      await call(at, 'PUT', maya, { dir: made.dir, data: { ...was, [words[0]]: 'Words by Maya' }, was }); const r = await call(at, 'PUT', sam, { dir: made.dir, data: { ...was, [words[1]]: 'Words by Sam' }, was });
      assert.equal(r.s, 200); assert.deepEqual([r.data[words[0]], r.data[words[1]]], ['Words by Maya', 'Words by Sam']); assert.deepEqual((await call(`${at}?dir=${made.dir}`, 'GET', maya)).data, r.data); ok('a website made from a template: two fields by two people');
    }
    // ---------- a task on the Work board ----------
    {
      const st = (t, done = false) => ({ t, done }), put = async (who, id, set, was) => (await call(`/api/tasks/${id}`, 'PATCH', who, was ? { ...set, was } : set)).task, steps = t => (t.subtasks || []).map(s => (s.done ? 'x ' : '') + s.t).join(', ');
      const make = async (set = {}) => put(maya, (await call('/api/tasks', 'POST', maya, { title: 'Paint the door', body: 'Blue.\n\nIt squeaks.' })).task.id, set), key = (await call('/api/agents', 'POST', maya, { kind: 'claude-code', label: 'Claude Code' })).token;
      let was = await make(), r; assert.match((await tool(key, 'update_task', { id: was.id, note: 'Bought the paint.' })).text, /Updated/);
      r = await put(maya, was.id, { body: 'Green.\n\nIt squeaks a lot.' }, { body: was.body }); assert.match(r.body, /^Green\.\n\nIt squeaks a lot\.\n\n\*\*Claude Code · Maya\*\* · [\d: -]+: Bought the paint\.$/); ok('a task: what an agent noted while you wrote its text stays');
      was = await make({ subtasks: [st('Sand it'), st('Paint it')] }); await put(sam, was.id, { subtasks: [st('Sand it', true), st('Paint it'), st('Open a window')] }, { subtasks: was.subtasks });
      r = await put(maya, was.id, { subtasks: [st('Sand it'), st('Paint it', true), st('Hang it')] }, { subtasks: was.subtasks }); assert.equal(steps(r), 'x Sand it, x Paint it, Hang it, Open a window');
      const l = r.subtasks; await put(sam, was.id, { subtasks: l.slice(1) }, { subtasks: l }); r = await put(maya, was.id, { subtasks: l.map(s => (s.t === 'Hang it' ? st(s.t, true) : s)) }, { subtasks: l }); assert.equal(steps(r), 'x Paint it, x Hang it, Open a window'); ok('its steps: two people tick, add and take out');
      was = await make({ labels: ['door', 'old'] }); await put(sam, was.id, { labels: ['door', 'old', 'blue'] }, { labels: was.labels }); r = await put(maya, was.id, { labels: ['door', 'outside'] }, { labels: was.labels }); assert.deepEqual(r.labels.sort(), ['blue', 'door', 'outside']); ok('its labels');
      assert.equal(steps(await put(maya, was.id, { subtasks: [{ t: 'Only this', done: 1 }] })), 'x Only this'); for (const junk of ['x', 5, [], { subtasks: 'no', body: {}, labels: 7 }, { subtasks: [null, 5, { t: 3 }] }]) assert.equal(steps(await put(maya, was.id, { subtasks: [st('Only this')] }, junk)).includes('Only this'), true);
      r = await put(maya, was.id, { subtasks: Array.from({ length: 50 }, (_, i) => st('s' + i)), labels: Array.from({ length: 12 }, (_, i) => 'l' + i) }, { subtasks: [], labels: [] }); assert.deepEqual([r.subtasks.length, r.labels.length], [30, 6]); ok('an app from before sends the list as it is, and 30 steps and 6 labels are still the most');
    }
    // ---------- the vision ----------
    {
      const V = '# Game\n\nA cozy game.\n\nFor two players.', put = (who, text, was) => call('/api/vision', 'PUT', who, { text, was }); await put(maya, V);
      await put(maya, V.replace('cozy', 'very cozy'), V); const r = await put(maya, V.replace('two', 'four'), V); assert.equal(r.text, '# Game\n\nA very cozy game.\n\nFor four players.'); assert.equal((await call('/api/vision', 'GET', maya)).text.trim(), r.text); ok('the vision: two lines by two people');
      const first = '# Game\n\n' + require('node:fs').readFileSync(require('node:path').join(__dirname, '..', '..', 'templates', 'flow-starter', 'VISION.md'), 'utf8'); await put(maya, first); assert.equal((await put(maya, V, '')).text, V); assert.equal((await put(maya, V, '')).text, V); ok('the first vision takes the place of the starter\'s own lines, also when it is sent twice');
    }
    // ---------- the browser's half: TribeCopies.follow, with a tribe that goes away, doesn't answer and says no ----------
    {
      const kept = new Map(); let online = true, says = null, during = null, tribe = { a: 'one', l: ['x'] }, here;
      globalThis.localStorage = { getItem: k => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => kept.set(k, v), removeItem: k => kept.delete(k), get length() { return kept.size; }, key: i => [...kept.keys()][i] };
      globalThis.TribeMerge = require('../ui/merge.js'); globalThis.TribeClient = { connected: () => online, base: () => '', state: () => ({}), on() {} }; require('../ui/copies.js');
      const open = () => { const r = globalThis.TribeCopies.follow({ key: 'waits', get: () => here, set: v => { here = v; }, load: async () => copy(tribe),
        put: async (v, was) => { if (says) throw says; await sleep(5); if (during) during(); during = null; tribe = globalThis.TribeMerge.keep(was, copy(v), tribe); return copy(tribe); } }); here = r.start(tribe); return r; };
      let r = open(); here.a = 'two'; during = () => here.l.push('typed while it was sent'); assert.equal(await r.save(), true); assert.deepEqual([here, tribe], [{ a: 'two', l: ['x', 'typed while it was sent'] }, { a: 'two', l: ['x'] }]);
      assert.equal(r.changed(), true); assert.equal(await r.save(), true); assert.deepEqual(tribe, here); assert.equal(kept.size, 0); ok('what you type while a save is on its way stays');
      online = false; here.a = 'three'; assert.equal(await r.save(), false); assert.equal(kept.size, 1); online = true; tribe.l.push('a friend, meanwhile');
      r = open(); assert.deepEqual(here, { a: 'three', l: ['x', 'typed while it was sent', 'a friend, meanwhile'] }); assert.equal(await r.save(), true); assert.deepEqual(tribe, here); assert.equal(kept.size, 0); ok('written while the tribe is off, the window closed: there again, with what a friend did since');
      says = new Error('no answer'); here.a = 'four'; assert.equal(await r.save(), false); says = Object.assign(new Error('not yours'), { status: 403 }); await assert.rejects(r.save(), /not yours/); assert.equal(kept.size, 1, 'it waits here'); says = null; assert.equal(await r.save(), true); assert.equal(kept.size, 0); ok('no answer and a no: nothing is lost');
      here.l.push('new'); r.flush(); await sleep(30); here.l[here.l.length - 1] = 'new and longer'; assert.equal(await r.save(), true); assert.deepEqual(tribe.l.slice(-2), ['a friend, meanwhile', 'new and longer']); ok('another tab for a moment: a thing you go on writing is there once');
      tribe = { ...tribe, a: 'a friend' }; await r.heard(() => true); assert.equal(here.a, 'four'); await r.heard(); assert.equal(here.a, 'a friend'); ok('the tribe says that it changed: it shows');
    }
    done.forEach((x, i) => console.log(`ok ${i + 1} - ${x}`)); console.log('ok two_people_test');
  } finally { srv.kill(); await sleep(200); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
