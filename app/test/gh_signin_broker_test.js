// GitHub sign-in with no setup (docs/SIGN-IN-PLAIN.md part B). Runs the relay's real broker (relay/src/ghauth.mjs)
// under Node against a pretend GitHub (fakegithub.js), and real tribe servers. Checks: a tribe turns GitHub on by itself
// only when the broker says it can vouch for sign-ins; a friend joins from an invite and later signs back in, going
// tribe -> broker -> GitHub -> broker -> tribe; the browser only ever carries a ticket, never a GitHub token, and the
// broker takes the token back; a made-up ticket, a ticket for another flow, a ticket for another address, an old
// ticket, a replay and a missing cookie are all refused; an OAuth App asks only "read:user"; an address on the internet
// gets the "Sign in to this tribe with GitHub?" page, unless TribeCode Cloud runs that tribe, and Continue goes on to
// GitHub and back; an older broker changes nothing; the host can turn it off; a host's own GitHub app still wins.
// Usage: node app/test/gh_signin_broker_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const ROOT = path.resolve(__dirname, '..', '..');
const { browser, press } = require('./ghbroker');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const APP_ID = 'Iv23liTestApp0001', OAUTH_ID = 'Ov23liTestOAuth01', SECRET = 's3cret-for-tests', STATE_KEY = 'k'.repeat(40);
// a port nothing else has: up to five tribe servers run here at once, and two random picks could be the same one
const freePort = () => new Promise((ok, no) => { const p = require('node:net').createServer(); p.once('error', no); p.listen(0, '127.0.0.1', () => { const { port } = p.address(); p.close(() => ok(port)); }); });

async function tribe(env) {
  const port = await freePort(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ghsi-'));
  const s = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(port), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', ...env }, stdio: 'ignore' });
  const B = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) { try { await fetch(B + '/api/health'); break; } catch { await sleep(150); } }
  const boot = await (await fetch(B + '/api/bootstrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Camp' }) })).json();
  const call = async (p, m = 'GET', body, token = boot.token) => { const r = await fetch(B + '/api' + p, { method: m, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, t }; };
  return { B, call, dir, kill: () => s.kill(), port };
}
// A new browser that starts at u. stopAt(url) -> true leaves that hop unfetched. cookie: what it has by then.
async function browse(u, { stopAt } = {}) {
  const b = browser(), r = await b.go(u, { stop: stopAt });
  return { ...r, cookie: [...b.jar].map(([k, v]) => `${k}=${v}`).join('; ') };
}
const frag = (u, k) => new URLSearchParams((u.split('#')[1] || '')).get(k);
const isDone = t => u => u.startsWith(t.B + '/api/oauth/github/done');

