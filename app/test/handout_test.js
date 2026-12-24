// Hand out work (app/ui/handout.js): how a pasted list is split into jobs, and the rule for who gets which.
// Usage: node app/test/handout_test.js
'use strict';
const assert = require('node:assert');
const { split, plan } = require('../ui/handout.js');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok   ' + name); };
const A = (id, name, o = {}) => ({ id, name, kindLabel: o.kind || '', status: o.status || 'idle', yours: o.yours !== false, queue: Array(o.queue || 0).fill({}) });
const who = (jobs, agents) => plan(jobs.map(t => (typeof t === 'string' ? { title: t } : t)), agents).map(j => j.agent);

ok('a pasted list loses its bullets, numbers, checkboxes, empty lines and doubles', () => {
  assert.deepEqual(split('- Make the menu bigger\n* fix the jump\n1. Add a sound\n2) New sky\n[ ] Write the help\n- [x] Clean up\n\n   \n---\nadd a sound\n• Last one'),
    ['Make the menu bigger', 'fix the jump', 'Add a sound', 'New sky', 'Write the help', 'Clean up', 'Last one']);
  assert.deepEqual(split(''), []); assert.deepEqual(split(null), []);
  assert.deepEqual(split('3D trees\n1.5x speed'), ['3D trees', '1.5x speed'], 'a number that belongs to the job stays');
  assert.equal(split('x'.repeat(500))[0].length, 200);
});
ok('work goes to whoever has the least to do, in the order of the list', () => {
  assert.deepEqual(who(['a', 'b', 'c', 'd'], [A('1', 'Claude', { queue: 2 }), A('2', 'Cursor'), A('3', 'Codex')]), ['2', '3', '2', '3']);
  assert.deepEqual(who(['a', 'b'], [A('1', 'Claude', { status: 'working' }), A('2', 'Cursor')]), ['2', '1'], 'what it is doing now counts too');
});
ok('agents that are away come last, paused ones get nothing by themselves', () => {
  assert.deepEqual(who(['a', 'b', 'c'], [A('1', 'Claude', { status: 'offline' }), A('2', 'Cursor', { queue: 5 }), A('3', 'Codex', { status: 'paused' })]), ['2', '2', '2']);
  assert.deepEqual(who(['a'], [A('1', 'Claude', { status: 'offline' })]), ['1']);
  assert.deepEqual(who(['a'], [A('1', 'Claude', { status: 'paused' })]), ['']);
  assert.deepEqual(who(['a'], []), ['']);
});
ok('a line that starts with a name goes to that agent, without the name', () => {
  const l = [A('1', "Maya's Claude · laptop", { kind: 'Claude Code' }), A('2', "Maya's Cursor", { kind: 'Cursor' }), A('3', "Sam's Codex", { kind: 'Codex CLI', yours: false, status: 'paused' })];
  const p = plan(['Cursor: fix the menu', '@codex, write tests', "maya’s claude: tidy up", 'Claude Code: more trees', 'Colors: softer sky'].map(title => ({ title })), l);
  assert.deepEqual(p.map(j => [j.agent, j.title, j.named]), [['2', 'Fix the menu', true], ['3', 'Write tests', true], ['1', 'Tidy up', true], ['1', 'More trees', true], ['2', 'Colors: softer sky', false]]);
});
ok('two agents with the same name: yours, else nobody is guessed by name', () => {
  assert.equal(plan([{ title: 'Claude: hi' }], [A('1', "Sam's Claude", { yours: false }), A('2', "Maya's Claude")])[0].agent, '2');
  assert.equal(plan([{ title: 'Claude: hi' }], [A('1', "Sam's Claude", { yours: false }), A('2', "Ana's Claude", { yours: false })])[0].named, false);
});
ok('a task from the board keeps its own title', () => {
  const [j] = plan([{ title: 'Cursor: the bug', task: 't1' }], [A('1', 'Claude'), A('2', 'Cursor')]);
  assert.deepEqual([j.agent, j.title, j.task], ['1', 'Cursor: the bug', 't1']);
});
console.log(`handout_test: ${n} checks passed`);
