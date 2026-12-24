// feat/desk-pets (docs/DESK-PET-PLAN.md): the pixel portrait generator (app/ui/pixelportrait.js) and the standalone desk
// pet chat (app/ui/deskpet.html). No server: the page is local-first, so it is opened straight from the files.
// Usage: node app/test/deskpet_test.js [--shots <folder>]
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const UI = path.join(__dirname, '..', 'ui'), URL0 = 'file://' + path.join(UI, 'deskpet.html');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
let n = 0; const ok = (v, m) => { n++; assert.ok(v, m); }, eq = (a, b, m) => { n++; assert.deepStrictEqual(a, b, m); };

(async () => {
  // ---- the files obey the design rules ----
  const css = fs.readFileSync(path.join(UI, 'deskpet.css'), 'utf8');
  ok(!/#[0-9a-f]{3,8}\b/i.test(css), 'deskpet.css has no hard-coded colour');
  ok(!/gradient|backdrop-filter|blur\(|text-shadow/i.test(css), 'no gradients or blur');
  ok(!/box-shadow:(?!\s*inset 3px 0 0 var)/i.test(css), 'no shadows (one flat inset edge only)');
  ok(!/\b\d+m?s\b/.test(css.replace(/animation: dp-think 0\.9s steps\(3\) infinite;|animation-delay: \.[36]s;/g, '')), 'durations come from tokens (the thinking dots are step-timed)');
  const sw = fs.readFileSync(path.join(UI, 'sw.js'), 'utf8');
  for (const f of ['deskpet.html', 'deskpet.js', 'deskpet.css', 'pixelportrait.js', 'pixelportrait-data.js']) { ok(fs.existsSync(path.join(UI, f)), f); ok(sw.includes(`'${f}'`), f + ' is in the shell'); }
  for (const f of ['nova-256.png', 'nova-64.png', 'nova-sheet.png', 'nova.json', 'nova-look.md', 'lumina-256.png', 'lumina-64.png', 'lumina-sheet.png', 'lumina.json', 'lumina-look.md']) ok(fs.statSync(path.join(UI, 'assets', 'pets', f)).size > 200, f);
  const cap = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src-tauri', 'capabilities', 'deskpet.json'), 'utf8'));
  eq(cap.windows, ['deskpet-pet', 'deskpet-chat']); ok(cap.permissions.every(p => /^core:[a-z:-]+$/.test(p)), 'only core permissions');
  ok(!cap.permissions.some(p => /shell|fs|http|process|updater/.test(p)), 'the pet windows get no shell, file or updater powers');

  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const shot = async (name, p = page) => { if (SHOTS) await p.waitForTimeout(400); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name) }); };
  const sayTo = async t => { const before = await page.locator('.dp-m.pet, .dp-card').count(); await page.fill('.dp-in', t); await page.keyboard.press('Enter'); await page.waitForFunction(b => document.querySelectorAll('.dp-m.pet, .dp-card').length > b || !document.querySelector('.dp-m'), before); };
  const last = () => page.locator('.dp-m.pet').last();
  const style = k => page.evaluate(k2 => document.body.style.getPropertyValue(k2), k);

  await page.goto(URL0); await page.waitForSelector('.dp-empty canvas.pxl-pic');

  // ---- the portrait generator ----
  const gen = await page.evaluate(() => {
    const T = window.TribePortrait, D = window.TribePortraitData, out = {};
    const p = T.fromText('silver wispy hair, moss green cloak, golden ember, moonlit forest', { name: 'Lumina' });
    out.text = { size: p.size, len: p.px.length, colours: p.palette.length, eyes: p.eyes.length, spark: !!p.spark, same: T.fromText('silver wispy hair, moss green cloak, golden ember, moonlit forest', { name: 'Lumina' }).px === p.px };
    const back = T.decode(T.encode(p)); out.round = !!back && back.px === p.px && back.palette.join() === p.palette.join() && JSON.stringify(back.eyes) === JSON.stringify(p.eyes) && JSON.stringify(back.spark) === JSON.stringify(p.spark);
    out.bad = [T.decode('nope'), T.decode(T.encode(p).replace(p.px.slice(0, 5), 'zzzzz')), T.decode(T.encode(p).replace('v1 48', 'v1 47'))].map(x => x === null);
    // a drawn face on a blue backdrop with a gold dot: the generator finds few flat colours and the warm mark
    const c = document.createElement('canvas'); c.width = c.height = 480; const x = c.getContext('2d');
    x.fillStyle = '#10204a'; x.fillRect(0, 0, 480, 480); x.fillStyle = '#7a1f4c'; x.beginPath(); x.ellipse(240, 220, 150, 190, 0, 0, 7); x.fill();
    x.fillStyle = '#f0c0a8'; x.beginPath(); x.ellipse(240, 220, 95, 120, 0, 0, 7); x.fill(); x.fillStyle = '#20141c'; x.fillRect(195, 200, 30, 16); x.fillRect(262, 200, 30, 16);
    x.fillStyle = '#5a1a3a'; x.fillRect(90, 380, 300, 100); x.fillStyle = '#ffd24a'; x.beginPath(); x.arc(240, 420, 12, 0, 7); x.fill();
    const q = T.fromImage(c, { frame: 'whole', colors: 10 });
    out.img = { size: q.size, colours: q.palette.length, spark: q.spark, eyes: q.eyes, hex: q.palette.every(h => /^#[0-9A-F]{6}$/.test(h)), light: q.light, warm: q.warm };
    out.frames = T.FRAMES.length; const sh = T.sheet(q, 96); out.sheet = [sh.frames, sh.size, sh.url.startsWith('data:image/png')];
    const a = T.grid(q, {}), b = T.grid(q, { blink: true }), s = T.grid(q, { spark: 3 }); out.blinkDiff = a.some((v, i) => v !== b[i]); out.sparkDiff = a.some((v, i) => v !== s[i]);
    out.find = [T.findColor('make it moss green'), T.findColor('dark teal please'), T.findColor('#3d7bf2 buttons'), T.findColor('nothing here')];
    out.names = [T.nameOf('#C9347F'), T.nameOf('#101418'), T.nameOf('#F1F3F6')];
    out.built = Object.keys(D).sort(); out.nova = { size: D.nova.size, eyes: D.nova.eyes.length, spark: !!D.nova.spark, colours: D.nova.palette.length, name: D.nova.name };
    out.look = T.look(D.lumina); out.refine = T.refinePrompt(D.nova).includes('PIXEL PORTRAIT v1 48') && T.refined(T.encode(D.nova), 'Nova').name === 'Nova';
    return out;
  });
  eq(gen.text, { size: 48, len: 2304, colours: gen.text.colours, eyes: 2, spark: true, same: true }); ok(gen.text.colours >= 8 && gen.text.colours <= 20, 'a small palette from words');
  ok(gen.round, 'a portrait survives being written into a .md and read back'); eq(gen.bad, [true, true, true], 'broken portrait text is refused');
  eq(gen.img.size, 48); ok(gen.img.colours <= 12 && gen.img.hex, 'few flat colours'); ok(gen.img.spark && Math.abs(gen.img.spark[0] - 24) <= 2 && Math.abs(gen.img.spark[1] - 42) <= 2, 'finds the gold mark: ' + JSON.stringify(gen.img.spark));
  eq(gen.img.eyes.length, 2, 'finds both eyes on a clear face'); ok(Math.abs(gen.img.eyes[0][1] - 20) <= 2 && gen.img.eyes[0][0] < 24 && gen.img.eyes[1][0] > 24, 'the eyes are where they are: ' + JSON.stringify(gen.img.eyes));
  ok(gen.img.light >= 0 && gen.img.warm >= 0); eq(gen.frames, 8); eq(gen.sheet, [8, 96, true]); ok(gen.blinkDiff && gen.sparkDiff, 'the blink and the twinkle change pixels');
  eq(gen.find[0], { name: 'moss green', hex: '#6B8F4E' }); eq(gen.find[1].name, 'dark teal'); eq(gen.find[2].hex, '#3D7BF2'); eq(gen.find[3], null);
  eq(gen.names, ['magenta', 'black', 'white']); eq(gen.built, ['lumina', 'nova']); eq(gen.nova, { size: 48, eyes: 2, spark: true, colours: gen.nova.colours, name: 'Nova' });
  ok(/## Look/.test(gen.look) && /Main colours:/.test(gen.look) && /twinkles/.test(gen.look), 'look notes'); ok(gen.refine, 'the refine prompt carries the grid and a good reply is taken');

  // ---- the theme rules (no AI) ----
  const th = await page.evaluate(() => { const D = window.TribeDeskPet, base = { accent: null, tint: null, tone: 'dark', size: 1 }, p = window.TribePortraitData.nova, f = t => { const r = D.themeFrom(t, base, p); return r ? r.theme : null; };
    return { moss: f('make it moss green'), light: f('go light'), lightBlue: f('make it light blue'), btn: f('make the buttons gold'), bg: f('turn the background navy'), big: f('make the text bigger'), mine: f('use your colours'), reset: f('reset the look'),
      no: [f('what does a blue whale eat'), f('give me a blue whale fact'), f('i saw a red car on the way to work today'), f('hello'), f('what is the theme of moby dick')],
      vars: D.themeVars({ accent: '#EDD04A', tint: '#EDD04A', tone: 'dark', size: 1 }), varsL: D.themeVars({ accent: '#EDD04A', tint: null, tone: 'light', size: 2 }) }; });
  eq([th.moss.accent, th.moss.tint, th.moss.tone], ['#6B8F4E', '#6B8F4E', 'dark']); eq([th.light.tone, th.light.accent], ['light', null]); ok(th.lightBlue.accent && th.lightBlue.tone === 'dark', 'light blue is a colour, not the tone');
  eq([th.btn.accent, th.btn.tint], ['#E0B040', null]); eq([th.bg.accent, th.bg.tint], [null, '#27408B']); eq(th.big.size, 2); ok(th.mine.accent && th.mine.tint, 'the picture gives its colours'); eq(th.reset, { accent: null, tint: null, tone: 'dark', size: 1 });
  eq(th.no, [null, null, null, null, null], 'a sentence that only mentions a colour changes nothing');
  eq(th.vars['--dp-on-accent'], '#12151A', 'dark text on a pale accent'); eq(th.vars['--dp-fs'], '14.5px'); ok(/^#[0-9A-F]{6}$/.test(th.vars['--canvas']) && th.vars['--canvas'] !== th.vars['--surface']);
  const lumOf = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const cr = (a, b) => (Math.max(lumOf(a), lumOf(b)) + 0.05) / (Math.min(lumOf(a), lumOf(b)) + 0.05);
  ok(cr(th.varsL['--dp-accent-ink'], '#FFFFFF') >= 4.5, 'accent text is readable on a light surface'); ok(cr(th.vars['--dp-accent-ink'], th.vars['--surface']) >= 4.5, 'and on a tinted dark one');

  // ---- the first screen ----
  eq(await page.textContent('.dp-empty h1'), 'Nova'); eq(await page.textContent('.dp-id small'), 'No AI · everything stays here');
  ok(await page.locator('.dp-send').isDisabled(), 'nothing to send yet');
  await shot('deskpet-desktop-empty.png');
  await page.click('.dp-sug button:has-text("Make it moss green")'); await page.waitForSelector('.dp-m.pet');
  eq(await style('--dp-accent'), '#6B8F4E'); ok((await last().textContent()).includes('Done: moss green'), 'the pet says what it did'); eq(await last().locator('.dp-tier').textContent(), 'No AI');
  const mine = await page.evaluate(() => { const b = document.querySelector('.dp-m.me .dp-b'), s = getComputedStyle(b); return [s.backgroundColor, s.color]; });
  eq(mine, ['rgb(107, 143, 78)', 'rgb(18, 21, 26)'], 'my bubble takes the accent, with text that reads on it');
  await last().locator('.dp-lnk:has-text("Undo")').click(); eq(await style('--dp-accent'), '', 'Undo puts the look back'); eq(await last().locator('.dp-lnk').count(), 0);

  // ---- commands ----
  await page.fill('.dp-in', '/'); ok(await page.locator('.dp-menu [data-c]').count() >= 10, 'typing / lists the commands');
  await page.fill('.dp-in', '/he'); eq(await page.locator('.dp-menu [data-c]').allTextContents().then(a => a.length), 1); await page.keyboard.press('Enter'); eq(await page.inputValue('.dp-in'), '/help ');
  await page.keyboard.press('Enter'); await page.waitForFunction(() => /with no AI at all/.test(document.querySelector('.dp-scroll').textContent)); ok(await page.locator('.dp-menu').isHidden());
  eq(await page.locator('.dp-m.me').count(), 1, 'a command is not shown as something I said');
  await sayTo('remember I like short answers'); ok((await last().textContent()).includes('Noted'));
  await sayTo('what do you remember?'); ok((await last().textContent()).includes('I like short answers'));
  await sayTo('What is the capital of France?'); ok((await last().textContent()).includes('no brain connected'), 'honest when it cannot answer'); ok(await last().locator('.dp-lnk:has-text("Brain settings")').count(), 'and offers the way');
  await sayTo('<img src=x onerror="window.__xss=1"> <b>hi</b>'); eq(await page.evaluate(() => window.__xss || document.querySelectorAll('.dp-m img').length), 0, 'what I write is shown as text');
  await sayTo('/name <i>Nova</i> Star'); eq(await page.textContent('.dp-id b'), '<i>Nova</i> Star'); await sayTo('/name Nova');
  await sayTo('/nope'); ok((await last().textContent()).includes("I don't know /nope"));

  // ---- separate chats, folders, logs ----
  eq(await page.locator('.dp-rail .dp-row').count(), 1); ok((await page.textContent('.dp-rail .dp-row')).includes('Make it moss green'), 'a chat is named after its first line');
  await sayTo('/folder Ideas'); eq(await page.textContent('.dp-folder .dp-fb span'), 'Ideas'); eq(await page.locator('.dp-folder .dp-kids .dp-row').count(), 1);
  await page.click('[data-a="new"]'); await page.waitForSelector('.dp-empty'); await sayTo('second chat here'); eq(await page.locator('.dp-rail [data-a="open"]').count(), 2);
  await sayTo('/design a reading app'); await last().locator('.dp-lnk:has-text("Open it")').click(); await page.waitForSelector('.dp-doc');
  ok((await page.inputValue('.dp-doc')).includes('## Colours'), 'the design document starts with the look'); eq(await page.inputValue('.dp-title'), 'a reading app');
  await page.fill('.dp-title', 'Reader'); await page.locator('.dp-doc').press('End'); await page.locator('.dp-doc').type('\nMy own line.'); await page.waitForTimeout(600);
  ok((await page.textContent('.dp-rail')).includes('Reader'), 'documents are listed');
  await page.reload(); await page.waitForSelector('.dp-m');
  const kept = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('tribe.deskpet.v1')); return { chats: s.chats.length, folders: s.folders.map(f => f.name), doc: s.docs[0].text.includes('My own line.'), title: s.docs[0].title, remember: s.pet.remember }; });
  eq(kept, { chats: 2, folders: ['Ideas'], doc: true, title: 'Reader', remember: ['I like short answers'] }, 'everything is still here after a reload');
  await page.hover('.dp-list > .dp-row'); await page.click('.dp-list > .dp-row [data-a="chatmenu"]'); await page.click('.dp-pop button:has-text("Delete")');
  eq(await page.locator('.dp-rail [data-a="open"]').count(), 1); await page.click('.dp-toast button:has-text("Undo")'); eq(await page.locator('.dp-rail [data-a="open"]').count(), 2, 'a deleted chat comes back with Undo');
  const dl = page.waitForEvent('download'); await sayTo('/export'); const file = await dl; ok(/\.md$/.test(file.suggestedFilename()), 'a chat saves as a .md file');
  const log = fs.readFileSync(await file.path(), 'utf8'); ok(log.includes('**You**') && log.includes('second chat here'), 'the log is plain text');
  await shot('deskpet-desktop-chat.png');

  // ---- brains ----
  await page.click('.dp-head [data-a="settings"]:not(.dp-who)'); await page.waitForSelector('.dp-set'); await page.click('.dp-sec[data-sec="brain"] summary');
  await page.waitForFunction(() => document.querySelectorAll('.dp-sec[open]').length === 1); n++;   // one section open at a time eq(await page.locator('.dp-opt').count(), 4);
  // your own key: kept apart, never shown again, never in the saved state or the export
  await page.click('.dp-opt[data-k="key"]'); await page.fill('[data-set="key"]', 'sk-ant-SECRET-123'); await page.locator('[data-set="key"]').blur();
  const keyState = await page.evaluate(() => ({ kept: localStorage.getItem('tribe.deskpet.key'), inState: (localStorage.getItem('tribe.deskpet.v1') || '').includes('SECRET'), shown: document.documentElement.outerHTML.includes('SECRET'), value: document.querySelector('[data-set="key"]').value }));
  eq(keyState, { kept: 'sk-ant-SECRET-123', inState: false, shown: false, value: '' }, 'the key is kept on this device and never shown');
  let sent = null;
  await page.route('https://api.anthropic.com/v1/messages', r => { sent = { h: r.request().headers(), b: r.request().postDataJSON(), url: r.request().url() }; r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ content: [{ type: 'text', text: 'Paris.\nTHEME: accent=#C9347F; tone=light; tint=#zzz' }] }) }); });
  await page.click('[data-a="chatview"]'); await page.waitForSelector('.dp-in'); await sayTo('What is the capital of France?');
  await page.waitForFunction(() => /Paris\./.test(document.querySelector('.dp-m.pet:last-child').textContent));
  eq(await last().locator('.dp-b').textContent(), 'Paris.', 'the THEME line is taken out of the answer'); eq(await last().locator('.dp-tier').textContent(), 'Your key');
  eq([await style('--dp-accent'), await page.evaluate(() => document.body.classList.contains('light'))], ['#C9347F', true], 'a brain may propose a look; only valid parts are used');
  eq(sent.h['x-api-key'], 'sk-ant-SECRET-123'); ok(!sent.url.includes('SECRET') && !JSON.stringify(sent.b).includes('SECRET'), 'the key travels in a header only'); ok(sent.b.system.includes('You are Nova') && sent.b.system.includes('I like short answers'), 'the brain gets the personality and the notes');
  ok(!sent.b.messages.some(m => /no brain connected|Done: moss/.test(m.content)), 'the pet\'s own no-AI lines are not sent as its words'); eq(sent.b.messages[sent.b.messages.length - 1], { role: 'user', content: 'What is the capital of France?' });
  await last().locator('.dp-lnk:has-text("Undo")').click(); eq(await page.evaluate(() => document.body.classList.contains('dark')), true);
  await page.unroute('https://api.anthropic.com/v1/messages'); await page.route('https://api.anthropic.com/v1/messages', r => r.fulfill({ status: 401, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ error: { message: 'invalid x-api-key' } }) }));
  await sayTo('again?'); await page.waitForSelector('.dp-m.pet.err'); ok((await last().textContent()).includes('invalid x-api-key') && !(await last().textContent()).includes('SECRET'), 'a failed answer says why, without the key');
  const exp = page.waitForEvent('download'); await page.click('.dp-head [data-a="settings"]:not(.dp-who)'); await page.click('.dp-sec[data-sec="data"] summary'); await page.click('[data-a="exportall"]');
  ok(!fs.readFileSync(await (await exp).path(), 'utf8').includes('SECRET'), 'the export has no key');
  // a model on this computer
  await page.click('.dp-sec[data-sec="brain"] summary'); await page.click('.dp-opt[data-k="local"]');
  await page.route('http://localhost:11434/api/tags', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ models: [{ name: 'qwen3:4b' }, { name: 'llama3.2' }] }) }));
  await page.route('http://localhost:11434/api/chat', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ message: { content: 'Hello from the local model.' } }) }));
  await page.click('[data-a="testlocal"]'); await page.waitForFunction(() => /Found 2/.test(document.querySelector('[data-note="local"]').textContent)); eq(await page.inputValue('[data-set="localmodel"]'), 'qwen3:4b');
  eq(await page.textContent('.dp-id small'), 'Thinks on this computer · qwen3:4b');
  await page.click('[data-a="chatview"]'); await sayTo('hi there'); await page.waitForFunction(() => /local model/.test(document.querySelector('.dp-m.pet:last-child').textContent)); eq(await last().locator('.dp-tier').textContent(), 'On this computer');
  // your ChatGPT or Claude, by copy and paste
  await page.click('.dp-head [data-a="settings"]:not(.dp-who)'); await page.click('.dp-opt[data-k="relay"]'); await page.click('[data-a="app"][data-k="claude"]'); await page.click('[data-a="chatview"]');
  await sayTo('Tell me a joke'); ok((await page.textContent('.dp-card')).includes('Ask your Claude')); await page.click('[data-a="relaycopy"]');
  const clipb = await page.evaluate(() => navigator.clipboard.readText()).catch(() => ''); if (clipb) ok(clipb.includes('You are Nova') && clipb.includes('Me: Tell me a joke'), 'the copied question carries the personality');
  await page.click('[data-a="relayuse"]'); eq(await page.locator('.dp-card').count(), 1, 'an empty answer is not used');
  await page.fill('.dp-card textarea', 'A pixel walks into a bar.'); await page.click('[data-a="relayuse"]'); eq(await page.locator('.dp-card').count(), 0); eq(await last().locator('.dp-tier').textContent(), 'Pasted by you');
  await page.click('.dp-head [data-a="settings"]:not(.dp-who)'); await page.click('.dp-opt[data-k="none"]');

  // ---- profile: picture from words, from a picture, a built-in ----
  await page.click('.dp-sec[data-sec="profile"] summary'); await page.click('[data-a="words"]'); await page.fill('[data-mk="words"]', 'short blue hair, red hoodie, heart, night sky');
  await page.waitForSelector('.dp-big'); await page.click('[data-a="mkuse"]');
  ok(await page.evaluate(() => { const p = window.TribeDeskPet.state().pet.portrait; return p.size === 48 && p.eyes.length === 2 && p.px !== window.TribePortraitData.nova.px; }), 'a picture from words is set');
  const png = path.join(UI, 'assets', 'pets', 'lumina-256.png');
  await page.setInputFiles('[data-set="file"]', png); await page.waitForSelector('.dp-big'); await page.click('[data-mk="frame"][data-k="whole"]'); await page.click('[data-mk="colors"][data-k="8"]');
  const box = await page.locator('.dp-big').boundingBox(); await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.27); ok((await page.textContent('[data-note="mk"]')).includes('other eye')); await page.mouse.click(box.x + box.width * 0.62, box.y + box.height * 0.27);
  await page.click('[data-a="mkrefine"]'); await page.fill('[data-mk="back"]', 'not a picture'); await page.click('[data-a="mkapply"]'); ok((await page.textContent('[data-note="refine"]')).includes('not a picture block'));
  await page.click('[data-a="mkuse"]'); const made = await page.evaluate(() => { const p = window.TribeDeskPet.state().pet.portrait; return [p.palette.length <= 10, p.eyes.length, p.eyes[0][0] < p.eyes[1][0]]; }); eq(made, [true, 2, true], 'a picture from a file, with the eyes I pressed');
  await page.click('.dp-tile[data-k="lumina"]'); eq(await page.textContent('.dp-id b'), 'Lumina', 'a built-in brings its name when the name was still the default');
  await page.click('.dp-sec[data-sec="personality"] summary'); await page.click('[data-a="addlook"]'); ok((await page.inputValue('[data-set="md"]')).includes('## Look'), 'the look can be written into the personality notes');
  await page.click('[data-a="addlook"]'); eq((await page.inputValue('[data-set="md"]')).split('## Look').length, 2, 'adding the look twice keeps one copy');
  await shot('deskpet-desktop-settings.png');

  // ---- the pet alone, and a phone ----
  const pet = await ctx.newPage(); await pet.setViewportSize({ width: 148, height: 148 }); await pet.goto(URL0 + '?pet=1'); await pet.waitForSelector('.dp-petb canvas.pxl-pic');
  eq(await pet.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgba(0, 0, 0, 0)', 'the pet window has no backdrop of its own'); eq(await pet.getAttribute('.dp-petb', 'aria-label'), 'Open the chat with Lumina');
  await shot('deskpet-pet-window.png', pet); await pet.close();
  const phone = await ctx.newPage(); await phone.setViewportSize({ width: 390, height: 844 }); phone.on('pageerror', e => errs.push(e.message)); await phone.goto(URL0); await phone.waitForSelector('.dp-m, .dp-empty');
  eq(await phone.evaluate(() => document.documentElement.scrollWidth <= 390 && document.querySelector('.dp-rail').getBoundingClientRect().right <= 0), true, 'no sideways scroll, the list is tucked away');
  await phone.click('.dp-head [data-a="rail"]'); await phone.waitForFunction(() => document.querySelector('.dp-rail').getBoundingClientRect().left >= 0); await shot('deskpet-phone-rail.png', phone);
  await phone.keyboard.press('Escape'); await phone.waitForFunction(() => !document.querySelector('.dp').classList.contains('dp-rail-open'));
  await phone.fill('.dp-in', 'make it rose and go light'); await phone.keyboard.press('Enter'); await phone.waitForFunction(() => document.body.classList.contains('light'));
  const small = await phone.evaluate(() => [...document.querySelectorAll('.dp-head button, .dp-foot button, .dp-rail button')].filter(b => b.offsetParent).map(b => [b.className, Math.round(b.getBoundingClientRect().width), Math.round(b.getBoundingClientRect().height)]).filter(r => r[1] && (r[1] < 36 || r[2] < 36)));
  eq(small, [], 'every button is at least 36px'); await phone.waitForTimeout(350); await shot('deskpet-phone-chat.png', phone);
  await phone.close();

  // ---- keep nothing, delete everything ----
  await page.click('.dp-sec[data-sec="data"] summary'); await page.uncheck('[data-set="keep"]');
  eq(await page.evaluate(() => JSON.parse(localStorage.getItem('tribe.deskpet.v1')).chats.every(c => c.msgs.length === 0)), true, 'with logs off, no message is written to the device');
  await page.click('[data-a="wipe"]'); await page.click('.dp-askc button[type="submit"]'); await page.waitForSelector('.dp-empty');
  eq(await page.evaluate(() => [localStorage.getItem('tribe.deskpet.v1') === null || JSON.parse(localStorage.getItem('tribe.deskpet.v1')).chats.length === 0, localStorage.getItem('tribe.deskpet.key')]), [true, null], 'Delete everything removes the chats and the key');

  // ---- helpers named Nova or Lumina get their portrait in the app's pixel pals ----
  const pal = await ctx.newPage(); await pal.goto('about:blank'); for (const f of ['pixelportrait.js', 'pixelportrait-data.js', 'pixelpal.js']) await pal.addScriptTag({ path: path.join(UI, f) });
  const pp = await pal.evaluate(() => { const P = window.TribePixel, T = window.TribePortrait, D = window.TribePortraitData; return { nova: P.avatar('Nova', '#9B7BFF') === T.png(D.nova, 256), star: P.avatar('nova star', '#9B7BFF') === T.png(D.nova, 256), other: P.avatar('Zed', '#9B7BFF') !== T.png(D.nova, 256), proto: P.named('constructor'), sheet: P.sprite('Lumina', '#fff').frames, card: P.card({ name: 'Nova', md: 'Name: Nova\nPicture: 🦊 a fox' }).includes('pxp-idle'), plain: P.card({ name: 'Zed' }).includes('pxp-idle') }; });
  eq(pp, { nova: true, star: true, other: true, proto: null, sheet: 8, card: true, plain: false }); await pal.close();

  eq(errs.filter(e => !/status of 401/.test(e)), [], 'no page errors (the mocked 401 aside)');
  await browser.close();
  console.log(`deskpet_test: ${n} checks passed`);
})().catch(e => { console.error(e); process.exit(1); });
