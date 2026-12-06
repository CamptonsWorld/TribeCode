// Tribe ID (docs/DM-WINDOW-PLAN.md): your own cryptographic ID, made and kept on this device.
//
//   Key       an Ed25519 pair made by WebCrypto, kept in this browser's IndexedDB ("tribecode-id"). The private half is
//             never sent anywhere: not to the tribe's computer, not into a copy, an export or a link.
//   ID        "tc:z" + base58btc(0xED 0x01 + public key): the did:key form with a "tc:" prefix (server/identity.js).
//   Publish   the device proves it holds the key (a signature over "tribecode-id-v1|<member id>|<time>") and the tribe
//             links the public ID to you, so friends can add you by ID and check your messages.
//   Signing   every direct message you send carries sig { k, h, s } (signBody). verify(m, ch) checks one you received:
//             true (signed by the sender's ID), false (signed, but it does not check out), null (not signed).
//   Contacts  IDs you saved that are not in this tribe: kept on this device only, for when IDs can be reached online.
//
// A browser without WebCrypto Ed25519, or a page on a plain http:// address, cannot make an ID. Everything else works.
//   window.TribeID = { supported, ready, id, short, publish, ids, idOf, refresh, signBody, verify, add, contacts, forget, on }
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
      mine = { id: rec.id, priv: rec.priv };
      return mine;
    })().catch(() => { failed = true; return null; }).finally(() => { making = null; emit(); });
    return making;
  }
  const sign = async text => { const d = await ready(); return d ? b64(await subtle.sign({ name: 'Ed25519' }, d.priv, TE.encode(text))) : null; };

  // ---------- the tribe's public IDs ----------
  let ids = {}, published = '';
  async function refresh() {
    if (!C() || !C().connected()) return ids;
    try { ids = (await C().api('/identity')).ids || {}; emit(); } catch {}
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
    signBody, verify, add, contacts, forget, on: f => { subs.add(f); return () => subs.delete(f); } };
})();
