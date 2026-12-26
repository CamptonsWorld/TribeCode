// The names things get when a project moves or a saved copy is opened, and what a message takes along (app/ui/both/moving.js).
// With a browser and two tribes: e2e_move_work.py, e2e_move_all.py, e2e_move_to_cloud.py.
//   node app/test/moving_test.js        (nothing is started)
'use strict';
const assert = require('assert'), M = require('../ui/both/moving.js');
const ok = (name, fn) => { fn(); console.log('ok  ' + name); };

ok('a move keeps every name, a copy gives each thing a new one, the same in every request', () => {
  const move = M.hand('d-1234/game', true), copy = M.hand('d-1234/game'), again = M.hand('d-1234/game'), other = M.hand('d-9999/game');
  assert.strictEqual(move.id('t-abc123'), 't-abc123');
  assert.match(copy.id('t-abc123'), /^t-[0-9a-z]{11}$/);
  assert.strictEqual(copy.id('t-abc123'), again.id('t-abc123'));
  assert.notStrictEqual(copy.id('t-abc123'), other.id('t-abc123'));
  assert.notStrictEqual(copy.id('t-abc123'), copy.id('t-abc124'));
  assert.strictEqual(new Set(Array.from({ length: 20000 }, (_, i) => copy.id('t-' + i.toString(36).padStart(4, '0')))).size, 20000, 'no two get the same');
});
ok('a name that another project has stays with that project, whoever asks for it', () => {
  const mine = id => id === 't-abc123', move = M.hand('d-1234/game', true, mine), again = M.hand('d-1234/game', true, mine);
  assert.match(move.id('t-abc123'), /^t-[0-9a-z]{11}$/); assert.strictEqual(move.id('t-abc123'), again.id('t-abc123')); assert.strictEqual(move.id('t-abc124'), 't-abc124');
  const first = M.hand('d-1234/game').id('b-abc123'), copy = M.hand('d-1234/game', false, id => id === first); assert.notStrictEqual(copy.id('b-abc123'), first);
});
ok('what is no name gives none', () => { const h = M.hand('x', true); for (const v of ['../../etc', 'a b', 'ab', '', null, 7, {}, ['t-abc123'], 'x'.repeat(65), '<img>']) assert.strictEqual(h.id(v), ''); });
ok('links to messages follow, other words stay', () => {
  const h = M.hand('x'), to = h.id('m-abc123');
  assert.strictEqual(h.text('see [chat:p-game/m-abc123] and [chat:x]', 200), `see [chat:general/${to}] and [chat:x]`); assert.strictEqual(h.text(null, 5), ''); assert.strictEqual(h.text('123456', 3), '123');
});
ok('nothing was made later than now, and something can still be to come', () => {
  const h = M.hand('x'), now = Date.now();
  assert.strictEqual(h.at('2026-01-02T03:04:05Z'), '2026-01-02T03:04:05.000Z'); for (const v of ['2999-01-01', 'never', null, {}, NaN]) assert.ok(Math.abs(Date.parse(h.at(v)) - now) < 2000, String(v));
  assert.strictEqual(h.when('2999-01-01T00:00:00Z'), '2999-01-01T00:00:00.000Z'); assert.strictEqual(h.when('soon'), null); assert.strictEqual(h.when('+275760-09-13T00:00:00Z'), null);
});
ok('lists and records from a file are lists and records here', () => {
  const h = M.hand('x'); assert.deepStrictEqual(h.list([null, 1, 'x', [], { a: 1 }, { b: 2 }], 1), [{ b: 2 }]); assert.deepStrictEqual(h.list('no', 9), []);
  assert.deepStrictEqual(h.entries(JSON.parse('{"__proto__":{"a":1},"constructor":2,"key":3}'), 9), [['key', 3]]); assert.strictEqual(h.num('1e9', 50), 50); assert.strictEqual(h.num(NaN, 50), 0); assert.strictEqual(h.one('god', ['open', 'done'], 'open'), 'open');
});
ok('a message takes its answer, your own vote and your reactions along, and not those of others', () => {
  const me = { id: 'camp-1' }, nameOf = id => ({ 'noor-2': 'Noor' }[id] || id), line = { id: 'm-abc123', replyTo: { id: 'm-abc122', by: 'noor-2', text: 'hi' }, reactions: { '👍': ['camp-1', 'noor-2'], '🔥': ['noor-2'] }, vote: { q: 'Blue?', ballots: { 'camp-1': 'o1', 'noor-2': 'o2' }, closedBy: 'noor-2', eligible: ['noor-2'] } };
  const out = M.beside(line, me, nameOf); assert.deepStrictEqual(out, { id: 'm-abc123', replyTo: { id: 'm-abc122', by: '', text: 'Noor: hi' }, reactions: ['👍'], vote: { q: 'Blue?', ballots: { me: 'o1' } } }); assert.ok(!JSON.stringify(out).includes('noor-2'));
  const h = M.hand('x'), back = M.around({ ...out, reactions: ['👍', '<b>', 5] }, me, h, v => ({ ...v, taken: true }));
  assert.deepStrictEqual(back, { replyTo: { id: h.id('m-abc122'), by: 'tribecode', text: 'Noor: hi' }, reactions: { '👍': ['camp-1'] }, vote: { q: 'Blue?', ballots: { me: 'o1' }, taken: true } });
  assert.deepStrictEqual(M.around({ id: 5, replyTo: 'x', fwd: [], meeting: 7, voteResult: '../x', reactions: 'no' }, me, h), {});
});
ok('one part that breaks off does not keep the others from arriving', () => {
  const said = [], got = M.bring({ bugs: { bring() { throw new Error('no'); } }, plan: { bring: list => list.length } }, { id: 'me' }, { bugs: [1], plan: [1, 2], shell: [1] }, M.hand('x'), s => said.push(s));
  assert.deepStrictEqual(got, { bugs: 0, plan: 2 }); assert.match(said[0], /^moving bugs: /); assert.deepStrictEqual(M.bring({}, {}, 'junk', M.hand('x')), {});
});
console.log('ALL MOVING CHECKS PASSED');
