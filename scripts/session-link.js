#!/usr/bin/env node
// Session links (docs/SESSION-LINKS.md): anyone with TribeCode on their computer turns a folder into a live session that
// friends join with one link. The folder IS the app: approved changes land in it, and SESSION.md grows next to the code.
// The session's own tribe (members, chat, keys) lives in <folder>/.tribecode-session, which git ignores. Everyone brings
// their own AI; Claude is the easiest (`claude` below prints the one line for the host's Claude Code).
//
//   node scripts/session-link.js start  <folder> [--name "Camp"] [--project "UCPS Theater"] [--hours 24]
//                                                [--decide everyone|one] [--port 4960] [--local] [--detach]
//                                                [--code ucps] [--days 30] [--claude]
//     --code  the link's own short name: tribecode.org/ucps once this computer has a permanent address (Tailscale)
//     --days  how long the link lasts (up to 30), the same link across restarts
//     --claude  the host's Claude works in the background (scripts/claude-helper.js): approved cards become edits
//     --brains <folder>  each guest's transferred brain is kept there as "<person> - <helper>.md"
//     --artifact <claude.ai artifact link>  after each released change, Claude republishes the app to that live link
//   node scripts/session-link.js status <folder>
//   node scripts/session-link.js end    <folder>      End test: the link stops, guests are signed out, messages stay
//   node scripts/session-link.js claude <folder>      the `claude mcp add …` line for the host's own Claude
//
// Claude Code can run all of these for you ("start a session link on my UCPS folder"): run start with --detach.
'use strict';
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), net = require('node:net');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const SUB = '.tribecode-session';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const die = (msg, code = 1) => { console.error('  ' + msg); process.exit(code); };

