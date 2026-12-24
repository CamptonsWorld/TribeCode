// A small local stand-in for the parts of api.github.com the GitHub mailbox uses (tests only; GitHub is never called).
//   GET /user · GET/POST/PATCH git refs (ETag + 304, fast-forward check) · GET/POST git commits, trees, blobs ·
//   POST/PUT/GET pages · PUT/GET/DELETE collaborators, GET/DELETE invitations, PATCH /user/repository_invitations,
//   GET /user/<number> and /users/<name> (ghcollab.js) · CORS for browsers.
// Test helpers: GET /_fake/state -> { refs, files: { line: { path: text } }, writes: [{ login, line }], pages }
//               POST /_fake/inject { line, path, text, login } writes a file as someone (an outsider, for example).
//               POST /_fake/collab { repo, login } someone the owner added by hand · POST /_fake/rename { from, to } a new GitHub
//               name for the same account · POST /_fake/web { down: true } GitHub is away, { sticky: ['o/r'] } people stay on
//               that repo through an organization, { slow: ms } adding people takes a while, { slowAccept: ms } taking an
//               invitation does, { slowUser: ms } a sign-in does, and { noAccept: true } an invitation has to be accepted on github.com.
// A ghu_ token (TribeCode's own GitHub app) may look at a repo's people, not change them, like the real one.
// Tokens look like ghp_<login>_<anything> (ghu_ from the web sign-in); the login is the part after the prefix.
// Web sign-in: GET /login/oauth/authorize approves at once; POST /login/oauth/access_token checks the secret and PKCE.
// Usage: node app/test/fakegithub.js <port>   or   require('./fakegithub').start(port) -> Promise<server>
'use strict';
const http = require('node:http');
const crypto = require('node:crypto');

