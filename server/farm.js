#!/usr/bin/env node
// TribeCode Cloud: one always-on server that hosts everyone's tribes (docs/ONE-LINK-TRIBE.md "Always on").
//
// Nobody's own computer has to be on. Someone opens https://start.tribecode.org, names a tribe, and lands in it signed
// in as its host; friends join at https://<name>.tribecode.org (tribecode.org/t/<name> forwards there).
//
// How: the farm holds one relay link per tribe (server/relaylink.js; an idle link costs almost nothing, the relay
// hibernates). The tribe's own server (server/index.js, one process per tribe, its own folder) starts only when a request
// or a live socket arrives, and stops after FARM_IDLE_MIN quiet minutes, so a few dozen run at a time while thousands
// exist. At most FARM_MAX_AWAKE run at once; when that is reached the quietest one makes room: first a tribe nobody has
// open, then one that is only open in tabs where nobody has done anything for FARM_QUIET_MS.
//
// Kept apart (docs/CLOUD-TRIBES.md): a tribe never runs a project's own scripts here (server/sharedhost.js), each tribe's
// server is a user of its own that can open only its own folder, and only the farm itself has the key to the store.
//
// Run: node server/farm.js            (Docker: deploy/vps.sh farm)
// Settings: FARM_DIR (/data), FARM_START_NAME (start), FARM_IDLE_MIN (20), FARM_MAX_AWAKE (60), FARM_MAX_TRIBES (5000),
// FARM_QUIET_MS (10 minutes), FARM_PORT_BASE (6000), FARM_CREATE_PER_HOUR (5, per address), FARM_APART (on: a user per tribe, when
// the farm runs as root), TRIBE_RELAY / TRIBE_RELAY_DEV as for relaylink.
'use strict';
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), crypto = require('node:crypto'), { spawn, spawnSync } = require('node:child_process');
const relayLink = require('./relaylink');
const { FROM } = require('./playshelf');
const sharedHost = require('./sharedhost');

const DIR = path.resolve(process.env.FARM_DIR || '/data');
const START = (process.env.FARM_START_NAME || 'start').toLowerCase();
const IDLE_MS = Number(process.env.FARM_IDLE_MS) || (Number(process.env.FARM_IDLE_MIN) || 20) * 60_000;
const MAX_AWAKE = Number(process.env.FARM_MAX_AWAKE) || 60;
const QUIET_MS = Number(process.env.FARM_QUIET_MS) || 10 * 60_000;
// Many small servers share one machine: a smaller heap for each, which node collects sooner (docs/CLOUD-TRIBES.md, Size).
const LEAN = ['--max-semi-space-size=2', '--optimize-for-size', '--max-old-space-size=384'];
const MAX_TRIBES = Number(process.env.FARM_MAX_TRIBES) || 5000;
const PORT_BASE = Number(process.env.FARM_PORT_BASE) || 6000;
const PER_HOUR = Number(process.env.FARM_CREATE_PER_HOUR) || 5;
const ROOT_DOMAIN = process.env.TRIBE_RELAY || 'tribecode.org';
const NAME = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
const RESERVED = new Set(['www', 'api', 'relay', 'app', 'admin', 'mail', 'status', 'docs', 'help', 'about', 'tribecode', 'flint', 'auth', 'start', 'new', 'j', 't', 's', 'm', START]);
const SERVER = path.join(__dirname, 'index.js');
const log = m => console.log(new Date().toISOString().slice(11, 19), m);
// In a Cloudflare Container (docs/CLOUD-TRIBES.md): the relay starts this farm on demand and stops it when every tribe is
// quiet, and the disk is wiped then, so tribe folders live in the store between runs.
const CONTAINER = process.env.FARM_CONTAINER === '1';
const TOKEN = (CONTAINER && process.env.FARM_TOKEN) || ''; delete process.env.FARM_TOKEN;   // proves that a request comes from the farm itself, so the tribes started here never get it
const STORE = String(process.env.FARM_STORE || (CONTAINER ? 'http://store.internal' : '')).replace(/\/+$/, '');
const SAVE_MS = Number(process.env.FARM_SAVE_MS) || 5 * 60_000;