(async () => {
  const { start } = require('./fakegithub'); const fake = await start(0), GH = `http://127.0.0.1:${fake.address().port}`;
  const benv = { GH_CLIENT_ID: APP_ID, GH_CLIENT_SECRET: SECRET, GH_STATE_KEY: STATE_KEY, GH_WEB: GH, GH_API: GH, ROOT_DOMAIN: 'tribecode.test' };
  const broker = await require('./ghbroker').start(0, benv), BR = `http://127.0.0.1:${broker.address().port}`;
  const { mintTicket } = await import(path.join(ROOT, 'relay', 'src', 'ghauth.mjs'));
  const ts = [], extra = [];
  try {
    let r = await (await fetch(BR + '/gh/health')).json(); assert.deepEqual(r, { ok: true, clientId: APP_ID, app: true, signin: true });

    // ---------- a tribe with nothing set up: GitHub is on through the broker ----------
    const t = await tribe({ TRIBE_GITHUB_BROKER: BR }); ts.push(t);
    r = await t.call('/oauth/providers', 'GET', null, null); assert.deepEqual(r.j.providers, [{ id: 'github', name: 'GitHub' }], 'GitHub is on with no setup: ' + r.t);
    let cfg = (await t.call('/oauth/config')).j.providers.find(p => p.id === 'github');
    assert.equal(cfg.on, true); assert.equal(cfg.builtIn, true); assert.equal(cfg.enabled, false, 'the host set nothing up');

    // a friend joins from an invite with GitHub
    const code = (await t.call('/invites', 'POST', { maxUses: 2 })).j.invite.code;
    let s = await t.call('/oauth/github/start', 'POST', { mode: 'join', code }, null); assert.equal(s.s, 200, s.t);
    let go = await browse(s.j.url);
    const urls = go.hops.map(h => h.url);
    assert.ok(urls[1].startsWith(BR + '/gh/id/start?'), 'the tribe sends the browser to the broker: ' + urls[1]);
    assert.ok(urls.some(u => u.startsWith(GH + '/login/oauth/authorize')), 'through GitHub’s own page');
    const doneHop = urls.find(isDone(t)); assert.ok(doneHop, 'back at the tribe');
    assert.ok(!urls.some(u => /gh[upr]_/.test(u)), 'no GitHub token in any address the browser saw');
    assert.equal(new URL(go.url).pathname, '/join/' + code, 'lands on the invite page');
    let fin = await t.call('/oauth/finish', 'POST', { rc: frag(go.hops[go.hops.length - 2].url.includes('#') ? go.hops[go.hops.length - 2].url : go.url, 'oauth') || frag(go.url, 'oauth') }, null);
    assert.equal(fin.s, 200, fin.t); assert.equal(fin.j.mode, 'join'); assert.equal(fin.j.member.name, 'web-user'); assert.ok(fin.j.token);
    let st = await (await fetch(GH + '/_fake/state')).json();
    assert.equal(st.grants[0].scope, null, 'a GitHub App asks for no scope'); assert.equal(st.grants[0].redirect, BR + '/gh/callback');
    assert.equal(st.revoked.length, 1, 'the broker took the token back');
    const members = JSON.parse(fs.readFileSync(path.join(t.dir, 'tribe', '.tribe', 'members.json'), 'utf8')), list = Array.isArray(members) ? members : members.members;
    const maya = list.find(m => m.name === 'web-user'); assert.equal(maya.identities[0].provider, 'github'); assert.match(maya.identities[0].id, /^\d+$/);
    assert.ok(!JSON.stringify(list).includes('ghu_'), 'no GitHub token is kept by the tribe');
    assert.ok(!fs.existsSync(path.join(t.dir, 'tribe', '.tribe', 'secrets')) || !fs.readdirSync(path.join(t.dir, 'tribe', '.tribe', 'secrets')).length, 'and none in its secrets');

    // the same person signs back in on a new device: no invite
    s = await t.call('/oauth/github/start', 'POST', { mode: 'signin' }, null);
    go = await browse(s.j.url); assert.equal(new URL(go.url).pathname, '/signin.html');
    const lastUrl = go.hops.map(h => h.url).reverse().find(u => u.includes('#oauth=')) || go.url;
    fin = await t.call('/oauth/finish', 'POST', { rc: frag(lastUrl, 'oauth') }, null);
    assert.equal(fin.s, 200, fin.t); assert.equal(fin.j.mode, 'signin'); assert.equal(fin.j.member.id, maya.id); assert.ok(fin.j.token, 'a new device key');
    r = await t.call('/oauth/me', 'GET', null, fin.j.token); assert.equal(r.j.linked[0].provider, 'github');

    // ---------- what is refused ----------
    const begin = async () => { const x = await t.call('/oauth/github/start', 'POST', { mode: 'signin' }, null); return browse(x.j.url, { stopAt: isDone(t) }); };
    const landed = async (u, cookie) => { const x = await fetch(u, { redirect: 'manual', headers: cookie ? { Cookie: cookie } : {} }); return x.headers.get('location') || ''; };
    // a made-up ticket
    let a = await begin(); let u = new URL(a.stopped); u.searchParams.set('t', 'A'.repeat(120));
    assert.match(await landed(u.href, a.cookie), /#oauth_error=provider$/, 'a made-up ticket');
    // a real ticket, but for another flow
    a = await begin(); const b = await begin();
    u = new URL(b.stopped); u.searchParams.set('t', new URL(a.stopped).searchParams.get('t'));
    assert.match(await landed(u.href, b.cookie), /#oauth_error=provider$/, 'a ticket for another flow');
    // no cookie (a link someone forwarded), then the flow is dead even with the cookie
    assert.match(await landed(a.stopped, ''), /#oauth_error=mismatch$/, 'another browser');
    assert.match(await landed(a.stopped, a.cookie), /#oauth_error=expired$/, 'and the flow is over');
    // a replay of a finished one
    a = await begin(); assert.match(await landed(a.stopped, a.cookie), /\/signin\.html#oauth=/); assert.match(await landed(a.stopped, a.cookie), /#oauth_error=expired$/, 'a replay');
    // a ticket the broker made for another address, and an old one
    a = await begin(); const fl = new URL(a.stopped).searchParams.get('f'), who = { id: '7', login: 'mallory', name: 'Mallory', avatar_url: '' };
    u = new URL(a.stopped); u.searchParams.set('t', await mintTicket(benv, { f: fl, r: 'https://elsewhere.example/api/oauth/github/done', t: Date.now(), u: who }));
    assert.match(await landed(u.href, a.cookie), /#oauth_error=provider$/, 'a ticket for another address');
    a = await begin(); const fl2 = new URL(a.stopped).searchParams.get('f');
    u = new URL(a.stopped); u.searchParams.set('t', await mintTicket(benv, { f: fl2, r: t.B + '/api/oauth/github/done', t: Date.now() - 3 * 60_000, u: who }));
    assert.match(await landed(u.href, a.cookie), /#oauth_error=provider$/, 'an old ticket');
    r = await fetch(BR + '/gh/id/redeem', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ticket: 'nope', f: fl2 }) }); assert.equal(r.status, 400);
    // the person says no at GitHub
    a = await begin(); u = new URL(a.stopped); u.searchParams.delete('t'); u.searchParams.set('err', 'denied');
    assert.match(await landed(u.href, a.cookie), /#oauth_error=denied$/);
    // someone GitHub knows, but nobody in this tribe
    await fetch(GH + '/_fake/web', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'stranger' }) });
    a = await begin(); const loc = await landed(a.stopped, a.cookie); fin = await t.call('/oauth/finish', 'POST', { rc: frag(loc, 'oauth') }, null);
    assert.equal(fin.s, 404, fin.t); assert.equal(fin.j.code, 'unknown', 'not a member: no way in without an invite');
    await fetch(GH + '/_fake/web', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'web-user' }) });

    // ---------- the broker's own doors ----------
    const door = host => `https://${host}/api/oauth/github/done`, from = host => `${BR}/gh/id/start?r=${encodeURIComponent(door(host))}&f=${'f'.repeat(24)}`, out = x => x.startsWith('https://'), guest = browser();
    benv.TRIBE = { idFromName: x => x, get: x => ({ fetch: async () => Response.json({ cloud: x === 'camp' }) }) };
    for (const host of ['x.tribecode.test', 'elsewhere.example']) { a = await guest.go(from(host)); assert.equal(a.status, 200); assert.match(a.text, /Sign in to this tribe with GitHub\?/); assert.ok(a.text.includes(`>${host}<`), host + ' is shown first'); assert.match(a.text, /It can’t touch your code/); }
    a = await press(guest, a, {}, { headers: { Origin: BR }, stop: out }); assert.ok(a.stopped.startsWith(door('elsewhere.example') + '?f='), a.stopped); assert.ok(new URL(a.stopped).searchParams.get('t') && !a.stopped.includes('gh='), 'Continue brings a ticket there, no token');
    a = await guest.go(from('camp.tribecode.test'), { stop: out }); assert.ok(a.stopped.startsWith(door('camp.tribecode.test') + '?f='), 'a tribe TribeCode Cloud runs: no page');
    r = await fetch(`${BR}/gh/id/start?r=${encodeURIComponent(t.B + '/api/github/web/done')}&f=${'f'.repeat(24)}`, { redirect: 'manual' }); assert.equal(r.status, 400, 'sign-in only returns to the sign-in door');
    r = await fetch(`${BR}/gh/start?r=${encodeURIComponent(t.B + '/api/oauth/github/done')}&k=${'A'.repeat(87)}&f=${'f'.repeat(24)}`, { redirect: 'manual' }); assert.equal(r.status, 400, 'and a token never goes to the sign-in door');

    // ---------- the host turns it off, and on again ----------
    r = await t.call('/oauth/config/github', 'PUT', { builtin: false }); assert.equal(r.s, 200, r.t);
    assert.deepEqual((await t.call('/oauth/providers', 'GET', null, null)).j.providers, []);
    assert.equal((await t.call('/oauth/github/start', 'POST', { mode: 'signin' }, null)).s, 404);
    r = await t.call('/oauth/config/github', 'PUT', { builtin: true }); assert.equal(r.j.providers.find(p => p.id === 'github').builtIn, true);

    // ---------- an OAuth App on the broker asks only who you are ----------
    const broker2 = await require('./ghbroker').start(0, { ...benv, GH_CLIENT_ID: OAUTH_ID }); extra.push(broker2);
    const t2 = await tribe({ TRIBE_GITHUB_BROKER: `http://127.0.0.1:${broker2.address().port}` }); ts.push(t2);
    const code2 = (await t2.call('/invites', 'POST', { maxUses: 1 })).j.invite.code;
    s = await t2.call('/oauth/github/start', 'POST', { mode: 'join', code: code2 }, null); await browse(s.j.url);
    st = await (await fetch(GH + '/_fake/state')).json();
    assert.equal(st.grants.filter(g => g.cid === OAUTH_ID).pop().scope, 'read:user', 'never "repo" for a sign-in');

    // ---------- an older broker (no signin in its answer): nothing changes ----------
    const old = http.createServer((q, res) => { res.writeHead(q.url === '/gh/health' ? 200 : 404, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: true, clientId: APP_ID, app: true })); });
    await new Promise(x => old.listen(0, '127.0.0.1', x)); extra.push(old);
    const t3 = await tribe({ TRIBE_GITHUB_BROKER: `http://127.0.0.1:${old.address().port}` }); ts.push(t3);
    assert.deepEqual((await t3.call('/oauth/providers', 'GET', null, null)).j.providers, [], 'an older broker turns nothing on');
    assert.equal((await t3.call('/oauth/github/start', 'POST', { mode: 'signin' }, null)).s, 404);

    // ---------- no broker at all, and a host's own GitHub app ----------
    const t4 = await tribe({ TRIBE_GITHUB_BROKER: 'off' }); ts.push(t4);
    assert.deepEqual((await t4.call('/oauth/providers', 'GET', null, null)).j.providers, []);
    const t5 = await tribe({ TRIBE_GITHUB_BROKER: BR, TRIBE_OAUTH_GITHUB_ID: 'host-own-app-id', TRIBE_OAUTH_GITHUB_SECRET: 'host-own-secret', TRIBE_OAUTH_GITHUB_BASE: GH }); ts.push(t5);
    cfg = (await t5.call('/oauth/config')).j.providers.find(p => p.id === 'github'); assert.equal(cfg.on, true); assert.equal(cfg.builtIn, false, 'the host’s own app wins');
    s = await t5.call('/oauth/github/start', 'POST', { mode: 'signin' }, null);
    r = await fetch(s.j.url, { redirect: 'manual' }); assert.ok(r.headers.get('location').startsWith(GH + '/login/oauth/authorize'), 'straight to GitHub with the host’s app, not through the broker');

    console.log('gh_signin_broker_test: OK (on with no setup, join, sign back in, no token at the tribe, the token taken back, 8 refusals, read:user only, an older broker, the host’s switch, the host’s own app)');
  } finally { for (const x of ts) x.kill(); for (const x of extra) x.close(); broker.close(); fake.close(); }
})().catch(e => { console.error('gh_signin_broker_test: FAIL:', e && e.stack || e); process.exit(1); });
