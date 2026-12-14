#!/usr/bin/env node
// This PC, linked to a tribe that lives in TribeCode Cloud (docs/CLOUD-HOME-PC-LINK.md).
//
//   node scripts/cloud-link.js <name> [--link <file>] [--no-helper] [--every 60] [--once]
//
// Keeps the project folder on this PC and the cloud tribe's copy in step, and runs the host's Claude
// (scripts/claude-helper.js --link) against the cloud tribe, so Flint and @claude work whenever this PC is on.
//   - An edit here (Claude on this PC, an editor) goes up within a few seconds; that wakes the tribe, like a visit.
//   - Every minute it asks, quietly (never waking the cloud), what changed there, and brings those files down.
//   - A file changed on both sides since they last agreed: this PC's version wins; the cloud's is kept in
//     %APPDATA%/TribeCode/cloud-link/conflicts/.
// The link file comes from scripts/cloud-move.js and holds the helper's key: it stays on this PC.
'use strict';
const fs = require('node:fs'), path = require('node:path'), { spawn } = require('node:child_process');
const { manifest } = require('../server/cloudlink');
const { linkDir } = require('./cloud-move');

const argv = process.argv.slice(2), flag = k => argv.includes(k), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const NAME = String(argv[0] || '').toLowerCase();
const LINK_FILE = path.resolve(opt('--link', path.join(linkDir(), NAME + '.json')));
const EVERY = Number(opt('--every', 60)) * 1000;
const log = (...a) => console.log(new Date().toLocaleTimeString(), ...a);
const wait = ms => new Promise(r => setTimeout(r, ms));