fs.mkdirSync(path.join(DIR, 'tribes'), { recursive: true }); fs.mkdirSync(path.join(DIR, 'keys'), { recursive: true }); fs.mkdirSync(path.join(DIR, 'tmp'), { recursive: true });
const REG = path.join(DIR, 'farm.json');
const loadReg = () => { try { return JSON.parse(fs.readFileSync(REG, 'utf8')); } catch { return { tribes: {} }; } };
let reg = loadReg();
const saveReg = () => { fs.writeFileSync(REG + '.tmp', JSON.stringify(reg, null, 2), { mode: 0o600 }); fs.renameSync(REG + '.tmp', REG); };
const keyStore = name => { const f = path.join(DIR, 'keys', name + '.json'); return { readJSON: () => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }, writeJSON: (_, v) => fs.writeFileSync(f, JSON.stringify(v), { mode: 0o600 }) }; };

// ---------- every tribe is a user of its own ----------
// Its server runs as that user, so whatever happens inside one tribe it can't open another tribe's folder, the farm's
// list or the relay keys. The number stays with the tribe (farm.json). It needs root and a system that allows it, which
// is tried once at the start; without it (a farm on a PC, a test) tribes share the farm's own user, as before.
const GITCONFIG = path.join(DIR, 'gitconfig');   // the name on commits nobody signed (the Dockerfile gives it to the farm's own user only)
fs.writeFileSync(GITCONFIG, '[user]\n\tname = TribeCode\n\temail = tribe@localhost\n');
const HOMES = path.join(DIR, 'homes');   // one per tribe: HOME and temporary files, cleared when it goes to sleep
const FIRST_UID = 20001;
const homeOf = name => path.join(HOMES, name);
const loose = new Map();     // a tribe that isn't in farm.json (tests)
function uidOf(name) {
  const t = reg.tribes[name] || loose.get(name) || loose.set(name, {}).get(name);
  if (!t.uid) { t.uid = reg.uid = Math.max(reg.uid || 0, FIRST_UID - 1) + 1; if (reg.tribes[name]) saveReg(); }
  return t.uid;
}
const run = (cmd, args, opts = {}) => new Promise(done => { const p = spawn(cmd, args, { stdio: 'ignore', ...opts }); p.on('error', () => done(-1)); p.on('exit', c => done(c)); });
const lock = () => { for (const [d, mode] of [[DIR, 0o711], [path.join(DIR, 'tribes'), 0o711], [HOMES, 0o711], [path.join(DIR, 'keys'), 0o700], [path.join(DIR, 'tmp'), 0o700]]) { fs.mkdirSync(d, { recursive: true }); fs.chmodSync(d, mode); } try { fs.chmodSync(REG, 0o600); } catch {} };
// The try: a user like a tribe's can start node, read the app, use git and its own folder, and can't open the keys; and the
// farm can read what such a user keeps to itself (it saves the folder) and stop what it started.
const TRY = `const fs=require('fs'),{execFileSync}=require('child_process');fs.readFileSync(process.argv[1]);fs.writeFileSync('kept','yes',{mode:0o600});execFileSync('git',['init','-q','r']);
for(const d of process.argv.slice(2)){let open=true;try{fs.readdirSync(d)}catch{open=false}if(open)throw new Error('folders stay open')}`;
const APART = (() => {
  if (process.env.FARM_APART === '0' || process.platform !== 'linux' || !process.getuid || process.getuid() !== 0) return false;
  const uid = FIRST_UID - 1, dir = homeOf('_try'), as = { uid, gid: uid, cwd: dir, env: { ...process.env, ...sharedHost.gitEnv(), HOME: dir, TMPDIR: dir }, timeout: 60_000, encoding: 'utf8' };
  try {
    lock(); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); fs.chownSync(dir, uid, uid);
    const r = spawnSync(process.execPath, ['-e', TRY, SERVER, path.join(DIR, 'keys'), path.join(DIR, 'tmp')], as);
    if (r.status !== 0) throw r.error || new Error((String(r.stderr || '').match(/^\w*Error: .*$/m) || ['exit ' + r.status])[0]);
    fs.readFileSync(path.join(dir, 'kept'));
    const pid = parseInt(spawnSync('sh', ['-c', 'sleep 60 >/dev/null 2>&1 & echo $!'], as).stdout, 10);
    if (!(pid > 1)) throw new Error('no program to stop');
    process.kill(pid, 'SIGKILL');
    return true;
  } catch (e) { log(`farm: tribes share one user here (${String(e.message).slice(0, 200)})`); return false; }
  finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }
})();
// Give a tribe its folder. chown -h changes a shortcut (symlink) itself, never what it points at.
async function own(name, all) {
  const uid = uidOf(name), dir = path.join(DIR, 'tribes', name), home = homeOf(name);
  fs.mkdirSync(dir, { recursive: true });
  if (all || fs.statSync(dir).uid !== uid) { const c = await run('chown', ['-hR', `${uid}:${uid}`, dir]); if (c !== 0) throw new Error('its folder could not be opened'); }
  fs.chmodSync(dir, 0o700);
  fs.rmSync(home, { recursive: true, force: true }); fs.mkdirSync(path.join(home, 'tmp'), { recursive: true });
  for (const d of [home, path.join(home, 'tmp')]) { fs.chownSync(d, uid, uid); fs.chmodSync(d, 0o700); }
  return uid;
}
// After its server has stopped: nothing it started stays behind, and its temporary files go.
async function leave(name, uid) {
  if (uid >= FIRST_UID) await run('sh', ['-c', 'kill -9 -1'], { uid, gid: uid });   // as that user: every program it may stop, so only its own
  try { fs.rmSync(homeOf(name), { recursive: true, force: true }); } catch {}
}

