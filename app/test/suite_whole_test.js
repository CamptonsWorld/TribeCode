// Every test file in app/test is in `npm test` (package.json), so the nightly run has it too. One that isn't goes stale
// without anybody noticing: the walk through the website's demo (e2e_demo_walk.py) did.
// Usage: node app/test/suite_whole_test.js
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
// these need Cloudflare's local tools (wrangler): the Relay workflow runs them before the cloud is updated (.github/workflows/relay.yml)
const ELSEWHERE = ['farm_live_test.js', 'farm_r2_live_test.js', 'relay_live_test.js'];

const line = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).scripts.test;
const inLine = [...line.matchAll(/app\/test\/([\w-]+\.(?:js|py))/g)].map(m => m[1]);
const files = fs.readdirSync(__dirname).filter(f => /^e2e_[\w-]+\.py$|_test\.(js|py)$/.test(f));

const left = files.filter(f => !inLine.includes(f) && !ELSEWHERE.includes(f));
assert.deepStrictEqual(left, [], 'not in the "test" line of package.json, so no night runs them');
const gone = inLine.filter(f => !fs.existsSync(path.join(__dirname, f)));
assert.deepStrictEqual(gone, [], 'in the "test" line of package.json, but there is no such file');
const twice = inLine.filter((f, i) => inLine.indexOf(f) !== i);
assert.deepStrictEqual(twice, [], 'twice in the "test" line of package.json');
console.log(`ok  all ${files.length - ELSEWHERE.length} tests are in npm test, each once`);
