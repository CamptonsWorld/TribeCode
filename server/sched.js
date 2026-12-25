// Scheduled messages and reminders on a tribe's computer: app/ui/both/sched.js, which a tribe that lives in a browser runs too
// (app/ui/soloserver.js). Here it gets its folder and the notification hub.
'use strict';
const fs = require('node:fs');
const make = require('../app/ui/both/sched.js');

module.exports = o => make({ bus: require('./bus'), env: process.env, folder: () => { try { fs.mkdirSync(o.store.p('sched'), { recursive: true }); } catch {} }, ...o });