// ---------- tribes: asleep until needed ----------
const running = new Map();   // name -> { child, port, ready: Promise<port> }
const leaving = new Map();   // name -> its server that is still stopping: a new one waits, so two never share the folder
const links = new Map();     // name -> relay link
const usedPorts = new Set();
// fetch() refuses the spec's "bad ports" (6000 is X11), so a tribe on one of them never answered its health check: the
// first tribe of every farm got 6000 and "took too long to wake up". Skip them.
const BAD_PORTS = new Set([6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080]);
const freePort = () => { for (let p = PORT_BASE; p < PORT_BASE + 20000; p++) if (!usedPorts.has(p) && !BAD_PORTS.has(p)) { usedPorts.add(p); return p; } throw new Error('no free port'); };
const wait = ms => new Promise(r => setTimeout(r, ms));
// A session tribe moved in from someone's PC (docs/CLOUD-TRIBES.md) keeps the settings scripts/session-link.js gave it.
const SESSION_ENV = { TRIBE_TEST_TRIBE: '1', TRIBE_SESSION_MD: '1', TRIBE_TEST_LIVE: '0' };

// Who sleeps when the farm is full: a tribe with no tab open for a minute, else one whose open tabs have been still for
// QUIET_MS. Its people keep the app from their device copy, and the next thing they do wakes it again.
function quietest() {
  const all = [...running.keys()].map(n => ({ n, l: links.get(n) }));
  const most = (of, over) => all.map(x => ({ n: x.n, ms: x.l ? of(x.l) : Infinity })).filter(x => x.ms > over).sort((a, b) => b.ms - a.ms)[0];
  return most(l => l.idleFor(), 60_000) || most(l => l.quietFor(), QUIET_MS) || null;
}
function wake(name, tab = false) {
  const r = running.get(name); if (r) return r.ready;
  if (running.size >= MAX_AWAKE) {   // make room, but never for a tab that only reconnects: a person's request does that
    const quiet = tab ? null : quietest();
    if (!quiet) return Promise.reject(new Error('TribeCode Cloud is full right now. Try again in a minute.'));
    sleep(quiet.n);
  }
  const port = freePort(), dir = path.join(DIR, 'tribes', name);
  const entry = { child: null, port, ready: null, stopped: false, savedAt: Date.now() };
  running.set(name, entry);
  entry.ready = (async () => {
    await leaving.get(name);
    const fresh = STORE && !fs.existsSync(dir) && await restore(`tribes/${name}.tar.gz`, path.join(DIR, 'tribes'));   // asleep in the cloud: its folder is in the store
    if (entry.stopped) throw new Error('this tribe went back to sleep');
    const uid = entry.uid = APART ? await own(name, fresh) : 0;
    if (entry.stopped) throw new Error('this tribe went back to sleep');
    const child = entry.child = spawn(process.execPath, [...LEAN, SERVER, '--port', String(port), '--dir', dir], {
      env: { ...process.env, TRIBE_HOST: '127.0.0.1', TRIBE_CLOUD: '1', TRIBE_RELAY: 'off', TRIBE_RELAY_NAME: '', TRIBE_RELAY_KEY: '', TRIBE_KEEP_AWAKE_HOURS: '0',
        TRIBE_PUBLIC_URL: `https://${name}.${ROOT_DOMAIN}`, TRIBE_SETUP_CODE: reg.tribes[name] && reg.tribes[name].code || crypto.randomBytes(9).toString('base64url'), TRIBE_FARM: '1',
        ...(reg.tribes[name] && reg.tribes[name].session ? SESSION_ENV : {}),
        ...sharedHost.gitEnv(), GIT_CONFIG_GLOBAL: GITCONFIG, ...(uid ? { HOME: homeOf(name), TMPDIR: path.join(homeOf(name), 'tmp') } : {}) },
      ...(uid ? { uid, gid: uid } : {}), stdio: ['ignore', 'pipe', 'pipe'] });
    let errTail = '', outTail = ''; child.stderr.on('data', d => { errTail = (errTail + d).slice(-2000); }); child.stdout.on('data', d => { outTail = (outTail + d).slice(-2000); });
    const t0 = Date.now(); entry.took = () => ((Date.now() - t0) / 1000).toFixed(1) + ' s';
    entry.tail = () => (errTail + '\n' + outTail).split('\n').filter(Boolean).slice(-6).join(' | ');
    child.on('exit', code => { if (running.get(name) === entry) running.delete(name); usedPorts.delete(port); if (code && code !== 143 && code !== null) log(`${name}: stopped (${code}) ${errTail.split('\n').slice(-3).join(' | ')}`); });
    for (let i = 0; i < 900; i++) {   // up to 90 s: a small cloud CPU starts a tribe far slower than a PC
      if (child.exitCode !== null) throw new Error('this tribe could not start');
      try { const res = await fetch(`http://127.0.0.1:${port}/api/health`); if (res.ok) return port; entry.lastErr = 'health ' + res.status; }
      catch (e) { entry.lastErr = String((e && e.cause && (e.cause.code || e.cause.message)) || (e && e.message) || e); }
      await wait(100);
    }
    throw new Error('this tribe is taking too long to wake up (last check: ' + (entry.lastErr || 'none') + '; ' + entry.tail() + ')');
  })();
  entry.ready.then(() => log(`${name}: awake on ${port} in ${entry.took()} (${running.size} awake)`), e => {
    try { entry.child && entry.child.kill(); } catch {}
    if (running.get(name) === entry) running.delete(name);
    if (!entry.child) usedPorts.delete(port);
    log(`${name}: ${e.message}`);
  });
  return entry.ready;
}
// Resolves once the tribe's server has stopped and (in the cloud) its folder is saved.
function sleep(name) {
  const r = running.get(name); if (!r) return Promise.resolve();
  running.delete(name); r.stopped = true;
  const child = r.child;
  const gone = child && child.exitCode === null && child.signalCode === null ? new Promise(res => child.once('exit', res)) : Promise.resolve();
  try { child && child.kill('SIGTERM'); } catch {}
  setTimeout(() => { try { child && child.kill('SIGKILL'); } catch {} }, 10_000).unref();
  log(`${name}: asleep (${running.size} awake)`);
  const left = Promise.all([gone, leaving.get(name)]).then(() => (r.uid ? leave(name, r.uid) : null)).finally(() => { if (leaving.get(name) === left) leaving.delete(name); });
  leaving.set(name, left);
  return left.then(() => (STORE && child ? save(name) : null));
}

