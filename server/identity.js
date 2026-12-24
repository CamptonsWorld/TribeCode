// Tribe ID (docs/DM-WINDOW-PLAN.md): each person's own cryptographic ID, made on their device.
//
//   Key      Ed25519, made by WebCrypto in the browser (app/ui/tribeid.js). The private half never comes here:
//            this file, the tribe folder, backups and copies only ever hold public IDs.
//   ID       "tc:" + the did:key multibase form: "tc:z" + base58btc(0xED 0x01 + 32-byte public key).
//            Swap "tc:" for "did:key:" and it is a standard did:key, so it can go online later (relays, directories)
//            without changing.
//   Link     POST /api/identity { id, at, sig }: the device signs "tribecode-id-v1|<member id>|<at>". Only a device
//            holding the private key can link an ID to a member. Kept in .tribe/identities.json.
//   Read     GET /api/identity -> { ids: { <member id>: <Tribe ID> } } for the people you can see
//            GET /api/identity/find?id=tc:z… -> { member: { id, name } } | 404
//   Signed   a direct message may carry sig { k, h, s }: s = Ed25519("tribecode-dm-v1|<channel>|<cid>|<h>"), h = sha256 of
//            what was sent (the ciphertext for a private message, else the text). cleanSig() keeps it only when it
//            verifies and k is the sender's linked ID. Unsigned messages work as before.
//   GitHub   optional, the person's choice (docs/TRIBE-ID-SAVED.md wave 3). The device signs
//            "tribecode-github-v1|<login, lower case>|<Tribe ID>|<at>" and the person posts that statement as a public gist.
//            POST /api/identity/github { login, gist, at, sig } keeps { login, gist, at, sig } beside the public ID once the
//            signature checks out against the member's linked ID. This computer never calls GitHub: whoever wants to be sure
//            opens the gist from their own browser (tribeid.js checkGithub). DELETE /api/identity/github unlinks it.
//            GET /api/identity also answers github: { <member id>: { login, gist, at, sig } }.
'use strict';
const crypto = require('node:crypto');

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58decode(s) {
  let n = 0n;
  for (const c of s) { const i = B58.indexOf(c); if (i < 0) return null; n = n * 58n + BigInt(i); }
  let hex = n.toString(16); if (hex.length % 2) hex = '0' + hex;
  let out = n === 0n ? Buffer.alloc(0) : Buffer.from(hex, 'hex');
  let zeros = 0; for (const c of s) { if (c === '1') zeros++; else break; }
  return Buffer.concat([Buffer.alloc(zeros), out]);
}
function b58encode(buf) {
  let n = BigInt('0x' + (Buffer.from(buf).toString('hex') || '0')), s = '';
  while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; }
  for (const b of buf) { if (b === 0) s = '1' + s; else break; }
  return s;
}
const ID_RE = /^tc:z[1-9A-HJ-NP-Za-km-z]{40,60}$/;
// "tc:z…" -> the raw 32-byte public key, or null
function keyOf(id) {
  if (typeof id !== 'string' || !ID_RE.test(id)) return null;
  const raw = b58decode(id.slice(4));
  return raw && raw.length === 34 && raw[0] === 0xed && raw[1] === 0x01 ? raw.subarray(2) : null;
}
const idOf = raw => 'tc:z' + b58encode(Buffer.concat([Buffer.from([0xed, 0x01]), Buffer.from(raw)]));
const pubObj = raw => crypto.createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: Buffer.from(raw).toString('base64url') }, format: 'jwk' });
function verify(id, text, sigB64) {
  try {
    const raw = keyOf(id); if (!raw || typeof sigB64 !== 'string' || sigB64.length > 120 || !/^[A-Za-z0-9+/_-]+={0,2}$/.test(sigB64)) return false;
    const sig = Buffer.from(sigB64.replace(/-/g, '+').replace(/_/g, '/'), 'base64'); if (sig.length !== 64) return false;
    return crypto.verify(null, Buffer.from(String(text), 'utf8'), pubObj(raw), sig);
  } catch { return false; }
}
const sha256 = s => crypto.createHash('sha256').update(String(s), 'utf8').digest('hex');
const proofText = (memberId, at) => `tribecode-id-v1|${memberId}|${at}`;
const dmText = (channel, cid, h) => `tribecode-dm-v1|${channel}|${cid}|${h}`;
const LOGIN_RE = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;   // GitHub's own username rule
const GIST_RE = /^https:\/\/gist\.github\.com\/[A-Za-z\d-]{1,39}\/[0-9a-f]{20,40}$/;
const ghText = (login, id, at) => `tribecode-github-v1|${String(login).toLowerCase()}|${id}|${at}`;

