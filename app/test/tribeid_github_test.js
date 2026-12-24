// Link GitHub to your Tribe ID with a signed public gist (docs/TRIBE-ID-SAVED.md wave 3, app/ui/tribeid.js, server/identity.js):
//   1. Server: POST /api/identity/github keeps a link only when the statement is signed by the member's own Tribe ID and
//      the gist link is the same GitHub user's; a forged signature, another user's gist and a bad name are refused.
//      Re-publishing the same ID keeps the link; DELETE unlinks.
//   2. Camp, in the Messages window: Link GitHub, Copy the note, post it as a gist (a stand-in GitHub on localhost),
//      paste the link, Link. A gist made by someone else is refused with a plain reason.
//   3. Maya sees "GitHub @camp-w" on Camp's row and Check confirms it from her own browser; when the gist changes owner
//      or loses the statement, Check says it couldn't confirm.
//   4. The tribe's computer never called GitHub: every gist read came from a browser.
// Usage: node app/test/tribeid_github_test.js
'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto'), http = require('node:http');
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const I = require(ROOT + '/server/identity.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = m => console.log('ok ', m);

(async () => {
  // a stand-in for api.github.com: GET /gists/<id>, with CORS like the real one
  const gists = new Map(), reads = [];
  const gh = http.createServer((req, res) => {
    reads.push({ url: req.url, ua: req.headers['user-agent'] || '', origin: req.headers.origin || '' });
    const id = (req.url.match(/^\/gists\/([0-9a-f]+)$/) || [])[1], g = id && gists.get(id);
    res.writeHead(g ? 200 : 404, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify(g ? { id, owner: { login: g.owner }, files: { 'tribecode-id.md': { content: g.content } } } : { message: 'Not Found' }));
  });
  await new Promise(r => gh.listen(0, '127.0.0.1', r)); const GH = `http://127.0.0.1:${gh.address().port}`;

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tribeid-gh-'));
  const PORT = 8466 + Number(process.env.TRIBE_PORT_OFFSET || 0), B = `http://localhost:${PORT}`;
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'],
    { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_NO_GH: '1' }, stdio: 'ignore' });
  const b = await chromium.launch(); const errs = [];
  const api = tok => async (p, method = 'GET', body) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
    for (let i = 0; i < 160; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch {} await sleep(150); }

    // 1. the server's rules, with a key made here
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } }); const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push('camp: ' + e));
    await pg.addInitScript(`window.TRIBE_GITHUB_API = ${JSON.stringify(GH)}; if(!localStorage.getItem('tribecode.settings.v1'))localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'Camp', onboarded: true, tour: { done: true } }));`);
    await pg.goto(B + '/?skipIntro=1');
    await pg.waitForFunction('window.TribeClient && TribeClient.connected() && TribeClient.state().me && window.TribeMessages && window.TribeID', null, { timeout: 40000 });
    const host = { token: await pg.evaluate('TribeStore.get().server.token') }; assert.ok(host.token);
    const inv = (await api(host.token)('/invites', 'POST', { maxUses: 5 })).body.invite.code;
    const jo = (await api()('/join', 'POST', { code: inv, name: 'Jo' })).body, J = api(jo.token);
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    const jid = I.idOf(Buffer.from(publicKey.export({ format: 'jwk' }).x, 'base64url')), sg = t => crypto.sign(null, Buffer.from(t), privateKey).toString('base64');
    let at = Date.now(); assert.equal((await J('/identity', 'POST', { id: jid, at, sig: sg(I.proofText(jo.member.id, at)) })).status, 200);
    const when = new Date().toISOString(), good = { login: 'jo-dev', gist: 'https://gist.github.com/jo-dev/' + 'a'.repeat(32), at: when, sig: sg(I.ghText('jo-dev', jid, when)) };
    assert.equal((await J('/identity/github', 'POST', { ...good, sig: sg(I.ghText('someone', jid, when)) })).status, 400, 'a signature over another name is refused');
    assert.equal((await J('/identity/github', 'POST', { ...good, gist: 'https://gist.github.com/other/' + 'a'.repeat(32) })).status, 400, "another user's gist is refused");
    assert.equal((await J('/identity/github', 'POST', { ...good, login: '-bad-' })).status, 400, 'a bad name is refused');
    assert.equal((await J('/identity/github', 'POST', good)).status, 200, 'a signed statement links');
    assert.equal((await J('/identity')).body.github[jo.member.id].login, 'jo-dev');
    at = Date.now(); await J('/identity', 'POST', { id: jid, at, sig: sg(I.proofText(jo.member.id, at)) });
    assert.equal((await J('/identity')).body.github[jo.member.id].login, 'jo-dev', 'publishing the same ID again keeps the link');
    assert.equal((await J('/identity/github', 'DELETE')).status, 200); assert.equal((await J('/identity')).body.github[jo.member.id], undefined, 'unlinked');
    ok('server: only a statement signed by your own Tribe ID, for your own gist, links; unlink works');

    // 2. Camp links GitHub in the Messages window
    const campId = await pg.evaluate('TribeID.ready().then(d => d.id)'), campMid = await pg.evaluate('TribeClient.state().me.id');
    await pg.evaluate('TribeID.publish()');
    await pg.evaluate("TribeMessages.open({ tab: 'friends' })"); await pg.waitForSelector('[data-mw="ghlink"]');
    assert.match(await pg.textContent('#mw-gh'), /not linked/);
    await pg.click('[data-mw="ghlink"]'); await pg.waitForSelector('#mw-ghl');
    await pg.fill('#mw-ghl', 'not a name'); await pg.click('[data-mw="ghcopy"]'); assert.match(await pg.textContent('#mw-err'), /not a GitHub username/);
    await pg.fill('#mw-ghl', '@camp-w'); await pg.click('[data-mw="ghcopy"]');
    await pg.waitForFunction("document.querySelector('#mw-ght').value.includes('Signature:')");
    const note = await pg.inputValue('#mw-ght');
    assert.match(note, /GitHub: @camp-w/); assert.ok(note.includes('Tribe ID: ' + campId)); assert.ok(!/"d"|priv/i.test(note), 'only public things in the note');
    gists.set('b'.repeat(32), { owner: 'mallory', content: note });   // someone else posted Camp's note
    await pg.fill('#mw-ghu', 'https://gist.github.com/mallory/' + 'b'.repeat(32)); await pg.click('[data-mw="ghlinkgo"]');
    await pg.waitForFunction("/different GitHub account/.test(document.querySelector('#mw-err').textContent)", null, { timeout: 10000 });
    gists.set('c'.repeat(32), { owner: 'camp-w', content: note.replace(/\n/g, '\r\n') });   // the real one (as Windows line ends)
    await pg.fill('#mw-ghu', 'https://gist.github.com/camp-w/' + 'c'.repeat(32)); await pg.click('[data-mw="ghlinkgo"]');
    await pg.waitForSelector('[data-mw="ghunlink"]', { timeout: 10000 });
    assert.match(await pg.textContent('#mw-gh'), /@camp-w/);
    assert.equal((await api(host.token)('/identity')).body.github[campMid].gist, 'https://gist.github.com/camp-w/' + 'c'.repeat(32));
    ok('Link GitHub: copy the signed note, a gist by someone else is refused, your own gist links');

    // 3. Maya checks it
    const mctx = await b.newContext({ viewport: { width: 1400, height: 900 } }); const ph = await mctx.newPage();
    ph.on('pageerror', e => errs.push('maya: ' + e));
    await ph.addInitScript(`window.TRIBE_GITHUB_API = ${JSON.stringify(GH)}; try{localStorage.removeItem('tribecode.afterJoin')}catch(e){}`);
    await ph.goto(`${B}/join/${inv}`); await ph.waitForSelector('#form:not(.hidden)'); await ph.fill('#name', 'Maya'); await ph.click('#go');
    await ph.waitForFunction('window.TribeClient && TribeClient.connected() && TribeClient.state().me && window.TribeMessages && window.TribeID', null, { timeout: 40000 });
    await ph.waitForFunction(`TribeID.refresh().then(() => !!TribeID.githubOf(${JSON.stringify(campMid)}))`, null, { timeout: 15000 });
    await ph.evaluate("TribeMessages.open({ tab: 'friends' })");
    const chk = `[data-ghcheck="${campMid}"]`; await ph.waitForSelector(chk, { timeout: 10000 });
    assert.match(await ph.textContent('#mw-list'), /GitHub @camp-w/);
    const r1 = await ph.evaluate(`TribeID.checkGithub(${JSON.stringify(campMid)})`); assert.equal(r1.ok, true, JSON.stringify(r1));
    await ph.click(chk);
    gists.set('c'.repeat(32), { owner: 'mallory', content: note });
    ok('Maya sees GitHub @camp-w on Camp\'s row and Check confirms it from her browser');

    // a gist that changed owner or lost its statement fails the check (a fresh page, so nothing is remembered)
    const p2 = await mctx.newPage(); await p2.addInitScript(`window.TRIBE_GITHUB_API = ${JSON.stringify(GH)};`);
    await p2.goto(B + '/?skipIntro=1'); await p2.waitForFunction('window.TribeClient && TribeClient.connected() && window.TribeID', null, { timeout: 40000 });
    await p2.evaluate('TribeID.refresh()');
    assert.equal((await p2.evaluate(`TribeID.checkGithub(${JSON.stringify(campMid)})`)).why, 'owner');
    gists.set('c'.repeat(32), { owner: 'camp-w', content: 'nothing here' });
    const p3 = await mctx.newPage(); await p3.addInitScript(`window.TRIBE_GITHUB_API = ${JSON.stringify(GH)};`);
    await p3.goto(B + '/?skipIntro=1'); await p3.waitForFunction('window.TribeClient && TribeClient.connected() && window.TribeID', null, { timeout: 40000 });
    await p3.evaluate('TribeID.refresh()');
    assert.equal((await p3.evaluate(`TribeID.checkGithub(${JSON.stringify(campMid)})`)).why, 'statement');
    ok('Check says no when the gist changed owner or lost the statement');

    // 4. every read of the stand-in GitHub came from a browser page, never from the server
    assert.ok(reads.length >= 4, 'gists were read: ' + reads.length);
    assert.ok(reads.every(x => /Chrome|HeadlessChrome/.test(x.ua) && x.origin === B), 'only browsers read gists: ' + JSON.stringify(reads.slice(0, 3)));
    ok('the tribe\'s computer never called GitHub');

    await pg.click('[data-mw="ghunlink"]'); await pg.waitForSelector('[data-mw="ghlink"]');
    assert.equal((await api(host.token)('/identity')).body.github[campMid], undefined, 'Unlink GitHub removes it');
    assert.deepEqual(errs, [], 'no page errors');
    console.log('tribeid github: all passed');
  } finally { await b.close(); srv.kill(); gh.close(); }
})().catch(e => { console.error(e); process.exit(1); });
