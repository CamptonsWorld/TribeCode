#!/usr/bin/env node
// Restore points of a cloud tribe (docs/RESTORE-POINTS.md: server/farm.js, server/goback.js, app/ui/restorepoints.js),
// against a fake store, with the tribe open in a browser.
//   - the first save of a day keeps the archive from before it; the same day makes no second one
//   - only the host sees them; the host goes back in Settings: what was made since is gone, how it was before is a new point
//   - people stay as they are now: someone removed since is still out, someone who joined since is still in
//   - a page that was open loads again, and a device's own copy of the tribe doesn't put back what was undone
//   - a restore point that is broken, or a store that can't save first, changes nothing
//   - a shortcut (symlink) in the tribe's folder doesn't lead the farm out of it
// Usage: node app/test/farm_points_test.js   (SHOTS_DIR=<dir> keeps screenshots)
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), net = require('node:net'), assert = require('node:assert/strict');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'farm-points-')), DAY = 24 * 3600_000, SYS = '/usr/bin/google-chrome', SHOTS = process.env.SHOTS_DIR;
const objects = new Map(); let failPuts = false, shift = 0;   // key -> { body, at }; shift: how far the store's clock is moved
const now = () => Date.now() + shift, wait = ms => new Promise(r => setTimeout(r, ms));
const listed = prefix => [...objects].filter(([k]) => k.startsWith(prefix)).map(([k, o]) => ({ at: Number(k.slice(prefix.length, -7)), size: o.body.length, made: o.at })).sort((a, b) => b.at - a.at);
const store = http.createServer((req, res) => {
  const key = req.url.slice(1), chunks = [], answer = (code, o) => { res.writeHead(code); res.end(o && JSON.stringify(o)); }; req.on('data', d => chunks.push(d));
  req.on('end', () => {
    const of = /^points\/([a-z0-9-]+)\/$/.exec(key);
    if (of) { const o = objects.get(`tribes/${of[1]}.tar.gz`); if (req.method === 'POST') { if (!o) return answer(404); objects.set(`${key}${o.at}.tar.gz`, { body: o.body, at: now() }); } return answer(200, { points: listed(key) }); }
    if (req.method === 'PUT') { if (failPuts) return answer(500); objects.set(key, { body: Buffer.concat(chunks), at: now() }); return answer(204); }
    const o = objects.get(key); if (!o) return answer(404); res.writeHead(200); res.end(o.body);
  });
});

