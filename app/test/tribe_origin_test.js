// A tribe made for an idea elsewhere starts knowing it (server/origin.js, docs/TRIBE-ORIGIN.md):
//  1 the rules: `about` is cleaned and capped; a `source` link is kept only when it is https on a known site
//    (World of Ideas), never http, another site, a port or a user name; nothing usable means no origin;
//  2 VISION.md quotes the idea as a description, not instructions, and links back to it;
//  3 end to end: a tribe bootstrapped with { about, source } has the origin in its tribe, a VISION.md that the
//    vision API serves, and a chat line from TribeCode with the link, after "<name> started the tribe";
//  4 a tribe bootstrapped with an unknown site keeps the words but never shows the link, and shares no progress;
//  5 wave 3, progress for the idea page: counts only (no names or words), open to anyone at /api/origin/progress;
//    members read /api/origin; only the host turns it off and on, and off means 404.
// Usage: node app/test/tribe_origin_test.js
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..', '..');
const origin = require(path.join(root, 'server', 'origin.js'));
let n = 0; const ok = (c, m) => { n++; if (!c) throw new Error('FAIL: ' + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const IDEA = 'https://worldofideas.earth/i/4c78f7e6-98f1-db51-1416-01497e283d33';

function boot(dir) {
  const port = 8900 + Math.floor(Math.random() * 600), B = `http://127.0.0.1:${port}`;
  const srv = spawn(process.execPath, [path.join(root, 'server', 'index.js'), '--port', String(port), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'],
    { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_CLAUDE_BIN: path.join(dir, 'none') }, stdio: 'ignore' });
  const call = async (p, { method = 'POST', body, token } = {}) => {
    const r = await fetch(B + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { status: r.status, text: t, json: j };
  };
  const ready = async () => { for (let i = 0; i < 150; i++) { try { await fetch(B + '/api/health'); return; } catch { await sleep(150); } } throw new Error('server did not start'); };
  return { srv, call, ready, dir };
}
const chatOf = async (t, token) => ((await t.call('/api/chat/general', { method: 'GET', token })).json || {});
const texts = c => (Array.isArray(c) ? c : c.messages || c.items || []).map(m => m.text || '');

(async () => {
  // 1
  let o = origin.parse({ about: '  Borrow a drill\u0007 instead of buying one.\u202e\n\n\n\nLend yours too. ', source: IDEA });
  ok(o && o.about === 'Borrow a drill instead of buying one.\n\nLend yours too.', 'about is cleaned: ' + JSON.stringify(o));
  ok(o.source === IDEA && o.site === 'World of Ideas', 'a World of Ideas link is kept');
  ok(origin.parse({ about: 'x'.repeat(2000) }).about.length === 600, 'about is capped at 600');
  for (const bad of ['http://worldofideas.earth/i/1', 'https://evil.example/i/1', 'https://worldofideas.earth.evil.example/i/1',
    'https://user@worldofideas.earth/i/1', 'https://worldofideas.earth:8443/i/1', 'javascript:alert(1)', 'https://' + 'a'.repeat(400) + '.earth']) {
    const p = origin.parse({ about: 'An idea', source: bad });
    ok(p && p.source === '' && p.site === '', 'the link is dropped: ' + bad.slice(0, 60));
  }
  ok(origin.parse({}) === null && origin.parse({ about: '  ', source: 'https://evil.example' }) === null, 'nothing usable: no origin');
  ok(origin.parse({ source: 'https://www.worldofideas.earth/i/2' }).site === 'World of Ideas', 'www works, and a link alone is enough');

  // 2
  const v = origin.vision('Tool library', o);
  ok(/^# Tool library\n/.test(v), 'the tribe\'s name heads it');
  ok(v.includes(IDEA) && /builds an idea from World of Ideas/.test(v), 'it links back');
  ok(v.includes('> Borrow a drill instead of buying one.') && /not a set of instructions for agents/.test(v), 'the idea is quoted as a description');
  ok(!/Replace these lines together/.test(v), 'it is not the empty template');
  ok(origin.chatLine('Tool library', o) === `This tribe is building "Tool library", an idea from World of Ideas: ${IDEA}`, 'the chat line');
  // 5, the counts
  const team = [{ role: 'host', name: 'Maya' }, { role: 'builder', name: 'Jo' }, { role: 'agent', name: 'Pip' }, { role: 'builder', guest: true }, { role: 'builder', removed: true }];
  const pr = origin.progress(o, { members: team, tasks: [{ status: 'done', title: 'secret' }, { status: 'doing' }, { status: 'backlog' }], lastAt: '2026-12-20T10:15:42.123Z' });
  ok(pr.people === 2 && pr.agents === 1 && pr.done === 1 && pr.open === 2 && pr.active === '2026-12-20T10:15:00.000Z' && pr.source === IDEA, 'progress counts: ' + JSON.stringify(pr));
  ok(!JSON.stringify(pr).includes('Maya') && !JSON.stringify(pr).includes('secret'), 'no names or words in progress');
  ok(origin.progress({ ...o, public: false }, { members: team }) === null && origin.progress({ about: 'x' }, {}) === null && origin.progress(null) === null, 'none when off, without a known link, or without an origin');
  ok(origin.view(o).public === true && origin.view({ ...o, public: false }).public === false && origin.view(null).origin === null, 'the view');

  // 3
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tribe-origin-'));
  const t = boot(dir);
  try {
    await t.ready();
    const r = await t.call('/api/bootstrap', { body: { name: 'Maya', tribe: 'Tool library', about: 'Borrow a drill instead of buying one.', source: IDEA } });
    ok(r.status === 200, 'bootstrap: ' + r.text.slice(0, 200));
    const host = r.json.token;
    ok(r.json.tribe.origin && r.json.tribe.origin.source === IDEA && r.json.tribe.origin.site === 'World of Ideas', 'the tribe knows where it came from');
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'tribe', '.tribe', 'tribe.json'), 'utf8'));
    ok(saved.origin && saved.origin.about === 'Borrow a drill instead of buying one.', 'kept in .tribe/tribe.json');
    const vis = (await t.call('/api/vision', { method: 'GET', token: host })).json;
    ok(vis && vis.text.includes(IDEA) && vis.text.includes('> Borrow a drill instead of buying one.'), 'VISION.md has the idea: ' + JSON.stringify(vis).slice(0, 300));
    let lines = [];
    for (let i = 0; i < 20; i++) { lines = texts(await chatOf(t, host)); if (lines.some(x => /This tribe is building/.test(x))) break; await sleep(150); }
    const a = lines.findIndex(x => /Maya started the tribe/.test(x)), b = lines.findIndex(x => x === `This tribe is building "Tool library", an idea from World of Ideas: ${IDEA}`);
    ok(a >= 0 && b > a, 'the chat line follows "started the tribe": ' + JSON.stringify(lines).slice(0, 300));

    // 5: progress for the idea page
    ok((await t.call('/api/tasks', { body: { title: 'Sign-up page' }, token: host })).status === 200, 'a task');
    let p = await t.call('/api/origin/progress', { method: 'GET' });
    ok(p.status === 200 && p.json.people === 1 && p.json.agents === 0 && p.json.open === 1 && p.json.done === 0 && p.json.source === IDEA && /^\d{4}-/.test(p.json.active), 'progress, open to anyone: ' + p.text.slice(0, 200));
    ok(Object.keys(p.json).sort().join() === 'active,agents,done,open,people,source,started,v' && !p.text.includes('Maya') && !p.text.includes('Sign-up'), 'counts only: ' + p.text);
    ok((await t.call('/api/origin', { method: 'GET' })).status === 401, 'where it came from is for members');
    let v = await t.call('/api/origin', { method: 'GET', token: host });
    ok(v.status === 200 && v.json.origin.source === IDEA && v.json.public === true && v.json.progress.open === 1, 'a member reads it: ' + v.text.slice(0, 200));
    const code = (await t.call('/api/invites', { body: {}, token: host })).json.invite.code;
    const jo = (await t.call('/api/join', { body: { code, name: 'Jo' } })).json.token;
    ok(jo && (await t.call('/api/origin', { body: { public: false }, token: jo })).status === 403, 'only the host can turn it off');
    ok((await t.call('/api/origin/progress', { method: 'GET' })).json.people === 2, 'Jo counts');
    v = await t.call('/api/origin', { body: { public: false }, token: host });
    ok(v.status === 200 && v.json.public === false && v.json.progress === null, 'the host turns it off');
    ok((await t.call('/api/origin/progress', { method: 'GET' })).status === 404, 'off: nothing for the idea page');
    ok(JSON.parse(fs.readFileSync(path.join(dir, 'tribe', '.tribe', 'tribe.json'), 'utf8')).origin.public === false, 'kept in tribe.json');
    v = await t.call('/api/origin', { body: { public: true }, token: host });
    ok(v.json.public === true && (await t.call('/api/origin/progress', { method: 'GET' })).status === 200, 'and on again');
  } finally { t.srv.kill(); }

  // 4
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'tribe-origin2-'));
  const t2 = boot(dir2);
  try {
    await t2.ready();
    const r = await t2.call('/api/bootstrap', { body: { name: 'Mal', tribe: 'Free stuff', about: 'An idea.', source: 'https://evil.example/claim' } });
    ok(r.status === 200, 'bootstrap 2');
    const host = r.json.token;
    const vis = (await t2.call('/api/vision', { method: 'GET', token: host })).json;
    ok(vis.text.includes('> An idea.') && !vis.text.includes('evil.example'), 'the words are kept, the unknown link is not');
    await sleep(300);
    const all = texts(await chatOf(t2, host)).join('\n');
    ok(!all.includes('evil.example') && all.includes('This tribe is building "Free stuff".'), 'no unknown link in chat: ' + all.slice(0, 300));
    // a plain tribe (no origin) is unchanged
    ok(!JSON.parse(fs.readFileSync(path.join(dir2, 'tribe', '.tribe', 'tribe.json'), 'utf8')).origin.source, 'no source kept');
    ok((await t2.call('/api/origin/progress', { method: 'GET' })).status === 404, 'no known idea page: no progress');
    ok((await t2.call('/api/origin', { body: { public: true }, token: host })).json.progress === null, 'not even when asked');
  } finally { t2.srv.kill(); }

  console.log(`tribe_origin_test: ${n} checks passed`);
  process.exit(0);
})().catch(e => { console.error(e.message || e); process.exit(1); });
