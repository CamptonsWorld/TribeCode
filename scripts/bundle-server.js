#!/usr/bin/env node
// Bundles server/*.js into one CommonJS file (dist/tribecode-server.js) so it can be turned into a
// standalone executable with Node's Single Executable Applications (SEA). Zero dependencies.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const srv = path.join(root, 'server');
const out = path.join(root, 'dist', 'tribecode-server.js');
const version = require(path.join(root, 'app', 'package.json')).version;
const build = require(path.join(root, 'app', 'package.json')).tribeBuild || '';   // fix/p15-updates: the release's build id

const modules = fs.readdirSync(srv).filter(f => f.endsWith('.js'));
// TribeCode's GitHub OAuth App client id (config/github-client-id, public): the standalone server can't read the repo's
// files, so it is baked in here and server/github-auth.js picks it up.
let ghClient = ''; try { ghClient = fs.readFileSync(path.join(root, 'config', 'github-client-id'), 'utf8'); } catch {}
let code = `'use strict';\n// TribeCode server ${version} (bundled)\nprocess.env.TRIBE_VERSION = process.env.TRIBE_VERSION || ${JSON.stringify(version)};\nglobalThis.__TRIBE_BUILD = ${JSON.stringify(build)};\nglobalThis.__TRIBE_GH_CLIENT_ID = ${JSON.stringify(ghClient)};\nconst __mods = {}, __cache = {};\n`;
code += `function __req(name) { if (__cache[name]) return __cache[name].exports; const m = { exports: {} }; __cache[name] = m; __mods[name](m, m.exports, __req2(name)); return m.exports; }\n`;
// Shared code the server takes from app/ui and app/package.json goes into the bundle too: inside the desktop app's standalone
// server, require() can only load Node's own modules, so a file outside the bundle made the whole server stop right after
// starting (fix/p16-sidecar). A module's name in the bundle is where it lies: 'votes' for server/votes.js, 'ui/both/votes' for
// app/ui/both/votes.js. from: the name of the one that asks. The same rule is used here and inside the bundle.
function nameOf(from, n) {
  if (!/^\.\.?\//.test(n)) return n;
  const at = (from.startsWith('ui/') ? 'app/' + from : 'server/' + from).split('/').slice(0, -1);
  for (const p of n.split('/')) if (p === '..') at.pop(); else if (p !== '.') at.push(p);
  return at.join('/').replace(/\.js$/, '').replace(/^server\/|^app\/(?=ui\/)/, '');
}
code += `const __key = ${nameOf};\n`;
// anything else: Node's own modules as usual, files on disk (the --ui folder the app ships, the person's own folders)
// through createRequire, which a standalone server is allowed to use
code += `const __disk = (() => { try { return require('node:module').createRequire(process.execPath); } catch { return require; } })();\n`;
code += `const __isCore = n => { try { return require('node:module').isBuiltin(n); } catch { return /^node:/.test(n); } };\n`;
code += `function __req2(from) { return n => { const k = __key(from || '', n); return __mods[k] ? __req(k) : __isCore(n) ? require(n) : __disk(n); }; }\n`;
for (const f of modules) {
  const name = f.replace(/\.js$/, '');
  // Windows checkouts have CRLF line endings: strip the shebang whatever the line ending (a leftover '#!' inside
  // the wrapper function is a syntax error, and the desktop app's server would not start).
  const src = fs.readFileSync(path.join(srv, f), 'utf8').replace(/^\uFEFF?#![^\n]*\n/, '');
  code += `__mods[${JSON.stringify(name)}] = function (module, exports, require) {\n${src}\n};\n`;
}
// the app/ui files the server (and those files) require, found by following the requires
const uiDir = path.join(root, 'app', 'ui'), seen = new Set(), missing = [];
const reqsOf = src => [...src.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)].map(m => m[1]);
const queue = [], follow = (from, src) => {
  for (const r of reqsOf(src)) {
    const k = nameOf(from, r);
    if (/\.json$/.test(k)) { if (!from.startsWith('ui/') && k !== 'app/package.json') missing.push(`${r} (server/${from}.js)`); }   // in app/ui such a line is part of a text (pubcore.js writes files for people)
    else if (k.startsWith('ui/')) queue.push([k, from]);
    else if (r.startsWith('./') && !modules.includes(k + '.js')) missing.push(`${r} (server/${from}.js)`);
  }
};
for (const f of modules) follow(f.replace(/\.js$/, ''), fs.readFileSync(path.join(srv, f), 'utf8'));
while (queue.length) {
  const [k, from] = queue.shift(); if (seen.has(k)) continue; seen.add(k);
  const fp = path.join(uiDir, k.slice(3) + '.js'); if (!fs.existsSync(fp)) { missing.push(`app/${k}.js (${from.startsWith('ui/') ? 'app' : 'server'}/${from}.js)`); continue; }
  const src = fs.readFileSync(fp, 'utf8').replace(/^\uFEFF?#![^\n]*\n/, '');
  code += `__mods[${JSON.stringify(k)}] = function (module, exports, require) {\n${src}\n};\n`; follow(k, src);
}
// A file that isn't in the bundle stops the server of the installed app, at once or when somebody first needs it.
if (missing.length) { console.error('bundle-server: not found: ' + missing.join(', ')); process.exit(1); }
code += `__mods['app/package.json'] = function (module) { module.exports = ${JSON.stringify(require(path.join(root, 'app', 'package.json')))}; };\n`;
code += `const __main = __req('index');\nif (__main && __main.start) __main.start();\n`;
// Refuse to ship a bundle that doesn't even parse.
try { new (require('node:vm').Script)(code, { filename: 'tribecode-server.js' }); }
catch (e) { console.error('bundle-server: the bundle does not parse:', e.message); process.exit(1); }
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, code);
fs.writeFileSync(path.join(root, 'dist', 'sea-config.json'), JSON.stringify({ main: 'dist/tribecode-server.js', output: 'dist/sea-prep.blob', disableExperimentalSEAWarning: true }, null, 2));
console.log(`bundled ${modules.length} modules + ${seen.size} shared app/ui files -> ${path.relative(root, out)}`);
