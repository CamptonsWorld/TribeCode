#!/usr/bin/env node
// The Windows installer as a person meets it: install it, open the app, and ask it for a link for a friend
// (tribecode://invite puts a tribe on this computer first). The tribe must answer. The other tests drive a browser or the
// service alone, and "couldn't start its background service", which only the installed app had, went out unseen.
//   node app/test/installed_app_test.js <TribeCode_x.y.z_x64-setup.exe>      (nightly.yml, right after the build)
// It installs over the TribeCode that is on this computer and closes it at the end, so it only runs when it is handed an installer.
'use strict';
const { spawn, spawnSync } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
if (process.platform !== 'win32' || !process.argv[2]) { console.log('skip  installed_app: Windows only, with an installer'); process.exit(0); }
const setup = path.resolve(process.argv[2]), home = path.join(process.env.LOCALAPPDATA, 'TribeCode'), app = path.join(home, 'tribecode.exe'), service = path.join(home, 'tribecode-server.exe');
const want = process.env.TRIBE_EXPECT_VERSION || require('../package.json').version, wait = ms => new Promise(r => setTimeout(r, ms));
const health = port => new Promise(ok => http.get({ host: '127.0.0.1', port, path: '/api/health', timeout: 2000 }, r => { let b = ''; r.on('data', d => b += d); r.on('end', () => { try { ok(JSON.parse(b)); } catch { ok(null); } }); }).on('error', () => ok(null)).on('timeout', function () { this.destroy(); }));
const done = (code, msg) => { for (const x of ['tribecode.exe', 'tribecode-server.exe']) spawnSync('taskkill', ['/F', '/IM', x]); console.log(msg); process.exit(code); };
(async () => {
  const r = spawnSync(setup, ['/S'], { timeout: 180000 }); if (r.error || r.status) done(1, `FAIL installed_app: the installer ended with ${r.error || r.status}`);
  if (!fs.existsSync(app)) done(1, 'FAIL installed_app: no app in ' + home);
  spawn(app, [], { detached: true, stdio: 'ignore' }).unref(); await wait(12000);
  spawn(app, ['tribecode://invite'], { detached: true, stdio: 'ignore' }).unref();
  for (const t = Date.now(); Date.now() - t < 120000; await wait(500)) for (let port = 4747; port < 4752; port++) {
    const h = await health(port); if (!h) continue;
    if (h.version !== want) done(1, `FAIL installed_app: the tribe on port ${port} is v${h.version}, not v${want}`);
    done(0, `ok  installed_app: the installed app put a tribe on this computer (v${h.version}, ${Math.round((Date.now() - t) / 1000)} s after the link)`);
  }
  // what the service itself says when it is started the way the app starts it
  const s = spawnSync(service, ['--port', '4799', '--dir', fs.mkdtempSync(path.join(os.tmpdir(), 'tribe-')), '--ui', '\\\\?\\' + path.join(home, 'ui')], { timeout: 8000, encoding: 'utf8' });
  done(1, 'FAIL installed_app: no tribe on this computer after 2 minutes. The service says:\n' + `${s.stdout || ''}${s.stderr || ''}`.slice(0, 3000));
})();
