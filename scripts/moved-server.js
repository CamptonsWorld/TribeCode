#!/usr/bin/env node
// The old address of a tribe that moved to TribeCode Cloud (docs/CLOUD-HOME-PC-LINK.md), and nothing else.
//
//   node scripts/moved-server.js --to https://ucps.tribecode.org [--port 4970]
//
// Every page sends the browser to the new address; one that has the sign-in cookie takes its key along in the #fragment,
// and the new address checks it (POST /api/moved). The API answers 410 with the new address. Unlike the full server with
// TRIBE_MOVED_TO, this runs none of the tribe's own work (Telegram, reminders, the AI), so nothing happens twice while the
// tribe runs in the cloud, and it reads no tribe data at all.
'use strict';
const http = require('node:http');
const { hopPage } = require('../server/cloudlink');

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const TO = String(opt('--to', process.env.TRIBE_MOVED_TO || '')).replace(/\/+$/, '');
const PORT = Number(opt('--port', process.env.TRIBE_PORT || 4970));
if (!/^https:\/\/[^/\s?#]+$/.test(TO)) { console.error('moved-server: --to https://<name>.tribecode.org'); process.exit(1); }

const cookieToken = req => { const m = String(req.headers.cookie || '').match(/(?:^|;\s*)tribe_s=([^;]+)/); try { return m ? decodeURIComponent(m[1]) : ''; } catch { return ''; } };
const server = http.createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  if (req.method === 'GET' && p === '/api/health') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(JSON.stringify({ ok: true, movedTo: TO })); }
  if (req.method === 'GET' && !p.startsWith('/api/') && p !== '/mcp') {
    const k = cookieToken(req);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' });
    return res.end(hopPage(TO, /^[\w-]{16,200}$/.test(k) && !k.startsWith('tca_') ? k : ''));
  }
  res.writeHead(410, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify({ error: 'This tribe moved to ' + TO, movedTo: TO }));
});
server.listen(PORT, process.env.TRIBE_HOST || '0.0.0.0', () => console.log(`${new Date().toLocaleTimeString()} the old address on ${PORT} sends everyone to ${TO}`));
