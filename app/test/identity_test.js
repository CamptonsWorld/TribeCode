// Tribe ID on the server (server/identity.js, docs/DM-WINDOW-PLAN.md): a person links a public Ed25519 ID to themselves
// with a signed proof; a forged proof, a stale proof and a malformed ID are refused; find-by-ID works; a direct message
// keeps its signature only when it is the sender's own ID and it verifies; nothing private is ever written to disk.
// Usage: node app/test/identity_test.js
'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const I = require(ROOT + '/server/identity.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function person() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const id = I.idOf(Buffer.from(publicKey.export({ format: 'jwk' }).x, 'base64url'));
  return { id, sign: t => crypto.sign(null, Buffer.from(t), privateKey).toString('base64'), secret: privateKey.export({ format: 'jwk' }).d };
}

(async () => {
  // pure: the ID is the did:key form with a tc: prefix
  const a = person(), b = person();
  assert.match(a.id, /^tc:z6Mk[1-9A-HJ-NP-Za-km-z]{44}$/, a.id);
  assert.equal(I.keyOf(a.id).length, 32);
  assert.equal(I.keyOf('tc:z6Mknope'), null); assert.equal(I.keyOf(a.id.slice(0, -1) + '0'), null);
  assert.ok(I.verify(a.id, 'hello', a.sign('hello'))); assert.ok(!I.verify(a.id, 'hello', b.sign('hello'))); assert.ok(!I.verify(a.id, 'hullo', a.sign('hello')));

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tribeid-'));
  const PORT = 8420 + Number(process.env.TRIBE_PORT_OFFSET || 0), B = `http://localhost:${PORT}`;
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'],
    { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_NO_GH: '1' }, stdio: 'ignore' });
  const api = tok => async (p, method = 'GET', body) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
    for (let i = 0; i < 160; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch {} await sleep(150); }
    const host = (await api()('/bootstrap', 'POST', { name: 'Camp' })).body;
    assert.ok(host.token, 'the host has a token: ' + JSON.stringify(host).slice(0, 200));
    const H = api(host.token);
    const inv = (await H('/invites', 'POST', { maxUses: 5 })).body.invite.code;
    const maya = (await api()('/join', 'POST', { code: inv, name: 'Maya' })).body, M = api(maya.token);
    const jo = (await api()('/join', 'POST', { code: inv, name: 'Jo' })).body, J = api(jo.token);
    assert.ok(maya.token && jo.token, JSON.stringify(maya).slice(0, 200));
    const hid = host.member.id, mid = maya.member.id;

    // link: a real proof is accepted; forged, stale and malformed ones are not
    let at = Date.now();
    assert.equal((await H('/identity', 'POST', { id: a.id, at, sig: a.sign(I.proofText(hid, at)) })).status, 200);
    assert.equal((await M('/identity', 'POST', { id: a.id, at, sig: a.sign(I.proofText(hid, at)) })).status, 400, "Camp's proof does not link Camp's ID to Maya");
    assert.equal((await M('/identity', 'POST', { id: b.id, at, sig: a.sign(I.proofText(mid, at)) })).status, 400, 'signed by another key');
    assert.equal((await M('/identity', 'POST', { id: b.id, at: at - 3600_000, sig: b.sign(I.proofText(mid, at - 3600_000)) })).status, 400, 'a stale proof');
    assert.equal((await M('/identity', 'POST', { id: 'tc:zzzz', at, sig: 'x' })).status, 400);
    assert.equal((await M('/identity', 'POST', { id: b.id, at, sig: b.sign(I.proofText(mid, at)) })).status, 200);

    // read and find
    const ids = (await J('/identity')).body.ids;
    assert.equal(ids[hid], a.id); assert.equal(ids[mid], b.id);
    assert.equal((await J('/identity/find?id=' + encodeURIComponent(b.id))).body.member.name, 'Maya');
    assert.equal((await J('/identity/find?id=' + encodeURIComponent(person().id))).status, 404);
    assert.equal((await api()('/identity')).status, 401, 'signed-in people only');

    // a signed direct message: kept when it is the sender's ID and verifies
    const ch = 'dm-' + [hid, mid].sort().join('-');
    const sigFor = (who, text, cid, chan = ch) => { const h = I.sha256(text); return { k: who.id, h, s: who.sign(I.dmText(chan, cid, h)) }; };
    let r = await M('/chat/' + ch, 'POST', { text: 'signed hello', cid: 'cid-0001-aaaa', sig: sigFor(b, 'signed hello', 'cid-0001-aaaa') });
    assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.message.sig.k, b.id, 'the signature is kept');
    r = await M('/chat/' + ch, 'POST', { text: 'plain hello', cid: 'cid-0002-aaaa' });
    assert.equal(r.status, 200); assert.equal(r.body.message.sig, undefined, 'an unsigned message still sends');
    r = await M('/chat/' + ch, 'POST', { text: 'not mine', cid: 'cid-0003-aaaa', sig: sigFor(a, 'not mine', 'cid-0003-aaaa') });
    assert.equal(r.body.message.sig, undefined, "someone else's ID is dropped");
    r = await M('/chat/' + ch, 'POST', { text: 'changed words', cid: 'cid-0004-aaaa', sig: sigFor(b, 'other words', 'cid-0004-aaaa') });
    assert.equal(r.body.message.sig, undefined, 'a signature over other words is dropped');
    r = await M('/chat/' + ch, 'POST', { text: 'replayed', cid: 'cid-0005-aaaa', sig: sigFor(b, 'replayed', 'cid-0005-aaaa', 'dm-x-y') });
    assert.equal(r.body.message.sig, undefined, 'a signature made for another chat is dropped');
    assert.equal((await J('/chat/' + ch)).status, 403, 'a third person cannot read it');

    // nothing private on disk: only public IDs
    const file = JSON.parse(fs.readFileSync(path.join(dir, 'tribe', '.tribe', 'identities.json'), 'utf8'));
    assert.deepEqual(Object.keys(file[hid]).sort(), ['at', 'id']);
    const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
    for (const f of walk(path.join(dir, 'tribe'))) { const t = fs.readFileSync(f); assert.ok(!t.includes(a.secret) && !t.includes(b.secret), 'no private key in ' + f); }
    console.log('identity_test: ok');
  } finally { srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
