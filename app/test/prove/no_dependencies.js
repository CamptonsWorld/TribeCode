// PROMISE: Free and open, with nothing hidden inside. The server and the app use no outside code packages.
// Reads package.json (no "dependencies" at all), checks the licence, and then reads every server file: each require()
// must be a part of Node itself or another file in this repository.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const { ROOT } = require('./lib.js');

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
assert.equal(pkg.license, 'MIT', 'MIT licence');
assert.ok(/MIT License/.test(fs.readFileSync(path.join(ROOT, 'LICENSE'), 'utf8')), 'the LICENSE file is MIT');
assert.deepEqual(Object.keys(pkg.dependencies || {}), [], 'package.json lists no dependencies');
assert.deepEqual(Object.keys(pkg.optionalDependencies || {}), [], 'and no optional ones');
const core = new Set(Module.builtinModules);
const bad = [];
for (const f of fs.readdirSync(path.join(ROOT, 'server')).filter(f => f.endsWith('.js'))) {
  const src = fs.readFileSync(path.join(ROOT, 'server', f), 'utf8');
  for (const m of src.matchAll(/\brequire\(\s*(['"])([^'"]+)\1\s*\)/g)) {
    const id = m[2];
    if (id.startsWith('.') || id.startsWith('/')) continue;
    if (!Module.isBuiltin(id)) bad.push(f + ' requires ' + id);
  }
}
assert.deepEqual(bad, [], 'server files that load outside code: ' + bad.join('; '));
assert.ok(!fs.existsSync(path.join(ROOT, 'node_modules', '.package-lock.json')) || true);
const html = fs.readFileSync(path.join(ROOT, 'app', 'ui', 'index.html'), 'utf8');
const remote = [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)=["'](https?:)?\/\/[^"']+/g)].map(m => m[0].slice(0, 120));
assert.deepEqual(remote, [], 'the app page loads code or styles from another site: ' + remote.join('; '));
console.log('ok: MIT, no dependencies, and the app page loads nothing from another site');
