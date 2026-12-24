// Live check for docs/TRIBE-AGENTS-SEAMLESS.md wave 1: a real tribe server, a real invited agent over MCP. The agent reads
// the guide, makes its office look (the office shows it), turns a person's chat message into a task, and next_step works.
// Usage: node app/test/agentseam_live_test.js
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = 7800 + Math.floor(Math.random() * 400), B = `http://127.0.0.1:${PORT}`;
const api = async (p, method = 'GET', body, token) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`${p}: ${r.status} ${j.error || ''}`); return j; };
const mcp = async (token, method, params = {}) => { const j = await (await fetch(B + '/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: 'Bearer ' + token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).json(); if (j.error) throw new Error(JSON.stringify(j.error)); return j.result; };
const call = async (token, name, args = {}) => { const r = await mcp(token, 'tools/call', { name, arguments: args }); const s = r.content[0].text; let v; try { v = JSON.parse(s); } catch { v = s; } return { err: !!r.isError, v }; };

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tribe-seam-'));
  const srv = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js'), '--port', String(PORT), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1' }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 150)); } }
    const host = (await api('/bootstrap', 'POST', { name: 'Maya' })).token;
    const inv = await api('/invite-agent', 'POST', { kind: 'claude', preset: 'build' }, host);
    const key = inv.token;
    await mcp(key, 'initialize', { protocolVersion: '2025-06-18' });
    const names = (await mcp(key, 'tools/list')).tools.map(t => t.name);
    for (const k of ['next_step', 'my_look_options', 'my_look_set', 'task_from_message', 'get_guide']) assert.ok(names.includes(k), `${k} is listed`);

    const g = await call(key, 'get_guide', { name: 'agents' }); assert.ok(!g.err); assert.match(g.v, /Working in a tribe/);

    const set = await call(key, 'my_look_set', { look: { hair: 4, hairColor: 2 } }); assert.ok(!set.err, JSON.stringify(set.v));
    const off = await api('/office', 'GET', null, host);
    const desk = off.desks.find(d => d.owner); assert.ok(desk, 'the agent has a desk'); assert.equal(desk.look.hair, 4, 'the office shows the look it chose');

    const sent = await api('/chat/general/send', 'POST', { text: '@claude can the jump be higher?' }, host);
    const mid = sent.message ? sent.message.id : sent.id; assert.ok(mid, 'message id');
    const tk = await call(key, 'task_from_message', { id: mid, take: true }); assert.ok(!tk.err, JSON.stringify(tk.v));
    assert.equal(tk.v.task.title, 'can the jump be higher?');
    const again = await call(key, 'task_from_message', { id: mid }); assert.equal(again.v.already, true);
    const tasks = await api('/tasks', 'GET', null, host); const list = Array.isArray(tasks) ? tasks : tasks.tasks;
    assert.equal(list.filter(x => x.fromMessage && x.fromMessage.id === mid).length, 1, 'one linked task');

    const nx = await call(key, 'next_step'); assert.ok(!nx.err); assert.ok(typeof nx.v.do === 'string');
    console.log('agentseam_live_test: passed');
  } finally { srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
