// The storehouse on a tribe's computer: app/ui/both/storehouse.js, which a tribe that lives in a browser runs too
// (app/ui/soloserver.js).
'use strict';
const make = require('../app/ui/both/storehouse.js');

module.exports = o => make({ env: process.env, ...o });
