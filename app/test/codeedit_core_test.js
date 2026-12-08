// The code editor's keys (app/ui/codeedit-core.js): each move gives the text and selection people expect from VS Code.
// A test writes the text with | for the caret, or [ and ] around a selection; the result is checked the same way.
const assert = require('assert');
const E = require('../ui/codeedit-core.js');

function parse(m) {
  if (m.includes('|')) { const s = m.indexOf('|'); return { t: m.replace('|', ''), s, e: s }; }
  const s = m.indexOf('['), e = m.indexOf(']') - 1; return { t: m.replace('[', '').replace(']', ''), s, e };
}
function apply(t, ed) { return { t: t.slice(0, ed.from) + ed.insert + t.slice(ed.to), s: ed.sel[0], e: ed.sel[1] }; }
function show(r) { return r.s === r.e ? r.t.slice(0, r.s) + '|' + r.t.slice(r.s) : r.t.slice(0, r.s) + '[' + r.t.slice(r.s, r.e) + ']' + r.t.slice(r.e); }
let n = 0;
function check(name, fn, before, after, ...args) {
  const p = parse(before), ed = E[fn](p.t, p.s, p.e, ...args);
  if (after === null) assert.strictEqual(ed, null, `${name}: expected no edit`);
  else { assert.ok(ed, `${name}: expected an edit`); assert.strictEqual(show(apply(p.t, ed)), after, name); }
  n++;
}

// indent / outdent
check('tab at caret: to the next tab stop', 'indent', 'a|b', 'a |b', '  ');
check('tab at caret, 4', 'indent', 'ab|', 'ab  |', '    ');
check('tab with tabs', 'indent', '|x', '\t|x', '\t');
check('tab over lines', 'indent', '[a\nb]', '  [a\n  b]', '  ');
check('tab skips blank lines', 'indent', '[a\n\nb]', '  [a\n\n  b]', '  ');
check('selection ending at a line start leaves that line', 'indent', '[a\n]b', '  [a\n]b', '  ');
check('shift tab one line', 'outdent', '    a|b', '  a|b', '  ');
check('shift tab lines', 'outdent', '[  a\n    b]', '[a\n  b]', '  ');
check('shift tab a tab', 'outdent', '\tx|', 'x|', '  ');
check('shift tab nothing to take', 'outdent', 'x|', null, '  ');

// Enter
check('enter keeps indent', 'newline', '  foo|', '  foo\n  |', '  ');
check('enter after { indents', 'newline', 'if (a) {|', 'if (a) {\n  |', '  ');
check('enter between braces splits them', 'newline', 'f() {|}', 'f() {\n  |\n}', '  ');
check('enter between nested brackets keeps outer indent', 'newline', '  x = [|]', '  x = [\n    |\n  ]', '  ');
check('python colon', 'newline', 'def f():|', 'def f():\n    |', '    ', 'py');
check('colon in js is nothing', 'newline', 'a: 1|', 'a: 1\n|', '  ', 'js');
check('html tag', 'newline', '<div>|</div>', '<div>\n  |\n</div>', '  ', 'html');
check('void tag does not indent', 'newline', '<br>|', '<br>\n|', '  ', 'html');
check('ts generics are not tags', 'newline', 'let a: Array<string>|', 'let a: Array<string>\n|', '  ', 'ts');
check('enter replaces a selection', 'newline', '  a[bc]d', '  a\n  |d', '  ');

// pairs
check('open paren adds the pair', 'pair', 'f|', 'f(|)', '(');
check('brace before space', 'pair', 'x = | ', 'x = {|} ', '{');
check('no pair before a word', 'pair', '|abc', null, '(');
check('wrap a selection', 'pair', 'a [bc] d', 'a ([bc]) d', '(');
check('quote wraps', 'pair', '[hi]', '"[hi]"', '"');
check('type over a closer', 'pair', 'f(|)', 'f()|', ')');
check('type over a quote', 'pair', '"ab|"', '"ab"|', '"');
check('apostrophe in a word is plain', 'pair', "it|", null, "'");
check('a closer with nothing to step over is plain', 'pair', 'a|', null, ')');

