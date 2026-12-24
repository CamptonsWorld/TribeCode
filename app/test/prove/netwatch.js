// Loaded into the server with --require by the promise tests. Writes down every host the process looks up or connects
// to, before the connection is made, so the test can say exactly what the server tried to reach. It blocks nothing.
'use strict';
const fs = require('node:fs'), net = require('node:net'), dns = require('node:dns');
const file = process.env.TRIBE_PROVE_NETLOG;
const note = h => { if (file && h) try { fs.appendFileSync(file, String(h) + '\n'); } catch {} };
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...a) {
  const o = Array.isArray(a[0]) ? a[0][0] : a[0];
  if (o && typeof o === 'object' && !o.path) note(o.host || o.hostname || 'localhost');
  else if (typeof o === 'number') note(typeof a[1] === 'string' ? a[1] : 'localhost');
  return connect.apply(this, a);
};
for (const k of ['lookup', 'resolve', 'resolve4', 'resolve6']) { const f = dns[k]; if (typeof f === 'function') dns[k] = function (h, ...r) { note(h); return f.call(this, h, ...r); }; }
if (dns.promises) for (const k of ['lookup', 'resolve', 'resolve4', 'resolve6']) { const f = dns.promises[k]; if (typeof f === 'function') dns.promises[k] = function (h, ...r) { note(h); return f.call(this, h, ...r); }; }
