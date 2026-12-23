// GitHub web sign-in (docs/GITHUB-CONNECT.md): no code to type, no "requested from <IP>" page, least privilege.
// Runs the relay's real broker (relay/src/ghauth.mjs) under Node against a fake GitHub (fakegithub.js), and real tribe
// servers. Checks: a tribe sees the broker only when it is there with the same client id; Connect GitHub goes tribe ->
// broker -> GitHub -> broker -> tribe and the token arrives sealed (the browser only ever carries ciphertext); a GitHub
// App asks for no scope and an OAuth App for "repo" only (no "workflow"); PKCE is checked; an address outside the
// relay's domain gets the "Continue to GitHub for <address>?" page; a changed state, a foreign origin and a replayed
// flow are refused; the 8-hour GitHub App sign-in is renewed through the broker; a self-hoster's own secret works with
// no broker; the device flow stays when there is no web sign-in.
// Usage: node app/test/gh_web_signin_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const APP_ID = 'Iv23liTestApp0001', OAUTH_ID = 'Ov23liTestOAuth01', SECRET = 's3cret-for-tests';
// a port nothing else has: up to three tribe servers run here at once, and two random picks could be the same one
const freePort = () => new Promise((ok, no) => { const p = require('node:net').createServer(); p.once('error', no); p.listen(0, '127.0.0.1', () => { const { port } = p.address(); p.close(() => ok(port)); }); });

async function tribe(env) {
  const port = await freePort(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ghweb-'));
  const s = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(port), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', ...env }, stdio: 'ignore' });
  const B = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) { try { await fetch(B + '/api/health'); break; } catch { await sleep(150); } }
  const boot = await (await fetch(B + '/api/bootstrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Camp' }) })).json();
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + boot.token };
  const call = async (p, m = 'GET', body) => { const r = await fetch(B + '/api' + p, { method: m, headers: H, ...(body ? { body: JSON.stringify(body) } : {}) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, t }; };
  return { B, call, dir, kill: () => s.kill(), proc: s, port, env };
}
// a browser following redirects, keeping every hop
async function browse(u) {
  const hops = [];
  for (let i = 0; i < 8; i++) {
    const r = await fetch(u, { redirect: 'manual' }); hops.push({ url: u, status: r.status });
    if (r.status >= 300 && r.status < 400) { u = new URL(r.headers.get('location'), u).href; continue; }
    return { hops, status: r.status, text: await r.text(), url: u };
  }
  throw new Error('too many redirects');
}

