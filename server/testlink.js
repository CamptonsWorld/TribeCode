// Test link and temporary mode (docs/TEST-LINK.md). A test link is an invite with `test: true`: many friends may use
// it, everyone it lets in is a guest until the link ends, it opens on one project, and End test stops it early.
//   GET    /api/testlink                          host or admin: { test } (the one running) or { test: null }
//   POST   /api/testlink { project, hours, opens } makes one (opens: app | chat | call); a new one ends the old one
//   DELETE /api/testlink                          End test: the link stops and its guests are signed out at once
//   GET    /api/testlink/try                      a guest: what /try/<code> shows (project, opens, ends, live app)
// The TribeCode Test app (TRIBE_TEST_TRIBE=1, scripts/desktop/Test/Start-Test.bat) also starts here:
//   GET    /api/host/test-tribe                   this computer: { ready, sources: [{ dir, label, projects }] }
//   POST   /api/host/test-tribe { name, from }    this computer, a fresh test tribe: host + the project copied in + a
//                                                 24-hour test link. from: { dir, project } or 'example'.
// Guests keep `role: 'builder'` with `guestUntil` (every existing guest check applies) plus `testLink`; perms.js refuses
// them everything but calls and bringing their own AI. Their messages stay, under their name, after the test ends.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

const OPENS = ['tribe', 'app', 'chat', 'call'];   // tribe: the whole TribeCode for this one tribe, on Messages (session links)
const MAX_GUESTS = 30;

