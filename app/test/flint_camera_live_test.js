// Flint's camera (docs/FLINT-CAMERA.md), on a real tribe server with a real repo and, when the computer has one, a real
// headless browser: the host's Claude works in a separate review copy (its files out to a folder and back as one version,
// never the live app), photographs the copy beside the live app and posts it as Flint; "@flint try …" becomes a job for
// the host's Claude, and scripts/claude-helper.js (--dry) carries it through to a copy up for review; AI helpers post
// pictures over MCP (snap_preview gives the pictures back to the AI) and an invited AI's pictures follow the chat rule.
// Usage: node app/test/flint_camera_live_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 8300 + Math.floor(Math.random() * 300), B = `http://127.0.0.1:${PORT}`;
const PNG1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';   // 1×1
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flintcam-'));
  const repo = path.join(dir, 'repo'); fs.mkdirSync(repo);
  fs.writeFileSync(path.join(repo, 'index.html'), '<!doctype html><body style="margin:0;background:#1d2433;color:#fff"><h1 id=t>Theater</h1></body>\n'); fs.writeFileSync(path.join(repo, 'keep.txt'), 'keep');
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: repo }).toString().trim(); g('init', '-q', '-b', 'main'); g('add', '-A'); g('commit', '-qm', 'one');
  const env = { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_TEST_TRIBE: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1' };
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9', '--repo', repo], { env, stdio: 'ignore' });
  try {
    for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); break; } catch { await sleep(150); } }
    const host = (await (await fetch(B + '/api/bootstrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Campton' }) })).json()).token;
    assert.ok(host, 'host bootstrapped');
    const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + host };
    const pj = await (await fetch(B + '/api/projects', { headers: H })).json(); const pid = (Array.isArray(pj) ? pj : pj.projects)[0].id; H['X-Project'] = pid;
    const code = (await (await fetch(B + '/api/invites', { method: 'POST', headers: H, body: '{}' })).json()).invite.code;
    const dtk = (await (await fetch(B + '/api/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, name: 'Dani' }) })).json()).token;
    const D = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + dtk, 'X-Project': pid };
    const call = async (hd, p, m = 'GET', body) => { const r = await fetch(B + '/api' + p, { method: m, headers: hd, ...(body ? { body: JSON.stringify(body) } : {}) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, t }; };
    const msgs = async () => ((await (await fetch(B + '/api/chat/general?limit=60', { headers: H })).json()).messages || []);
    const mainSha = g('rev-parse', 'main');

    // the host's own Claude (scripts/claude-helper.js joins the same way)
    const hr = await (await fetch(B + '/api/host/claude-helper', { method: 'POST' })).json(); assert.ok(hr.token, 'the host helper joins: ' + JSON.stringify(hr));
    const C = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + hr.token, 'X-Project': pid };
    const mcp = async (tk, name, args = {}) => { const j = await (await fetch(B + '/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: 'Bearer ' + tk }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })).json(); return j.result; };

    // 1. a separate version: the copy's files out to a folder, changed, and back as ONE version on the copy's line
    let r = await call(C, `/projects/${pid}/reviews`, 'POST', { title: 'Bigger title' }); assert.equal(r.s, 200, r.t);
    const id = r.j.id, [, k, sl] = id.split('/'), mk = `/projects/${pid}/living/makes/${k}/${sl}`;
    r = await call(C, mk + '/files'); assert.equal(r.s, 200, r.t);
    assert.deepEqual(r.j.files.map(f => f.path).sort(), ['index.html', 'keep.txt'], 'the copy has the live app\'s files');
    const before = g('for-each-ref', '--format=%(objectname)', `refs/heads/${id}`);
    r = await call(C, mk + '/files', 'POST', { message: 'Flint tried: bigger title', files: [
      { path: 'index.html', text: '<!doctype html><body style="margin:0;background:#F26B1D;color:#000"><h1 id=t style="font-size:96px">THEATER</h1></body>\n' },
      { path: 'art/dot.png', b64: PNG1 }, { path: 'keep.txt', remove: true }] });
    assert.equal(r.s, 200, r.t); assert.equal(r.j.saved, true); assert.equal(r.j.files, 3);
    assert.equal(g('rev-list', '--count', `${before}..refs/heads/${id}`), '1', 'one version for the whole change');
    assert.match(g('log', '-1', '--format=%s', `refs/heads/${id}`), /Flint tried: bigger title/);
    assert.equal(g('show', `refs/heads/${id}:art/dot.png`, '--format=').length > 0, true);
    assert.equal(g('rev-parse', 'main'), mainSha, 'the live app never moves'); assert.ok(fs.existsSync(path.join(repo, 'keep.txt')), 'the live files never change');
    r = await call(D, mk + '/files'); assert.ok([403, 404].includes(r.s), 'only its maker reads the working folder');
    r = await call(C, mk + '/files', 'POST', { files: [{ path: '../evil', text: 'x' }] }); assert.equal(r.s, 400, 'paths stay inside');
    r = await call(C, mk + '/files', 'POST', { files: [{ path: '.env', text: 'x' }] }); assert.equal(r.s, 403, 'key files are never written');

    // 2. the camera
    const cam = (await call(H, '/snap')).j; assert.ok(Array.isArray(cam.devices));
    r = await call(D, '/snap', 'POST', { target: id }); assert.equal(r.s, 404, 'a copy nobody shared is not photographed for others: ' + r.t);
    r = await mcp(hr.token, 'post_image', { data: 'data:image/png;base64,' + PNG1, caption: 'A dot' }); assert.ok(!r.isError, JSON.stringify(r));
    let last = (await msgs()).pop(); assert.equal(last.by, hr.agent.id); assert.equal(last.media && last.media.kind, 'image'); assert.equal(last.text, 'A dot');
    assert.equal((await fetch(B + `/api/chat/general/media/${last.media.file}`, { headers: H })).status, 200, 'the picture is served');
    r = await mcp(hr.token, 'post_image', { data: Buffer.from('<svg/>').toString('base64'), mime: 'image/png' }); assert.ok(r.isError, 'a file that is not the picture it says is refused');
    // an invited AI that nobody addressed: its picture goes to its owner, privately (chat is for people)
    const inv = (await call({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + dtk }, '/invite-agent', 'POST', { kind: 'claude', preset: 'build' })).j;
    if (inv && inv.token) {
      r = await mcp(inv.token, 'post_image', { data: PNG1, caption: 'Nova’s sketch' }); assert.ok(!r.isError, JSON.stringify(r)); assert.match(r.content[0].text, /privately/);
      assert.ok(!(await msgs()).some(m => m.text === 'Nova’s sketch'), 'not in the channel');
    } else console.log('  (no invited AI in this build: skipped the private-picture check)');

    if (cam.browser) {
      // the copy beside the live app, posted as Flint, in reply to the ask
      r = await call(C, '/snap', 'POST', { target: id, compare: true, as: 'flint', replyTo: { id: 'abc', by: 'x', text: 'try a bigger title' }, caption: 'Bigger title, orange stage.' });
      assert.equal(r.s, 200, r.t); assert.equal(r.j.images.length, 2); assert.deepEqual(r.j.images.map(i => i.label), ['Live', 'Copy']);
      assert.ok(r.j.images.every(i => i.w === 1280 && i.h === 800), 'computer size');
      last = (await msgs()).pop(); assert.equal(last.by, 'flint', 'posted as Flint'); assert.equal(last.ai, true); assert.equal(last.images.length, 2); assert.match(last.text, /Bigger title, orange stage\.\nLeft: live · Right: copy/);
      const pic = Buffer.from(await (await fetch(B + `/api/chat/general/media/${last.images[1].file}`, { headers: H })).arrayBuffer());
      assert.equal(pic.readUInt32BE(0), 0x89504e47, 'a real PNG');
      // the copy really is the orange one: sample the middle-left of both pictures (decoded by server/visuals.js)
      const live = Buffer.from(await (await fetch(B + `/api/chat/general/media/${last.images[0].file}`, { headers: H })).arrayBuffer());
      const { decodePng } = require(ROOT + '/server/visuals.js');
      if (decodePng) { const px = (b) => { const d = decodePng(b); const o = (400 * d.w + 600) * 4; return [d.rgba[o], d.rgba[o + 1], d.rgba[o + 2]]; }; const [lr] = px(live), [cr, cg] = px(pic); assert.ok(cr > 200 && cg < 140, `copy is orange (${px(pic)})`); assert.ok(lr < 80, `live is dark (${px(live)})`); }
      // a flipbook on a phone, kept for the AI only (post: false), and the pictures come back to the AI over MCP
      r = await mcp(hr.token, 'snap_preview', { target: id, device: 'phone', frames: [200, 1200], post: false });
      assert.ok(!r.isError, JSON.stringify(r).slice(0, 300)); assert.match(r.content[0].text, /Not posted/);
      const imgs = r.content.filter(c => c.type === 'image'); assert.equal(imgs.length, 2); assert.equal(Buffer.from(imgs[0].data, 'base64').readUInt32BE(16), 390, 'phone width');
    } else console.log('  (no Chromium-family browser here: skipped the real screenshots)');

    // 3. "@flint try …" is a job for the host's Claude, not a card; the helper (--dry) takes it to a copy up for review
    await call(C, '/pets/thinking');   // the host's Claude is running
    r = await call(D, '/chat/general', 'POST', { text: '@flint try a gold curtain in a separate copy' }); assert.equal(r.s, 200, r.t);
    await sleep(300);
    assert.ok((await msgs()).some(m => m.by === 'flint' && /separate copy, so the live app stays exactly as it is/.test(m.text)), 'Flint says it will try it in a copy');
    assert.ok(!(await msgs()).some(m => m.vote && /gold curtain/i.test(m.vote.q || '')), 'no request card for a try');
    const helper = spawn(process.execPath, [ROOT + '/scripts/claude-helper.js', '--port', String(PORT), '--once', '--dry'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = ''; helper.stdout.on('data', d => { out += d; }); helper.stderr.on('data', d => { out += d; });
    const code2 = await new Promise(res => { const t = setTimeout(() => { helper.kill(); res('timeout'); }, 90_000); helper.on('close', c => { clearTimeout(t); res(c); }); });
    assert.equal(code2, 0, 'the helper ran: ' + out);
    assert.match(out, /copy ready for review/, out);
    r = await call(H, `/projects/${pid}/reviews`); const tried = r.j.copies.find(c => /gold curtain/i.test(c.title));
    assert.ok(tried, 'the try is a review copy: ' + JSON.stringify(r.j.copies.map(c => c.title))); assert.equal(tried.status, 'open', 'up for review');
    assert.equal(tried.need, 2, 'Campton and Dani decide; AI helpers don\'t');
    assert.equal(g('rev-parse', 'main'), mainSha, 'still nothing on the live app');
    const chat = await msgs();
    assert.ok(chat.some(m => m.by === 'tribecode' && /put “Gold curtain” up for review/.test(m.text)), chat.map(m => m.text).join('\n'));
    if (cam.browser) assert.ok(chat.some(m => m.by === 'flint' && m.images && m.images.length === 2 && m.replyTo), 'Flint posted the copy beside the live app, in reply');

    // 4. "@flint show me the app" is a screenshot job (the helper above re-keyed the host's Claude: join again)
    C.Authorization = 'Bearer ' + (await (await fetch(B + '/api/host/claude-helper', { method: 'POST' })).json()).token;
    await call(C, '/pets/thinking');
    r = await call(D, '/chat/general', 'POST', { text: '@flint show me the app on a phone' }); assert.equal(r.s, 200);
    await sleep(200);
    const th = (await call(C, '/pets/thinking')).j; const sj = (th.jobs || []).find(j => j.kind === 'snap'); assert.ok(sj, 'a snap job: ' + JSON.stringify(th.jobs));
    r = await call(C, '/pets/say', 'POST', { job: sj.job, text: 'Done.' }); assert.equal(r.s, 200, r.t); assert.equal(r.j.message.by, 'flint');
    r = await call(C, '/pets/say', 'POST', { job: sj.job, text: 'again' }); assert.equal(r.s, 410, 'a job ends once');
    console.log('flint_camera_live_test: passed' + (cam.browser ? ` (with ${cam.browser})` : ' (no browser)'));
  } finally { srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
