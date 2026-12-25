// The Work board's lanes on a tribe's computer: what they hold and who may do what is app/ui/both/lanes.js, which a tribe that
// lives in a browser runs too (app/ui/soloserver.js). Here they get their files.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const make = require('../app/ui/both/lanes.js');

module.exports = o => make({
  folder: () => { try { fs.mkdirSync(path.join(o.base.root, '.tribe', 'lanes'), { recursive: true }); } catch {} },
  writeVision: text => fs.writeFileSync(o.store.p('VISION.md'), text),
  savedAt: rel => fs.statSync(o.store.p(rel)).mtime.toISOString(),
  stamp: (rel, at) => fs.utimesSync(o.store.p(rel), new Date(at), new Date(at)),
  ...o,
});
