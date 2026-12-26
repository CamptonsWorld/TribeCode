// A copy of the tribe in one file (fix/p12-copies): "Save on this computer", "Send a copy" and "Move to the cloud".
//   GET  /api/tribe/folder               -> { path, canOpen, movedTo, unsavedSince } where this tribe is kept (canOpen: asked on
//                                          that computer), where it went, and since when TribeCode Cloud can't save it
//   POST /api/tribe/folder/open          host, on that computer: opens the folder in Explorer / Finder
//   PUT  /api/tribe/moved {url}          host: this tribe moved to url (https); everyone who opens it here sees a banner
//   GET /api/tribe/copy[?one=<project id>]  -> a .tribe file (JSON): the projects this person can see, archived ones too, with
//                                          their tasks, docs, vision, project chat, comments, bugs, ideas and the rest of the Work
//                                          board, dates and designs (website, phone app, motion graphics); in a copy of the whole
//                                          tribe also this person's own reminders. who: whose copy it is, "me" in it is them;
//                                          codeLeftOut: [name] of the projects whose code stays where it is
//   GET /api/tribe/copy?one=<id>&code=1     host: the same project for "Move it to the cloud" (app/ui/tribecopy.js), with its
//                                          code: { files: { path: text | { b64 } }, left: [path], github, from: { path: git id } }
// It never carries keys, tokens, passwords or direct messages: DMs live in their own store and are not read here, design
// fields named like a secret are dropped and secret-looking strings (ghp_…, sk-…, Bearer …) are blanked in every text.
// Opening a file goes through POST /api/import/solo (server/soloimport.js), which re-validates everything: a file is data.
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { walk } = require('./cloudlink');
const { githubOf } = require('./look');
const moving = require('../app/ui/both/moving.js');

const FORMAT = 'tribecode-tribe';
const SECRET_KEY = /token|secret|password|passwd|api[-_]?key|private[-_]?key|cookie|session|auth/i;
const SECRET_TEXT = /\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{16,}|xox[abpr]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|Bearer\s+[A-Za-z0-9._-]{16,})\b/g;
const scrubText = s => String(s == null ? '' : s).replace(SECRET_TEXT, '[removed]');
function scrub(v, depth = 0) {
  if (depth > 40) return null;
  if (typeof v === 'string') return scrubText(v);
  if (Array.isArray(v)) return v.map(x => scrub(x, depth + 1));
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) if (!SECRET_KEY.test(k)) o[k] = scrub(x, depth + 1); return o; }
  return v;
}

// What a copy holds of one project. The place it is opened in takes it in parts (server/soloimport.js).
const KEEP = { tasks: 3000, docs: 600, motion: 100, chat: 1500, chatAll: 20000 };
// A project's code on its way to another place: plain files only. Hidden files (.env, .git, an agent's settings), keys and
// installs stay; files over the limits are named in `left`, so the person hears about them.
const CODE = { files: 2000, file: 4 << 20, all: 24 << 20 };
const KEYFILE = /^(id_(rsa|dsa|ecdsa|ed25519)(\.pub)?|.*\.(pem|key|p12|pfx|keystore|jks|kdbx|asc|gpg|ppk)|credentials(\..*)?|secrets?(\..*)?)$/i;   // the names Files keeps out too (server/files.js)
const plainPath = f => f === '.gitignore' || (f.length <= 240 && f.split('/').every(x => !x.startsWith('.') && x !== 'node_modules') && !KEYFILE.test(path.posix.basename(f)));
const real = d => { try { return fs.realpathSync(d); } catch { return path.resolve(d); } };

