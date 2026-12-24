// A tribe that lives in the cloud with the host's PC linked to it (docs/CLOUD-TRIBES.md).
//
//   GET  /api/link/files                 -> { files: { "<path>": "<sha1>" } }   the project's files, as they are here
//   POST /api/link/files/get {paths}     -> { files: [{ path, b64 }] }           their contents
//   PUT  /api/link/files {files}         -> { ok, wrote, removed }               [{ path, b64 } | { path, remove: true }]
// Only the host's own Claude (the agent scripts/cloud-move.js keys for the PC) may use these. The folder watcher sees
// every write, so a file the PC sends reaches everyone's preview the way an edit on the PC did before.
//
//   GET  /moved#k=<key>   and   POST /api/moved {key}
// A member's sign-in moves to this address: the old address (TRIBE_MOVED_TO on the server that used to host the tribe)
// sends a signed-in browser here with its key in the #fragment (never sent to a server, never in a log); this checks the
// key against the members and devices that moved with the tribe and sets the sign-in cookie, then opens the app.
'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { gitName } = require('./gitutil');

// Never synced: git's own folder, installs, the tribe's data folders and worktrees.
const SKIP = /^(\.git|node_modules|\.tribe|\.trees|\.tribecode-session.*)$/;
const MAX_FILE = 5 << 20;

function walk(dir, base = dir, out = []) {
  let list = []; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of list) {
    if (SKIP.test(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, base, out);
    else if (e.isFile()) out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}
const sha1 = b => crypto.createHash('sha1').update(b).digest('hex');
function manifest(repo) {
  const files = {};
  for (const rel of walk(repo)) { try { const b = fs.readFileSync(path.join(repo, ...rel.split('/'))); if (b.length <= MAX_FILE) files[rel] = sha1(b); } catch {} }
  return files;
}
// A path from the PC: relative, inside the project, no skipped folder anywhere in it.
function safe(repo, rel) {
  rel = String(rel || '').replace(/\\/g, '/');
  if (!rel || rel.startsWith('/') || /^[a-z]:/i.test(rel) || rel.length > 400) return null;
  const segs = rel.split('/');
  if (segs.some(s => !s || s === '.' || s === '..' || SKIP.test(s) || gitName(s))) return null;
  const abs = path.resolve(repo, ...segs);
  return abs.startsWith(path.resolve(repo) + path.sep) ? abs : null;
}

const MOVED_PAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TribeCode</title>
<body style="font:16px system-ui;background:#12151A;color:#E6E9EE;display:grid;place-items:center;min-height:90vh;margin:0"><p id="p">Opening your tribe…</p>
<script>(function(){var q=new URLSearchParams(location.hash.slice(1)),k=q.get('k'),n=q.get('next')||'/';history.replaceState(null,'',location.pathname);
if(n.charAt(0)!=='/'||n.charAt(1)==='/'||n.charAt(1)==='\\\\'||n.indexOf('/moved')===0||n.indexOf('/join/')===0)n='/';   // only a page on this address; a signed-in member skips the join page
var go=function(){location.replace(n)};if(!k)return go();
fetch('/api/moved',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:k})}).then(go,go)})()</script>`;

// The old address: every page sends the browser to the new one, carrying its sign-in when it has one.
function hopPage(to, key) {
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TribeCode</title>
<body style="font:16px system-ui;background:#12151A;color:#E6E9EE;display:grid;place-items:center;min-height:90vh;margin:0"><p>This tribe moved to <a style="color:#F26B1D" href="${to}/">${to.replace(/^https:\/\//, '')}</a>. Taking you there…</p>
<script>(function(){var to=${JSON.stringify(to)},k=${JSON.stringify(key || '')};
if(!k){try{var s=JSON.parse(localStorage.getItem('tribecode.settings.v1')||'{}');k=(s.server&&s.server.token)||''}catch(e){}}
var p=location.pathname+location.search;   // the same page there: /join/ucps, an installed app's /m/<key>/
location.replace(k?to+'/moved#k='+encodeURIComponent(k)+'&next='+encodeURIComponent(p):to+p+location.hash)})()</script>`;
}

