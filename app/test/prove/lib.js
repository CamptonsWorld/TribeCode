// Shared by the promise tests (docs/OVERHAUL-PLAN.md §0, scripts/prove.js). Starts a real TribeCode server in a throwaway
// folder with NO test switches (TRIBE_TEST and friends change behaviour, and a proof has to run the real thing), and
// records every address the server process tries to reach.
'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const LOCAL = /^(localhost|127\.\d+\.\d+\.\d+|::1|\[::1\]|0\.0\.0\.0|::|::ffff:127\.\d+\.\d+\.\d+)$/i;

// env for a clean run: the person's real HOME is never touched, and nothing inherited can switch behaviour
function cleanEnv(home, extra) {
  const env = {};
  for (const k of ['PATH', 'Path', 'SystemRoot', 'TEMP', 'TMP', 'TMPDIR', 'LANG', 'COMSPEC', 'PATHEXT']) if (process.env[k]) env[k] = process.env[k];
  return { ...env, HOME: home, USERPROFILE: home, TRIBECODE_HOME: path.join(home, '.tribecode'), ...extra };
}

async function startServer(opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tribe-prove-'));
  const home = path.join(dir, 'home'), tribe = path.join(dir, 'tribe'), netlog = path.join(dir, 'net.log');
  fs.mkdirSync(home);
  const port = 5200 + Math.floor(Math.random() * 500), base = `http://127.0.0.1:${port}`;   // none of these is one fetch refuses (6665 to 6669 are)
  const p = spawn(process.execPath, ['--require', path.join(__dirname, 'netwatch.js'), path.join(ROOT, 'server', 'index.js'), '--port', String(port), '--dir', tribe, '--name', 'Prover'],
    { env: cleanEnv(home, { TRIBE_PROVE_NETLOG: netlog, ...(opts.env || {}) }), stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
  let up = false;
  for (let i = 0; i < 200 && !up; i++) { try { up = (await fetch(base + '/api/health')).ok; } catch {} if (!up) await sleep(100); }
  if (!up) { p.kill(); throw new Error('the server did not start:\n' + out.slice(-1500)); }
  const api = tok => async (p2, method = 'GET', body) => {
    const r = await fetch(base + '/api' + p2, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined });
    let j = {}; try { j = await r.json(); } catch {} return { status: r.status, ...j };
  };
  return {
    dir, home, tribe, port, base, api, output: () => out,
    outside: () => (fs.existsSync(netlog) ? fs.readFileSync(netlog, 'utf8').split('\n').filter(Boolean) : []).filter(h => !LOCAL.test(h)),
    async stop() { p.kill(); await sleep(150); try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} },
  };
}

// every file under a folder, as paths relative to it
function walk(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== '.git') walk(f, base, out); } else out.push(path.relative(base, f));
  }
  return out;
}

module.exports = { ROOT, LOCAL, sleep, startServer, walk, cleanEnv };
