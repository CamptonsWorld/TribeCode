// The suggestion engine on a tribe's computer: the queue and what it learns is app/ui/both/suggest.js, which a tribe that lives in
// a browser runs too (app/ui/soloserver.js). Here it gets its folder, and a reader for what was said (server/sitesuggest.js).
'use strict';
const make = require('../app/ui/both/suggest.js');

module.exports = ({ siteComments = () => [], ...o }) => {
  const { base, P, nameOf = x => x, loadTasks = () => [], log = () => {} } = o;
  // what may be read: the same rules as the website's suggestions
  const reader = require('./sitesuggest.js')({ base, P, tasks: { load: () => loadTasks() }, nameOf, loadCfg: () => null, loadComments: pid => siteComments(pid), log });
  return make({ said: pid => reader.gather(pid), folder: () => { try { require('node:fs').mkdirSync(require('node:path').join(base.root, '.tribe', 'suggest'), { recursive: true }); } catch {} }, ...o });
};
