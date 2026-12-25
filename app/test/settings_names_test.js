// "You can change it in Settings › …" has to lead somewhere. The app says so in about 70 places, and Settings has been
// sorted anew more than once: 45 of them named a section that was gone. This reads the names from settings.js and looks at
// every such hint in the app and the server: the first name must be a section, and the second one something in it.
//   node app/test/settings_names_test.js        (nothing is started)
// Moved or renamed a section? Change the hints it lists, and the rows in i18n.js and i18n-more.js that hold them.
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..', '..'), ui = path.join(ROOT, 'app/ui'), server = path.join(ROOT, 'server');
const plain = s => s.replace(/&amp;/g, '&').replace(/<[^>]*>/g, '').replace(/\\'/g, "'").trim();
const files = [ui, path.join(ui, 'both'), server].flatMap(d => fs.readdirSync(d).filter(f => /\.(js|html)$/.test(f) && !/^(i18n|aiguides-data|guide-data)/.test(f)).map(f => path.join(d, f)));
const src = Object.fromEntries(files.map(f => [path.relative(ROOT, f), fs.readFileSync(f, 'utf8')]));
const set = src[path.join('app', 'ui', 'settings.js')];
const tabs = [...set.slice(set.indexOf('const TABS = ['), set.indexOf('];', set.indexOf('const TABS = ['))).matchAll(/label: '([^']+)'/g)].map(m => plain(m[1]));
assert.ok(tabs.length > 8 && tabs.includes('Plan & AI'), 'found the sections of Settings: ' + tabs);
// a row or a part of a section: row('Name', …), sec('Name', …), and the ones other files add (title: 'Name', <b>Name</b>, a button)
const things = new Set(Object.values(src).flatMap(t => [...t.matchAll(/\b(?:row|sec)\((['"])((?:(?!\1)[^\\]|\\.)+)\1|title: '((?:[^'\\]|\\.)+)'|<(?:b|h3|button)[^>]*>([^<$]{2,60})<\/(?:b|h3|button)>/g)].map(m => plain(m[2] || m[3] || m[4]))));
// The settings of other programs, which the app speaks of too. Each is named by its whole hint, so a new one is looked at.
const FOREIGN = ['Developer settings', 'Developer ›', 'Developer >', 'Fine-grained tokens', 'Privacy & Security', 'Pages', 'MCP', 'AI › MCP Servers', 'API.'];
const code = (f, l) => {   // the line without its comment
  if (/^\s*(\/\/|\*|\/\*)/.test(l)) return ''; if (f.endsWith('.html')) return l.replace(/<!--.*?-->/g, '').replace(/^(\s*)\/\/.*$/, '').replace(/;\s*\/\/ .*$/, ';');
  for (let i = 0, q = ''; i < l.length; i++) { const c = l[i]; if (c === '\\') i++; else if (q) { if (c === q) q = ''; } else if ('\'"`'.includes(c)) q = c; else if (l.startsWith('//', i) && /[\s;{}),]/.test(l[i - 1] || ' ')) return l.slice(0, i); }
  return l;
};
let seen = 0; const wrong = [];
for (const [f, text] of Object.entries(src)) text.split('\n').forEach((raw, n) => {
  const l = code(f, raw);
  for (const m of l.matchAll(/Settings (?:›|→|>) /g)) {
    const hint = plain(l.slice(m.index + m[0].length).replace(/&amp;/g, '&'));
    if (FOREIGN.some(x => hint.startsWith(x))) continue;
    seen++;
    const tab = tabs.find(t => hint.startsWith(t));
    if (!tab) { wrong.push(`${f}:${n + 1}  no section "${hint.slice(0, 40)}…"`); continue; }
    const rest = hint.slice(tab.length); if (!rest.startsWith(' › ')) continue;
    if (![...things].some(t => rest.slice(3).startsWith(t))) wrong.push(`${f}:${n + 1}  nothing called "${rest.slice(3, 43)}…" (in ${tab})`);
  }
});
assert.ok(seen > 40, 'found the hints: ' + seen);
assert.deepStrictEqual(wrong, [], `these hints lead nowhere. Settings has: ${tabs.join(', ')}`);
console.log(`ok  settings_names: ${seen} hints lead to a section that is there`);