module.exports = function testLink({ P, getInvites, saveInvites, code, getMembers, saveMembers, memberById, nameOf, perms, postChat, pushPresence, kick, linkFor, str, now = () => Date.now(), testTribe = false, look = () => false, dir = '', log = () => {}, onEvent = () => {} }) {   // onEvent(kind, inv, x): started | joined | ended (SESSION.md)
  const emit = (...a) => { try { onEvent(...a); } catch (e) { log('test link event: ' + e.message); } };
  const running = () => getInvites().find(i => i.test && !i.revoked && Date.parse(i.expires) > now()) || null;
  const guestsOf = c => getMembers().filter(m => m.testLink === c);
  const mayRun = me => !!me && me.role !== 'agent' && !me.guestUntil && (me.role === 'host' || perms.atLeast(me, 'admin'));

  function view(inv) {
    if (!inv) return null;
    const p = inv.project && P.get(inv.project);
    const guests = guestsOf(inv.code).filter(m => m.role !== 'agent');
    const lf = linkFor(inv.code) || {};
    // a named session link (code "ucps"): tribecode.org/ucps, through site/links.json (site/s.js); base is where it points
    const sm = String(lf.link || '').match(/^(https:\/\/[^#]+?)\/(?:app\/go\.html#s=([^&]+)|j#([a-z0-9-]+)\/)/i);
    const short = inv.named && sm ? `${sm[1]}/${inv.code}` : '', base = sm ? (sm[2] ? decodeURIComponent(sm[2]) : `https://${sm[3]}.trycloudflare.com`) : '';
    return { code: inv.code, link: lf.link || '', short, base, named: !!inv.named, reach: lf.kind || 'local', project: p ? { id: p.id, name: p.name, emoji: p.emoji } : null, opens: inv.opens || 'app',
      created: inv.created, ends: inv.expires, by: nameOf(inv.by), guests: guests.map(m => ({ id: m.id, name: m.name, color: m.color })), max: inv.maxUses };
  }

  // A session tribe (testTribe) may keep its link for up to 30 days (days) and pick its own short code ("ucps"), so the
  // link reads tribecode.org/ucps and stays the same across restarts. Elsewhere a test link lasts at most 3 days.
  const CODE = /^[a-z0-9]{3,16}$/i;
  function make(me, { project, hours, days, opens, seconds, code: want } = {}) {
    const pid = project && P.get(project) ? project : (P.current() || P.defaultId());
    const maxH = testTribe ? 24 * 30 : 24 * 3, ask = Number(days) > 0 ? Number(days) * 24 : Number(hours) || 24;
    const h = process.env.TRIBE_TEST === '1' && Number(seconds) > 0 ? Number(seconds) / 3600 : Math.min(Math.max(ask, 0.25), maxH);   // seconds: tests only
    const old = running(); if (old) end(me, { quiet: true });
    const mine = testTribe && CODE.test(String(want || '')) ? String(want).toLowerCase() : '';
    if (mine && getInvites().some(i => i.code === mine && !i.revoked && Date.parse(i.expires) > now())) throw Object.assign(new Error('That link name is in use.'), { status: 409 });
    if (mine) for (const i of getInvites()) if (i.code === mine) i.code = i.code + '-' + Date.parse(i.created || 0).toString(36);   // an old ended one gives its name back
    const inv = { code: mine || code(8), by: me.id, role: 'builder', maxUses: MAX_GUESTS, uses: 0, created: new Date(now()).toISOString(), expires: new Date(now() + h * 3600_000).toISOString(),
      project: pid, guest: true, test: true, opens: OPENS.includes(opens) ? opens : 'tribe', ...(mine ? { named: true } : {}) };
    getInvites().push(inv); saveInvites();
    emit('started', inv, me ? me.id : null);
    try { perms.audit(me, 'test-link', null, { project: pid, hours: Math.round(h * 10) / 10 }); } catch {}
    return inv;
  }

  // End test (or the time ran out): the link stops, guests and their AIs are signed out, and the chat says so.
  function end(me, { quiet = false, why = 'ended' } = {}) {
    const inv = getInvites().find(i => i.test && !i.revoked && !i.ended); if (!inv) return 0;
    const stamp = new Date(now()).toISOString();
    inv.revoked = true; inv.ended = stamp; saveInvites();
    emit('ended', inv, why);
    const gone = guestsOf(inv.code);
    for (const m of gone) if (!m.guestUntil || Date.parse(m.guestUntil) > now()) m.guestUntil = stamp;
    const ids = new Set(gone.map(m => m.id));
    for (const a of getMembers()) if (a.role === 'agent' && ids.has(a.owner)) ids.add(a.id);   // their AIs leave with them
    saveMembers(); kick([...ids]); pushPresence();
    if (!quiet && inv.project && P.get(inv.project)) P.inProject(inv.project, () => postChat('general', 'tribecode', why === 'time' ? 'The test link ran out. Guests were signed out, and everything they wrote stays.' : `${me ? me.name : 'The host'} ended the test. Guests were signed out, and everything they wrote stays.`, { icon: 'flame' }));
    return gone.length;
  }
  // a test whose time ran out ends the same way (once)
  function sweep() {
    const inv = getInvites().find(i => i.test && !i.revoked && !i.ended && Date.parse(i.expires) <= now());
    if (inv) end(null, { why: 'time' });
  }
  const timer = setInterval(() => { try { sweep(); } catch (e) { log('test link sweep: ' + e.message); } }, Number(process.env.TRIBE_TESTLINK_SWEEP_MS) || 30_000); if (timer.unref) timer.unref();

  // joinByInvite asks: a test guest stays until the link ends, in its one project
  function onJoin(inv, m) {
    if (!inv.test) return;
    m.guestUntil = inv.expires; m.testLink = inv.code; m.projects = [inv.project];
    emit('joined', inv, m);
  }
  // the join page: what kind of link this is
  const inviteInfo = inv => (inv && inv.test ? { opens: inv.opens || 'app', ends: inv.expires, testTribe } : null);

  // ---------- the TribeCode Test app: a fresh test tribe, ready in one step ----------
  function sources() {
    const home = os.homedir(), desk = path.join(home, 'Desktop');
    const dirs = (process.env.TRIBE_TEST_FROM || '').split(path.delimiter).filter(Boolean);
    if (!dirs.length) dirs.push(path.join(home, 'TribeCode'), path.join(desk, 'TribeCode', 'Working', 'tribe-data'), path.join(home, 'OneDrive', 'Desktop', 'TribeCode', 'Working', 'tribe-data'));
    const out = [];
    for (const d of dirs) {
      if (path.resolve(d) === path.resolve(dir)) continue;
      let list = []; try { list = JSON.parse(fs.readFileSync(path.join(d, '.tribe', 'projects.json'), 'utf8')); } catch { continue; }
      let tribeName = ''; try { tribeName = JSON.parse(fs.readFileSync(path.join(d, '.tribe', 'tribe.json'), 'utf8')).name || ''; } catch {}
      const projects = list.filter(p => p && p.id && p.repo && fs.existsSync(p.repo)).map(p => ({ id: p.id, name: p.name, emoji: p.emoji || '', color: p.color || '' }));
      if (projects.length) out.push({ dir: d, label: /Working/.test(d) ? 'TribeCode Dev' : (tribeName || 'Your tribe'), projects });
    }
    const files = htmlFiles(); if (files.length) out.push({ html: true, label: 'HTML file', projects: files });
    return out;
  }
  // One-file experiences (an .html someone made or was sent) in Downloads and on the Desktop, newest first. A file becomes a
  // project with that page as its live app. TRIBE_TEST_HTML (folders, path-delimited) replaces where to look.
  const titleOf = f => { try { const m = fs.readFileSync(f, 'utf8').slice(0, 20000).match(/<title[^>]*>([^<]{1,80})</i); return m ? m[1].trim() : ''; } catch { return ''; } };
  function htmlFiles() {
    const home = os.homedir();
    const where = (process.env.TRIBE_TEST_HTML || '').split(path.delimiter).filter(Boolean);
    if (!where.length) where.push(path.join(home, 'Downloads'), path.join(home, 'Desktop'), path.join(home, 'OneDrive', 'Desktop'));
    const all = [];
    for (const w of where) {
      let names = []; try { names = fs.readdirSync(w); } catch { continue; }
      for (const n of names) {
        if (!/\.html?$/i.test(n)) continue;
        const f = path.join(w, n); let st; try { st = fs.statSync(f); } catch { continue; }
        if (!st.isFile() || st.size < 200 || st.size > 25e6) continue;
        all.push({ f, n, t: st.mtimeMs });
      }
    }
    return all.sort((a, b) => b.t - a.t).slice(0, 8).map(x => ({ id: 'file:' + Buffer.from(x.f).toString('base64url'), name: titleOf(x.f) || x.n.replace(/\.html?$/i, ''), file: x.n, emoji: '✨', from: path.basename(path.dirname(x.f)) }));
  }
  const git = (cwd, ...a) => execFileSync('git', a, { cwd, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, encoding: 'utf8' });
  // Copy the project's app into the test tribe (a clone: the real one is never touched). -> { name, emoji, color, repo }
  function copyIn(from, appRoot) {
    const dest = path.join(dir, 'test-projects');
    fs.mkdirSync(dest, { recursive: true });
    // Session links (docs/SESSION-LINKS.md): the host's own folder IS the app. Nothing is copied: approved changes land
    // in that folder, with git history (started here when the folder has none), and SESSION.md grows next to the code.
    if (from && typeof from === 'object' && from.folder) {
      const raw = String(from.folder).trim().replace(/^"|"$/g, ''), to = path.resolve(raw);
      const bad = !path.isAbsolute(raw) || to === path.parse(to).root || to === os.homedir() || /[\\/](Windows|Program Files( \(x86\))?|AppData|\.ssh|\.tribe)([\\/]|$)/i.test(to);
      if (bad) throw Object.assign(new Error('Pick the project\'s own folder (not a whole drive, your home folder or a system folder).'), { status: 400 });
      let st = null; try { st = fs.statSync(to); } catch {}
      if (!st || !st.isDirectory()) throw Object.assign(new Error('That folder is not there. Pick a folder on this computer.'), { status: 404 });
      if (to === path.resolve(dir)) throw Object.assign(new Error('Pick the project folder, not the tribe folder.'), { status: 400 });
      // the session's own tribe data may live inside the folder (scripts/session-link.js puts it in .tribecode-session):
      // it holds keys, so git never takes it
      const inner = path.relative(to, path.resolve(dir));
      if (inner && !inner.startsWith('..') && !path.isAbsolute(inner)) {
        const gi = path.join(to, '.gitignore'), want = inner.split(path.sep)[0] + '/';
        let cur = ''; try { cur = fs.readFileSync(gi, 'utf8'); } catch {}
        if (!cur.split(/\r?\n/).includes(want)) fs.writeFileSync(gi, cur + (cur && !cur.endsWith('\n') ? '\n' : '') + want + '\n');
      }
      const idx = path.join(to, 'index.html');
      const name = (fs.existsSync(idx) && titleOf(idx)) || path.basename(to);
      if (!fs.existsSync(path.join(to, '.git'))) try { git(to, 'init', '-q'); git(to, 'add', '-A'); git(to, '-c', 'user.name=TribeCode', '-c', 'user.email=session@tribecode.local', 'commit', '-qm', 'Before the TribeCode session'); } catch (e) { log('session folder git: ' + e.message); }
      return { name: name.slice(0, 48), emoji: '✨', color: '#9B7BFF', repo: to, live: to };
    }
    if (from && from !== 'example' && from.dir && from.project) {
      const src = sources().find(s => path.resolve(s.dir) === path.resolve(from.dir));
      let list = []; try { list = JSON.parse(fs.readFileSync(path.join(from.dir, '.tribe', 'projects.json'), 'utf8')); } catch {}
      const p = src && list.find(x => x.id === from.project);
      if (!p || !p.repo) throw Object.assign(new Error('That project is not there any more. Pick another.'), { status: 404 });
      const to = path.join(dest, p.id);
      if (!fs.existsSync(to)) {
        try { git(dest, 'clone', '--quiet', '--no-hardlinks', p.repo, to); }
        catch { fs.cpSync(p.repo, to, { recursive: true, filter: s => !/[\\/](node_modules|\.git)([\\/]|$)/.test(s) }); try { git(to, 'init', '-q'); git(to, 'add', '-A'); git(to, '-c', 'user.name=TribeCode', '-c', 'user.email=test@tribecode.local', 'commit', '-qm', 'Copied for the test'); } catch {} }
      }
      return { name: p.name, emoji: p.emoji || '🧪', color: p.color, repo: to };
    }
    if (from && typeof from.file === 'string') {   // a one-file experience: it becomes the project's index.html
      const hit = htmlFiles().find(x => x.id === from.file);
      if (!hit) throw Object.assign(new Error('That file is not there any more. Pick another.'), { status: 404 });
      const src = Buffer.from(hit.id.slice(5), 'base64url').toString();
      const id = (hit.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'page').slice(0, 40);
      // Meeting mode: a one-file experience gets a folder of its own on the Desktop ("UCPS Theater"), so the host (or their
      // Claude) edits it in place and everyone in the call sees the change live in the preview, through the tunnel.
      // TRIBE_TEST_LIVE_DIR picks another parent folder; TRIBE_TEST_LIVE=0 keeps the copy inside the test tribe.
      const desk = () => { const h = os.homedir(), od = path.join(h, 'OneDrive', 'Desktop'); return fs.existsSync(od) ? od : path.join(h, 'Desktop'); };
      const liveParent = process.env.TRIBE_TEST_LIVE === '0' ? null : (process.env.TRIBE_TEST_LIVE_DIR || desk());
      const safe = hit.name.replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 48) || 'Test project';
      const to = liveParent && fs.existsSync(liveParent) ? path.join(liveParent, safe) : path.join(dest, id);
      if (!fs.existsSync(path.join(to, 'index.html'))) {
        fs.mkdirSync(to, { recursive: true }); fs.copyFileSync(src, path.join(to, 'index.html'));
      }
      if (!fs.existsSync(path.join(to, '.git'))) try { git(to, 'init', '-q'); git(to, 'add', '-A'); git(to, '-c', 'user.name=TribeCode', '-c', 'user.email=test@tribecode.local', 'commit', '-qm', 'Copied ' + hit.file + ' for the test'); } catch {}
      return { name: hit.name, emoji: '✨', color: '#9B7BFF', repo: to, live: to.startsWith(dest) ? null : to };
    }
    const to = path.join(dest, 'example');
    if (!fs.existsSync(to)) {
      fs.cpSync(path.join(appRoot, 'templates', 'starter-site'), to, { recursive: true });
      try { git(to, 'init', '-q'); git(to, 'add', '-A'); git(to, '-c', 'user.name=TribeCode', '-c', 'user.email=test@tribecode.local', 'commit', '-qm', 'Example project'); } catch {}
    }
    return { name: 'Example project', emoji: '🧪', color: '#38C6B1', repo: to };
  }

  // ---------- HTTP ----------
  async function route(req, res, { m, b, me, readBody, send, fail }) {
    if (b === 'try' && m === 'GET') {   // the guest's page (/try/<code>): what to open
      if (!me) return fail(res, 401, 'join first');
      const inv = me.testLink ? getInvites().find(i => i.code === me.testLink) : running();
      if (!inv || inv.revoked || Date.parse(inv.expires) <= now()) return fail(res, 410, 'This test has ended.');
      const p = P.get(inv.project);
      return send(res, 200, { project: p ? { id: p.id, name: p.name, emoji: p.emoji } : null, opens: inv.opens || 'app', ends: inv.expires, by: nameOf(inv.by), guest: !!me.testLink });
    }
    if (!me) return fail(res, 401, 'sign in first');
    if (m === 'GET') return send(res, 200, { test: mayRun(me) ? view(running()) : null, testTribe, look: !!(testTribe || look()), canRun: mayRun(me), ...(process.env.TRIBE_TEST === '1' && process.env.TRIBE_LOOK_STILL !== '0' ? { still: true } : {}) });   // look: the Test look for this tribe; still: in a test nothing opens by itself, unless it is about that (app/ui/session.js, docs/BATCH-TESTING.md)
    if (!mayRun(me)) return fail(res, 403, 'Only the host or an admin runs test links.');
    if (m === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      if (body.project && !P.canSee(me, body.project)) return fail(res, 403, 'you are not in that project');
      return send(res, 200, { test: view(make(me, body)) });
    }
    if (m === 'DELETE') return send(res, 200, { ended: true, signedOut: end(me) });
    return fail(res, 405, 'GET, POST or DELETE');
  }

  // the tribe folders the test copies from, the real tribe first
  const fromDirs = () => [...new Set(sources().filter(x => x.dir).map(x => x.dir).concat((process.env.TRIBE_TEST_FROM || '').split(path.delimiter).filter(Boolean)))];
  // the first one that set up an AI (server/llm.js adopt copies its settings in)
  const aiFrom = () => fromDirs().find(d => fs.existsSync(path.join(d, '.tribe', 'llm.json'))) || null;
  // the first relay key found in the tribes the test copies from (server/calls.js keeps it; it never reaches a browser)
  function relayFrom() {
    for (const s of fromDirs()) {
      try { const c = JSON.parse(fs.readFileSync(path.join(s, '.tribe', 'calls.json'), 'utf8')); if (c && c.relay && c.relay.provider && c.relay.provider !== 'none') return c.relay; } catch {}
    }
    return null;
  }
  return { relayFrom, aiFrom, route, onJoin, inviteInfo, sweep, end, make, view, running, sources, copyIn, isTest: m => !!(m && (m.testLink || (m.role === 'agent' && m.owner && (memberById(m.owner) || {}).testLink))) };
};
module.exports.OPENS = OPENS;
