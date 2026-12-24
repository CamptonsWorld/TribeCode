// The Ctrl K palette's matching (app/ui/palette-core.js): the order people expect from VS Code and Sublime.
const assert = require('assert');
const P = require('../ui/palette-core.js');
let n = 0;
const order = (q, labels, want) => {
  const got = labels.map(l => [l, P.rank(q, l, '')]).filter(([, r]) => r).sort((a, b) => b[1].score - a[1].score).map(([l]) => l);
  assert.deepStrictEqual(got.slice(0, want.length), want, `"${q}" → ${JSON.stringify(got)}`); n++;
};
const L = ['New task', 'New doc', 'Report a bug', 'Toggle dark / light', 'Check for updates', 'Tour with Flint', 'Share my screen', 'Dictate into chat', 'Notifications', 'Website templates'];
order('new', L, ['New doc', 'New task']);                    // both prefix; the shorter first
order('nt', L, ['New task']);                                // initials
order('rab', L, ['Report a bug']);                           // initials over three words
order('task', L, ['New task']);                              // a word inside
order('dark', L, ['Toggle dark / light']);
order('task new', L, ['New task']);                          // every word, any order
order('updt', L, ['Check for updates']);                     // loose
order('tmpl', L, ['Website templates']);
assert.strictEqual(P.rank('zzz', 'New task', ''), null); n++;
assert.ok(P.rank('todo', 'New task', 'add todo create').score >= 40, 'extra words count'); n++;
assert.ok(P.rank('nt', 'New task', '').score > P.rank('nt', 'Notifications', '').score, 'initials beat a loose match'); n++;
// highlight marks the matched letters and escapes the rest
const r = P.rank('nt', 'New task', '');
assert.deepStrictEqual(r.hits, [0, 4]); n++;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
assert.strictEqual(P.highlight('New task', r.hits, esc), '<mark>N</mark>ew <mark>t</mark>ask'); n++;
assert.strictEqual(P.highlight('<b>', [0, 1], esc), '<mark>&lt;b</mark>&gt;'); n++;
assert.strictEqual(P.highlight('abc', [], esc), 'abc'); n++;
// recently run rows
let rec = P.remember([], 'a'); rec = P.remember(rec, 'b'); rec = P.remember(rec, 'a');
assert.deepStrictEqual(rec, ['a', 'b']); n++;
assert.ok(P.boost(rec, 'a') > P.boost(rec, 'b') && P.boost(rec, 'z') === 0); n++;
assert.strictEqual(P.remember(Array.from({ length: 20 }, (_, i) => 'x' + i), 'new', 8).length, 8); n++;
console.log(`palette_core_test: ${n} checks passed`);
