// LIVING.md, the one page that teaches an AI all of TribeCode (docs/AI-HELPERS-AND-OVERSIGHT.md, wave 1):
//  1 the page, the served copy and the website's copy are up to date with the app's own files;
//  2 every tool it names is one a live tribe gives a helper, and every part of the app has a row;
//  3 a tribe serves it at /living.md with no key, and to a helper through get_guide("living").
// Usage: node app/test/living_test.js
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { execFileSync, spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..', '..');
let n = 0; const ok = (c, m) => { n++; if (!c) { console.error('FAIL: ' + m); process.exitCode = 1; throw new Error(m); } };

// 1
execFileSync(process.execPath, [path.join(root, 'scripts/dev/ai-guides.js'), '--check'], { stdio: 'pipe' });
const page = fs.readFileSync(path.join(root, 'docs/ai/LIVING.md'), 'utf8');
const served = require(path.join(root, 'app/ui/aiguides-data.js')).LIVING;
ok(served && served.length > 4000 && !/<!-- gen:/.test(served), 'the served copy has the lists and no marks');
ok(served.length < 32000, 'the page fits a model\'s context');
ok(fs.readFileSync(path.join(root, 'site/living.md'), 'utf8') === served, 'the website has the same page');
for (const h of ['What TribeCode is', 'Getting in', 'Who you are here', 'The loop', 'Every part', 'GitHub', 'Limits', 'What is new']) ok(new RegExp('^## \\d+\\. .*' + h, 'm').test(page), `a chapter on: ${h}`);
ok(!/[A-Za-z0-9_-]{40,}/.test(served.replace(/https?:\/\/\S+/g, '')), 'nothing that looks like a key');

// 2
const { areas } = JSON.parse(fs.readFileSync(path.join(root, 'docs/ai/living-areas.json'), 'utf8'));
ok(areas.length >= 20, 'the parts of the app are listed');
for (const a of areas) {
  ok(a.area && a.what && Array.isArray(a.tools), `a whole row: ${a.area}`);
  ok(a.tools.length || a.gap, `${a.area} has tools, or says why it has none`);
  ok(served.includes(`| ${a.area} |`), `${a.area} is in the page`);
}
const version = /^## (v[\d.]+)/m.exec(fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'))[1];
ok(served.includes(`**${version}**`), 'What is new names the newest release');

// 3
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tribe-living-')), port = 7800 + Math.floor(Math.random() * 300), B = `http://127.0.0.1:${port}`;
  const srv = spawn(process.execPath, [path.join(root, 'server', 'index.js'), '--port', String(port), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1' }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 100; i++) { try { await fetch(B + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 150)); } }
    const r = await fetch(B + '/living.md');
    ok(r.status === 200 && /text\/markdown/.test(r.headers.get('content-type')), '/living.md answers with no key');
    ok((await r.text()) === served, '/living.md is the served page');
    const json = async (p, body, token) => (await fetch(B + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) })).json();
    const host = (await json('/api/bootstrap', { name: 'Doc' })).token;
    const key = (await json('/api/invite-agent', { kind: 'claude', preset: 'own' }, host)).token;
    await json('/mcp', { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }, key);
    const live = new Set((await json('/mcp', { jsonrpc: '2.0', id: 4, method: 'tools/list', params: {} }, key)).result.tools.map(t => t.name));
    for (const a of areas) for (const t of a.tools) ok(live.has(t), `${a.area} names ${t}, which the tribe does not give a helper`);
    const g = (await json('/mcp', { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'get_guide', arguments: { name: 'living' } } }, key)).result;
    ok(g && g.content[0].text === served, 'get_guide("living") gives a helper the page');
    const s = (await json('/mcp', { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_guide', arguments: { name: 'living', section: 'GitHub' } } }, key)).result;
    ok(s && /pull request/.test(s.content[0].text) && !/What TribeCode is/.test(s.content[0].text), 'one chapter by a word of its heading');
    console.log(`living_test: ${n} checks passed`);
  } catch (e) { console.error(e.message); process.exitCode = 1; } finally { srv.kill(); }
})();
