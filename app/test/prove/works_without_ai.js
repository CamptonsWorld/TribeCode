// PROMISE: Works with no AI. Flint understands everyday requests with no model, no key and no network.
// Loads Flint's understanding engine by itself (the same file the app uses) with the network switched off for this
// process, and asks it plain things, typos included.
'use strict';
const assert = require('node:assert/strict');
const net = require('node:net'), path = require('node:path');
const { ROOT } = require('./lib.js');
net.Socket.prototype.connect = function () { throw new Error('the network is off for this proof'); };
const NLU = require(path.join(ROOT, 'app', 'ui', 'flintnlu.js'));
const catalog = NLU.catalog();
assert.ok(catalog.length >= 150, 'Flint knows at least 150 actions with no AI (has ' + catalog.length + ')');
const asks = ['add a task to fix the login page', 'swtich to drak mode', 'switch to dark mode', 'start a timer for 10 minutes'];
let understood = 0;
for (const a of asks) { const r = NLU.parse(a); if (r && r.steps && r.steps.length && r.steps.every(st => st.intent)) understood++; else console.error('not understood: ' + a); }
assert.equal(understood, asks.length, 'every plain request is understood');
console.log(`ok: ${catalog.length} actions and ${asks.length} of ${asks.length} plain requests understood, with no AI and the network off`);
