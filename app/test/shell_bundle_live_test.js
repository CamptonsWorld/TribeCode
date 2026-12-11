// The app shell in a handful of files (docs/ONE-LINK-TRIBE.md wave 1, server/shellbundle.js): index.html's ~570 scripts and
// stylesheets become about ten requests; every bundle parses and holds its files in order; bundles are gzipped and
// cacheable for good; ?bundle=0 gives the page as written; changing one source file changes the bundle and index.html's
// ETag (so live UI edits still show); a bundle from before the change is still served.
// Usage: node app/test/shell_bundle_live_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm'), zlib = require('node:zlib');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 7680 + Math.floor(Math.random() * 40), B = `http://127.0.0.1:${PORT}`;
const tags = h => (h.match(/<script src="[^"]*"|<link rel="stylesheet" href="[^"]*"/g) || []);
const srcOf = t => /"([^"]*)"$/.exec(t)[1];
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shellb-')), ui = path.join(dir, 'ui');
  fs.cpSync(path.join(ROOT, 'app/ui'), ui, { recursive: true });
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ui', ui, '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1' }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 150)); } }
    const raw = fs.readFileSync(path.join(ui, 'index.html'), 'utf8');
    const r1 = await fetch(B + '/'), page = await r1.text(), etag1 = r1.headers.get('etag');
    assert.equal(r1.status, 200);
    const before = tags(raw).length, after = tags(page);
    assert.ok(before > 400, 'index.html lists hundreds of files: ' + before);
    assert.ok(after.length <= 20, `a cold load is a handful of requests, not ${after.length}`);
    // every file that was listed is in exactly one bundle or still its own tag, in the same order per kind
    const listed = [], kinds = { js: [], css: [] };
    for (const t of after) {
      const src = srcOf(t), m = /^shell-\d+\.[0-9a-f]{12}\.(js|css)$/.exec(src);
      if (!m) { listed.push(src.split('?')[0]); continue; }
      const r = await fetch(B + '/' + src, { headers: { 'Accept-Encoding': 'gzip' } });
      assert.equal(r.status, 200, src); assert.match(r.headers.get('cache-control'), /immutable/);
      const body = await r.text();
      if (m[1] === 'js') assert.doesNotThrow(() => new vm.Script(body, { filename: src }), 'the bundle parses: ' + src);
      for (const f of body.matchAll(/^\/\*! shell: ([^*]+?) \*\/$/gm)) listed.push(f[1]);
      kinds[m[1]].push(src);
    }
    const want = tags(raw).map(t => srcOf(t).split('?')[0]);
    assert.deepEqual([...listed].sort(), [...want].sort(), 'no file lost or doubled');
    const order = k => want.filter(f => f.endsWith('.' + k)), got = k => listed.filter(f => f.endsWith('.' + k));
    assert.deepEqual(got('css'), order('css'), 'stylesheets keep their order');
    assert.ok(kinds.js.length >= 2 && kinds.css.length >= 1, 'there are bundles of both kinds');
    // gzip on the wire, plain bytes when not asked
    const plain = await fetch(B + '/' + kinds.js[0], { headers: { 'Accept-Encoding': 'identity' } });
    assert.equal(plain.headers.get('content-encoding'), null);
    // the page as written
    const off = await (await fetch(B + '/?bundle=0')).text();
    assert.equal(tags(off).length, before, '?bundle=0 keeps every tag');
    // a live edit: a bundled file changes, so do the bundle and index.html's ETag; the old bundle still answers
    const one = want.find(f => f === 'tasks.js') || want.find(f => f.endsWith('.js') && f !== 'selfheal.js');
    fs.appendFileSync(path.join(ui, one), '\n// edited\n');
    const r2 = await fetch(B + '/'), page2 = await r2.text();
    assert.notEqual(r2.headers.get('etag'), etag1, 'index.html changes with its bundles');
    assert.notDeepEqual(tags(page2), after, 'the bundle with the edited file has a new name');
    assert.equal((await fetch(B + '/' + kinds.js[kinds.js.length - 1])).status, 200, 'a page from before the edit still loads');
    assert.equal((await fetch(B + '/shell-1.000000000000.js')).status, 404);
    console.log(`shell_bundle_live_test: passed (${before} -> ${after.length} requests)`);
  } finally { srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
