// Flint's local helper, tier 1 (feat/build-feeds): where the browser gets the small word-embedding model from.
// The model runs in each person's browser (app/ui/flintembed.js); the server never runs it and never sends text anywhere.
//
//   GET /api/flint/model               { name, base, files, bytes, approx, license, card, hosted }
//   GET /api/flint/model/file/<name>   model.safetensors | tokenizer.json | config.json   (only when the host holds the files)
//
// By default the browser downloads the documented model straight from its publisher, once, when the person opts in.
// A host can instead keep the files in <tribe>/.tribe/flint-model/ (or TRIBE_FLINT_MODEL_DIR): then members download
// from their own host and nothing outside is contacted (air-gapped tribes, and the tests' fixture model).
// feat/live-preview (Campton: no download prompt): the TribeCode install ships the model (app/ui/flint-model, put
// there by scripts/build-sidecar.js before the app is built), so every tribe hosted by the app holds it and the browser takes it from its own
// host quietly (app/ui/flintmodel.js). A server running from a git checkout fetches it once in the background
// (scripts/fetch-flint-model.js), unless TRIBE_TEST or TRIBE_NO_DOWNLOAD is set.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

// The documented default. A Model2Vec static embedding model (MIT), 256 dimensions, about 30 MB as float32.
const DEFAULT = { name: 'potion-base-8M', base: 'https://huggingface.co/minishlab/potion-base-8M/resolve/main/', card: 'https://huggingface.co/minishlab/potion-base-8M', license: 'MIT', approx: 30 * 1024 * 1024 };
// A smaller sibling for phones (same family and format, MIT): about 8 MB.
const SMALL = { name: 'potion-base-2M', base: 'https://huggingface.co/minishlab/potion-base-2M/resolve/main/', card: 'https://huggingface.co/minishlab/potion-base-2M', license: 'MIT', approx: 8 * 1024 * 1024 };
const FILES = { model: 'model.safetensors', tokenizer: 'tokenizer.json', config: 'config.json' };
const TYPES = { 'model.safetensors': 'application/octet-stream', 'tokenizer.json': 'application/json', 'config.json': 'application/json' };

const REPO = path.join(__dirname, '..');
// the model shipped with TribeCode: in the app's ui folder (the --ui folder the installed app passes, or app/ui here)
function bundledDirs() {
  const argv = process.argv, i = argv.indexOf('--ui'), ui = (i > 0 && argv[i + 1]) || process.env.TRIBE_UI || '';
  return [ui && path.join(path.resolve(ui), 'flint-model'), path.join(REPO, 'app', 'ui', 'flint-model'), path.join(path.dirname(process.execPath), 'ui', 'flint-model'), path.join(path.dirname(process.execPath), 'resources', 'ui', 'flint-model')].filter(Boolean);
}
module.exports = function flintModel({ base }) {
  const has = d => { try { return fs.statSync(path.join(d, FILES.model)).isFile() && fs.statSync(path.join(d, FILES.tokenizer)).isFile(); } catch { return false; } };
  function hostedDir() {
    for (const d of [process.env.TRIBE_FLINT_MODEL_DIR, base.p('.tribe/flint-model')].filter(Boolean)) if (has(d)) return d;
    if (process.env.TRIBE_TEST === '1' && !process.env.TRIBE_FLINT_BUNDLED) return null;   // tests choose their own model
    for (const d of bundledDirs()) if (has(d)) return d;
    return null;
  }
  const isBundled = d => !!d && bundledDirs().some(x => path.resolve(x) === path.resolve(d));
  // a git checkout (TribeCode Dev): fetch the model once, quietly, so it is there like in the installed app
  if (!process.env.TRIBE_TEST && !process.env.TRIBE_NO_DOWNLOAD && !hostedDir() && fs.existsSync(path.join(REPO, '.git'))) {
    setTimeout(() => { try { require('../scripts/fetch-flint-model.js')({ quiet: true }).catch(() => {}); } catch {} }, 5000).unref();
  }
  function info() {
    const d = hostedDir();
    if (!d) return { ...DEFAULT, files: FILES, bytes: null, hosted: false, small: { ...SMALL, files: FILES, bytes: null, hosted: false } };
    let cfg = {}; try { cfg = JSON.parse(fs.readFileSync(path.join(d, FILES.config), 'utf8')); } catch {}
    const bundled = isBundled(d); let meta = {}; if (bundled) { try { meta = JSON.parse(fs.readFileSync(path.join(d, 'flint-model.json'), 'utf8')); } catch {} cfg = { ...cfg, name: meta.name || DEFAULT.name, license: meta.license || DEFAULT.license }; }
    const bytes = fs.statSync(path.join(d, FILES.model)).size + fs.statSync(path.join(d, FILES.tokenizer)).size;
    return { name: String(cfg.name || path.basename(d)).slice(0, 60), base: '/api/flint/model/file/', card: bundled ? DEFAULT.card : null, license: String(cfg.license || 'see the host').slice(0, 40), approx: bytes, bytes, files: FILES, hosted: true, bundled, note: cfg.note ? String(cfg.note).slice(0, 200) : undefined };
  }
  async function route(req, res, { m, c, parts, me, send, fail }) {
    if (!me) return fail(res, 401, 'not a member of this tribe');
    if (m !== 'GET') return fail(res, 405, 'GET only');
    if (!c) return send(res, 200, info());
    if (c === 'file') {
      const name = String(parts[3] || ''), d = hostedDir();
      if (!d || !TYPES[name]) return fail(res, 404, 'no such model file');
      const full = path.join(d, name); let st; try { st = fs.statSync(full); } catch { return fail(res, 404, 'no such model file'); }
      const head = { 'Content-Type': TYPES[name], 'Cache-Control': 'private, max-age=86400', 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, Content-Length', 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff' };
      // feat/flint-local: a download that stopped half way picks up where it was ("Range: bytes=N-")
      const rg = /^bytes=(\d+)-(\d*)$/.exec(String(req.headers.range || ''));
      if (rg) {
        const from = Number(rg[1]), to = rg[2] ? Math.min(Number(rg[2]), st.size - 1) : st.size - 1;
        if (!(from < st.size) || to < from) { res.writeHead(416, { ...head, 'Content-Range': `bytes */${st.size}` }); return res.end(); }
        res.writeHead(206, { ...head, 'Content-Length': to - from + 1, 'Content-Range': `bytes ${from}-${to}/${st.size}` });
        return fs.createReadStream(full, { start: from, end: to }).pipe(res);
      }
      res.writeHead(200, { ...head, 'Content-Length': st.size });
      return fs.createReadStream(full).pipe(res);
    }
    return fail(res, 404, 'not found');
  }
  return { route, info };
};
module.exports.DEFAULT = DEFAULT;
module.exports.SMALL = SMALL;
