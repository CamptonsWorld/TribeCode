// Connecting an AI with no terminal (docs/AI-HELPERS-AND-OVERSIGHT.md, wave 2). Two small pieces server/inviteagent.js uses:
//
//   Connect it for me   The tribe runs on this computer and so does Claude Code: TribeCode runs the same one line the
//                       person would have pasted (`claude mcp add --scope user --transport http tribecode <address>
//                       --header "Authorization: Bearer <key>"`). Only for a request from this computer (isLocal, checked
//                       by the caller), and only a `claude` found on this computer. The key ends up where Claude Code
//                       itself keeps it (its own config), exactly as with the pasted line. It is never logged.
//   Tell your AI        A one-time code, six characters, good for ten minutes and one use. The person pastes one sentence
//                       into their AI's chat box; the AI swaps the code for its key at POST /join-ai/<code> and runs its
//                       own setup line. Only a hash of the code is kept, in memory. Nothing is made until it is used.
//
// TRIBE_CLAUDE_BIN names the program to run in place of `claude` (the tests point it at a small stand-in).
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');

const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // no I, L, O, 0, 1: easy to read aloud and retype
const TTL = 10 * 60_000, MAX_OPEN = 200;

module.exports = function aiConnect({ now = () => Date.now(), env = process.env } = {}) {
  // ---------- where is Claude Code ----------
  let found = { at: 0, bin: null };
  function findClaude() {
    if (now() - found.at < 30_000) return found.bin;
    const win = process.platform === 'win32', names = win ? ['claude.exe', 'claude.cmd', 'claude.bat'] : ['claude'];
    const home = os.homedir();
    const dirs = [...String(env.PATH || env.Path || '').split(path.delimiter), path.join(home, '.local', 'bin'), path.join(home, '.claude', 'local'), path.join(home, '.claude', 'bin'),
      ...(win ? [path.join(env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'npm')] : ['/usr/local/bin', '/opt/homebrew/bin', path.join(home, '.npm-global', 'bin')])].filter(Boolean);
    let bin = null;
    if (env.TRIBE_CLAUDE_BIN) { try { if (fs.statSync(env.TRIBE_CLAUDE_BIN).isFile()) bin = env.TRIBE_CLAUDE_BIN; } catch {} }
    else outer: for (const d of dirs) for (const n of names) { const f = path.join(d, n); try { if (fs.statSync(f).isFile()) { bin = f; break outer; } } catch {} }
    found = { at: now(), bin };
    return bin;
  }
  // Runs the program with these arguments. A .cmd or .bat on Windows only runs through the shell, so there every
  // argument is quoted by hand; the callers pass only an address this server made and a key of letters and digits.
  function run(bin, args, ms = 20_000) {
    return new Promise(done => {
      const viaNode = /\.(c|m)?js$/i.test(bin), shell = process.platform === 'win32' && /\.(cmd|bat)$/i.test(bin);
      const file = viaNode ? process.execPath : shell ? `"${bin}"` : bin;
      const argv = viaNode ? [bin, ...args] : shell ? args.map(a => (/[\s"&|<>^]/.test(a) ? `"${String(a).replace(/"/g, '')}"` : a)) : args;
      execFile(file, argv, { timeout: ms, windowsHide: true, shell, env: { ...env, NO_COLOR: '1' } }, (err, out, errOut) => done({ ok: !err, out: String(out || ''), err: String(errOut || (err && err.message) || '') }));
    });
  }
  const safe = (s, key) => String(s || '').split(key).join('<key>').replace(/\s+/g, ' ').trim().slice(0, 200);
  // Adds this tribe to the person's Claude Code, for every folder they use it in. An older TribeCode entry is replaced.
  async function addToClaude(url, key, name = 'tribecode') {
    const bin = findClaude(); if (!bin) return { ok: false, why: 'Claude Code was not found on this computer.' };
    if (!/^https?:\/\/[\w.:[\]-]+\/mcp$/.test(url) || !/^[A-Za-z0-9_-]{16,}$/.test(key)) return { ok: false, why: 'That address or key cannot be used here.' };
    await run(bin, ['mcp', 'remove', '--scope', 'user', name]);   // fine when there was none
    const r = await run(bin, ['mcp', 'add', '--scope', 'user', '--transport', 'http', name, url, '--header', `Authorization: Bearer ${key}`]);
    return r.ok ? { ok: true } : { ok: false, why: `Claude Code said: ${safe(r.err || r.out, key) || 'it could not be added'}` };
  }

  // ---------- one-time codes ----------
  const open = new Map();   // hash -> { exp, payload }
  const hashOf = c => crypto.createHash('sha256').update(String(c)).digest('hex');
  const tidy = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  function sweep() { const t = now(); for (const [k, v] of open) if (v.exp < t) open.delete(k); }
  function makeCode(payload) {
    sweep(); if (open.size >= MAX_OPEN) open.delete(open.keys().next().value);
    for (const [k, v] of open) if (v.payload && payload && v.payload.by === payload.by && v.payload.kind === payload.kind) open.delete(k);   // one open code per person and kind
    let code = ''; const b = crypto.randomBytes(6); for (let i = 0; i < 6; i++) code += ALPHA[b[i] % ALPHA.length];
    open.set(hashOf(code), { exp: now() + TTL, payload });
    return { code: code.slice(0, 3) + '-' + code.slice(3), minutes: TTL / 60_000 };
  }
  // The payload, once. A wrong, used or late code gives null.
  function takeCode(code) {
    sweep(); const h = hashOf(tidy(code)), v = open.get(h); if (!v) return null;
    open.delete(h); return v.payload;
  }
  // A file to double-click (wave 3), for Windows: it swaps the one-time code for the key at /join-ai/<code> and runs the one
  // line that comes back, the same line a person would have pasted. The file holds the code, never the key, and echo
  // stays off so the key is not shown in the window. curl.exe ships with Windows 10 and later.
  function fileFor(base, code) {
    if (!/^https?:\/\/[\w.:[\]-]+$/.test(base) || !/^[A-Z0-9]{3}-[A-Z0-9]{3}$/.test(code)) return '';
    return ['@echo off', 'setlocal', 'title Connect Claude Code to TribeCode', 'echo.', 'echo  Connecting Claude Code to your tribe...', 'echo.',
      'where claude >nul 2>nul', 'if errorlevel 1 (', '  echo  Claude Code was not found on this computer. Install it first, then get a new file from TribeCode.', '  goto end', ')',
      'set "LINE="', `for /f "usebackq delims=" %%L in (\`curl -s -X POST "${base}/join-ai/${code}" ^| findstr /b /c:"claude mcp add"\`) do set "LINE=%%L"`,
      'if not defined LINE (', '  echo  This file was already used, or it is more than ten minutes old.', '  echo  In TribeCode: Invite, An AI helper, and get a new file.', '  goto end', ')',
      'call claude mcp remove --scope user tribecode >nul 2>nul', 'call %LINE% >nul 2>nul',
      'if errorlevel 1 (', '  echo  Claude Code could not add the tribe. In TribeCode, use Tell your AI in place of this file.', '  goto end', ')',
      'echo  Done. Open Claude Code, or type /mcp in one that is open, and it joins your tribe.', 'echo  You can delete this file now. It only works once.',
      ':end', 'set "LINE="', 'echo.', 'pause', ''].join('\r\n');
  }
  return { findClaude, addToClaude, makeCode, takeCode, run, fileFor };
};
