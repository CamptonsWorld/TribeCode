// Every console program the server runs in the background (git, npm, node…) is started hidden. Without
// `windowsHide: true` each call on Windows pops a terminal window for a moment: the drift radar ran git every
// 20 s, so an open session flashed Windows Terminal on the host's screen every few minutes. Programs that are
// meant to open something visible (a browser, a folder) are listed in VISIBLE.
// Usage: node app/test/server_windows_hide_test.js
'use strict';
const fs = require('fs'), path = require('path');
const assert = require('node:assert/strict');
const SERVER = path.resolve(__dirname, '..', '..', 'server');
const VISIBLE = new Set(['github-auth.js', 'tribecopy.js']);
const CALL = /\b(execFile|execFileSync|spawn|spawnSync|exec|execSync)\s*\(\s*(['"`])(git|npm|npx|node|gh|claude|ffmpeg|python|py)\2/g;
const bad = [];
for (const f of fs.readdirSync(SERVER).filter(n => n.endsWith('.js'))) {
  if (VISIBLE.has(f)) continue;
  const src = fs.readFileSync(path.join(SERVER, f), 'utf8');
  let m;
  while ((m = CALL.exec(src))) {
    const line = src.slice(src.lastIndexOf('\n', m.index) + 1, src.indexOf('\n', m.index));
    if (!/windowsHide\s*:\s*true/.test(line)) bad.push(`${f}:${src.slice(0, m.index).split('\n').length}: ${line.trim().slice(0, 120)}`);
  }
}
assert.deepEqual(bad, [], `start these hidden (windowsHide: true):\n${bad.join('\n')}`);
console.log('server_windows_hide_test: ok');
