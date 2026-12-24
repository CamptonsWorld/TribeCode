// "Write today's standup" and the project's What we know share the address /api/brain. The standup went to What we know,
// which answered "That isn't in Files.", and the app asked there whether the tribe's AI is on and never got an answer.
// Usage: node app/test/standup_test.js
'use strict';
const { spawn } = require('child_process'); const fs = require('fs'), os = require('os'), path = require('path');
const assert = require('node:assert/strict');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 6640 + Number(process.env.TRIBE_PORT_OFFSET || 0), B = `http://localhost:${PORT}`;
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'standup-')), env = { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1' };
  const ai = spawn('node', [ROOT + '/app/test/mock_ollama.js', String(PORT + 1)], { stdio: 'ignore' });
  const srv = spawn('node', [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ollama', `http://localhost:${PORT + 1}`], { env, stdio: 'ignore' });
  const api = async (p, method = 'GET', body, token) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body && JSON.stringify(body) }); return [r.status, await r.json().catch(() => ({}))]; };
  try {
    for (let i = 0; i < 120; i++) { try { if ((await fetch(B + '/api/health')).ok && (await fetch(`http://localhost:${PORT + 1}/api/tags`)).ok) break; } catch {} await new Promise(r => setTimeout(r, 100)); }
    const [, me] = await api('/bootstrap', 'POST', { name: 'Milo' }), H = me.token; assert.ok(H, 'the host is in');
    await api('/chat/general', 'POST', { text: 'I set up the board' }, H);

    const [llm, on] = await api('/llm', 'GET', null, H); assert.equal(llm, 200); assert.equal(on.online, true, 'the app asks here whether the AI is on');
    const [st, out] = await api('/brain/standup', 'POST', {}, H);
    assert.equal(st, 200, `the standup is written (${st} ${out.error || ''})`); assert.match(out.text, /Milo: set up the board/);
    assert.ok(fs.readdirSync(dir + '/tribe/brain').some(f => /^standup-\d{4}-\d\d-\d\d\.md$/.test(f)), 'and kept');
    const [, chat] = await api('/chat/general', 'GET', null, H); assert.ok(chat.messages.some(x => x.by === 'tribecode' && /Standup for/.test(x.text)), 'and posted in the chat');

    const [ks, know] = await api('/brain', 'GET', null, H); assert.equal(ks, 200); assert.ok(Array.isArray(know.links) && know.summary, 'What we know still answers at its address');
    const [gone] = await api('/brain/not-there', 'GET', null, H); assert.equal(gone, 404);
    console.log('standup_test: passed');
  } finally { srv.kill(); ai.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
