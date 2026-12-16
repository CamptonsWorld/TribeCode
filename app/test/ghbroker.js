// The relay's GitHub sign-in broker (relay/src/ghauth.mjs) as a plain Node server, for tests (gh_web_signin_test.js,
// e2e_gh_web_signin.py). Usage: node app/test/ghbroker.js <port> <fake GitHub URL> [client id]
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
module.exports = { start };
if (require.main === module) {
  const [port, gh, cid] = process.argv.slice(2);
  start(Number(port) || 0, { GH_CLIENT_ID: cid || 'Iv23liTestApp0001', GH_CLIENT_SECRET: 's3cret-for-tests', GH_STATE_KEY: 'k'.repeat(40), GH_WEB: gh, GH_API: gh, ROOT_DOMAIN: 'tribecode.test' })
    .then(s => console.log('broker on ' + s.address().port));
}
