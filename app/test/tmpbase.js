// Where the live tests make their throwaway folders. On Windows os.tmpdir() is under AppData, which the session-link
// folder check rightly refuses (a system folder), so there the tests use <drive>:\tribe-tests instead.
// Set TRIBE_TEST_TMP to put them somewhere else.
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const base = process.env.TRIBE_TEST_TMP
  || (process.platform === 'win32' ? path.join(path.parse(os.tmpdir()).root, 'tribe-tests') : os.tmpdir());
fs.mkdirSync(base, { recursive: true });
module.exports = base;
