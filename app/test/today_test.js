// "Today" is the day where the person is. toISOString() gives London's: in Phoenix that is tomorrow from 5 in the afternoon, and
// in Tokyo it is yesterday until 9 in the morning. The app asks TribeUI.today() (app/ui/uikit.js). This looks for the old way in
// every script a browser runs, and checks today() itself in both places.
//   node app/test/today_test.js        (nothing is started)
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert'), { execFileSync } = require('child_process');
const ui = path.join(__dirname, '..', 'ui'), files = [ui, path.join(ui, 'both')].flatMap(d => fs.readdirSync(d).filter(f => f.endsWith('.js')).map(f => path.join(d, f)));
const wrong = files.flatMap(f => fs.readFileSync(f, 'utf8').split('\n').map((l, n) => (/(?:toISOString|\biso|\bnow)\(\)\.(?:slice|substring|substr)\(0, ?10\)|toISOString\(\)\.split\(['"]T['"]\)/.test(l.replace(/(^|\s)\/\/.*$/, '')) ? `${path.relative(ui, f)}:${n + 1}` : '')).filter(Boolean));
assert.ok(files.length > 300, 'found the scripts: ' + files.length);
assert.deepStrictEqual(wrong, [], 'these take the day in London. Use TribeUI.today(), or TribeUI.today(date) for another day');
const kit = fs.readFileSync(path.join(ui, 'uikit.js'), 'utf8'), today = (/today: (\(.*?\) => .*?),\s*(?:\/\/.*)?\n/.exec(kit) || /const today = (.*?);\n/.exec(kit) || [])[1];
assert.ok(today, 'found today() in uikit.js');
const at = (zone, iso) => execFileSync(process.execPath, ['-e', `const today = ${today}; console.log(today(new Date('${iso}')))`], { env: { ...process.env, TZ: zone } }).toString().trim();
assert.strictEqual(at('America/Phoenix', '2026-12-25T02:00:00Z'), '2026-12-24', 'evening in Phoenix');
assert.strictEqual(at('Asia/Tokyo', '2026-12-24T18:00:00Z'), '2026-12-25', 'night in Tokyo');
console.log(`ok  today: ${files.length} scripts ask for the day where the person is`);
