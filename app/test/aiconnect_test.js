// Connecting an AI with no terminal (server/aiconnect.js, docs/AI-HELPERS-AND-OVERSIGHT.md wave 2):
//  1 one-time codes: six characters, one use, ten minutes, one open code per person and kind;
//  2 Connect it for me: on this computer the tribe runs Claude Code's own "mcp add" (a stand-in program here) with the
//    tribe's address and a fresh key, the helper is made, and the key is not in the answer;
//  3 it is refused for a request that came through a proxy, and when Claude Code is not on this computer;
//  4 Tell your AI: the sentence carries a code and no key; the code gives the setup line once, the key works on /mcp,
//    a second use and a wrong code get a plain refusal, and tries are limited.
// Usage: node app/test/aiconnect_test.js
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..', '..');
let n = 0; const ok = (c, m) => { n++; if (!c) throw new Error('FAIL: ' + m); };

// 1
{
  let t = 1_000_000; const A = require(path.join(root, 'server/aiconnect.js'))({ now: () => t, env: {} });
  const a = A.makeCode({ by: 'u1', kind: 'claude' });
  ok(/^[A-HJKMNP-Z2-9]{3}-[A-HJKMNP-Z2-9]{3}$/.test(a.code) && a.minutes === 10, 'a code is six clear characters');
  ok(A.takeCode('zzz-zzz') === null, 'a wrong code gives nothing');
  ok(A.takeCode(a.code.toLowerCase().replace('-', ' ')).by === 'u1', 'the code works however it is typed');
  ok(A.takeCode(a.code) === null, 'a code works once');
  const b = A.makeCode({ by: 'u1', kind: 'claude' }), c = A.makeCode({ by: 'u1', kind: 'claude' });
  ok(A.takeCode(b.code) === null && A.takeCode(c.code).by === 'u1', 'a new code replaces the person\'s older one');
  const d = A.makeCode({ by: 'u2', kind: 'claude' }); t += 10 * 60_000 + 1;
  ok(A.takeCode(d.code) === null, 'a code is no good after ten minutes');
  ok(A.findClaude() === null, 'no Claude Code where there is none');
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tribe-aiconnect-')), port = 8100 + Math.floor(Math.random() * 300), B = `http://127.0.0.1:${port}`;
  const seen = path.join(dir, 'claude-args.json'), fake = path.join(dir, 'claude.js');
  fs.writeFileSync(fake, `const fs = require('fs'); const f = ${JSON.stringify(seen)}; const all = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : []; all.push(process.argv.slice(2)); fs.writeFileSync(f, JSON.stringify(all));`);
  const start = env => spawn(process.execPath, [path.join(root, 'server', 'index.js'), '--port', String(port), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, USERPROFILE: dir, PATH: path.dirname(process.execPath), TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', ...env }, stdio: 'ignore' });
  const up = async () => { for (let i = 0; i < 100; i++) { try { await fetch(B + '/api/health'); return; } catch { await new Promise(r => setTimeout(r, 150)); } } };
  const call = async (p, { method = 'POST', body, token, headers = {} } = {}) => { const r = await fetch(B + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { status: r.status, text: t, json: j }; };
  let srv = start({ TRIBE_CLAUDE_BIN: fake });
  try {
    await up();
    const host = (await call('/api/bootstrap', { body: { name: 'Maya' } })).json.token;
    // 2
    const v = (await call('/api/invite-agent', { method: 'GET', token: host })).json;
    ok(v.forMe && v.forMe.here === true && v.forMe.claude === true, 'the sheet is told Claude Code is on this computer');
    const far = (await call('/api/invite-agent', { method: 'GET', token: host, headers: { 'x-forwarded-for': '203.0.113.9' } })).json;
    ok(far.forMe.here === false && far.forMe.claude === false, 'a visitor from elsewhere is not offered it');
    const r = await call('/api/invite-agent/for-me', { token: host, body: { kind: 'claude', preset: 'build' } });
    ok(r.status === 200 && r.json.forMeDone === true, 'Connect it for me answers done: ' + r.text.slice(0, 200));
    ok(!('token' in r.json) && !/Bearer [\w-]{16}/.test(r.text), 'the key is not in the answer');
    const runs = JSON.parse(fs.readFileSync(seen, 'utf8')), add = runs.find(a => a[1] === 'add');
    ok(runs[0].join(' ') === 'mcp remove --scope user tribecode', 'an older entry is taken out first');
    ok(add && add.join(' ').startsWith(`mcp add --scope user --transport http tribecode http://localhost:${port}/mcp --header Authorization: Bearer `), 'Claude Code is given this tribe\'s address on this computer');
    const key = add[add.length - 1].replace('Authorization: Bearer ', '');
    const init = await call('/mcp', { token: key, body: { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } } });
    ok(init.status === 200 && init.json.result, 'the key it was given works');
    ok(r.json.agents.some(a => a.agentKind === 'claude' && /Maya's Claude/.test(a.name)), 'the helper was made and named after its person');
    // 3
    const away = await call('/api/invite-agent/for-me', { token: host, body: { kind: 'claude' }, headers: { 'x-forwarded-for': '203.0.113.9' } });
    ok(away.status === 403, 'refused from another computer');
    ok((await call('/api/invite-agent/for-me', { token: host, body: { kind: 'cursor' } })).status === 400, 'only Claude Code for now');
    ok((await call('/api/invite-agent/for-me', { body: { kind: 'claude' } })).status === 401, 'members only');
    const plainPost = await call('/api/invite-agent', { token: host, body: { kind: 'cursor', preset: 'build' } });
    ok(plainPost.status === 200 && plainPost.json.token && plainPost.json.agent && /Maya's Cursor/.test(plainPost.json.agent.name), 'Copy still makes a helper of another kind');
    // 4
    const c = (await call('/api/invite-agent/code', { token: host, body: { kind: 'codex', preset: 'build' } })).json;
    ok(/^[A-Z2-9]{3}-[A-Z2-9]{3}$/.test(c.code) && c.sentence.includes(`/join-ai/${c.code}`) && !/Bearer/.test(c.sentence), 'the sentence carries a code and no key');
    ok((await call('/api/invite-agent', { method: 'GET', token: host })).json.agents.every(a => a.agentKind !== 'codex'), 'nothing is made until the code is used');
    ok((await call('/join-ai/AAA-AAA')).status === 404, 'a wrong code is refused');
    const j = await call('/join-ai/' + c.code);
    ok(j.status === 200 && /Maya's Codex/.test(j.text) && /Bearer [A-Za-z0-9_-]{16,}/.test(j.text), 'the code gives the AI its setup: ' + j.status + ' ' + j.text.slice(0, 300));
    const k2 = /Bearer ([A-Za-z0-9_-]{16,})/.exec(j.text)[1];
    ok((await call('/mcp', { token: k2, body: { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } } })).json.result, 'that key works');
    ok((await call('/join-ai/' + c.code)).status === 404, 'the code works once');
    const cc = (await call('/api/invite-agent/code', { token: host, body: { kind: 'claude' } })).json;
    const jc = await call('/join-ai/' + cc.code);
    ok(/claude mcp add --scope user --transport http tribecode http:\/\/\S+\/mcp --header "Authorization: Bearer /.test(jc.text), 'Claude Code gets its own one line');
    // 5 (wave 3): a file to double-click, and VS Code's one-click link
    const f = (await call('/api/invite-agent/file', { token: host, body: { kind: 'claude', pick: 'code' } })).json;
    ok(f.file === 'Connect Claude Code.cmd' && f.text.includes(`/join-ai/${f.code}"`) && f.text.startsWith('@echo off\r\n') && /\r\npause\r\n$/.test(f.text), 'the file is a Windows one that swaps the code');
    ok(!/Bearer/.test(f.text) && !/[A-Za-z0-9_-]{24,}/.test(f.text.replace(/https?:\/\/\S+/g, '')), 'the file holds no key');
    const jf = await call('/join-ai/' + f.code);
    ok(jf.status === 200 && jf.text.split('\n').some(l => /^claude mcp add --scope user --transport http tribecode /.test(l)), 'the code in the file gives the line the file looks for');
    ok((await call('/join-ai/' + f.code)).status === 404, 'the file works once');
    ok((await call('/api/invite-agent/file', { token: host, body: { kind: 'cursor' } })).status === 400, 'the file is for Claude Code only');
    ok((await call('/api/invite-agent/file', { body: { kind: 'claude' } })).status === 401, 'the file is for members only');
    const vs = (await call('/api/invite-agent', { method: 'GET', token: host })).json.preview.setups.vscode;
    const cfg = JSON.parse(decodeURIComponent(vs.link.replace(/^vscode:mcp\/install\?/, '')));
    ok(vs.link.startsWith('vscode:mcp/install?') && cfg.name === 'tribecode' && cfg.type === 'http' && /\/mcp$/.test(cfg.url) && Object.keys(cfg).length === 3, 'the VS Code link carries the address and nothing secret');
    ok(!(await call('/api/invite-agent', { method: 'GET', token: host })).json.preview.setups.cursor.link, 'no link for Cursor until its own docs can be read');
    let limited = false; for (let i = 0; i < 12; i++) if ((await call('/join-ai/BAD-BAD')).status === 429) limited = true;
    ok(limited, 'guessing is limited');
    srv.kill(); await new Promise(r => setTimeout(r, 400));
    // 3 again: no Claude Code on this computer
    srv = start({ TRIBE_CLAUDE_BIN: path.join(dir, 'not-here') }); await up();
    const none = (await call('/api/invite-agent', { method: 'GET', token: host })).json;
    ok(none.forMe.here === true && none.forMe.claude === false, 'not offered when Claude Code is not installed');
    ok((await call('/api/invite-agent/for-me', { token: host, body: { kind: 'claude' } })).status === 404, 'and refused plainly');
    console.log(`aiconnect_test: ${n} checks passed`);
  } catch (e) { console.error(e.message); process.exitCode = 1; } finally { srv.kill(); }
})();
