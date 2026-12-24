// GitHub web sign-in (docs/GITHUB-CONNECT.md): no code to type, no "requested from <IP>" page, least privilege.
// Runs the relay's real broker (relay/src/ghauth.mjs) under Node against a fake GitHub (fakegithub.js), and real tribe
// servers. Checks: a tribe sees the broker only when it is there with the same client id; Connect GitHub goes tribe ->
// broker -> GitHub -> broker -> tribe and the token arrives sealed (the browser only ever carries ciphertext); a GitHub
// App asks for no scope and an OAuth App for "repo" only (no "workflow"); PKCE is checked; a changed state, a foreign
// origin and a replayed flow are refused; the 8-hour GitHub App sign-in is renewed through the broker, and when GitHub no
// longer knows it, the tribe forgets it and tells the person; a self-hoster's own
// secret works with no broker; the device flow stays when there is no web sign-in, and on a plain http address.
// Who is asked (docs/SCAN-FIXES.md section 6): any address on the internet gets the page that names it, also a name on the
// relay's own domain, unless TribeCode Cloud runs that tribe; nothing in a link skips it; its answer works only in that
// browser, for ten minutes; GitHub's answer counts only in the browser that was sent there. The tribe saves the sign-in at
// once in the browser where Connect GitHub was pressed, and asks first in any other.
// Usage: node app/test/gh_web_signin_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const { browser, press } = require('./ghbroker');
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
  const call = async (p, m = 'GET', body, more = {}) => { const r = await fetch(B + '/api' + p, { method: m, headers: { ...H, ...more }, ...(body ? { body: JSON.stringify(body) } : {}) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, t, cookie: r.headers.get('set-cookie') || '' }; };
  return { B, call, dir, kill: () => s.kill(), proc: s, port, env };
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
    const me = browser(), connect = async (b, x = t) => { const w = await x.call('/github/web', 'POST', { origin: x.B }); assert.equal(w.s, 200, w.t); if (b) b.put(w.cookie); return w.j; };   // b: the browser where it was pressed
    const f = await connect(me);
    assert.equal(f.state, 'pending'); assert.equal(f.web, true); assert.equal(f.userCode, null, 'no code to type');
    const go = await me.go(f.verificationUri);
    assert.equal(go.status, 200, go.text); assert.match(go.text, /GitHub is linked as @web-user/);
    assert.ok(go.hops.some(h => h.url.startsWith(GH + '/login/oauth/authorize')), 'went through GitHub’s own page');
    const sealedHop = go.hops.find(h => h.url.includes('/api/github/web/done')).url;
    assert.ok(!/ghu_|ghr_/.test(sealedHop), 'the browser only carries a sealed token');
    let st = await (await fetch(GH + '/_fake/state')).json();
    const grant = st.grants.find(x => x.cid === APP_ID); assert.equal(grant.scope, null, 'a GitHub App asks for no scope'); assert.equal(grant.redirect, BR + '/gh/callback');
    g = (await t.call('/github')).j.github; assert.equal(g.signedIn, true); assert.equal(g.login, 'web-user'); assert.equal(g.via, 'web');
    const sec = JSON.parse(fs.readFileSync(fs.readdirSync(t.dir + '/tribe/.tribe/secrets').map(x => t.dir + '/tribe/.tribe/secrets/' + x)[0], 'utf8'));
    assert.match(sec.githubRefresh, /^ghr_/); assert.ok(Date.parse(sec.githubExpires) > Date.now());
    const wayBack = go.hops.find(h => h.url.startsWith(BR + '/gh/callback')).url;
    assert.notEqual((await me.go(wayBack)).status, 200, 'a used code does not link twice');
    let replay = await me.go(sealedHop); assert.equal(replay.status, 400, 'a finished flow can’t be replayed'); assert.match(replay.text, /finished or too old/);

    // ---------- who is asked first ----------
    const K = require('node:crypto').createECDH('prime256v1').generateKeys().toString('base64url'), F = 'abcdefghijklmnopqrst', at = host => `${/^127/.test(host) ? 'http' : 'https'}://${host}/api/github/web/done`;
    const link = (r, more = '') => `${BR}/gh/start?r=${encodeURIComponent(r)}&k=${K}&f=${F}${more}`;
    const out = u => !u.startsWith(BR) && !u.startsWith(GH), callback = u => u.startsWith(BR + '/gh/callback'), sent = async () => (await (await fetch(GH + '/_fake/state')).json()).grants.length;
    const cloud = new Set(['camp']); benv.TRIBE = { idFromName: n => n, get: n => ({ fetch: async q => Response.json({ name: q.headers.get('x-relay-name'), online: true, cloud: cloud.has(n) }) }) };
    let n = await sent(), p;
    for (const [host, more] of [['elsewhere.example', ''], ['elsewhere.example', '&go=1'], ['x.tribecode.test', ''], ['a.camp.tribecode.test', ''], ['camp.tribecode.test:8443', ''], ['camp.tribecode.test.elsewhere.example', '']]) {
      p = await browser().go(link(at(host), more)); assert.equal(p.status, 200, host); assert.equal(p.hops.length, 1, host + ' is asked about first');
      assert.match(p.text, /Connect GitHub to this tribe\?/); assert.ok(p.text.includes(`>${host}<`), 'the page names ' + host); assert.match(p.text, /Continue to GitHub/);
      assert.equal(p.headers.get('x-frame-options'), 'DENY'); assert.match(p.headers.get('content-security-policy'), /frame-ancestors 'none'/, 'it can’t be put inside another page');
    }
    assert.equal(await sent(), n, 'nothing sent to GitHub yet');
    p = await me.go(link(at('elsewhere.example'))); const page = p;
    p = await press(me, page, {}, { headers: { Origin: BR }, stop: out }); assert.ok(p.stopped.startsWith(at('elsewhere.example') + `?f=${F}&gh=`), 'Continue goes to GitHub and on to that tribe'); assert.equal(await sent(), n + 1);
    p = await me.go(link(at('camp.tribecode.test')), { stop: out }); assert.ok(p.stopped.startsWith(at('camp.tribecode.test') + '?'), 'a tribe TribeCode Cloud runs: no page');
    p = await me.go(link(at('127.0.0.1:9')), { stop: out }); assert.ok(p.stopped.startsWith(at('127.0.0.1:9') + '?'), 'nor for this computer');
    p = await me.go(link('http://elsewhere.example/api/github/web/done')); assert.equal(p.status, 400, 'plain http only on this computer');
    p = await me.go(link('https://elsewhere.example/other')); assert.equal(p.status, 400, 'only a tribe’s done address');

    // ---------- the page's answer: from that page, in that browser, in time ----------
    const change = (text, by) => { const [body, sig] = text.split('.'); return `${Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url')), ...by })).toString('base64url')}.${sig}`; };
    const c = /name="c" value="([^"]+)"/.exec(page.text)[1], other = browser(); await other.go(link(at('elsewhere.example'))); n = await sent();
    const later = async (ms, run) => { const now = Date.now; Date.now = () => now() + ms; try { return await run(); } finally { Date.now = now; } };
    for (const [what, run] of [['in another browser', () => press(browser(), page)], ['in one with a page of its own', () => press(other, page)], ['changed', () => press(me, page, { c: change(c, { r: at('x.tribecode.test') }) })],
      ['none', () => press(me, page, { c: '' })], ['from another site', () => press(me, page, {}, { headers: { Origin: 'https://elsewhere.example' } })], ['after eleven minutes', () => later(11 * 60_000, () => press(me, page))]]) assert.equal((await run()).status, 400, 'an answer ' + what);
    assert.equal(await sent(), n, 'none of them got to GitHub');

    // ---------- GitHub's answer: in the browser that was sent there, once ----------
    const there = (await me.go(link(at('127.0.0.1:9')), { stop: callback })).stopped;
    p = await browser().go(there); assert.equal(p.status, 400); assert.match(p.text, /another browser/);
    const u = new URL(there); u.searchParams.set('state', change(u.searchParams.get('state'), { r: at('elsewhere.example') }));
    assert.equal((await me.go(u.href)).status, 400, 'a changed state is refused');
    p = await me.go(there, { stop: out }); assert.ok(p.stopped.includes('&gh='), 'none of that used it up'); assert.equal((await me.go(there)).status, 400, 'once');
    p = await me.go(link(at('camp.tribecode.test')), { stop: callback }); cloud.delete('camp'); assert.equal((await me.go(p.stopped)).status, 400, 'a tribe that left the cloud meanwhile');

    // ---------- the tribe: the browser where Connect GitHub was pressed, or a question ----------
    const github = async () => (await t.call('/github')).j.github; await t.call('/github/signout', 'POST');
    let w = await t.call('/github/web', 'POST', { origin: t.B }); assert.match(w.cookie, /^tc_github=[\w-]{32}; Path=\/api\/github\/web; HttpOnly; SameSite=Lax; Max-Age=900$/);
    const phone = browser(); let q = await phone.go(w.j.verificationUri);
    assert.equal(q.status, 200, q.text); assert.match(q.text, /Link @web-user to Camp\?/); assert.ok(!/ghu_|ghr_/.test(q.text), 'the page has no token');
    g = await github(); assert.equal(g.signedIn, false, 'nothing is saved before the answer'); assert.equal(g.flow.state, 'pending');
    assert.equal((await browser().go(q.url)).status, 400, 'its address shows the page once');
    assert.equal((await press(phone, q, { link: 'yes', code: 'x'.repeat(32) })).status, 400, 'a made-up answer');
    p = await press(phone, q, { link: 'no' }); assert.match(p.text, /Nothing was linked/); g = await github(); assert.equal(g.signedIn, false); assert.equal(g.flow.state, 'denied');
    assert.equal((await press(phone, q, { link: 'yes' })).status, 400, 'no is no'); assert.equal((await github()).signedIn, false);
    q = await phone.go((await connect(null)).verificationUri); p = await press(phone, q, { link: 'yes' }); assert.match(p.text, /GitHub is linked as @web-user/); assert.equal((await github()).login, 'web-user');
    assert.equal((await press(phone, q, { link: 'yes' })).status, 400, 'and once');
    // on https the cookie is one that no other name on the domain can set, and only that one counts
    const CAMP = 'https://camp.tribecode.test', X = { 'x-forwarded-host': 'camp.tribecode.test', 'x-forwarded-proto': 'https' }; cloud.add('camp'); await t.call('/github/signout', 'POST');
    const round = async cookie => { const o = await t.call('/github/web', 'POST', { origin: CAMP }, X), b = await browser().go(o.j.verificationUri, { stop: out }), r = await fetch(b.stopped.replace(CAMP, t.B), { headers: { Cookie: cookie(o.cookie.split(';')[0]) } }); return { cookie: o.cookie, text: await r.text() }; };
    q = await round(pair => pair.replace('__Host-', '')); assert.match(q.cookie, /^__Host-tc_github=[\w-]{32}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=900; Secure$/); assert.match(q.text, /Link @web-user to Camp\?/); assert.equal((await github()).signedIn, false);
    q = await round(pair => 'a=b; ' + pair); assert.match(q.text, /GitHub is linked as @web-user/); assert.equal((await github()).signedIn, true);
    r = await t.call('/github/web', 'POST', { origin: 'http://192.168.1.5:4747' }, { 'x-forwarded-host': '192.168.1.5:4747' }); assert.equal(r.s, 400); assert.match(r.t, /use the code instead/, 'plain http on the Wi-Fi: the code');

    // renewal: an 8-hour sign-in about to run out is renewed through the broker at start
    await fetch(GH + '/_fake/web', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expires: 60, login: 'dani-web' }) });
    assert.equal((await me.go((await connect(me)).verificationUri)).status, 200);
    let proc = t.proc; const say = o => fetch(GH + '/_fake/web', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) });
    const restart = async () => {   // the same tribe
      proc.kill(); await new Promise(r => proc.once('exit', r));
      const p = proc = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(t.port), '--dir', t.dir + '/tribe', '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: t.dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', ...t.env }, stdio: 'ignore' });
      ts.push({ kill: () => p.kill() }); for (let i = 0; i < 150; i++) { try { await fetch(t.B + '/api/health'); break; } catch { await sleep(150); } }
    };
    await restart();
    for (let i = 0; i < 60; i++) { st = await (await fetch(GH + '/_fake/state')).json(); if (st.grants.some(x => x.refresh === 'dani-web')) break; await sleep(250); }
    assert.ok(st.grants.some(x => x.refresh === 'dani-web'), 'renewed through the broker');
    await sleep(500); await say({ down: true }); await restart(); await sleep(7000); await say({ down: false });
    assert.equal((await github()).login, 'dani-web', 'GitHub has a bad day: the sign-in stays, and is tried again later');
    await say({ forget: true }); await restart(); for (let i = 0; i < 60 && (await github()).signedIn; i++) await sleep(250);
    g = await github(); assert.equal(g.signedIn, false, 'GitHub doesn’t know it any more: the tribe doesn’t say it is connected'); assert.equal(g.flow.error, 'GitHub ended the sign-in of @dani-web. Connect GitHub again.');
    assert.ok(!fs.readdirSync(t.dir + '/tribe/.tribe/secrets').some(x => /ghu_|ghr_/.test(fs.readFileSync(t.dir + '/tribe/.tribe/secrets/' + x, 'utf8'))), 'and keeps nothing of it');
    assert.deepEqual((await t.call('/notify/inbox')).j.items.filter(x => x.title === 'GitHub ended your sign-in').map(x => x.view), ['github'], 'the person hears about it, once');
    assert.equal((await me.go((await connect(me)).verificationUri)).status, 200); g = await github(); assert.equal(g.login, 'dani-web', 'connected again'); assert.equal(g.flow.error, null);

    // ---------- a self-hoster's own secret, OAuth App: no broker, "repo" only ----------
    const s = await tribe({ TRIBE_GITHUB_API: GH, TRIBE_GITHUB_WEB: GH, TRIBE_GITHUB_CLIENT_ID: OAUTH_ID, TRIBE_GITHUB_CLIENT_SECRET: SECRET }); ts.push(s);
    assert.equal((await s.call('/github')).j.github.web, true);
    await fetch(GH + '/_fake/web', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'self-host' }) });
    let done3 = await browser().go((await connect(null, s)).verificationUri); assert.match(done3.text, /Link @self-host to Camp\?/, 'here too: another browser is asked');
    done3 = await me.go((await connect(me, s)).verificationUri); assert.equal(done3.status, 200, done3.text); assert.match(done3.text, /linked as @self-host/);
    st = await (await fetch(GH + '/_fake/state')).json();
    assert.equal(st.grants.find(x => x.cid === OAUTH_ID).scope, 'repo', 'an OAuth App asks for repo only, no workflow');

    // ---------- no web sign-in anywhere: the device flow stays ----------
    const d = await tribe({ TRIBE_GITHUB_API: GH, TRIBE_GITHUB_WEB: GH, TRIBE_GITHUB_CLIENT_ID: OAUTH_ID, TRIBE_GITHUB_BROKER: 'http://127.0.0.1:9' }); ts.push(d);
    g = (await d.call('/github')).j.github; assert.equal(g.web, false); assert.equal(g.configured, true);
    r = await d.call('/github/web', 'POST', { origin: d.B }); assert.equal(r.s, 400, 'no web sign-in: the code instead');
    console.log('gh_web_signin_test: passed');
  } finally { for (const x of ts) try { x.kill(); } catch {} fake.close(); broker.close(); }
})().catch(e => { console.error(e); process.exit(1); });
