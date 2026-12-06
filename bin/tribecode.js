#!/usr/bin/env node
// tribecode [folder]: the one-line way in for people who already use Claude Code (docs/OVERHAUL-PLAN.md §0).
// Starts TribeCode on this computer, makes the folder a project (default: the folder you are in), and prints two things:
// the line that connects your Claude Code to it, and a link for a friend on the same Wi-Fi. Nothing is shared beyond
// your own network unless you ask for it (--share). Ctrl C stops it; your files stay where they are.
//   node bin/tribecode.js                 this folder
//   node bin/tribecode.js ~/my-project    another folder
//   node bin/tribecode.js --share         also make a link that works from anywhere (Tailscale or a Cloudflare quick link)
//   node bin/tribecode.js --port 4800     another port (default 4747)
'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const root = path.resolve(__dirname, '..');
const argv = process.argv.slice(2);
if (argv.includes('--help') || argv.includes('-h')) { console.log(fs.readFileSync(__filename, 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n')); process.exit(0); }
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : null; };
const port = Number(val('--port')) || 4747;
const folderArg = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--port');
const folder = path.resolve(folderArg ? folderArg.replace(/^~(?=$|[\\/])/, os.homedir()) : process.cwd());
if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) { console.error(`\n  ${folder} is not a folder.\n`); process.exit(1); }
if (path.resolve(folder) === root) { console.error('\n  That is TribeCode\'s own folder. Give it your project: node bin/tribecode.js ~/my-project\n'); process.exit(1); }

const base = `http://localhost:${port}`;
const healthy = () => new Promise(done => { const r = http.get(base + '/api/health', { timeout: 1500 }, res => { res.resume(); done(res.statusCode === 200); }); r.on('error', () => done(false)); r.on('timeout', () => { r.destroy(); done(false); }); });
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  let server = null;
  if (!(await healthy())) {
    const log = path.join(os.tmpdir(), 'tribecode-server.log'), fd = fs.openSync(log, 'a');
    server = spawn(process.execPath, [path.join(root, 'server', 'index.js'), '--port', String(port)], { cwd: root, stdio: ['ignore', fd, fd], windowsHide: true });
    server.on('exit', c => { if (c) { console.error(`\n  TribeCode stopped (see ${log}).\n`); process.exit(1); } });
    let up = false; for (let i = 0; i < 100 && !up; i++) { await sleep(150); up = await healthy(); }
    if (!up) { console.error(`\n  TribeCode did not start on port ${port} (see ${log}). Try --port 4800.\n`); try { server.kill(); } catch {} process.exit(1); }
  }
  const args = [path.join(root, 'scripts', 'invite-friend.js'), '--port', String(port), '--project-path', folder, '--agent', '--no-open'];
  if (!argv.includes('--share')) args.push('--no-share');
  const code = await new Promise(done => spawn(process.execPath, args, { cwd: root, stdio: 'inherit' }).on('exit', done));
  if (code) { if (server) try { server.kill(); } catch {} process.exit(code); }
  console.log(`  Open the app: ${base}`);
  console.log('  Check the promises on your own computer: npm run prove');
  if (!server) { console.log(''); return; }
  console.log('  Ctrl C stops TribeCode. Your files stay where they are.\n');
  const stop = () => { try { server.kill(); } catch {} process.exit(0); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
})();