// backspace
check('empty pair goes together', 'backspace', 'f(|)', 'f|');
check('empty quotes go together', 'backspace', '"|"', '|');
check('a whole indent goes', 'backspace', '    |x', '  |x', '  ');
check('to the tab stop', 'backspace', '      |x', '    |x', '    ');
check('a normal character is the browser\'s', 'backspace', 'ab|', null, '  ');
check('a selection is the browser\'s', 'backspace', '[ab]', null);

// comments
check('js comment a line', 'toggleComment', '  let a|;', '  // let a|;', 'x.js');
check('js uncomment a line', 'toggleComment', '  // let a|;', '  let a|;', 'x.js');
check('comment lines at the shared indent', 'toggleComment', '[  a\n    b]', '[  // a\n  //   b]', 'x.ts');
check('mixed lines get commented', 'toggleComment', '[// a\nb]', '[// // a\n// b]', 'x.js');
check('py uses #', 'toggleComment', 'x = 1|', '# x = 1|', 'a.py');
check('css block', 'toggleComment', 'a { b: c }|', '[/* a { b: c } */]', 's.css');
check('css unblock', 'toggleComment', '/* a { b: c } */|', '[a { b: c }]', 's.css');
check('html block', 'toggleComment', '<p>hi</p>|', '[<!-- <p>hi</p> -->]', 'i.html');
check('unknown kind does nothing', 'toggleComment', 'x|', null, 'data.bin');

// lines
check('move down', 'moveLines', 'a|\nb\nc', 'b\na|\nc', 1);
check('move up', 'moveLines', 'a\nb|\nc', 'b|\na\nc', -1);
check('move up at the top does nothing', 'moveLines', 'a|\nb', null, -1);
check('move down at the bottom does nothing', 'moveLines', 'a\nb|', null, 1);
check('move a block down', 'moveLines', '[a\nb]\nc', 'c\n[a\nb]', 1);
check('duplicate down', 'duplicateLines', 'a|b\nc', 'ab\na|b\nc', 1);
check('duplicate up keeps the caret on top', 'duplicateLines', 'a|b', 'a|b\nab', -1);
check('delete a line', 'deleteLines', 'a\nb|b\nc', 'a\n|c');
check('delete the last line', 'deleteLines', 'a\nb|', 'a|');
check('delete the only line', 'deleteLines', 'ab|', '|');

// selections and caret
const sl = E.selectLine('ab\ncd\nef', 4, 4); assert.deepStrictEqual(sl, [3, 6]); n++;
assert.deepStrictEqual(E.selectLine('ab\ncd\nef', 3, 6), [3, 8], 'Ctrl L again takes the next line'); n++;
assert.deepStrictEqual(E.selectNext('let foo = foo + 1', 5, 5), [4, 7], 'Ctrl D picks the word'); n++;
assert.deepStrictEqual(E.selectNext('let foo = foo + 1', 4, 7), [10, 13], 'Ctrl D finds the next one'); n++;
assert.deepStrictEqual(E.selectNext('foo foo', 4, 7), [0, 3], 'Ctrl D wraps around'); n++;
assert.strictEqual(E.selectNext('a  b', 2, 2), null); n++;
assert.strictEqual(E.home('    abc', 6), 4, 'Home: first character'); n++;
assert.strictEqual(E.home('    abc', 4), 0, 'Home again: line start'); n++;
assert.deepStrictEqual(E.lineCol('ab\ncde', 5), { ln: 2, col: 3, lines: 2 }); n++;

// indent detection
assert.strictEqual(E.detectIndent('a\n\tb\n\tc'), '\t'); n++;
assert.strictEqual(E.detectIndent('a\n    b\n        c\n    d'), '    '); n++;
assert.strictEqual(E.detectIndent('a\n  b\n    c\n  d'), '  '); n++;
assert.strictEqual(E.detectIndent(''), '  '); n++;

console.log(`codeedit_core_test: ${n} checks passed`);
