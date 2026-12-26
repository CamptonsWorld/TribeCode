// Two people (or a person and an AI) in one file of the project: nobody's work gets lost (server/codefiles.js,
// app/ui/merge.js, docs/COPIES.md "Code files").
// Before this, saving a file wiped out what anybody else had changed in it since you opened it, without a word.
// Usage: node app/test/same_file_test.js
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { spawn, execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..', '..'), sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tribe-samefile-')), port = 8600 + Math.floor(Math.random() * 200) + Number(process.env.TRIBE_PORT_OFFSET || 0), B = `http://127.0.0.1:${port}`;
  const srv = spawn(process.execPath, [path.join(root, 'server', 'index.js'), '--port', String(port), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1' }, stdio: 'ignore' });
  let PID = '';
  const call = async (p, method, token, body) => { const r = await fetch(B + p, { method, headers: { 'Content-Type': 'application/json', ...(PID ? { 'X-Project': PID } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body && JSON.stringify(body) }); return { s: r.status, ...(await r.json().catch(() => ({}))) }; };
  const tool = async (token, name, args) => { const r = await call('/mcp', 'POST', token, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args || {} } }); return { bad: !!(r.result && r.result.isError), text: ((r.result && r.result.content) || []).map(c => c.text).join('\n') }; };
  const repo = path.join(dir, 'Game'), disk = f => fs.readFileSync(path.join(repo, f), 'utf8'), git = (...a) => execFileSync('git', a, { cwd: repo, encoding: 'utf8' });
  try {
    for (let i = 0; i < 100; i++) { try { await fetch(B + '/api/health'); break; } catch { await sleep(150); } }
    const maya = (await call('/api/bootstrap', 'POST', '', { name: 'Maya' })).token;
    PID = (await call('/api/projects', 'POST', maya, { name: 'Game' })).project.id;
    const PAGE = '<h1>Game</h1>\n<p>one</p>\n<p>two</p>\n<p>three</p>\n<p>four</p>\n';
    fs.mkdirSync(repo); fs.writeFileSync(path.join(repo, 'index.html'), PAGE); fs.writeFileSync(path.join(repo, 'win.txt'), 'a\r\nb\r\nc\r\n'); git('init', '-q'); git('add', '-A'); git('-c', 'user.name=Ann', '-c', 'user.email=a@example.com', '-c', 'core.autocrlf=false', 'commit', '-qm', 'Start');
    assert.equal((await call(`/api/projects/${PID}/folder`, 'PUT', maya, { path: '~/Game', gitInit: true })).s, 200);
    const code = (await call('/api/invites', 'POST', maya, {})).invite.code, sam = (await call('/api/join', 'POST', '', { code, name: 'Sam' })).token;
    const put = (who, p, text, more) => call('/api/code/file', 'PUT', who, { path: p, text, ...more }), read = async (who, p) => (await call('/api/code/file?path=' + p, 'GET', who)).text;

    // 1. different lines: both are in, and the one who saves second hears it
    const was = await read(maya, 'index.html'); assert.equal(was, PAGE);
    assert.equal((await put(sam, 'index.html', PAGE.replace('one', 'ONE by Sam'), { was })).s, 200);
    let r = await put(maya, 'index.html', PAGE.replace('four', 'FOUR by Maya'), { was });
    assert.deepEqual([r.s, r.together, r.by], [200, true, 'Sam']); assert.equal(r.text, PAGE.replace('one', 'ONE by Sam').replace('four', 'FOUR by Maya')); assert.equal(disk('index.html'), r.text);
    const both = r.text;

    // 2. the same line: nothing is saved until Maya picks, and she sees both
    await put(sam, 'index.html', both.replace('two', 'Sam’s two'), { was: both });
    r = await put(maya, 'index.html', both.replace('two', 'Maya’s two').replace('Game', 'Our game'), { was: both });
    assert.equal(r.s, 409); assert.deepEqual(r.clash, [{ key: 'c1', line: 3, mine: '<p>Maya’s two</p>', theirs: '<p>Sam’s two</p>' }]); assert.equal(r.by, 'Sam'); assert.match(disk('index.html'), /Sam’s two/); assert.doesNotMatch(disk('index.html'), /Our game/);
    const seen = r.seen, mine = both.replace('two', 'Maya’s two').replace('Game', 'Our game');
    r = await put(maya, 'index.html', mine, { was: both, picks: { c1: 'both' }, seen });
    assert.equal(r.s, 200); assert.equal(disk('index.html'), both.replace('Game', 'Our game').replace('<p>two</p>', '<p>Sam’s two</p>\n<p>Maya’s two</p>'));
    // somebody saved once more while she was picking: she is asked again, about what is there now
    const now = r.text; await put(sam, 'index.html', now.replace('three', 'Sam’s three'), { was: now });
    r = await put(maya, 'index.html', now.replace('three', 'Maya’s three'), { was: now }); const s1 = r.seen; assert.equal(r.s, 409);
    await put(sam, 'index.html', now.replace('three', 'Sam’s 3'), { was: disk('index.html') });
    r = await put(maya, 'index.html', now.replace('three', 'Maya’s three'), { was: now, picks: { c1: 'mine' }, seen: s1 }); assert.equal(r.s, 409); assert.equal(r.clash[0].theirs, '<p>Sam’s 3</p>');
    r = await put(maya, 'index.html', now.replace('three', 'Maya’s three'), { was: now, picks: { c1: 'mine' }, seen: r.seen }); assert.equal(r.s, 200); assert.match(disk('index.html'), /Maya’s three/); assert.doesNotMatch(disk('index.html'), /Sam’s 3/);

    // 3. deleted while she wrote; 4. a new file whose name is taken
    await put(maya, 'old.txt', 'x\n', { was: null }); assert.equal((await call('/api/code/file?path=old.txt', 'DELETE', sam)).removed, true);
    r = await put(maya, 'old.txt', 'x\ny\n', { was: 'x\n' }); assert.deepEqual([r.s, r.gone, r.by], [409, true, 'Sam']); assert.ok(!fs.existsSync(path.join(repo, 'old.txt')));
    assert.equal((await put(maya, 'old.txt', 'x\ny\n', { was: 'x\n', back: true })).s, 200); assert.equal(disk('old.txt'), 'x\ny\n');
    r = await put(sam, 'old.txt', '', { was: null }); assert.deepEqual([r.s, r.exists], [409, true]); assert.equal(disk('old.txt'), 'x\ny\n');
    assert.equal((await put(sam, 'new.txt', '', { was: null })).s, 200);

    // 5. a Windows file keeps its line ends: a text field hands back plain ones, and only one line changed
    await put(maya, 'win.txt', 'a\nB\nc\n', { was: 'a\r\nb\r\nc\r\n' }); assert.equal(disk('win.txt'), 'a\r\nB\r\nc\r\n'); assert.match(git('log', '-1', '--numstat', '--format=', '--', 'win.txt'), /^1\t1\twin\.txt/);
    // 6. a big file can be saved (the page says up to 1 MB, a quarter of that was the end)
    const big = 'const a = 1; // a line of code\n'.repeat(20000); assert.equal((await put(maya, 'big.js', big, { was: null })).s, 200); assert.equal((await put(maya, 'big.js', big + '// end\n', { was: big })).s, 200);

    // 7. an AI sends a whole file and says nothing about what it started from: that is the text it read last
    const inv = await call('/api/invite-agent', 'POST', maya, { kind: 'cursor', preset: 'own' }), key = inv.token; await call('/mcp', 'POST', key, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } });
    await put(maya, 'ai.txt', 'red\ngreen\nblue\npink\n', { was: null }); assert.match((await tool(key, 'code_read', { path: 'ai.txt' })).text, /green/);
    await put(sam, 'ai.txt', 'RED by Sam\ngreen\nblue\npink\n', { was: 'red\ngreen\nblue\npink\n' });
    let t = await tool(key, 'code_write', { path: 'ai.txt', text: 'red\ngreen\nblue\nPINK by the AI\n', message: 'Pink' }); assert.ok(!t.bad, t.text); assert.equal(disk('ai.txt'), 'RED by Sam\ngreen\nblue\nPINK by the AI\n');
    await tool(key, 'code_read', { path: 'ai.txt' }); await put(sam, 'ai.txt', 'RED by Sam\nSam’s green\nblue\nPINK by the AI\n', { was: disk('ai.txt') });
    t = await tool(key, 'code_write', { path: 'ai.txt', text: 'RED by Sam\nAI green\nblue\nPINK by the AI\n', message: 'Green' }); assert.ok(t.bad, 'the AI is told: ' + t.text); assert.match(t.text, /Sam changed the same lines of ai\.txt.*Read it again/); assert.match(disk('ai.txt'), /Sam’s green/);

    // 8. where changes wait for an OK, a person's own line starts from what is there now: it takes nobody's work back out
    const at = disk('ai.txt'); assert.equal((await call(`/api/projects/${PID}/living`, 'PUT', maya, { rule: 'leads' })).s, 200); await put(maya, 'ai.txt', at.replace('blue', 'Maya’s blue'), { was: at });
    r = await put(sam, 'ai.txt', at.replace('RED by Sam', 'red'), { was: at }); assert.deepEqual([r.s, r.waiting, r.together, r.by], [200, true, true, 'Maya']);
    assert.equal(git('diff', '--numstat', 'HEAD', 'people/sam', '--', 'ai.txt'), '1\t1\tai.txt\n', 'what waits is his one line'); assert.match(await read(sam, 'ai.txt'), /Maya’s blue/);

    // 9. "Send to the main copy" doesn't go over what somebody changed there since you began yours, unless you say so
    assert.equal((await call(`/api/projects/${PID}/living`, 'PUT', maya, { rule: 'everyone' })).s, 200); assert.equal((await call('/api/groupstyle', 'PUT', maya, { style: 'open', main: 'everyone' })).s, 200); const me = (await call('/api/me', 'GET', sam)).member, own = `people/${me.id}/ai.txt`;
    await put(sam, own, 'my own version\n', { was: null }); await sleep(1100); const main = disk('ai.txt'); await put(maya, 'ai.txt', main + 'last line\n', { was: main });
    r = await call('/api/code/send', 'POST', sam, { path: own }); assert.deepEqual([r.s, r.over, r.by], [409, true, 'Maya']); assert.match(disk('ai.txt'), /last line/);
    assert.equal((await call('/api/code/send', 'POST', sam, { path: own, over: true })).s, 200); assert.equal(disk('ai.txt'), 'my own version\n');
    console.log('ok  same_file: two people and an AI in one file, nobody’s lines get lost');
  } finally { srv.kill(); await sleep(200); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
