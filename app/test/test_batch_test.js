// The night's runner (scripts/dev/test-batch.js) in a folder of its own with four small steps: it doesn't stop at a failure,
// gives what failed one more try at the end, says which step needed it, and ends red only for what failed twice.
// Usage: node app/test/test_batch_test.js
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-batch-'));
const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); };
put('scripts/dev/test-batch.js', fs.readFileSync(path.join(__dirname, '..', '..', 'scripts', 'dev', 'test-batch.js')));
put('app/test/fine.js', "console.log('fine ' + process.env.WORD)");
put('app/test/shaky.js', "const fs = require('fs'); if (!fs.existsSync('been')) { fs.writeFileSync('been', '1'); console.log('too slow this time'); process.exit(1); }");
put('app/test/broken.js', "console.log('really broken'); process.exit(1)");
const deep = Array.from({ length: 12 }, (_, i) => `  File "/opt/lib/python3.12/site-packages/playwright/_impl/frame.py", line ${i}, in go\n    result = await self.go(\n             ^^^^\n    )\n`).join('');
put('app/test/far.js', `process.stderr.write(${JSON.stringify(`Traceback (most recent call last):\n  File "app/test/e2e_x.py", line 77, in main\n    page.click("#start")\n${deep}playwright.TimeoutError: waiting for #start\n`)}); process.exit(1)`);
const steps = (...s) => put('package.json', JSON.stringify({ scripts: { test: ['export TRIBE_NO_DOWNLOAD=1', ...s].join(' && ') } }));
const run = (...args) => { fs.rmSync(path.join(dir, 'been'), { force: true }); const r = spawnSync(process.execPath, ['scripts/dev/test-batch.js', '--report', 'r.md', ...args], { cwd: dir, encoding: 'utf8' }); return { code: r.status, out: r.stdout, md: fs.readFileSync(path.join(dir, 'r.md'), 'utf8') }; };

steps('node app/test/shaky.js', 'node app/test/broken.js', 'WORD=words node app/test/fine.js');
let r = run();
assert.equal(r.code, 1, 'a real failure ends red');
assert.match(r.out, /ok {5}3\/3 fine\.js/, 'the steps after a failure run too');
assert.match(r.out, /2 of 3 passed in 0 min\. On the second try: shaky\.js\. Failed: broken\.js/);
assert.match(r.md, /2 of 3 passed/); assert.match(r.md, /Failed: broken\.js[\s\S]*really broken/); assert.match(r.md, /Passed on the second try: shaky\.js[\s\S]*too slow this time/);
steps('node app/test/shaky.js', 'WORD=words node app/test/fine.js');
r = run(); assert.equal(r.code, 0, 'what passes the second time does not make the night red'); assert.match(r.md, /2 of 2 passed/);
r = run('--once'); assert.equal(r.code, 1); assert.match(r.out, /1 of 2 passed in 0 min\. Failed: shaky\.js/);
steps('node app/test/far.js');
r = run(); assert.match(r.md, /e2e_x\.py", line 77, in main\n {4}page\.click\("#start"\)\nplaywright\.TimeoutError: waiting for #start/, 'the last lines are about the test, not about the tools');
steps(...Array.from({ length: 16 }, () => 'node app/test/broken.js'));
r = run(); assert.equal(r.code, 1); assert.doesNotMatch(r.out, /Once more/, 'sixteen failures are no chance: no second try');
fs.rmSync(dir, { recursive: true, force: true });
console.log('test_batch_test: passed');
