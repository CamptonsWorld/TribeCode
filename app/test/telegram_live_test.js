// Flint in a Telegram group (docs/TELEGRAM.md, server/telegram.js), against a fake Telegram on this computer:
// the host saves a bot token, the "Add to a group" link links the group, "@flint hi" there reaches the tribe and Flint's
// answer goes back as a reply, other talk stays private until Mirror is on, bots are ignored, and only the host or an
// admin can see or change any of it.
// Usage: node app/test/telegram_live_test.js
'use strict';
const assert = require('node:assert/strict');
const http = require('node:http');
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 7690 + Math.floor(Math.random() * 40), B = `http://127.0.0.1:${PORT}`;
const TOKEN = '123456789:AAFakeTokenForTheTribeCodeTestsOnly_x';
const OUT = process.env.TRIBE_SHOTS_DIR || '';
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---- a tiny fake Telegram Bot API ----
const BOT = { id: 999, is_bot: true, first_name: 'Flint', username: 'UCPSFlintBot', can_read_all_group_messages: true };
const updates = [], sent = []; let next = 1, tgMsg = 500;
const push = u => updates.push({ update_id: next++, ...u });
const fake = http.createServer((req, res) => {
  let body = ''; req.on('data', d => { body += d; }); req.on('end', async () => {
    const m = /^\/bot([^/]+)\/(\w+)$/.exec(req.url) || [], j = body ? JSON.parse(body) : {};
    const ok = result => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: true, result })); };
    if (m[1] !== TOKEN) { res.writeHead(401, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ ok: false, error_code: 401, description: 'Unauthorized' })); }
    if (m[2] === 'getMe') return ok(BOT);
    if (m[2] === 'setMyCommands' || m[2] === 'sendChatAction') return ok(true);
    if (m[2] === 'sendMessage') { const out = { message_id: ++tgMsg, chat: { id: j.chat_id }, text: j.text }; sent.push({ ...j, message_id: out.message_id }); return ok(out); }
    if (m[2] === 'getUpdates') {
      for (let i = 0; i < 10 && !updates.some(u => u.update_id >= (j.offset || 0)); i++) await sleep(100);
      return ok(updates.filter(u => u.update_id >= (j.offset || 0)));
    }
    ok(true);
  });
});

