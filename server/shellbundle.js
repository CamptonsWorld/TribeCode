// The app shell in a handful of files (docs/ONE-LINK-TRIBE.md wave 1).
//
// index.html lists about 340 scripts and 230 stylesheets. Through a home PC and a tunnel, hundreds of separate requests
// meant one could drop and break a view until a reload (the UCPS tribe, 2026-12-11). This joins each run of neighbouring
// <script src> and stylesheet tags into one stylesheet, one script and one defer script, served at a
// content-hashed address next to index.html, so a cold load is a few requests. The source files stay as they are: one
// JS/CSS pair per feature, edited live; a bundle is rebuilt when any of its files changes.
//
// Rules that keep behaviour the same:
// - Only neighbours are joined (whitespace and comments between them, nothing else), so the order against inline scripts never moves.
//   Inside a run, the order of each kind is kept; the run's stylesheets come first.
// - The bundle starts with a plain statement, so a first file's 'use strict' never makes the whole bundle strict.
// - A file with no top-level let/const/class is wrapped in try/catch, so one file that throws doesn't stop the files after
//   it (as separate tags never did). A file with top-level lexical names is left unwrapped so the names stay global.
// - A bundle that doesn't compile is not used: its files stay as separate tags.
// - Files that find their own address (document.currentScript, script[src*=...]) stay separate (KEEP).
// - Stylesheets from a subfolder that use url() stay separate (their relative paths would change).
// Off with TRIBE_NO_BUNDLE=1, or per page load with ?bundle=0.
'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), zlib = require('node:zlib'), vm = require('node:vm');

const KEEP = new Set(['framerun.js', 'i18n.js', 'i18n-more.js', 'themes.js', 'sw.js']);
const GAP = /^(?:\s|<!--(?:(?!-->)[\s\S])*-->)*$/;   // only whitespace and HTML comments between two tags
const NAME = /^\/shell-(\d+)\.([0-9a-f]{12})\.(js|css)$/;
const TAG = /<script src="([^"?#]+)(?:\?[^"]*)?"( defer)?><\/script>|<link rel="stylesheet" href="([^"?#]+)(?:\?[^"]*)?">/g;

