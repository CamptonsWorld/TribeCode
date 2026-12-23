// Play links that stay online, and "Remix this" for anyone (docs/PLAY-LINKS.md).
//
// shelf(): what this tribe has published, for the relay to keep, so /play/<slug>/ works with the tribe's computer off.
// extra(): the pages beside a published snapshot, /play/<slug>/__tribe/…: remix (a page that works for anyone),
//          files.json and raw/<path> (what a copy is made from; only while the maker allows remixing).
// bring(): makes a project in this tribe from another tribe's play link (a new tribe started from "Start my own copy").
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const MAX_FILES = 2000, MAX_TOTAL = 60 * 1024 * 1024;
const FROM = /^([a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?)\/([a-z0-9][a-z0-9-]{0,47})$/;   // <tribe>/<slug>
const ORDERS = /^(agents|claude|gemini)\.md$/i;   // a stranger's instructions for agents: never copied into a new tribe
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// A path from somebody else's list, or '' when it could leave the folder or should never be copied.
function safePath(p, skip) {
  if (typeof p !== 'string' || !p || p.length > 300 || /[\\:*?"<>|\u0000-\u001f]/.test(p)) return '';
  const parts = p.split('/');
  if (parts.some(s => !s || s.startsWith('.') || /[. ]$/.test(s) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s) || s === 'node_modules')) return '';
  const name = parts[parts.length - 1];
  return skip.test(name) || ORDERS.test(name) ? '' : p;
}

module.exports = function playShelf({ entries, dirOf, cardOf, typeOf, parts, nameOf, skip, relayAt = () => null }) {
  const cache = new Map();   // slug -> { key, files }
  const byHash = new Map();  // sha256 -> file on disk, for the relay's requests

  function filesOf(e) {
    const key = `${e.version}|${e.updated}`, had = cache.get(e.slug); if (had && had.key === key) return had.files;
    const root = dirOf(e.slug), out = [];
    const add = (abs, p) => { const buf = fs.readFileSync(abs), h = crypto.createHash('sha256').update(buf).digest('hex'); out.push({ p, h, s: buf.length, t: typeOf(p) }); byHash.set(h, abs); };
    (function walk(dir, rel) {
      for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = rel ? `${rel}/${f.name}` : f.name;
        if (f.isDirectory()) walk(path.join(dir, f.name), p); else if (f.isFile()) add(path.join(dir, f.name), p);
      }
    })(root, '');
    if (fs.existsSync(cardOf(e.slug))) add(cardOf(e.slug), '__tribe/card.png');
    cache.set(e.slug, { key, files: out });
    return out;
  }
  function shelf() {
    const list = [];
    for (const e of entries()) {
      try { const x = parts(e); list.push({ slug: e.slug, version: e.version, updated: e.updated, title: e.title, by: nameOf(e.by), remix: !!e.allowRemix, head: x.head, foot: x.foot, page: e.allowRemix ? page(e) : '', files: filesOf(e) }); } catch {}   // a missing folder: nothing to keep
    }
    return { v: 1, list };
  }
  const file = h => { const f = byHash.get(h); return f && fs.existsSync(f) ? f : null; };

  // ---------- "Remix this" ----------
  function page(e) {
    const at = relayAt(), by = nameOf(e.by);
    const start = at ? `<a class="go" href="https://start.${esc(at.root)}/?remix=${esc(at.name)}/${esc(e.slug)}">Start my own copy</a><p class="s">You get a free tribe in the cloud with this already in it. Nothing to install.</p>` : '';
    return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Remix ${esc(e.title)} · TribeCode</title>`
      + `<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#12151A;color:#F8FAFC;font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;padding:24px;box-sizing:border-box}main{width:100%;max-width:420px;box-sizing:border-box;background:#1B2028;border:1px solid #2A313C;border-radius:12px;padding:28px}h1{font-size:22px;margin:0 0 6px;overflow-wrap:anywhere}p{color:#94A3B8;margin:0 0 20px}.s{font-size:14px;margin:10px 0 22px}a{display:block;text-align:center;border-radius:8px;padding:12px;text-decoration:none;font-weight:600}.go{background:#F26B1D;color:#12151A}.in{border:1px solid #2A313C;color:#F8FAFC}.back{color:#94A3B8;font-weight:400;font-size:14px;margin-top:8px}</style>`
      + `<main><h1>Remix ${esc(e.title)}</h1><p>Made by ${esc(by)}. Your copy is yours to change, and theirs stays as it is.</p>${start}`
      + `<a class="in" href="/?remixPlay=${encodeURIComponent(e.slug)}">I’m already in this tribe</a><a class="back" href="/play/${encodeURIComponent(e.slug)}/">Back</a></main></html>`;
  }
  const list = e => ({ v: 1, title: e.title, by: nameOf(e.by), files: filesOf(e).filter(f => !f.p.startsWith('__tribe/')).map(f => ({ p: f.p, s: f.s })) });
  // The answer for /play/<slug>/__tribe/<rest>, or null when there is none.
  function extra(e, rest) {
    if (!e.allowRemix) return null;
    if (rest === 'remix') return { type: 'text/html; charset=utf-8', body: page(e) };
    if (rest === 'files.json') return { type: 'application/json; charset=utf-8', body: JSON.stringify(list(e)) };
    if (rest.startsWith('raw/')) { const f = filesOf(e).find(x => x.p === rest.slice(4)); return f ? { type: 'application/octet-stream', body: fs.readFileSync(path.join(dirOf(e.slug), ...f.p.split('/'))) } : null; }
    return null;
  }

  // ---------- a copy of somebody else's ----------
  // from: "<tribe>/<slug>"; root: the relay's domain; dev: a local relay for tests. -> { title, by, url, files: [[path, Buffer]] }
  async function fetchCopy(from, { root, dev = '' }) {
    const m = FROM.exec(String(from || '')); if (!m || !root) throw new Error('not a play link');
    const base = dev ? `${dev}/play/${m[2]}/__tribe/` : `https://${m[1]}.${root}/play/${m[2]}/__tribe/`;
    const get = async (p, max) => {
      const r = await fetch(base + p, { redirect: 'error', signal: AbortSignal.timeout(30_000), headers: dev ? { 'x-relay-tribe': m[1] } : {} });
      if (!r.ok) throw new Error(r.status === 404 ? 'it was taken down, or its maker turned remixing off' : 'its tribe did not answer');
      const bits = []; let n = 0;
      for await (const c of r.body) { n += c.length; if (n > max) throw new Error('it is too big to copy'); bits.push(c); }
      return Buffer.concat(bits);
    };
    let j; try { j = JSON.parse((await get('files.json', 2 << 20)).toString()); } catch (e) { throw e instanceof SyntaxError ? new Error('its tribe did not answer') : e; }
    const names = [...new Set((Array.isArray(j.files) ? j.files : []).map(f => safePath(f && f.p, skip)).filter(Boolean))];
    if (!names.length) throw new Error('there is nothing in it to copy');
    if (names.length > MAX_FILES) throw new Error('it is too big to copy');
    const files = []; let left = MAX_TOTAL, i = 0;
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (i < names.length) { const p = names[i++], b = await get('raw/' + p.split('/').map(encodeURIComponent).join('/'), left); left -= b.length; if (left < 0) throw new Error('it is too big to copy'); files.push([p, b]); }
    }));
    const line = (v, n) => String(v || '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069*_`[\]<>]/g, '').trim().slice(0, n);
    return { title: line(j.title, 60) || m[2], by: line(j.by, 32) || 'its maker', url: `https://${m[1]}.${root}/play/${m[2]}/`, files };
  }
  return { shelf, file, extra, fetchCopy };
};
module.exports.FROM = FROM;
module.exports.safePath = safePath;
