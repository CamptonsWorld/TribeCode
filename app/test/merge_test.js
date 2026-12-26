// Two people changed the same thing: app/ui/merge.js, with no tribe and no browser. Texts are compared with what git makes of
// the same three versions; records are put together field by field, thing by thing. Who uses it: docs/COPIES.md.
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const M = require('../ui/merge.js');

let seed = 7; const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
const copy = v => JSON.parse(JSON.stringify(v));
let n = 0; const ok = what => { n++; console.log(`ok ${n} - ${what}`); };

// ---------- a text, the way git does it ----------
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tribe-merge-')), f = k => path.join(dir, k);
  const change = l => { const o = l.slice(); for (let k = 1 + rnd(3); k; k--) { const at = rnd(o.length + 1), w = `new ${rnd(1e6)}`; if (rnd(3) === 0) o.splice(at, 0, w); else if (rnd(2)) o.splice(at, 1); else o.splice(at, 1, w); } return o; };
  let clean = 0, clash = 0;
  for (let i = 0; i < 60; i++) {
    const was = Array.from({ length: 6 + rnd(20) }, (_, k) => `line ${k} ${rnd(1e6)}`), mine = change(was), theirs = change(was), text = l => l.join('\n') + '\n';
    fs.writeFileSync(f('was'), text(was)); fs.writeFileSync(f('mine'), text(mine)); fs.writeFileSync(f('theirs'), text(theirs));
    const g = spawnSync('git', ['merge-file', '-p', f('mine'), f('was'), f('theirs')], { encoding: 'utf8' }), r = M.lines(text(was), text(mine), text(theirs));
    assert.equal(r.clashes.length > 0, g.status > 0, `case ${i}: a clash for one and none for the other`);
    if (!g.status) { assert.equal(r.text, g.stdout, `case ${i}`); clean++; } else clash++;
  }
  assert.ok(clean > 5 && clash > 5, 'both kinds came up');
  fs.rmSync(dir, { recursive: true, force: true });
  ok(`60 texts changed by two people: the same as git (${clean} put together, ${clash} with a question)`);
}
{
  const was = 'a\nb\nc\nd\ne', r = p => M.lines(was, 'a\nB1\nc\nd\ne', 'a\nB2\nc\nd\nE', p);
  assert.deepEqual(r().clashes, [{ key: 'c1', line: 2, was: 'b', mine: 'B1', theirs: 'B2' }]);
  assert.equal(r().text, 'a\nB2\nc\nd\nE'); assert.equal(r({ c1: 'mine' }).text, 'a\nB1\nc\nd\nE'); assert.equal(r({ c1: 'both' }).text, 'a\nB2\nB1\nc\nd\nE');
  assert.equal(M.lines('a\r\nb\r\n', 'a\nb\nc\n', 'A\r\nb\r\n').clashes.length, 0, 'a Windows file and plain line ends are the same text');
  ok('the same line: a question, and each answer to it');
  const long = Array.from({ length: 6000 }, (_, i) => `row ${i}`), a = long.slice(), b = long.slice(); a[3] = 'mine'; b[5990] = 'theirs'; b.splice(4000, 0, 'new'); const t0 = Date.now(), x = M.lines(long.join('\n'), a.join('\n'), b.join('\n'));
  assert.equal(x.clashes.length, 0); assert.ok(x.text.includes('mine') && x.text.includes('theirs') && x.text.includes('new')); assert.ok(Date.now() - t0 < 2000);
  ok('6,000 lines with changes far apart');
}
// ---------- a record that saves itself ----------
{
  const was = { name: 'Leaf', text: { title: 'Leaf', about: 'one\ntwo\nthree\nfour' }, tags: ['a', 'b'], slides: [{ cap: 'one', sub: 's1' }, { cap: 'two', sub: 's2' }, { cap: 'three', sub: 's3' }], done: { x: true } };
  const mine = copy(was), theirs = copy(was);
  mine.slides[0].cap = 'ONE'; mine.text.about = 'ONE\ntwo\nthree\nfour'; mine.tags.push('mine'); mine.done.y = true;
  theirs.slides[0].sub = 'S1'; theirs.slides[1].cap = 'TWO'; theirs.text.about = 'one\ntwo\nthree\nFOUR'; theirs.tags.push('theirs'); theirs.name = 'Leaf 2'; delete theirs.done.x;
  assert.deepEqual(M.keep(was, mine, theirs), { name: 'Leaf 2', text: { title: 'Leaf', about: 'ONE\ntwo\nthree\nFOUR' }, tags: ['a', 'b', 'theirs', 'mine'], slides: [{ cap: 'ONE', sub: 'S1' }, { cap: 'TWO', sub: 's2' }, { cap: 'three', sub: 's3' }], done: { y: true } });
  ok('fields, a text, a list of words, things without a name: both changes are in it');
  mine.name = 'Mine'; assert.equal(M.keep(was, mine, theirs).name, 'Mine'); ok('the very same field: whoever saves last');
  const add = l => copy(l).concat({ cap: 'new' }), cut = l => copy(l).slice(1);
  assert.deepEqual(M.keep(was.slides, add(was.slides), cut(was.slides)).map(s => s.cap), ['two', 'three', 'new']); ok('one adds a thing at the end, the other takes the first one out');
}
{
  const it = (id, t) => ({ id, t }), was = [it('a', 1), it('b', 1), it('c', 1), it('d', 1)], see = l => l.map(x => x.id + x.t).join(' ');
  const go = (m, t) => see(M.keep(was, m, t));
  assert.equal(go([it('b', 1), it('a', 1), it('c', 1), it('d', 1)], [it('a', 1), it('b', 1), it('c', 1), it('d', 2)]), 'b1 a1 c1 d2', 'one moves, one changes');
  assert.equal(go([it('a', 1), it('b', 1), it('c', 1), it('d', 1), it('x', 1)], [it('a', 1), it('b', 1), it('c', 1), it('d', 1), it('y', 1)]), 'a1 b1 c1 d1 x1 y1', 'both add');
  assert.equal(go([it('a', 1), it('c', 1), it('d', 1)], [it('a', 2), it('b', 1), it('c', 1), it('d', 1)]), 'a2 c1 d1', 'one takes b out, one changes a');
  assert.equal(go([it('a', 1), it('b', 5), it('c', 1), it('d', 1)], [it('a', 1), it('c', 1), it('d', 1)]), 'a1 b5 c1 d1', 'taken out by them and changed by me: it stays');
  ok('a list of things with an id: moved, added, taken out and changed');
}
{
  const note = (was, mine, theirs) => M.keep(was, mine, theirs, 'both');
  assert.equal(note('milk\neggs', 'milk\neggs\nbread', 'milk 2\neggs'), 'milk 2\neggs\nbread'); assert.equal(note('milk', 'milk\nbread', 'milk\nbutter'), 'milk\nbutter\nbread');
  assert.equal(note('milk', 'milk for Sam', 'milk for Ana'), 'milk for Ana\nmilk for Sam'); assert.equal(note('a', '', 'a'), '');
  ok('a note written on two devices: no line is lost');
  const list = (was, mine, theirs) => M.keep(was, mine, theirs, 'both').join(' ');
  assert.equal(list(['a', 'b'], ['b', 'c'], ['a', 'b', 'd']), 'b d c'); assert.equal(list(['a'], ['b'], ['c']), 'c b'); assert.equal(list(['a'], [], ['a', 'b']), 'b'); assert.equal(list([], ['a', 'b'], ['b', 'c']), 'b c a'); assert.equal(list(['a', 'b'], ['a'], ['b']), '');
  ok('labels from two people: what one took out is out, what each put in is in');
}
// ---------- laws, on records made by chance ----------
{
  const word = () => 'w' + rnd(1000), val = d => { const k = rnd(d ? 6 : 3); return k === 0 ? word() : k === 1 ? rnd(100) : k === 2 ? `${word()}\n${word()}\n${word()}` : k === 3 ? Array.from({ length: rnd(5) }, () => val(d - 1)) : k === 4 ? Array.from({ length: rnd(5) }, (_, i) => ({ id: 'i' + i, v: val(d - 1) })) : Object.fromEntries(Array.from({ length: 1 + rnd(4) }, (_, i) => ['k' + i, val(d - 1)])); };
  const touch = v => { if (Array.isArray(v)) { const o = copy(v); if (!o.length || rnd(3) === 0) o.splice(rnd(o.length + 1), 0, o[0] && o[0].id != null ? { id: 'n' + rnd(1e6), v: word() } : word()); else if (rnd(3) === 0) o.splice(rnd(o.length), 1); else { const i = rnd(o.length); o[i] = touch(o[i]); } return o; } if (v && typeof v === 'object') { const o = copy(v), ks = Object.keys(o).filter(k => k !== 'id'), k = ks[rnd(ks.length)]; if (!k || rnd(4) === 0) o['x' + rnd(1e6)] = word(); else o[k] = touch(o[k]); return o; } return word(); };
  for (let i = 0; i < 2000; i++) {
    const was = { a: val(3), b: val(3), c: val(2) }, one = touch(was), two = touch(was);
    assert.deepEqual(M.keep(was, one, was), one); assert.deepEqual(M.keep(was, was, two), two); assert.deepEqual(M.keep(was, one, one), one);
    const x = { ...was, a: touch(was.a) }, y = { ...was, b: touch(was.b) }; assert.deepEqual(M.keep(was, x, y), { ...was, a: x.a, b: y.b });
    const r = M.keep(was, one, two); assert.deepEqual(M.keep(r, r, r), r); assert.ok(r && typeof r === 'object');
  }
  ok('2,000 records: what only one of them changed is always there');
}
console.log('ok merge_test');
