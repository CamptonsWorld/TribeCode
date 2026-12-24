// What a friend's first visit fetches (docs/FIRST-VISIT.md; server/index.js sendFile, server/devices.js, server/shellbundle.js).
// The join page lists the very files the app will ask for, with their sizes; a phone's own link (/m/<key>/) sends them
// packed and answers "unchanged" the next time; its page is never kept by the browser; the offline list leaves out what the
// page saves by itself; every font the app names is there and small; the page says which look the tribe has. And all of it
// stays under a limit, so a first visit doesn't grow back to 31 MB unnoticed.
// Usage: node app/test/first_visit_live_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), zlib = require('node:zlib');
const ROOT = path.resolve(__dirname, '..', '..'), UI = path.join(ROOT, 'app', 'ui'), PORT = 7480 + Math.floor(Math.random() * 40), B = `http://127.0.0.1:${PORT}`;
const MB = 1024 * 1024, TAG = /<script src="([^"]+)"|<link rel="stylesheet" href="([^"]+)"/g;
let n = 0; const ok = (c, why) => { assert.ok(c, why); n++; };

// one request, with the bytes as they travel (fetch would unpack them)
const get = (p, headers = {}) => new Promise((done, fail) => {
  http.get(B + p, { headers: { 'Accept-Encoding': 'gzip', ...headers } }, r => {
    const parts = []; r.on('data', d => parts.push(d));
    r.on('end', () => { const raw = Buffer.concat(parts); done({ status: r.statusCode, h: r.headers, wire: raw.length, body: r.headers['content-encoding'] === 'gzip' ? zlib.gunzipSync(raw) : raw }); });
  }).on('error', fail);
});
const api = async (p, { token, ...body } = {}) => { const r = await fetch(B + '/api' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) }); const j = await r.json(); assert.ok(r.ok, p + ': ' + JSON.stringify(j)); return j; };
const look = page => (/<meta name="tribe-look" content="(\w+)">/.exec(String(page)) || [])[1];

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'visit-'));
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_RELAY: 'off' }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 120; i++) { try { await fetch(B + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 150)); } }
    const host = await api('/bootstrap', { name: 'Maya', tribe: 'Lantern' }), code = (await api('/invites', { token: host.token })).invite.code;

    // 1. The join page is small, and lists what the app will ask for
    const join = await get('/join/' + code), listed = /'(\/shell-1\.[^']*)'\.split/.exec(String(join.body));
    ok(join.status === 200 && listed && !String(join.body).includes('__SHELL__'), 'the join page lists the app’s files');
    const early = listed[1].split(' ').map(x => x.split(':'));
    let total = join.wire;
    for (const [f, size] of early) { const r = await get(f); total += r.wire; ok(r.status === 200 && r.body.length === +size, `${f} is there, and as long as the list says`); if (+size > 2000) ok(r.h['content-encoding'] === 'gzip', f + ' travels packed'); }

    // 2. A phone's own link: the same files, at the same addresses
    const jen = await api('/join', { code, name: 'Jen' }), link = (await api('/device-link', { token: jen.token })).path;
    ok(/^\/m\/[\w-]{32,64}\/$/.test(link), 'a phone gets a link of its own');
    const page = await get(link), html = String(page.body); total += page.wire;
    ok(page.status === 200 && page.h['cache-control'] === 'no-store', 'the page behind it is never kept by a browser');
    ok(page.h['content-encoding'] === 'gzip', 'and travels packed');
    const asks = [...html.matchAll(TAG)].map(m => m[1] || m[2]).filter(u => !/^https?:/.test(u));
    assert.deepEqual(asks, early.map(([f]) => f), 'it asks for exactly what the join page fetched, so nothing is fetched twice'); n++;
    const plain = String((await get('/')).body);
    assert.deepEqual([...plain.matchAll(TAG)].map(m => '/' + (m[1] || m[2])), asks, 'and a computer’s page asks for the same files'); n++;

    // 3. The second time: "unchanged"
    for (const f of ['app.js', 'sw.js', 'styles.css', 'i18n-more.js']) {
      const a = await get(link + f), b = await get(link + f, { 'If-None-Match': a.h.etag });
      ok(a.status === 200 && a.h.etag && a.h['content-encoding'] === 'gzip' && a.h['cache-control'] === 'no-cache', `${f} under the link is packed and has a tag`);
      ok(b.status === 304 && b.wire === 0, `${f} isn’t sent again`);
    }
    ok(String((await get('/app.js')).body) === fs.readFileSync(path.join(UI, 'app.js'), 'utf8'), 'the files themselves are as they were');
    const guide = await get('/api/guide'), all = JSON.parse(guide.body);   // the quick guides ask for it at every opening
    ok(guide.h['content-encoding'] === 'gzip' && all.pages.length > 5 && all.paths.length && all.quick.guides.length, 'the Guide travels packed and is all there');
    ok((await get('/api/guide', { 'If-None-Match': guide.h.etag })).status === 304, 'and isn’t sent again');
    assert.deepEqual(await (await fetch(B + '/api/guide')).json(), all); assert.deepEqual(JSON.parse((await get('/api/guide', { 'Accept-Encoding': 'identity' })).body), all); n++;

    // 4. The offline list: what the page saves by itself is left out, and what stays is there
    const names = s => /const SHELL = \[([^\]]*)\]/.exec(String(s))[1].split(',').map(x => x.trim().slice(1, -1)).filter(Boolean);
    const whole = names(fs.readFileSync(path.join(UI, 'sw.js'), 'utf8')), short = names((await get('/sw.js')).body);
    ok(short.length > 20 && short.length < whole.length / 4, `the offline list is short: ${short.length} of ${whole.length}`);
    ok(short.every(f => whole.includes(f)) && short.includes('./') && short.includes('offline.html') && short.includes('assets/icon-192.png'), 'it still has the page and the pictures');
    ok(!short.some(f => /^assets\/fonts\/|flintwords|^i18n-more/.test(f)) && !short.includes('app.js') && !short.includes('styles.css'), 'without the scripts, styles, fonts and Flint’s word table');
    assert.deepEqual(names((await get('/sw.js?bundle=0')).body), whole, 'a page of single files keeps the whole list'); n++;
    const gone = whole.filter(f => f !== './' && !fs.existsSync(path.join(UI, f.split('?')[0]))); assert.deepEqual(gone, [], 'every file on it exists'); n++;
    let offline = 0; for (const f of short) { const r = await get(link + (f === './' ? '' : f)); ok(r.status === 200, f + ' is there'); offline += r.wire; }

    // 5. Fonts: named, there, and small
    const css = fs.readFileSync(path.join(UI, 'fonts.css'), 'utf8'), fonts = [...css.matchAll(/url\('(assets\/fonts\/[^']+)'\)/g)].map(m => m[1]);
    ok(fonts.length === 10 && fonts.every(f => fs.existsSync(path.join(UI, f))), 'ten font files, five weights in two parts');
    const latin = fonts.filter(f => /-latin\.woff2$/.test(f)); ok(latin.length === 5 && latin.every(f => fs.statSync(path.join(UI, f)).size < 60 * 1024 && whole.includes(f)), 'the part everybody needs is under 60 KB a weight, and saved for offline');
    ok(!fs.readdirSync(path.join(UI, 'assets', 'fonts')).some(f => /\.otf$/.test(f)), 'the big originals aren’t sent to anybody');
    for (const f of latin) total += (await get('/' + f)).wire;

    // 6. The look is known before the first paint
    ok(look(html) === 'on' && look(plain) === 'on', 'the page says the tribe has the new look');
    await api('/features', { token: host.token, id: 'look', on: false });
    ok(look((await get(link)).body) === 'off' && look((await get('/')).body) === 'off', 'and says so when the host turns it off');

    // 7. The limits. Main before this: 31.2 MB the first time, 2.5 MB of it on the join page
    ok(join.wire < 60 * 1024, `the join page itself: ${Math.round(join.wire / 1024)} KB`);
    ok(total < 5 * MB, `the app with its fonts: ${(total / MB).toFixed(2)} MB. What was added?`);
    ok(offline < MB, `what is saved for offline: ${(offline / MB).toFixed(2)} MB. What was added?`);
    console.log(`first_visit_live_test: ${n} checks passed (the app ${(total / MB).toFixed(2)} MB, for offline ${(offline / MB).toFixed(2)} MB)`);
  } finally { srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
