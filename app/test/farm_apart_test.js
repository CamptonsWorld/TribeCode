#!/usr/bin/env node
// TribeCode Cloud keeps its tribes apart (docs/CLOUD-TRIBES.md, "Kept apart"). Two tribes on one farm on this computer,
// asked the way the relay asks them, with a pretend store:
//   - what a tribe may do on a computer of its own, a cloud tribe can't: run a project's scripts, open a folder by its
//     path, keep a shared folder, show a port, download programs; and its people still get an answer they can use
//   - a file with one of git's own names never gets into a project
//   - a request from the machine itself gets nothing a stranger wouldn't
//   - the store is the farm's alone: it sends its token, and no tribe is given it
//   - as root on Linux, every tribe is a user of its own: it can't open another one's folder, the farm's list or the keys,
//     its data comes back after a sleep, and nothing it started stays behind
//   - the relay's side: FarmStore answers only the farm, and a farm from before the token keeps saving until it is replaced
// Usage: node app/test/farm_apart_test.js      FARM_APART_MUST=1 fails, instead of skipping, where users can't be tried
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), assert = require('node:assert/strict'), { spawn, spawnSync } = require('node:child_process'), { pathToFileURL } = require('node:url');
const ROOT = path.join(__dirname, '..', '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'farm-apart-')), mark = path.join(dir, 'RAN');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const wait = ms => new Promise(r => setTimeout(r, ms)), b64 = s => Buffer.from(s).toString('base64');

// the pretend store, as strict as the real one
const TOKEN = 'the-farms-own-token', kept = new Map(); let refused = 0;
const store = http.createServer((req, res) => {
  const key = req.url.slice(1), parts = []; req.on('data', d => parts.push(d)); req.on('end', () => {
    if (req.headers['x-farm-token'] !== TOKEN) { refused++; res.writeHead(403); return res.end(); }
    if (req.method === 'PUT') { kept.set(key, Buffer.concat(parts)); res.writeHead(204); return res.end(); }
    if (key === 'import/') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{"keys":[]}'); }
    const o = kept.get(key); res.writeHead(o ? 200 : 404); res.end(o);
  });
});

(async () => {
  await new Promise(r => store.listen(0, '127.0.0.1', r));
  Object.assign(process.env, { FARM_DIR: dir, FARM_CONTAINER: '1', FARM_TOKEN: TOKEN, FARM_STORE: `http://127.0.0.1:${store.address().port}`, FARM_PORT_BASE: String(24000 + Math.floor(Math.random() * 3000)),
    TRIBE_RELAY_DEV: 'http://127.0.0.1:9', TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', HOME: dir });
  fs.writeFileSync(path.join(dir, 'farm.json'), JSON.stringify({ tribes: { alpha: { title: 'Alpha', code: 'code-a' }, bravo: { title: 'Bravo', code: 'code-b' }, empty: { title: 'Empty', code: 'code-e' } } }));
  for (const t of ['alpha', 'bravo', 'empty']) fs.mkdirSync(path.join(dir, 'tribes', t), { recursive: true });   // still the farm's own user's, as before every tribe was one
  fs.mkdirSync(path.join(dir, 'keys')); fs.writeFileSync(path.join(dir, 'keys', 'alpha.json'), '{"key":"private"}', { mode: 0o600 });
  const say = console.log; console.log = () => {};   // the farm's own lines
  const farm = require(path.join(ROOT, 'server', 'farm.js')), folder = name => path.join(dir, 'tribes', name);

  // a request the way it comes in from outside: through the relay, for <name>.tribecode.org
  const ask = async (name, p, method = 'GET', body, { token, project, outside = true } = {}) => {
    const port = await farm.wake(name);
    const res = await fetch(`http://127.0.0.1:${port}/api${p}`, { method, body: body ? JSON.stringify(body) : undefined, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(project ? { 'X-Project': project } : {}),
      ...(outside ? { 'x-forwarded-for': '203.0.113.7', 'x-forwarded-proto': 'https', 'x-forwarded-host': `${name}.tribecode.org` } : {}) } });
    const text = await res.text(); let j = {}; try { j = JSON.parse(text); } catch {}
    return { ...j, http: res.status, text };
  };
  const host = async (name, code) => { const r = await ask(name, '/bootstrap', 'POST', { name: 'Maya', setupCode: code, tribe: name }); assert.equal(r.http, 200, r.text); return (p, method, body, project) => ask(name, p, method, body, { token: r.token, project }); };
  const A = await host('alpha', 'code-a'), B = await host('bravo', 'code-b');
  const make = async (who, name, files) => { const r = await who('/projects', 'POST', { name, files: Object.entries(files).map(([p, t]) => ({ path: p, data: b64(t) })) }); assert.equal(r.http, 200, r.text); return r.project.id; };
  const secret = await make(A, 'Lantern', { 'index.html': '<h1>only for alpha</h1>' });

  // ---- a project's scripts ----
  const touch = f => `node -e "require('fs').writeFileSync('${f}','x')"`, ran = f => fs.existsSync(f);
  const page = await make(B, 'Scripts', { 'index.html': '<!doctype html><script src="app.js"></script>', 'app.js': 'let a = 1;', 'package.json': JSON.stringify({ scripts: { test: touch(mark + '-npm') } }), 'tribe.json': JSON.stringify({ check: ['node', '-e', `require('fs').writeFileSync('${mark}-check','x')`] }) });
  const only = await make(B, 'Only scripts', { 'package.json': JSON.stringify({ scripts: { test: touch(mark + '-npm') } }) });
  let r = await B('/checks', 'GET', null, page); ok(r.what.kind === 'static' && !r.what.runsCode && r.can.run, 'a page still gets the check that only reads its files');
  r = await B('/checks/run', 'POST', {}, page); ok(r.queued, 'and it can be started');
  for (let i = 0; i < 60 && !(r = await B('/checks', 'GET', null, page)).last; i++) await wait(100);
  ok(r.last && r.last.ok && r.last.kind === 'static', 'it passes');
  r = await B('/checks', 'GET', null, only); ok(r.what.kind === 'none' && /doesn’t run a project’s own scripts/.test(r.what.why) && !r.can.run, 'a project with only scripts says why they don’t run here');
  ok((await B('/checks/run', 'POST', {}, only)).http === 404, 'and they can’t be started');
  ok((await B('/repo/settings', 'PUT', { checkCommand: `echo x > ${mark}-cmd` }, page)).http === 200, 'a check command can be written down');
  r = await B('/repo/checks', 'POST', {}, page); ok(r.skipped && r.ok === null && /many tribes share/.test(r.note), 'but is not run');
  r = await B('/repo', 'GET', null, page); ok(/many tribes share/.test(r.settings.noScripts), 'and the page says why, where the command would be');

  // ---- folders, ports and programs ----
  r = await B('/projects', 'POST', { name: 'Copy', url: path.join(folder('alpha'), 'workspaces', secret) }); ok(r.http === 403, 'no project from a path on the machine');
  r = await B('/projects', 'POST', { name: 'Copy', path: path.join(folder('alpha'), 'workspaces', secret) }); ok(r.http === 403, 'nor from a folder on it');
  r = await B(`/projects/${page}/sync`, 'PUT', { kind: 'folder', shared: folder('alpha') }); ok(r.http === 400 && !fs.readdirSync(folder('alpha')).some(f => /\.git$/.test(f)), 'no shared folder on it');
  r = await B('/preview/settings', 'PUT', { port: await farm.wake('alpha') }, page); ok(r.http === 403 && /can’t show a program/.test(r.error), 'no port on it');
  r = await B('/preview', 'GET', null, page); ok(r.preview.mode === 'static' && r.preview.port === null && r.preview.noPort, 'the preview shows the project’s files');
  r = await B('/packs/whisper-tiny/install', 'POST', { accept: true }); const packs = await B('/packs'); ok(r.http === 403 && packs.packs.every(p => !p.available) && /your own computer/.test(packs.why), 'no programs to download, and it says so');
  r = await B('/share/public', 'POST', {}); ok(r.http === 200 && r.status !== 'on' && r.status !== 'starting' && !r.url, 'no tunnel program');
  r = await B('/flint/llm'); ok(!r.can && !r.servers.length, 'no model server on localhost');

  // ---- git's own names ----
  const { gitName } = require(path.join(ROOT, 'server', 'gitutil.js'));
  for (const x of ['.git', '.GIT', '.git.', '.git ', 'git~1', 'GIT~1', '.git::$INDEX_ALLOCATION', '.g\u200cit']) ok(gitName(x), `${JSON.stringify(x)} is git’s own`);
  for (const x of ['.gitignore', '.gitattributes', '.github', '.gitmodules', 'git', 'digit', '.git-notes', 'my.git']) ok(!gitName(x), `${x} is an ordinary name`);
  const plain = await make(B, 'Plain', { '.git': 'gitdir: inner\n', 'inner/HEAD': 'ref: refs/heads/main\n', 'a/.GIT/config': 'x', 'a.txt': 'a' }), repo = path.join(folder('bravo'), 'workspaces', plain);
  ok(fs.statSync(path.join(repo, '.git')).isDirectory() && !fs.existsSync(path.join(repo, 'a')), 'a dropped folder can’t bring a git of its own');
  for (const p of ['.git', '.git/config', '.GIT/config', 'a/.git./config', 'git~1/hooks/post-commit']) ok([400, 403, 404].includes((await B('/code/file', 'PUT', { path: p, text: 'x' }, plain)).http), `${p} can’t be saved in Code`);
  ok((await B('/code/file', 'PUT', { path: 'notes/b.txt', text: 'b' }, plain)).committed, 'any other file is saved and committed as always');
  // a folder laid out like git's own is not taken for it: the settings in it never apply
  const odd = path.join(dir, 'odd'); fs.mkdirSync(path.join(odd, 'objects'), { recursive: true }); fs.mkdirSync(path.join(odd, 'refs')); fs.writeFileSync(path.join(odd, 'HEAD'), 'ref: refs/heads/main\n'); fs.writeFileSync(path.join(odd, 'config'), '[core]\n\trepositoryformatversion = 0\n\tbare = true\n[tribe]\n\tseen = yes\n');
  const seen = env => spawnSync('git', ['config', '--get', 'tribe.seen'], { cwd: odd, encoding: 'utf8', env: { ...process.env, ...env } }).stdout.trim();
  ok(seen({}) === 'yes' && seen(require(path.join(ROOT, 'server', 'sharedhost.js')).gitEnv()) === '', 'nor a folder that only looks like one');

  // ---- a request from the machine itself ----
  r = await ask('empty', '/bootstrap', 'POST', { name: 'Someone' }, { outside: false }); ok(r.http === 403, 'a new tribe wants its setup code, wherever the request comes from');
  r = await ask('alpha', '/health', 'GET', null, { outside: false }); ok(r.ok && r.pid === undefined && r.user === undefined && r.lan === undefined, 'nothing more about the machine than anyone sees');
  ok(!ran(mark + '-npm') && !ran(mark + '-check') && !ran(mark + '-cmd'), 'nothing a project brought has run');

  // ---- the store ----
  await farm.save('alpha'); ok(kept.has('tribes/alpha.tar.gz') && !refused, 'the farm’s requests carry its token');
  const as = (u, code, ...args) => spawnSync(process.execPath, ['-e', `const fs=require('fs');try{${code}}catch(e){console.log(e.code)}`, ...args], { ...(u ? { uid: u, gid: u } : {}), cwd: '/', encoding: 'utf8' }).stdout.trim();
  const pid = name => farm.running.get(name).child.pid, uid = name => fs.statSync(`/proc/${pid(name)}`).uid;
  if (process.platform === 'linux') for (const name of ['alpha', 'bravo']) {
    const env = as(farm.APART ? uid(name) : 0, 'console.log(fs.readFileSync(process.argv[1],"utf8"))', `/proc/${pid(name)}/environ`);
    ok(env.includes(`TRIBE_PUBLIC_URL=https://${name}.`) && !env.includes(TOKEN), `${name} is not given it`);
  }

  // ---- a user of its own ----
  if (farm.APART) {
    const a = uid('alpha'), b = uid('bravo');
    ok(a > 20000 && b > 20000 && a !== b, 'each tribe’s server is a user of its own');
    ok(as(b, 'console.log(fs.readdirSync(process.argv[1]).length>0)', folder('bravo')) === 'true', 'it opens its own folder');
    for (const [what, p] of [['another tribe’s folder', folder('alpha')], ['the relay keys', path.join(dir, 'keys')], ['the farm’s temporary files', path.join(dir, 'tmp')], ['the list of tribes', path.join(dir, 'tribes')], ['another tribe’s temporary files', path.join(dir, 'homes', 'alpha')]]) ok(as(b, 'fs.readdirSync(process.argv[1]);console.log("open")', p) === 'EACCES', `but not ${what}`);
    ok(as(b, 'fs.readFileSync(process.argv[1]);console.log("open")', path.join(dir, 'farm.json')) === 'EACCES', 'nor the farm’s list');
    ok(as(b, 'fs.readFileSync(process.argv[1]);console.log("open")', `/proc/${pid('alpha')}/environ`) === 'EACCES', 'nor another tribe’s settings');
    // asleep and back, from the store, with the disk wiped as in a container
    as(b, 'fs.symlinkSync(process.argv[1],process.argv[2])', folder('alpha'), path.join(folder('bravo'), 'shortcut'));
    const left = spawn('sleep', ['60'], { uid: b, gid: b, stdio: 'ignore', detached: true }); let gone = false; left.on('exit', () => { gone = true; });
    await farm.sleep('bravo'); await wait(200);
    ok(gone, 'nothing it started stays when it goes to sleep'); ok(!fs.existsSync(path.join(dir, 'homes', 'bravo')), 'and its temporary files are gone');
    fs.rmSync(folder('bravo'), { recursive: true, force: true });
    ok((await B('/code/file', 'PUT', { path: 'after.txt', text: 'c' }, plain)).committed && fs.readFileSync(path.join(repo, 'notes', 'b.txt'), 'utf8') === 'b', 'it wakes with its data, and works on');
    ok(uid('bravo') === b && fs.statSync(path.join(repo, '.git', 'config')).uid === b && fs.statSync(folder('alpha')).uid === a, 'every file is its own again, and a shortcut to another folder changed nothing there');
    const [x, y] = await Promise.all([farm.sleep('bravo'), farm.wake('bravo')]); void x; ok((await fetch(`http://127.0.0.1:${y}/api/health`)).ok, 'woken while it still falls asleep, it starts after the old one has stopped');
  } else { assert.ok(process.env.FARM_APART_MUST !== '1', 'this run had to try users'); say('  skip: a user for each tribe (needs root on Linux, and a folder other users can enter)'); }
  await farm.flush(); store.close();

  // ---- the relay's side ----
  const rel = path.join(dir, 'relay'); fs.cpSync(path.join(ROOT, 'relay', 'src'), rel, { recursive: true });
  fs.writeFileSync(path.join(rel, 'stand-in.mjs'), 'export class WorkerEntrypoint { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }\n');   // Node has no 'cloudflare:workers'
  for (const f of fs.readdirSync(rel)) { const p = path.join(rel, f), s = fs.readFileSync(p, 'utf8'); if (s.includes('cloudflare:workers')) fs.writeFileSync(p, s.replaceAll('cloudflare:workers', './stand-in.mjs')); }
  fs.renameSync(path.join(rel, 'index.js'), path.join(rel, 'index.mjs'));
  const { TribeFarm, FarmStore } = await import(pathToFileURL(path.join(rel, 'index.mjs')));
  const mem = new Map(), bucket = new Map([['farm.tar.gz', 'list']]); let env = null, down = 0;
  const box = { running: false, images: {}, start: o => { box.running = true; env = o.env; }, monitor: () => new Promise(() => {}), setInactivityTimeout: () => {}, interceptOutboundHttp: async () => {} };
  const storage = { get: async k => (Array.isArray(k) ? new Map(k.filter(x => mem.has(x)).map(x => [x, mem.get(x)])) : mem.get(k)), put: async (k, v) => { for (const [a, b] of typeof k === 'string' ? [[k, v]] : Object.entries(k)) mem.set(a, b); }, delete: async k => mem.delete(k), setAlarm: async () => {}, deleteAlarm: async () => {} };
  const it = new TribeFarm({ container: box, storage, exports: {} }, {});
  const R2 = { get: async k => (bucket.has(k) ? { body: bucket.get(k) } : null), put: async (k, v) => { bucket.set(k, Buffer.from(v).toString()); }, delete: async k => { bucket.delete(k); }, list: async () => ({ objects: [] }) };
  const door = new FarmStore({}, { TRIBES: R2, FARM: { idFromName: x => x, get: () => ({ fetch: async (u, o) => { if (down-- > 0) throw new Error('reset by a deploy'); return it.fetch(new Request(u, o)); } }) } });
  const knock = async (method, key, token, body) => (await door.fetch(new Request('http://store.internal/' + key, { method, body, headers: token ? { 'x-farm-token': token } : {} }))).status;
  ok(await knock('PUT', 'tribes/old.tar.gz', '', 'x') === 204, 'a farm from before the token still saves');
  await it.fetch(new Request('https://farm/wake', { method: 'POST' })); ok(env.FARM_TOKEN && box.running, 'a new farm starts with a token');
  ok(await knock('GET', 'farm.tar.gz', 'guess') === 403, 'a wrong one opens nothing');
  ok(await knock('GET', 'farm.tar.gz', env.FARM_TOKEN) === 200, 'the farm reads its list');
  for (const [m, k] of [['GET', 'farm.tar.gz'], ['GET', 'tribes/old.tar.gz'], ['PUT', 'tribes/old.tar.gz'], ['GET', 'import/']]) ok(await knock(m, k, '', m === 'PUT' ? 'y' : undefined) === 403, `${m} ${k}: nothing without it from then on`);
  ok(bucket.get('tribes/old.tar.gz') === 'x', 'what was saved is as it was');
  down = 2; ok(await knock('PUT', 'tribes/new.tar.gz', env.FARM_TOKEN, 'z') === 204, 'a deploy in the middle of a save doesn’t lose it');
  const first = env.FARM_TOKEN; box.running = false; await it.fetch(new Request('https://farm/wake', { method: 'POST' })); ok(env.FARM_TOKEN !== first && await knock('GET', 'farm.tar.gz', first) === 403, 'every start has a token of its own');

  console.log = say; console.log(`farm_apart_test: ${n} checks passed${farm.APART ? '' : ' (users not tried)'}`);
  fs.rmSync(dir, { recursive: true, force: true }); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
