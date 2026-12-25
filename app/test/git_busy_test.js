#!/usr/bin/env node
// Several parts of TribeCode use a project's git folder at the same time (a version, an undo, the status line), and so does the
// person's own editor. Whoever comes second waits a moment (run in server/gitutil.js). An "Undo" right after a change went in
// used to answer "fatal: Unable to create '…/.git/index.lock': File exists."
'use strict';
const assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { run } = require('../../server/gitutil.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-busy-')), at = (...p) => path.join(dir, ...p), lock = at('.git', 'index.lock'), git = (...a) => run('git', a, { cwd: dir });
const good = async (...a) => { const r = await git(...a); assert.equal(r.code, 0, `git ${a.join(' ')}: ${r.err}`); return r.out; };
(async () => {
  await good('init', '-q', '-b', 'main'); fs.writeFileSync(at('a.txt'), 'one\n');
  fs.writeFileSync(lock, ''); setTimeout(() => fs.rmSync(lock), 700); await good('add', '.');
  await good('-c', 'user.name=Ada', '-c', 'user.email=ada@tribe.test', 'commit', '-qm', 'One');

  const index = () => fs.statSync(at('.git', 'index')).mtimeMs, was = index(); fs.utimesSync(at('a.txt'), new Date(), new Date(Date.now() - 60000));
  assert.equal(await good('status', '--porcelain'), ''); assert.equal(index(), was, 'a git that only looks writes nothing, so it is in nobody\'s way');

  fs.writeFileSync(lock, ''); let r = await run('git', ['rm', '--cached', 'a.txt'], { cwd: dir, patience: 400 }); fs.rmSync(lock);
  assert.notEqual(r.code, 0); assert.match(r.err.split('\n')[0], /^Another program is busy/, 'a lock that stays: plain words first'); assert.match(r.err, /index\.lock/, 'and git\'s own after them');

  const t = Date.now(); r = await git('add', 'yarn.lock'); assert.match(r.err, /yarn\.lock/); assert(Date.now() - t < 2000, 'a file whose name ends in .lock is a file');
  fs.rmSync(dir, { recursive: true, force: true }); console.log('ok git_busy_test');
})().catch(e => { console.error(e); process.exit(1); });
