// The relay's GitHub sign-in broker (relay/src/ghauth.mjs) as a plain Node server, for tests (gh_web_signin_test.js,
// e2e_gh_web_signin.py), and a small browser to go through it with: browser() and press().
// Usage: node app/test/ghbroker.js <port> <fake GitHub URL> [client id]
'use strict';
const http = require('node:http'), path = require('node:path');
async function start(port, env) {
  const { ghAuth } = await import(path.join(__dirname, '..', '..', 'relay', 'src', 'ghauth.mjs'));
  const srv = http.createServer(async (req, res) => {
    const ch = []; for await (const c of req) ch.push(c);
    const r = await ghAuth(new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(ch) }), env);
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise(r => srv.listen(port, '127.0.0.1', r)); return srv;
}
// A browser: it keeps cookies, follows redirects and remembers every hop. stop(url): leave that hop unvisited.
function browser() {
  const jar = new Map(), put = c => { const [pair, ...attrs] = String(c).split(/;\s*/), i = pair.indexOf('='), [k, v] = [pair.slice(0, i), pair.slice(i + 1)]; if (attrs.some(a => /^max-age=0$/i.test(a))) jar.delete(k); else jar.set(k, v); };
  async function go(u, { method = 'GET', form, headers = {}, stop = () => false } = {}) {
    const hops = [];
    for (let i = 0; i < 8; i++) {
      if (stop(u)) return { hops, stopped: u };
      const r = await fetch(u, { redirect: 'manual', method, headers: { ...headers, ...(jar.size ? { Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') } : {}) }, ...(form ? { body: new URLSearchParams(form) } : {}) });
      hops.push({ url: u, status: r.status }); for (const c of r.headers.getSetCookie()) put(c);
      if (r.status >= 300 && r.status < 400) { u = new URL(r.headers.get('location'), u).href; method = 'GET'; form = null; headers = {}; continue; }
      return { hops, status: r.status, text: await r.text(), url: u, headers: r.headers };
    }
    throw new Error('too many redirects');
  }
  return { jar, put, go };
}
// the button on a page that asks: its form's address and fields, plus the button that is pressed
const press = (b, at, more = {}, opt = {}) => { const form = Object.fromEntries([...at.text.matchAll(/<input type="hidden" name="(\w+)" value="([^"]*)"/g)].map(m => [m[1], m[2]])); return b.go(new URL(/<form method="post" action="([^"]+)"/.exec(at.text)[1], at.url).href, { method: 'POST', form: { ...form, ...more }, ...opt }); };
module.exports = { start, browser, press };
if (require.main === module) {
  const [port, gh, cid] = process.argv.slice(2);
  start(Number(port) || 0, { GH_CLIENT_ID: cid || 'Iv23liTestApp0001', GH_CLIENT_SECRET: 's3cret-for-tests', GH_STATE_KEY: 'k'.repeat(40), GH_WEB: gh, GH_API: gh, ROOT_DOMAIN: 'tribecode.test' })
    .then(s => console.log('broker on ' + s.address().port));
}
