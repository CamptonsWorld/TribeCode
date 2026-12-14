#!/usr/bin/env node
// The host's Claude, working in the background of a test or session tribe (docs/SESSION-LINKS.md).
//
//   node scripts/claude-helper.js [--port 4949 | --link <file>] [--once] [--dry]
//
// It joins the tribe on this computer as the host's own AI helper (POST /api/host/claude-helper, test tribes only), then:
//   - picks up request cards that passed and are assigned to it (a task, status doing), makes the change in the project's
//     folder with Claude Code (`claude -p`, edits only inside that folder), commits it, and marks the task done, so the
//     card says Released and the live preview reloads for everyone;
//   - answers "@claude ..." in Messages when it is a question (a request is already a card: server/flintchat.js);
//   - thinks for friends' transferred-brain helpers (GET /api/pets/thinking -> POST /api/pets/say), quietly, and sums up
//     recommended actions for the Board when the host asks (POST /api/sessionlink/recommend), and keeps the living
//     brain (BRAIN.md: where the project stands, from everything said in the chat; POST /api/sessionlink/brain);
//   - Flint's camera (docs/FLINT-CAMERA.md): "@flint try …" is made in a separate review copy (never the live app): the
//     copy's files go to a working folder, Claude changes them, the copy gets them back as one version, Claude looks at
//     its own screenshots and fixes what looks wrong, then the copy is posted beside the live app and put up for review.
//     "@flint show me the app" posts a screenshot, and every released change comes with a picture of how it looks now.
// Claude Code must be installed and signed in (`claude`). --dry skips Claude and only says what it would do (tests).
'use strict';
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

