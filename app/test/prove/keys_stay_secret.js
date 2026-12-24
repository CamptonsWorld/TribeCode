// PROMISE: Your key stays yours. It is never written to a log, never kept in readable form, and never needed in an address.
// A tribe is made and used. The key the server handed out is then searched for in everything the server printed and in
// every file it wrote: it must appear nowhere (the server keeps only a one-way fingerprint of it). The key works from a
// request header, and a wrong key is refused.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { startServer, walk } = require('./lib.js');

(async () => {
  const s = await startServer();
  try {
    const boot = await s.api()('/bootstrap', 'POST', { name: 'Prover' });
    const key = boot.token; assert.ok(key && key.length >= 24, 'a long random key');
    const api = s.api(key);
    await api('/chat/general', 'POST', { text: 'hello' });
    const inv = await api('/invites', 'POST', {});
    const friend = await s.api()('/join', 'POST', { code: inv.code || (inv.invite && inv.invite.code), name: 'Friend' });
    assert.ok(friend.token, 'a friend joins with the invite'); assert.notEqual(friend.token, key);
    for (const k of [key, friend.token]) {
      assert.ok(!s.output().includes(k), 'the key is not in anything the server printed');
      for (const f of walk(s.tribe).concat(walk(s.home).map(x => path.join('..', 'home', x)))) {
        assert.ok(!fs.readFileSync(path.join(s.tribe, f), 'utf8').includes(k), 'the key is not readable in ' + f);
      }
    }
    const members = fs.readFileSync(path.join(s.tribe, '.tribe', 'members.json'), 'utf8');
    assert.ok(members.includes(crypto.createHash('sha256').update(key).digest('hex')), 'only a one-way fingerprint of the key is kept');
    assert.equal((await api('/me')).status, 200, 'the key works from a request header');
    assert.equal((await s.api(key.slice(0, -1) + (key.endsWith('a') ? 'b' : 'a'))('/me')).status, 401, 'a wrong key is refused');
    assert.equal((await s.api()('/me')).status, 401, 'no key is refused');
    assert.equal((await s.api(friend.token)('/members')).members.every(m => !('tokenHash' in m) && !('token' in m)), true, 'a friend never sees anyone\'s key or its fingerprint');
    console.log('ok: keys are in no log and no file, only a one-way fingerprint is kept, and a wrong key is refused');
  } finally { await s.stop(); }
})().catch(e => { console.error(e.message || e); process.exit(1); });
