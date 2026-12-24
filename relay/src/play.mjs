// Play links that stay online (docs/PLAY-LINKS.md): the relay keeps what a tribe published and answers /play/<slug>/
// itself, so the link works with the tribe's computer off and a visit never wakes a cloud tribe.
//
// Files are in the TRIBES bucket as play/<tribe>/<sha256>; the list of what is published is in the tribe's Durable Object
// (play:<slug>). Only the tribe's own host, over its signed-in socket, can add, change or remove any of it. Pages go out
// under the same sandbox as from the tribe (server/publish.js), so published code can't read the tribe's storage or API.
// An object play/<tribe>/off in the bucket takes everything of that tribe down (put there by hand, for abuse).

const CSP = 'sandbox allow-scripts allow-forms allow-pointer-lock allow-popups allow-popups-to-escape-sandbox';
const PAGE_CSP = "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'";
const SLUG = /^[a-z0-9][a-z0-9-]{0,47}$/, HASH = /^[0-9a-f]{64}$/, TYPE = /^[a-z0-9.+-]+\/[a-z0-9.+-]+(; charset=utf-8)?$/i;
const MB = 1 << 20, MAX_FILE = 25 * MB, MAX_FILES = 2001, MAX_LIST = 1.5 * MB, MAX_SLUGS = 200, OFF_MS = 60_000;
const mb = (v, d) => (Number(v) > 0 ? Number(v) : d) * MB;
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

// One entry from the host, with only the fields we know, or null when anything about it is wrong.
function clean(e) {
  if (!e || !SLUG.test(e.slug) || !Array.isArray(e.files) || !e.files.length || e.files.length > MAX_FILES) return null;
  const files = [];
  for (const f of e.files) {
    if (!f || typeof f.p !== 'string' || !f.p || f.p.length > 1000 || !HASH.test(f.h) || !Number.isInteger(f.s) || f.s < 0 || f.s > MAX_FILE) return null;
    files.push({ p: f.p, h: f.h, s: f.s, t: TYPE.test(f.t) ? f.t : 'application/octet-stream' });
  }
  const out = { slug: e.slug, version: Math.floor(Number(e.version)) || 1, updated: str(e.updated, 40), title: str(e.title, 80), by: str(e.by, 80), remix: e.remix === true, head: str(e.head, 8000), foot: str(e.foot, 4000), page: str(e.page, 12_000), files };
  return JSON.stringify(out).length > MAX_LIST ? null : out;
}
const sizeOf = entries => { const seen = new Map(); for (const e of entries) for (const f of e.files) seen.set(f.h, f.s); let n = 0; for (const s of seen.values()) n += s; return n; };

export class Plays {
  constructor(state, env, send, changed = async () => {}) { this.changed = changed; this.state = state; this.env = env; this.send = send; this.kept = null; this.job = null; this.off = { at: 0, is: false }; this.turn = 0; this.asked = 0; this.loose = new Set(); this.newer = 0; }   // loose: stored files no list uses yet
  async all() { return this.kept || (this.kept = new Map([...(await this.state.storage.list({ prefix: 'play:' }))].map(([k, v]) => [k.slice(5), v]))); }
  async blocked(name) {
    if (Date.now() - this.off.at > OFF_MS) this.off = { at: Date.now(), is: !!(await this.env.TRIBES.head(`play/${name}/off`)) };
    return this.off.is;
  }
  // Asks the one counter for all tribes whether this tribe may keep this many bytes.
  async room(name, bytes) {
    const r = await this.env.TRIBE.get(this.env.TRIBE.idFromName('_play')).fetch(`https://play/room?name=${name}&bytes=${bytes}`, { headers: { 'x-relay-name': '_play' } });
    return r.ok;
  }