module.exports = function shellBundle({ ui, off = process.env.TRIBE_NO_BUNDLE === '1' }) {
  const bundles = new Map();   // name -> { body, gz, type }
  let memo = { key: '', html: '', inside: [], asks: [] };

  const safeRel = f => !f.includes('..') && !/^[a-z]+:|^\/\//i.test(f) && /\.(js|css)$/.test(f);
  const read = f => { try { return fs.readFileSync(path.join(ui, f), 'utf8'); } catch { return null; } };
  const stat = f => { try { const s = fs.statSync(path.join(ui, f)); return `${s.size}:${Math.round(s.mtimeMs)}`; } catch { return 'x'; } };
  const keepJs = f => KEEP.has(path.basename(f));
  const keepCss = (f, text) => f.includes('/') && /url\(/i.test(text);
  const lexical = text => /^(let|const|class)\s/m.test(text);

  function jsBundle(files) {
    let out = 'void 0;\n';
    for (const f of files) {
      const t = read(f);
      if (t === null) return null;
      out += lexical(t)
        ? `/*! shell: ${f} */\n${t}\n;\n`
        : `/*! shell: ${f} */\ntry {\n${t}\n;\n} catch (e) { setTimeout(() => { throw e; }); }\n`;
    }
    try { new vm.Script(out, { filename: 'shell.js' }); } catch { return null; }   // never ship a bundle that doesn't parse
    return out;
  }
  function cssBundle(files) {
    let out = '';
    for (const f of files) { const t = read(f); if (t === null) return null; out += `/*! shell: ${f} */\n${t}\n`; }
    return out;
  }
  // Bundles from the last few builds stay servable, so a page that loaded index.html just before a file changed still works.
  function add(n, type, body) {
    const hash = crypto.createHash('sha256').update(body).digest('hex').slice(0, 12), name = `shell-${n}.${hash}.${type}`;
    if (!bundles.has(name)) bundles.set(name, { hash, type, body: Buffer.from(body), gz: zlib.gzipSync(body, { level: 6 }) });
    while (bundles.size > 120) bundles.delete(bundles.keys().next().value);
    return name;
  }

  // index.html in, index.html with bundles out. The same input gives the same output until a listed file changes.
  function rewrite(html) {
    if (off) return html;
    const tags = [];
    for (const m of html.matchAll(TAG)) {
      const js = m[1], css = m[3], f = js || css;
      if (!safeRel(f)) continue;
      const text = css ? read(css) : null;
      const alone = js ? keepJs(js) : text === null || keepCss(css, text);
      tags.push({ at: m.index, end: m.index + m[0].length, f, kind: js ? (m[2] ? 'defer' : 'js') : 'css', alone });
    }
    const key = html.length + '|' + tags.map(t => t.f + '=' + stat(t.f)).join(',');
    if (memo.key === key) return memo.html;
    const runs = [];
    for (const t of tags) {
      const last = runs[runs.length - 1], prev = last && last[last.length - 1];
      if (!t.alone && prev && !prev.alone && GAP.test(html.slice(prev.end, t.at))) last.push(t);
      else runs.push([t]);
    }
    // A run of neighbours becomes: its stylesheets in one link, its plain scripts in one script, its defer scripts in one
    // defer script. Order inside each kind never changes; stylesheets of a run simply apply before its scripts run.
    let out = '', pos = 0, n = 0;
    const tagFor = (kind, files, orig) => {
      if (files.length === 1) return orig;
      const body = kind === 'css' ? cssBundle(files) : jsBundle(files);
      if (!body) return null;
      const name = add(++n, kind === 'css' ? 'css' : 'js', body);
      return kind === 'css' ? `<link rel="stylesheet" href="${name}">` : `<script src="${name}"${kind === 'defer' ? ' defer' : ''}></script>`;
    };
    for (const run of runs) {
      if (run.length < 2 || run[0].alone) continue;
      const parts = [];
      let ok = true;
      for (const kind of ['css', 'js', 'defer']) {
        const of = run.filter(t => t.kind === kind); if (!of.length) continue;
        const tag = tagFor(kind, of.map(t => t.f), html.slice(of[0].at, of[0].end));
        if (tag === null) { ok = false; break; }
        parts.push(tag + (of.length > 1 ? `<!-- ${of.length} files -->` : ''));
      }
      if (!ok) continue;   // a bundle that doesn't build: this run stays as it was
      out += html.slice(pos, run[0].at) + parts.join('\n');
      pos = run[run.length - 1].end;
    }
    out += html.slice(pos);
    memo = { key, html: out, inside: tags.map(t => t.f), asks: [...out.matchAll(TAG)].map(m => { const u = /(?:src|href)="([^"]+)"/.exec(m[0])[1], b = bundles.get(u), t = b ? null : read(m[1] || m[3]); return { u, n: b ? b.body.length : t ? Buffer.byteLength(t) : 0, b: !!b }; }) };
    return out;
  }
  const build = () => { if (!memo.key && !off) try { rewrite(fs.readFileSync(path.join(ui, 'index.html'), 'utf8')); } catch {} };
  // What index.html asks for right now, in order: "/shell-1.<hash>.css:<size> ...", the bundles and the few files that stay
  // separate. The join page fetches them while somebody types their name (app/ui/join.html). '' without bundles.
  const early = () => { build(); return memo.asks.some(x => x.b) ? memo.asks.map(x => `/${x.u}:${x.n}`).join(' ') : ''; };
  // The page at a phone's own link (/m/<key>/) asks for its scripts and styles at the plain address, where the join page
  // already got them, instead of a second time under the link.
  const rooted = html => html.replace(TAG, (tag, js, defer, css) => { const f = js || css; return safeRel(f) ? tag.replace(`"${f}`, `"/${f}`) : tag; });
  // sw.js in, sw.js out: the list of files it fetches for offline use, without what the page has it save anyway once they are
  // loaded (keepFiles in app/ui/offlinechat.js): scripts, styles, fonts, more languages and Flint's word table. Otherwise a
  // first visit fetched all of the app's code twice. A copy of the app without this server keeps the whole list.
  function worker(js) {
    build(); if (!memo.asks.some(x => x.b)) return js;
    const has = new Set([...memo.inside, 'i18n-more.js', 'flintwords.bin']), skip = f => has.has(f) || f.startsWith('assets/fonts/');
    return js.replace(/(const SHELL = \[)([^\]]*)(\];)/, (all, a, list, z) => a + list.split(',').map(x => x.trim()).filter(x => x && !skip(x.slice(1, -1))).join(', ') + z);
  }

  // GET <anything>/shell-N.<hash>.js|css. Content-hashed, so it may be cached for good.
  function serve(req, res, rel) {
    const m = NAME.exec('/' + String(rel || '').split('/').pop());
    if (!m) return false;
    if (!bundles.size) build();   // after a restart: build before the first page asks
    const b = bundles.get(`shell-${m[1]}.${m[2]}.${m[3]}`);
    if (!b) { res.writeHead(404, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }); res.end('not found'); return true; }
    const gz = /\bgzip\b/i.test(String(req.headers['accept-encoding'] || ''));
    const head = { 'Content-Type': b.type === 'js' ? 'text/javascript; charset=utf-8' : 'text/css; charset=utf-8', 'Cache-Control': 'public, max-age=31536000, immutable',
      ETag: `"${b.hash}${gz ? '-gz' : ''}"`, Vary: 'Accept-Encoding', 'X-Content-Type-Options': 'nosniff' };
    if (req.headers['if-none-match'] === head.ETag) { res.writeHead(304, head); res.end(); return true; }
    res.writeHead(200, gz ? { ...head, 'Content-Encoding': 'gzip' } : head);
    res.end(gz ? b.gz : b.body);
    return true;
  }

  return { rewrite, serve, early, rooted, worker, list: () => [...bundles.keys()] };
};
