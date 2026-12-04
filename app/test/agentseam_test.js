// Unit tests for docs/TRIBE-AGENTS-SEAMLESS.md wave 1 (server/agentseam.js): an agent designs its own office look,
// turns a chat message into a task (once, linked both ways), next_step puts messages first, and the one guide is served.
// Usage: node app/test/agentseam_test.js
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const Seam = require(path.join(ROOT, 'server', 'agentseam.js'));
const IA = require(path.join(ROOT, 'server', 'inviteagent.js'));
const LOOKS = require(path.join(ROOT, 'app', 'ui', 'officelooks-core.js'));
const GUIDES = require(path.join(ROOT, 'app', 'ui', 'aiguides-data.js'));
const { Store } = require(path.join(ROOT, 'server', 'store.js'));
let n = 0; const t = async (name, fn) => { await fn(); n++; };
const out = r => { const s = r.content[0].text; try { return JSON.parse(s); } catch { return s; } };

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'seam-')), store = new Store(tmp);
const looks = {}; let tasks = []; const posted = []; let box = [];
const office = { lookOf: id => looks[id] || null, setLook: (id, L) => { if (L) looks[id] = L; else delete looks[id]; return looks[id] || null; } };
const P = { current: () => 'p', defaultId: () => 'p', channelOf: () => 'p-general' };
const chans = { resolve: (pid, name) => (name === 'art' ? 'c-art' : name === 'secret' ? 'c-secret' : null), canRead: (me, id) => id === 'c-art' };
const seam = Seam({ store, P, chans, office, inbox: () => ({ messages: box.splice(0), more: 0 }), nameOf: x => ({ o: 'Maya' }[x] || x),
  createTask: o => { const tk = { id: 't-' + (tasks.length + 1), status: 'backlog', ...o }; tasks.push(tk); return tk; }, loadTasks: () => tasks,
  saveTask: tk => { tasks = tasks.map(x => (x.id === tk.id ? tk : x)); return tk; }, postChat: (ch, by, text, extra) => posted.push({ ch, by, text, extra }) });
const T = seam.mcpTools, ag = { id: 'a1', role: 'agent', owner: 'o', agentKind: 'claude', name: "Maya's Claude" }, person = { id: 'o', role: 'builder' };

(async () => {
  await t('every new tool has a scope; the private ones stay on for "Just answer me"', () => {
    for (const k of ['next_step', 'my_look_options', 'my_look_set']) assert.equal(IA.scopeOfTool(k), 'general', k);
    assert.equal(IA.scopeOfTool('task_from_message'), 'tasks');
  });

  await t('look options list parts and colours by number', () => {
    const o = out(T.my_look_options.run({}, ag));
    assert.ok(Array.isArray(o.parts.hair) && o.parts.hair.length > 5); assert.match(o.parts.hair[0], /^0: /);
    assert.ok(o.colours.hairColor.length > 5); assert.ok(o.looksLike.length > 5);
    assert.ok(T.my_look_options.run({}, person).isError, 'people use the office creator');
  });

  await t('an agent sets its own look; bad fields are refused; reset clears it', () => {
    let r = T.my_look_set.run({ look: { hair: 4, hairColor: 2, topColor: 9 } }, ag);
    assert.ok(!r.isError, out(r)); assert.equal(looks.a1.hair, 4); assert.equal(looks.a1.hairColor, 2); assert.equal(looks.a1.v, 2);
    const before = { ...looks.a1 };
    r = T.my_look_set.run({ look: { wings: 1 } }, ag); assert.ok(r.isError); assert.match(out(r), /Unknown field/);
    r = T.my_look_set.run({ look: { hair: 9999 } }, ag); assert.ok(r.isError); assert.match(out(r), /goes from 0 to/);
    assert.deepEqual(looks.a1, before, 'a refused change leaves the look alone');
    r = T.my_look_set.run({ look: { top: 1 } }, ag); assert.equal(looks.a1.hair, 4, 'the rest of the look stays');
    T.my_look_set.run({ reset: true }, ag); assert.equal(looks.a1, undefined);
    assert.ok(T.my_look_set.run({ look: { hair: 1 } }, person).isError, 'people cannot use it');
    assert.ok(LOOKS.FIELDS.hair > 4);
  });

  await t('a chat message becomes one linked task', () => {
    store.appendJSONL('chat/p-general.jsonl', { id: 'm1', at: '2026-12-03T10:00:00Z', by: 'o', text: '@claude can the jump be higher?\nit feels floaty' });
    let o = out(T.task_from_message.run({ id: 'm1', take: true }, ag));
    assert.equal(o.task.title, 'can the jump be higher?'); assert.equal(o.task.status, 'doing');
    assert.equal(tasks[0].assignee, 'a1'); assert.deepEqual(tasks[0].fromMessage, { channel: 'general', id: 'm1' }); assert.match(tasks[0].body, /From Maya in #general/);
    assert.equal(posted.length, 1); assert.equal(posted[0].extra.replyTo, 'm1'); assert.match(posted[0].text, /Made this a task/);
    o = out(T.task_from_message.run({ id: 'm1' }, ag)); assert.equal(o.already, true); assert.equal(tasks.length, 1, 'no second task');
    assert.ok(T.task_from_message.run({ id: 'nope' }, ag).isError);
    assert.match(out(T.task_from_message.run({ id: 'm1', channel: 'secret' }, ag)), /can't see/, 'a channel it cannot read is refused');
    store.appendJSONL('chat/c-art.jsonl', { id: 'm2', at: '2026-12-03T10:01:00Z', by: 'o', text: 'new logo please' });
    o = out(T.task_from_message.run({ id: 'm2', channel: '#art', title: 'Draw a new logo' }, ag)); assert.equal(o.task.title, 'Draw a new logo'); assert.equal(o.task.status, 'backlog');
  });

  await t('next_step: messages first, then own tasks, then nothing', () => {
    box = [{ channel: 'private', id: 'x', from: 'Maya', text: 'hi' }];
    let o = out(T.next_step.run({}, ag)); assert.match(o.do, /reply_owner/); assert.equal(o.messages.length, 1);
    o = out(T.next_step.run({}, ag)); assert.match(o.do, /Carry on/); assert.equal(o.task.id, 't-1');
    tasks.forEach(x => { x.status = 'done'; });
    o = out(T.next_step.run({}, ag)); assert.match(o.do, /Nothing is waiting/);
  });

  await t('the one guide is served and teaches the new tools', () => {
    assert.ok(GUIDES.AGENTS, 'docs/ai/AGENTS.md is in the served copy');
    for (const k of ['next_step', 'task_from_message', 'my_look_set', 'my_look_options', 'preview_url', 'submit_for_ok', 'agents_post', 'delegate']) assert.ok(GUIDES.AGENTS.includes(k), k);
  });

  console.log(`agentseam_test: ${n} passed`);
})().catch(e => { console.error(e); process.exit(1); });
