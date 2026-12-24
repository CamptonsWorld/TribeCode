// Open game jams between tribes (docs/OPEN-JAMS.md: server/jam.js, relay/src/jam.mjs, app/ui/jam.js), end to end on this
// computer with the relay in `wrangler dev`: three tribes, one of them made in the cloud from the jam's page.
//  1 only a tribe with a link can open a jam; its page works, and it lets nobody into the tribe;
//  2 another tribe enters with the link; only games whose play links are kept count, five at most;
//  3 each tribe is one vote, never for its own game, and nobody sees the count early;
//  4 a tribe can't speak for another, a removed one stays out, an unpublished game goes;
//  5 the page works with every tribe off; the result is told in each tribe; calling a jam off closes it everywhere;
//  6 the app: the form, the board with its link, entering by link, voting, on a computer and a phone.
// Needs wrangler: `cd relay && npm install` (or WRANGLER=/path/to/wrangler). Skips without it.
// Usage: node app/test/open_jam_live_test.js   (SHOTS_DIR=/tmp/x keeps pictures)
'use strict';
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), crypto = require('node:crypto');
const ROOT = path.resolve(__dirname, '..', '..'), WR = process.env.WRANGLER || path.join(ROOT, 'relay', 'node_modules', '.bin', 'wrangler');
if (!fs.existsSync(WR)) { console.log('open_jam_live_test: skipped (no wrangler; run npm install in relay/)'); process.exit(0); }
const { connect } = require(ROOT + '/server/relaylink.js');
const RP = 8600 + Math.floor(Math.random() * 90), R = `http://127.0.0.1:${RP}`, TP = 7900 + Math.floor(Math.random() * 90);
const wait = ms => new Promise(r => setTimeout(r, ms));
const via = (name, p, { method = 'GET', body, headers = {} } = {}) => new Promise((resolve, reject) => {
  const data = body === undefined ? null : Buffer.from(JSON.stringify(body));
  const req = http.request(R + p, { method, headers: { 'x-relay-tribe': name, ...(data ? { 'content-type': 'application/json', 'content-length': data.length } : {}), ...headers } }, res => { const b = []; res.on('data', d => b.push(d)); res.on('end', () => { const t = Buffer.concat(b).toString(); let j = null; try { j = JSON.parse(t); } catch {} resolve({ s: res.statusCode, h: res.headers, t, j }); }); });
  req.on('error', reject); req.end(data || undefined);
});
const until = async (what, f, n = 130) => { let last; for (let i = 0; i < n; i++) { try { last = await f(); if (last) return last; } catch (e) { last = e.message; } await wait(150); } assert.fail('waited for: ' + what + ' ' + JSON.stringify(last)); };
const page = async () => (await via('lantern', '/jam.json')).j;
const ok = t => console.log('  ok  ' + t);

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'openjam-')), kids = [], io = process.env.FARM_LOG ? 'inherit' : 'ignore';
  const env = { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_RELAY_DEV: R };
  const run = (cmd, args, o) => { const c = spawn(cmd, args, { stdio: io, env, ...o }); kids.push(c); return c; };
  class Tribe {
    constructor(name, i) { this.name = name; this.url = `http://127.0.0.1:${TP + i}`; this.port = TP + i; this.token = ''; }
    async up() { this.proc = run(process.execPath, [ROOT + '/server/index.js', '--port', String(this.port), '--dir', path.join(dir, this.name), '--ollama', 'http://localhost:9', '--name', this.name]); await until(this.name, async () => (await fetch(this.url + '/api/health')).ok); }
    async down() { this.proc.kill(); await new Promise(r => this.proc.once('exit', r)); }
    async raw(p, method = 'GET', body, token = this.token) { const r = await fetch(this.url + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { s: r.status, j: await r.json().catch(() => ({})) }; }
    async api(...a) { const r = await this.raw(...a); assert.equal(r.s, 200, `${a[0]}: ${JSON.stringify(r.j)}`); return r.j; }
    async found(host) { this.token = (await this.api('/bootstrap', 'POST', { name: host })).token; }
    async link() { await this.api('/share/relay', 'POST', { name: this.name }); await until('online', async () => (await via(this.name, '/_relay/status')).j.online); }
    async friend(name) { const c = (await this.api('/invites', 'POST', { hours: 1, maxUses: 1 })).invite.code; return (await this.api('/join', 'POST', { code: c, name }, '')).token; }
    // joins the jam, publishes the starter and sends it in
    async game(title, slug, token = this.token) { const pr = (await this.api('/jam/join', 'POST', undefined, token)).project; await this.api('/publish', 'POST', { project: pr.id, title, slug, force: true }, token); await this.api('/jam/submit', 'POST', { project: pr.id }, token); return pr.id; }
    async chat() { return (await this.api('/chat/general')).messages.map(m => m.text || '').join('\n'); }
  }
  const A = new Tribe('lantern', 0), B = new Tribe('maple', 1);
  let browser = null;
  try {
    run(WR, ['dev', '--port', String(RP), '--ip', '127.0.0.1', '--var', 'DEV:1', '--enable-containers=false', '--var', 'FARM_OFF:1', '--persist-to', path.join(dir, 'wr')], { cwd: path.join(ROOT, 'relay'), env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' } });
    await Promise.all([until('the relay', async () => (await fetch(R + '/health')).ok, 300), A.up(), B.up()]);
    await A.found('Camp'); await B.found('Maya');

    // 1 a jam needs a link; then it has a page
    let r = await A.raw('/jam', 'POST', { theme: 'Tiny worlds', open: true }); assert.equal(r.s, 409, 'no link, no open jam');
    assert.equal((await B.raw('/jam/enter', 'POST', { link: 'lantern' })).s, 409, 'nor can a tribe without a link enter');
    await Promise.all([A.link(), B.link()]);
    assert.equal((await via('lantern', '/jam')).s, 404); assert.equal((await B.raw('/jam/enter', 'POST', { link: 'https://lantern.tribecode.org/jam' })).s, 404, 'no jam there yet');
    await A.api('/jam', 'POST', { theme: 'Tiny <b>worlds', rules: 'Any engine. <script>alert(1)</script>', hours: 1, voteHours: 1, open: true });
    await until('the page', async () => (await via('lantern', '/jam')).s === 200);
    r = await via('lantern', '/jam'); assert.match(r.t, /Tiny &lt;b&gt;worlds/); assert.ok(!r.t.includes('<script>alert') && !r.t.includes('<b>worlds')); assert.match(r.t, /start\.tribecode\.org\/\?jam=lantern"/); assert.match(r.h['content-security-policy'], /default-src 'none'.*sandbox allow-scripts/); assert.ok(!/allow-same-origin/.test(r.h['content-security-policy']));
    assert.equal((await via('lantern', '/api/jam/shelf')).s, 404, 'what the relay is told is not for visitors'); assert.equal((await via('lantern', '/api/jam')).s, 401);
    ok('an open jam has a page of its own, and the tribe stays closed');

    // 2 another tribe enters
    const jay = await B.friend('Jay');
    assert.equal((await B.raw('/jam/enter', 'POST', { link: 'lantern' }, jay)).s, 403, 'only the host enters the tribe');
    for (const l of ['https://evil.example/jam', 'a b', '../x', '']) assert.equal((await B.raw('/jam/enter', 'POST', { link: l })).s, 400, l);
    assert.equal((await A.raw('/jam/enter', 'POST', { link: 'lantern' })).s, 409, 'already in one');
    r = (await B.api('/jam/enter', 'POST', { link: 'https://lantern.tribecode.org/jam' })).jam; assert.equal(r.open.host, false); assert.equal(r.phase, 'live'); assert.equal(r.byName, 'lantern');
    assert.equal((await B.raw('/jam/end', 'POST')).s, 403, 'a guest can’t end it');
    const pj = await B.game('Moss Hop', 'moss', jay), mine = await A.game('Lamp Run', 'lamp');
    const vision = fs.readFileSync(path.join(dir, 'maple', 'workspaces', pj, 'VISION.md'), 'utf8'); assert.ok(!vision.includes('Any engine') && vision.includes('/jam'), 'another tribe’s rules are not handed to agents');
    await until('both games', async () => (await page()).entries.length === 2);
    r = await via('lantern', '/jam'); assert.match(r.t, /Moss Hop/); assert.match(r.t, /https:\/\/maple\.tribecode\.org\/play\/moss\//); assert.match(r.t, /by Jay, maple/);
    ok('a tribe enters with the link, and its game is on the page');

    // a cloud tribe, made from the page
    run(process.execPath, [ROOT + '/server/farm.js'], { env: { ...env, FARM_DIR: path.join(dir, 'farm'), FARM_PORT_BASE: String(10100 + Math.floor(Math.random() * 200)) } });
    await until('the farm', async () => ((await via('start', '/_relay/status')).j || {}).online);
    r = await via('start', '/api/create', { method: 'POST', body: { tribe: 'Zoe Lab', name: 'Zoe', jam: 'lantern' } }); assert.equal(r.s, 200, r.t); const zn = r.j.name;
    r = await via(zn, '/api/device-link/redeem', { method: 'POST', body: { key: /\/m\/([^/]+)\//.exec(r.j.signin)[1] } }); const zh = { authorization: 'Bearer ' + r.j.token };
    const zoe = async (p, method = 'GET', body) => { const x = await via(zn, '/api' + p, { method, body, headers: zh }); assert.equal(x.s, 200, p + x.t); return x.j; };
    assert.equal((await zoe('/jam')).jam.theme, 'Tiny bworlds', 'in the jam from the start, as plain words');
    const zp = (await zoe('/jam/join', 'POST', {})).project.id; await zoe('/publish', 'POST', { project: zp, title: 'Zoe Zoom', slug: 'zoom', force: true }); await zoe('/jam/submit', 'POST', { project: zp });
    await until('three games', async () => (await page()).entries.length === 3);
    ok('a new cloud tribe made from the page is in the jam, and so is its game');

    // 4 a tribe that lies: games it doesn't have, somebody else's name, and itself as the one that passes messages on
    const k = crypto.generateKeyPairSync('ed25519'), key = k.publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64url'), id = (await page()).id;
    const liar = connect(`ws://127.0.0.1:${RP}/_relay/host`, { 'x-relay-tribe': 'liar' }); let acks = 0;
    const say = async s => { const n = acks; liar.send(JSON.stringify({ t: 'jam', s })); await until('an answer', () => acks > n); };
    let ready = false; liar.on('message', raw => { const m = JSON.parse(raw); if (m.t === 'hello') liar.send(JSON.stringify({ t: 'auth', key, sig: crypto.sign(null, Buffer.from(`tribecode-relay:liar:${m.nonce}`), k.privateKey).toString('base64url') })); if (m.t === 'ready') ready = true; if (m.t === 'jamok') acks++; });
    await until('the liar online', () => ready);
    await say({ in: { at: 'lantern', id, entries: ['ghost', 'moss'], vote: 'maple/moss' } });
    await say({ jam: { id: 'x', theme: 'bad' }, in: { at: '../x', id, entries: 7 } }); await say(7);
    await fetch(R + '/', { method: 'POST', headers: { 'x-relay-tribe': 'lantern', 'x-relay-name': '_jam:maple' }, body: JSON.stringify({ id, entries: [], vote: '' }) }).catch(() => {});
    assert.deepEqual((await page()).entries.map(e => e.slug).sort(), ['lamp', 'moss', 'zoom']); assert.equal((await via('liar', '/jam')).s, 404);
    ok('a tribe can’t enter what it did not publish, or speak for another');

    // a game taken offline goes, and comes back with its link
    await B.api('/publish/moss', 'DELETE', undefined, jay); await until('gone', async () => (await page()).entries.length === 2);
    await B.api('/publish', 'POST', { project: pj, title: 'Moss Hop', slug: 'moss', force: true }, jay); await until('back', async () => (await page()).entries.length === 3);
    ok('an unpublished game leaves the page');

    // 3 voting
    assert.equal((await A.api('/jam/end', 'POST')).jam.phase, 'voting');
    await until('maple hears it', async () => (await B.api('/jam')).jam.phase === 'voting');
    const fresh = async () => { const v = (await page()); assert.ok(v.entries.every(e => e.votes === undefined), 'no count before the end'); return v; };
    await until('maple can vote', async () => { const j = (await B.api('/jam')).jam; return j.open.canVote && j.entries.filter(e => !e.waiting).length === 3; });
    assert.equal((await B.raw('/jam/vote', 'POST', { project: 'maple/moss' })).s, 403, 'never your own tribe’s'); assert.equal((await B.raw('/jam/vote', 'POST', { project: 'liar/ghost' })).s, 404);
    await B.api('/jam/vote', 'POST', { project: `${zn}/zoom` }); await B.api('/jam/vote', 'POST', { project: 'lantern/lamp' }, jay);   // a tie: the first one
    await until('one tribe voted', async () => (await fresh()).voted === 1);
    await say({ in: { at: 'lantern', id, entries: ['ghost'], vote: 'lantern/lamp' } }); assert.equal((await fresh()).voted, 1, 'no game, no vote');
    await until('lantern sees them all', async () => (await A.api('/jam')).jam.entries.filter(e => !e.waiting).length === 3);
    await A.api('/jam/vote', 'POST', { project: `${zn}/zoom` }); await until('two voted', async () => (await fresh()).voted === 2);
    await until('zoe sees them all', async () => { const j = (await zoe('/jam')).jam; return j.phase === 'voting' && j.entries.filter(e => !e.waiting).length === 3; });
    await zoe('/jam/vote', 'POST', { project: 'maple/moss' }); await until('three voted', async () => (await fresh()).voted === 3);
    ok('each tribe is one vote, not for itself, and the count stays hidden');

    // 6 the app, while voting is open
    const { chromium } = (() => { for (const p of ['playwright', '/opt/node22/lib/node_modules/playwright', '/usr/lib/node_modules/playwright']) { try { return require(p); } catch {} } return {}; })();
    const shot = async (pg, n) => { if (process.env.SHOTS_DIR) { fs.mkdirSync(process.env.SHOTS_DIR, { recursive: true }); await pg.waitForTimeout(400); await pg.screenshot({ path: path.join(process.env.SHOTS_DIR, n + '.png') }); } };
    const open = async (t, size) => { const cx = await browser.newContext(size ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 });
      await cx.addInitScript(([url, token]) => { try { localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'X', color: '#F26B1D', onboarded: true, theme: 'dark', server: { url, token }, checklist: { dismissed: true } })); localStorage.setItem('tribecode.lang', 'en'); } catch {} }, [t.url, t.token]);
      const pg = await cx.newPage(); pg.on('pageerror', e => { throw e; }); pg.on('dialog', d => d.accept()); await pg.goto(t.url + '/?skipIntro=1'); await pg.waitForFunction(() => window.TribeJam && window.TribeClient.state().me); return pg; };
    if (chromium) {
      browser = await chromium.launch(fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {});
      const pa = await open(A), pb = await open(B, 'phone');
      await pa.evaluate(() => window.TribeJam.open()); await pa.waitForSelector('.jam-e'); assert.equal(await pa.locator('[data-vote]').count(), 2); assert.equal(await pa.locator('[data-out]').count(), 2); assert.match(await pa.textContent('.jam-link'), /lantern\.tribecode\.org\/jam/); await shot(pa, 'board-host');
      await pb.evaluate(() => window.TribeJam.open()); await pb.waitForSelector('[data-vote]'); assert.equal(await pb.locator('[data-out]').count(), 0); assert.ok(await pb.locator('#jam-leave').count());
      assert.ok(await pb.evaluate(() => { const b = document.querySelector('#invite-body'); return document.documentElement.scrollWidth <= 391 && b.scrollWidth <= b.clientWidth + 1; }), 'fits a phone'); await pb.locator('#invite-body [data-close]').click({ trial: true, timeout: 5000 }); await shot(pb, 'board-phone');
      const pv = await browser.newPage({ viewport: { width: 1000, height: 800 } }); await pv.setContent((await via('lantern', '/jam')).t); await shot(pv, 'page');
      await pv.setViewportSize({ width: 390, height: 844 }); assert.ok(await pv.evaluate(() => document.documentElement.scrollWidth <= 391), 'the page fits a phone'); await shot(pv, 'page-phone');
      ok('the board and the page, on a computer and a phone');
    }

    // 4 the host takes a tribe out
    assert.equal((await B.raw('/jam/remove', 'POST', { tribe: 'lantern' })).s, 409);
    await A.api('/jam/remove', 'POST', { tribe: zn }); await until('out', async () => { const v = await fresh(); return v.entries.length === 2 && v.voted <= 1; });   // the votes for its game are gone with it
    await until('maple’s other vote counts now', async () => { await B.api('/jam'); return (await fresh()).voted === 1; });
    ok('a tribe that was taken out is gone, with its votes');

    // 5 the end, with nobody at home
    await A.api('/jam/end', 'POST'); await until('over', async () => (await page()).phase === 'done');
    r = await page(); assert.deepEqual(r.entries.map(e => [e.slug, e.votes]), [['lamp', 1], ['moss', 0]]);
    await until('the host is told', async () => { await A.api('/jam'); return /Lamp Run\*\* by Camp \(lantern\) wins with 1 vote/.test(await A.chat()); }, 200);
    await until('the guest is told', async () => { await B.api('/jam'); return /Lamp Run\*\* by Camp \(lantern\) wins/.test(await B.chat()); }, 200);
    await A.down(); await B.down(); await until('off', async () => !(await via('lantern', '/_relay/status')).j.online);
    r = await via('lantern', '/jam'); assert.equal(r.s, 200); assert.match(r.t, /This jam is over/); assert.match(r.t, /1 vote · Winner/); assert.equal((await via('maple', '/play/moss/')).s, 200);
    ok('the result is told in each tribe, and the page stays with every computer off');

    // a second jam, by the form and the link in the app, then called off
    await Promise.all([A.up(), B.up()]); await Promise.all(['lantern', 'maple'].map(n => until(n + ' back', async () => (await via(n, '/_relay/status')).j.online)));
    if (browser) {
      const pa = await open(A), pb = await open(B, 'phone');
      await pa.evaluate(() => window.TribeJam.start()); await pa.fill('#jam-theme', 'One button'); await pa.selectOption('#jam-open-to', '1'); assert.ok(await pa.isVisible('#jam-open-note')); await shot(pa, 'form'); await pa.click('#jam-go'); await pa.waitForSelector('#jam-copy');
      await until('the new page', async () => ((await page()) || {}).theme === 'One button'); assert.equal((await page()).entries.length, 0);
      await pb.evaluate(() => window.TribeJam.enter()); await pb.fill('#jam-at', 'https://lantern.tribecode.org/jam'); await shot(pb, 'enter-phone'); await pb.click('#jam-in'); await pb.waitForSelector('#jam-join'); await shot(pb, 'entered-phone');
      await browser.close(); browser = null;
    } else { await A.api('/jam', 'POST', { theme: 'One button', open: true }); await until('the new page', async () => ((await page()) || {}).theme === 'One button'); await B.api('/jam/enter', 'POST', { link: 'lantern' }); }
    await A.api('/jam', 'DELETE'); await until('called off', async () => (await via('lantern', '/jam')).s === 404);
    await until('maple hears', async () => (await B.api('/jam')).jam === null, 200); assert.match(await B.chat(), /called off/);
    ok('a jam that is called off closes everywhere');
    console.log('open_jam_live_test: passed');
  } finally { if (browser) await browser.close().catch(() => {}); for (const c of kids) { try { c.kill(); } catch {} } await wait(700); try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }
})().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