(async () => {
  const { start } = require('./fakegithub'); const fake = await start(0), GH = `http://127.0.0.1:${fake.address().port}`;
  const benv = { GH_CLIENT_ID: APP_ID, GH_CLIENT_SECRET: SECRET, GH_STATE_KEY: 'k'.repeat(40), GH_WEB: GH, ROOT_DOMAIN: 'tribecode.test' };
  const broker = await require('./ghbroker').start(0, benv), BR = `http://127.0.0.1:${broker.address().port}`;
  const ts = [];
  try {
    let r = await (await fetch(BR + '/gh/health')).json(); assert.deepEqual(r, { ok: true, clientId: APP_ID, app: true, signin: true });

    // ---------- broker mode, GitHub App ----------
    const t = await tribe({ TRIBE_GITHUB_API: GH, TRIBE_GITHUB_WEB: GH, TRIBE_GITHUB_CLIENT_ID: APP_ID, TRIBE_GITHUB_BROKER: BR }); ts.push(t);
    let g = (await t.call('/github')).j.github; assert.equal(g.web, true, 'the broker is there with our client id'); assert.equal(g.app, true);
    r = await t.call('/github/web', 'POST', { origin: 'https://evil.example' }); assert.equal(r.s, 400, 'only this tribe’s own address: ' + r.t);
    const f = (await t.call('/github/web', 'POST', { origin: t.B })).j;
    assert.equal(f.state, 'pending'); assert.equal(f.web, true); assert.equal(f.userCode, null, 'no code to type');
    const go = await browse(f.verificationUri);
    assert.equal(go.status, 200, go.text); assert.match(go.text, /GitHub is linked as @web-user/);
    assert.ok(go.hops.some(h => h.url.startsWith(GH + '/login/oauth/authorize')), 'went through GitHub’s own page');
    const sealedHop = go.hops.find(h => h.url.includes('/api/github/web/done')).url;
    assert.ok(!/ghu_|ghr_/.test(sealedHop), 'the browser only carries a sealed token');
    let st = await (await fetch(GH + '/_fake/state')).json();
    const grant = st.grants.find(x => x.cid === APP_ID); assert.equal(grant.scope, null, 'a GitHub App asks for no scope'); assert.equal(grant.redirect, BR + '/gh/callback');
    g = (await t.call('/github')).j.github; assert.equal(g.signedIn, true); assert.equal(g.login, 'web-user'); assert.equal(g.via, 'web');
    const sec = JSON.parse(fs.readFileSync(fs.readdirSync(t.dir + '/tribe/.tribe/secrets').map(x => t.dir + '/tribe/.tribe/secrets/' + x)[0], 'utf8'));
    assert.match(sec.githubRefresh, /^ghr_/); assert.ok(Date.parse(sec.githubExpires) > Date.now());
    const again = await browse(BR + '/gh/callback?' + new URL(go.hops.find(h => h.url.startsWith(BR + '/gh/callback')).url).search.slice(1));
    assert.notEqual(again.status, 200, 'a used code does not link twice');
    let replay = await browse(sealedHop); assert.equal(replay.status, 400, 'a finished flow can’t be replayed'); assert.match(replay.text, /finished or too old/);

    // a link someone else made, for an address outside tribecode: one page that names the address first
    const k = Buffer.alloc(65, 4).toString('base64url');
    let p = await browse(`${BR}/gh/start?r=${encodeURIComponent('https://evil.example/api/github/web/done')}&k=${k}&f=abcdefghijklmnopqrst`);
    assert.equal(p.status, 200); assert.match(p.text, /evil\.example/); assert.match(p.text, /Continue to GitHub/); assert.equal(p.hops.length, 1, 'nothing sent to GitHub yet');
    p = await fetch(`${BR}/gh/start?r=${encodeURIComponent('https://x.tribecode.test/api/github/web/done')}&k=${k}&f=abcdefghijklmnopqrst`, { redirect: 'manual' });
    assert.equal(p.status, 302, 'a tribe on the relay’s own domain goes straight to GitHub');
    p = await fetch(`${BR}/gh/start?r=${encodeURIComponent('http://evil.example/api/github/web/done')}&k=${k}&f=abcdefghijklmnopqrst`); assert.equal(p.status, 400, 'plain http only on this computer');
    p = await fetch(`${BR}/gh/start?r=${encodeURIComponent('https://evil.example/steal')}&k=${k}&f=abcdefghijklmnopqrst`); assert.equal(p.status, 400, 'only a tribe’s done address');
    const loc = (await fetch(`${BR}/gh/start?r=${encodeURIComponent('https://x.tribecode.test/api/github/web/done')}&k=${k}&f=abcdefghijklmnopqrst`, { redirect: 'manual' })).headers.get('location');
    const state = new URL(loc).searchParams.get('state'), [body, sig] = state.split('.');
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url')), r: 'https://evil.example/api/github/web/done' })).toString('base64url');
    p = await fetch(`${BR}/gh/callback?code=x&state=${forged}.${sig}`, { redirect: 'manual' }); assert.equal(p.status, 400, 'a changed state is refused');

    // renewal: an 8-hour sign-in about to run out is renewed through the broker at start
    await fetch(GH + '/_fake/web', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expires: 60, login: 'dani-web' }) });
    const f2 = (await t.call('/github/web', 'POST', { origin: t.B })).j; assert.equal((await browse(f2.verificationUri)).status, 200);
    t.kill(); await new Promise(r => t.proc.once('exit', r));
    const t2 = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(t.port), '--dir', t.dir + '/tribe', '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: t.dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', ...t.env }, stdio: 'ignore' });   // same tribe, restarted
    ts.push({ kill: () => t2.kill() });
    for (let i = 0; i < 60; i++) { st = await (await fetch(GH + '/_fake/state')).json(); if (st.grants.some(x => x.refresh === 'dani-web')) break; await sleep(250); }
    assert.ok(st.grants.some(x => x.refresh === 'dani-web'), 'renewed through the broker');

    // ---------- a self-hoster's own secret, OAuth App: no broker, "repo" only ----------
    const s = await tribe({ TRIBE_GITHUB_API: GH, TRIBE_GITHUB_WEB: GH, TRIBE_GITHUB_CLIENT_ID: OAUTH_ID, TRIBE_GITHUB_CLIENT_SECRET: SECRET }); ts.push(s);
    assert.equal((await s.call('/github')).j.github.web, true);
    await fetch(GH + '/_fake/web', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'self-host' }) });
    const f3 = (await s.call('/github/web', 'POST', { origin: s.B })).j;
    const done3 = await browse(f3.verificationUri); assert.equal(done3.status, 200, done3.text); assert.match(done3.text, /@self-host/);
    st = await (await fetch(GH + '/_fake/state')).json();
    assert.equal(st.grants.find(x => x.cid === OAUTH_ID).scope, 'repo', 'an OAuth App asks for repo only, no workflow');

    // ---------- no web sign-in anywhere: the device flow stays ----------
    const d = await tribe({ TRIBE_GITHUB_API: GH, TRIBE_GITHUB_WEB: GH, TRIBE_GITHUB_CLIENT_ID: OAUTH_ID, TRIBE_GITHUB_BROKER: 'http://127.0.0.1:9' }); ts.push(d);
    g = (await d.call('/github')).j.github; assert.equal(g.web, false); assert.equal(g.configured, true);
    r = await d.call('/github/web', 'POST', { origin: d.B }); assert.equal(r.s, 400, 'no web sign-in: the code instead');
    console.log('gh_web_signin_test: passed');
  } finally { for (const x of ts) try { x.kill(); } catch {} fake.close(); broker.close(); }
})().catch(e => { console.error(e); process.exit(1); });
