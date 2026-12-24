// Calls that work anywhere (docs/TEST-LINK.md): the host saves a relay key (Cloudflare or Metered), the server trades it
// for short-lived relay passwords that /api/calls/ice hands out, the key itself never leaves the server, Test says plainly
// whether it works, and a wrong key or a dead relay leaves calls working as before.
// Usage: node app/test/calls_relay_test.js
'use strict';
const assert = require('node:assert/strict');
const http = require('node:http'); const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const KEY = 'abcdef0123456789abcdef0123456789', TOKEN = 'tok_' + 'x'.repeat(60), MKEY = 'metered_key_12345';
let cfCalls = 0, mCalls = 0;
const fake = http.createServer((req, res) => {
  let body = ''; req.on('data', c => (body += c)); req.on('end', () => {
    if (req.url === `/v1/turn/keys/${KEY}/credentials/generate-ice-servers` && req.method === 'POST') {
      cfCalls++;
      if (req.headers.authorization !== 'Bearer ' + TOKEN) { res.writeHead(401); return res.end('{}'); }
      assert.equal(JSON.parse(body).ttl, 86400);
      res.writeHead(201, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] }, { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'short-user', credential: 'short-pass' }] }));
    }
    if (req.url.startsWith('/api/v1/turn/credentials')) {
      mCalls++;
      if (!req.url.includes('apiKey=' + MKEY)) { res.writeHead(401); return res.end('{"error":"Invalid API Key"}'); }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify([{ urls: 'stun:a.relay.metered.ca:80' }, { urls: 'turn:a.relay.metered.ca:443', username: 'm-user', credential: 'm-pass' }]));
    }
    res.writeHead(404); res.end();
  });
});
(async () => {
  await new Promise(r => fake.listen(0, r)); const FB = `http://localhost:${fake.address().port}`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-')), PORT = 7760 + Math.floor(Math.random() * 30), B = `http://localhost:${PORT}`;
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_RELAY_CF_BASE: FB, TRIBE_RELAY_METERED_BASE: FB }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 160; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch {} await sleep(150); }
    const call = tok => async (p, method = 'GET', body) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: body ? JSON.stringify(body) : undefined }); const j = await r.json().catch(() => ({})); return { status: r.status, ...j }; };
    const boot = await (await fetch(B + '/api/bootstrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Camp' }) })).json();
    const host = call(boot.token);
    const inv = (await host('/invites', 'POST', {})).invite; const friend = call((await (await fetch(B + '/api/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: inv.code, name: 'Riley' }) })).json()).token);

    // no relay: calls behave as today
    let ice = await friend('/calls/ice'); assert.equal(ice.relay, false); assert.ok(!JSON.stringify(ice).includes('turn:'));
    assert.equal((await host('/calls/relay-test', 'POST', {})).ok, false);

    // bad input says what's wrong, in plain words
    const bad = await host('/calls/config', 'PUT', { relay: { provider: 'cloudflare', keyId: 'x', token: TOKEN } }); assert.equal(bad.status, 400); assert.match(bad.error, /Turn Token ID/);
    assert.equal((await friend('/calls/config', 'PUT', { relay: { provider: 'cloudflare', keyId: KEY, token: TOKEN } })).status, 403, 'only the host');

    // Cloudflare: save, Test, passwords flow to friends, the token never does
    const saved = await host('/calls/config', 'PUT', { relay: { provider: 'cloudflare', keyId: KEY, token: TOKEN } });
    assert.equal(saved.relay.on, true); assert.equal(saved.relay.secret, 'saved'); assert.ok(!JSON.stringify(saved).includes(TOKEN), 'the token is never sent back');
    const t = await host('/calls/relay-test', 'POST', {}); assert.equal(t.ok, true, JSON.stringify(t)); assert.equal(t.turn, 2, 'port 53 addresses are dropped');
    ice = await friend('/calls/ice'); assert.equal(ice.relay, true);
    const turn = ice.iceServers.find(s => s.credential); assert.equal(turn.username, 'short-user'); assert.ok(!turn.urls.some(u => /:53\b/.test(u)));
    assert.ok(!JSON.stringify(ice).includes(TOKEN) && !JSON.stringify(await friend('/calls/config')).includes(TOKEN), 'friends never see the key');
    const n = cfCalls; await friend('/calls/ice'); await friend('/calls/ice'); assert.equal(cfCalls, n, 'passwords are reused until they near their end');
    assert.equal((await friend('/calls/config')).relay.keyId, undefined, 'friends don\'t see the key id either');
    assert.ok(!fs.readFileSync(path.join(dir, 'tribe', '.tribe', 'calls.json'), 'utf8').includes('short-pass'), 'short-lived passwords are not written down');

    // Change keeps the saved token when only the id is retyped; a wrong token fails Test plainly and calls still work
    await host('/calls/config', 'PUT', { relay: { provider: 'cloudflare', keyId: KEY, token: 'wrong_token_123' } });
    const f = await host('/calls/relay-test', 'POST', {}); assert.equal(f.ok, false); assert.match(f.error, /didn't accept the key/);
    ice = await friend('/calls/ice'); assert.equal(ice.relay, false); assert.ok(ice.iceServers.length >= 1, 'falls back to direct calls');

    // Metered
    const ms = await host('/calls/config', 'PUT', { relay: { provider: 'metered', app: 'https://tribe.metered.live', apiKey: MKEY } }); assert.equal(ms.relay.app, 'tribe');
    assert.equal((await host('/calls/relay-test', 'POST', {})).ok, true);
    ice = await friend('/calls/ice'); assert.equal(ice.iceServers.find(s => s.credential).username, 'm-user');

    // off
    await host('/calls/config', 'PUT', { relay: { provider: 'none' } }); assert.equal((await friend('/calls/ice')).relay, false);
    console.log('calls_relay_test: passed');
  } finally { srv.kill(); fake.close(); }
})().catch(e => { console.error(e); process.exit(1); });
