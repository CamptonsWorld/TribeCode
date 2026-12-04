// A small, safe tar reader for project copies (docs/TRIBE-AGENTS-SEAMLESS.md wave 2): reads what `git archive --format=tar`
// writes (ustar, pax headers) and returns plain files. No dependencies. Only regular files and folders come out: links,
// devices and anything whose path is absolute or climbs out with ".." are skipped, never written.
//   entries(buf, { maxFiles, maxBytes }) -> [{ path, data }]   (throws when the archive is larger than allowed)
'use strict';

const str = (b, s, n) => { const x = b.subarray(s, s + n); const z = x.indexOf(0); return x.subarray(0, z < 0 ? n : z).toString('utf8'); };
const oct = (b, s, n) => parseInt(str(b, s, n).trim() || '0', 8) || 0;

function safePath(p) {
  const parts = String(p || '').replace(/\\/g, '/').split('/').filter(x => x && x !== '.');
  if (!parts.length || /^[a-zA-Z]:/.test(parts[0]) || String(p).startsWith('/') || parts.some(x => x === '..' || /[\x00-\x1f]/.test(x))) return null;
  return parts.join('/');
}
function pax(data) {
  const out = {}; let i = 0; const s = data.toString('utf8');
  while (i < s.length) { const sp = s.indexOf(' ', i); if (sp < 0) break; const len = parseInt(s.slice(i, sp), 10); if (!len) break; const rec = s.slice(sp + 1, i + len - 1); const eq = rec.indexOf('='); if (eq > 0) out[rec.slice(0, eq)] = rec.slice(eq + 1); i += len; }
  return out;
}

function entries(buf, { maxFiles = 20000, maxBytes = 200 * 1024 * 1024 } = {}) {
  const out = []; let off = 0, total = 0, next = null;
  while (off + 512 <= buf.length) {
    const h = buf.subarray(off, off + 512);
    if (h.every(x => x === 0)) break;
    const size = oct(h, 124, 12), type = String.fromCharCode(h[156] || 48), body = off + 512;
    const data = buf.subarray(body, body + size);
    off = body + Math.ceil(size / 512) * 512;
    if (type === 'x') { next = pax(data); continue; }
    if (type === 'g' || type === 'L' || type === 'K') continue;
    const prefix = str(h, 345, 155), name = (next && next.path) || (prefix ? `${prefix}/${str(h, 0, 100)}` : str(h, 0, 100));
    next = null;
    if (type !== '0' && type !== '\0' && type !== '7') continue;   // folders are made as files need them; links never
    const p = safePath(name); if (!p) continue;
    total += size; if (total > maxBytes) throw Object.assign(new Error('This project is too big to copy this way.'), { status: 413 });
    out.push({ path: p, data: Buffer.from(data) });
    if (out.length > maxFiles) throw Object.assign(new Error('This project has too many files to copy this way.'), { status: 413 });
  }
  return out;
}

module.exports = { entries, safePath };
