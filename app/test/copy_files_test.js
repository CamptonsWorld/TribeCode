// "Keep a copy on this computer" brings the real files (docs/TRIBE-AGENTS-SEAMLESS.md wave 2): server/tarlite.js reads
// what git archive writes and refuses unsafe paths; server/tribefolder.js saveFiles unpacks into the copy folder and
// keeps a file changed on this computer instead of overwriting it.
// Usage: node app/test/copy_files_test.js
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'copyfiles-'));
process.env.TRIBE_DESKTOP = path.join(tmp, 'Desktop');
const TL = require(path.join(ROOT, 'server', 'tarlite.js'));
const TF = require(path.join(ROOT, 'server', 'tribefolder.js'));
const { Store } = require(path.join(ROOT, 'server', 'store.js'));

// a small repo, archived the way server/versions.js does it
const repo = path.join(tmp, 'repo'); fs.mkdirSync(path.join(repo, 'src', 'deep', 'er'), { recursive: true });
const long = 'a'.repeat(120) + '.js';   // longer than tar's 100-character name field
fs.writeFileSync(path.join(repo, 'index.html'), '<h1>hi</h1>'); fs.writeFileSync(path.join(repo, 'src', 'game.js'), 'jump = 1');
fs.writeFileSync(path.join(repo, 'src', 'deep', 'er', long), 'long'); fs.mkdirSync(path.join(repo, '.tribe')); fs.writeFileSync(path.join(repo, '.tribe', 'secret.json'), '{}');
fs.symlinkSync('/etc/passwd', path.join(repo, 'link'));
const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: repo });
g('init', '-q'); g('add', '-A'); g('commit', '-qm', 'one');
const tarOf = () => execFileSync('git', ['archive', '--format=tar', 'HEAD', '--', '.', ':(exclude).tribe'], { cwd: repo, maxBuffer: 1 << 26 });

let n = 0; const t = (name, fn) => { fn(); n++; };
t('tarlite reads git archive: files, long names; no links, no .tribe', () => {
  const e = TL.entries(tarOf()), paths = e.map(x => x.path).sort();
  assert.deepEqual(paths, ['index.html', `src/deep/er/${long}`, 'src/game.js']);
  assert.equal(e.find(x => x.path === 'src/game.js').data.toString(), 'jump = 1');
});
t('unsafe paths never come out', () => {
  for (const bad of ['../x', '/etc/x', 'a/../../x', 'C:/x', '']) assert.equal(TL.safePath(bad), null, bad);
  assert.equal(TL.safePath('./a//b'), 'a/b');
});
t('size limit', () => { assert.throws(() => TL.entries(tarOf(), { maxBytes: 5 }), /too big/); });

t('saveFiles: real files into the copy folder; changes made here are kept', () => {
  const data = path.join(tmp, 'data'); fs.mkdirSync(data);
  const tf = TF({ P: { all: () => [] }, baseStore: new Store(data), tribe: { name: 'Friends' }, folderHome: { display: p => p }, dataDir: data });
  assert.throws(() => tf.saveFiles('http://tribe', 'Game', tarOf()), /folder on this computer first/);
  const dir = tf.saveCopy({ format: 'tribecode-tribe', tribe: { name: 'Friends' }, projects: [{ id: 'p', name: 'Game' }] }, 'http://tribe');
  let r = tf.saveFiles('http://tribe', 'Game', tarOf());
  assert.equal(r.written, 3); assert.deepEqual(r.kept, []);
  const game = path.join(dir, 'Game', 'src', 'game.js');
  assert.equal(fs.readFileSync(game, 'utf8'), 'jump = 1'); assert.ok(!fs.existsSync(path.join(dir, 'Game', 'link')), 'no links');
  // a change here, and a new version there
  fs.writeFileSync(game, 'jump = 3 (mine)'); fs.writeFileSync(path.join(repo, 'src', 'game.js'), 'jump = 2'); fs.writeFileSync(path.join(repo, 'index.html'), '<h1>hello</h1>'); g('commit', '-qam', 'two');
  r = tf.saveFiles('http://tribe', 'Game', tarOf());
  assert.deepEqual(r.kept, ['src/game.js'], 'my change is kept'); assert.equal(fs.readFileSync(game, 'utf8'), 'jump = 3 (mine)');
  assert.equal(fs.readFileSync(path.join(dir, 'Game', 'index.html'), 'utf8'), '<h1>hello</h1>', 'what I did not touch gets the new version');
  // put mine back to theirs: the next copy updates it again
  fs.writeFileSync(game, 'jump = 2'); r = tf.saveFiles('http://tribe', 'Game', tarOf()); assert.deepEqual(r.kept, []); assert.ok(r.same >= 2);
});

console.log(`copy_files_test: ${n} passed`);