(async () => {
  await new Promise(r => fake.listen(0, '127.0.0.1', r));
  const API = `http://127.0.0.1:${fake.address().port}`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'telegram-'));
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_TELEGRAM_API: API }, stdio: 'ignore' });
  for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); break; } catch { await sleep(150); } }
  try {
    const boot = await (await fetch(B + '/api/bootstrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Camp' }) })).json();
    const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + boot.token };
    const call = async (hd, p, m = 'GET', body) => { const r = await fetch(B + '/api' + p, { method: m, headers: hd, ...(body ? { body: JSON.stringify(body) } : {}) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, t }; };
    const until = async (fn, what, ms = 8000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error('timed out waiting for ' + what); await sleep(150); } };

    // a friend who isn't the host can't see or change it
    const code = (await call(H, '/invites', 'POST', {})).j.invite.code;
    const sam = (await call({ 'Content-Type': 'application/json' }, '/join', 'POST', { code, name: 'Sam' })).j;
    let r = await call({ ...H, Authorization: 'Bearer ' + sam.token }, '/telegram');
    assert.equal(r.s, 403, 'a builder is refused: ' + r.t);

    r = await call(H, '/telegram'); assert.equal(r.s, 200, r.t); assert.equal(r.j.on, false);
    r = await call(H, '/telegram', 'PUT', { token: 'nope' }); assert.equal(r.s, 400, 'a malformed token is refused: ' + r.t);
    r = await call(H, '/telegram', 'PUT', { token: '123456789:AAWrongTokenWrongTokenWrongTokenWrong' }); assert.equal(r.s, 400, 'a token Telegram refuses is refused: ' + r.t);
    r = await call(H, '/telegram', 'PUT', { token: TOKEN }); assert.equal(r.s, 200, r.t);
    assert.equal(r.j.bot.username, 'UCPSFlintBot'); assert.ok(!JSON.stringify(r.j).includes(TOKEN), 'the token never comes back');
    const linkCode = new URL(r.j.addLink).searchParams.get('startgroup'); assert.ok(linkCode, r.j.addLink);
    assert.ok(!fs.readFileSync(dir + '/tribe/.tribe/telegram.json', 'utf8').includes(TOKEN), 'the token is not in the settings file');

    // "Add to a group": Telegram adds the bot, then sends /start@bot <code> in the group
    const G = { id: -100123, type: 'supergroup', title: 'UCPS Leadership' };
    const jen = { id: 42, is_bot: false, first_name: 'Jen' };
    push({ my_chat_member: { chat: G, from: jen, new_chat_member: { status: 'member', user: BOT } } });
    push({ message: { message_id: 1, chat: G, from: jen, text: '/start@UCPSFlintBot wrong' } });
    push({ message: { message_id: 2, chat: G, from: jen, text: `/start@UCPSFlintBot ${linkCode}` } });
    const st = await until(async () => { const x = await call(H, '/telegram'); return x.j.chat ? x.j : null; }, 'the group to link');
    assert.equal(st.chat.title, 'UCPS Leadership'); assert.equal(st.pending.length, 0);
    await until(() => sent.some(s => s.chat_id === G.id && /I'm Flint/.test(s.text)), 'Flint to say hi in the group');
    const ch = st.channel;
    const chat = async () => (await call(H, `/chat/${ch}`)).j.messages;

    // "@flint hi" reaches the tribe as Jen (Telegram), and Flint's answer goes back as a reply
    push({ message: { message_id: 10, chat: G, from: jen, text: '@flint hi' } });
    const q = await until(async () => (await chat()).find(x => x.via === 'telegram' && /@flint hi/.test(x.text)), 'the question in the tribe');
    const people = (await call(H, '/members')).j; const list = Array.isArray(people) ? people : people.members || [];
    const jenM = list.find(x => x.id === q.by); assert.ok(jenM && /Jen \(Telegram\)/.test(jenM.name), 'Jen joined as Jen (Telegram): ' + JSON.stringify(jenM));
    const ans = await until(async () => (await chat()).find(x => x.by === 'flint' && x.replyTo && x.replyTo.id === q.id), 'Flint to answer in the tribe');
    const back = await until(() => sent.find(s => s.reply_parameters && s.reply_parameters.message_id === 10), 'the answer in Telegram');
    assert.equal(back.text, ans.text);

    // /flint and a reply to the bot also count; plain talk stays in the group; bots are ignored
    push({ message: { message_id: 11, chat: G, from: jen, text: 'just chatting, nothing for the tribe' } });
    push({ message: { message_id: 12, chat: G, from: { id: 7, is_bot: true, first_name: 'Zippy' }, text: '@flint loop?' } });
    push({ message: { message_id: 13, chat: G, from: jen, text: '/flint what are we working on' } });
    await until(async () => (await chat()).find(x => x.via === 'telegram' && /@flint what are we working on/.test(x.text)), '/flint in the tribe');
    push({ message: { message_id: 14, chat: G, from: jen, text: 'thanks', reply_to_message: { message_id: back.message_id, from: BOT, text: back.text } } });
    await until(async () => (await chat()).find(x => x.via === 'telegram' && x.text === '@flint thanks'), 'a reply to the bot in the tribe');
    let all = await chat();
    assert.ok(!all.some(x => /just chatting/.test(x.text || '')), 'mentions only: plain talk stays in Telegram');
    assert.ok(!all.some(x => /loop\?/.test(x.text || '')), 'a bot is ignored');

    // a reply in the tribe to a Telegram message goes back to the group
    r = await call(H, `/chat/${ch}/send`, 'POST', { text: 'We are on the theater this week', replyTo: q.id });
    assert.equal(r.s, 200, r.t);
    await until(() => sent.find(s => s.text === 'Camp: We are on the theater this week' && s.reply_parameters && s.reply_parameters.message_id === 10), 'the tribe reply in Telegram');

    // Mirror: the group is told, then everything flows both ways
    // in Settings › Tribe & admin › Telegram: the bot, the group, and the Mirror switch
    const b = await chromium.launch();
    try {
      const pid = (await call(H, '/projects')).j.projects[0].id;
      const pg = await b.newPage({ viewport: { width: 1280, height: 860 } }); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
      await pg.addInitScript(([bb, t, p]) => { localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'Camp', onboarded: true, theme: 'dark', server: { url: bb, token: t }, checklist: { setup: true }, tour: { done: true } })); localStorage.setItem('tribecode.project:' + bb, p); localStorage.setItem('tribecode.intro.v1', 'seen'); }, [B, boot.token, pid]);
      await pg.goto(B + '/?skipIntro=1'); await pg.waitForFunction('window.TribeClient && TribeClient.connected() && window.TribeTelegram && window.TribeSettings', null, { timeout: 25000 }); await sleep(800);
      await pg.evaluate(() => TribeSettings.open('admin')); await pg.waitForSelector('#set-telegram .tg-mode', { timeout: 10000 });
      await pg.evaluate(() => document.querySelector('#set-telegram-row').scrollIntoView({ block: 'center' })); await sleep(300);
      const words = await pg.textContent('#set-telegram'); assert.ok(/@UCPSFlintBot/.test(words) && /UCPS Leadership/.test(words), words);
      if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await pg.screenshot({ path: path.join(OUT, 'telegram-settings.png') }); }
      await pg.click('[data-tg-mode="mirror"]'); await pg.waitForSelector('[data-tg-mode="mirror"].on', { timeout: 8000 });
      if (OUT) await pg.screenshot({ path: path.join(OUT, 'telegram-settings-mirror.png') });
      assert.deepEqual(errs, [], 'no page errors');
    } finally { await b.close(); }
    r = await call(H, '/telegram'); assert.equal(r.j.mode, 'mirror');
    await until(() => sent.find(s => /turned on mirroring/.test(s.text)), 'the mirror notice');
    push({ message: { message_id: 20, chat: G, from: jen, text: 'hello everyone' } });
    await until(async () => (await chat()).find(x => x.via === 'telegram' && x.text === 'hello everyone'), 'mirrored talk in the tribe');
    r = await call(H, `/chat/${ch}`, 'POST', { text: 'hi from the tribe' }); assert.equal(r.s, 200, r.t);
    await until(() => sent.find(s => s.text === 'Camp: hi from the tribe'), 'mirrored talk in Telegram');
    assert.equal(sent.filter(s => s.text === 'hello everyone' || /: hello everyone$/.test(s.text)).length, 0, 'what came from Telegram is not echoed back');

    // a test message, then unlink
    r = await call(H, '/telegram/test', 'POST', {}); assert.equal(r.s, 200, r.t);
    r = await call(H, '/telegram', 'PATCH', { unlink: true }); assert.equal(r.s, 200, r.t); assert.equal(r.j.chat, null);
    const n = sent.length; push({ message: { message_id: 30, chat: G, from: jen, text: '@flint still there?' } }); await sleep(1500);
    assert.ok(!(await chat()).some(x => /still there/.test(x.text || '')), 'an unlinked group reaches nothing'); assert.equal(sent.length, n);
    r = await call(H, '/telegram', 'PUT', { token: '' }); assert.equal(r.s, 200, r.t); assert.equal(r.j.on, false);
    console.log('telegram_live_test: passed');
  } finally { srv.kill(); fake.close(); }
})().catch(e => { console.error(e); process.exit(1); });
