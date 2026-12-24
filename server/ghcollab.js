// Instant GitHub collaboration (docs/GITHUB-CONNECT.md): link GitHub once, and you are on the tribe's code at once. Leave,
// and you are off it again (docs/SCAN-FIXES.md, section 5).
//
//   On    When a member links GitHub (server/github-auth.js save), the owner's GitHub sign-in adds them to every repo they
//         work in here, and the member's own new sign-in accepts the invitation straight away, so nobody waits for an
//         email. Their repos are: the GitHub backup of each project they can open (sync.js settings.repo, kind github)
//         plus the "team repos" the owner lists (Settings › GitHub, .tribe/github.json collabRepos). Agents, spectators and
//         guest passes are never added (a session tribe's friends are, until its link ends).
//   Off   gone(people): they left, or were removed. changed(id): their role or their projects changed. Every five minutes:
//         guest passes that ran out. TribeCode takes people off only where it added them (`by: 'tribe'` in
//         .tribe/github-collab.json), then asks GitHub whether they are really off. Whoever else may still reach the code,
//         and everything GitHub refuses, goes on the owner's list (`left`), which the app shows at the top of Members.
//   The owner's GitHub sign-ins, in order: the host member's GitHub link here, TRIBE_GITHUB_ADMIN_TOKEN, then the GitHub
//   CLI login on the host computer (`gh auth token`, off with TRIBE_NO_GH). When GitHub turns one away, the next is tried:
//   TribeCode's own GitHub app may not manage people, the CLI login often may. With none, the status says why.
//   A sweep at start (and when the owner changes the list or links GitHub) catches people who linked GitHub earlier.
//   One reminder (feat/gh-nudge): nudge(me) is true once for a person who hasn't linked GitHub, and only when they work
//   on code that is on GitHub; showing it marks it seen.
//
// API (routed from github-auth.js):
//   GET  /api/github/collab   -> { repos, auto, permission, owner: { ready, via }, me: { login, repos: { repo: state } }, members?, left? (host) }
//   PUT  /api/github/collab   { repos?, auto? }   host only; then a sweep
//   POST /api/github/collab   host only: sweep now (invite everyone who has linked GitHub)
//   POST /api/github/collab   { off | keep: { id, repo? } }   host only: someone on the `left` list comes off, or stays
//   POST /api/github/nudge    the reminder was shown: never again for this person
'use strict';
const { run } = require('./gitutil');
const features = require('./sessionfeatures');

const API = () => String(process.env.TRIBE_GITHUB_API || 'https://api.github.com').replace(/\/+$/, '');
const REPO_RE = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
const scrub = s => String(s || '').replace(/(gh[pousr]_|github_pat_)[\w]+/g, '***').slice(0, 160);
const lc = s => String(s || '').toLowerCase();
const TEST = !!process.env.TRIBE_TEST, OFF = TEST && !process.env.TRIBE_GITHUB_API;   // a test without a stand-in never asks the real GitHub
const CHECKS = TEST ? [0, 40, 80] : [0, 2000, 6000];   // GitHub answers at once and finishes the work a moment later
const sleep = ms => new Promise(r => { const t = setTimeout(r, ms); if (t.unref) t.unref(); });

