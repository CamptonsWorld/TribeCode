// Home's Your tasks (server/hubtasks.js, docs/HOME-AND-FLINT-PANE.md wave 2): your open tasks across the projects you can
// see, doing first then by due date; the count of open tasks nobody has taken; nothing from a project you can't see.
'use strict';
const assert = require('assert');
const make = require('../../server/hubtasks');

const tasks = {
  a: [
    { id: 't1', title: 'Later one', status: 'backlog', assignee: 'me', due: '2026-12-20', created: '1' },
    { id: 't2', title: 'Doing now', status: 'doing', assignee: 'me', created: '2' },
    { id: 't3', title: 'Soon', status: 'backlog', assignee: 'me', due: '2026-12-16', created: '3' },
    { id: 't4', title: 'Finished', status: 'done', assignee: 'me', created: '4' },
    { id: 't5', title: 'Nobody yet', status: 'backlog', created: '5' },
    { id: 't6', title: 'Someone else', status: 'backlog', assignee: 'jen', created: '6' },
  ],
  b: [{ id: 'u1', title: 'In review', status: 'review', assignee: 'me', created: '9' }, { id: 'u2', title: 'Open here', status: 'backlog', created: '2' }, { id: 'u3', title: 'Open too', created: '3' }],
  secret: [{ id: 's1', title: 'Hidden', status: 'backlog', assignee: 'me' }, { id: 's2', title: 'Hidden open', status: 'backlog' }],
};
let cur = null;
const P = {
  visibleTo: () => [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }, { id: 'secret', name: 'Secret' }],
  canSee: (m, pid) => pid !== 'secret',
  inProject: (pid, fn) => { cur = pid; try { return fn(); } finally { cur = null; } },
};
const h = make({ P, loadTasks: () => tasks[cur] || [] });

const r = h.rows({ id: 'me', role: 'builder' });
assert.deepStrictEqual(r.mine.map(x => x.id), ['t2', 'u1', 't3', 't1'], 'doing and review first, then by due date; done and others\' tasks left out');
assert.strictEqual(r.mine[1].projectName, 'Beta');
assert.ok(!r.mine.some(x => x.project === 'secret'), 'nothing from a project you cannot see');
assert.strictEqual(r.open, 3, 'open tasks nobody has taken, only where you can see');
assert.strictEqual(r.openIn, 'b', 'the project with the most open tasks');
assert.deepStrictEqual(h.rows({ id: 'x', role: 'spectator' }), { mine: [], open: 0, openIn: null }, 'spectators get nothing');
assert.deepStrictEqual(h.rows(null).mine, []);
console.log('hub_tasks_test: passed');
