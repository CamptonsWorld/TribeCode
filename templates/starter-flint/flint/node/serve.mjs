// Runs a game for you and your friends: the page, the room everyone plays in, and changes that show up while you play.
// It listens on this computer only unless you pass a host. Playing needs just the link; changing the game needs the key.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { accept } from './ws.mjs';
import { loadGame, listFiles } from './load.mjs';
import { makeRoom } from '../src/room.js';
import { applyEdit } from './edit.mjs';
import { undo, watchOutside } from './history.mjs';
import { savePin } from './pins.mjs';

export const ENGINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', css: 'text/css', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', md: 'text/plain' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const page = name => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(name)}</title>
</head>
<body>
<canvas aria-label="${esc(name)}"></canvas>
<script type="module" src="flint/src/boot.js"></script>
</body>
</html>
`;
export const readRules = (dir, files) => Object.fromEntries((files['game.json']?.rules || []).filter(f => fs.existsSync(path.join(dir, f))).map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8')]));

export async function serve({ dir, port = 0, host = '127.0.0.1', key = crypto.randomBytes(9).toString('base64url'), log = () => {} }) {
  let G = await loadGame(dir);
  if (!G.ok) throw Object.assign(new Error('The game has errors'), { problems: G.problems });
  const room = makeRoom(G.def, G.files, { seed: 1 + crypto.randomInt(1e9), src: readRules(dir, G.files), log });

  // ---- changes: files are read again, checked, and swapped in only when they hold together
  let stamp = snapshot(), queue = Promise.resolve();
  function snapshot() { return listFiles(dir).filter(f => /\.(json|js)$/.test(f)).map(f => { const s = fs.statSync(path.join(dir, f)); return `${f}:${s.mtimeMs}:${s.size}`; }).join('|'); }
  const reload = note => (queue = queue.then(async () => {
    const s = snapshot(); if (s === stamp) return G; stamp = s; watchOutside(dir);
    const next = await loadGame(dir), errors = next.problems.filter(p => p.level === 'error');
    if (!next.ok) { log(`Not used yet: ${errors[0].where} ${errors[0].msg}`); room.news(`The last change has a mistake, so the game goes on as it was: ${errors[0].where} ${errors[0].msg}`.slice(0, 200)); return next; }
    G = next; room.change(G.def, G.files, note, readRules(dir, G.files)); log(note || 'Changed in build mode'); return G;
  }).catch(e => { log(e.message); return G; }));
  watchOutside(dir);
  const watcher = setInterval(() => { try { if (snapshot() !== stamp) reload('The game was changed'); } catch {} }, 400);

  // ---- the page
  const body = req => new Promise((ok, no) => { let s = ''; req.on('data', d => { s += d; if (s.length > 1e6) { no(new Error('too big')); req.destroy(); } }); req.on('end', () => ok(s)); req.on('error', no); });
  const allowed = req => { const k = Buffer.from(String(req.headers['x-flint-key'] || '')), want = Buffer.from(key); return k.length === want.length && crypto.timingSafeEqual(k, want); };
  const server = http.createServer(async (req, res) => {
    const send = (code, type, data) => { res.writeHead(code, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(data); }, json = (code, o) => send(code, 'application/json', JSON.stringify(o));
    try {
      const url = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '');
      if (url.startsWith('api/')) {
        if (req.method !== 'POST') return json(405, { error: 'Use POST' });
        if (!/^application\/json/.test(req.headers['content-type'] || '')) return json(415, { error: 'Send JSON' });   // a form on another site cannot send this
        const b = JSON.parse(await body(req) || '{}');
        if (url === 'api/pin') return json(200, savePin(dir, { ...b, level: room.S.level, clip: room.clip() }));
        if (!allowed(req)) return json(403, { error: 'That needs the key from the person running the game' });
        if (url === 'api/edit') { const r = await applyEdit(dir, b.ops, { say: b.say, who: b.who || 'build mode' }); if (r.ok) await reload(b.quiet ? '' : b.say); return json(r.ok ? 200 : 422, r); }
        if (url === 'api/undo') { const r = undo(dir, b.id); if (r.ok) await reload(''); return json(r.ok ? 200 : 409, r); }
        return json(404, { error: 'No such thing' });
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, { error: 'Use GET' });
      if (url === '' || url === 'index.html') { const own = path.join(dir, 'index.html'), html = fs.existsSync(own) ? fs.readFileSync(own, 'utf8') : page(G.def.name); return send(200, 'text/html', html.replace(/<head>/i, '<head>\n<meta name="flint-room" content="room">')); }
      const mine = url.startsWith('flint/src/'), base = mine ? path.join(ENGINE, 'src') : path.resolve(dir), rel = mine ? url.slice(10) : url, file = path.resolve(base, rel);
      if (!file.startsWith(base + path.sep) || rel.split('/').some(p => p.startsWith('.')) || (!mine && url.startsWith('flint/'))) return send(404, 'text/plain', 'Not here');
      const real = fs.realpathSync(file); if (!real.startsWith(fs.realpathSync(base) + path.sep) || !fs.statSync(real).isFile()) return send(404, 'text/plain', 'Not here');
      send(200, TYPES[path.extname(file).slice(1)] || 'application/octet-stream', fs.readFileSync(real));
    } catch (e) { if (!res.headersSent) send(e.code === 'ENOENT' ? 404 : 400, 'text/plain', e.code === 'ENOENT' ? 'Not here' : 'That did not work'); }
  });
  const socks = new Set();
  server.on('upgrade', (req, sock) => { if (!/\/room\/?$/.test(req.url.split('?')[0]) || socks.size > 64) return sock.destroy(); const ws = accept(req, sock); if (!ws) return; socks.add(ws); const p = room.enter(s => ws.send(s)); ws.onmessage = s => { let m; try { m = JSON.parse(s); } catch { return; } room.hear(p, m); }; ws.onclose = () => { socks.delete(ws); room.leave(p); }; });
  await new Promise((ok, no) => { server.once('error', no); server.listen(port, host, ok); });

  // ---- the clock: 60 ticks a second, catching up a little after a hiccup, resting when nobody is here
  let t0 = performance.now(), n = 0;
  const clock = setInterval(() => { const now = performance.now(); if (!room.people.size) { t0 = now; n = 0; return; } const due = Math.floor((now - t0) * 0.06); if (due - n > 60) { t0 = now; n = 0; return; } while (n < due) { room.advance(); n++; } }, 4);
  const at = server.address().port;
  return { port: at, key, room, url: `http://localhost:${at}/`, buildUrl: `http://localhost:${at}/#key=${key}`, reload, get game() { return G; }, close: () => new Promise(ok => { clearInterval(clock); clearInterval(watcher); for (const w of socks) w.close(); server.closeAllConnections?.(); server.close(ok); }) };
}
