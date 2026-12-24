// Versions, in one place (feat/folder-sync): a timeline of a project's saves and ships with who, when, the message and
// the files, and what you can do with each one: see the diff, restore a file, restore the whole project (always as a new
// version, never by throwing anything away), name it ("v1 demo"), compare two, download one as a zip.
//
// Where the history lives: the project's own git when its folder has .git; a plain folder (no .git) gets a private
// history in <folder>/.tribe/history (its own git dir; the user's folder never becomes a git repo and .tribe/ never
// ships). Plain-folder saves are recorded by themselves: TribeCode's own writes and outside edits (folderhome's watcher).
//
// HTTP (project :id, members who can see it; changes need write access):
//   GET  /api/projects/:id/versions                     { kind, list, dirty, tags }
//   POST /api/projects/:id/versions                     { message }  save a version now
//   GET  /api/projects/:id/versions/compare?a=&b=        files + diff between two versions (b defaults to now)
//   GET  /api/projects/:id/versions/:sha                 files changed in that version
//   GET  /api/projects/:id/versions/:sha/diff?path=      the diff of that version (one file or all)
//   POST /api/projects/:id/versions/:sha/restore-file   { path }
//   POST /api/projects/:id/versions/:sha/restore        the whole project as it was, as a new version
//   POST /api/projects/:id/versions/:sha/undo           takes back what that one version changed and keeps everything after it
//                                                       (409 when the same lines changed since; nothing is touched then)
//   POST /api/projects/:id/versions/:sha/tag            { name }   ("" removes the name)
//   GET  /api/projects/:id/versions/:sha/zip            that version as a zip
//   GET  /api/projects/:id/versions/:sha/tar            the same as a tar (:sha may be "latest") (a friend's "Keep a copy on this computer")
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { run, gitName } = require('./gitutil');

const SAVE_MS = Number(process.env.TRIBE_VERSIONS_SAVE_MS) || 3000;
const fail = (status, msg) => Object.assign(new Error(msg), { status });
const SHA = /^[0-9a-f]{4,40}$/;

