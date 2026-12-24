// The Messages window, Tribe ID, flat emoji and the raised tribe tile (docs/DM-WINDOW-PLAN.md, docs/DESIGN-PHILOSOPHY.md).
// Camp on a computer (1400x900) and Maya on a phone (390x844):
//   1. The People button sits in the bottom-left strip on the computer (not the top right) and in the top bar on the phone.
//   2. The tribe you are in is raised (lighter than the rail, 1px border, full-size face), not sunk.
//   3. Emoji use the flat "Tribe Emoji" font; it does not cover digits or check marks.
//   4. The button opens the Messages window: Chats and Friends, search, your Tribe ID with Copy and QR.
//   5. Add a friend by ID: a bad ID says so, an unknown one is saved on this device, Maya's stars her and opens her chat.
//   6. A message sent from the window is private (sealed), signed and checks out on both sides; the reply arrives live.
//   7. Call, Video, Share screen and Call notes are in the thread header.
//   8. The helper: four brains; "My ChatGPT" takes a pasted transfer block (no key) and the agent's chat opens.
//   9. The phone window is full screen, list then thread, with 36px targets; unread shows on the button.
// Usage: node app/test/msgwin_test.js      (MSGWIN_SHOTS=<folder> saves screenshots)
'use strict';
process.env.TRIBE_FEATURES_OFF ??= 'look';   // written for the classic look (docs/BATCH-TESTING.md)
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SHOTS = process.env.MSGWIN_SHOTS || '';
const ok = m => console.log('ok ', m);

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'msgwin-'));
  const PORT = 8440 + Number(process.env.TRIBE_PORT_OFFSET || 0), B = `http://localhost:${PORT}`;
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'],
    { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_NO_GH: '1' }, stdio: 'ignore' });
  // The Tribe ID needs WebCrypto Ed25519 (Chrome 137 and later). Playwright's own Chromium can be older (1.49 ships 131,
  // where an ID can't be made and the window says so), so use the machine's Chrome when there is one, as the Python
  // tests do (/usr/bin/google-chrome on GitHub's Ubuntu machines).
  const SYS = '/usr/bin/google-chrome';
  const b = await chromium.launch(fs.existsSync(SYS) ? { executablePath: SYS } : {}); const errs = [];
  const shot = async (pg, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
  try {
    for (let i = 0; i < 160; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch {} await sleep(150); }
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] }); const host = await ctx.newPage();
    host.on('pageerror', e => errs.push('host: ' + e));
    await host.addInitScript("if(!localStorage.getItem('tribecode.settings.v1'))localStorage.setItem('tribecode.settings.v1',JSON.stringify({name:'Camp',onboarded:true,tour:{done:true}}))");
    await host.goto(B + '/?skipIntro=1'); await host.waitForFunction('window.TribeClient && TribeClient.connected() && TribeClient.state().me && window.TribeMessages && window.TribeID', null, { timeout: 40000 });
    const htok = await host.evaluate('TribeStore.get().server.token');
    const api = async (p, method = 'GET', body, tok = htok) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
    const inv = (await api('/invites', 'POST', { maxUses: 5 })).body.invite.code;
    const pctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const ph = await pctx.newPage();
    ph.on('pageerror', e => errs.push('phone: ' + e));
    await ph.addInitScript("try{localStorage.removeItem('tribecode.afterJoin')}catch(e){}");
    await ph.goto(`${B}/join/${inv}`); await ph.waitForSelector('#form:not(.hidden)'); await ph.fill('#name', 'Maya'); await ph.click('#go');
    await ph.waitForFunction('window.TribeClient && TribeClient.connected() && TribeClient.state().me && window.TribeMessages', null, { timeout: 40000 });
    await host.waitForFunction("TribeClient.state().members.some(m => m.name === 'Maya')", null, { timeout: 20000 });
    await host.waitForFunction("document.querySelector('#userbar #ppl-btn')", null, { timeout: 20000 });

    // 1. where the button lives
    assert.ok(await host.$('#userbar #ub-acts #ppl-btn'), 'computer: the People button is in the bottom-left strip');
    assert.equal(await host.$('.titlebar .tb-right #ppl-btn'), null, 'computer: not in the top right any more');
    const br = await host.evaluate("(() => { const r = document.querySelector('#ppl-btn').getBoundingClientRect(); return [r.left, r.top, innerWidth, innerHeight, r.width, r.height]; })()");
    assert.ok(br[0] < br[2] / 3 && br[1] > br[3] - 80, 'bottom left: ' + br); assert.ok(br[4] >= 32 && br[5] >= 32, 'a real target: ' + br);
    assert.ok(await ph.$('.titlebar .tb-right #ppl-btn'), 'phone: the button stays in the top bar');
    ok('the People button: bottom left on a computer, top bar on a phone');

    // 2. the tribe tile is raised, not sunk
    await host.waitForSelector('.rail .pj-circle.on'); await sleep(400);
    const tile = await host.evaluate(`(() => { const lum = c => { const m = c.match(/[\\d.]+/g).map(Number); return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]; };
      const t = document.querySelector('.rail .pj-circle.on'), f = t.querySelector('.pj-face'), cs = getComputedStyle(t);
      return { tile: lum(cs.backgroundColor), rail: lum(getComputedStyle(document.querySelector('.rail')).backgroundColor), outline: cs.outlineStyle + ' ' + cs.outlineWidth, shadow: cs.boxShadow, face: f.getBoundingClientRect().width }; })()`);
    assert.ok(tile.tile > tile.rail, 'the tile is lighter than the rail (raised): ' + JSON.stringify(tile));
    assert.equal(tile.outline, 'solid 1px'); assert.equal(tile.shadow, 'none'); assert.ok(tile.face >= 40, 'the face keeps its size: ' + tile.face);
    ok('the tribe tile is raised with a 1px border, no shadow');

    // 3. flat emoji
    const font = await host.evaluate(`(async () => { const f = [...document.fonts].find(x => /Tribe Emoji/.test(x.family)); if (!f) return null; await document.fonts.load('16px "Tribe Emoji"', '😀');
      return { range: f.unicodeRange, status: f.status, body: getComputedStyle(document.body).fontFamily }; })()`);
    assert.ok(font, 'the Tribe Emoji font face is declared'); assert.equal(font.status, 'loaded', 'it loads when an emoji is needed');
    assert.match(font.body, /^"?Tribe Emoji/, 'first in the font stack: ' + font.body);
    assert.ok(!/U\+(0-|30|2713|2192|25B6)/i.test(font.range), 'digits, checks and arrows stay plain text: ' + font.range.slice(0, 80));
    assert.match(fs.readFileSync(path.join(ROOT, 'NOTICE'), 'utf8'), /Twemoji[\s\S]{0,400}CC-BY 4\.0/, 'the emoji set is credited');
    ok('flat emoji font: declared, loaded, limited to emoji, credited');

    // 4. the window
    await host.click('#ppl-btn'); await host.waitForSelector('#mw:not([hidden]) .mw-win');
    assert.equal(await host.evaluate('TribePeoplePanel.isOpen()'), false, 'the old side panel does not open with it');
    assert.equal(await host.evaluate("getComputedStyle(document.querySelector('.mw-win')).boxShadow"), 'none', 'flat: no shadow');
    assert.equal(await host.evaluate("getComputedStyle(document.querySelector('.mw-win')).backdropFilter || 'none'"), 'none');
    await host.waitForSelector('#mw .mw-row[data-open]'); assert.match(await host.textContent('#mw-list'), /Maya/);
    assert.ok(await host.$('#mw [data-mw="newhelper"]'), 'Your AI: bring an agent');
    await host.fill('#mw-q', 'zzz'); assert.equal(await host.$('#mw .mw-row[data-open]'), null, 'search filters'); await host.fill('#mw-q', '');
    await shot(host, 'desktop-window-chats');
    await host.waitForFunction('TribeID.id()', null, { timeout: 20000 }); await ph.waitForFunction('TribeID.id()', null, { timeout: 20000 });
    const campId = await host.evaluate('TribeID.id()'), mayaId = await ph.evaluate('TribeID.id()');
    assert.match(campId, /^tc:z6Mk/); assert.notEqual(campId, mayaId);
    await host.click('#mw [data-tab="friends"]'); await host.waitForSelector('#mw-idv');
    assert.equal(await host.getAttribute('#mw-idv', 'title'), campId); assert.ok((await host.textContent('#mw-idv')).length < 20, 'shown short');
    await host.click('#mw [data-mw="copyid"]'); await sleep(200);
    assert.equal(await host.evaluate('navigator.clipboard.readText()'), campId, 'Copy gives the whole ID');
    await host.click('#mw [data-mw="qr"]'); await host.waitForSelector('#mw-qr svg'); await host.click('#mw [data-mw="sheetclose"]');
    assert.ok(!(await host.evaluate('location.href')).includes('tc:z'), 'no ID in the address');
    ok('the window: chats, friends, search, your ID with Copy and QR');

    // 5. add a friend by ID
    await host.fill('#mw-addi', 'hello'); await host.press('#mw-addi', 'Enter'); await host.waitForFunction("/does not look like/.test(document.querySelector('#mw-addm').textContent)");
    const stranger = await host.evaluate(`(async () => { const kp = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign']); const raw = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
      const A = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'; let n = 0n; for (const x of [0xed, 1, ...raw]) n = n * 256n + BigInt(x); let s = ''; while (n > 0n) { s = A[Number(n % 58n)] + s; n /= 58n; } return 'tc:z' + s; })()`);
    await host.fill('#mw-addi', stranger); await host.press('#mw-addi', 'Enter'); await host.waitForSelector('#mw .mw-saved');
    assert.match(await host.textContent('#mw .mw-saved'), /Not reachable yet/);
    await host.waitForFunction(id => TribeID.idOf(TribeClient.state().members.find(m => m.name === 'Maya').id) === id || TribeID.refresh().then(() => false), mayaId, { timeout: 20000 });
    await host.fill('#mw-addi', 'did:key:' + mayaId.slice(3)); await host.press('#mw-addi', 'Enter');   // the did:key form works too
    await host.waitForSelector('#mw .mw-th'); assert.match(await host.textContent('#mw .mw-th .mw-tt b'), /Maya/);
    const mayaM = await host.evaluate("TribeClient.state().members.find(m => m.name === 'Maya').id"), campM = await host.evaluate('TribeClient.state().me.id');
    assert.ok((await api('/friends')).body.friends.includes(mayaM), 'Maya is a friend now');
    await shot(host, 'desktop-window-friends');
    ok('add by ID: bad, saved for later, and a friend in this tribe');

    // 6. a private, signed message from the window; the reply arrives live
    for (const k of ['call', 'video', 'screen', 'notes', 'full']) assert.ok(await host.$(`#mw .mw-th [data-mw="${k}"]`), 'thread header has ' + k);
    await host.waitForFunction("/Private/.test(document.querySelector('#mw-pv').textContent)", null, { timeout: 20000 });
    await host.fill('#mw-input', 'Bake sale page tonight? 🍰'); await host.press('#mw-input', 'Enter');
    await host.waitForFunction("[...document.querySelectorAll('#mw-chat .msg.mine')].some(m => /Bake sale/.test(m.textContent) && m.dataset.signed === '1')", null, { timeout: 20000 });
    const ch = 'dm-' + [campM, mayaM].sort().join('-');
    const stored = (await api('/chat/' + ch)).body.messages.pop();
    assert.equal(stored.text, '', 'the tribe stores no words'); assert.ok(stored.enc && stored.enc.ct, 'only the sealed copy'); assert.equal(stored.sig.k, campId, "signed with Camp's ID");
    assert.equal(await host.$('#dm-list .msg.pending'), null, 'no stray bubble in the main chat');
    await ph.evaluate(() => document.querySelectorAll('.btn.primary').forEach(x => { if (x.textContent.trim() === 'Got it') x.click(); })); await sleep(300);
    await ph.waitForFunction("document.querySelector('#ppl-btn .mw-unread') && !document.querySelector('#ppl-btn .mw-unread').hidden", null, { timeout: 20000 });
    await ph.click('#ppl-btn'); await ph.waitForSelector('#mw:not([hidden]) .mw-row[data-open]');
    const win = await ph.evaluate("(() => { const r = document.querySelector('.mw-win').getBoundingClientRect(); return [r.width, r.height, innerWidth, innerHeight]; })()");
    assert.ok(win[0] === win[2] && win[1] >= win[3] - 1, 'phone: full screen ' + win);
    await shot(ph, 'phone-window-list');
    await ph.click(`#mw [data-open="${campM}"]`);
    await ph.waitForFunction("[...document.querySelectorAll('#mw-chat .msg')].some(m => /Bake sale/.test(m.textContent) && m.dataset.signed === '1')", null, { timeout: 20000 });
    const small = await ph.evaluate("[...document.querySelectorAll('#mw .mw-th button, #mw .mw-comp button')].filter(x => x.offsetParent).map(x => x.getBoundingClientRect()).filter(r => r.width < 36 || r.height < 36).length");
    assert.equal(small, 0, 'phone: every target is at least 36px');
    assert.equal(await ph.evaluate('document.documentElement.scrollWidth <= innerWidth'), true, 'phone: no sideways scroll');
    await ph.fill('#mw-input', 'Yes 🎉 call me in 5'); await ph.press('#mw-input', 'Enter');
    await host.waitForFunction("[...document.querySelectorAll('#mw-chat .msg:not(.mine)')].some(m => /call me in 5/.test(m.textContent) && m.dataset.signed === '1')", null, { timeout: 20000 });
    assert.equal(await host.evaluate('TribeDM.total()'), 0, 'read in the window: nothing unread');
    await shot(host, 'desktop-window-thread'); await shot(ph, 'phone-window-thread');
    await ph.click('#mw [data-mw="back"]'); await ph.waitForSelector('#mw .mw-row[data-open]', { state: 'visible' });
    ok('a private, signed message and its reply, on a computer and a phone');

    // unread on the button while the window is closed
    await host.keyboard.press('Escape'); await host.waitForSelector('#mw', { state: 'hidden' });
    await ph.click(`#mw [data-open="${campM}"]`); await ph.waitForSelector('#mw-input'); await ph.fill('#mw-input', 'One more thing'); await ph.press('#mw-input', 'Enter');
    await host.waitForFunction("document.querySelector('#ppl-btn .mw-unread') && document.querySelector('#ppl-btn .mw-unread').textContent === '1' && !document.querySelector('#ppl-btn .mw-unread').hidden", null, { timeout: 20000 });
    ok('unread direct messages show on the button');

    // 8. the agent and its brain
    await host.click('#ppl-btn'); await host.waitForSelector('#mw:not([hidden])'); await host.click('#mw [data-tab="chats"]');
    await host.click('#mw [data-mw="newhelper"]'); await host.waitForSelector('.mw-brains');
    assert.deepEqual(await host.$$eval('.mw-br', l => l.map(x => x.dataset.brain)), ['host', 'chatgpt', 'claude', 'key']);
    await shot(host, 'desktop-window-brain');
    await host.click('.mw-br[data-brain="chatgpt"]'); await host.waitForSelector('#mw-brainta');
    await host.click('[data-mw="copyprompt"]'); await sleep(200);
    assert.match(await host.evaluate('navigator.clipboard.readText()'), /TRIBECODE HELPER/, 'the prompt is copied');
    assert.equal(await host.$('#mw-sheet input[type=password], .mw-sheet input[type=password]'), null, 'no key asked for');
    await host.click('[data-mw="savebrain"]'); await host.waitForFunction("/whole block/.test(document.querySelector('#mw-err').textContent)");
    await host.fill('#mw-brainta', 'TRIBECODE HELPER\nName: Juniper\nPicture: 🌿 a calm green sprout\nPersonality: calm, curious, tidy\nHow you talk: Short and warm.\nAbout me: Camp builds TribeCode and likes flat matte design. api_key: sk-abcdefghijklmnopqrstuvwx\nNever: shout\nEND');
    await host.click('[data-mw="savebrain"]');
    await host.waitForFunction("TribeClient.state().members.some(m => m.pet && m.name === 'Juniper' && m.hosted)", null, { timeout: 20000 });
    await host.waitForFunction("document.querySelector('#mw .mw-th .mw-tt b') && /Juniper/.test(document.querySelector('#mw .mw-th .mw-tt b').textContent)", null, { timeout: 20000 });
    assert.ok(await host.$('#mw .mw-th [data-mw="brain"]'), 'the agent thread has Brain'); assert.equal(await host.$('#mw .mw-th [data-mw="call"]'), null, 'no call buttons for an AI');
    assert.match(await host.textContent('#mw-pv'), /Not private/);
    const logs = fs.readdirSync(path.join(dir, 'tribe', '.tribe')).filter(f => /brain|member/i.test(f)).map(f => { try { return fs.readFileSync(path.join(dir, 'tribe', '.tribe', f), 'utf8'); } catch { return ''; } }).join('\n');
    assert.ok(!logs.includes('sk-abcdefghijklmnopqrstuvwx'), 'a key pasted inside the profile is removed');
    await host.click('#mw .mw-th [data-mw="brain"]'); await host.waitForSelector('.mw-br.on[data-brain="chatgpt"]');
    await host.click('.mw-br[data-brain="key"]'); await host.waitForSelector('#mw-key'); assert.equal(await host.getAttribute('#mw-key', 'type'), 'password');
    await host.click('[data-mw="brainback"]'); await host.click('[data-mw="sheetclose"]');
    await host.fill('#mw-input', 'What should we build first?'); await host.press('#mw-input', 'Enter');
    await host.waitForFunction("[...document.querySelectorAll('#mw-chat .msg.mine')].some(m => /build first/.test(m.textContent))", null, { timeout: 20000 });
    ok('the helper: four brains, a pasted ChatGPT brain with no key, its own chat');

    // the full chat is one tap away, and Esc closes
    await host.click('#mw [data-mw="full"]'); await host.waitForSelector('#mw', { state: 'hidden' }); await host.waitForFunction("document.body.classList.contains('dm-open')", null, { timeout: 10000 });
    assert.deepEqual(errs.filter(e => !/ResizeObserver/.test(e)), []);
    console.log('msgwin_test: ok');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
