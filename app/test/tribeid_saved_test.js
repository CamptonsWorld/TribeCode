// Keeping your Tribe ID with no account (docs/TRIBE-ID-SAVED.md, app/ui/tribeid.js, app/ui/msgwin.js):
//   1. A first visit makes a Tribe ID with no account and no sign-up; the public ID is remembered in localStorage
//      ("tribecode.tribeid.v1") and nothing private is in it, and the key survives a reload (same ID).
//   2. Friends shows "No account needed", Save a backup and Restore. The backup sheet refuses a short or mismatched
//      passphrase, then downloads a .tribeid.json file that holds no readable key (locked: kind, kdf, iv, ct only).
//   3. Nothing about the backup reached the tribe's computer: no request carried the file or the passphrase.
//   4. Clearing the browser's IndexedDB makes a new ID and the Friends tab says the earlier one was lost, with Restore.
//   5. Restore with a wrong passphrase says so; the right one brings the same ID back, the lost card goes away and the
//      tribe links the restored ID to the same member (GET /api/identity).
//   6. A tampered or foreign file is refused.
// Usage: node app/test/tribeid_saved_test.js
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = m => console.log('ok ', m);

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tribeid-saved-'));
  const PORT = 8462 + Number(process.env.TRIBE_PORT_OFFSET || 0), B = `http://localhost:${PORT}`;
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'],
    { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_NO_GH: '1' }, stdio: 'ignore' });
  const b = await chromium.launch(); const errs = [];
  try {
    for (let i = 0; i < 160; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch {} await sleep(150); }
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(String(e)));
    const bodies = []; pg.on('request', r => { const d = r.postData(); if (d) bodies.push(d); });
    await pg.addInitScript("if(!localStorage.getItem('tribecode.settings.v1'))localStorage.setItem('tribecode.settings.v1',JSON.stringify({name:'Camp',onboarded:true,tour:{done:true}}))");
    const boot = async () => {
      await pg.goto(B + '/?skipIntro=1');
      await pg.waitForFunction('window.TribeClient && TribeClient.connected() && TribeClient.state().me && window.TribeMessages && window.TribeID', null, { timeout: 40000 });
      return pg.evaluate('TribeID.ready().then(d => d && d.id)');
    };

    // 1. made with no account, remembered, survives a reload
    const id1 = await boot(); assert.match(id1, /^tc:z/, 'an ID is made on the first visit');
    const acc = JSON.parse(await pg.evaluate("localStorage.getItem('tribecode.accounts.v1')") || '{}');
    assert.ok((acc.accounts || []).every(a => a.kind !== 'server'), 'only this device\'s tribe key, no account: ' + JSON.stringify((acc.accounts || []).map(a => a.kind)));
    const rem = await pg.evaluate("JSON.parse(localStorage.getItem('tribecode.tribeid.v1'))");
    assert.equal(rem.id, id1); assert.ok(!('d' in rem) && !JSON.stringify(rem).includes('"d"'), 'only public facts are remembered: ' + JSON.stringify(rem));
    assert.equal(await boot(), id1, 'the same ID after a reload');
    const mid = await pg.evaluate('TribeClient.state().me.id'), tok = await pg.evaluate('TribeStore.get().server.token');
    const linked = async () => (await (await fetch(B + '/api/identity', { headers: { Authorization: 'Bearer ' + tok } })).json()).ids[mid];
    await pg.waitForFunction(`TribeID.idOf(${JSON.stringify(mid)}) === ${JSON.stringify(id1)}`, null, { timeout: 15000 });
    ok('a Tribe ID with no account, remembered, the same after a reload');

    // 2. the backup sheet and the downloaded file
    await pg.evaluate("TribeMessages.open({ tab: 'friends' })"); await pg.waitForSelector('#mw-id [data-mw="idbackup"]');
    assert.match(await pg.textContent('#mw-id'), /No account needed/);
    assert.ok(await pg.$('#mw-id [data-mw="idrestore"]'), 'Restore is offered');
    await pg.click('#mw-id [data-mw="idbackup"]'); await pg.waitForSelector('#mw-bp1');
    await pg.fill('#mw-bp1', 'short'); await pg.fill('#mw-bp2', 'short'); await pg.click('[data-mw="idbackupgo"]');
    assert.match(await pg.textContent('#mw-err'), /8 or more/);
    await pg.fill('#mw-bp1', 'campfire-lantern-9'); await pg.fill('#mw-bp2', 'campfire-lantern-0'); await pg.click('[data-mw="idbackupgo"]');
    assert.match(await pg.textContent('#mw-err'), /different/);
    await pg.fill('#mw-bp2', 'campfire-lantern-9');
    const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 30000 }), pg.click('[data-mw="idbackupgo"]')]);
    assert.match(dl.suggestedFilename(), /^tribe-id-.+\.tribeid\.json$/);
    const file = fs.readFileSync(await dl.path(), 'utf8'), j = JSON.parse(file);
    assert.equal(j.kind, 'tribecode-id-backup'); assert.equal(j.id, id1); assert.ok(j.kdf.iter >= 600000 && j.iv && j.ct);
    assert.deepEqual(Object.keys(j).sort(), ['ct', 'id', 'iv', 'kdf', 'kind', 'made', 'v'], 'nothing readable but the public ID');
    await pg.waitForSelector('#mw-kept'); assert.match(await pg.textContent('#mw-kept'), /Backup saved/);
    ok('Save a backup: passphrase checks, a locked .tribeid.json download, "Backup saved"');

    // 3. none of it went to the tribe
    assert.ok(!bodies.some(x => x.includes('campfire-lantern') || x.includes(j.ct.slice(0, 24))), 'the passphrase and the file never left the browser');
    ok('the backup and the passphrase never reached the tribe');

    // 4. a cleared browser: new ID, the earlier one is noticed
    await pg.evaluate("TribeMessages.close && TribeMessages.close()");
    await pg.evaluate("new Promise(r => { const q = indexedDB.deleteDatabase('tribecode-id'); q.onsuccess = q.onerror = q.onblocked = () => r(); })");
    const id2 = await boot(); assert.ok(id2 && id2 !== id1, 'a new ID is made');
    assert.equal(await pg.evaluate('TribeID.lost()'), id1, 'the earlier ID is remembered as lost');
    await pg.evaluate("TribeMessages.open({ tab: 'friends' })"); await pg.waitForSelector('.mw-lost [data-mw="idrestore"]');
    assert.match(await pg.textContent('.mw-lost'), /no longer has the key/);
    ok('a cleared browser makes a new ID and offers to restore the earlier one');

    // 5. restore
    await pg.click('.mw-lost [data-mw="idrestore"]'); await pg.waitForSelector('#mw-rt');
    await pg.setInputFiles('#mw-rf', { name: 'b.tribeid.json', mimeType: 'application/json', buffer: Buffer.from(file) });
    await pg.waitForFunction("document.querySelector('#mw-rt').value.includes('tribecode-id-backup')");
    await pg.fill('#mw-rp', 'not-the-passphrase'); await pg.click('[data-mw="idrestorego"]');
    await pg.waitForFunction("/doesn't open/.test(document.querySelector('#mw-err').textContent)", null, { timeout: 30000 });
    await pg.fill('#mw-rp', 'campfire-lantern-9'); await pg.click('[data-mw="idrestorego"]');
    await pg.waitForFunction(`TribeID.id() === ${JSON.stringify(id1)}`, null, { timeout: 30000 });
    await pg.waitForFunction("!document.querySelector('.mw-lost')", null, { timeout: 5000 });
    assert.equal(await pg.evaluate('TribeID.lost()'), '');
    for (let i = 0; i < 40 && (await linked()) !== id1; i++) await sleep(250);
    assert.equal(await linked(), id1, 'the tribe links the restored ID to the same member');
    assert.equal(await boot(), id1, 'the restored ID stays after a reload');
    ok('Restore: a wrong passphrase says so, the right one brings the same ID back and the tribe sees it');

    // 6. tampered and foreign files
    const bad = await pg.evaluate(`(async () => { const f = JSON.parse(${JSON.stringify(file)}); const out = [];
      for (const t of [JSON.stringify({ ...f, ct: f.ct.slice(0, -6) + 'AAAA==' }), JSON.stringify({ ...f, id: 'tc:z' + 'A'.repeat(46) }), '{"kind":"other"}', 'not json']) {
        try { await TribeID.restore(t, 'campfire-lantern-9'); out.push('restored'); } catch (e) { out.push(e.message); } }
      return out; })()`);
    assert.deepEqual(bad.map(x => x === 'restored' ? x : 'refused'), ['refused', 'refused', 'refused', 'refused'], 'refused: ' + bad);
    assert.equal(await pg.evaluate('TribeID.id()'), id1, 'a refused file changes nothing');
    ok('tampered and foreign files are refused');

    assert.deepEqual(errs, [], 'no page errors');
    console.log('tribeid saved: all passed');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
