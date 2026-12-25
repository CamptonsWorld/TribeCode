// Team votes in chat, on a tribe's computer. Everything a vote does is in app/ui/both/votes.js, which a tribe that lives in a
// browser runs too (app/ui/soloserver.js). Here it gets what only a computer has: the test hooks and the session tribes.
'use strict';
const make = require('../app/ui/both/votes.js');
const features = require('./sessionfeatures');   // the Test/UCPS behaviours, per tribe (docs/TEST-TO-REAL-APP.md)

module.exports = o => make({ env: process.env, session: () => features.session(), ...o });
Object.assign(module.exports, { parseCommand: make.parseCommand, looksLikeDecision: make.looksLikeDecision, draftFrom: make.draftFrom });
