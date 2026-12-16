#!/usr/bin/env node
// Builds the TribeCode server as a standalone executable (Node SEA) and places it where Tauri
// expects a sidecar: app/src-tauri/binaries/tribecode-server-<target-triple>[.exe]
// Usage: node scripts/build-sidecar.js [target-triple]
'use strict';
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', cwd: root, shell: process.platform === 'win32', ...opts });
const triple = process.argv[2] || execFileSync('rustc', ['-vV'], { encoding: 'utf8' }).match(/host: (\S+)/)[1];
const win = triple.includes('windows'), mac = triple.includes('apple');

// feat/live-preview: Flint's local model goes in the install (app/ui/flint-model), so nobody is asked to download it
// (a build with no network still finishes: the app then offers the download in Settings, as before)
try { run(process.execPath, ['scripts/fetch-flint-model.js']); } catch { console.warn('Flint model not bundled: the app will offer it in Settings.'); }
run(process.execPath, ['scripts/bundle-server.js']);
run(process.execPath, ['--experimental-sea-config', 'dist/sea-config.json']);

const binDir = path.join(root, 'app', 'src-tauri', 'binaries');
fs.mkdirSync(binDir, { recursive: true });
const out = path.join(binDir, `tribecode-server-${triple}${win ? '.exe' : ''}`);
fs.copyFileSync(process.execPath, out);
if (mac) run('codesign', ['--remove-signature', out]);
// Windows: node.exe comes signed by the Node.js project. Injecting the blob into a signed file leaves a broken signature
// table, and Azure signing then fails with 0x800700C1 (docs/WINDOWS-SIGNING.md). Node's SEA guide: remove it first.
if (win) {
  const kits = 'C:\\Program Files (x86)\\Windows Kits\\10\\bin';
  const ver = fs.existsSync(kits) ? fs.readdirSync(kits).filter(v => fs.existsSync(path.join(kits, v, 'x64', 'signtool.exe'))).sort().pop() : null;
  if (ver) execFileSync(path.join(kits, ver, 'x64', 'signtool.exe'), ['remove', '/s', out], { stdio: 'inherit' });
  else console.warn('signtool not found: the server keeps node.exe\'s old signature, so it cannot be signed again.');
}
run('npx', ['--yes', 'postject@1.0.0-alpha.6', out, 'NODE_SEA_BLOB', 'dist/sea-prep.blob',
  '--sentinel-fuse', 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2', ...(mac ? ['--macho-segment-name', 'NODE_SEA'] : [])]);
if (mac) run('codesign', ['--sign', '-', out]);
if (!win) fs.chmodSync(out, 0o755);
console.log('sidecar ready:', path.relative(root, out));
