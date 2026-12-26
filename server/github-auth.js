// Sign in to GitHub inside TribeCode, so pushes just work (no token pasting, no terminal).
//
//   1. GitHub's OAuth device flow (preferred): TribeCode shows a short code, you type it at github.com/login/device,
//      TribeCode polls until GitHub hands over a token. Needs an OAuth App client id (no secret): env
//      TRIBE_GITHUB_CLIENT_ID, or the host pastes it in Settings › GitHub (.tribe/github.json). docs/GITHUB-AND-FOLDERS.md
//   2. "Use my GitHub CLI login": on the host computer only, reuse `gh auth token` when gh is installed and signed in.
//   3. Paste a token (the old way), checked against GitHub before it is saved.
// The token is saved where TribeCode already keeps a member's GitHub token (workspace.js writeSecret:
// .tribe/secrets/<member>.json, 0600) and is never sent to a browser. So the flow's GitHub step (flow.js tokenOwner),
// "Push my branch" (workspace.js pushAs) and, through pushAuth(), the repo autopilot and the integrator all use it.
// Test hooks: TRIBE_GITHUB_WEB (default https://github.com) and TRIBE_GITHUB_API (default https://api.github.com).
//
// API:
//   GET    /api/github              -> { configured, signedIn, login, via, flow, gh?, local, canConfigure, clientId? }
//   PUT    /api/github/config       { clientId }                     host only
//   POST   /api/github/device       -> { userCode, verificationUri, expiresAt, interval }   start the device flow
//   GET    /api/github/device       -> { state: pending|ok|expired|denied|error|none, login?, error? }
//   DELETE /api/github/device       cancel
//   POST   /api/github/gh           host computer only: use the gh CLI's login
//   POST   /api/github/web          { origin }   web sign-in: -> { verificationUri }, and a cookie for the way back
//   GET    /api/github/web/done, /callback        the browser is back from GitHub; no key needed (see finishWeb)
//   POST   /api/github/web/done     the form on the page that asks "Link @them to Maya?" (see askPage)
//   POST   /api/github/token        { token }   checked against GitHub, then saved
//   POST   /api/github/signout
//   GET    /api/github/repos                    the signed-in person's own places on GitHub, newest first (feat/setup-github)
//   POST   /api/github/repos        { name, private? }   make one on their account (private unless they say otherwise)
'use strict';
const { run } = require('./gitutil');