function parse(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) { const k = a.slice(2), n = argv[i + 1]; if (n === undefined || n.startsWith('--')) out[k] = true; else { out[k] = n; i++; } }
    else out._.push(a);
  }
  return out;
}
const freePort = start => new Promise(res => { const tryP = p => { const s = net.createServer(); s.once('error', () => tryP(p + 1)); s.once('listening', () => s.close(() => res(p))); s.listen(p, '0.0.0.0'); }; tryP(start); });
const stateFile = folder => path.join(folder, SUB, 'host.json');
const readState = folder => { try { return JSON.parse(fs.readFileSync(stateFile(folder), 'utf8')); } catch { return null; } };
function saveState(folder, s) { fs.mkdirSync(path.join(folder, SUB), { recursive: true }); fs.writeFileSync(stateFile(folder), JSON.stringify(s, null, 2)); }
const api = (port, tok) => async (p, method = 'GET', body) => {
  const r = await fetch(`http://localhost:${port}/api${p}`, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let j = {}; try { j = await r.json(); } catch {} return { status: r.status, ...j };
};
async function alive(port) { try { return (await fetch(`http://localhost:${port}/api/health`, { headers: { 'x-tribe-ping': '1' } })).ok; } catch { return false; } }
async function waitUp(port, ms = 30_000) { const t = Date.now(); while (Date.now() - t < ms) { if (await alive(port)) return true; await sleep(200); } return false; }
function folderOf(arg) {
  if (!arg) die('Which folder? node scripts/session-link.js start "C:\\Users\\you\\Desktop\\My App"');
  let f = path.resolve(arg);
  if (fs.existsSync(f) && fs.statSync(f).isFile()) { if (/^index\.html?$/i.test(path.basename(f))) f = path.dirname(f); else die('Give the folder the app lives in (with its index.html), not a single file.'); }
  if (!fs.existsSync(f) || !fs.statSync(f).isDirectory()) die('That folder is not there: ' + f);
  return f;
}

async function start(folder, o) {
  const tribeDir = path.join(folder, SUB);
  // TribeCode Guest layout (docs/TRIBECODE-GUEST.md): <home>\<project>, <home>\Brains. A Brains folder next to the project is used on its own.
  if (!o.brains) { const sib = path.join(path.dirname(folder), 'Brains'); if (fs.existsSync(sib) && fs.statSync(sib).isDirectory()) o.brains = sib; }
  let st = readState(folder);
  let port = st && st.port && await alive(st.port) ? st.port : null;
  if (!port) {
    port = Number(o.port) || await freePort(4960);
    fs.mkdirSync(tribeDir, { recursive: true });
    const log = fs.openSync(path.join(tribeDir, 'server.log'), 'a');
    const env = { ...process.env, TRIBE_TEST_TRIBE: '1', TRIBE_SESSION_MD: '1', TRIBE_DIR: tribeDir, TRIBE_TEST_LIVE: '0', ...(o.brains ? { TRIBE_BRAINS_DIR: path.resolve(String(o.brains)) } : {}) };   // --brains <folder>: each helper's transferred brain as a file
    const srv = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js'), '--port', String(port), '--dir', tribeDir], { env, cwd: ROOT, detached: !!o.detach, stdio: o.detach ? ['ignore', log, log] : 'inherit', windowsHide: true });
    if (o.detach) srv.unref();
    st = { ...(st || {}), port, pid: srv.pid, folder, started: new Date().toISOString() }; saveState(folder, st);
    if (!await waitUp(port)) die(`The session server did not start. See ${path.join(tribeDir, 'server.log')}`);
  }
  const anon = api(port), ready = await anon('/host/test-tribe');
  if (ready.status !== 200) die('This server is not a session server: ' + (ready.error || ready.status));
  let link = null;
  if (!ready.ready) {
    const made = await anon('/host/test-tribe', 'POST', { name: String(o.name || os.userInfo().username || 'Host').slice(0, 32), from: { folder }, project: o.project || undefined, hours: Number(o.hours) || 24, days: Number(o.days) || undefined, code: o.code || undefined, decide: o.decide === 'one' ? 'one' : 'everyone', online: !o.local });
    if (made.status !== 200) die('Could not start the session: ' + (made.error || made.status));
    st = { ...st, hostToken: made.token, hostId: made.member && made.member.id }; saveState(folder, st);
    link = made.test;
  } else {
    if (!st || !st.hostToken) die(`This session was started somewhere else; its host key is not in ${stateFile(folder)}.`);
    const host = api(port, st.hostToken), cur = await host('/testlink');
    link = cur.test || (await host('/testlink', 'POST', { hours: Number(o.hours) || 24, days: Number(o.days) || undefined, code: o.code || undefined, opens: 'tribe' })).test;
  }
  const host = api(port, st.hostToken);
  const dev = await host('/sessionlink/hostlink', 'POST', {});   // the host's own link: same session, opens as the host
  console.log('\n  Session link is on: ' + folder);
  console.log('  Friends join with:  ' + (link && link.link || '(no link)') + (link && link.ends ? `   (ends ${link.ends.replace('T', ' ').slice(0, 16)} UTC)` : ''));
  console.log('  You open:           ' + (dev && dev.path ? `http://localhost:${port}${dev.path}` : `http://localhost:${port}`));
  if (dev && dev.url && /^https:/.test(dev.url)) console.log('  Your own link:      ' + dev.url + '   (opens as you, the host, on any device; keep it to yourself)');
  console.log('  Notes for every AI: ' + path.join(folder, 'SESSION.md') + '  (the living brain: BRAIN.md)');
  if (o.brains) console.log('  Helpers\' brains:    ' + path.resolve(String(o.brains)));
  console.log('  Your Claude:        node scripts/session-link.js claude "' + folder + '"');
  console.log('  End it:             node scripts/session-link.js end "' + folder + '"\n');
  if (link && link.short) console.log('  Short link:         ' + link.short + '   (add it to site/links.json once: ' + link.code + ' -> ' + link.base + ')');
  if (o.claude) {   // the host's Claude in the background: approved request cards become edits in this folder
    const out = fs.openSync(path.join(tribeDir, 'claude-helper.log'), 'a');
    const ch = spawn(process.execPath, [path.join(ROOT, 'scripts', 'claude-helper.js'), '--port', String(port), ...(o.artifact ? ['--artifact', String(o.artifact)] : [])], { cwd: ROOT, detached: true, stdio: ['ignore', out, out], windowsHide: true });
    ch.unref(); console.log('  Your Claude:        working in the background (log: ' + path.join(tribeDir, 'claude-helper.log') + ')');
  }
  if (!o.detach && st.pid) console.log('  Keep this window open while the session runs. Close it to stop the server.');
}

async function status(folder) {
  const st = readState(folder); if (!st) die('No session here yet. Start one: node scripts/session-link.js start "' + folder + '"');
  const up = await alive(st.port);
  const t = up && st.hostToken ? (await api(st.port, st.hostToken)('/testlink')).test : null;
  console.log(JSON.stringify({ folder, port: st.port, running: up, link: t ? { link: t.link, ends: t.ends, guests: (t.guests || []).map(g => g.name) } : null }, null, 2));
}
async function end(folder) {
  const st = readState(folder); if (!st || !st.hostToken) die('No session host key in ' + stateFile(folder));
  if (!await alive(st.port)) die('The session server is not running, so its link cannot be used anyway.', 0);
  const r = await api(st.port, st.hostToken)('/testlink', 'DELETE');
  if (r.status !== 200) die('Could not end it: ' + (r.error || r.status));
  const after = (await api(st.port, st.hostToken)('/testlink')).test;
  console.log(`  Ended. ${r.signedOut} guest${r.signedOut === 1 ? '' : 's'} signed out; messages stay. Link running now: ${after ? 'yes (unexpected)' : 'none'}.`);
}
async function claude(folder) {
  const st = readState(folder); if (!st || !await alive(st.port)) die('Start the session first.');
  const r = await api(st.port)('/host/claude-helper', 'POST', {});
  if (r.status !== 200) die('Could not connect Claude: ' + (r.error || r.status));
  console.log(`\n  Paste this into a terminal once, then open Claude Code in "${folder}":\n\n  claude mcp add --transport http tribecode-session ${r.mcp} --header "Authorization: Bearer ${r.token}"\n`);
  console.log('  Your Claude then reads SESSION.md, sees approved requests in the session chat, and works in this folder.');
}

const o = parse(process.argv.slice(2)), cmd = o._[0];
const run = { start, status, end, claude }[cmd];
if (!run) { console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 14).map(l => l.replace(/^\/\/ ?/, '')).join('\n')); process.exit(cmd ? 1 : 0); }
run(folderOf(o._[1]), o).catch(e => die(e.message));