const argv = process.argv.slice(2), flag = k => argv.includes(k), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
// --link <file>: a tribe that lives in TribeCode Cloud, with this PC linked to it (docs/CLOUD-HOME-PC-LINK.md). The file
// (written by scripts/cloud-move.js, kept on this PC only) has the tribe's address, this helper's key and the project
// folder on this PC. Every call is quiet: it never wakes the cloud or keeps it awake, and "asleep" means nothing to do yet.
const LINK = (() => { const f = opt('--link', ''); if (!f) return null; const j = JSON.parse(fs.readFileSync(f, 'utf8')); if (!/^https:\/\//.test(j.url || '') || !j.token || !j.repo) throw new Error('--link: the file needs url, token and repo'); return j; })();
const PORT = Number(opt('--port', process.env.TRIBE_PORT || 4949)), BASE = LINK ? LINK.url.replace(/\/+$/, '') : `http://localhost:${PORT}`;
const TAG = LINK ? new URL(BASE).hostname.split('.')[0] : String(PORT);   // names this helper's temp folders
let napUntil = 0;   // the cloud tribe said it's asleep: ask again after a while, not every second
const ONCE = flag('--once'), DRY = flag('--dry') || process.env.CLAUDE_HELPER_DRY === '1';
const EVERY = Number(opt('--every', 4000));
const log = (...a) => console.log(new Date().toLocaleTimeString(), ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));

let token = '', me = null, repo = '', mcpFile = '', pid = '';
const asleepErr = () => Object.assign(new Error('the tribe is asleep'), { status: 503, asleep: true });
async function api(p, method = 'GET', body) {
  if (LINK && Date.now() < napUntil) throw asleepErr();
  const r = await fetch(BASE + '/api' + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...(pid ? { 'x-project': pid } : {}), ...(LINK ? { 'x-tribe-quiet': '1' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (LINK && r.status === 503) { napUntil = Date.now() + 20_000; throw asleepErr(); }
  const t = await r.text(); let j = {}; try { j = t ? JSON.parse(t) : {}; } catch { j = { error: t }; }
  if (!r.ok) throw Object.assign(new Error(j.error || r.statusText), { status: r.status });
  return j;
}

// Where Claude Code is: --claude-bin or CLAUDE_BIN, else the native installer's ~/.local/bin/claude(.exe), else claude on PATH
const CLAUDE_BIN = (() => {
  const given = opt('--claude-bin', process.env.CLAUDE_BIN || ''); if (given) return /\s/.test(given) && process.platform === 'win32' ? `"${given}"` : given;
  const home = require('node:os').homedir(), local = path.join(home, '.local', 'bin', process.platform === 'win32' ? 'claude.exe' : 'claude');
  if (fs.existsSync(local)) return /\s/.test(local) && process.platform === 'win32' ? `"${local}"` : local;
  return process.platform === 'win32' ? 'claude.cmd' : 'claude';
})();
function claude(prompt, cwd, tools, dirs = []) {
  if (DRY) return Promise.resolve(`(dry run) would ask Claude: ${prompt.split('\n')[0].slice(0, 120)}`);
  return new Promise((resolve, reject) => {
    const args = ['-p', '--output-format', 'text', '--permission-mode', 'acceptEdits', '--allowedTools', tools, ...dirs.flatMap(d => ['--add-dir', d]), ...(mcpFile ? ['--mcp-config', mcpFile] : [])];
    const win = process.platform === 'win32';
    const ch = spawn(CLAUDE_BIN, args.map(a => (win && /\s/.test(a) ? `"${a}"` : a)), { cwd, shell: win, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    const kill = setTimeout(() => { try { ch.kill(); } catch {} }, 10 * 60_000);
    ch.stdout.on('data', d => { out += d; }); ch.stderr.on('data', d => { err += d; });
    ch.on('error', e => { clearTimeout(kill); reject(new Error(e.code === 'ENOENT' ? 'Claude Code is not installed here (the `claude` command).' : e.message)); });
    ch.on('close', code => { clearTimeout(kill); code === 0 ? resolve(out.trim()) : reject(new Error((err || out).trim().slice(-400) || `claude exited ${code}`)); });
    ch.stdin.end(prompt);   // the prompt goes in on stdin, never through a shell
  });
}

const done = new Set(), answered = new Set();
const started = Date.now();
const first = n => String(n || '').split(/[\s·]+/)[0];
const ASKS = /^(please\s+)?(can|could|would)\s+you\b|^(please\s+)?(add|make|change|fix|build|create|put|move|remove|rename|turn|show|write|draw|give|set|update|replace|swap)\b|^(i|we)('d| would)?\s+(want|like|need)\b|^(let'?s|can we|could we|how about)\b/i;

// Pictures people dropped in the chat with their request (the asker's, in the 20 minutes before the card): saved to a temp
// folder Claude may read, so "make it look like this" works.
async function pictures(t) {
  const rq = t.request || {}; if (!rq.vote) return [];
  let msgs = []; try { msgs = (await api(`/chat/${encodeURIComponent(rq.ch || 'general')}?limit=80`)).messages || []; } catch { return []; }
  const card = msgs.find(m => m.id === rq.vote); if (!card || !card.vote || !card.vote.request) return [];
  const by = card.vote.request.by, at = Date.parse(card.at) || Date.now();
  const files = msgs.filter(m => m.by === by && Math.abs(at - Date.parse(m.at)) < 20 * 60_000).flatMap(m => [...(m.media && m.media.kind === 'image' ? [m.media.file] : []), ...((m.images || []).map(i => i && i.file))]).filter(Boolean).slice(-4);
  if (!files.length) return [];
  const dir = path.join(os.tmpdir(), `tribecode-pictures-${TAG}`); fs.mkdirSync(dir, { recursive: true });
  const out = [];
  for (const f of files) {
    try {
      const r = await fetch(`${BASE}/api/chat/${encodeURIComponent(rq.ch || 'general')}/media/${encodeURIComponent(f)}`, { headers: { authorization: 'Bearer ' + token, ...(LINK ? { 'x-tribe-quiet': '1' } : {}) } });
      if (!r.ok) continue; const p = path.join(dir, f.replace(/[^\w.-]/g, '_')); fs.writeFileSync(p, Buffer.from(await r.arrayBuffer())); out.push(p);
    } catch {}
  }
  return out;
}

// --artifact <claude.ai artifact link>: the live page people already share. After each released change, Claude
// republishes the app in this folder to that same link, so the live project is the one being edited.
const ARTIFACT = opt('--artifact', process.env.CLAUDE_HELPER_ARTIFACT || '');
let publishing = Promise.resolve();
function publish(title) {
  publishing = publishing.then(async () => {
    const prompt = `The app in this folder just changed ("${title}"). Republish it to the existing artifact ${ARTIFACT} with your Artifact tool, updating that same link (pass it as url; read it first if the tool asks). ` +
      'If the app is split into several files, publish index.html with the other files it uses. Do not change any file here. Reply with one short line: published, or why not.';
    const r = await claude(prompt, repo, 'Read,Glob,Artifact');
    log(`live page: ${String(r || '').split('\n')[0].slice(0, 160)}`);
  });
  return publishing;
}

async function work(t) {
  done.add(t.id);
  log(`working on: ${t.title}`);
  const pics = DRY ? [] : await pictures(t);
  const prompt = `You are ${me.name}, the host's own AI helper in a TribeCode session. The group approved this change to the app in this folder:\n\n` +
    `${t.title}\n\n${t.body || ''}\n\n` + (pics.length ? `They shared these pictures with it (read them): ${pics.join(', ')}\n\n` : '') +
    `Read SESSION.md first if it is here: it has the meeting notes and what people asked for. Make the change by editing files in this folder only. Keep it small and careful, keep what already works, ` +
    `and don't add dependencies. When you are done, reply with ONE short sentence that says what you changed, in plain words.`;
  let summary = '';
  try { summary = await claude(prompt, repo, 'Read,Edit,Write,Glob,Grep', pics.length ? [path.dirname(pics[0])] : []); }
  catch (e) { log('claude failed:', e.message); try { await api('/chat/general', 'POST', { text: `I couldn't finish "${t.title}": ${e.message.slice(0, 200)}` }); } catch {} done.delete(t.id); return; }
  if (!DRY) { try { execFileSync('git', ['add', '-A'], { cwd: repo, windowsHide: true }); execFileSync('git', ['-c', `user.name=${me.name}`, '-c', 'user.email=claude@tribecode.local', 'commit', '-qm', t.title.slice(0, 120)], { cwd: repo, windowsHide: true }); } catch {} }
  await api('/tasks/' + encodeURIComponent(t.id), 'PATCH', { status: 'done' });   // the card says Released (server/votes.js released)
  if (summary) {   // the summary rides on a picture of how the live app looks now; just words when no picture can be taken
    let shown = false;
    if (!DRY) try { await sleep(800); const r = await api('/snap', 'POST', { target: 'live', as: 'flint', caption: summary.slice(0, 600) }); shown = !!r.posted; } catch (e) { log('no picture:', e.message); }
    if (!shown) try { await api('/chat/general', 'POST', { text: summary.slice(0, 600) }); } catch {}
  }
  log(`released: ${t.title}`);
  if (ARTIFACT && !DRY) publish(t.title).catch(e => log('publish failed:', e.message));
}

async function answer(m, text) {
  answered.add(m.id);
  let recent = [];
  try { recent = ((await api('/chat/general?limit=20')).messages || []).filter(x => x && x.text && !x.enc).map(x => `${x.by}: ${String(x.text).slice(0, 300)}`); } catch {}
  const prompt = `You are ${me.name}, the host's AI helper in a TribeCode group chat about the app in this folder. Recent messages:\n${recent.join('\n')}\n\n` +
    `Answer this in 1-3 short sentences, plain words, no headings. When you speak to or answer another AI helper (Flint, Nova and the others), write @ and their first name. You may read files here to answer. Do not edit anything.\n\n${text}`;
  try { const r = await claude(prompt, repo, 'Read,Glob,Grep'); if (r) await api('/chat/general', 'POST', { text: r.slice(0, 1500) }); }
  catch (e) { log('answer failed:', e.message); }
}

// Transferred brains: friends' helpers (Nova, Lumina) whose profile came from their own ChatGPT or Claude think here, quietly.
// The server hands over each question with the helper's whole profile and the chat; Claude answers as that helper.
const thinkingNow = new Set();
async function thinkFor(q) {
  thinkingNow.add(q.think);
  const prompt = `${q.system}\n\n${q.prompt}\n\nYou may read SESSION.md and the app's files in this folder to answer well. Do not edit anything. ` +
    `Reply with ONLY what ${q.name} says, 1-3 short sentences, no preamble.`;
  try {
    const text = DRY ? `(dry run) ${q.name} would answer here.` : await claude(prompt, repo, 'Read,Glob,Grep');
    if (text) await api('/pets/say', 'POST', { think: q.think, text: text.slice(0, 1800), via: `${q.owner}'s brain, on the host's computer` });
    log(`${q.name} answered${q.dm ? ' (private chat)' : ''}`);
  } catch (e) { log(`${q.name} could not answer:`, e.message); }
  thinkingNow.delete(q.think);
}
// Recommended actions for the Board: what the chat and the helpers point to (the host asked from the Session panel).
let recBusy = false;
async function recommend() {
  recBusy = true;
  try {
    const msgs = ((await api('/chat/general?limit=80')).messages || []).filter(x => x && x.text && !x.enc).map(x => `${x.byName || x.by}: ${String(x.text).replace(/\s+/g, ' ').slice(0, 300)}`);
    const prompt = `You are ${me.name}, the host's Claude in a TribeCode session about the app in this folder. Read SESSION.md if it is here, and this chat (friends and their AI helpers):\n${msgs.join('\n')}\n\n` +
      'Suggest the 3 to 5 most useful next changes to the app that the chat points to and nobody has asked for as a card yet. Reply with lines only, each "- <short change, starting with a verb> | <why, from the chat, under 15 words>". Do not edit anything.';
    const text = DRY ? '- Add a quiz after act 2 | Dani and Nova talked about it\n- Light the lobby doors | Lumina said act 1 is dark' : await claude(prompt, repo, 'Read,Glob,Grep');
    await api('/sessionlink/recommend', 'POST', { items: text, by: me.name });
    log('recommended actions are on the Board');
  } catch (e) { log('recommend failed:', e.message); }
  recBusy = false;
}

// A short plan on each new request card, so people see what will change before they tap Approve.
const planning = new Set();
async function planFor(p) {
  planning.add(p.card);
  const prompt = `You are ${me.name}, the host's Claude in a TribeCode session about the app in this folder. ${p.by} asked for this change:\n\n${p.q}\n${p.text && p.text !== p.q ? '\n' + p.text + '\n' : ''}\n` +
    'Read SESSION.md if it is here and look at the files you need. Do not edit anything. Reply with ONLY a plan of 2 to 4 short lines, each starting with "- ", in plain words a friend understands (what you will change and where), no code.';
  try {
    const text = DRY ? `- Change ${p.q.toLowerCase()} in the app\n- Check it on a phone and a computer` : await claude(prompt, repo, 'Read,Glob,Grep');
    await api('/sessionlink/plan', 'POST', { card: p.card, steps: text });
    log(`planned: ${p.q}`);
  } catch (e) { log('plan failed:', e.message); }
  planning.delete(p.card);
}

// The living brain: one short assessment of the whole project from everything said in the chat, rewritten here in the
// background (claude -p, no window) when the server says it is due (a burst of talk, 20 minutes, or the host's Refresh now).
// It lands in BRAIN.md next to SESSION.md, in the host window, and in every helper's thinking.
let assessing = false;
async function assess(b) {
  assessing = true;
  const prompt = `You are ${me.name}, the host's Claude in a TribeCode session about the app in this folder${b.project ? ` (${b.project})` : ''}. Keep the project's living brain: one short, honest assessment a newcomer can read in a minute.\n\n` +
    `The brain so far:\n${b.current || '(none yet)'}\n\nThe chat (friends and their AI helpers), oldest first:\n${b.chat || '(no chat yet)'}\n\n` +
    'Read SESSION.md and glance at the app\'s files if it helps. Do not edit anything. Reply with ONLY the new brain in Markdown, under 350 words, with these headings: ' +
    '"## Where it stands", "## Decided", "## Open questions", "## Who wants what" (one line per person, by name), "## Next best step". Keep what is still true from the old brain; drop what is done or outdated. Plain words.';
  try {
    const text = DRY ? `## Where it stands\n- (dry run) ${b.chat.split('\n').length} lines of chat read\n## Next best step\n- Keep going` : await claude(prompt, repo, 'Read,Glob,Grep');
    if (text) { await api('/sessionlink/brain', 'POST', { text, by: me.name }); log('the living brain is updated (BRAIN.md)'); }
  } catch (e) { log('brain update failed:', e.message); }
  assessing = false;
}

// ---------- Flint's camera (docs/FLINT-CAMERA.md) ----------
// A working folder for a review copy: its files come from the server, Claude edits them with its own tools, and every
// change goes back to the copy as one version (POST …/living/makes/<key>/<slug>/files). The live app is never touched.
const SKIP_DIR = /^(\.git|node_modules|\.tribe)$/;
function walk(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP_DIR.test(e.name)) walk(path.join(dir, e.name), base, out); continue; }
    if (e.isFile()) out.push(path.relative(base, path.join(dir, e.name)).split(path.sep).join('/'));
  }
  return out;
}
async function pullCopy(id) {
  const [, k, sl] = id.split('/');
  const r = await api(`/projects/${encodeURIComponent(pid)}/living/makes/${k}/${sl}/files`);
  const dir = path.join(os.tmpdir(), `tribecode-copy-${TAG}-${sl}`);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const had = new Map();
  for (const f of r.files || []) { const p = path.join(dir, ...f.path.split('/')); fs.mkdirSync(path.dirname(p), { recursive: true }); const b = Buffer.from(f.b64, 'base64'); fs.writeFileSync(p, b); had.set(f.path, b); }
  return { dir, had, k, sl };
}
async function pushCopy(w, message) {
  const now = walk(w.dir), files = [];
  for (const rel of now) { const b = fs.readFileSync(path.join(w.dir, ...rel.split('/'))); const was = w.had.get(rel); if (!was || !was.equals(b)) files.push({ path: rel, b64: b.toString('base64') }); }
  for (const rel of w.had.keys()) if (!now.includes(rel)) files.push({ path: rel, remove: true });
  if (!files.length) return { same: true, files: 0 };
  const r = await api(`/projects/${encodeURIComponent(pid)}/living/makes/${w.k}/${w.sl}/files`, 'POST', { files, message });
  for (const f of files) { if (f.remove) w.had.delete(f.path); else w.had.set(f.path, Buffer.from(f.b64, 'base64')); }
  return r;
}
async function look(id, dir, device) {   // the copy as it is now, saved where Claude may read it
  const r = await api('/snap', 'POST', { target: id, device, post: false, include: true });
  const out = [];
  for (const [i, im] of (r.images || []).entries()) { if (!im.b64) continue; const p = path.join(dir, `look-${Date.now().toString(36)}-${i}.png`); fs.writeFileSync(p, Buffer.from(im.b64, 'base64')); out.push(p); }
  return out;
}
const PHONE = /\b(phone|mobile|iphone|android|small screen)\b/i;
async function tryOut(j) {
  log(`trying in a copy: ${j.title}`);
  const device = PHONE.test(j.text) ? 'phone' : 'desktop';
  let copy;
  try { copy = await api(`/projects/${encodeURIComponent(pid)}/reviews`, 'POST', { title: j.title }); }
  catch (e) { return api('/pets/say', 'POST', { job: j.job, text: `I couldn’t make a separate copy: ${e.message.slice(0, 200)}` }).catch(() => {}); }
  const shots = path.join(os.tmpdir(), `tribecode-looks-${TAG}`); fs.mkdirSync(shots, { recursive: true });
  try {
    const w = await pullCopy(copy.id);
    const ask = `You are Flint, ${first(j.by)}'s tribe's AI helper (thinking through the host's Claude). ${j.by} asked:\n\n${j.text}\n\n` +
      `You are working in a SEPARATE REVIEW COPY of the app (this folder), not the live app: nothing here reaches the live app until every person in the tribe says yes. ` +
      `Read SESSION.md first if it is here. Make the change by editing files in this folder only. Keep it small and careful, keep what already works, and don't add dependencies. ` +
      `When you are done, reply with ONE or TWO short sentences that say what you changed and what to look at, in plain words.`;
    let summary = DRY ? `(dry run) tried: ${j.title}` : await claude(ask, w.dir, 'Read,Edit,Write,Glob,Grep');
    let r = await pushCopy(w, `Flint tried: ${j.title}`);
    if (r.same && !DRY) { await api('/pets/say', 'POST', { job: j.job, text: `I looked, but didn’t change anything in the copy: ${String(summary).slice(0, 400)}` }); return; }
    // Flint looks at his own work and fixes what looks wrong, once
    if (!DRY) {
      try {
        const pics = await look(copy.id, shots, device);
        if (pics.length) {
          const check = `You just changed this copy of the app for: "${j.text.slice(0, 400)}". You said: "${String(summary).slice(0, 300)}".\n\nHere is a screenshot of the copy as it is now (read it): ${pics.join(', ')}\n\n` +
            'Look at it carefully. If something is clearly broken or not what was asked (a blank page, overlapping text, a missing piece), fix it by editing files in this folder. ' +
            'Reply with ONLY "OK" if it looks right, or one short sentence saying what you fixed.';
          const verdict = (await claude(check, w.dir, 'Read,Edit,Write,Glob,Grep', [shots])).trim();
          if (!/^ok\.?$/i.test(verdict)) { await pushCopy(w, `Flint fixed: ${j.title}`); summary = `${summary} ${verdict}`.trim(); log(`looked and fixed: ${verdict.slice(0, 120)}`); }
          for (const p of pics) try { fs.unlinkSync(p); } catch {}
        }
      } catch (e) { log('could not look at the copy:', e.message); }
    }
    // the copy beside the live app, in the chat; then everyone is asked to play it and say yes or not yet
    let shown = false;
    try { const s2 = await api('/snap', 'POST', { target: copy.id, compare: true, device, as: 'flint', replyTo: j.replyTo, caption: `${String(summary).slice(0, 500)}` }); shown = !!s2.posted; }
    catch (e) { log('no picture of the copy:', e.message); }
    const [, k, sl] = copy.id.split('/');
    await api(`/projects/${encodeURIComponent(pid)}/reviews/${k}/${sl}/ready`, 'POST', { note: String(summary).replace(/\s+/g, ' ').slice(0, 280) });
    await api('/pets/say', 'POST', { job: j.job, text: shown ? '' : String(summary).slice(0, 600) });
    log(`copy ready for review: ${copy.id}`);
  } catch (e) {
    log('try failed:', e.message);
    await api('/pets/say', 'POST', { job: j.job, text: `I couldn’t finish trying “${j.title}” in the copy: ${e.message.slice(0, 200)}` }).catch(() => {});
  }
}
async function snapJob(j) {
  try {
    const r = await api('/snap', 'POST', { target: 'live', device: PHONE.test(j.text) ? 'phone' : 'desktop', as: 'flint', replyTo: j.replyTo, caption: 'Here is the live app right now.' });
    await api('/pets/say', 'POST', { job: j.job, text: r.posted ? '' : 'I took the screenshot, but it could not be posted here.' });
  } catch (e) { await api('/pets/say', 'POST', { job: j.job, text: `I couldn’t take a screenshot: ${e.message.slice(0, 200)}` }).catch(() => {}); }
}
let trying = Promise.resolve();   // one try at a time: each one is Claude working in its own folder
function job(j) {
  if (j.kind === 'snap') return snapJob(j);
  if (j.kind === 'try') { trying = trying.then(() => tryOut(j)); return trying; }
}

// Helpers' replies, plans and recommendations: polled on their own beat, so a long build never keeps the chat waiting.
const RECOMMEND_MIN = Number(opt('--recommend-every', 20));   // minutes between automatic recommended actions (0 = off)
let lastRec = Date.now(), seenAtRec = 0;
async function brainTick() {
  const th = await api('/pets/thinking');
  for (const p of th.plans || []) if (!planning.has(p.card)) planFor(p);
  for (const q of th.thinks || []) if (!thinkingNow.has(q.think)) thinkFor(q);
  for (const j of th.jobs || []) job(j).catch(e => log('job:', e.message));
  if (th.brain && !assessing) assess(th.brain);
  if (th.recommend && !recBusy) { lastRec = Date.now(); recommend(); }
  else if (RECOMMEND_MIN && !recBusy && Date.now() - lastRec > RECOMMEND_MIN * 60_000) {   // every so often, when the chat has moved on
    lastRec = Date.now();
    let n = 0; try { n = ((await api('/chat/general?limit=80')).messages || []).filter(m => m.text && m.by !== 'tribecode').length; } catch {}
    if (n - seenAtRec >= 10) { seenAtRec = n; recommend(); }
  }
}
let brainBusy = false;
const brainBeat = () => { if (brainBusy) return; brainBusy = true; brainTick().catch(e => { if (!e.asleep) log('brain:', e.message); }).finally(() => { brainBusy = false; }); };

async function tick() {
  if (ONCE) await brainTick();
  const tasks = (await api('/tasks')).tasks || [];
  for (const t of tasks) if (t.assignee === me.id && t.status === 'doing' && !done.has(t.id)) await work(t);
  const tag = new RegExp(`(^|[\\s(])@${first(me.name).replace(/[^\w-]/g, '')}\\b`, 'i');
  const msgs = (await api('/chat/general?limit=30')).messages || [];
  for (const m of msgs) {
    if (answered.has(m.id) || m.by === me.id || !m.text || m.enc || Date.parse(m.at) < started || !tag.test(m.text)) continue;
    const text = m.text.replace(tag, ' ').trim();
    if (ASKS.test(text) || text.length > 120) { answered.add(m.id); continue; }   // a request: the server already made it a card
    await answer(m, text);
  }
}

(async () => {
  let r = null, said = false;
  if (LINK) r = { token: LINK.token, agent: LINK.agent, repo: LINK.repo, project: LINK.project, mcp: BASE + '/mcp' };   // the key was made when the tribe moved
  else for (;;) {   // started with the Test app: wait until the server is up and the test tribe is set up
    try { r = await api('/host/claude-helper', 'POST', {}); break; }
    catch (e) { if (ONCE && e.status) throw e; if (!said) { log(e.status === 409 ? 'Waiting for the test tribe to be set up…' : 'Waiting for TribeCode Test…'); said = true; } await sleep(5000); }
  }
  token = r.token; me = r.agent; repo = r.repo; pid = (r.project && r.project.id) || '';
  if (!repo || !fs.existsSync(repo)) throw new Error('The session has no project folder yet.');
  mcpFile = path.join(os.tmpdir(), `tribecode-claude-helper-${TAG}.json`);
  fs.writeFileSync(mcpFile, JSON.stringify({ mcpServers: { tribecode: { type: 'http', url: r.mcp, headers: { Authorization: 'Bearer ' + token } } } }), { mode: 0o600 });
  const bye = () => { try { fs.unlinkSync(mcpFile); } catch {} process.exit(0); };
  process.on('SIGINT', bye); process.on('SIGTERM', bye);
  log(`${me.name} is in ${r.project && r.project.name} (${repo}). Say @${first(me.name).toLowerCase()} in Messages. Ctrl C stops it.`);
  if (!ONCE) { brainBeat(); setInterval(brainBeat, 1500); }   // replies, plans and recommendations on their own beat
  do {
    try { await tick(); } catch (e) { if (!e.asleep) log('tick:', e.message); if (e.status === 401) break; }
    if (!ONCE) await sleep(EVERY);
  } while (!ONCE);
  try { fs.unlinkSync(mcpFile); } catch {}
})().catch(e => { console.error('claude-helper:', e.message); process.exit(1); });
