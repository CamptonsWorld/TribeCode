// Scheduled meetings on a tribe's computer: app/ui/both/meetings.js, which a tribe that lives in a browser runs too
// (app/ui/soloserver.js).
'use strict';
const make = require('../app/ui/both/meetings.js');

module.exports = o => make({ bus: require('./bus'), env: process.env, ...o });
