// The lesson "Your AI in the tribe" (docs/AI-HELPERS-AND-OVERSIGHT.md, wave 9): it is in the one source of lessons, on
// the website's copy and in all seven languages; Flint finds it from its own phrases and from nothing nearby; every
// step can open its place; and the two quick guides about AI helpers name the no-terminal way and Changes.
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.resolve(__dirname, '..', '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const src = JSON.parse(read('templates/quickguides.json')), t = src.tracks.find(x => x.id === 'your-ai');
ok(t && t.title === 'Your AI in the tribe' && t.steps.length === 6 && t.mins === 3, 'the track is there with six steps');
ok(t.steps.map(s => s.id).join() === 'bring,persona,make,can,changes,yes', 'in the order a person meets them');
const words = [t.title, t.intro, ...t.steps.flatMap(s => [s.title, s.text])];
ok(words.every(w => !/\b(repo|repository|sync|host|ship|merge|MCP|token|terminal command)\b/i.test(w) && !/—/.test(w)), 'plain words only');
ok(/No terminal/.test(t.steps[0].text) && /Only you can change it/.test(t.steps[1].text) && /never approves its own work/.test(t.steps[5].text), 'it says the three things that matter');
const site = JSON.parse(read('site/quick-guides.json')).tracks.find(x => x.id === 'your-ai');
ok(site && site.steps.length === 6 && site.steps[4].title === 'See what it changed', 'the website has the same lesson');
for (const l of ['es', 'pt', 'fr', 'de', 'ja', 'zh', 'ko']) { const d = JSON.parse(read(`site/lang/${l}.json`)); ok(words.every(w => d[w] && d[w] !== w), `every line is in ${l}`); }
const N = require(path.join(ROOT, 'app/ui/flintnlu.js'));
for (const a of t.asks) ok(N.trackOf(a) === 'your-ai', `Flint finds it from "${a}"`);
for (const [a, want] of [['teach me github', 'github-words'], ['the app lesson', 'first-app'], ['connect my ai', null], ['what is my ai working on', null], ['how do ai helpers work', null]]) ok(N.trackOf(a) === want, `"${a}" still goes where it did`);
const les = read('app/ui/lessons.js');
for (const s of t.steps) ok(new RegExp(`\\n    ${s.show.open}: \\(\\) =>`).test(les) && s.show.sel, `the step "${s.id}" can open its place (${s.show.open})`);
const g = id => src.guides.find(x => x.id === id);
ok(g('bring-ai').steps.some(s => /Tell your AI/.test(s) && /No terminal/.test(s)), 'Bring your own AI names the no-terminal way');
ok(g('ai-watch').steps.some(s => /Changes/.test(s)), 'See what the AI helpers are doing names Changes');
console.log(`your_ai_lesson_test: ${n} checks passed`);