const API = () => String(process.env.TRIBE_GITHUB_API || 'https://api.github.com').replace(/\/+$/, '');
const WEB = () => String(process.env.TRIBE_GITHUB_WEB || 'https://github.com').replace(/\/+$/, '');
// Least privilege (docs/GITHUB-CONNECT.md): an OAuth App asks for "repo" only (no "workflow"; TRIBE_GITHUB_SCOPE to
// change it). A GitHub App (client id Iv…) asks for no scope at all: its permissions are set on the app, and a member's
// sign-in only reaches the repos the app is installed on.
const SCOPE = () => String(process.env.TRIBE_GITHUB_SCOPE || 'repo').trim();
const isApp = id => /^Iv/.test(String(id || ''));
// Web sign-in (no code to type, no "requested from <IP>" page): the relay's broker holds the client secret and the one
// callback for every tribe (relay/src/ghauth.mjs). TRIBE_GITHUB_BROKER (or Settings broker) picks another one, "off" turns
// it off. Or, for a self-hoster with a fixed address, TRIBE_GITHUB_CLIENT_SECRET: this server does the swap itself at
// <its address>/api/github/web/callback. With neither, Connect GitHub falls back to the short code (device flow).
const BROKER_DEFAULT = 'https://auth.tribecode.org';
// TribeCode's own OAuth App client id (public, not a secret). Camp sets it in ONE place: config/github-client-id (a plain
// text file in the repo; scripts/bundle-server.js bakes it into the desktop app's server). This constant is the fallback.
// The Client ID lives in config/github-client-id (set 2026-11-30). Leave this empty.
const BUILTIN_CLIENT_ID = '';
const CID_RE = /^[A-Za-z0-9._-]{8,80}$/;
// The id from config/github-client-id: the first line that isn't empty or a # comment. Inside the desktop app's
// standalone server the file is not on disk, so the bundle passes it as globalThis.__TRIBE_GH_CLIENT_ID.
// Test hook: TRIBE_GITHUB_CLIENT_FILE (another file to read; also lets a TRIBE_TEST server use a built-in id).
function fileClientId() {
  const pick = t => { const l = String(t || '').split(/\r?\n/).map(x => x.trim()).find(x => x && !x.startsWith('#')) || ''; return CID_RE.test(l) ? l : ''; };
  if (process.env.TRIBE_GITHUB_CLIENT_FILE) { try { return pick(require('node:fs').readFileSync(process.env.TRIBE_GITHUB_CLIENT_FILE, 'utf8')); } catch { return ''; } }
  if (typeof globalThis.__TRIBE_GH_CLIENT_ID === 'string') return pick(globalThis.__TRIBE_GH_CLIENT_ID);
  try { return pick(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'config', 'github-client-id'), 'utf8')); } catch { return ''; }
}
const TOKEN_RE = /^[\w-]{20,400}$/;
function openUrl(u) {
  if (!/^https?:\/\/[^\s"]+$/.test(String(u || ''))) return false;
  const [cmd, args] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', u]] : process.platform === 'darwin' ? ['open', [u]] : ['xdg-open', [u]];
  try { const c = require('node:child_process').spawn(cmd, args, { detached: true, stdio: 'ignore' }); c.on('error', () => {}); c.unref(); return true; } catch { return false; }
}
const scrub = s => String(s || '').replace(/(gh[pousr]_|github_pat_)[\w]+/g, '***').slice(0, 200);

module.exports = function githubAuth({ W, store, getMembers, isLocal, str, broadcast = () => {}, log = () => {}, collab = () => null, onEnded = () => {} }) {   // collab: server/ghcollab.js (instant repo access); onEnded(member id): GitHub ended their sign-in
  const CONF = '.tribe/github.json';
  const conf = () => store.readJSON(CONF, {}) || {};
  // TribeCode's own GitHub OAuth App (BUILTIN_CLIENT_ID, a public id: the device flow needs no secret), so "Connect GitHub"
  // works out of the box once it is filled in. A host's own id (env or Settings) still wins. Tests opt out with TRIBE_TEST.
  const builtIn = process.env.TRIBE_TEST && !process.env.TRIBE_GITHUB_CLIENT_FILE ? '' : (fileClientId() || BUILTIN_CLIENT_ID);
  const clientId = () => (process.env.TRIBE_GITHUB_CLIENT_ID || conf().clientId || builtIn || '').trim() || null;
  const source = () => (process.env.TRIBE_GITHUB_CLIENT_ID ? 'env' : conf().clientId ? 'settings' : builtIn ? 'tribecode' : null);
  const err = (status, msg) => Object.assign(new Error(msg), { status });
  const human = me => me && me.role !== 'agent' && me.role !== 'spectator';

  async function call(url, { method = 'GET', form, json, token, timeout = 15_000 } = {}) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout);
    try {
      const res = await fetch(url, { method, signal: ctl.signal, body: form ? new URLSearchParams(form).toString() : json ? JSON.stringify(json) : undefined,
        headers: { Accept: 'application/json', 'User-Agent': 'TribeCode', ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : json ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' } : {}) } });
      const data = await res.json().catch(() => ({}));
      return { status: res.status, data };
    } catch (e) { throw err(502, `could not reach GitHub (${e.name === 'AbortError' ? 'timed out' : e.message})`); }
    finally { clearTimeout(t); }
  }
  async function whoami(token) {
    const r = await call(API() + '/user', { token });
    if (r.status === 401) throw err(401, 'GitHub did not accept that token');
    if (r.status >= 300 || !r.data || !r.data.login) throw err(502, `GitHub answered HTTP ${r.status}`);
    return { login: r.data.login, id: Number(r.data.id) || undefined };
  }
  const here = mid => getMembers().some(m => m.id === mid && !m.removed);
  async function save(mid, token, via, t = {}) {
    if (!TOKEN_RE.test(token)) throw err(400, 'that token does not look right');
    const { login, id } = await whoami(token);
    if (!here(mid)) throw err(410, 'You are not in this tribe any more.');   // they left while GitHub was asking
    const { githubRefresh, githubExpires, githubRefreshExpires, ...prev } = W.readSecret(mid);
    W.writeSecret(mid, { ...prev, githubToken: token, githubLogin: login, githubId: id, githubVia: via, githubAt: new Date().toISOString(), ...expiry(t) });
    broadcast({ type: 'github', member: mid, signedIn: true });
    log(`GitHub: ${login} signed in (${via})`);
    const cb = collab(); if (cb) cb.linked(mid).catch(e => log('GitHub collab: ' + e.message));   // on the tribe's code at once (docs/GITHUB-CONNECT.md)
    return login;
  }
  function signOut(mid) {
    const { githubToken, githubLogin, githubId, githubVia, githubAt, githubRefresh, githubExpires, githubRefreshExpires, ...rest } = W.readSecret(mid);
    W.writeSecret(mid, Object.keys(rest).length ? rest : null);
    flows.delete(mid);
  }
  // They left the tribe, or were removed: nothing of theirs stays (docs/SCAN-FIXES.md, section 5).
  function forget(mid) {
    const f = flows.get(mid); if (f) { clearTimeout(f.timer); flows.delete(mid); }
    if (Object.keys(W.readSecret(mid)).length) W.writeSecret(mid, null);
  }
  // The same for guest passes that ran out, and for people who left before TribeCode did this.
  function clean() {
    for (const m of getMembers()) if (m.guestUntil && Date.parse(m.guestUntil) <= Date.now()) forget(m.id);
    for (const f of store.readJSON('.tribe/former-members.json', []) || []) if (f && f.id && !here(f.id)) forget(f.id);
  }
  { const t = setInterval(clean, process.env.TRIBE_TEST ? 1500 : 5 * 60_000), soon = setTimeout(clean, 6000); if (t.unref) t.unref(); if (soon.unref) soon.unref(); }

  // ---------- pick or create (feat/setup-github): the person's own GitHub, with their own saved sign-in ----------
  // The token is read here and never leaves the server; a browser only ever sees names and links.
  const NAME_RE = /^[A-Za-z0-9._-]{1,100}$/;
  const repoView = r => ({ name: String(r.full_name || ''), private: r.private !== false, url: r.html_url || (r.full_name ? `https://github.com/${r.full_name}` : null), updated: r.pushed_at || r.updated_at || null });
  function mine(me) {
    const t = W.readSecret(me.id).githubToken;
    if (!t) throw err(401, 'Connect GitHub first.');
    return t;
  }
  async function repos(me) {
    const r = await call(API() + '/user/repos?per_page=60&sort=updated&affiliation=owner,collaborator,organization_member', { token: mine(me) });
    if (r.status === 401) throw err(401, 'GitHub no longer accepts the saved sign-in. Sign in again.');
    if (r.status >= 300 || !Array.isArray(r.data)) throw err(502, `GitHub answered HTTP ${r.status}`);
    return r.data.filter(x => x && x.full_name && !x.archived && (!x.permissions || x.permissions.push !== false)).slice(0, 60).map(repoView);
  }
  async function createRepo(me, body) {
    const name = str(body.name, 100).trim().replace(/\s+/g, '-');
    if (!NAME_RE.test(name) || /^\.+$/.test(name)) throw err(400, 'Use letters, numbers, dashes, dots or underscores for the name.');
    const r = await call(API() + '/user/repos', { method: 'POST', token: mine(me), json: { name, private: body.private !== false, description: str(body.description, 200) || 'Made with TribeCode', auto_init: false } });
    if (r.status === 401) throw err(401, 'GitHub no longer accepts the saved sign-in. Sign in again.');
    if (r.status === 403) throw err(403, 'That GitHub sign-in is not allowed to create one. Pick one you already have, or sign in again.');
    if (r.status === 422) throw err(409, `You already have one called ${name} on GitHub. Pick it from the list, or use another name.`);
    if (r.status >= 300 || !r.data || !r.data.full_name) throw err(502, `GitHub could not create it (HTTP ${r.status}${r.data && r.data.message ? ': ' + scrub(r.data.message).slice(0, 80) : ''})`);
    log(`GitHub: ${W.readSecret(me.id).githubLogin || me.name} created ${r.data.full_name}`);
    return repoView(r.data);
  }

  // ---------- device flow ----------
  const flows = new Map();   // member id -> { deviceCode, userCode, uri, expires, interval, state, login, error, timer }
  function viewFlow(f) { return f ? { state: f.state, web: !!f.web, userCode: f.userCode, verificationUri: f.uri, expiresAt: new Date(f.expires).toISOString(), interval: f.interval, login: f.login || null, error: f.error || null } : { state: 'none' }; }
  async function start(me) {
    const cid = clientId();
    if (!cid) throw err(400, 'GitHub sign-in needs an OAuth App client id first (Settings › Projects and backup)');
    const old = flows.get(me.id); if (old) clearTimeout(old.timer);
    const r = await call(WEB() + '/login/device/code', { method: 'POST', form: isApp(cid) ? { client_id: cid } : { client_id: cid, scope: SCOPE() } });
    if (r.data.error) throw err(r.data.error === 'device_flow_disabled' ? 400 : 502, r.data.error === 'device_flow_disabled'
      ? 'Device Flow is off for this OAuth App: on GitHub, open the app\'s settings and tick "Enable Device Flow"'
      : r.data.error === 'unauthorized_client' || r.data.error === 'incorrect_client_credentials' ? 'GitHub does not know that client id: check it in Settings › Projects and backup'
      : `GitHub said: ${scrub(r.data.error_description || r.data.error)}`);
    if (r.status >= 300 || !r.data.device_code || !r.data.user_code) throw err(502, `GitHub could not start the sign-in (HTTP ${r.status})`);
    const f = { deviceCode: r.data.device_code, userCode: r.data.user_code, uri: r.data.verification_uri || `${WEB()}/login/device`,
      expires: Date.now() + (Number(r.data.expires_in) || 900) * 1000, interval: Math.max(1, Number(r.data.interval) || 5), state: 'pending', timer: null };
    flows.set(me.id, f);
    const tick = async () => {
      if (flows.get(me.id) !== f || f.state !== 'pending') return;
      if (Date.now() > f.expires) { f.state = 'expired'; return; }
      try {
        const p = await call(WEB() + '/login/oauth/access_token', { method: 'POST', form: { client_id: cid, device_code: f.deviceCode, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' } });
        if (flows.get(me.id) !== f) return;
        const e = p.data.error;
        if (p.data.access_token) {
          try { f.login = await save(me.id, p.data.access_token, 'device'); f.state = 'ok'; } catch (x) { f.state = 'error'; f.error = x.message; }
          f.deviceCode = null; return;
        }
        if (e === 'authorization_pending') {}
        else if (e === 'slow_down') f.interval = Number(p.data.interval) || f.interval + 5;
        else if (e === 'expired_token') { f.state = 'expired'; return; }
        else if (e === 'access_denied') { f.state = 'denied'; return; }
        else if (e) { f.state = 'error'; f.error = scrub(p.data.error_description || e); return; }
      } catch (x) { log('GitHub device poll: ' + x.message); }   // network blip: keep trying until it expires
      f.timer = setTimeout(tick, f.interval * 1000); if (f.timer.unref) f.timer.unref();
    };
    f.timer = setTimeout(tick, f.interval * 1000); if (f.timer.unref) f.timer.unref();
    return viewFlow(f);
  }

  // ---------- web sign-in (docs/GITHUB-CONNECT.md) ----------
  const crypto = require('node:crypto');
  const b64u = b => Buffer.from(b).toString('base64url');
  const sha = s => crypto.createHash('sha256').update(String(s)).digest('base64url');
  const expiry = t => {
    const now = Date.now(), o = {};
    if (t.refresh_token) o.githubRefresh = String(t.refresh_token);
    if (t.expires_in) o.githubExpires = new Date(now + Number(t.expires_in) * 1000).toISOString();
    if (t.refresh_token_expires_in) o.githubRefreshExpires = new Date(now + Number(t.refresh_token_expires_in) * 1000).toISOString();
    return o;
  };
  const secret = () => String(process.env.TRIBE_GITHUB_CLIENT_SECRET || '').trim();
  const broker = () => {
    const b = String(process.env.TRIBE_GITHUB_BROKER || conf().broker || (process.env.TRIBE_TEST ? '' : BROKER_DEFAULT)).trim().replace(/\/+$/, '');
    return !b || b === 'off' || !/^https?:\/\/[^\s/]+/.test(b) ? '' : b;
  };
  let probe = { at: 0, url: '', ok: false };
  async function webMode() {
    const cid = clientId(); if (!cid) return null;
    if (secret()) return 'self';
    const b = broker(); if (!b) return null;
    if (probe.url !== b || Date.now() - probe.at > (probe.ok ? 10 * 60_000 : 60_000)) {
      probe = { at: Date.now(), url: b, ok: false };
      try { const r = await call(b + '/gh/health', { timeout: 5000 }); probe.ok = !!(r.status === 200 && r.data && r.data.ok && r.data.clientId === cid); } catch {}
    }
    return probe.ok ? 'broker' : null;
  }
  // docs/SIGN-IN-PLAIN.md part B: the broker can also say WHO someone is on GitHub, so "Continue with GitHub" works on a
  // tribe with no setup (server/oauth.js). -> { url } once the broker has said so (signin: true), else null. The answer
  // is remembered for 10 minutes (1 when it said no) and asked again in the background, so nobody waits on it; only the
  // very first question waits, and for 1.5 seconds at most.
  let idProbe = { at: 0, url: '', ok: false }, idAsking = null;
  function askSignin(b) {
    if (!idAsking) idAsking = call(b + '/gh/health', { timeout: 5000 }).then(r => { idProbe = { at: Date.now(), url: b, ok: !!(r.status === 200 && r.data && r.data.ok && r.data.signin === true) }; }, () => { idProbe = { at: Date.now(), url: b, ok: false }; }).then(() => { idAsking = null; });
    return idAsking;
  }
  function signinBroker() {
    const b = broker(); if (!b) return null;
    if (idProbe.url !== b || Date.now() - idProbe.at > (idProbe.ok ? 10 * 60_000 : 60_000)) askSignin(b);
    return idProbe.ok && idProbe.url === b ? { url: b } : null;
  }
  async function signinBrokerNow() {
    const b = broker(); if (!b) return null;
    if (idProbe.url !== b) await Promise.race([askSignin(b), new Promise(r => { const t = setTimeout(r, 1500); if (t.unref) t.unref(); })]);
    return signinBroker();
  }
  // where the browser comes back to: the address this person opened the tribe at (the Host they used), never another
  function returnBase(req, origin) {
    let u; try { u = new URL(String(origin || '')); } catch { throw err(400, 'origin needed'); }
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
    if (u.host.toLowerCase() !== host && !(isLocal(req) && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname))) throw err(400, 'that is not this tribe’s address');
    if (!/^https?:$/.test(u.protocol)) throw err(400, 'origin needed');
    return u.origin;
  }
  async function startWeb(req, me, origin) {
    const mode = await webMode(); if (!mode) throw err(400, 'GitHub web sign-in is not set up here: use the code instead');
    const old = flows.get(me.id); if (old) clearTimeout(old.timer);
    const id = b64u(crypto.randomBytes(18)), base = returnBase(req, origin), cid = clientId(), https = base.startsWith('https:');
    if (mode === 'broker' && !https && !/^http:\/\/(localhost|127(\.\d+){3}|\[::1\]|[\w.-]+\.localhost)(:\d+)?$/i.test(base)) throw err(400, 'web sign-in needs a secure address (https): use the code instead');   // the broker sends a sign-in nowhere else
    // The sign-in belongs to the browser where Connect GitHub was pressed: it gets a cookie, and has it when it comes back.
    // On https the name starts with __Host-, so no other name on the same domain can set it. mark: that cookie, hashed.
    const pair = `${https ? '__Host-' : ''}tc_github=${b64u(crypto.randomBytes(24))}`, cookie = `${pair}; Path=${https ? '/' : '/api/github/web'}; HttpOnly; SameSite=Lax; Max-Age=900${https ? '; Secure' : ''}`;
    const f = { web: true, mode, id, mark: sha(pair), ask: null, userCode: null, uri: null, expires: Date.now() + 15 * 60_000, interval: 2, state: 'pending', timer: null };
    if (mode === 'broker') {
      const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys(); f.ecdh = ecdh;
      const u = new URL(broker() + '/gh/start');
      u.searchParams.set('r', base + '/api/github/web/done'); u.searchParams.set('k', b64u(ecdh.getPublicKey())); u.searchParams.set('f', id);
      f.uri = u.href;
    } else {
      f.verifier = b64u(crypto.randomBytes(32)); f.callback = base + '/api/github/web/callback';
      const u = new URL(WEB() + '/login/oauth/authorize');
      u.searchParams.set('client_id', cid); u.searchParams.set('redirect_uri', f.callback); u.searchParams.set('state', id);
      u.searchParams.set('code_challenge', b64u(crypto.createHash('sha256').update(f.verifier).digest())); u.searchParams.set('code_challenge_method', 'S256');
      if (!isApp(cid)) u.searchParams.set('scope', SCOPE());
      f.uri = u.href;
    }
    flows.set(me.id, f);
    f.timer = setTimeout(() => { if (f.state === 'pending') f.state = 'expired'; f.ask = null; }, 15 * 60_000); if (f.timer.unref) f.timer.unref();
    return { flow: { ...viewFlow(f), web: true }, cookie };
  }
  const byFlow = id => { for (const [mid, f] of flows) if (f.web && f.id === id && f.state === 'pending' && Date.now() < f.expires) return [mid, f]; return [null, null]; };
  function unseal(f, sealed) {
    const buf = Buffer.from(String(sealed || ''), 'base64url'); if (buf.length < 65 + 12 + 17) throw err(400, 'bad sign-in');
    const key = crypto.createHash('sha256').update(f.ecdh.computeSecret(buf.subarray(0, 65))).digest();
    const iv = buf.subarray(65, 77), ct = buf.subarray(77, buf.length - 16), tag = buf.subarray(buf.length - 16);
    const d = crypto.createDecipheriv('aes-256-gcm', key, iv); d.setAuthTag(tag);
    return JSON.parse(Buffer.concat([d.update(ct), d.final()]).toString('utf8'));
  }
  async function swap(form) {
    const r = await call(WEB() + '/login/oauth/access_token', { method: 'POST', form: { client_id: clientId(), client_secret: secret(), ...form } });
    if (!r.data || !r.data.access_token) throw Object.assign(err(502, `GitHub said: ${scrub((r.data && (r.data.error_description || r.data.error)) || 'HTTP ' + r.status)}`), { code: r.data && r.data.error });
    return r.data;
  }
  const OLD = { ok: false, msg: 'That sign-in is finished or too old. Go back to TribeCode and press Connect GitHub again.' };
  const failed = (f, e) => { f.state = e.denied ? 'denied' : 'error'; f.error = e.denied ? null : scrub(e.message); return { ok: false, msg: e.denied ? 'GitHub sign-in was cancelled.' : 'GitHub sign-in did not finish. Go back to TribeCode and try again.' }; };
  async function keep(mid, f, t) { f.login = await save(mid, t.access_token, 'web', t); f.state = 'ok'; return { ok: true, login: f.login }; }
  // Back from GitHub. In the browser that started: saved at once. In any other (a Home Screen app on a phone opens GitHub in
  // a browser of its own, or someone was sent the link) nothing is saved until the person there has said yes (askPage).
  async function finishWeb(req, url, how) {
    const q = url.searchParams, [mid, f] = byFlow(how === 'callback' ? q.get('state') : q.get('f'));
    if (!f || f.ask) return OLD;
    try {
      let t;
      if (how === 'callback') { if (q.get('error')) throw Object.assign(new Error(q.get('error')), { denied: q.get('error') === 'access_denied' }); t = await swap({ code: q.get('code') || '', redirect_uri: f.callback, code_verifier: f.verifier }); }
      else { if (q.get('err')) throw Object.assign(new Error(q.get('err')), { denied: q.get('err') === 'denied' }); t = unseal(f, q.get('gh')); }
      if (String(req.headers.cookie || '').split(/;\s*/).some(c => sha(c) === f.mark)) return await keep(mid, f, t);
      const { login } = await whoami(t.access_token), code = b64u(crypto.randomBytes(24)), who = getMembers().find(m => m.id === mid) || {};
      f.ask = { t, code: sha(code) };
      return { ask: { flow: f.id, code, login, name: who.name || '', tribe: (store.readJSON('.tribe/tribe.json', {}) || {}).name || 'this tribe' } };
    } catch (e) { return failed(f, e); }
    finally { f.ecdh = null; f.verifier = null; }
  }
  // Yes or no from that page. Its code was never anywhere else.
  async function answerWeb(req) {
    const text = await new Promise((ok, no) => { let s = ''; req.on('data', d => { s += d; if (s.length > 4096) { no(err(413, 'too large')); req.destroy(); } }); req.on('end', () => ok(s)); req.on('error', no); });
    const q = new URLSearchParams(text), [mid, f] = byFlow(q.get('flow')), a = f && f.ask;
    if (!a || sha(q.get('code') || '') !== a.code) return OLD;
    f.ask = null;
    if (q.get('link') !== 'yes') { f.state = 'denied'; return { ok: false, msg: 'Nothing was linked. You can close this tab.' }; }
    try { return await keep(mid, f, a.t); } catch (e) { return failed(f, e); }
  }
  const escq = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const askPage = (res, a) => {
    const [login, name, tribe] = [a.login, a.name, a.tribe].map(escq);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "frame-ancestors 'none'" });
    res.end(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Link GitHub · TribeCode</title><link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/fonts.css"><link rel="stylesheet" href="/styles.css">`
      + `<style>body{display:grid;place-items:center;min-height:100dvh;margin:0;padding:24px 16px}form{width:100%;max-width:420px}h1{font:700 24px/1.25 var(--display);margin:0 0 12px;overflow-wrap:anywhere}p{font-size:15px;line-height:1.55;margin:0 0 12px;overflow-wrap:anywhere}.btn{width:100%;height:48px;margin-top:8px;font-size:15px}</style>`
      + `<body class="dark"><form method="post" action="/api/github/web/done"><h1>Link @${login} to ${name}?</h1>`
      + `<p>${name} is in ${tribe}. TribeCode there will save ${name}’s code with this GitHub account.</p><p style="color:var(--muted)">Press Link GitHub only if you are ${name} and you started this just now. If someone sent you a link, press No.</p>`
      + `<input type="hidden" name="flow" value="${a.flow}"><input type="hidden" name="code" value="${a.code}"><button class="btn primary" name="link" value="yes">Link GitHub</button><button class="btn" name="link" value="no">No</button></form></body></html>`);
    return true;
  };
  const donePage = (res, o) => {
    const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GitHub · TribeCode</title><link rel="stylesheet" href="/tokens.css">`
      + `<body style="font:16px system-ui;background:var(--bg,#12151A);color:var(--text,#E6E9EE);display:grid;place-items:center;min-height:90vh;margin:0;padding:24px;text-align:center"><div style="max-width:28em">`
      + (o.ok ? `<p style="font-size:20px;margin:0 0 8px">GitHub is linked${o.login ? ` as @${String(o.login).replace(/[^\w-]/g, '')}` : ''}.</p><p>You can close this tab and go back to TribeCode.</p>` : `<p>${o.msg}</p>`)
      + `</div><script>setTimeout(function(){try{window.close()}catch(e){}},${o.ok ? 600 : 4000})</script>`;
    res.writeHead(o.ok ? 200 : 400, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }); res.end(html);
    return true;
  };
  // GitHub App sign-ins last 8 hours: renew them before they run out (the refresh needs the secret: the broker or ours)
  async function renew(mid) {
    const s = W.readSecret(mid); if (!s.githubRefresh || !s.githubExpires) return false;
    if (Date.parse(s.githubExpires) - Date.now() > 20 * 60_000) return false;
    let t = null, no = '';
    if (secret()) t = await swap({ grant_type: 'refresh_token', refresh_token: s.githubRefresh }).catch(e => { no = e.code; return null; });
    else if (broker()) { const r = await call(broker() + '/gh/refresh', { method: 'POST', json: { refresh_token: s.githubRefresh } }).catch(() => null), d = (r && r.data) || {}; if (d.access_token) t = d; else no = d.error; }
    if (!t) log('GitHub: could not renew the sign-in for ' + (s.githubLogin || mid));
    if (!here(mid) || W.readSecret(mid).githubRefresh !== s.githubRefresh) return false;   // they left or signed out meanwhile
    if (no === 'bad_refresh_token') ended(mid, s.githubLogin);
    if (!t) return false;
    W.writeSecret(mid, { ...W.readSecret(mid), githubToken: t.access_token, githubAt: new Date().toISOString(), ...expiry(t) });
    return true;
  }
  // GitHub doesn't know this sign-in any more: it was taken back there, it ran out, or a copy of it was renewed somewhere
  // else. Nothing can be saved with it, so it goes, and the person hears about it instead of thinking they are connected.
  function ended(mid, login) {
    signOut(mid);
    flows.set(mid, { state: 'error', error: `GitHub ended the sign-in${login ? ' of @' + login : ''}. Connect GitHub again.`, expires: Date.now(), interval: 5 });
    onEnded(mid);
  }
  const renewAll = async () => { for (const m of getMembers()) { try { await renew(m.id); } catch {} } };
  { const t = setInterval(() => renewAll().catch(() => {}), 10 * 60_000); if (t.unref) t.unref(); setTimeout(() => renewAll().catch(() => {}), 5000).unref(); }

  // ---------- gh CLI ----------
  async function useGh(me) {
    if (process.env.TRIBE_NO_GH) throw err(400, 'the GitHub CLI is turned off here');
    const r = await run('gh', ['auth', 'token', '--hostname', 'github.com'], { timeout: 8000, env: W.NOPROMPT });
    const token = (r.out || '').split('\n')[0].trim();
    if (r.code || !token) throw err(400, r.code === 127 || /ENOENT/.test(r.err) ? 'the GitHub CLI (gh) is not installed on this computer' : 'the GitHub CLI is not signed in: run `gh auth login` once, or sign in with GitHub here');
    return save(me.id, token, 'gh');
  }

  // A host token for pushes that run on their own (the repo autopilot, the integrator): the host's saved GitHub login.
  function pushAuth() {
    const host = getMembers().find(m => m.role === 'host' && W.hasToken(m.id));
    return host ? W.pushEnv(host.id) : { args: [], env: {} };
  }

  async function status(req, me) {
    const s = W.readSecret(me.id), local = isLocal(req), host = me.role === 'host';
    return { configured: !!clientId(), web: !!(await webMode().catch(() => null)), app: isApp(clientId()), source: source(), ...(host ? { clientId: clientId() } : {}), signedIn: !!s.githubToken, login: s.githubToken ? s.githubLogin || null : null,
      via: s.githubToken ? s.githubVia || 'token' : null, flow: viewFlow(flows.get(me.id)), local, canConfigure: host && human(me),
      gh: local && !process.env.TRIBE_NO_GH ? await W.ghStatus().catch(() => null) : null,
      nudge: !!(collab() && collab().nudge(me) && clientId()) };   // feat/gh-nudge: one skippable "Link GitHub" reminder
  }

  // ---------- is this person (or this computer) signed in to GitHub? (feat/tasks-company) ----------
  // GET /api/github/detect[?force=1]: a member, or anyone on the host computer itself (setup before a tribe exists).
  // { ready: 'oauth'|'gh'|'git'|null, oauth: { configured, signedIn, login }, gh: { installed, signedIn, user },
  //   git: { installed, version, helper, credential: 'stored'|'helper'|null }, local, platform }. Never a token.
  async function gitStatus() {
    const v = await run('git', ['--version'], { timeout: 5000, env: W.NOPROMPT });
    if (v.code) return { installed: false, version: null, helper: null, credential: null };
    const h = await run('git', ['config', '--global', '--get', 'credential.helper'], { timeout: 5000, env: W.NOPROMPT });
    const helper = (h.out || '').trim().split('\n')[0] || null;
    let stored = false;
    try { stored = /github\.com/.test(require('node:fs').readFileSync(require('node:path').join(require('node:os').homedir(), '.git-credentials'), 'utf8')); } catch {}
    return { installed: true, version: ((v.out || '').match(/\d+\.\d+(\.\d+)?/) || [null])[0], helper, credential: stored ? 'stored' : helper ? 'helper' : null };
  }
  async function detect(req, me, force) {
    const local = isLocal(req), s = me ? W.readSecret(me.id) : {}, tools = local && !process.env.TRIBE_NO_GH;
    const [gh, git] = tools ? await Promise.all([W.ghStatus(force).catch(() => null), gitStatus().catch(() => null)]) : [null, null];
    const signedIn = !!s.githubToken;
    return { ready: signedIn ? 'oauth' : gh && gh.signedIn ? 'gh' : git && git.credential === 'stored' ? 'git' : null,
      oauth: { configured: !!clientId(), signedIn, login: signedIn ? s.githubLogin || null : null, member: !!(me && human(me)) },
      gh, git, local, platform: process.platform };
  }

  async function route(req, res, { m, b, c, me, url, readBody, send, fail }) {
    // the browser coming back from GitHub (no TribeCode key on that request: the flow id, the sealed token and the cookie are the proof)
    if (b === 'web' && (c === 'done' || c === 'callback') && m === 'GET') { const o = await finishWeb(req, url || new URL(req.url, 'http://x'), c); return o.ask ? askPage(res, o.ask) : donePage(res, o); }
    if (b === 'web' && c === 'done' && m === 'POST') return donePage(res, await answerWeb(req).catch(() => OLD));
    if (b === 'detect' && m === 'GET') {
      if (!me && !isLocal(req)) return fail(res, 401, 'not a member of this tribe');
      try { return send(res, 200, { detect: await detect(req, me && human(me) ? me : null, /[?&]force=1\b/.test(req.url || '')) }); } catch (e) { return fail(res, e.status || 500, e.message); }
    }
    if (!me) return fail(res, 401, 'not a member of this tribe');
    if (!human(me)) return fail(res, 403, 'people sign in to GitHub, not agents');
    try {
      if ((b === 'collab' || b === 'nudge') && collab()) { const h = await collab().route(req, res, { m, b, me, readBody, send, fail }); if (h !== null) return h; }
      if (!b && m === 'GET') return send(res, 200, { github: await status(req, me) });
      if (b === 'config' && (m === 'PUT' || m === 'POST')) {
        if (me.role !== 'host') return fail(res, 403, 'only the host sets the GitHub app');
        const cid = str((await readBody(req)).clientId, 100);
        if (cid && !CID_RE.test(cid)) return fail(res, 400, 'that does not look like a GitHub client id (it looks like Ov23li… or Iv1.…)');
        const c = conf(); if (cid) c.clientId = cid; else delete c.clientId;
        store.writeJSON(CONF, c);
        return send(res, 200, { github: await status(req, me) });
      }
      if (b === 'device' && m === 'POST') {
        const body = await readBody(req), out = await start(me);
        // The desktop app can't always open a browser tab itself: on the host computer, the server opens the page.
        if (body.open && isLocal(req) && !process.env.TRIBE_NO_REVEAL) openUrl(out.verificationUri);
        return send(res, 200, out);
      }
      if (b === 'web' && !c && m === 'POST') { const body = await readBody(req), w = await startWeb(req, me, body.origin); return send(res, 200, w.flow, { 'Set-Cookie': w.cookie }); }
      if (b === 'device' && m === 'GET') return send(res, 200, viewFlow(flows.get(me.id)));
      if (b === 'device' && m === 'DELETE') { const f = flows.get(me.id); if (f) clearTimeout(f.timer); flows.delete(me.id); return send(res, 200, { ok: true }); }
      if (b === 'gh' && m === 'POST') {
        if (!isLocal(req)) return fail(res, 403, 'only on the host computer: the GitHub CLI login belongs to that computer');
        return send(res, 200, { login: await useGh(me), github: await status(req, me) });
      }
      if (b === 'token' && m === 'POST') {
        const t = str((await readBody(req)).token, 400);
        return send(res, 200, { login: await save(me.id, t, 'token'), github: await status(req, me) });
      }
      if (b === 'signout' && m === 'POST') { signOut(me.id); return send(res, 200, { github: await status(req, me) }); }
      if (b === 'repos' && m === 'GET') return send(res, 200, { repos: await repos(me) });
      if (b === 'repos' && m === 'POST') return send(res, 200, { repo: await createRepo(me, await readBody(req)) });
    } catch (e) { return fail(res, e.status || 500, e.message); }
    return null;
  }

  return { route, pushAuth, clientId, start, signOut, forget, webMode, renew, signinBroker, signinBrokerNow };
};
