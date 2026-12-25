// The bug inbox on a tribe's computer: what happens to a bug is app/ui/both/bugs.js, which a tribe that lives in a browser runs
// too (app/ui/soloserver.js). Here it gets the notification hub and a folder for what is attached: uploads/bugs/<bug id>/<name>.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const make = require('../app/ui/both/bugs.js');
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', txt: 'text/plain; charset=utf-8', log: 'text/plain; charset=utf-8', json: 'application/json', pdf: 'application/pdf', mp4: 'video/mp4', webm: 'video/webm' };

module.exports = ({ store, ...o }) => {
  const at = (bid, name) => {
    const full = path.join(store.p('uploads', 'bugs', bid), name); if (!full.startsWith(store.p('uploads'))) throw Object.assign(new Error('bad file name'), { status: 400 });   // never outside the tribe folder
    return full;
  };
  const files = {
    has: (bid, name) => fs.existsSync(at(bid, name)),
    put(bid, name, data) { const f = at(bid, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(data, 'base64')); },
    send(req, res, bid, name) {
      res.writeHead(200, { 'Content-Type': MIME[(name.split('.').pop() || '').toLowerCase()] || 'application/octet-stream', 'Content-Disposition': `inline; filename="${name}"`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=3600' });
      return res.end(fs.readFileSync(at(bid, name)));
    },
  };
  return make({ store, bus: require('./bus'), files, ...o });
};
