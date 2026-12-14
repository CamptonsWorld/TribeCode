#!/usr/bin/env node
// Move a session tribe from this PC into TribeCode Cloud (docs/CLOUD-HOME-PC-LINK.md).
//
//   node scripts/cloud-move.js pack "<project folder>" --name ucps [--data <data folder>] [--out <file>]
//
// Stop the tribe's server first (its data must not change while it is packed). This makes <name>.tar.gz: the tribe's
// data folder (default <project folder>/.tribecode-session) with the project copied into project/ (with its .git; no
// node_modules, worktrees or data folders). The host's own Claude gets a new key: its hash goes in the archive and the
// key itself only in the link file on this PC (%APPDATA%/TribeCode/cloud-link/<name>.json, read by scripts/cloud-link.js).
// Upload the archive to the R2 bucket tribecode-tribes as import/<name>.tar.gz (Cloudflare dashboard): the farm moves it
// in within a minute, or when it next wakes. The archive holds members' data: it never goes through GitHub.
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto'), { execFileSync } = require('node:child_process');
const { hash, id } = require('../server/store');

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const NAME = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
const ROOT = process.env.TRIBE_RELAY || 'tribecode.org';
// copied once into the cloud (unlike the sync, .git and the project's own .tribe go too)
const SKIP_PACK = /^(node_modules|\.trees|\.tribecode-session.*)$/;

function copyDir(from, to, skip) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    if (skip && skip.test(e.name)) continue;
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (e.isDirectory()) copyDir(a, b, null);   // skip names apply at the top level only
    else if (e.isFile()) fs.copyFileSync(a, b);
  }
}
const linkDir = () => path.join(process.env.APPDATA || path.join(os.homedir(), '.config'), 'TribeCode', 'cloud-link');

function pack() {
  const folder = path.resolve(argv[1] || ''), name = String(opt('--name', '')).toLowerCase();
  if (!argv[1] || !fs.existsSync(folder)) throw new Error('give the project folder: pack "<folder>" --name <name>');
  if (!NAME.test(name)) throw new Error('--name: letters, numbers and dashes, 3 to 40 long');
  const data = path.resolve(opt('--data', path.join(folder, '.tribecode-session')));
  if (!fs.existsSync(path.join(data, '.tribe', 'members.json'))) throw new Error(`no tribe data in ${data}`);
  const out = path.resolve(opt('--out', `${name}.tar.gz`));

  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'tribe-move-')), dir = path.join(stage, name);
  try {
    copyDir(data, dir, /^(server\.log|claude-helper\.log)$/);
    copyDir(folder, path.join(dir, 'project'), SKIP_PACK);

    // the host's own Claude, re-keyed for the PC link (as POST /api/host/claude-helper does on the PC)
    const mf = path.join(dir, '.tribe', 'members.json'), members = JSON.parse(fs.readFileSync(mf, 'utf8'));
    const host = members.find(m => m.role === 'host'); if (!host) throw new Error('this tribe has no host');
    const pf = path.join(dir, '.tribe', 'projects.json'), projects = fs.existsSync(pf) ? JSON.parse(fs.readFileSync(pf, 'utf8')) : [];
    const proj = projects[0] || null;
    const token = crypto.randomBytes(32).toString('base64url');
    let ag = members.find(m => m.role === 'agent' && m.owner === host.id && !m.pet && !m.label && !m.invited);
    if (ag) ag.tokenHash = hash(token);
    else { ag = { id: 'agent-' + String(host.name || 'host').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 10) + '-' + id(4), name: 'Claude', color: '#D97757', role: 'agent', owner: host.id, joined: new Date().toISOString(), tokenHash: hash(token), ...(proj ? { project: proj.id, projects: [proj.id] } : {}) }; members.push(ag); }
    if (proj) { proj.members = proj.members || {}; if (!proj.members[ag.id]) proj.members[ag.id] = 'builder'; fs.writeFileSync(pf, JSON.stringify(projects, null, 2)); }
    fs.writeFileSync(mf, JSON.stringify(members, null, 2));

    execFileSync('tar', ['-czf', path.basename(out), '-C', stage, name], { cwd: path.dirname(out), stdio: 'inherit', windowsHide: true });   // a bare file name: GNU tar reads C:\… as a remote host

    fs.mkdirSync(linkDir(), { recursive: true });
    const lf = path.join(linkDir(), name + '.json');
    fs.writeFileSync(lf, JSON.stringify({ url: `https://${name}.${ROOT}`, token, repo: folder, agent: { id: ag.id, name: ag.name, color: ag.color, role: 'agent' }, project: proj ? { id: proj.id, name: proj.name } : null, packed: new Date().toISOString() }, null, 2), { mode: 0o600 });
    const mb = (fs.statSync(out).size / 1048576).toFixed(1);
    console.log(`Packed ${name}: ${out} (${mb} MB). Link file: ${lf}`);
    console.log(`Next: upload it to R2 bucket tribecode-tribes as import/${name}.tar.gz, then run: node scripts/cloud-link.js ${name}`);
  } finally { fs.rmSync(stage, { recursive: true, force: true }); }
}

if (require.main === module) {
  try { if (argv[0] === 'pack') pack(); else { console.log('usage: node scripts/cloud-move.js pack "<project folder>" --name <name> [--data <folder>] [--out <file>]'); process.exitCode = argv[0] ? 1 : 0; } }
  catch (e) { console.error('cloud-move:', e.message); process.exit(1); }
}
module.exports = { linkDir };