store.listen(0, '127.0.0.1', async () => {
  Object.assign(process.env, { FARM_DIR: dir, FARM_STORE: `http://127.0.0.1:${store.address().port}`, TRIBE_RELAY_DEV: 'http://127.0.0.1:9', FARM_POINT_MS: '1500', FARM_PORT_BASE: '6400', TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', HOME: dir, USERPROFILE: dir });
  const farm = require(path.join(ROOT, 'server', 'farm.js')), at = path.join(dir, 'tribes', 'lantern'), note = path.join(at, 'NOTE.md'), P = 'points/lantern/';
  const ok = m => console.log('ok  ' + m); let br, code = 0;
  // the tribe's address stays the same while its server comes and goes, and a visit wakes it, as the relay does
  const door = net.createServer(s => { s.on('error', () => {}); s.pause(); farm.wake('lantern').then(p => { const t = net.connect(p, '127.0.0.1'); t.on('error', () => s.destroy()); s.on('close', () => t.destroy()); t.on('close', () => s.destroy()); s.pipe(t); t.pipe(s); }, () => s.destroy()); });
  await new Promise(done => door.listen(0, '127.0.0.1', done)); const port = door.address().port, went = async () => { for (let i = 0; i < 100 && !farm.turning.has('lantern'); i++) await wait(50); await farm.turning.get('lantern'); };
  farm.links.set('lantern', { idleFor: () => 0, quietFor: () => 0 });
  const api = async (p, o, token, method) => { const r = await fetch(`http://127.0.0.1:${port}/api${p}`, { method: method || (o ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: o ? JSON.stringify(o) : undefined }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
  const texts = async t => (await api('/chat/general', null, t)).messages.map(m => m.text);
  try {
    farm.reg().tribes.lantern = { title: 'Lantern', created: new Date().toISOString(), code: 'lamp' }; fs.mkdirSync(at, { recursive: true });
    await farm.wake('lantern');
    const camp = (await api('/bootstrap', { name: 'Camp', tribe: 'Lantern', setupCode: 'lamp' })).token;
    const join = async name => { const c = (await api('/invites', {}, camp)).invite.code; const j = await api('/join', { code: c, name }); return { token: j.token, id: j.member.id }; };
    const maya = await join('Maya'), leo = await join('Leo');
    await api('/chat/general/send', { text: 'first evening' }, camp); fs.writeFileSync(note, 'one');
    assert.equal(await farm.save('lantern'), true); assert.equal(listed(P).length, 0, 'nothing from before the first save');
    await wait(1600); fs.writeFileSync(note, 'two'); await farm.save('lantern'); await farm.save('lantern');
    assert.equal(listed(P).length, 1); const [first] = listed(P);
    ok('the first save of a day keeps the archive from before it, once');

    await api('/chat/general/send', { text: 'a bad idea' }, camp); assert.equal((await api('/team/remove', { member: leo.id }, camp)).status, 200); const nia = await join('Nia');
    assert.equal((await api('/me', null, leo.token)).status, 401);
    const secret = path.join(dir, 'keys', 'other.json'); fs.writeFileSync(secret, 'another tribe’s key'); fs.mkdirSync(path.join(at, '.tribe', 'secrets'), { recursive: true }); fs.symlinkSync(secret, path.join(at, '.tribe', 'secrets', 'odd.json'));
    assert.equal((await api('/cloud/points', null, maya.token)).status, 403); assert.equal((await api('/cloud/points/back', { at: first.at }, maya.token)).status, 403);
    assert.equal((await api('/cloud/points/back', { at: 1234567890123 }, camp)).status, 409);

    br = await chromium.launch(fs.existsSync(SYS) ? { executablePath: SYS } : {}); const errs = [];
    const open = async (name, token, w, h) => { const pg = await (await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: SHOTS ? 2 : 1 })).newPage(); pg.on('pageerror', e => errs.push(name + ': ' + e));
      await pg.addInitScript(`if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: '${name}', onboarded: true, tour: { done: true }, checklist: { setup: true }, server: { url: 'http://127.0.0.1:${port}', token: '${token}' } }))`);
      await pg.goto(`http://127.0.0.1:${port}/?skipIntro=1`); await pg.waitForFunction('window.TribeClient && TribeClient.connected() && TribeClient.state().me', null, { timeout: 30000 }); return pg; };
    const host = await open('Camp', camp, 1300, 860), friend = await open('Maya', maya.token, 390, 844);
    await friend.waitForFunction("Object.keys(localStorage).some(k => k.startsWith('tribecode.cloudsave:') && localStorage[k].includes('a bad idea'))", null, { timeout: 30000 });   // her device has its own copy of the tribe
    await friend.evaluate("window.oldPage = 1; TribeSettings.open('projects')"); assert.equal(await friend.locator('#set-points').count(), 0, 'not for friends');

    // a store that can't save: nothing changes, and Settings says so
    const settings = async () => { await host.evaluate("TribeSettings.open('tribe', 'set-points')"); await host.waitForSelector('#set-points:not([hidden]) [data-rsp]', { timeout: 15000 }); };
    await settings(); await host.click(`[data-rsp="${first.at}"]`); await host.waitForSelector('[data-rsp-yes]'); if (SHOTS) { await host.waitForTimeout(400); await host.screenshot({ path: SHOTS + '/points.png' }); }
    failPuts = true; await host.click('[data-rsp-yes]'); await went(); failPuts = false; await host.waitForFunction("document.querySelector('.rsp-note') && document.querySelector('.rsp-note').textContent.includes('nothing changed')", null, { timeout: 30000 });
    assert.ok((await texts(camp)).includes('a bad idea') && fs.readFileSync(note, 'utf8') === 'two');
    ok('how it is now can’t be saved first: nothing changes, and it says so');

    await farm.save('lantern'); await host.evaluate('window.oldPage = 1'); await settings(); await host.click(`[data-rsp="${first.at}"]`); await host.click('[data-rsp-yes]');
    await went();
    assert.equal(fs.readFileSync(note, 'utf8'), 'one'); assert.ok(!fs.existsSync(path.join(at, '.before')) && !fs.readdirSync(path.join(dir, 'tmp')).length, 'nothing left lying about');
    let said = await texts(camp); assert.ok(said.includes('first evening') && !said.includes('a bad idea'));
    if (farm.APART) assert.ok([at, note, path.join(at, '.tribe', 'members.json')].every(f => fs.statSync(f).uid >= 20001), 'the folder is the tribe’s own user’s');
    ok('the host goes back in Settings: the tribe is how it was');

    assert.equal((await api('/me', null, leo.token)).status, 401); assert.equal((await api('/me', null, nia.token)).status, 200); assert.equal((await api('/me', null, maya.token)).status, 200);
    ok('people stay as they are now: Leo is still out, Nia is still in');
    assert.ok(fs.lstatSync(path.join(at, '.tribe', 'secrets', 'odd.json')).isSymbolicLink() && fs.readFileSync(secret, 'utf8') === 'another tribe’s key', 'the shortcut is kept as a shortcut');
    for (const pg of [host, friend]) await pg.waitForFunction('!window.oldPage && window.TribeClient && TribeClient.connected() && TribeClient.state().me', null, { timeout: 60000 });
    await wait(2500); said = await texts(camp); assert.ok(!said.includes('a bad idea') && !fs.readFileSync(path.join(at, 'chat', 'general.jsonl'), 'utf8').includes('a bad idea'), 'a device’s copy put it back');
    assert.ok(said.some(t => /^Camp took the tribe back to how it was on /.test(t)), said.join(' | '));
    ok('open pages load again, no device puts back what was undone, and the chat says what happened');

    const undo = listed(P)[0]; assert.ok(undo.at > first.at); await farm.points.back('lantern', undo.at, 'x').then(r => r.done);
    assert.ok((await texts(camp)).includes('a bad idea') && fs.readFileSync(note, 'utf8') === 'two'); ok('and going back can be undone');

    const o = objects.get(`${P}${first.at}.tar.gz`); o.body = o.body.subarray(0, o.body.length >> 1);
    const r = await api('/cloud/points/back', { at: first.at }, camp); assert.ok(r.status === 409 && /Nothing changed/.test(r.error), JSON.stringify(r)); assert.ok(farm.running.has('lantern') && fs.readFileSync(note, 'utf8') === 'two');
    ok('a broken restore point changes nothing');
    assert.deepEqual(errs, []); console.log('farm_points_test: all passed');
  } catch (e) { console.error(e); code = 1; }
  if (br) await br.close(); door.close(); await farm.flush(true).catch(() => {}); store.close(); process.exit(code);
});