// ---------- the store: tribe folders kept as archives while the farm sleeps (docs/CLOUD-TRIBES.md) ----------
// FARM_STORE is an HTTP address that answers GET and PUT for keys like tribes/<name>.tar.gz. In a Cloudflare Container
// it is http://store.internal, which the relay hands to R2. Empty (the default): folders stay on this disk, as on a VPS.
// Only the farm has its key (x-farm-token): the relay refuses the store to anything else that runs on this machine.
const storeFetch = (key, init = {}) => fetch(`${STORE}/${key}`, { ...init, headers: { ...(init.headers || {}), ...(TOKEN ? { 'x-farm-token': TOKEN } : {}) } });
function tar(args) { return new Promise((resolve, reject) => { const p = spawn('tar', args, { stdio: ['ignore', 'ignore', 'pipe'] }); let err = ''; p.stderr.on('data', d => { err += d; }); p.on('error', reject); p.on('exit', c => (c === 0 ? resolve() : reject(new Error('tar: ' + (err.trim() || 'exit ' + c))))); }); }
const tmpFile = () => path.join(DIR, 'tmp', crypto.randomBytes(6).toString('hex') + '.tar.gz');
async function upload(key, cwd, items) {
  const tmp = tmpFile();
  try {
    await tar(['-czf', tmp, '-C', cwd, ...items]);
    const res = await storeFetch(key, { method: 'PUT', body: fs.readFileSync(tmp), headers: { 'Content-Type': 'application/gzip' } });
    if (!res.ok) throw new Error(`store: PUT ${key} ${res.status}`);
  } finally { fs.rmSync(tmp, { force: true }); }
}
async function restore(key, into) {   // key: one archive, or a list of keys whose bytes join into one
  const bufs = [];
  for (const k of Array.isArray(key) ? key : [key]) {
    const res = await storeFetch(k);
    if (res.status === 404) return false;
    if (!res.ok) throw new Error(`store: GET ${k} ${res.status}`);
    bufs.push(Buffer.from(await res.arrayBuffer()));
  }
  const tmp = tmpFile();
  try { fs.writeFileSync(tmp, Buffer.concat(bufs)); fs.mkdirSync(into, { recursive: true }); await tar(['-xzf', tmp, '-C', into]); }
  finally { fs.rmSync(tmp, { force: true }); }
  return true;
}
const saving = new Map();   // name -> the save in flight, so two saves of one tribe never overlap
function save(name) {
  const prev = saving.get(name) || Promise.resolve();
  const next = prev.then(async () => {
    if (!fs.existsSync(path.join(DIR, 'tribes', name))) return;
    await upload(`tribes/${name}.tar.gz`, path.join(DIR, 'tribes'), [name]);
    const r = running.get(name); if (r) r.savedAt = Date.now();
  }).catch(e => log(`${name}: not saved (${e.message})`));
  saving.set(name, next); next.then(() => { if (saving.get(name) === next) saving.delete(name); });
  return next;
}
const saveFarm = () => (STORE && fs.existsSync(REG) ? upload('farm.tar.gz', DIR, ['farm.json', 'keys']).catch(e => log(`farm: not saved (${e.message})`)) : Promise.resolve());
// ---------- moving a tribe in (docs/CLOUD-TRIBES.md) ----------
// import/<name>.tar.gz in the store: one folder <name>/ holding the tribe's data folder, with its project in project/.
// The farm unpacks it to tribes/<name>, points the tribe's projects at that copy, registers it, saves it as
// tribes/<name>.tar.gz and deletes the import. A name the farm already has is left alone (and logged).
let importing = null;   // one import pass at a time
function importTribes() { return importing || (importing = importNow().finally(() => { importing = null; })); }
async function importNow() {
  if (!STORE) return [];
  // An archive too big for one upload comes in parts: import/<name>.tar.gz.part1of3 … part3of3 (byte pieces of one
  // archive, scripts/cloud-move.js --part-mb); it moves in once every part is there.
  let keys = [];
  try { const r = await storeFetch('import/'); if (r.ok) keys = (await r.json()).keys || []; } catch (e) { log(`farm: imports not listed (${e.message})`); }
  const sets = new Map();
  for (const k of keys) {
    const m = /^import\/([a-z0-9-]+)\.tar\.gz(?:\.part([1-9])of([1-9]))?$/.exec(k); if (!m || !NAME.test(m[1])) continue;
    const s = sets.get(m[1]) || { whole: null, parts: [], of: 0 }; sets.set(m[1], s);
    if (!m[2]) s.whole = k; else { s.parts[Number(m[2]) - 1] = k; s.of = Number(m[3]); }
  }
  const names = [...sets.keys()].filter(n => { const s = sets.get(n); return s.whole || (s.of && s.parts.filter(Boolean).length === s.of); });
  const done = [];
  for (const name of names) {
    if (reg.tribes[name]) { log(`${name}: not imported, the farm already has a tribe with this name`); continue; }
    const tmp = path.join(DIR, 'tmp', 'import-' + crypto.randomBytes(4).toString('hex'));
    try {
      const set = sets.get(name), from = set.whole ? [set.whole] : set.parts;
      if (!(await restore(from, tmp))) continue;
      const src = path.join(tmp, name), dir = path.join(DIR, 'tribes', name);
      if (!fs.existsSync(path.join(src, '.tribe'))) throw new Error('no .tribe folder in the archive');
      fs.rmSync(dir, { recursive: true, force: true }); fs.renameSync(src, dir);
      const pf = path.join(dir, '.tribe', 'projects.json'), project = path.join(dir, 'project');
      if (fs.existsSync(pf) && fs.existsSync(project)) {
        const ps = JSON.parse(fs.readFileSync(pf, 'utf8'));
        for (const p of Array.isArray(ps) ? ps : []) if (p && p.repo) p.repo = project;
        fs.writeFileSync(pf, JSON.stringify(ps, null, 2));
      }
      let title = name; try { title = JSON.parse(fs.readFileSync(path.join(dir, '.tribe', 'tribe.json'), 'utf8')).name || name; } catch {}
      reg.tribes[name] = { title: String(title).slice(0, 48), created: new Date().toISOString(), code: crypto.randomBytes(9).toString('base64url'), session: true, imported: true };
      saveReg(); if (APART) await own(name, true);
      await save(name); await saveFarm();
      for (const k of from) await storeFetch(k, { method: 'DELETE' }).catch(() => {});
      log(`${name}: moved in ("${title}")`);
      done.push(name);
    } catch (e) { log(`${name}: not imported (${e.message})`); }
    finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }
  return done;
}
// Everything to the store, then the farm may stop (the relay asks before it lets the container sleep).
async function flush() { await Promise.all([...running.keys()].map(sleep)); await Promise.all([...saving.values()]); await saveFarm(); }
if (STORE) setInterval(() => {   // awake tribes that were used since their last save: at most SAVE_MS of work to lose
  for (const [name, r] of running) { const l = links.get(name); if (r.child && l && Date.now() - l.idleFor() > r.savedAt) save(name); }
}, SAVE_MS).unref();setInterval(() => { for (const name of [...running.keys()]) { const l = links.get(name); if (!l || l.idleFor() > IDLE_MS) sleep(name); } }, Math.min(60_000, Math.max(1000, IDLE_MS / 4))).unref();

