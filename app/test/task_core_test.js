// What a task holds besides its title (app/ui/taskcore.js): one rule for the tribe, a tribe in a browser, a move and a saved copy.
// 1. put(): takes over what a change names, cleans it, throws out what is odd, empties what is emptied.
// 2. Two people in one task: a change that says what it started from keeps what the other one did.
// 3. A real tribe: the same rule when a task is made and when it is changed, and in the copy of a tribe.
// Usage: node app/test/task_core_test.js
'use strict';
const assert = require('node:assert/strict'), { spawn } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const T = require('../ui/taskcore.js');
const steps = (...a) => a.map(t => ({ t: t.replace(/^x /, ''), done: /^x /.test(t) }));

// ---- 1: put ----
{
  const t = T.put({ title: 'Paint the door' }, { title: 'not mine to change', status: 'done', assignee: 'x', body: '  Blue.  ', due: '2027-01-05', type: 'design', doer: 'me', subtasks: [{ t: ' Sand it ', done: 1, extra: 'x' }, { t: '' }, null, 7], labels: ['Outside', 'outside', ' ', 5] });
  assert.deepEqual(t, { title: 'Paint the door', body: 'Blue.', due: '2027-01-05', type: 'design', doer: 'me', subtasks: [{ t: 'Sand it', done: true }], labels: ['outside'] });
  T.put(t, { due: 'tomorrow', type: 'party', doer: 'the cat', subtasks: [], labels: [] });
  assert.deepEqual(t, { title: 'Paint the door', body: 'Blue.', due: null }, 'nothing odd gets in, and what is emptied is gone');
  assert.deepEqual(T.put({ body: 'a', labels: ['b'] }, {}), { body: 'a', labels: ['b'] }, 'a change that names nothing changes nothing');
  assert.deepEqual(T.put({}, { subtasks: 'x', labels: {}, body: 7 }), { body: '' });
  const many = T.put({}, { subtasks: Array.from({ length: 90 }, (_, i) => ({ t: 'step ' + i })), labels: Array.from({ length: 20 }, (_, i) => 'label ' + i), body: 'x'.repeat(30000) });
  assert.deepEqual([many.subtasks.length, many.labels.length, many.body.length], [30, 6, 20000]);
  assert.equal(({}).polluted, undefined); T.put({}, JSON.parse('{"__proto__":{"polluted":1},"was":{"__proto__":{"polluted":1}}}')); assert.equal(({}).polluted, undefined);
  assert.deepEqual(T.lay({ id: 't1', status: 'backlog' }, { status: 'doing', order: 3, labels: ['Night'], was: { labels: [] } }), { id: 't1', status: 'doing', order: 3, labels: ['night'] }, 'lay: every other field as it comes, and never the "was"');
  console.log('ok 1 - put takes over what a change names, and nothing odd');
}

// ---- 2: two people in one task ----
{
  const t = { body: 'One.\nTwo.\n- the AI: half way', subtasks: steps('x sand', 'paint', 'hang'), labels: ['door', 'sam'] };
  T.put(t, { body: 'One, mine.\nTwo.', subtasks: steps('sand', 'paint', 'x varnish'), labels: ['door', 'maya'], was: { body: 'One.\nTwo.', subtasks: steps('sand', 'paint'), labels: ['door'] } });
  assert.equal(t.body, 'One, mine.\nTwo.\n- the AI: half way', 'the progress note of an AI stays under what I wrote');
  assert.deepEqual(t.labels.slice().sort(), ['door', 'maya', 'sam']);
  assert.deepEqual(t.subtasks.filter(s => s.done).map(s => s.t).sort(), ['sand', 'varnish'], 'both ticks');
  assert.deepEqual(t.subtasks.map(s => s.t).sort(), ['hang', 'paint', 'sand', 'varnish'], 'both new steps');
  T.put(t, { labels: ['maya'], was: { labels: ['door', 'maya'] } }); assert.deepEqual(t.labels.slice().sort(), ['maya', 'sam'], 'what I took out is out, what I never saw stays');
  console.log('ok 2 - two people in one task: both changes stay');
}

// ---- 3: a real tribe ----
const PORT = 5430 + Number(process.env.TRIBE_PORT_OFFSET || 0), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'task-core-'));
const srv = spawn(process.execPath, [path.join(__dirname, '..', '..', 'server', 'index.js'), '--dir', dir, '--port', String(PORT), '--ollama', 'http://localhost:9'], { stdio: 'ignore', env: { ...process.env, TRIBE_NO_GH: '1', TRIBE_TEST: '1' } });
let token = '';
const api = async (p, method = 'GET', body) => { const r = await fetch(`http://localhost:${PORT}/api${p}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
(async () => {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/api/health`)).ok) break; } catch {} await new Promise(r => setTimeout(r, 100)); }
  token = (await api('/bootstrap', 'POST', { name: 'Maya' })).token;
  const all = { body: 'Blue.', due: '2027-01-05', type: 'design', doer: 'me', subtasks: steps('x Sand it', 'Hang it back'), labels: ['outside'] }, part = t => Object.fromEntries(Object.keys(all).map(k => [k, t[k]]));
  const made = (await api('/tasks', 'POST', { title: 'Paint the door', ...all, took: { how: 'ai' }, id: 'mine', by: 'x' })).task;
  assert.deepEqual(part(made), all, 'made with all of it'); assert.ok(made.id !== 'mine' && made.by !== 'x' && !made.took, 'and with nothing that is not yours to say');
  await api('/tasks/' + made.id, 'PATCH', { type: 'nonsense', labels: ['Inside', 'inside'], subtasks: [] });
  const now = (await api('/tasks')).tasks.find(t => t.id === made.id); assert.deepEqual([now.type, now.labels, now.subtasks, now.body], [undefined, ['inside'], undefined, 'Blue.']);
  await api('/tasks/' + made.id, 'PATCH', all);
  const copy = await api('/tribe/copy'), t = copy.projects.flatMap(p => p.tasks).find(t => t.title === 'Paint the door'); assert.deepEqual(part(t), all, 'a saved copy of the tribe has all of it');
  console.log('ok 3 - a tribe follows the same rule, and so does its copy');
  console.log('ok task_core_test');
})().then(() => 0, e => { console.error(e); return 1; }).then(code => { srv.kill(); setTimeout(() => { fs.rmSync(dir, { recursive: true, force: true }); process.exit(code); }, 200); });