module.exports = function identity({ store, getMembers, canSee = () => true }) {
  const FILE = '.tribe/identities.json';
  const all = () => { const x = store.readJSON(FILE, {}); return x && typeof x === 'object' ? x : {}; };
  const member = mid => getMembers().find(m => m.id === mid && !m.removed);
  const of = mid => { const r = all()[mid]; return r && ID_RE.test(r.id) ? r.id : null; };

  function link(me, body) {
    const id = body && body.id, at = Number(body && body.at);
    if (!keyOf(id)) return { error: 'That is not a Tribe ID.' };
    if (!Number.isFinite(at) || Math.abs(Date.now() - at) > 10 * 60_000) return { error: 'The proof is too old. Try again.' };
    if (!verify(id, proofText(me.id, at), body.sig)) return { error: 'The proof did not match this ID.' };
    const a = all(), was = a[me.id];
    a[me.id] = { id, at: new Date().toISOString(), ...(was && was.id === id && was.github ? { github: was.github } : {}) };   // a GitHub link belongs to that ID only
    store.writeJSON(FILE, a);
    return { id };
  }
  const ghOf = mid => { const r = all()[mid]; return r && ID_RE.test(r.id) && r.github && LOGIN_RE.test(r.github.login) ? r.github : null; };
  function linkGithub(me, body) {
    const mine = of(me.id); if (!mine) return { error: 'Make your Tribe ID first.' };
    const login = String((body && body.login) || '').replace(/^@/, ''), gist = String((body && body.gist) || ''), at = String((body && body.at) || '');
    if (!LOGIN_RE.test(login)) return { error: 'That is not a GitHub username.' };
    if (!GIST_RE.test(gist) || gist.split('/')[3].toLowerCase() !== login.toLowerCase()) return { error: 'Use the link of the gist you made: https://gist.github.com/<you>/…' };
    if (!/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(at)) return { error: 'The statement has no date.' };
    if (!verify(mine, ghText(login, mine, at), body.sig)) return { error: 'The statement was not signed by your Tribe ID.' };
    const a = all(); a[me.id] = { ...a[me.id], github: { login, gist, at, sig: String(body.sig) } }; store.writeJSON(FILE, a);
    return { github: a[me.id].github };
  }
  function find(me, id) {
    if (!keyOf(id)) return null;
    const a = all();
    const hit = Object.keys(a).filter(mid => a[mid] && a[mid].id === id).map(member).filter(m => m && m.role !== 'agent' && canSee(me, m))
      .sort((x, y) => String((a[y.id] || {}).at).localeCompare(String((a[x.id] || {}).at)))[0];
    return hit ? { id: hit.id, name: hit.name } : null;
  }
  // a direct message's signature: kept only when it is really the sender's ID and it verifies
  function cleanSig(channel, me, body, payload) {
    const sg = body && body.sig, cid = body && body.cid;
    if (!sg || typeof sg !== 'object' || typeof cid !== 'string' || !cid) return null;
    const mine = of(me.id); if (!mine || sg.k !== mine) return null;
    const h = sha256(payload); if (sg.h !== h) return null;
    return verify(mine, dmText(channel, cid, h), sg.s) ? { k: mine, h, s: String(sg.s) } : null;
  }
  async function route(req, res, { m, me, b, url, readBody, send, fail }) {
    if (m === 'GET' && !b) {
      const a = all(), ids = {}, github = {};
      for (const x of getMembers()) if (!x.removed && a[x.id] && ID_RE.test(a[x.id].id) && (x.id === me.id || canSee(me, x))) { ids[x.id] = a[x.id].id; const g = ghOf(x.id); if (g) github[x.id] = g; }
      return send(res, 200, { ids, github });
    }
    if (b === 'github' && (m === 'POST' || m === 'DELETE')) {
      if (me.role === 'agent' || me.role === 'spectator') return fail(res, 403, 'People have Tribe IDs.');
      if (m === 'DELETE') { const a = all(); if (a[me.id]) { delete a[me.id].github; store.writeJSON(FILE, a); } return send(res, 200, { ok: true }); }
      const r = linkGithub(me, await readBody(req)); return r.error ? fail(res, 400, r.error) : send(res, 200, r);
    }
    if (m === 'GET' && b === 'find') { const hit = find(me, String(url.searchParams.get('id') || '').slice(0, 80)); return hit ? send(res, 200, { member: hit }) : fail(res, 404, 'Nobody in this tribe has that ID yet.'); }
    if (m === 'POST' && !b) {
      if (me.role === 'agent' || me.role === 'spectator') return fail(res, 403, 'People have Tribe IDs.');
      const r = link(me, await readBody(req)); return r.error ? fail(res, 400, r.error) : send(res, 200, r);
    }
    return fail(res, 405, 'method not allowed');
  }
  return { route, of, find, cleanSig, link, linkGithub, ghOf };
};
Object.assign(module.exports, { keyOf, idOf, verify, sha256, proofText, dmText, ghText, b58encode, b58decode, ID_RE, LOGIN_RE, GIST_RE });
