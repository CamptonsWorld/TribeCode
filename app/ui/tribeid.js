// Tribe ID (docs/DM-WINDOW-PLAN.md): your own cryptographic ID, made and kept on this device.
//
//   Key       an Ed25519 pair made by WebCrypto, kept in this browser's IndexedDB ("tribecode-id"). The private half is
//             never readable to anyone else: not in the tribe's computer, a copy, an export or a log. It leaves this device
//             only when you move it: in a backup you lock, or sealed inside Sign in on another device (carry/take below).
//   ID        "tc:z" + base58btc(0xED 0x01 + public key): the did:key form with a "tc:" prefix (server/identity.js).
//   Publish   the device proves it holds the key (a signature over "tribecode-id-v1|<member id>|<time>") and the tribe
//             links the public ID to you, so friends can add you by ID and check your messages.
//   Signing   every direct message you send carries sig { k, h, s } (signBody). verify(m, ch) checks one you received:
//             true (signed by the sender's ID), false (signed, but it does not check out), null (not signed).
//   Contacts  IDs you saved that are not in this tribe: kept on this device only, for when IDs can be reached online.
//   Saved     no account needed (docs/TRIBE-ID-SAVED.md). The key stays in IndexedDB and this browser is asked to keep it
//             (navigator.storage.persist, so it is not cleared to free space). The public ID is also remembered in
//             localStorage ("tribecode.tribeid.v1", public only), so a lost key is noticed instead of silently replaced.
//   Backup    backup(passphrase) -> a small file locked with your passphrase (PBKDF2-SHA256 600k -> AES-GCM). It is
//             handed to you as a download and never sent anywhere. restore(text, passphrase) brings the same ID back
//             on this or another device. Not a cookie on purpose: a cookie goes to the server with every request.
//   Move      carry() -> { id, d, x } for devlink.js, which seals it with a secret only the QR picture holds. take(it) on the
//             new device keeps it. peek() -> the ID this browser already has, without making one.
//   GitHub    optional. githubStatement(login) signs "tribecode-github-v1|<login>|<ID>|<at>" into a short text the person
//             posts as a public gist; linkGithub(gistUrl) checks that gist from this browser and tells the tribe. Anyone
//             can checkGithub(memberId) from their own browser. GitHub is only called when the person clicks.
//
// A browser without WebCrypto Ed25519, or a page on a plain http:// address, cannot make an ID. Everything else works.
//   window.TribeID = { supported, ready, id, short, publish, ids, idOf, refresh, signBody, verify, add, contacts, forget, on,
//                      saved, lost, backup, restore, carry, take, peek, persist, githubStatement, linkGithub, unlinkGithub, githubOf, checkGithub }
(function () {
  'use strict';
  const C = () => window.TribeClient;
  const subtle = window.crypto && window.crypto.subtle;
  const supported = !!(subtle && window.indexedDB && window.TextEncoder);
  const TE = supported ? new TextEncoder() : null;
  const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const ID_RE = /^tc:z[1-9A-HJ-NP-Za-km-z]{40,60}$/;
  const b58 = bytes => { let n = 0n; for (const b of bytes) n = n * 256n + BigInt(b); let s = ''; while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; } for (const b of bytes) { if (b === 0) s = '1' + s; else break; } return s; };
  const unb58 = s => { let n = 0n; for (const c of s) { const i = B58.indexOf(c); if (i < 0) return null; n = n * 58n + BigInt(i); } const out = []; while (n > 0n) { out.unshift(Number(n % 256n)); n /= 256n; } for (const c of s) { if (c === '1') out.unshift(0); else break; } return new Uint8Array(out); };
  const keyOf = id => { if (typeof id !== 'string' || !ID_RE.test(id)) return null; const raw = unb58(id.slice(4)); return raw && raw.length === 34 && raw[0] === 0xed && raw[1] === 0x01 ? raw.slice(2) : null; };
  const b64 = buf => btoa(String.fromCharCode.apply(null, new Uint8Array(buf)));
  const unb64 = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const hex = buf => Array.from(new Uint8Array(buf), x => x.toString(16).padStart(2, '0')).join('');
  const sha256 = async s => hex(await subtle.digest('SHA-256', TE.encode(String(s))));
  const short = id => (ID_RE.test(String(id || '')) ? `${id.slice(0, 8)}…${id.slice(-4)}` : '');
  const clean = s => { const m = String(s || '').replace(/^did:key:/, 'tc:').match(/tc:z[1-9A-HJ-NP-Za-km-z]{40,60}/); return m ? m[0] : ''; };
  const st = () => (C() && C().state()) || {};
  const meId = () => (st().me || {}).id || '';
  const subs = new Set(), emit = () => subs.forEach(f => { try { f(); } catch {} });

  // ---------- this device's key ----------
  function idb(mode, fn) {
    return new Promise((res, rej) => {
      const r = indexedDB.open('tribecode-id', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('keys');
      r.onerror = () => rej(r.error);
      r.onsuccess = () => { const tx = r.result.transaction('keys', mode), q = fn(tx.objectStore('keys')); tx.oncomplete = () => res(q && q.result); tx.onerror = () => rej(tx.error); };
    });
  }
  let mine = null, making = null, failed = false;
  function ready() {
    if (!supported) return Promise.resolve(null);
    if (mine) return Promise.resolve(mine);
    if (making) return making;
    if (window.__tribeSigningIn) return Promise.resolve(null);   // the other device's ID may be on its way (devlink.js): don't make one first
    making = (async () => {
      let rec = await idb('readonly', s => s.get('me')).catch(() => null);
      if (!rec || !rec.priv || !rec.id) {
        // extractable, so a later "move my ID to another device" can exist; it is still never sent anywhere by this app
        const kp = await subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
        const raw = new Uint8Array(await subtle.exportKey('raw', kp.publicKey));
        const full = new Uint8Array(34); full[0] = 0xed; full[1] = 0x01; full.set(raw, 2);
        rec = { id: 'tc:z' + b58(full), priv: kp.privateKey, at: Date.now() };
        await idb('readwrite', s => s.put(rec, 'me'));
      }
      const was = remembered();
      if (was.id && was.id !== rec.id) remember({ lost: was.id, previous: [was.id, ...(was.previous || [])].slice(0, 5), backedUp: null });   // the key that ID needed is gone from this browser
      remember({ id: rec.id, at: was.id === rec.id ? was.at : new Date().toISOString() });
      mine = { id: rec.id, priv: rec.priv };
      persist();
      return mine;
    })().catch(() => { failed = true; return null; }).finally(() => { making = null; emit(); });
    return making;
  }
  // ---------- kept on this device, no account needed ----------
  const SAVED = 'tribecode.tribeid.v1';   // public facts only: { id, at, backedUp, lost, previous, persisted }
  function remembered() { try { const r = JSON.parse(localStorage.getItem(SAVED) || '{}'); return r && typeof r === 'object' ? r : {}; } catch { return {}; } }
  function remember(patch) { const r = { ...remembered(), ...patch }; for (const k of Object.keys(r)) if (r[k] == null) delete r[k]; try { localStorage.setItem(SAVED, JSON.stringify(r)); } catch {} return r; }
  let asked = null;
  function persist() {   // ask once per page; the answer is remembered so the card can say whether it is kept
    if (asked) return asked;
    const sm = navigator.storage;
    asked = !sm || !sm.persist ? Promise.resolve(false)
      : (sm.persisted ? sm.persisted() : Promise.resolve(false)).then(on => on || sm.persist()).then(on => { remember({ persisted: !!on }); emit(); return !!on; }).catch(() => false);
    return asked;
  }

  // ---------- backup and restore: a passphrase-locked file you keep ----------
  const KIND = 'tribecode-id-backup', ITER = 600000;
  const bytesB64 = u8 => b64(u8), u8 = n => crypto.getRandomValues(new Uint8Array(n));
  async function lockKey(pass, salt, iter) {
    const base = await subtle.importKey('raw', TE.encode(String(pass).normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  const passOk = p => typeof p === 'string' && p.length >= 8;
  // backup(passphrase) -> { text, name } (the file's text and a suggested file name). Throws 'short' or 'no-id'.
  async function backup(pass) {
    if (!passOk(pass)) throw new Error('short');
    const d = await ready(); if (!d) throw new Error('no-id');
    const jwk = await subtle.exportKey('jwk', d.priv);
    const salt = u8(16), iv = u8(12), key = await lockKey(pass, salt, ITER);
    const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, key, TE.encode(JSON.stringify({ id: d.id, d: jwk.d, x: jwk.x })));
    const text = JSON.stringify({ kind: KIND, v: 1, id: d.id, made: new Date().toISOString(), kdf: { name: 'PBKDF2-SHA256', iter: ITER, salt: bytesB64(salt) }, iv: bytesB64(iv), ct: b64(ct) }, null, 2);
    remember({ backedUp: new Date().toISOString() }); emit();
    return { text, name: `tribe-id-${d.id.slice(4, 12)}.tribeid.json` };
  }
  const idFromX = x => { const raw = unb64(x); if (raw.length !== 32) return ''; const full = new Uint8Array(34); full[0] = 0xed; full[1] = 0x01; full.set(raw, 2); return 'tc:z' + b58(full); };
  // restore(text, passphrase) -> { id }. Throws 'bad-file' | 'wrong-pass' | 'unsupported'. The restored ID replaces this device's.
  async function restore(text, pass) {
    if (!supported) throw new Error('unsupported');
    let f; try { f = JSON.parse(String(text || '').trim()); } catch { throw new Error('bad-file'); }
    if (!f || f.kind !== KIND || f.v !== 1 || !f.kdf || !ID_RE.test(String(f.id || ''))) throw new Error('bad-file');
    const iter = Number(f.kdf.iter); if (!(iter >= 100000 && iter <= 5000000)) throw new Error('bad-file');
    let inner;
    try {
      const key = await lockKey(String(pass || ''), unb64(f.kdf.salt), iter);
      inner = JSON.parse(new TextDecoder().decode(await subtle.decrypt({ name: 'AES-GCM', iv: unb64(f.iv) }, key, unb64(f.ct))));
    } catch { throw new Error('wrong-pass'); }
    if (!inner || inner.id !== f.id) throw new Error('bad-file');
    return adopt(inner, true);
  }
  // Keep this key as this device's own ID, after checking that it is really the key of that ID.
  async function adopt(inner, backedUp) {
    if (!inner || !ID_RE.test(String(inner.id || '')) || typeof inner.d !== 'string' || typeof inner.x !== 'string' || idFromX(inner.x) !== inner.id) throw new Error('bad-file');
    const priv = await subtle.importKey('jwk', { kty: 'OKP', crv: 'Ed25519', d: inner.d, x: inner.x, ext: true }, { name: 'Ed25519' }, true, ['sign']);
    const test = TE.encode('tribecode-id-restore'), pubKey = await subtle.importKey('raw', unb64(inner.x), { name: 'Ed25519' }, false, ['verify']);
    if (!(await subtle.verify({ name: 'Ed25519' }, pubKey, await subtle.sign({ name: 'Ed25519' }, priv, test), test))) throw new Error('bad-file');
    while (making) await making.catch(() => null);
    let old = '';
    making = (async () => {   // ready() waits for this one instead of making its own
      old = await peek();
      await idb('readwrite', s => s.put({ id: inner.id, priv, at: Date.now() }, 'me'));
      return (mine = { id: inner.id, priv });
    })().finally(() => { making = null; });
    await making; failed = false; published = '';
    const was = remembered(), prev = [old, ...(was.previous || [])].filter(x => x && x !== inner.id);
    remember({ id: inner.id, at: new Date().toISOString(), backedUp: was.backedUp && old === inner.id ? was.backedUp : backedUp ? new Date().toISOString() : null, lost: null, previous: prev.slice(0, 5) });
    persist(); emit();
    publish().then(refresh);
    return { id: inner.id };
  }
  // ---------- moving to another device (devlink.js seals it; docs/TRIBE-ID-SAVED.md) ----------
  async function carry() {
    const d = await ready(); if (!d) return null;
    const jwk = await subtle.exportKey('jwk', d.priv); return { id: d.id, d: jwk.d, x: jwk.x };
  }
  const peek = async () => { if (mine) return mine.id; if (!supported) return ''; const r = await idb('readonly', s => s.get('me')).catch(() => null); return (r && r.priv && r.id) || ''; };
  async function take(it) { if (!supported) throw new Error('unsupported'); return adopt(it, false); }
  // saved() -> what this device keeps, for the Friends card: { id, persisted, backedUp, lost }
  const saved = () => { const r = remembered(); return { id: r.id || '', persisted: !!r.persisted, backedUp: r.backedUp || '', lost: r.lost && r.lost !== (mine && mine.id) ? r.lost : '' }; };

  // ---------- GitHub, linked by a signed public gist (docs/TRIBE-ID-SAVED.md wave 3) ----------
  const LOGIN_RE = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
  const GH_API = () => String(window.TRIBE_GITHUB_API || 'https://api.github.com').replace(/\/+$/, '');
  const ghText = (login, id, at) => `tribecode-github-v1|${String(login).toLowerCase()}|${id}|${at}`;
  // githubStatement(login) -> { text, login, at, sig }: what goes in the public gist
  async function githubStatement(login) {
    login = String(login || '').trim().replace(/^@/, ''); if (!LOGIN_RE.test(login)) throw new Error('login');
    const d = await ready(); if (!d) throw new Error('no-id');
    const at = new Date().toISOString(), sig = await sign(ghText(login, d.id, at));
    const text = `I link my GitHub account to my TribeCode Tribe ID.\n\nGitHub: @${login}\nTribe ID: ${d.id}\nDate: ${at}\nSignature: ${sig}\n\nAnyone can check this in TribeCode (Messages, Friends). The signature is made by the Tribe ID's key, which only its owner has.\n`;
    return { text, login, at, sig };
  }
  // parse a statement back: { login, id, at, sig } or null
  const parseStatement = t => { const g = k => ((String(t || '').match(new RegExp('^' + k + ': *(\\S+)\\s*$', 'm')) || [])[1] || ''); const r = { login: g('GitHub').replace(/^@/, ''), id: g('Tribe ID'), at: g('Date'), sig: g('Signature') }; return LOGIN_RE.test(r.login) && ID_RE.test(r.id) && r.at && r.sig ? r : null; };
  const gistIdOf = u => (String(u || '').trim().match(/^(?:https:\/\/gist\.github\.com\/(?:[A-Za-z\d-]+\/)?)?([0-9a-f]{20,40})\/?$/) || [])[1] || '';
  async function verifyWith(id, text, sigB64) {
    try { const raw = keyOf(id); if (!raw) return false; const k = await subtle.importKey('raw', raw, { name: 'Ed25519' }, false, ['verify']); return await subtle.verify({ name: 'Ed25519' }, k, unb64(sigB64), TE.encode(text)); } catch { return false; }
  }
  // readGist(urlOrId, expect { id, login? }) -> { ok, login, gist, at, sig } | { ok: false, why: 'link' | 'missing' | 'owner' | 'statement' | 'signature' | 'network' }
  async function readGist(u, expect) {
    const gid = gistIdOf(u); if (!gid) return { ok: false, why: 'link' };
    let j; try { const r = await fetch(`${GH_API()}/gists/${gid}`, { headers: { Accept: 'application/vnd.github+json' }, credentials: 'omit', referrerPolicy: 'no-referrer' }); if (r.status === 404) return { ok: false, why: 'missing' }; if (!r.ok) return { ok: false, why: 'network' }; j = await r.json(); } catch { return { ok: false, why: 'network' }; }
    const owner = String((j.owner && j.owner.login) || '');
    const st = Object.values(j.files || {}).map(f => parseStatement(f && f.content)).find(x => x && x.id === expect.id);
    if (!st) return { ok: false, why: 'statement' };
    if (!owner || owner.toLowerCase() !== st.login.toLowerCase() || (expect.login && owner.toLowerCase() !== expect.login.toLowerCase())) return { ok: false, why: 'owner' };
    if (expect.sig && expect.sig !== st.sig) return { ok: false, why: 'statement' };
    if (!(await verifyWith(st.id, ghText(st.login, st.id, st.at), st.sig))) return { ok: false, why: 'signature' };
    return { ok: true, login: owner, gist: `https://gist.github.com/${owner}/${gid}`, at: st.at, sig: st.sig };
  }
  // linkGithub(gistUrl) -> { login, gist } after checking the gist from this browser. Throws with a why.
  async function linkGithub(u) {
    const d = await ready(); if (!d) throw new Error('no-id');
    if (!published) await publish();
    const r = await readGist(u, { id: d.id }); if (!r.ok) throw new Error(r.why);
    const out = await C().api('/identity/github', { method: 'POST', body: { login: r.login, gist: r.gist, at: r.at, sig: r.sig } });
    gh[meId()] = out.github; emit(); return out.github;
  }
  async function unlinkGithub() { await C().api('/identity/github', { method: 'DELETE' }); delete gh[meId()]; emit(); }
  const githubOf = mid => gh[mid] || null;
  // checkGithub(memberId) -> readGist result: the gist still exists, is theirs and holds their ID's signature
  const ghChecked = new Map();
  async function checkGithub(mid) {
    const g = gh[mid], id = ids[mid]; if (!g || !id) return { ok: false, why: 'missing' };
    const key = g.gist + '|' + id; if (ghChecked.has(key)) return ghChecked.get(key);
    const r = await readGist(g.gist, { id, login: g.login, sig: g.sig }); if (r.why !== 'network') ghChecked.set(key, r); return r;
  }

  const sign = async text => { const d = await ready(); return d ? b64(await subtle.sign({ name: 'Ed25519' }, d.priv, TE.encode(text))) : null; };

  // ---------- the tribe's public IDs ----------
  let ids = {}, gh = {}, published = '';
  async function refresh() {
    if (!C() || !C().connected()) return ids;
    try { const r = await C().api('/identity'); ids = r.ids || {}; gh = r.github || {}; emit(); } catch {}
    return ids;
  }
  async function publish() {
    const d = await ready(); if (!d || !C() || !C().connected() || !meId()) return false;
    const slot = C().base() + '|' + meId() + '|' + d.id; if (published === slot) return true;
    const role = (st().me || {}).role; if (role === 'agent' || role === 'spectator') return false;
    try {
      const at = Date.now(), sig = await sign(`tribecode-id-v1|${meId()}|${at}`);
      await C().api('/identity', { method: 'POST', body: { id: d.id, at, sig } });
      published = slot; ids[meId()] = d.id; emit(); return true;
    } catch { return false; }
  }

  // ---------- signing and checking direct messages ----------
  // signBody(ch, body) -> body with sig. body.cid is required; an unsigned body comes back when this device has no ID.
  async function signBody(ch, body) {
    try {
      if (!supported || !body || !body.cid || !String(ch).startsWith('dm-')) return body;
      const d = await ready(); if (!d) return body;
      if (!published) await publish();
      const h = await sha256(body.enc ? body.enc.ct : String(body.text || '').trim());
      return { ...body, sig: { k: d.id, h, s: await sign(`tribecode-dm-v1|${ch}|${body.cid}|${h}`) } };
    } catch { return body; }
  }
  const checked = new Map();
  async function verify(m, ch) {
    if (!m || !m.sig || !m.cid) return null;
    if (checked.has(m.id)) return checked.get(m.id);
    let ok = false;
    try {
      const raw = keyOf(m.sig.k), known = ids[m.by];
      if (supported && raw && (!known || known === m.sig.k)) {
        const h = await sha256(m.enc ? m.enc.ct : String(m.text || ''));
        if (h === m.sig.h) {
          const key = await subtle.importKey('raw', raw, { name: 'Ed25519' }, false, ['verify']);
          ok = await subtle.verify({ name: 'Ed25519' }, key, unb64(m.sig.s), TE.encode(`tribecode-dm-v1|${ch}|${m.cid}|${h}`));
        }
      }
    } catch { ok = false; }
    checked.set(m.id, ok); return ok;
  }

  // ---------- saved IDs (this device only) ----------
  const LS = 'tribecode.contacts.v1';
  const contacts = () => { try { const l = JSON.parse(localStorage.getItem(LS) || '[]'); return Array.isArray(l) ? l.filter(x => x && ID_RE.test(x.id)) : []; } catch { return []; } };
  const saveContacts = l => { try { localStorage.setItem(LS, JSON.stringify(l.slice(0, 200))); } catch {} emit(); };
  const forget = id => saveContacts(contacts().filter(x => x.id !== id));
  // add(text, name?) -> { s: 'bad' | 'self' | 'friend' | 'saved', id, member? }
  async function add(text, name) {
    const id = clean(text); if (!id || !keyOf(id)) return { s: 'bad' };
    if (mine && id === mine.id) return { s: 'self', id };
    if (C() && C().connected()) {
      try {
        const { member } = await C().api('/identity/find?id=' + encodeURIComponent(id));
        if (member && member.id !== meId()) { await C().api('/friends', { method: 'PUT', body: { id: member.id, on: true } }); forget(id); return { s: 'friend', id, member }; }
        if (member) return { s: 'self', id };
      } catch {}
    }
    const l = contacts().filter(x => x.id !== id); l.unshift({ id, name: String(name || '').slice(0, 40), at: Date.now() }); saveContacts(l);
    return { s: 'saved', id };
  }

  function boot() {
    if (!C()) return;
    const go = () => { publish().then(refresh); };
    C().on('status', s => { if (s && s.status === 'online') setTimeout(go, 400); });
    if (C().connected()) setTimeout(go, 400);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else setTimeout(boot, 0);

  window.TribeID = { supported, ready, id: () => (mine ? mine.id : ''), failed: () => failed || !supported, short, clean, keyOf, publish, refresh, ids: () => ids, idOf: mid => ids[mid] || '',
    signBody, verify, add, contacts, forget, on: f => { subs.add(f); return () => subs.delete(f); },
    saved, lost: () => saved().lost, backup, restore, carry, take, peek, persist, githubStatement, linkGithub, unlinkGithub, githubOf, checkGithub };
})();
