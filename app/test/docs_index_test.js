// The docs index (docs/DOCS-AUDIT.md): docs/DOCS-INDEX.md is made from docs/docs-map.json by scripts/dev/docs-index.js.
// The map names no doc that is gone, no doc twice, and every link on the page opens a file. A doc nobody sorted yet
// does not fail this test: the script lists it under "New, not sorted yet".
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.resolve(__dirname, '..', '..');
const { build } = require(path.join(ROOT, 'scripts/dev/docs-index.js'));
const map = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/docs-map.json'), 'utf8'));
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const r = build();
ok(r.gone.length === 0, 'the map names docs that are gone: ' + r.gone.join(', '));
const files = map.topics.flatMap(t => t.docs.map(d => d.file));
ok(new Set(files).size === files.length, 'a doc is listed twice: ' + files.filter((f, i) => files.indexOf(f) !== i).join(', '));
ok(map.topics.every(t => t.id && t.title && t.docs.length && (!t.start || files.includes(t.start))), 'every topic has a title, docs, and a real place to start');
ok(map.topics.every(t => t.docs.every(d => d.what && d.what.length >= 8 && ['current', 'plan', 'done', 'report', 'generated'].includes(d.status))), 'every doc has a line and a known status');
ok(map.topics.every(t => t.docs.every(d => !!d.archived === d.file.startsWith('docs/archive/') || d.file === 'docs/archive/README.md' || (d.file.startsWith('docs/archive/') && !d.archived))), 'archived is said where the file is');
const links = [...r.text.matchAll(/\]\(([^)]+\.md)\)/g)].map(m => m[1]);
ok(links.length >= files.length && links.every(l => fs.existsSync(path.join(ROOT, 'docs', l))), 'every link on the page opens a file');
const page = fs.readFileSync(path.join(ROOT, 'docs/DOCS-INDEX.md'), 'utf8').replace(/\r\n/g, '\n');
ok(/Made by `node scripts\/dev\/docs-index.js`/.test(page) && map.topics.every(t => page.includes(`## ${t.title}\n`)), 'the page on disk is the made one, with every topic');
ok(fs.existsSync(path.join(ROOT, 'docs/DOCS-AUDIT.md')) && /## Every doc/.test(fs.readFileSync(path.join(ROOT, 'docs/DOCS-AUDIT.md'), 'utf8')), 'the audit is there');
const code = require(path.join(ROOT, 'scripts/dev/code-map.js')).build();
ok(code.bare.length === 0, 'every code file says what it is for in a comment on its first line (docs/CODE-MAP.md); these do not: ' + code.bare.join(', '));
console.log(`docs_index_test: ${n} checks passed (${r.n} docs, ${r.fresh.length} not sorted yet)`);