  // ---------- from the host ----------
  soon() { this.newer = Date.now() + 30_000; }   // something was just published or changed; its list follows
  async list(ws, name, raw) {
    if (!this.env.TRIBES || !Array.isArray(raw)) return;
    this.job = null; const turn = ++this.turn;   // a newer list replaces one still on its way
    const all = await this.all(), before = new Set([...[...all.values()].flatMap(e => e.files.map(f => f.h)), ...this.loose]);
    const blocked = raw.length ? await this.blocked(name) : false;
    let want = blocked ? [] : raw.slice(0, MAX_SLUGS).map(clean).filter(Boolean).sort((a, b) => (a.updated < b.updated ? 1 : -1));
    const cap = mb(this.env.PLAY_TRIBE_MB, 100), fit = []; for (const e of want) if (sizeOf([...fit, e]) <= cap) fit.push(e);   // the newest first
    want = fit;
    // gone from the list: gone from here at once
    const names = new Set(want.map(e => e.slug));
    for (const slug of [...all.keys()]) if (!names.has(slug)) { all.delete(slug); await this.state.storage.delete('play:' + slug); }
    if (want.length && !(await this.room(name, Math.max(sizeOf(want), sizeOf([...all.values()]))))) want = want.filter(e => all.has(e.slug) && JSON.stringify(all.get(e.slug)) === JSON.stringify(e));
    if (turn !== this.turn) return;
    const todo = want.filter(e => JSON.stringify(all.get(e.slug)) !== JSON.stringify(e));
    const need = new Map(); for (const e of todo) for (const f of e.files) if (!before.has(f.h)) need.set(f.h, f.s);
    const job = this.job = { ws, name, want, todo: new Set(todo.map(e => e.slug)), need: [...need], before, bad: new Set(), at: null };
    this.newer = 0;
    return this.next(job);
  }
  next(job) {
    const n = job.need.pop();
    if (!n) return this.done(job);
    job.at = { h: n[0], s: n[1], q: ++this.asked, parts: [], n: 0 };
    this.send(job.ws, { t: 'pget', h: n[0], q: job.at.q });
  }
  async file(ws, m) {
    const job = this.job, at = job && job.at; if (!at || job.ws !== ws || m.q !== at.q) return;
    if (m.b) { const b = Uint8Array.from(atob(m.b), c => c.charCodeAt(0)); at.n += b.length; if (at.n <= at.s) at.parts.push(b); return; }
    if (!m.end && !m.fail) return;
    job.at = null;
    let ok = !m.fail && at.n === at.s;
    if (ok) {
      const all = new Uint8Array(at.s); let i = 0; for (const p of at.parts) { all.set(p, i); i += p.length; }
      ok = hex(await crypto.subtle.digest('SHA-256', all)) === at.h;
      if (ok) { try { await this.env.TRIBES.put(`play/${job.name}/${at.h}`, all); this.loose.add(at.h); } catch { ok = false; } }
    }
    if (!ok) job.bad.add(at.h);
    if (this.job === job) return this.next(job);
    // a newer list came meanwhile: it asks for this file again if it needs it
  }
  async done(job) {
    const all = await this.all();
    for (const e of job.want) {
      if (!job.todo.has(e.slug) || e.files.some(f => job.bad.has(f.h))) continue;
      await this.state.storage.put('play:' + e.slug, e); all.set(e.slug, e);
    }
    if (this.job !== job) return;
    this.job = null;
    const used = new Set([...all.values()].flatMap(e => e.files.map(f => f.h)));
    const drop = [...new Set([...job.before, ...this.loose])].filter(h => !used.has(h)).map(h => `play/${job.name}/${h}`);
    this.loose.clear();
    for (let i = 0; i < drop.length; i += 1000) await this.env.TRIBES.delete(drop.slice(i, i + 1000));
    if (used.size || job.before.size) await this.room(job.name, sizeOf([...all.values()]));
    await this.changed(job.name).catch(() => {});
    if (!job.bad.size) this.send(job.ws, { t: 'kept', slugs: [...all.keys()] });   // with a file missing the host sends the list again later
  }

