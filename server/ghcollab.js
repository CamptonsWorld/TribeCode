// Instant GitHub collaboration (docs/GITHUB-CONNECT.md): link GitHub once, and you are on the tribe's code at once.
//
//   When a member of the tribe links GitHub (server/github-auth.js save), the owner's GitHub sign-in adds them to every
//   repo the tribe works in, and the member's own new sign-in accepts the invitation straight away, so nobody waits for
//   an email. The repos are: each project's GitHub backup (sync.js settings.repo, kind github) plus the "team repos" the
//   owner lists (Settings › GitHub, .tribe/github.json collabRepos). Agents and spectators are never added.
//   The owner's GitHub sign-in is, in order: the host member's GitHub link here, TRIBE_GITHUB_ADMIN_TOKEN, then the
//   GitHub CLI login on the host computer (`gh auth token`, off with TRIBE_NO_GH). No sign-in: nothing happens, and the
//   status says why. A sweep at start (and when the owner changes the list) catches people who linked GitHub earlier.
//   One reminder (feat/gh-nudge): nudge(me) is true once for a person who hasn't linked GitHub, and only when the tribe
//   has code on GitHub to be added to (repos() below); showing it marks it seen.
//
// API (routed from github-auth.js):
//   GET  /api/github/collab   -> { repos, auto, permission, owner: { ready, via }, me: { login, repos: { repo: state } }, members? (host) }
//   PUT  /api/github/collab   { repos?, auto? }   host only; then a sweep
//   POST /api/github/collab   host only: sweep now (invite everyone who has linked GitHub)
//   POST /api/github/nudge    the reminder was shown: never again for this person
'use strict';
const { run } = require('./gitutil');

const API = () => String(process.env.TRIBE_GITHUB_API || 'https://api.github.com').replace(/\/+$/, '');
const REPO_RE = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
const scrub = s => String(s || '').replace(/(gh[pousr]_|github_pat_)[\w]+/g, '***').slice(0, 160);
const lc = s => String(s || '').toLowerCase();

