// The desktop app's server is server/*.js bundled into one file (scripts/bundle-server.js). Windows build machines
// check files out with CRLF line endings; the bundle must still parse and start (v0.6.4 shipped a server that
// didn't: the '#!' line of server/index.js survived inside the bundle). Usage: node app/test/bundle_test.js
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-bundle-'));
fs.mkdirSync(path.join(tmp, 'scripts')); fs.mkdirSync(path.join(tmp, 'app'));
fs.copyFileSync(path.join(root, 'scripts', 'bundle-server.js'), path.join(tmp, 'scripts', 'bundle-server.js'));
fs.copyFileSync(path.join(root, 'app', 'package.json'), path.join(tmp, 'app', 'package.json'));
const crlf = dir => {   // like a Windows checkout
  fs.mkdirSync(path.join(tmp, dir), { recursive: true });
  for (const f of fs.readdirSync(path.join(root, dir))) if (f.endsWith('.js')) fs.writeFileSync(path.join(tmp, dir, f), fs.readFileSync(path.join(root, dir, f), 'utf8').replace(/\r?\n/g, '\r\n'));
};
['server', 'app/ui', 'app/ui/both'].forEach(crlf);
execFileSync(process.execPath, [path.join(tmp, 'scripts', 'bundle-server.js')], { stdio: 'pipe' });
const out = fs.readFileSync(path.join(tmp, 'dist', 'tribecode-server.js'), 'utf8');
new (require('node:vm').Script)(out, { filename: 'tribecode-server.js' });   // throws on a syntax error
if (/^\s*#!/m.test(out)) throw new Error('a #! line survived in the bundle');
// what the server and the browser share is in it, also from a folder in app/ui, and what those files ask for
for (const k of ['ui/both/votes', 'ui/both/board', 'ui/merge', 'ui/lanes-core', 'app/package.json']) if (!out.includes(`__mods["${k}"] = `) && !out.includes(`__mods['${k}'] = `)) throw new Error(`${k} is not in the bundle`);
// a file that is asked for and isn't there stops the build, not the app somebody installed
fs.rmSync(path.join(tmp, 'app/ui/both/votes.js'));
let said = ''; try { execFileSync(process.execPath, [path.join(tmp, 'scripts', 'bundle-server.js')], { stdio: 'pipe' }); } catch (e) { said = String(e.stderr); }
if (!said.includes('app/ui/both/votes.js (server/votes.js)')) throw new Error('a missing file was not reported: ' + said);
fs.rmSync(tmp, { recursive: true, force: true });
console.log('bundle_test: OK (CRLF checkout bundles into a server that parses)');
