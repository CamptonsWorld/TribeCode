// The calendar on a tribe's computer: app/ui/both/plan.js, which a tribe that lives in a browser runs too
// (app/ui/soloserver.js). Here it gets its folder and the notification hub.
'use strict';
const make = require('../app/ui/both/plan.js');

module.exports = o => make({ bus: require('./bus'), env: process.env, place: () => o.store.p('.tribe'), folder: () => { try { require('node:fs').mkdirSync(o.store.p('calendar'), { recursive: true }); } catch {} }, ...o });
module.exports.occurrences = make.occurrences;