function linkFor(name) {
  if (links.has(name)) return links.get(name);
  const l = relayLink({ store: keyStore(name), port: tab => wake(name, tab), awake: () => running.has(name), env: false, farm: CONTAINER, log: m => log(`${name}: ${m}`) });
  links.set(name, l);
  return l;
}

// ---------- the start page and its API (served through the relay at https://<START>.tribecode.org) ----------
const hits = new Map();
const limited = ip => { const now = Date.now(), h = (hits.get(ip) || []).filter(t => now - t < 3600_000); h.push(now); hits.set(ip, h); return h.length > PER_HOUR; };
const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
const taken = name => !!reg.tribes[name];
// The app's own pages (tribecode.org/app, a tribe on someone's computer, the desktop app) call /api/create and /api/check
// from another address when a person picks TribeCode Cloud inside the app (app/ui/cloudhome.js, docs/CLOUD-FRONT-DOOR.md
// part B). Making a tribe needs no sign-in and carries no cookie, so any origin may ask; the limits per address stay.
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Max-Age': '600' };
function json(res, status, o) { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS }); res.end(JSON.stringify(o)); }
function body(req) { return new Promise((resolve, reject) => { let s = ''; req.on('data', d => { s += d; if (s.length > 8192) { reject(new Error('too large')); req.destroy(); } }); req.on('end', () => { try { resolve(s ? JSON.parse(s) : {}); } catch { reject(new Error('bad JSON')); } }); }); }
async function local(port, p, method, o, token) {
  const r = await fetch(`http://127.0.0.1:${port}/api${p}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: o ? JSON.stringify(o) : undefined });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status); return j;
}

async function create(req, res) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  let b; try { b = await body(req); } catch (e) { return json(res, 400, { error: e.message }); }
  const remix = FROM.test(String(b.remix || '')) ? String(b.remix) : '';   // a copy of something published in another tribe (docs/PLAY-LINKS.md)
  const title = String(b.tribe || '').trim().slice(0, 48), who = String(b.name || '').trim().slice(0, 32), name = slug(b.link || title);
  if (!title || !who) return json(res, 400, { error: 'Give your tribe a name, and tell us yours.' });
  if (!NAME.test(name) || RESERVED.has(name)) return json(res, 400, { error: 'That link can’t be used. Try letters and numbers, 3 to 40 long.' });
  if (taken(name)) return json(res, 409, { error: `${name}.${ROOT_DOMAIN} is taken. Try another name.`, taken: true });
  if (Object.keys(reg.tribes).length >= MAX_TRIBES) return json(res, 503, { error: 'TribeCode Cloud is full for now. Try again tomorrow.' });
  if (limited(ip)) return json(res, 429, { error: 'That’s a lot of new tribes from here. Try again in an hour.' });
  reg.tribes[name] = { title, created: new Date().toISOString(), code: crypto.randomBytes(9).toString('base64url') }; saveReg();
  const l = linkFor(name);
  try {
    l.start(name);
    if (!(await l.whenOnline(10_000))) throw new Error(l.status().error || 'The relay can’t be reached right now. Try again in a minute.');
    const port = await wake(name);
    const boot = await local(port, '/bootstrap', 'POST', { name: who, setupCode: reg.tribes[name].code, tribe: title, about: b.about, source: b.source, ...(remix ? { remix } : {}) });   // docs/TRIBE-ORIGIN.md: the site's idea, checked by the tribe
    const dev = await local(port, '/device-link', 'POST', { label: 'First device' }, boot.token);
    const url = `https://${name}.${ROOT_DOMAIN}`;
    log(`${name}: created by ${who}`);
    if (STORE) await Promise.all([saveFarm(), save(name)]);   // a new tribe is in the store before anyone is told it exists
    return json(res, 200, { name, url, share: `https://${ROOT_DOMAIN}/t/${name}`, signin: url + dev.path });
  } catch (e) {
    l.stop(); links.delete(name); sleep(name); delete reg.tribes[name]; saveReg();
    try { fs.rmSync(path.join(DIR, 'tribes', name), { recursive: true, force: true }); } catch {}   // the relay key stays: the relay already gave this name to it, so a retry can still have it
    return json(res, /another tribe/.test(e.message) ? 409 : 502, { error: /another tribe/.test(e.message) ? `${name}.${ROOT_DOMAIN} is taken. Try another name.` : e.message });
  }
}

