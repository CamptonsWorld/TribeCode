// The agents area on the server (docs/AGENTS-AREA.md):
//  1 handing out: several jobs in one call, each on the board for its agent, which hears about it; a line that can't be
//    given is reported and doesn't stop the rest; an agent itself can't hand out; an agent with only waiting jobs is
//    "idle" with a queue, and "working" once it starts one;
//  2 "See the change": an ask about waiting changes carries the key of those changes, in the office and in the fleet;
//  3 undo: takes back one version and keeps what came after; the agent's change shows as undone and the agent is told;
//    undoing the undo brings it back; the same lines changed since: refused, and no file is touched; the first version
//    can't be undone; only who may put back an earlier version may undo.
// Usage: node app/test/agents_area_test.js
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..', '..');
let n = 0; const ok = (c, m) => { n++; if (!c) throw new Error('FAIL: ' + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tribe-agentsarea-')), port = 8400 + Math.floor(Math.random() * 300), B = `http://127.0.0.1:${port}`;
  const srv = spawn(process.execPath, [path.join(root, 'server', 'index.js'), '--port', String(port), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_NO_REVEAL: '1', TRIBE_LIVING_SQUASH_MS: '1', TRIBE_VERSIONS_SAVE_MS: '300' }, stdio: 'ignore' });
  let PID = '';
  const call = async (p, { method = 'POST', body, token } = {}) => { const r = await fetch(B + p, { method, headers: { 'Content-Type': 'application/json', ...(PID ? { 'X-Project': PID } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }); const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch {} return { status: r.status, json, text }; };
  const tool = async (token, name, args) => JSON.stringify((await call('/mcp', { token, body: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args || {} } } })).json);
  const get = async (token, p) => (await call(p, { method: 'GET', token })).json;
  const G = path.join(dir, 'Game'), read = f => (fs.existsSync(path.join(G, f)) ? fs.readFileSync(path.join(G, f), 'utf8') : null);
  try {
    for (let i = 0; i < 100; i++) { try { await fetch(B + '/api/health'); break; } catch { await sleep(150); } }
    const host = (await call('/api/bootstrap', { body: { name: 'Maya' } })).json.token;
    const pid = (await call('/api/projects', { token: host, body: { name: 'Game' } })).json.project.id; PID = pid;
    fs.mkdirSync(G); fs.writeFileSync(path.join(G, 'index.html'), '<h1>Game</h1>\n');
    ok((await call(`/api/projects/${pid}/folder`, { method: 'PUT', token: host, body: { path: '~/Game', gitInit: true } })).status === 200, 'the project has a folder');
    const agent = async kind => { const inv = (await call('/api/invite-agent', { token: host, body: { kind, preset: 'own' } })).json, a = inv.agents.find(x => x.agentKind === kind);
      await call('/mcp', { token: inv.token, body: { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } } }); await tool(inv.token, 'my_lane'); return { id: a.id, key: inv.token }; };
    const cl = await agent('claude'), cu = await agent('cursor');
    const code = (await call('/api/invites', { token: host, body: { hours: 1, maxUses: 2, role: 'builder' } })).json.invite.code, sam = (await call('/api/join', { body: { code, name: 'Sam' } })).json.token;
    const row = async id => (await get(host, '/api/agents/fleet')).agents.find(a => a.id === id);

    // 1 handing out
    const open = (await call('/api/tasks', { token: host, body: { title: 'Sound when a flower opens' } })).json; const openId = (open.task || open).id;
    let r = await call('/api/agents/fleet/handout', { token: host, body: { items: [{ agent: cl.id, title: 'Build the title screen' }, { agent: cu.id, task: openId }, { agent: 'nobody', title: 'Lost' }, { agent: cu.id, title: '  ' }, { agent: cl.id, title: 'Add a start button' }] } });
    ok(r.status === 200 && r.json.given.length === 3 && r.json.failed.length === 2 && r.json.failed[0].i === 2 && r.json.failed[1].i === 3, 'three given, two reported: ' + r.text.slice(0, 400));
    const tasks = (await get(host, '/api/tasks')).tasks;
    ok(tasks.find(t => t.id === openId).assignee === cu.id && tasks.filter(t => t.assignee === cl.id).length === 2, 'they are on the board, for the right agent');
    ok(/Build the title screen/.test(await tool(cl.key, 'check_messages')), 'the agent hears about it');
    let a = await row(cl.id);
    ok(a.status === 'idle' && a.queue.map(t => t.title).join('|') === 'Build the title screen|Add a start button', 'two jobs waiting, in order, and not "working" yet: ' + JSON.stringify(a).slice(0, 400));
    await tool(cl.key, 'update_task', { id: a.queue[0].id, status: 'doing' });
    a = await row(cl.id); ok(a.status === 'working' && a.task.title === 'Build the title screen' && a.queue.length === 1, 'working once it starts one: ' + JSON.stringify(a).slice(0, 400));
    ok((await call('/api/agents/fleet/handout', { token: cl.key, body: { items: [{ agent: cu.id, title: 'x' }] } })).status === 403, 'an agent does not hand out work');
    ok((await call('/api/agents/fleet/handout', { token: host, body: { items: [] } })).status === 400 && (await call('/api/agents/fleet/handout', { token: host, body: { items: Array(31).fill({ agent: cl.id, title: 'x' }) } })).status === 400, 'nothing, or too much, is refused');

    // 3 undo
    const versions = async () => (await get(host, `/api/projects/${pid}/versions`)).list, changes = async tk => (await get(tk || host, '/api/ai-changes')).changes;
    const find = async t => { for (let i = 0; i < 40; i++) { const c = (await changes()).find(x => x.title === t); if (c) return c; await sleep(150); } throw new Error('no change ' + t); };
    await call('/api/code/file', { method: 'PUT', token: host, body: { path: 'readme.txt', text: 'by Maya\n' } }); for (let i = 0; i < 40 && !(await versions()).length; i++) await sleep(150);
    await tool(cl.key, 'code_write', { path: 'title.js', text: 'one\ntwo\nthree\n', message: 'Add the title screen' });
    const c1 = await find('Add the title screen'); ok(c1.state === 'in' && c1.canUndo === true, 'it went in and can be undone');
    await tool(cu.key, 'code_write', { path: 'style.css', text: 'body {}\n', message: 'Softer colors' }); await find('Softer colors');
    ok((await call(`/api/projects/${pid}/versions/${c1.sha}/undo`, { token: cl.key, body: {} })).status === 403 && read('title.js'), 'an agent does not undo by itself');
    r = await call(`/api/projects/${pid}/versions/${c1.sha}/undo`, { token: host, body: {} });
    ok(r.status === 200 && r.json.version, 'undone: ' + r.text.slice(0, 200));
    ok(read('title.js') === null && read('style.css') === 'body {}\n', 'only that change is gone');
    ok((await changes()).find(x => x.sha === c1.sha).state === 'undone' && (await changes()).length === 2, 'it shows as undone, and the undo is not an agent\'s change');
    ok(/took back your change/.test(await tool(cl.key, 'check_messages')), 'the agent is told');
    r = await call(`/api/projects/${pid}/versions/${r.json.version}/undo`, { token: host, body: {} });
    ok(r.status === 200 && read('title.js') === 'one\ntwo\nthree\n' && (await changes()).find(x => x.sha === c1.sha).state === 'in', 'undoing the undo brings it back');
    await call('/api/code/file', { method: 'PUT', token: host, body: { path: 'title.js', text: 'one\nTWO by Maya\nthree\n' } }); await sleep(900);
    const before = (await versions()).length;
    r = await call(`/api/projects/${pid}/versions/${c1.sha}/undo`, { token: host, body: {} });
    ok(r.status === 409 && /changed again since/.test(r.json.error) && read('title.js') === 'one\nTWO by Maya\nthree\n' && (await versions()).length - before <= 1, 'the same lines changed since: refused, nothing touched: ' + r.text.slice(0, 200));
    const all = await versions(), first = all[all.length - 1];
    r = await call(`/api/projects/${pid}/versions/${first.sha}/undo`, { token: host, body: {} }); ok(r.status === 409 && read('index.html'), 'the first version stays');
    ok((await call(`/api/projects/${pid}/versions/abc/undo`, { token: host, body: {} })).status >= 400, 'not a version');

    // 2 the key on an ask; and who may undo once changes wait for an OK
    ok((await call(`/api/projects/${pid}/living`, { method: 'PUT', token: host, body: { rule: 'nobody' } })).status === 200, 'changes now wait for an OK');
    await tool(cu.key, 'code_write', { path: 'rain.js', text: 'rain\n', message: 'Rain' });
    let w = null; for (let i = 0; i < 40 && !w; i++) { w = (await changes()).find(x => x.kind === 'waiting'); if (!w) await sleep(150); }
    ok(w && w.key && w.canDecide === true, 'it waits, and the host may decide');
    ok(w.title === 'Rain' && !w.bare, 'it carries what the agent wrote about it: ' + w.title);
    await tool(cu.key, 'code_write', { path: 'snow.js', text: 'snow\n' });
    let w2 = null; for (let i = 0; i < 40; i++) { w2 = (await changes()).find(x => x.kind === 'waiting'); if (w2.files === 2) break; await sleep(150); }
    ok(w2.bare === true && w2.names.includes('snow.js') && !/via/.test(w2.title), 'a save nobody described is told by its files: ' + JSON.stringify(w2));
    const style = (await changes()).find(x => x.title === 'Softer colors');
    r = await call(`/api/projects/${pid}/versions/${style.sha}/undo`, { token: host, body: {} });
    ok(style.canUndo === true && r.status === 200 && read('style.css') === null, 'whoever gives the OK may also take back: ' + r.text.slice(0, 160));
    let desk = null; for (let i = 0; i < 20; i++) { desk = (await get(host, '/api/office')).desks.find(d => d.id === cu.id); if (desk && (desk.asks || []).length) break; await sleep(200); }
    ok(desk && desk.asks[0].key === w.key, 'the ask on the desk names the change: ' + JSON.stringify(desk && desk.asks));
    ok((await get(host, '/api/agents/fleet')).next.find(x => x.kind === 'approval').key === w.key, 'and so does the next step');
    const forSam = (await changes(sam)).find(x => x.sha === c1.sha);
    r = await call(`/api/projects/${pid}/versions/${c1.sha}/undo`, { token: sam, body: {} });
    ok(forSam.canUndo === false && r.status === 403, 'a builder who may not change the main version can\'t undo: ' + r.text.slice(0, 160));
    ok((await call(`/api/projects/${pid}/versions/${c1.sha}/undo`, { body: {} })).status === 401, 'members only');
    console.log(`agents_area_test: ${n} checks passed`);
  } finally { srv.kill(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }
})().catch(e => { console.error(e.message); process.exit(1); });