module.exports = function versions({ P, W, perms, broadcast, nameOf, syncLog = () => [], plainDir = () => null, canRestore = () => true, canUndo = canRestore, onUndo = () => {}, serial = (pid, fn) => fn(), log = () => {} }) {
  const writer = (me, pid) => !!me && !['spectator', 'guest'].includes(me.role) && P.canSee(me, pid);
  // which git, and how to call it
  // p15: a project with no folder and no code still keeps a private history where its design files are written
  // (designfiles.js home: the code folder, else <tribe>/projects/<id>): made by the living repo (living.js, o.plain),
  // shown here once it exists.
  function where(pid, o = {}) {
    const p = P.get(pid); if (!p) return null;
    if (p.repo && fs.existsSync(p.repo)) {
      const dir = p.repo;
      if (W.isRepo(dir)) return { kind: 'git', dir, pre: [] };
      if (p.folder) { const gd = path.join(dir, '.tribe', 'history'); return { kind: 'history', dir, gd, pre: ['--git-dir', gd, '--work-tree', dir] }; }
    }
    const dir = (p.repo && fs.existsSync(p.repo) && p.repo) || plainDir(pid);
    if (!dir || !fs.existsSync(dir)) return null;
    const gd = path.join(dir, '.tribe', 'history');
    if (!o.plain && !fs.existsSync(path.join(gd, 'HEAD'))) return null;
    return { kind: 'history', dir, gd, pre: ['--git-dir', gd, '--work-tree', dir] };
  }
  async function git(w, args, o = {}) { const r = await run('git', [...w.pre, ...args], { cwd: w.dir, timeout: o.timeout || 60_000, env: { GIT_TERMINAL_PROMPT: '0' } }); return r; }
  async function must(w, args) { const r = await git(w, args); if (r.code) throw fail(422, (r.err || r.out || 'git failed').split('\n')[0]); return r.out; }
  async function ensure(w) {
    const ex = w.kind === 'history' ? path.join(w.gd, 'info', 'exclude') : path.join(w.dir, '.git', 'info', 'exclude');
    if (w.kind === 'history' && !fs.existsSync(path.join(w.gd, 'HEAD'))) {
      fs.mkdirSync(w.gd, { recursive: true });
      const r = await run('git', ['init', '-q', '--bare', '-b', 'main', w.gd], { cwd: w.dir }); if (r.code) throw fail(422, 'Couldn’t start the history: ' + (r.err || '').split('\n')[0]);
      await must(w, ['config', 'core.bare', 'false']);
    }
    try { fs.mkdirSync(path.dirname(ex), { recursive: true }); const t = fs.existsSync(ex) ? fs.readFileSync(ex, 'utf8') : ''; const add = ['/.tribe/', '/.trees/', ...(w.kind === 'history' ? ['node_modules/', '.DS_Store'] : [])].filter(x => !t.split('\n').includes(x)); if (add.length) fs.appendFileSync(ex, (t && !t.endsWith('\n') ? '\n' : '') + add.join('\n') + '\n'); } catch {}
  }
  const ident = me => ['-c', `user.name=${String((me && me.name) || 'TribeCode').replace(/[<>\n]/g, '').slice(0, 64)}`, '-c', `user.email=${me && me.id ? (W.emailOf ? W.emailOf(me) : 'tribe@users.noreply.tribecode') : 'bot@users.noreply.tribecode'}`];
  async function snapshot(pid, me, message) {
    const w = where(pid); if (!w) throw fail(400, 'This project has no folder or code repository yet, so there is no history to keep.');
    await ensure(w);
    await must(w, ['add', '-A']);   // .tribe/ is in info/exclude
    if ((await git(w, ['diff', '--cached', '--quiet'])).code === 0) return null;
    await must(w, [...ident(me), 'commit', '-q', '-m', String(message || 'Saved').slice(0, 300)]);
    broadcast({ type: 'versions', project: pid });
    return (await must(w, ['rev-parse', 'HEAD'])).slice(0, 40);
  }
  // plain folders: every save (TribeCode's or another editor's) becomes a version a few seconds later. It waits its turn
  // (serial, living.js), or it would take the files of a restore that is half done as a save of its own.
  const timers = new Map();
  function onSave(pid, files) {
    const w = where(pid); if (!w || w.kind !== 'history') return;
    clearTimeout(timers.get(pid));
    timers.set(pid, setTimeout(() => { timers.delete(pid); serial(pid, () => snapshot(pid, null, files && files.length === 1 ? `Saved ${files[0]}` : `Saved ${files ? files.length : ''} files`.replace('  ', ' '))).catch(e => log('versions: ' + e.message)); }, SAVE_MS));
  }

  async function list(pid, rel) {
    const w = where(pid); if (!w) return { kind: null, list: [], dirty: 0, tags: [] };
    await ensure(w);
    const head = await git(w, ['rev-parse', '--verify', '--quiet', 'HEAD']);
    const dirty = (await git(w, ['status', '--porcelain', '--', '.', ':(exclude).tribe'])).out.split('\n').filter(Boolean).length;
    if (head.code) return { kind: w.kind, list: [], dirty, tags: [] };
    const r = await git(w, ['log', '-200', '--shortstat', '--format=%x1e%H%x1f%an%x1f%aI%x1f%s%x1f%ae%x1f%(trailers:key=Tribe-By,valueonly,separator=%x2c)%x1f%P%x1f%(trailers:key=Tribe-Undo,valueonly,separator=%x2c)', ...(rel ? ['--', relOk(rel)] : [])]);
    const tags = await tagList(w);
    const shipped = new Map(syncLog(pid).filter(e => e.sha).map(e => [e.sha.slice(0, 40), e]));
    const list = r.out.split('\x1e').filter(x => x.trim()).map(chunk => {
      const [line, ...rest] = chunk.trim().split('\n'); const [sha, author, at, subject, email, by, parents, undo] = line.split('\x1f');
      const st = rest.join(' '), n = Number((st.match(/(\d+) files? changed/) || [])[1] || 0);
      const s = shipped.get(sha);
      return { sha, short: sha.slice(0, 7), author, email: email || '', by: (by || '').trim(), undo: SHA.test((undo || '').trim()) ? undo.trim() : '', first: !String(parents || '').trim(), merge: String(parents || '').trim().split(' ').length > 1, at, message: subject, files: n, tags: tags.filter(t => t.sha === sha).map(t => t.label), shipped: s ? { why: s.why, pr: s.pr || null } : null };
    });
    // newest first: an undo counts unless it was itself taken back later
    const gone = new Set(); for (const v of list) if (v.undo && !gone.has(v.sha)) gone.add(v.undo);
    for (const v of list) v.undone = gone.has(v.sha);
    return { kind: w.kind, list, dirty, tags };
  }
  async function tagList(w) {
    const r = await git(w, ['for-each-ref', 'refs/tags', '--format=%(refname:short)%1f%(*objectname)%1f%(objectname)%1f%(contents:subject)']);
    return r.out.split('\n').filter(Boolean).map(l => { const [ref, peeled, obj, subj] = l.split('\x1f'); return { ref, sha: peeled || obj, label: subj || ref }; });
  }
  async function resolveSha(w, s) { if (!SHA.test(String(s || ''))) throw fail(400, 'not a version'); const r = await git(w, ['rev-parse', '--verify', '--quiet', `${s}^{commit}`]); if (r.code) throw fail(404, 'no such version'); return r.out.trim(); }
  async function filesOf(w, sha, base) {
    const r = await git(w, base ? ['diff', '--numstat', base, sha, '--', '.', ':(exclude).tribe'] : ['show', '--numstat', '--format=', '--root', sha]);
    return r.out.split('\n').filter(Boolean).map(l => { const [a, d, ...p] = l.split('\t'); return { path: p.join('\t'), add: Number(a) || 0, del: Number(d) || 0 }; }).slice(0, 500);
  }
  const relOk = rel => { const r = String(rel || '').replace(/\\/g, '/'); if (!r || r.includes('\0') || r.startsWith('/') || r.split('/').some(x => x === '..' || gitName(x) || x === '.tribe')) throw fail(400, 'bad path'); return r; };
  async function diff(w, sha, rel, base) {
    const args = base ? ['diff', base, sha] : ['show', '--format=', '--root', sha];
    const r = await git(w, [...args, '--', ...(rel ? [relOk(rel)] : ['.', ':(exclude).tribe'])]);
    return r.out.length > 400_000 ? r.out.slice(0, 400_000) + '\n… (cut: too long to show)' : r.out;
  }
  async function restoreFile(pid, sha, rel, me) {
    const w = where(pid); await ensure(w); const s = await resolveSha(w, sha); const r = relOk(rel);
    const blob = await git(w, ['cat-file', '-e', `${s}:${r}`]); if (blob.code) throw fail(404, 'That file isn’t in this version.');
    await snapshot(pid, me, `Before restoring ${r}`).catch(() => null);   // what's there now stays in the history
    const full = path.join(w.dir, ...r.split('/'));
    for (let cur = path.dirname(full); cur.startsWith(w.dir) && cur !== w.dir; cur = path.dirname(cur)) { try { if (fs.lstatSync(cur).isSymbolicLink()) throw fail(400, 'That path goes through a link.'); } catch (e) { if (e.status) throw e; } }
    try { if (fs.lstatSync(full).isSymbolicLink()) throw fail(400, 'That file is a link.'); } catch (e) { if (e.status) throw e; }
    await must(w, ['checkout', s, '--', r]);
    const made = await snapshot(pid, me, `Restore ${r} from ${s.slice(0, 7)}`);
    return { restored: r, version: made };
  }
  async function restoreAll(pid, sha, me) {
    const w = where(pid); await ensure(w); const s = await resolveSha(w, sha);
    await snapshot(pid, me, 'Before restoring an earlier version').catch(() => null);
    const msg = (await git(w, ['log', '-1', '--format=%s', s])).out;
    await must(w, ['read-tree', '-u', '--reset', s]);   // the files of that version; the history keeps everything after it
    const made = await snapshot(pid, me, `Restore the project to ${s.slice(0, 7)} (“${msg.slice(0, 80)}”)`);
    return { version: made || (await must(w, ['rev-parse', 'HEAD'])), from: s };
  }
  // One version taken back, everything after it kept. git checks the whole change first and touches nothing unless all of it fits.
  async function undo(pid, sha, me) {
    const w = where(pid); await ensure(w); const s = await resolveSha(w, sha);
    const [parents, title] = (await must(w, ['log', '-1', '--format=%P%x1f%s', s])).split('\x1f'), up = parents.trim().split(' ').filter(Boolean);
    if (!up.length) throw fail(409, 'This is the first version, so there is nothing before it to go back to.');
    if (up.length > 1) throw fail(409, 'This version put two lines of work together. Open History and restore the one you want.');
    if ((await git(w, ['merge-base', '--is-ancestor', s, 'HEAD'])).code) throw fail(409, 'This change is not in the project’s main version.');
    await snapshot(pid, me, 'Before undoing a change').catch(() => null);   // what's there now stays in the history
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tribe-undo-')), patch = path.join(tmp, 'change.patch');
    try {
      await must(w, ['diff', '--binary', '--full-index', '--no-renames', '--no-ext-diff', '--no-textconv', '--no-color', '--src-prefix=a/', '--dst-prefix=b/', `--output=${patch}`, up[0], s, '--', '.', ':(exclude).tribe']);
      if (!fs.statSync(patch).size) throw fail(409, 'That version changed no files.');
      if ((await git(w, ['apply', '-R', '--index', '--whitespace=nowarn', '--check', patch])).code) throw fail(409, 'The same lines changed again since then, so this can’t be taken back by itself. Open the differences and restore the files you want.');
      await must(w, ['apply', '-R', '--index', '--whitespace=nowarn', patch]);
      try { await must(w, [...ident(me), 'commit', '-q', '-m', `Undo “${title.slice(0, 200)}”`, '-m', `Tribe-Undo: ${s}`]); }
      catch (e) { await git(w, ['apply', '--index', '--whitespace=nowarn', patch]); throw e; }   // it couldn't be saved: the files go back to how they were
    } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} }
    broadcast({ type: 'versions', project: pid });
    try { onUndo(pid, { sha: s, title, by: (await git(w, ['log', '-1', '--format=%(trailers:key=Tribe-By,valueonly,separator=%x2c)', s])).out.trim() }, me); } catch (e) { log('versions undo: ' + e.message); }
    return { undone: s, version: await must(w, ['rev-parse', 'HEAD']) };
  }
  async function tag(pid, sha, name, me) {
    const w = where(pid); await ensure(w); const s = await resolveSha(w, sha);
    const label = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    for (const t of (await tagList(w)).filter(t => t.sha === s)) await git(w, ['tag', '-d', t.ref]);
    if (!label) return { tags: [] };
    let ref = label.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$|\.\.+/g, '').slice(0, 40) || 'version';
    if ((await tagList(w)).some(t => t.ref === ref)) ref += '-' + s.slice(0, 7);
    await must(w, [...ident(me), 'tag', '-a', ref, '-m', label, s]);
    broadcast({ type: 'versions', project: pid });
    return { tags: [label], ref };
  }
  // a plain tar of the same, for a friend's desktop app to keep a real copy of the files (server/tribefolder.js save-files)
  function tar(w, sha, res, name) {
    res.writeHead(200, { 'Content-Type': 'application/x-tar', 'Content-Disposition': `attachment; filename="${name}-${sha.slice(0, 7)}.tar"`, 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', 'X-Version': sha });
    const p = spawn('git', [...w.pre, 'archive', '--format=tar', sha, '--', '.', ':(exclude).tribe'], { cwd: w.dir, windowsHide: true });
    p.stdout.pipe(res); p.on('error', () => res.destroy()); p.on('close', code => { if (code) res.destroy(); });
  }
  function zip(w, sha, res, name) {
    res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${name}-${sha.slice(0, 7)}.zip"`, 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
    const p = spawn('git', [...w.pre, 'archive', '--format=zip', sha, '--', '.', ':(exclude).tribe'], { cwd: w.dir, windowsHide: true });
    p.stdout.pipe(res); p.on('error', () => res.destroy()); p.on('close', code => { if (code) res.destroy(); });
  }

  async function route(req, res, { m, b, c, parts, me, url, readBody, send, fail: f }) {
    if (c !== 'versions') return null;
    if (!me) return f(res, 401, 'not a member of this tribe');
    const p = P.get(b); if (!p || !P.canSee(me, b)) return f(res, 404, 'project not found');
    const sub = parts[3], act = parts[4];
    try {
      if (!sub && m === 'GET') return send(res, 200, await list(b, url.searchParams.get('path')));
      const w = where(b); if (!w) return f(res, 400, 'This project has no folder or code repository yet, so there is no history to keep.');
      await ensure(w);
      const needW = () => { if (!writer(me, b)) throw fail(403, 'read-only'); };
      if (!sub && m === 'POST') { needW(); if (!canRestore(me, b)) throw fail(403, 'Only a lead saves a version of the main copy here.'); const body = await readBody(req); const v = await serial(b, () => snapshot(b, me, body.message || `Saved by ${me.name}`)); return send(res, 200, { version: v, note: v ? null : 'Nothing changed since the last version.' }); }
      if (sub === 'compare' && m === 'GET') {
        const a = await resolveSha(w, url.searchParams.get('a')), bb = url.searchParams.get('b') ? await resolveSha(w, url.searchParams.get('b')) : null;
        if (bb) return send(res, 200, { a, b: bb, files: await filesOf(w, bb, a), diff: await diff(w, bb, url.searchParams.get('path'), a) });
        const r = await git(w, ['diff', a, '--', ...(url.searchParams.get('path') ? [relOk(url.searchParams.get('path'))] : ['.', ':(exclude).tribe'])]);
        const ns = await git(w, ['diff', '--numstat', a, '--', '.', ':(exclude).tribe']);
        return send(res, 200, { a, b: null, files: ns.out.split('\n').filter(Boolean).map(l => { const [x, y, ...q] = l.split('\t'); return { path: q.join('\t'), add: Number(x) || 0, del: Number(y) || 0 }; }), diff: r.out.slice(0, 400_000) });
      }
      const sha = sub === 'latest' && act === 'tar' ? await resolveSha(w, ((await git(w, ['rev-parse', '--verify', '--quiet', 'HEAD^{commit}'])).out.trim()) || 'none') : await resolveSha(w, sub);   // "latest": what a friend's copy takes
      if (!act && m === 'GET') { const info = (await git(w, ['log', '-1', '--format=%an%x1f%aI%x1f%s%x1f%b', sha])).out.split('\x1f'); return send(res, 200, { sha, author: info[0], at: info[1], message: info[2], body: info[3] || '', files: await filesOf(w, sha) }); }
      if (act === 'diff' && m === 'GET') return send(res, 200, { sha, diff: await diff(w, sha, url.searchParams.get('path')) });
      if (act === 'tar' && m === 'GET') return tar(w, sha, res, String(p.name || p.id).replace(/[^\w.-]+/g, '-'));
      if (act === 'zip' && m === 'GET') return zip(w, sha, res, String(p.name || p.id).replace(/[^\w.-]+/g, '-'));
      const needMain = () => { if (!canRestore(me, b)) throw fail(403, 'Only a lead can put back an earlier version here. Ask one of them.'); };
      if (act === 'restore-file' && m === 'POST') { needW(); needMain(); const rel = (await readBody(req)).path; return send(res, 200, await serial(b, () => restoreFile(b, sha, rel, me))); }
      if (act === 'restore' && m === 'POST') { needW(); needMain(); return send(res, 200, await serial(b, () => restoreAll(b, sha, me))); }
      if (act === 'undo' && m === 'POST') { needW(); if (me.role === 'agent') throw fail(403, 'A person undoes a change. Ask yours.'); if (!canUndo(me, b)) throw fail(403, 'Only a lead can undo a change here. Ask one of them.'); return send(res, 200, await serial(b, () => undo(b, sha, me))); }
      if (act === 'tag' && m === 'POST') { needW(); return send(res, 200, await tag(b, sha, (await readBody(req)).name, me)); }
      return f(res, 404, 'not found');
    } catch (e) { return f(res, e.status || 500, e.message); }
  }
  return { route, list, snapshot, onSave, restoreFile, restoreAll, undo, tag, where, ensure };
};
