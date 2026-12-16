// Changes: what every AI helper changed, in one list (server/aichanges.js, wave 7 of
// docs/AI-HELPERS-AND-OVERSIGHT.md):
//  1 nothing yet: an empty list, and the helper is still listed;
//  2 an AI's save that goes straight in shows as "in", with the helper, its person, the project and the version;
//     a person's own save does not show;
//  3 when changes wait for an OK, the AI's save shows as "waiting"; after a lead asks for changes it is "back";
//  4 "new since you last looked" counts per person, and resets when they have looked;
//  5 filters by helper and by project; another member sees the same list; an outsider sees nothing.
// Usage: node app/test/aichanges_test.js
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..', '..');
let n = 0; const ok = (c, m) => { n++; if (!c) throw new Error('FAIL: ' + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tribe-aichanges-')), port = 8900 + Math.floor(Math.random() * 300), B = `http://127.0.0.1:${port}`;
  const srv = spawn(process.execPath, [path.join(root, 'server', 'index.js'), '--port', String(port), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_CLAUDE_BIN: path.join(dir, 'none'), TRIBE_LIVING_SQUASH_MS: '1' }, stdio: 'ignore' });
  let PID = '';
  const call = async (p, { method = 'POST', body, token } = {}) => { const r = await fetch(B + p, { method, headers: { 'Content-Type': 'application/json', ...(PID ? { 'X-Project': PID } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { status: r.status, text: t, json: j }; };
  const tool = async (token, name, args) => JSON.stringify((await call('/mcp', { token, body: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args || {} } } })).json);
  const get = async (token, q = '') => (await call('/api/ai-changes' + q, { method: 'GET', token })).json;
  try {
    for (let i = 0; i < 100; i++) { try { await fetch(B + '/api/health'); break; } catch { await sleep(150); } }
    const host = (await call('/api/bootstrap', { body: { name: 'Maya' } })).json.token;
    const pid = (await call('/api/projects', { token: host, body: { name: 'Game' } })).json.project.id; PID = pid;
    fs.mkdirSync(path.join(dir, 'Game')); fs.writeFileSync(path.join(dir, 'Game', 'index.html'), '<h1>Game</h1>\n');
    ok((await call(`/api/projects/${pid}/folder`, { method: 'PUT', token: host, body: { path: '~/Game', gitInit: true } })).status === 200, 'the project has a folder');
    const inv = (await call('/api/invite-agent', { token: host, body: { kind: 'cursor', preset: 'own' } })).json;
    const ag = inv.agents.find(a => a.agentKind === 'cursor'), key = inv.token;
    await call('/mcp', { token: key, body: { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } } });

    // 1
    let r = await get(host);
    ok(Array.isArray(r.changes) && r.changes.length === 0 && r.fresh === 0, 'nothing yet: ' + JSON.stringify(r).slice(0, 200));
    ok(r.agents.some(a => a.id === ag.id && a.mine && a.ownerName === 'Maya' && a.counts.in === 0), 'the helper is listed with its person');

    // 2
    const w1 = await tool(key, 'code_write', { path: 'notes.txt', text: 'hello from the AI\n', message: 'Add notes' });
    ok(!/isError":true/.test(w1), 'the AI saved a file: ' + w1.slice(0, 300));
    await call('/api/code/file', { method: 'PUT', token: host, body: { path: 'mine.txt', text: 'by a person\n' } });
    for (let i = 0; i < 30; i++) { r = await get(host); if (r.changes.length) break; await sleep(200); }
    ok(r.changes.length === 1, 'one AI change, and the person\'s own save is not in the list: ' + JSON.stringify(r.changes).slice(0, 400));
    const c = r.changes[0];
    ok(c.state === 'in' && c.kind === 'version' && c.agent === ag.id && c.agentName === ag.name && c.ownerName === 'Maya' && c.project === pid && /^[0-9a-f]{40}$/.test(c.sha) && c.files >= 1, 'it went in, with who, whose, where and which version: ' + JSON.stringify(c));
    ok(r.agents.find(a => a.id === ag.id).counts.in === 1 && r.projects.length === 1, 'the helper\'s count and the project list follow');

    // 4 (before more changes)
    ok(r.seen === '' && r.fresh === 0, 'never looked: no "new" line yet');
    const s = await call('/api/ai-changes/seen', { token: host }); ok(s.status === 200 && s.json.seen, 'looked');

    // 3
    r = await call(`/api/projects/${pid}/living`, { method: 'PUT', token: host, body: { rule: 'nobody' } }); ok(r.status === 200, 'changes now wait for an OK');
    await sleep(20);
    const w2 = await tool(key, 'code_write', { path: 'notes.txt', text: 'hello again\nline two\n', message: 'More notes' });
    ok(!/isError":true/.test(w2), 'the AI saved again: ' + w2.slice(0, 300));
    let wt = null; for (let i = 0; i < 40; i++) { r = await get(host); wt = r.changes.find(x => x.kind === 'waiting'); if (wt) break; await sleep(200); }
    ok(wt && wt.state === 'waiting' && wt.agent === ag.id && wt.key && wt.files === 1 && wt.names.includes('notes.txt'), 'the AI\'s save waits for an OK: ' + JSON.stringify(r.changes).slice(0, 500));
    ok(r.changes[0].id === wt.id, 'newest first');
    ok(r.fresh === 1 && r.seen, 'one new change since Maya last looked');
    ok(r.agents.find(a => a.id === ag.id).counts.waiting === 1, 'the helper shows one waiting');
    const back = await call(`/api/projects/${pid}/living/waiting/${wt.key}/changes`, { token: host, body: { note: 'Shorter please' } }); ok(back.status === 200, 'a lead asks for changes: ' + back.text.slice(0, 200));
    r = await get(host); const bk = r.changes.find(x => x.kind === 'waiting');
    ok(bk && bk.state === 'back' && bk.note === 'Shorter please' && r.agents.find(a => a.id === ag.id).counts.back === 1, 'it shows as sent back, with the note: ' + JSON.stringify(bk));

    // 5
    ok((await get(host, '?agent=nobody')).changes.length === 0 && (await get(host, '?agent=' + ag.id)).changes.length === 2, 'filter by helper');
    ok((await get(host, '?project=nope')).changes.length === 0 && (await get(host, '?project=' + pid)).changes.length === 2, 'filter by project');
    const code = (await call('/api/invites', { token: host, body: {} })).json.invite.code, sam = (await call('/api/join', { body: { code, name: 'Sam' } })).json.token;
    r = await get(sam); ok(r.changes.length === 2 && r.seen === '' && r.agents.find(a => a.id === ag.id).mine === false, 'another member sees the same list, with their own "last looked"');
    ok((await call('/api/ai-changes', { method: 'GET' })).status === 401, 'members only');
    // wave 8: the helper can read the same list, and the calendar
    const mine = await tool(key, 'ai_changes', {});
    ok(/Add notes/.test(mine) && /went in|waiting for an OK/.test(mine) && !/isError":true/.test(mine), 'ai_changes shows the helper its own changes: ' + mine.slice(0, 300));
    ok(/Add notes/.test(await tool(key, 'ai_changes', { all: true })), 'and every AI\'s with all');
    ok(/Only an AI helper/.test(await tool(host, 'ai_changes', {})) || /error/.test(await tool(host, 'ai_changes', {})), 'a person uses the Changes view, not the tool');
    ok(/Nothing is coming up/.test(await tool(key, 'calendar_read', {})), 'calendar_read on an empty calendar');
    const day = new Date(Date.now() + 2 * 86400000).toISOString();
    ok(/Added/.test(await tool(key, 'calendar_add', { title: 'Demo day', start: day })), 'an event is added');
    ok(/Demo day/.test(await tool(key, 'calendar_read', { n: 5 })), 'calendar_read shows it');
    console.log(`aichanges_test: ${n} checks passed`);
  } finally { srv.kill(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }
})().catch(e => { console.error(e.message); process.exit(1); });