module.exports = function ghCollab({ W, store, getMembers, projectRepos = () => [], broadcast = () => {}, log = () => {} }) {
  const CONF = '.tribe/github.json', STATE = '.tribe/github-collab.json';
  const conf = () => store.readJSON(CONF, {}) || {};
  const state = () => { const s = store.readJSON(STATE, {}) || {}; s.members = s.members || {}; s.nudged = s.nudged || {}; return s; };
  const saveState = s => store.writeJSON(STATE, s);
  const human = m => m && m.role !== 'agent' && m.role !== 'spectator' && !m.removed;
  const auto = () => conf().collabAuto !== false;
  const permission = () => (['pull', 'triage', 'push', 'maintain', 'admin'].includes(conf().collabPermission) ? conf().collabPermission : 'push');

  function repos() {
    const out = new Map();
    for (const r of [...(conf().collabRepos || []), ...(projectRepos() || [])]) if (REPO_RE.test(String(r || ''))) out.set(lc(r), String(r));
    return [...out.values()];
  }

  // ---------- the owner's GitHub sign-in ----------
  let ghTok = null, ghAt = 0;
  async function ownerToken() {
    const host = getMembers().find(m => m.role === 'host' && W.readSecret(m.id).githubToken);
    if (host) { const s = W.readSecret(host.id); return { token: s.githubToken, login: s.githubLogin || null, via: 'tribe' }; }
    if (process.env.TRIBE_GITHUB_ADMIN_TOKEN) return { token: process.env.TRIBE_GITHUB_ADMIN_TOKEN.trim(), login: null, via: 'env' };
    if (process.env.TRIBE_NO_GH) return null;
    if (Date.now() - ghAt > 10 * 60_000) {
      ghAt = Date.now();
      const r = await run('gh', ['auth', 'token', '--hostname', 'github.com'], { timeout: 8000, env: W.NOPROMPT }).catch(() => ({ code: 1 }));
      ghTok = !r.code && (r.out || '').trim() ? (r.out || '').split('\n')[0].trim() : null;
    }
    return ghTok ? { token: ghTok, login: null, via: 'gh' } : null;
  }

  async function call(p, { method = 'GET', token, json } = {}) {
    try {
      const res = await fetch(API() + p, { method, signal: AbortSignal.timeout(15_000), body: json ? JSON.stringify(json) : undefined,
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'TribeCode', 'X-GitHub-Api-Version': '2022-11-28', Authorization: `Bearer ${token}`, ...(json ? { 'Content-Type': 'application/json' } : {}) } });
      const data = res.status === 204 ? {} : await res.json().catch(() => ({}));
      return { status: res.status, data };
    } catch (e) { return { status: 0, data: { message: e.message } }; }
  }

  // ---------- add one person to every repo, and accept for them ----------
  const busy = new Map();
  function grant(mid) {
    if (busy.has(mid)) return busy.get(mid);
    const p = grantNow(mid).finally(() => busy.delete(mid));
    busy.set(mid, p); return p;
  }
  async function grantNow(mid) {
    const m = getMembers().find(x => x.id === mid);
    if (!human(m) || !auto()) return null;
    const sec = W.readSecret(mid), login = sec.githubLogin;
    if (!login) return null;
    const list = repos(); if (!list.length) return null;
    const owner = await ownerToken();
    const st = state(), prev = st.members[mid], rec = st.members[mid] = prev && lc(prev.login) === lc(login) ? prev : { login, repos: {} };
    let changed = false;
    for (const repo of list) {
      const was = rec.repos[repo] || {};
      if (was.state === 'member') continue;
      const at = new Date().toISOString();
      if (!owner) { rec.repos[repo] = { state: 'waiting', at, error: 'The tribe owner has not linked GitHub yet' }; changed = true; continue; }
      if (owner.login && lc(owner.login) === lc(login)) { rec.repos[repo] = { state: 'member', at }; changed = true; continue; }
      const r = await call(`/repos/${repo}/collaborators/${encodeURIComponent(login)}`, { method: 'PUT', token: owner.token, json: { permission: permission() } });
      if (r.status === 204) { rec.repos[repo] = { state: 'member', at }; changed = true; continue; }
      if (r.status !== 201) {
        rec.repos[repo] = { state: 'error', at, error: r.status === 404 || r.status === 403 ? `The owner's GitHub sign-in can't add people to ${repo}` : `GitHub said: ${scrub(r.data && r.data.message) || 'HTTP ' + r.status}` };
        changed = true; log(`GitHub collab: ${login} -> ${repo}: ${rec.repos[repo].error}`); continue;
      }
      // invited: accept it now with the member's own sign-in (scope repo), so there is no email to wait for
      rec.repos[repo] = { state: 'invited', at, url: `https://github.com/${repo}/invitations` }; changed = true;
      const inv = r.data && r.data.id;
      if (sec.githubToken && inv) {
        const a = await call(`/user/repository_invitations/${inv}`, { method: 'PATCH', token: sec.githubToken });
        if (a.status === 204) rec.repos[repo] = { state: 'member', at };
      }
      log(`GitHub collab: ${login} ${rec.repos[repo].state === 'member' ? 'joined' : 'invited to'} ${repo}`);
    }
    if (changed) { saveState(st); broadcast({ type: 'github-collab', member: mid }); }
    return rec;
  }

  async function sweep() {
    for (const m of getMembers()) { if (human(m) && W.readSecret(m.id).githubLogin) { try { await grant(m.id); } catch (e) { log('GitHub collab sweep: ' + e.message); } } }
  }
  if (!process.env.TRIBE_TEST || process.env.TRIBE_GITHUB_API) { const t = setTimeout(() => sweep().catch(() => {}), 4000); if (t.unref) t.unref(); }

  // ---------- the one reminder ----------
  const nudge = me => !!(human(me) && repos().length && !W.readSecret(me.id).githubToken && !state().nudged[me.id]);
  function nudged(me) { const s = state(); s.nudged[me.id] = new Date().toISOString(); saveState(s); }

  async function view(me) {
    const owner = await ownerToken().catch(() => null), st = state();
    const out = { repos: repos(), teamRepos: conf().collabRepos || [], auto: auto(), permission: permission(), owner: { ready: !!owner, via: owner ? owner.via : null }, me: st.members[me.id] || { login: W.readSecret(me.id).githubLogin || null, repos: {} } };
    if (me.role === 'host') out.members = getMembers().filter(human).map(m => ({ id: m.id, name: m.name, login: W.readSecret(m.id).githubLogin || null, repos: (st.members[m.id] || {}).repos || {} }));
    return out;
  }

  async function route(req, res, { m, b, me, readBody, send, fail }) {
    if (b === 'nudge' && m === 'POST') { nudged(me); return send(res, 200, { ok: true }); }
    if (b !== 'collab') return null;
    if (m === 'GET') return send(res, 200, { collab: await view(me) });
    if (me.role !== 'host') return fail(res, 403, 'only the owner changes who is added to the code');
    if (m === 'PUT') {
      const body = await readBody(req), c = conf();
      if (Array.isArray(body.repos)) {
        const list = body.repos.map(x => String(x || '').trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '')).filter(Boolean);
        const bad = list.find(x => !REPO_RE.test(x)); if (bad) return fail(res, 400, `"${bad.slice(0, 80)}" doesn't look like owner/name`);
        c.collabRepos = [...new Set(list)].slice(0, 20);
      }
      if (typeof body.auto === 'boolean') c.collabAuto = body.auto;
      store.writeJSON(CONF, c);
      sweep().catch(() => {});
      return send(res, 200, { collab: await view(me) });
    }
    if (m === 'POST') { await sweep(); return send(res, 200, { collab: await view(me) }); }
    return null;
  }

  return { route, grant, sweep, nudge, repos, view };
};