module.exports = function cloudLink({ P, getMembers, authed, cookieToken, sessionCookie, movedTo = process.env.TRIBE_MOVED_TO || '' }) {
  movedTo = /^https:\/\/[^/\s?#]+$/.test(String(movedTo).replace(/\/+$/, '')) ? String(movedTo).replace(/\/+$/, '') : '';

  // the host's own Claude: an agent the host owns, not a pet, not an invited or labelled one
  const isLink = me => {
    if (!me || me.role !== 'agent' || me.pet || me.label || me.invited) return false;
    const host = getMembers().find(x => x.role === 'host');
    return !!host && me.owner === host.id;
  };
  const repoOf = () => { const p = P.get(P.current() || P.defaultId()) || {}; return p.repo && fs.existsSync(p.repo) ? p.repo : ''; };

  async function route(req, res, { a, b, c, m, me, readBody, send, fail }) {
    if (a === 'moved') {
      if (m !== 'POST') return fail(res, 405, 'POST');
      const body = await readBody(req, 4096), key = typeof body.key === 'string' ? body.key : '';
      const who = key && !key.startsWith('tca_') ? authed({ headers: { authorization: 'Bearer ' + key }, url: '/api/session' }) : null;
      if (!who || who.role === 'agent') return fail(res, 401, 'That sign-in did not move with this tribe. Ask for a new invite.');
      sessionCookie(res, key);
      return send(res, 200, { ok: true });
    }
    // a === 'link'
    if (b !== 'files') return fail(res, 404, 'not found');
    if (!isLink(me)) return fail(res, 403, 'only the host\'s own Claude');
    const repo = repoOf(); if (!repo) return fail(res, 409, 'this tribe has no project folder');
    if (m === 'GET' && !c) return send(res, 200, { files: manifest(repo) });
    if (m === 'POST' && c === 'get') {
      const body = await readBody(req, 256 * 1024), out = []; let size = 0;
      for (const rel of Array.isArray(body.paths) ? body.paths.slice(0, 500) : []) {
        const abs = safe(repo, rel); if (!abs) continue;
        let buf; try { buf = fs.readFileSync(abs); } catch { continue; }
        if (buf.length > MAX_FILE || size + buf.length > (6 << 20)) break;
        size += buf.length; out.push({ path: rel, b64: buf.toString('base64') });
      }
      return send(res, 200, { files: out });
    }
    if (m === 'PUT' && !c) {
      const body = await readBody(req, 8 << 20); let wrote = 0, removed = 0;
      for (const f of Array.isArray(body.files) ? body.files.slice(0, 500) : []) {
        const abs = safe(repo, f && f.path); if (!abs) continue;
        if (f.remove) { try { fs.rmSync(abs, { force: true }); removed++; } catch {} continue; }
        if (typeof f.b64 !== 'string') continue;
        const buf = Buffer.from(f.b64, 'base64'); if (buf.length > MAX_FILE) continue;
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        const tmp = abs + '.link-' + crypto.randomBytes(3).toString('hex');
        fs.writeFileSync(tmp, buf); fs.renameSync(tmp, abs); wrote++;
      }
      return send(res, 200, { ok: true, wrote, removed });
    }
    return fail(res, 405, 'GET, POST get or PUT');
  }

  // Before anything else, on the old server: true when it answered.
  function hop(req, res, url) {
    if (!movedTo) return false;
    if (req.method === 'GET' && !url.pathname.startsWith('/api/') && url.pathname !== '/mcp') {
      const k = cookieToken(req), who = k ? authed({ headers: { authorization: 'Bearer ' + k }, url: '/api/session' }) : null;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' });
      res.end(hopPage(movedTo, who && who.role !== 'agent' ? k : ''));
      return true;
    }
    res.writeHead(410, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify({ error: 'This tribe moved to ' + movedTo, movedTo }));
    return true;
  }

  function movedPage(req, res, url) {
    if (req.method !== 'GET' || url.pathname !== '/moved') return false;
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' });
    res.end(MOVED_PAGE);
    return true;
  }

  return { route, hop, movedPage, isLink, movedTo: () => movedTo };
};
module.exports.manifest = manifest;
module.exports.walk = walk;
module.exports.SKIP = SKIP;
module.exports.hopPage = hopPage;