  // ---------- to a visitor ----------
  // The answer, or null when this isn't kept here (the tribe itself answers then). online: the tribe is connected.
  async serve(req, url, name, online) {
    const ask = /^\/_relay\/play\/([a-z0-9-]{1,48})$/.exec(url.pathname);
    const m = ask || /^\/play\/([a-z0-9][a-z0-9-]{0,47})(\/.*)?$/.exec(url.pathname);
    if (!m) return null;
    const e = this.env.TRIBES && (req.method === 'GET' || req.method === 'HEAD') ? (await this.all()).get(m[1]) : null;
    const up = !!e && !(await this.blocked(name));
    if (ask) return Response.json({ kept: up && !(this.job && this.job.todo.has(m[1])), version: up ? e.version : 0 }, { headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' } });
    if (!e || (online && (Date.now() < this.newer || (this.job && this.job.todo.has(e.slug))))) return null;   // a newer version is on its way: the tribe has it already
    const head = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': CSP };
    const none = () => new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not published</title><body style="font:16px system-ui;background:#12151A;color:#E6E9EE;display:grid;place-items:center;min-height:90vh;margin:0;padding:16px"><div style="max-width:420px"><h1 style="font-size:22px">Nothing here</h1><p style="color:#9AA4B2;line-height:1.6">This link was taken down, or never existed.</p></div>', { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...head } });
    if (!up) return none();
    if (!m[2]) return new Response(null, { status: 301, headers: { Location: `/play/${e.slug}/`, ...head } });
    let p; try { p = decodeURIComponent(m[2]).slice(1); } catch { return none(); }
    let raw = false;
    if (p.startsWith('__tribe/') && p !== '__tribe/card.png') {
      if (!e.remix) return none();
      if (p === '__tribe/remix') return new Response(e.page, { headers: { ...head, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'Content-Security-Policy': PAGE_CSP } });
      if (p === '__tribe/files.json') return Response.json({ v: 1, title: e.title, by: e.by, files: e.files.filter(f => !f.p.startsWith('__tribe/')).map(f => ({ p: f.p, s: f.s })) }, { headers: { ...head, 'Cache-Control': 'no-cache' } });
      if (!p.startsWith('__tribe/raw/')) return none();
      p = p.slice(12); raw = true; if (p.startsWith('__tribe/')) return none();
    }
    if (!raw && (!p || p.endsWith('/'))) p += 'index.html';
    const f = e.files.find(x => x.p === p);
    if (!f) return !raw && e.files.some(x => x.p.startsWith(p + '/')) ? new Response(null, { status: 301, headers: { Location: url.pathname + '/', ...head } }) : none();
    const key = `play/${name}/${f.h}`, page = !raw && /^text\/html/.test(f.t);
    const h = { ...head, 'Content-Type': raw ? 'application/octet-stream' : f.t, 'Cache-Control': page ? 'no-cache' : 'public, max-age=60' };
    if (page) {
      const o = await this.env.TRIBES.get(key); if (!o) return online ? null : none();
      let s = await o.text();   // the same additions as inject() in server/publish.js
      s = /<head[^>]*>/i.test(s) ? s.replace(/<head[^>]*>/i, x => x + e.head) : e.head + s;
      s = /<\/body>/i.test(s) ? s.replace(/<\/body>(?![\s\S]*<\/body>)/i, () => e.foot + '</body>') : s + e.foot;
      return new Response(s, { headers: h });
    }
    h.ETag = `"${f.h}"`; h['Accept-Ranges'] = 'bytes';
    if ((req.headers.get('if-none-match') || '').includes(h.ETag)) return new Response(null, { status: 304, headers: h });
    // iPhones play sound and video only from a server that answers Range
    const rg = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || ''); let from = 0, to = f.s - 1, part = false;
    if (rg && (rg[1] || rg[2]) && f.s) {
      if (rg[1]) { from = Number(rg[1]); if (rg[2]) to = Math.min(to, Number(rg[2])); } else from = Math.max(0, f.s - Number(rg[2]));
      if (from > to) return new Response(null, { status: 416, headers: { ...h, 'Content-Range': `bytes */${f.s}` } });
      part = true; h['Content-Range'] = `bytes ${from}-${to}/${f.s}`;
    }
    const o = await this.env.TRIBES.get(key, part ? { range: { offset: from, length: to - from + 1 } } : undefined);
    if (!o) return online ? null : none();
    return new Response(o.body, { status: part ? 206 : 200, headers: { ...h, 'Content-Length': String(to - from + 1) } });
  }
}

// The counter: how many bytes each tribe keeps, and all of them together, so play links never outgrow the bucket.
export async function playRoom(state, env, url) {
  const name = url.searchParams.get('name') || '', bytes = Math.max(0, Math.floor(Number(url.searchParams.get('bytes'))) || 0);
  if (!name) return new Response('name', { status: 400 });
  const had = (await state.storage.get('r:' + name)) || 0, total = ((await state.storage.get('total')) || 0) - had + bytes;
  if (bytes > had && total > mb(env.PLAY_TOTAL_MB, 5000)) return new Response('full', { status: 507 });
  if (bytes) await state.storage.put('r:' + name, bytes); else await state.storage.delete('r:' + name);
  await state.storage.put('total', Math.max(0, total));
  return new Response('ok');
}