module.exports = function ghCollab({ W, store, getMembers, projectRepos = () => [], canSee = () => true, broadcast = () => {}, onOff = () => {}, onStill = () => {}, log = () => {} }) {
  const CONF = '.tribe/github.json', STATE = '.tribe/github-collab.json';
  const conf = () => store.readJSON(CONF, {}) || {};
  const state = () => { const s = store.readJSON(STATE, {}) || {}; s.members = s.members || {}; s.nudged = s.nudged || {}; s.left = s.left || []; return s; };
  // Read, change and write in one go, with nothing awaited in between, so two people linking GitHub at once can't wipe
  // each other's entry.
  const edit = fn => { const s = state(), r = fn(s); store.writeJSON(STATE, s); return r; };
  const member = mid => getMembers().find(m => m.id === mid) || null;
  const human = m => !!m && m.role !== 'agent' && m.role !== 'spectator' && !m.removed;
  const over = m => !!m.guestUntil && Date.parse(m.guestUntil) <= Date.now();
  const builds = m => human(m) && !over(m) && (!m.guestUntil || features.session());   // who gets the code at all
  const auto = () => conf().collabAuto !== false;
  const permission = () => (['pull', 'triage', 'push', 'maintain', 'admin'].includes(conf().collabPermission) ? conf().collabPermission : 'push');

  // ---------- which repos ----------
  const names = list => { const out = new Map(); for (const r of list) if (REPO_RE.test(String(r || '')) && !out.has(lc(r))) out.set(lc(r), String(r)); return [...out.values()]; };
  const teamRepos = () => names(conf().collabRepos || []);
  const repos = () => names([...teamRepos(), ...projectRepos().map(p => p.repo)]);
  const reposOf = m => (builds(m) ? names([...teamRepos(), ...projectRepos().filter(p => canSee(m, p.id)).map(p => p.repo)]) : []);
  // Is a repo they're on no longer theirs? Taking one off the owner's list, or a project off GitHub, changes nothing for
  // the people on it: only their own role, projects and membership count.
  function lost(m, repo, all = projectRepos()) {
    if (!builds(m)) return true;
    const its = all.filter(p => lc(p.repo) === lc(repo));
    return its.length > 0 && !its.some(p => canSee(m, p.id)) && !teamRepos().some(r => lc(r) === lc(repo));
  }

  // ---------- asking GitHub ----------
  async function call(p, { method = 'GET', token, json } = {}) {
    if (OFF) return { status: 0, data: { message: 'off in tests' } };
    try {
      const res = await fetch(API() + p, { method, signal: AbortSignal.timeout(15_000), body: json ? JSON.stringify(json) : undefined,
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'TribeCode', 'X-GitHub-Api-Version': '2022-11-28', Authorization: `Bearer ${token}`, ...(json ? { 'Content-Type': 'application/json' } : {}) } });
      const data = res.status === 204 ? {} : await res.json().catch(() => ({}));
      return { status: res.status === 403 && /rate limit|abuse/i.test(data.message || '') ? 429 : res.status, data };   // too many questions is "later", not "no"
    } catch (e) { return { status: 0, data: { message: e.message } }; }
  }
  let ghTok = null, ghAt = 0;
  async function ghLogin() {
    if (process.env.TRIBE_NO_GH) return null;
    if (Date.now() - ghAt > 10 * 60_000) {
      ghAt = Date.now();
      const r = await run('gh', ['auth', 'token', '--hostname', 'github.com'], { timeout: 8000, env: W.NOPROMPT }).catch(() => ({ code: 1 }));
      ghTok = !r.code && (r.out || '').trim() ? (r.out || '').split('\n')[0].trim() : null;
    }
    return ghTok;
  }
  async function* signIns() {
    const host = getMembers().find(m => m.role === 'host' && W.readSecret(m.id).githubToken);
    if (host) { const s = W.readSecret(host.id); yield { token: s.githubToken, login: s.githubLogin || null, via: 'tribe' }; }
    if (process.env.TRIBE_GITHUB_ADMIN_TOKEN) yield { token: process.env.TRIBE_GITHUB_ADMIN_TOKEN.trim(), login: null, via: 'env' };
    const gh = await ghLogin(); if (gh) yield { token: gh, login: null, via: 'gh' };
  }
  const owner = async () => { for await (const s of signIns()) return s; return null; };
  // The owner's own GitHub account, or the account a repo belongs to: never added, never taken off.
  const logins = new Map();
  async function isOwner(login, repo) {
    if (lc(repo.split('/')[0]) === lc(login)) return true;
    for await (const s of signIns()) {
      if (!s.login && !logins.has(s.token)) { const r = await call('/user', { token: s.token }); if (r.status === 200) logins.set(s.token, r.data.login); }
      if (lc(s.login || logins.get(s.token)) === lc(login)) return true;
    }
    return false;
  }
  const NO = [401, 403, 404];
  // One request as the owner, with the first sign-in GitHub doesn't turn away. null: the owner isn't signed in at all.
  async function asOwner(p, opt) {
    let r = null;
    for await (const s of signIns()) { r = await call(p, { ...opt, token: s.token }); if (!NO.includes(r.status)) break; }
    return r;
  }
  // Are they on this repo right now? true, false, or null when GitHub doesn't say.
  async function isOn(repo, login) {
    for await (const s of signIns()) {
      const r = await call(`/repos/${repo}/collaborators/${encodeURIComponent(login)}`, { token: s.token });
      if (r.status === 204) return true;
      if (r.status === 404 && (await call(`/repos/${repo}`, { token: s.token })).status === 200) return false;   // the repo is there, they aren't on it
    }
    return null;
  }
  // GitHub names can change, an account's number can't: remember the number, ask for the name when it's needed.
  const numberOf = async login => { const r = await asOwner(`/users/${encodeURIComponent(login)}`); return (r && r.status === 200 && r.data.id) || null; };
  const nameNow = async x => { const r = x.uid ? await asOwner(`/user/${x.uid}`) : null; return (r && r.status === 200 && r.data.login) || x.login; };
  const sameAccount = (a, b) => (a.uid && b.uid ? a.uid === b.uid : !!a.login && lc(a.login) === lc(b.login));

  // Everything that changes who is on the code happens one after another.
  let line = Promise.resolve();
  const inLine = fn => { const p = line.then(fn); line = p.catch(e => log('GitHub collab: ' + e.message)); return p; };

  // ---------- on: add one person to every repo they work in, and accept for them ----------
  const grant = mid => inLine(() => grantNow(mid));
  const keyOf = (rec, repo) => Object.keys(rec.repos).find(k => lc(k) === lc(repo)) || repo;
  // Who put this GitHub account on this repo, as far as TribeCode wrote it down, under any name in the tribe: 'tribe',
  // 'before' (nobody here, so if they are on it the owner did that), or undefined when it can't be known.
  function whoPut(s, me, repo) {
    const all = [...Object.values(s.members).flatMap(r => [r, ...(r.was || [])]).filter(r => sameAccount(r, me)).map(r => r.repos[keyOf(r, repo)]),
      ...s.left.filter(x => sameAccount(x, me) && lc(x.repo) === lc(repo))].filter(Boolean);
    const ours = all.find(e => e.by === 'tribe' || e.state === 'invited');
    if (ours) return { by: 'tribe', inv: ours.inv };
    return { by: all.some(e => !e.by && ['member', 'asking'].includes(e.state)) ? undefined : 'before' };
  }
  async function grantNow(mid) {
    const m = member(mid); if (!builds(m) || !auto()) return null;
    const sec = W.readSecret(mid), login = sec.githubLogin; if (!login) return null;
    const list = reposOf(m); if (!list.length) return null;
    const me = { login, uid: sec.githubId || undefined };
    edit(s => {   // another GitHub account than last time: the one before is remembered, so both come off the day they leave
      const r = s.members[mid], all = r ? [r, ...(r.was || [])] : [], cur = all.find(a => sameAccount(a, me)) || { repos: {} };
      const was = all.filter(a => a !== cur).map(a => ({ login: a.login, uid: a.uid, repos: a.repos }));
      s.members[mid] = { login, uid: me.uid || cur.uid, repos: cur.repos, ...(was.length ? { was } : {}) };
    });
    me.uid = state().members[mid].uid;
    if (!me.uid && (me.uid = await numberOf(login) || undefined)) edit(s => { const r = s.members[mid]; if (r && sameAccount(r, me)) r.uid = me.uid; });
    let changed = false;
    for (const repo of list) {
      const rec = state().members[mid]; if (!rec || !sameAccount(rec, me)) break;   // they left, or switched accounts, meanwhile
      if ((rec.repos[keyOf(rec, repo)] || {}).state === 'member') continue;
      const { by, inv } = whoPut(state(), me, repo);
      const note = e => edit(s => {
        const r = s.members[mid], x = { by: by === 'tribe' ? by : undefined, inv, at: new Date().toISOString(), ...e };
        if (r && sameAccount(r, me)) { r.repos[keyOf(r, repo)] = x; if (['member', 'invited'].includes(x.state)) s.left = s.left.filter(y => !(sameAccount(y, me) && lc(y.repo) === lc(repo))); }
        else if (x.by === 'tribe') put(s, { id: mid, name: m.name, ...me, repo, ...x, how: 'todo' });   // they left while GitHub was adding them
      });
      changed = true;
      if (await isOwner(login, repo)) { note({ state: 'member', by: 'self' }); continue; }
      note({ state: 'asking' });   // written first: if this computer stops right here, nobody guesses later who added them
      const r = await asOwner(`/repos/${repo}/collaborators/${encodeURIComponent(login)}`, { method: 'PUT', json: { permission: permission() } });
      if (!r) { note({ state: 'waiting', error: 'The tribe owner has not linked GitHub yet' }); continue; }
      if (r.status === 204) { note({ state: 'member', by }); continue; }   // GitHub: they were on it already
      if (r.status !== 201) {
        const error = NO.includes(r.status) ? `The owner's GitHub sign-in can't add people to ${repo}` : `GitHub said: ${scrub(r.data && r.data.message) || 'HTTP ' + r.status}`;
        note({ state: r.status && r.status < 500 ? 'error' : 'asking', error });   // no answer: GitHub may have added them all the same
        log(`GitHub collab: ${login} -> ${repo}: ${error}`); continue;
      }
      // invited: accept it now with the member's own sign-in (scope repo), so there is no email to wait for
      const id = r.data && r.data.id;
      note({ state: 'invited', by: 'tribe', inv: id, url: `https://github.com/${repo}/invitations` });
      const a = sec.githubToken && id ? await call(`/user/repository_invitations/${id}`, { method: 'PATCH', token: sec.githubToken }) : null;
      if (a && a.status === 204) note({ state: 'member', by: 'tribe' });
      log(`GitHub collab: ${login} ${a && a.status === 204 ? 'joined' : 'invited to'} ${repo}`);
    }
    if (state().left.some(x => x.how === 'todo')) inLine(undo);
    if (changed) broadcast({ type: 'github-collab', member: mid });
    return state().members[mid] || null;
  }
  async function sweep() {
    for (const m of getMembers()) { if (builds(m) && W.readSecret(m.id).githubLogin) { try { await grant(m.id); } catch (e) { log('GitHub collab sweep: ' + e.message); } } }
  }

  // ---------- off: when they leave, or lose a project ----------
  const same = (a, b) => a.id === b.id && lc(a.repo) === lc(b.repo) && lc(a.login) === lc(b.login);
  const put = (s, x) => { const old = s.left.find(y => same(y, x)); if (old) Object.assign(old, x, { by: old.by || x.by, inv: old.inv || x.inv }); else s.left.push(x); };
  // Everything one person is on, or may be on, through this tribe: with every GitHub account they linked here.
  const places = (m, rec) => [rec, ...(rec.was || [])].flatMap(r => Object.entries(r.repos || {}).filter(([, e]) => e.by !== 'self').map(([repo, e]) => (
    { id: m.id, name: m.name, login: r.login, uid: r.uid, repo, by: e.by || (e.state === 'invited' ? 'tribe' : undefined), inv: e.inv, state: e.state, at: new Date().toISOString(), how: 'todo' })));

  // They left or were removed. `people` are the members as they were, and their saved sign-in is still there.
  function gone(people) {
    const st = state(), known = people.filter(m => m.role !== 'agent' && (st.members[m.id] || st.nudged[m.id] || W.readSecret(m.id).githubLogin));
    if (!known.length) return;
    edit(s => {
      for (const m of known) {
        const sec = W.readSecret(m.id), rec = s.members[m.id] || { login: sec.githubLogin, uid: sec.githubId, repos: {} };
        delete s.members[m.id]; delete s.nudged[m.id];
        if (!rec.login) continue;
        for (const repo of reposOf(m)) rec.repos[keyOf(rec, repo)] = rec.repos[keyOf(rec, repo)] || {};   // the owner may have added them by hand
        for (const x of places(m, rec)) put(s, x);
      }
    });
    inLine(undo);
  }
  // Their role or their projects changed: off what they lost, on what they gained.
  function changed(mid) {
    const m = member(mid); if (!m || m.role === 'agent') return;
    drop(m); grant(mid);
  }
  function drop(m) {
    const rec = state().members[m.id], all = projectRepos(), out = rec ? places(m, rec).filter(x => lost(m, x.repo, all)) : [];
    if (!out.length) return;
    edit(s => {
      for (const x of out) { put(s, x); for (const r of [s.members[m.id], ...(s.members[m.id].was || [])]) if (lc(r.login) === lc(x.login)) delete r.repos[x.repo]; }
    });
    inLine(undo);
  }

  async function takeBack(x, login) {   // an invitation they never accepted; false: GitHub didn't let us
    const r = await asOwner(`/repos/${x.repo}/invitations?per_page=100`);
    if (!r || r.status !== 200 || !Array.isArray(r.data)) return false;
    for (const i of r.data.filter(i => i.id === x.inv || (i.invitee && (i.invitee.id === x.uid || lc(i.invitee.login) === lc(login))))) {
      const d = await asOwner(`/repos/${x.repo}/invitations/${i.id}`, { method: 'DELETE' });
      if (!d || (d.status !== 204 && d.status !== 404)) return false;
    }
    return true;
  }
  // Take one person off one repo, and make sure. -> {} when they are off, else { why, error? } for the owner's list.
  async function takeOff(x) {
    if (!(await owner())) return { why: 'signin' };
    const login = await nameNow(x), back = x.state === 'member' || await takeBack(x, login);
    if (back && (await isOn(x.repo, login)) === false) return {};
    const r = await asOwner(`/repos/${x.repo}/collaborators/${encodeURIComponent(login)}`, { method: 'DELETE' }) || { status: 0 };
    if (NO.includes(r.status)) return { why: 'refused' };
    if (!r.status || r.status === 429 || r.status >= 500) return { why: 'away' };
    if (r.status !== 204) return { why: 'said', error: scrub(r.data && r.data.message) || 'HTTP ' + r.status };
    for (const ms of CHECKS) { await sleep(ms); if ((await isOn(x.repo, login)) !== true) return back ? {} : { why: 'refused' }; }
    return { why: 'still' };
  }
  // TribeCode didn't put them there, or was told not to touch GitHub: only look. The owner decides.
  async function look(x) {
    const on = await isOn(x.repo, await nameNow(x));
    return on || x.state === 'invited' || (on === null && x.state === 'member') ? { why: 'ask' } : {};
  }
  // Write down how it went. -> the entry that stays on the owner's list, or null
  // why: 'ask' TribeCode may not have added them · 'signin' the owner isn't signed in · 'refused' GitHub doesn't let that
  // sign-in do it · 'away' GitHub didn't answer · 'still' done, but GitHub still lets them in · 'said' anything else (error)
  const settle = (x, r) => edit(s => {
    const i = s.left.findIndex(y => same(y, x)); if (i < 0) return null;
    if (!r.why) { s.left.splice(i, 1); return null; }
    s.left[i] = { ...s.left[i], how: 'owner', why: r.why, error: r.error, told: true };
    return s.left[i];
  });
  async function undo() {
    const still = new Map(); let any = false;
    for (const x of state().left.filter(x => x.how === 'todo')) {
      any = true;
      // the same GitHub account is still here as another person (a second phone, someone who joined twice): it stays on
      if (await isOwner(x.login, x.repo)) { settle(x, {}); continue; }
      const st = state(), twin = getMembers().find(m => st.members[m.id] && sameAccount(st.members[m.id], x) && reposOf(m).some(r => lc(r) === lc(x.repo)));
      if (twin) {
        edit(s => { const r = s.members[twin.id], k = keyOf(r, x.repo); r.repos[k] = { ...(r.repos[k] || { state: x.state, at: x.at }), ...whoPut(s, x, x.repo) }; s.left = s.left.filter(y => !same(y, x)); });
        continue;
      }
      const r = await (x.by === 'tribe' && auto() ? takeOff(x) : look(x)), kept = settle(x, r);
      if (kept) { log(`GitHub collab: ${x.login} may still be on ${x.repo} (${r.why})`); if (!x.told) still.set(x.id, { id: x.id, name: x.name, repos: [...((still.get(x.id) || {}).repos || []), x.repo] }); }
      else if (x.by === 'tribe' && auto()) { log(`GitHub collab: ${x.login} is off ${x.repo}`); onOff(x); }
    }
    for (const p of still.values()) onStill(p);
    if (any) broadcast({ type: 'github-collab' });
  }
  // Try again: what GitHub didn't answer, or (all) everything it said no to.
  function again(all) {
    const due = x => x.how === 'owner' && x.why !== 'ask' && (all || ['away', 'signin'].includes(x.why));
    if (!state().left.some(due)) return;
    edit(s => { for (const x of s.left) if (due(x)) x.how = 'todo'; });
    inLine(undo);
  }
  // The owner opened the list: whoever was taken off on GitHub itself leaves it.
  let looked = 0;
  function recheck() {
    if (Date.now() - looked < (TEST ? 300 : 30_000)) return; looked = Date.now();
    inLine(async () => {
      let n = 0;
      for (const x of state().left.filter(x => x.how === 'owner' && x.state !== 'invited')) if ((await isOn(x.repo, await nameNow(x))) === false) { settle(x, {}); n++; }
      if (n) broadcast({ type: 'github-collab' });
    });
  }
  // The owner's answer for one person: off every repo they are listed for (or one: { id, repo }), or they stay.
  async function decide(me, { off, keep }) {
    const w = off || keep;
    for (const x of state().left.filter(x => x.how === 'owner' && x.id === w.id && (!w.repo || lc(x.repo) === lc(w.repo)))) {
      const r = off ? await inLine(() => takeOff(x)) : {};
      settle(x, r);
      if (off && !r.why) onOff(x, me);
    }
    broadcast({ type: 'github-collab' });
  }
  // For the windows that remove someone, or let you leave: the repos TribeCode takes them off. pid: out of that project only.
  function comesOff(m, pid) {
    const rec = state().members[m.id]; if (!rec || !auto()) return [];
    const all = projectRepos(), then = pid ? { ...m, projects: all.map(p => p.id).filter(id => id !== pid && canSee(m, id)) } : null;
    return names(places(m, rec).filter(x => x.by === 'tribe' && (!then || lost(then, x.repo, all))).map(x => x.repo));
  }

  // someone linked GitHub: they get the code. The owner did: so does everyone who waited for that, and whoever should be off comes off.
  const linked = mid => { if ((member(mid) || {}).role !== 'host') return grant(mid); again(true); return sweep(); };
  function tidy() {   // guest passes that ran out, people who left before TribeCode did this, and what GitHub didn't answer
    const former = store.readJSON('.tribe/former-members.json', []) || [];
    for (const mid of Object.keys(state().members)) {
      const m = member(mid);
      if (m) drop(m); else gone([{ id: mid, name: (former.filter(f => f.id === mid).pop() || {}).name || state().members[mid].login }]);
    }
    if (state().left.some(x => x.how === 'todo')) inLine(undo);
    again();
  }
  if (!OFF) {
    const soon = setTimeout(() => { tidy(); again(true); sweep().catch(() => {}); }, 4000); if (soon.unref) soon.unref();
    const t = setInterval(tidy, TEST ? 1500 : 5 * 60_000); if (t.unref) t.unref();
  }

  // ---------- the one reminder ----------
  const nudge = me => !!(reposOf(me).length && !W.readSecret(me.id).githubToken && !state().nudged[me.id]);
  const nudged = me => edit(s => { s.nudged[me.id] = new Date().toISOString(); });

  async function view(me) {
    const boss = await owner().catch(() => null), st = state(), host = me.role === 'host';
    const show = mid => { const r = st.members[mid]; return { login: (r && r.login) || W.readSecret(mid).githubLogin || null, repos: Object.fromEntries(Object.entries((r && r.repos) || {}).map(([k, e]) => [k, { state: e.state === 'asking' ? (e.error ? 'error' : 'waiting') : e.state, at: e.at, error: e.error, url: e.url }])) }; };
    const out = { repos: host ? repos() : reposOf(me), teamRepos: host ? teamRepos() : [], auto: auto(), permission: permission(), owner: { ready: !!boss, via: boss ? boss.via : null }, me: show(me.id) };
    if (host) {
      out.members = getMembers().filter(human).map(m => ({ id: m.id, name: m.name, ...show(m.id) }));
      out.left = st.left.filter(x => x.how === 'owner').map(({ id, name, login, repo, why, error, at }) => ({ id, name, login, repo, why, error, at, url: `https://github.com/${repo}/settings/access` }));
      if (out.left.length) recheck();
    }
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
    if (m === 'POST') {
      const body = await readBody(req).catch(() => ({})) || {};
      if (body.off || body.keep) await decide(me, body); else await sweep();
      return send(res, 200, { collab: await view(me) });
    }
    return null;
  }

  return { route, grant, linked, sweep, nudge, repos, view, gone, changed, comesOff, tidy };
};