const TOKENS = (() => { try { return fs.readFileSync(path.join(__dirname, '..', 'app', 'ui', 'tokens.css'), 'utf8'); } catch { return ':root{--canvas:#12151A;--surface:#1B2028;--border:#2A313C;--brand:#F26B1D;--white:#F8FAFC;--body:#94A3B8;--alert:#FF6F8E;--r-ctl:8px;--r-card:12px}'; } })();
const PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Start a tribe · TribeCode</title><style>${TOKENS}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--canvas);color:var(--white);font:16px/1.5 var(--mono);padding:24px;box-sizing:border-box}
main{width:100%;max-width:420px;box-sizing:border-box;background:var(--surface);border:1px solid var(--border);border-radius:var(--r-card);padding:28px}
h1{font-size:22px;margin:0 0 6px}p{color:var(--body);margin:0 0 20px}label{display:block;font-size:14px;color:var(--body);margin:14px 0 6px}
input{width:100%;box-sizing:border-box;background:var(--canvas);color:var(--white);border:1px solid var(--border);border-radius:var(--r-ctl);padding:10px 12px;font:inherit}
input:focus{outline:none;border-color:var(--brand)}.link{font-size:14px;color:var(--body);margin-top:6px;min-height:21px}
button{margin-top:22px;width:100%;background:var(--brand);color:var(--canvas);border:0;border-radius:var(--r-ctl);padding:12px;font:600 16px var(--mono);cursor:pointer}
button[disabled]{opacity:.6;cursor:default}.err{color:var(--alert);margin-top:14px;min-height:24px;font-size:14px}</style>
<main><h1 id="h">Start a tribe</h1><p id="r" hidden></p><p>It runs in the cloud, so nobody’s computer has to stay on. Free while TribeCode Cloud is new.</p>
<form id="f"><label for="t">Tribe name</label><input id="t" maxlength="48" required autocomplete="off" placeholder="Campfire Crew">
<div class="link" id="l"></div><label for="n">Your name</label><input id="n" maxlength="32" required autocomplete="name">
<button id="b">Start my tribe</button><div class="err" id="e" role="alert"></div></form></main>
<script>
var root=${JSON.stringify(ROOT_DOMAIN)},t=document.getElementById('t'),l=document.getElementById('l'),b=document.getElementById('b'),e=document.getElementById('e');
var remix=(/^[a-z0-9-]{1,40}\\/[a-z0-9-]{1,48}$/.exec(new URLSearchParams(location.search).get('remix')||'')||[''])[0];
if(remix){document.getElementById('h').textContent='Start your own copy';var r=document.getElementById('r');r.hidden=false;r.textContent='“'+remix.split('/')[1].replace(/-/g,' ')+'” will be waiting in your new tribe, ready to change.'}
var slug=function(s){return s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40)};
t.oninput=function(){var s=slug(t.value);l.textContent=s?'Your link: '+root+'/t/'+s:''};
document.getElementById('f').onsubmit=function(ev){ev.preventDefault();e.textContent='';b.disabled=true;b.textContent='Starting your tribe…';
fetch('api/create',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tribe:t.value,name:document.getElementById('n').value,remix:remix||undefined})})
.then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Something went wrong. Try again.');return j})})
.then(function(j){b.textContent='Opening it…';location.href=j.signin})
.catch(function(x){e.textContent=x.message;b.disabled=false;b.textContent='Start my tribe'})};
</script></html>`;

const startPage = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS' && (u.pathname === '/api/create' || u.pathname === '/api/check')) { res.writeHead(204, CORS); return res.end(); }
  if (req.method === 'POST' && u.pathname === '/api/create') return create(req, res);
  if (req.method === 'GET' && u.pathname === '/api/check') { const n = slug(u.searchParams.get('name')); return json(res, 200, { name: n, free: NAME.test(n) && !RESERVED.has(n) && !taken(n) }); }
  if (req.method === 'GET' && u.pathname === '/api/health') return json(res, 200, { ok: true, farm: true, tribes: Object.keys(reg.tribes).length, awake: running.size, apart: APART });
  // Only the relay's TribeFarm object knows FARM_TOKEN (it starts the container with it).
  if (TOKEN && u.pathname.startsWith('/_farm/') && req.headers['x-farm-token'] === TOKEN) {
    if (req.method === 'GET' && u.pathname === '/_farm/state') return json(res, 200, { awake: running.size, ready, idle: Math.min(...[...links.values()].map(l => l.idleFor()), Infinity) });
    if (req.method === 'POST' && u.pathname === '/_farm/flush') { await flush(); return json(res, 200, { ok: true }); }
    if (req.method === 'POST' && u.pathname === '/_farm/import') { const names = await importTribes(); for (const n of names) linkFor(n).start(n); return json(res, 200, { ok: true, imported: names }); }
  }
  if (req.method === 'GET' && (u.pathname === '/' || u.pathname === '/index.html')) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "frame-ancestors 'none'" }); return res.end(PAGE); }
  res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found');
});

function shutdown() { const done = flush(); setTimeout(() => process.exit(0), STORE ? 60_000 : 1500).unref(); done.then(() => STORE && process.exit(0)); }
process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);

let ready = false;   // the store has been read
async function boot() {
  if (STORE) {
    try { if (await restore('farm.tar.gz', DIR)) reg = loadReg(); if (APART) lock(); log(`farm: restored ${Object.keys(reg.tribes).length} tribes from the store`); }
    catch (e) { log(`farm: can't read the store (${e.message}); not starting, so nothing is overwritten`); process.exit(1); }
  }
  ready = true;
}

if (require.main === module) {
  boot().then(() => startPage.listen(Number(process.env.FARM_HTTP_PORT) || 0, CONTAINER ? '0.0.0.0' : '127.0.0.1', async () => {
    const port = startPage.address().port;
    const front = relayLink({ store: keyStore('_' + START), port, env: false, farm: CONTAINER, log: m => log(`${START}: ${m}`) });
    front.start(START);
    log(`TribeCode Cloud: ${Object.keys(reg.tribes).length} tribes in ${DIR}; start page on ${port} -> https://${START}.${ROOT_DOMAIN}`);
    await importTribes();
    if (STORE) setInterval(() => { importTribes().then(ns => ns.forEach(n => linkFor(n).start(n))).catch(() => {}); }, 60_000).unref();   // one put in the store while the farm is awake moves in within a minute
    for (const name of Object.keys(reg.tribes)) { try { linkFor(name).start(name); } catch (e) { log(`${name}: ${e.message}`); } await wait(50); }   // a gentle start: 20 links a second
  }));
}
module.exports = { wake, sleep, save, restore, flush, importTribes, running, links, reg: () => reg, APART };