module.exports = function tribeCopy({ P, W = null, store, docs, docsx = null, pins = () => null, board = null, pinIds = () => [], parts = () => ({}), loadTasks, siteDesign, appCreator, motionStudio, tribe, nameOf, slug, root = '', isLocal = () => false, saveTribe = () => {}, broadcast = () => {}, unsavedSince = () => 0 }) {
  const display = d => { const h = os.homedir(); return h && d.startsWith(h) ? '~' + d.slice(h.length) : d; };
  function reveal(dir) {
    if (process.env.TRIBE_NO_REVEAL) return false;
    const cmd = process.platform === 'win32' ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open';
    try { const c = spawn(cmd, [dir], { detached: true, stdio: 'ignore' }); c.on('error', () => {}); c.unref(); return true; } catch { return false; }
  }
  const readVision = () => { try { return fs.readFileSync(store.p('VISION.md'), 'utf8'); } catch { return ''; } };
  // Every page after the one it is under, otherwise the newest last: the place that opens the copy writes them in this order.
  function inOrder(list) {
    const left = new Map(list.map(d => [d.slug, d])), out = [];
    const add = d => { if (!left.delete(d.slug)) return; if (left.has(d.parent)) add(left.get(d.parent)); out.push(d); };
    list.forEach(add); return out;
  }
  function build(me, only, { whole = false } = {}) {
    const list = only ? [P.get(only)].filter(p => p && P.canSee(me, p.id)) : [...new Set([...P.visibleTo(me), ...P.all().filter(p => p.archived && P.canSee(me, p.id))])];
    const by = id => (id === me.id ? 'me' : id === 'tribecode' || id === 'flint' ? id : 'friend');
    const projects = list.map(p => {
      const out = { key: p.id, name: p.name, emoji: p.emoji || '', color: p.color, bio: scrubText(p.bio || ''), ...(p.archived ? { archived: true } : {}) };
      const some = (k, v) => { if (moving.count(v)) out[k] = scrub(v); };
      P.inProject(p.id, () => {
        const channel = P.channelOf(p.id), whose = t => (t.assignee && t.assignee !== me.id && t.status !== 'done' ? `${nameOf(t.assignee)} had this task.` : '');   // they join the new place as somebody new
        out.vision = scrubText(readVision());
        out.tasks = loadTasks().slice(0, KEEP.tasks).map(t => ({ id: t.id, created: t.created, updated: t.updated, title: scrubText(t.title), status: t.status, body: scrubText([t.body, whose(t)].filter(Boolean).join('\n\n')), due: t.due || null, type: t.type, doer: t.doer, subtasks: Array.isArray(t.subtasks) ? t.subtasks.map(s => ({ t: scrubText(s && s.t), done: !!(s && s.done) })) : undefined, labels: Array.isArray(t.labels) ? t.labels.map(scrubText) : undefined, ...(t.assignee === me.id ? { mine: true } : {}) }));
        out.docs = inOrder(docs.list().slice(0, KEEP.docs).reverse()).map(d => { const r = docs.read(d.slug), said = docsx ? docsx.pack(d.slug, me) : []; return { slug: d.slug, title: scrubText(d.title), body: scrubText((r && r.body) || ''), created: d.created, updated: d.updated, ...(d.kind ? { kind: d.kind } : {}), ...(d.pinned ? { pinned: true } : {}), ...(d.parent ? { parent: d.parent } : {}), ...(said.length ? { comments: scrub(said) } : {}) }; });
        out.chat = store.readJSONL(`chat/${channel}.jsonl`, whole ? KEEP.chatAll : KEEP.chat).filter(m => m && m.text && !m.deleted)
          .map(m => ({ ...scrub(moving.beside(m, me, nameOf)), by: by(m.by), name: m.by === me.id ? '' : nameOf(m.by), at: m.at, text: scrubText(m.text) }));
        some('pinned', pinIds(channel)); some('pins', pins() && pins().pack(p.id, me));
        const { ideas, milestones } = board ? board.pack(me) : {}; some('ideas', ideas); some('milestones', milestones);
        some('work', moving.pack(parts(), me, { own: !only || whole }));
      });
      const designs = {};
      try { const s = siteDesign.load(p.id); const c = s && (s.config || s); if (c && typeof c === 'object' && Object.keys(c).length) designs.site = scrub(c); } catch {}
      try { const a = appCreator.load(p.id); if (a) designs.app = scrub(a); } catch {}
      try { const ms = motionStudio.list(p.id); if (ms.length) designs.motion = Object.fromEntries(ms.slice(0, KEEP.motion).map(x => [x.key, scrub((motionStudio.read(p.id, x.key) || {}).doc)]).filter(([, d]) => d)); } catch {}
      if (Object.keys(designs).length) out.designs = designs;
      return out;
    });
    return { format: FORMAT, version: 1, saved: new Date().toISOString(), who: me.name, tribe: { name: tribe().name }, projects };
  }
  // A file for keeping has no code in it: it says so, and whose, so that nobody finds out later (app/ui/tribecopy.js)
  const codeIn = p => { try { return !!p.repo && fs.readdirSync(path.resolve(p.repo)).some(f => !f.startsWith('.') && !/^(README|VISION)\.md$/i.test(f)); } catch { return false; } };
  // A project's code as it is in its folder now, edits that were never committed included: what git would keep, or every
  // file of a folder without git. Links are not followed, and when the folder also holds the tribe's own data (chats,
  // private messages) that part is never read. from: the git ids GitHub had, so the new place can tell an edit that was
  // never sent from a change made on GitHub since (server/flintfree.js bring).
  async function codeOf(p) {
    const repo = p.repo ? path.resolve(p.repo) : ''; if (!repo || !fs.existsSync(repo)) return null;
    const isRepo = !!(W && W.isRepo(repo)), git = async (...a) => { const r = await W.git(a, repo, { timeout: 120_000 }); return r.code ? '' : r.out; };
    const rel = path.relative(real(repo), real(root)).split(path.sep).join('/'), data = rel.startsWith('..') || path.isAbsolute(rel) ? null : rel;
    const names = [...new Set(isRepo ? (await git('ls-files', '-z', '--cached', '--others', '--exclude-standard')).split('\0').filter(Boolean) : walk(repo))].filter(f => !data || !(f + '/').startsWith(data + '/'));
    const lf = isRepo && /^(true|input)$/.test(await git('config', '--get', 'core.autocrlf'));   // Windows: the files here have CRLF, git and GitHub keep LF
    const files = {}, left = []; let n = 0, all = 0;
    const first = f => (/^(README|VISION)\.md$/i.test(f) ? 0 : 1);   // the project's own words go first, before the new place writes some
    for (const f of names.sort((a, b) => first(a) - first(b) || (a < b ? -1 : 1))) {
      const abs = path.join(repo, ...f.split('/')); let st; try { st = fs.lstatSync(abs); } catch { continue; }   // deleted here, still in git
      if (data === '' || !plainPath(f) || !st.isFile() || st.size > CODE.file || all + st.size > CODE.all || n >= CODE.files) { left.push(f); continue; }
      let buf; try { buf = fs.readFileSync(abs); } catch { left.push(f); continue; }
      const text = buf.toString('utf8'), plain = !text.includes('\0') && Buffer.from(text, 'utf8').equals(buf);
      files[f] = plain ? (lf ? text.replace(/\r\n/g, '\n') : text) : { b64: buf.toString('base64') }; n++; all += buf.length;
    }
    const out = { files, left }, gh = isRepo ? githubOf(await W.remoteOf(repo)) : null; if (!gh) return out;
    out.github = `${gh.owner}/${gh.repo}`; out.from = {};
    const branch = await git('rev-parse', '--abbrev-ref', 'HEAD');
    for (const ref of ['origin/HEAD', `origin/${branch}`, 'origin/main', 'origin/master']) {
      const tree = await git('ls-tree', '-r', '-z', ref); if (!tree) continue;
      for (const line of tree.split('\0')) { const m = /^\d+ blob ([0-9a-f]{40})\t([^]+)$/.exec(line); if (m) out.from[m[2]] = m[1]; }
      break;
    }
    return out;
  }
  async function route(req, res, { m, me, url, send, fail, c, readBody }) {
    if (c === 'folder' || c === 'folder/open') {
      if (!me || me.role === 'guest') return fail(res, 403, 'join the tribe first');
      const local = !!(req && isLocal(req));
      if (m === 'GET') return send(res, 200, { path: display(root), canOpen: local && me.role === 'host', name: tribe().name, movedTo: tribe().movedTo || '', unsavedSince: unsavedSince() });
      if (m === 'POST' && c === 'folder/open') { if (!local || me.role !== 'host') return fail(res, 403, 'open the folder on the computer that keeps the tribe'); return send(res, 200, { path: display(root), revealed: reveal(root) }); }
      return fail(res, 405, 'not here');
    }
    if (c === 'moved') {
      if (m !== 'PUT') return fail(res, 405, 'PUT only');
      if (!me || me.role !== 'host') return fail(res, 403, 'only the host can say where the tribe moved');
      const b = await readBody(req, 4096), u = String((b && b.url) || '').trim().slice(0, 300);
      if (u && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(u)) return fail(res, 400, 'the new address starts with https://');
      const t = tribe(); if (u) t.movedTo = u; else delete t.movedTo; saveTribe(t); broadcast({ type: 'tribe', tribe: t });
      return send(res, 200, { ok: true, movedTo: u });
    }
    if (m !== 'GET') return fail(res, 405, 'GET only');
    if (!me || me.role === 'guest') return fail(res, 403, 'join the tribe to save a copy');
    const only = url && url.searchParams.get('one');
    if (only && !P.canSee(me, only)) return fail(res, 404, 'project not found');
    const code = !!(only && url.searchParams.get('code') === '1');
    if (code && me.role !== 'host') return fail(res, 403, 'only the host can move the tribe');
    const copy = build(me, only || '', { whole: code });
    if (code && copy.projects[0]) copy.projects[0].code = await codeOf(P.get(only));
    else { const left = copy.projects.map(x => P.get(x.key)).filter(codeIn).map(p => p.name); if (left.length) copy.codeLeftOut = left; }
    const name = `${slug(only ? (P.get(only) || {}).name || 'project' : tribe().name) || 'tribe'}.tribe`;
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(copy));
  }
  return { route, build };
};
module.exports.scrub = scrub;
module.exports.FORMAT = FORMAT;