function load() {
  const j = JSON.parse(fs.readFileSync(LINK_FILE, 'utf8'));
  if (!/^https?:\/\//.test(j.url || '') || !j.token || !j.repo || !fs.existsSync(j.repo)) throw new Error(`${LINK_FILE}: needs url, token and an existing repo folder`);
  return j;
}

function make(link) {
  const base = link.url.replace(/\/+$/, ''), BASE_FILE = LINK_FILE.replace(/\.json$/, '') + '.base.json';
  const conflicts = path.join(path.dirname(LINK_FILE), 'conflicts');
  let agreed = {}; try { agreed = JSON.parse(fs.readFileSync(BASE_FILE, 'utf8')); } catch {}
  const keep = () => fs.writeFileSync(BASE_FILE, JSON.stringify(agreed));

  async function call(p, { method = 'GET', body, quiet = true } = {}) {
    const r = await fetch(base + '/api' + p, { method, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + link.token, ...(link.project ? { 'x-project': link.project.id } : {}), ...(quiet ? { 'x-tribe-quiet': '1' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const t = await r.text(); let j = {}; try { j = t ? JSON.parse(t) : {}; } catch { j = { error: t.slice(0, 200) }; }
    if (r.status === 503) return { asleep: true };
    if (!r.ok) throw Object.assign(new Error(j.error || 'HTTP ' + r.status), { status: r.status });
    return j;
  }
  // the cloud's files; when it's asleep, null (or, when there is something to send, wake it and wait)
  async function cloudFiles(wake) {
    let j = await call('/link/files');
    for (let i = 0; wake && j.asleep && i < 8; i++) { await wait(i ? 5000 : 0); j = await call('/link/files', { quiet: false }); }
    return j.asleep ? null : j.files || {};
  }

  const abs = rel => path.join(link.repo, ...rel.split('/'));
  async function pull(paths) {
    for (let i = 0; i < paths.length; i += 100) {
      const got = await call('/link/files/get', { method: 'POST', body: { paths: paths.slice(i, i + 100) } });
      if (got.asleep) throw new Error('the tribe went to sleep');
      for (const f of got.files || []) { const a = abs(f.path); fs.mkdirSync(path.dirname(a), { recursive: true }); const tmp = a + '.link-tmp'; fs.writeFileSync(tmp, Buffer.from(f.b64, 'base64')); fs.renameSync(tmp, a); }
    }
  }
  async function push(files) {   // [{ path, b64 } | { path, remove }], a few MB at a time
    let batch = [], size = 0;
    const send = async () => { if (!batch.length) return; const r = await call('/link/files', { method: 'PUT', body: { files: batch }, quiet: false }); if (r.asleep) throw new Error('the tribe is waking up; trying again soon'); batch = []; size = 0; };
    for (const f of files) { const n = f.b64 ? f.b64.length : 100; if (size + n > (4 << 20)) await send(); batch.push(f); size += n; }
    await send();
  }

  async function syncOnce() {
    const here = manifest(link.repo);
    const changedHere = Object.keys({ ...here, ...agreed }).some(p => here[p] !== agreed[p]);
    const there = await cloudFiles(changedHere);
    if (!there) return { asleep: true };
    const up = [], down = [], gone = [], clash = [];
    for (const p of new Set([...Object.keys(here), ...Object.keys(there), ...Object.keys(agreed)])) {
      const L = here[p], C = there[p], B = agreed[p];
      if (L === C) continue;
      if (L !== B && C === B) up.push(p);
      else if (C !== B && L === B) (C ? down : gone).push(p);
      else { up.push(p); if (C) clash.push(p); }   // both changed: this PC wins, the cloud's is kept aside
    }
    if (clash.length) {
      const got = await call('/link/files/get', { method: 'POST', body: { paths: clash } });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      for (const f of got.files || []) { const a = path.join(conflicts, stamp, ...f.path.split('/')); fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a, Buffer.from(f.b64, 'base64')); }
      log(`changed on both sides: ${clash.join(', ')} (this PC's kept; the cloud's saved in ${path.join(conflicts, stamp)})`);
    }
    if (down.length) await pull(down);
    for (const p of gone) { try { fs.rmSync(abs(p), { force: true }); } catch {} }
    if (up.length) await push(up.map(p => (here[p] ? { path: p, b64: fs.readFileSync(abs(p)).toString('base64') } : { path: p, remove: true })));
    // what both sides hold now, from what was sent and fetched (not from a fresh look here: an edit made during this
    // pass must still count as a change here next time, never be overwritten by the cloud's older copy)
    const next = {};
    for (const p of Object.keys({ ...here, ...there })) { const v = up.includes(p) ? here[p] : down.includes(p) ? there[p] : gone.includes(p) ? undefined : here[p] === there[p] ? here[p] : agreed[p]; if (v) next[p] = v; }
    agreed = next;
    keep();
    if (up.length || down.length || gone.length) log(`in step: ${up.length} up, ${down.length} down, ${gone.length} removed here`);
    return { up, down, gone, clash };
  }
  return { syncOnce, call };
}

async function main() {
  if (!NAME) { console.log('usage: node scripts/cloud-link.js <name> [--link <file>] [--no-helper] [--every 60] [--once]'); return; }
  const link = load(), s = make(link);
  if (flag('--once')) { const r = await s.syncOnce(); log(r.asleep ? 'the tribe is asleep: nothing to bring down' : 'done'); return; }
  log(`linked to ${link.url}; project here: ${link.repo}`);
  let busy = false, again = false;
  const run = async () => { if (busy) { again = true; return; } busy = true; try { await s.syncOnce(); } catch (e) { log('sync:', e.message); } finally { busy = false; if (again) { again = false; setTimeout(run, 1000); } } };
  let t = null;
  try { fs.watch(link.repo, { recursive: true }, (_, f) => { if (f && /(^|[\\/])(\.git|node_modules|\.tribe|\.trees|\.tribecode-session[^\\/]*)([\\/]|$)|\.link-/.test(f)) return; clearTimeout(t); t = setTimeout(run, 3000); }); }
  catch (e) { log('no folder watch here (' + e.message + '); checking every ' + EVERY / 1000 + ' s'); }
  run(); setInterval(run, EVERY);

  if (!flag('--no-helper')) {   // the host's Claude, against the cloud tribe; back after a crash
    const start = () => {
      const c = spawn(process.execPath, [path.join(__dirname, 'claude-helper.js'), '--link', LINK_FILE], { stdio: 'inherit', windowsHide: true });
      c.on('exit', code => { log(`helper stopped (${code}); starting it again in 10 s`); setTimeout(start, 10_000); });
    };
    start();
  }
}
if (require.main === module) main().catch(e => { console.error('cloud-link:', e.message); process.exit(1); });
module.exports = { make };
