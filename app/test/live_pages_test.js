// A page somebody is typing in, and a write from outside: another app, an AI helper, a friend whose words waited (server/live.js).
// Usage: node app/test/live_pages_test.js
'use strict';
const assert = require('node:assert/strict');
const OT = require('../../server/ot.js'), live = require('../../server/live.js'), docs = require('../../server/docs.js');

let file = null, passed = 0;
const L = live({ read: () => file && { ...file, body: file.body.trim() }, write: d => { file = { ...d }; }, str: (x, n) => String(x == null ? '' : x).slice(0, n) });   // like a file: no blanks at its start and end
const t = (name, body, fn) => {
  L.drop('p'); file = { slug: 'p', title: 'Page', body, version: 1 };
  const got = [], sock = { send: m => got.push(m) }, me = { id: 'maya', name: 'Maya', role: 'member' }; let rev = 0, n = 0;
  L.handle(sock, me, { type: 'doc-join', slug: 'p' });
  const text = () => L.debug('p').text, at = () => L.debug('p').peers[0].cursor.pos;
  const type = (after, words) => {   // Maya types right after these words
    const i = text().indexOf(after) + after.length; rev = L.debug('p').rev;
    L.handle(sock, me, { type: 'doc-op', slug: 'p', rev, op: [i, words], cid: 'c' + n++ }); L.handle(sock, me, { type: 'doc-cursor', slug: 'p', pos: i + words.length, rev: rev + 1 });
  };
  const outside = (body, version = 1) => L.external('p', { body, baseVersion: version, by: 'flint' });
  try { fn({ text, at, type, outside, got }); passed++; } catch (e) { console.error('FAIL', name); throw e; }
  L.drop('p');
};

t('a write above and below leaves the words and the caret in their line', 'top\nMaya:\nbottom', ({ text, at, type, outside, got }) => {
  type('Maya:', ' I am typing'); const r = outside('TOP, new\nMaya:\nbottom, new\nand one more');
  assert.equal(text(), 'TOP, new\nMaya: I am typing\nbottom, new\nand one more'); assert.equal(r.doc.body, text());
  assert.equal(text().slice(0, at()), 'TOP, new\nMaya: I am typing');
  const op = got.filter(m => m.type === 'doc-op' && m.ext).pop().op; assert.equal(OT.apply('top\nMaya: I am typing\nbottom', op), text());   // what her screen gets
});
t('the line she has just begun at the end stays', 'one', ({ text, at, type, outside }) => {
  type('one', '\ntwo\n'); outside('ONE'); assert.equal(text(), 'ONE\ntwo\n'); assert.equal(at(), text().length);
});
t('a line added at the end comes after hers', 'one', ({ text, type, outside }) => { type('one', ', and more'); outside('one\ntwo'); assert.equal(text(), 'one, and more\ntwo'); });
t('a line added above hers stays above it, also when she typed at its very start', 'one\ntwo', ({ text, type, outside }) => { type('one\n', 'Maya '); outside('one\nnew\ntwo'); assert.equal(text(), 'one\nnew\nMaya two'); });
t('the same line: nothing of either is lost', 'one', ({ text, type, outside }) => { type('one', ' Maya'); outside('one Flint'); assert.ok(/Maya/.test(text()) && /Flint/.test(text()), text()); });
t('an older version is refused, with nothing changed', 'one', ({ text, outside }) => { outside('one\ntwo'); assert.deepEqual(outside('one\nthree'), { conflict: true }); assert.equal(text(), 'one\ntwo'); });
t('the file changed on the disk: it comes in line by line too', 'top\nMaya:\nbottom', ({ text, type }) => {
  type('Maya:', ' hello'); file = { ...file, body: 'TOP\nMaya:\nBOTTOM', version: 2, updatedBy: 'git' }; L.flush('p'); assert.equal(text(), 'TOP\nMaya: hello\nBOTTOM'); assert.equal(file.body, text());
});

{   // a page brought in from Windows
  const files = { 'docs/w.md': { meta: { title: 'W', version: 1 }, body: 'one\r\ntwo\r\nthree' } }, noop = () => {};
  const D = docs({ store: { readMd: r => files[r] || null, writeMd: (r, meta, body) => { files[r] = { meta, body: body.trim() }; }, listMd: () => Object.keys(files), p: r => '/nowhere/' + r, remove: noop }, slug: x => x, str: x => String(x || ''), broadcast: noop, brain: { summarize: async () => null }, postChat: noop });
  assert.equal(D.read('w').body, 'one\ntwo\nthree'); passed++;
}

console.log(`live_pages_test: ${passed} checks passed`);
