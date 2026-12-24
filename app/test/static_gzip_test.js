// The app's own text files go out gzipped when the browser asks (perf audit 2026-12-08): the bytes unpack to exactly the
// file on disk, the ETag differs per encoding so a cached plain copy is never served as gzip, a revalidation is a 304,
// a client that doesn't ask gets plain bytes, and pictures are never packed.
// Usage: node app/test/static_gzip_test.js
'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), zlib = require('node:zlib');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 7900 + Math.floor(Math.random() * 300);
const get = (p, headers = {}) => new Promise((resolve, reject) => {
  http.get({ host: '127.0.0.1', port: PORT, path: p, headers }, res => { const parts = []; res.on('data', d => parts.push(d)); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) })); }).on('error', reject);
});
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gzip-'));
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', dir + '/tribe', '--ollama', 'http://localhost:9'], { env: { ...process.env, HOME: dir, TRIBE_TEST: '1', TRIBE_NO_GH: '1', TRIBE_NO_DOWNLOAD: '1' }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 120; i++) { try { await get('/api/health'); break; } catch { await new Promise(r => setTimeout(r, 150)); } }
    const disk = fs.readFileSync(path.join(ROOT, 'app/ui/i18n-more.js'));
    const gz = await get('/i18n-more.js', { 'Accept-Encoding': 'gzip, deflate, br' });
    assert.equal(gz.status, 200);
    assert.equal(gz.headers['content-encoding'], 'gzip', 'packed when asked');
    assert.match(gz.headers.vary || '', /Accept-Encoding/);
    assert.ok(gz.body.length < disk.length / 2, `much smaller (${gz.body.length} of ${disk.length})`);
    assert.ok(zlib.gunzipSync(gz.body).equals(disk), 'unpacks to the file on disk');
    const again = await get('/i18n-more.js', { 'Accept-Encoding': 'gzip' });
    assert.ok(again.body.equals(gz.body), 'second answer comes from the packed copy');
    const plain = await get('/i18n-more.js');
    assert.equal(plain.headers['content-encoding'], undefined, 'plain when not asked');
    assert.ok(plain.body.equals(disk));
    assert.notEqual(plain.headers.etag, gz.headers.etag, 'each encoding has its own ETag');
    assert.equal((await get('/i18n-more.js', { 'Accept-Encoding': 'gzip', 'If-None-Match': gz.headers.etag })).status, 304, 'revalidation is cheap');
    assert.equal((await get('/i18n-more.js', { 'If-None-Match': gz.headers.etag })).status, 200, 'a gzip ETag never validates a plain copy');
    assert.equal((await get('/i18n-more.js', { 'Accept-Encoding': 'gzip;q=0' })).headers['content-encoding'], undefined, 'q=0 means no');
    const page = await get('/', { 'Accept-Encoding': 'gzip' });
    assert.equal(page.headers['content-encoding'], 'gzip');
    assert.match(zlib.gunzipSync(page.body).toString(), /<meta name="tribe-version" content="\d+\.\d+\.\d+/, 'the page is stamped before packing');
    const png = fs.readdirSync(path.join(ROOT, 'app/ui/assets/pets')).find(f => f.endsWith('.png'));
    const pic = await get('/assets/pets/' + png, { 'Accept-Encoding': 'gzip' });
    assert.equal(pic.status, 200); assert.equal(pic.headers['content-encoding'], undefined, 'pictures are already packed');
    console.log('static_gzip_test: passed');
  } finally { srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