function make() {
  const blobs = new Map(), trees = new Map(), commits = new Map(), refs = new Map(), writes = [], pages = new Map();
  const invites = new Map(), collabs = []; let invN = 0;   // repo collaborators (server/ghcollab.js)
  const web = { login: 'web-user', secret: 's3cret-for-tests', expires: 28800, codes: new Map(), refreshes: new Map(), grants: [], revoked: [] };   // web sign-in (GITHUB-CONNECT.md)
  const hash = (k, v) => crypto.createHash('sha1').update(k + JSON.stringify(v)).digest('hex');
  const idOf = login => parseInt(crypto.createHash('sha1').update(String(login)).digest('hex').slice(0, 7), 16);   // a steady pretend account number per login
  const putBlob = buf => { const sha = hash('blob', buf.toString('base64')); blobs.set(sha, buf); return sha; };
  const filesOf = line => { const c = commits.get(refs.get(line)); if (!c) return {}; const t = trees.get(c.tree) || {}; const o = {}; for (const [p, s] of Object.entries(t)) o[p] = blobs.get(s).toString('utf8'); return o; };
  const renamed = new Map();   // an old GitHub name -> the name that account has now
  const nameOf = login => (renamed.has(login) ? renamed.get(login) : login);
  const people = new Map();    // account number -> the name it was first seen with
  const known = login => { const id = idOf([...renamed].find(([, to]) => to === login)?.[0] || login); if (!people.has(id)) people.set(id, login); return id; };
  const loginOf = req => { const m = /^Bearer\s+gh[pu]_([A-Za-z0-9-]+)_/.exec(req.headers.authorization || ''); return m ? nameOf(m[1]) : null; };
  function commitFiles(line, files, login) {
    const cur = refs.get(line), base = cur ? { ...trees.get(commits.get(cur).tree) } : {};
    for (const [p, t] of Object.entries(files)) base[p] = putBlob(Buffer.from(t));
    const ts = hash('tree', base); trees.set(ts, base);
    const cs = hash('commit', [ts, cur, Date.now(), Math.random()]); commits.set(cs, { tree: ts, parents: cur ? [cur] : [], message: 'injected' });
    refs.set(line, cs); writes.push({ login, line });
  }
  async function handle(req, res) {
    const url = new URL(req.url, 'http://x'), p = url.pathname, m = req.method;
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, If-None-Match, X-GitHub-Api-Version, Accept', 'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS', 'Access-Control-Expose-Headers': 'ETag' };
    const send = (st, body, extra = {}) => { res.writeHead(st, { 'Content-Type': 'application/json', ...cors, ...extra }); res.end(body == null ? '' : JSON.stringify(body)); };
    if (m === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    let body = {}, rawBody = ''; if (m !== 'GET') { const ch = []; for await (const c of req) ch.push(c); rawBody = Buffer.concat(ch).toString(); try { body = JSON.parse(rawBody || '{}'); } catch {} }
    if (p === '/_fake/state') { const files = {}; for (const l of refs.keys()) files[l] = filesOf(l); return send(200, { refs: Object.fromEntries(refs), files, writes, pages: Object.fromEntries(pages), collabs, invites: [...invites.values()], grants: web.grants, revoked: web.revoked }); }
    if (p === '/_fake/inject' && m === 'POST') { commitFiles(body.line || 'tribe-data', { [body.path]: body.text }, body.login || 'outsider'); return send(200, { ok: true }); }
    if (p === '/_fake/web' && m === 'POST') { const { forget, ...set } = body; Object.assign(web, set); if (forget) web.refreshes.clear(); return send(200, { ok: true }); }   // forget: every sign-in was taken back
    if (p === '/_fake/collab' && m === 'POST') { collabs.push({ repo: body.repo, login: body.login, permission: 'push' }); return send(200, { ok: true }); }
    if (p === '/_fake/rename' && m === 'POST') { known(body.from); renamed.set(body.from, body.to); for (const c of collabs) if (c.login === body.from) c.login = body.to; return send(200, { ok: true }); }
    if (web.down) return send(503, { message: 'GitHub is having a bad day' });
    if (p === '/login/oauth/authorize' && m === 'GET') {   // GitHub's own page: approve at once, back to redirect_uri
      const q = url.searchParams, code = 'c' + crypto.randomBytes(8).toString('hex');
      web.codes.set(code, { cid: q.get('client_id'), redirect: q.get('redirect_uri'), challenge: q.get('code_challenge'), scope: q.get('scope'), login: web.login });
      web.grants.push({ cid: q.get('client_id'), scope: q.get('scope'), redirect: q.get('redirect_uri') });
      const back = new URL(q.get('redirect_uri')); back.searchParams.set('code', code); back.searchParams.set('state', q.get('state') || '');
      res.writeHead(302, { Location: back.href }); return res.end();
    }
    if (p === '/login/oauth/access_token' && m === 'POST') {
      const f = Object.fromEntries(new URLSearchParams(rawBody));
      if (f.client_secret !== web.secret) return send(200, { error: 'incorrect_client_credentials' });
      const mint = lg => { const rt = 'ghr_' + crypto.randomBytes(16).toString('hex'); web.refreshes.set(rt, lg); return { access_token: `ghu_${lg}_${crypto.randomBytes(12).toString('hex')}`, token_type: 'bearer', scope: '', expires_in: web.expires, refresh_token: rt, refresh_token_expires_in: 15811200 }; };
      if (f.grant_type === 'refresh_token') { const lg = web.refreshes.get(f.refresh_token); if (!lg) return send(200, { error: 'bad_refresh_token' }); web.refreshes.delete(f.refresh_token); web.grants.push({ refresh: lg }); return send(200, mint(lg)); }
      const c = web.codes.get(f.code); web.codes.delete(f.code);
      if (!c || c.cid !== f.client_id || c.redirect !== f.redirect_uri) return send(200, { error: 'bad_verification_code' });
      if (c.challenge && crypto.createHash('sha256').update(String(f.code_verifier || '')).digest('base64url') !== c.challenge) return send(200, { error: 'invalid_grant', error_description: 'PKCE mismatch' });
      return send(200, mint(c.login));
    }
    const login = loginOf(req);
    let iv0;
    if ((iv0 = /^\/applications\/([\w-]+)\/token$/.exec(p)) && m === 'DELETE') {   // the app takes back one sign-in (the relay's sign-in broker does, docs/SIGN-IN-PLAIN.md)
      const basic = Buffer.from(String(req.headers.authorization || '').replace(/^Basic\s+/, ''), 'base64').toString();
      if (basic !== `${iv0[1]}:${web.secret}`) return send(401, { message: 'Bad credentials' });
      web.revoked.push(String(body.access_token || '')); res.writeHead(204, cors); return res.end();
    }
    if (p === '/user' && web.slowUser) await new Promise(ok => setTimeout(ok, web.slowUser));
    if (p === '/user') { const tok = String(req.headers.authorization || '').replace(/^Bearer\s+/, ''); return login && !web.revoked.includes(tok) ? send(200, { login, id: known(login), name: (web.names || {})[login] || login, avatar_url: `https://avatars.githubusercontent.com/u/${idOf(login)}?v=4` }) : send(401, { message: 'Bad credentials' }); }
    let iv;
    if ((iv = /^\/user\/(\d+)$/.exec(p)) && m === 'GET') { const first = people.get(Number(iv[1])); return first ? send(200, { login: nameOf(first), id: Number(iv[1]) }) : send(404, { message: 'Not Found' }); }
    if ((iv = /^\/users\/([\w-]+)$/.exec(p)) && m === 'GET') return renamed.has(iv[1]) ? send(404, { message: 'Not Found' }) : send(200, { login: iv[1], id: known(iv[1]) });
    if ((iv = /^\/user\/repository_invitations\/(\d+)$/.exec(p)) && m === 'PATCH') {
      if (web.slowAccept) await new Promise(ok => setTimeout(ok, web.slowAccept));
      if (web.noAccept) return send(403, { message: 'Resource not accessible by integration' });
      const inv = invites.get(Number(iv[1])); if (!inv || !login || inv.invitee.toLowerCase() !== login.toLowerCase()) return send(404, { message: 'Not Found' });
      invites.delete(inv.id); collabs.push({ repo: inv.repo, login: inv.invitee, permission: inv.permission }); return send(204, null);
    }
    const r = /^\/repos\/([\w.-]+)\/([\w.-]+)(\/.*)?$/.exec(p); if (!r) return send(404, { message: 'Not Found' });
    if (!login) return send(401, { message: 'Requires authentication' });
    const repo = `${r[1]}/${r[2]}`, rest = r[3] || '';
    if (!rest && m === 'GET') return send(200, { full_name: repo, private: true, default_branch: 'main' });
    let x;
    const is = c => c.repo.toLowerCase() === repo.toLowerCase() && c.login.toLowerCase() === x[1].toLowerCase();
    if ((x = /^\/collaborators\/([\w-]+)$/.exec(rest)) && m === 'GET') return collabs.some(is) ? send(204, null) : send(404, { message: 'Not Found' });
    if (/^\/(collaborators|invitations)\b/.test(rest)) {
      if (/^nope/i.test(r[1])) return send(404, { message: 'Not Found' });
      if (/^Bearer\s+ghu_/.test(req.headers.authorization || '')) return send(403, { message: 'Resource not accessible by integration' });
      if (web.slow) await new Promise(ok => setTimeout(ok, web.slow));
    }
    if ((x = /^\/collaborators\/([\w-]+)$/.exec(rest)) && m === 'DELETE') {
      if (!(web.sticky || []).includes(repo)) for (let i = collabs.length - 1; i >= 0; i--) if (is(collabs[i])) collabs.splice(i, 1);
      return send(204, null);
    }
    if (rest === '/invitations' && m === 'GET') return send(200, [...invites.values()].filter(i => i.repo.toLowerCase() === repo.toLowerCase()).map(i => ({ id: i.id, invitee: { login: i.invitee, id: known(i.invitee) }, permissions: i.permission })));
    if ((x = /^\/invitations\/(\d+)$/.exec(rest)) && m === 'DELETE') return invites.delete(Number(x[1])) ? send(204, null) : send(404, { message: 'Not Found' });
    if ((x = /^\/collaborators\/([\w-]+)$/.exec(rest)) && m === 'PUT') {
      if (collabs.some(c => c.repo === repo && c.login.toLowerCase() === x[1].toLowerCase())) return send(204, null);
      const inv = { id: ++invN, repo, invitee: x[1], inviter: login, permission: body.permission || 'push' }; invites.set(inv.id, inv); return send(201, { id: inv.id, invitee: { login: x[1], id: known(x[1]) } });
    }
    if ((x = /^\/git\/ref\/heads\/(.+)$/.exec(rest)) && m === 'GET') {
      const sha = refs.get(x[1]); if (!sha) return send(404, { message: 'Not Found' });
      const etag = `"${sha}"`; if (req.headers['if-none-match'] === etag) { res.writeHead(304, { ...cors, ETag: etag }); return res.end(); }
      return send(200, { ref: 'refs/heads/' + x[1], object: { sha, type: 'commit' } }, { ETag: etag });
    }
    if (rest === '/git/refs' && m === 'POST') {
      const line = String(body.ref || '').replace(/^refs\/heads\//, ''); if (refs.has(line)) return send(422, { message: 'Reference already exists' });
      if (!commits.has(body.sha)) return send(422, { message: 'Object does not exist' });
      refs.set(line, body.sha); writes.push({ login, line }); return send(201, { ref: body.ref, object: { sha: body.sha } });
    }
    if ((x = /^\/git\/refs\/heads\/(.+)$/.exec(rest)) && m === 'PATCH') {
      const cur = refs.get(x[1]), c = commits.get(body.sha); if (!c) return send(422, { message: 'Object does not exist' });
      if (cur && !body.force && !c.parents.includes(cur)) return send(422, { message: 'Update is not a fast forward' });
      refs.set(x[1], body.sha); writes.push({ login, line: x[1] }); return send(200, { object: { sha: body.sha } });
    }
    if ((x = /^\/git\/commits\/(\w+)$/.exec(rest)) && m === 'GET') { const c = commits.get(x[1]); return c ? send(200, { sha: x[1], tree: { sha: c.tree }, parents: c.parents.map(s => ({ sha: s })), message: c.message }) : send(404, { message: 'Not Found' }); }
    if (rest === '/git/commits' && m === 'POST') {
      if (!trees.has(body.tree)) return send(422, { message: 'Tree does not exist' });
      const sha = hash('commit', [body.tree, body.parents, body.message, Date.now(), Math.random()]); commits.set(sha, { tree: body.tree, parents: body.parents || [], message: body.message || '' });
      return send(201, { sha });
    }
    if (rest === '/git/blobs' && m === 'POST') return send(201, { sha: putBlob(Buffer.from(String(body.content || ''), body.encoding === 'base64' ? 'base64' : 'utf8')) });
    if ((x = /^\/git\/blobs\/(\w+)$/.exec(rest)) && m === 'GET') { const b = blobs.get(x[1]); return b ? send(200, { sha: x[1], content: b.toString('base64'), encoding: 'base64', size: b.length }) : send(404, { message: 'Not Found' }); }
    if (rest === '/git/trees' && m === 'POST') {
      const t = body.base_tree ? { ...(trees.get(body.base_tree) || {}) } : {};
      for (const e of body.tree || []) {
        if (e.sha === null) { delete t[e.path]; continue; }
        t[e.path] = e.content != null ? putBlob(Buffer.from(String(e.content))) : e.sha;
      }
      const sha = hash('tree', t); trees.set(sha, t); return send(201, { sha });
    }
    if ((x = /^\/git\/trees\/(\w+)$/.exec(rest)) && m === 'GET') { const t = trees.get(x[1]); return t ? send(200, { sha: x[1], tree: Object.entries(t).map(([path, sha]) => ({ path, mode: '100644', type: 'blob', sha })), truncated: false }) : send(404, { message: 'Not Found' }); }
    if (rest === '/pages') {
      if (m === 'POST') { if (pages.has(repo)) return send(409, { message: 'already enabled' }); pages.set(repo, { source: body.source, by: login }); return send(201, {}); }
      if (m === 'PUT') { pages.set(repo, { source: body.source, by: login }); return send(204, null); }
      if (m === 'GET') { const pg = pages.get(repo); const [o, n] = repo.split('/'); return pg ? send(200, { html_url: `https://${o.toLowerCase()}.github.io/${n}/`, source: pg.source }) : send(404, { message: 'Not Found' }); }
    }
    return send(404, { message: 'Not Found' });
  }
  return { handle, filesOf, writes, refs, pages };
}

function start(port = 0) {
  const f = make();
  const srv = http.createServer((q, s) => f.handle(q, s).catch(e => { s.writeHead(500); s.end(String(e.message)); }));
  return new Promise(res => srv.listen(port, '127.0.0.1', () => { srv.fake = f; res(srv); }));
}
module.exports = { start, make };
if (require.main === module) start(Number(process.argv[2]) || 0).then(s => console.log('fake github on ' + s.address().port));
