#!/usr/bin/env node
// Writes docs/CODE-MAP.md: every code file in one line, so nobody has to guess where something lives. The line is the
// first sentence of the comment at the top of the file, and the doc that comment names, so the map can't fall behind:
// to change a line, change the comment. scripts/dev/release.js writes it again for every release.
//   node scripts/dev/code-map.js           write docs/CODE-MAP.md
//   node scripts/dev/code-map.js --check   exit 1 when a file has no first comment, or the page is out of date
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..'), OUT = path.join(ROOT, 'docs', 'CODE-MAP.md'), MAX = 150;
// folder, title, which files, one line on the folder
const AREAS = [
  ['server', 'The tribe server', /\.js$/, 'Plain Node, no packages. `index.js` starts everything and answers `/api`; each other file is one feature or one shared piece. Most features have a screen of the same name in `app/ui`.'],
  ['app/ui', 'The app people see', /\.js$/, 'Plain browser JavaScript, loaded by `index.html`. A file ending in `-core` or `core` has no screen: the browser, the server and the tests share it. The styles are in the `.css` file of the same name.'],
  ['app/ui/both', 'Parts that run in both places', /\.js$/, 'The same file runs on a tribe’s computer (`server/<name>.js` is a one-line wrapper) and in a tribe that lives in a browser (`app/ui/soloserver.js`). What such a file may use: [COPIES.md](COPIES.md).'],
  ['app/ui/canvas', 'The design canvas', /\.js$/, ''],
  ['app/ui/sitefx', 'Moving backgrounds for websites', /\.js$/, ''],
  ['app/src-tauri/src', 'The desktop app', /\.rs$/, 'A Tauri window around the same app, with the server inside it.'],
  ['relay/src', 'The relay and TribeCode Cloud', /\.m?js$/, 'Runs at Cloudflare. How it works: [relay/README.md](../relay/README.md).'],
  ['site', 'The website', /\.js$/, 'Scripts of tribecode.org. The pages are the `.html` files beside them.'],
  ['bin', 'The one-line start', /\.js$/, ''],
  ['scripts', 'Tools for running a tribe', /\.(js|mjs|py)$/, ''],
  ['scripts/dev', 'Tools for working on TribeCode', /\.(js|mjs|py)$/, 'More on the ones you will use: [DEV-TOOLS.md](DEV-TOOLS.md).'],
];
// a file whose first comment is about its first line, not the file
const SAY = { 'app/src-tauri/src/main.rs': 'The desktop window: starts the tribe server that ships inside the app, shows its page, and does what a web page can’t (links that open the app, notifications, updating itself)' };

// the comment at the top of a file, as one line of plain text
function header(text, file) {
  let t = text.replace(/^\ufeff/, '').replace(/\r\n/g, '\n').replace(/^#!.*\n/, '');
  if (/\.py$/.test(file)) {
    t = t.replace(/^(?:#.*coding.*\n|\s)*/, '');
    const m = /^(?:[rbu]*)("""|''')([\s\S]*?)\1/.exec(t), h = !m && /^(?:#[^\n]*\n)+/.exec(t);
    return (m ? m[2] : h ? h[0].replace(/^# ?/gm, '') : '').replace(/\s+/g, ' ').trim();
  }
  t = t.replace(/^\s*(?:'use strict';\s*)?/, '');
  const line = /^(?:\/\/[^\n]*(?:\n|$)[ \t]*)+/.exec(t), block = !line && /^\/\*([\s\S]*?)\*\//.exec(t);
  return (line ? line[0].replace(/^[ \t]*\/\/[/!]? ?/gm, '') : block ? block[1].replace(/^\s*\* ?/gm, '') : '').replace(/\s+/g, ' ').trim();
}
// its first sentence, without the "(feat/x, docs/Y.md)" note, short enough for a table
function sentence(h) {
  let s = h.replace(/\s*\((?:[^()]*\b(?:feat|fix|docs|harden|polish|pass|p\d+|wave)\b[^()]*)\)/g, '').replace(/^(?:[a-z0-9]+\/[a-z0-9-]+|v\d[\w.]*[^:]{0,24}): /i, '');
  const end = /^(.{25,}?[.!?])(?= [A-Z0-9`"“(•-]| (?:node|npm|python3|window\.) ?|$)(?<!\b(?:e\.g|i\.e|etc|vs|St)\.)/.exec(s); if (end) s = end[1];
  s = s.replace(/\s+/g, ' ').trim();
  if (s.length > MAX) { s = s.slice(0, MAX); s = s.slice(0, Math.max(s.lastIndexOf(' '), 80)).replace(/[\s,;:(“"–—-]+$/, '') + '…'; }
  return s.replace(/[.:]$/, '').replace(/\|/g, '/').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\*/g, '\\*').replace(/_/g, '\\_');
}
const docsOf = h => [...new Set([...h.matchAll(/\bdocs\/([A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\.md)\b/g)].map(m => m[1]))].filter(d => fs.existsSync(path.join(ROOT, 'docs', d))).slice(0, 2);

function build() {
  const bare = []; let n = 0;
  const out = ['# Code map', '', 'Every code file in one line. Made by `node scripts/dev/code-map.js` from the first comment in each file: do not edit this page by hand, change the comment.',
    '', 'New here? Read the short tour in [HANDOFF.md](../HANDOFF.md) first, then look a file up on this page. The tests are in `app/test`, one per feature.', ''];
  for (const [dir, title, re, about] of AREAS) {
    const files = fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).filter(e => e.isFile() && re.test(e.name)).map(e => e.name).sort((a, b) => a.localeCompare(b, 'en'));
    if (!files.length) continue;
    out.push(`## ${title}`, '', `\`${dir}/\`, ${files.length} ${files.length === 1 ? 'file' : 'files'}.${about ? ' ' + about : ''}`, '', '| File | What it does | Doc |', '| --- | --- | --- |');
    for (const f of files) {
      const h = header(fs.readFileSync(path.join(ROOT, dir, f), 'utf8').slice(0, 6000), f); if (!h) bare.push(`${dir}/${f}`);
      out.push(`| [${f}](../${dir}/${f}) | ${SAY[`${dir}/${f}`] || (h ? sentence(h) : '')} | ${docsOf(h).map(d => `[${path.basename(d, '.md')}](${d})`).join(' ')} |`); n++;
    }
    out.push('');
  }
  out.push(`${n} files.`, '');
  return { text: out.join('\n'), n, bare };
}

if (require.main === module) {
  const r = build();
  if (process.argv.includes('--check')) {
    if (r.bare.length) { console.error('files with no comment at the top (say in a sentence what the file is for):\n  ' + r.bare.join('\n  ')); process.exit(1); }
    const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') : '';
    if (cur !== r.text) { console.error('docs/CODE-MAP.md is out of date. Run: node scripts/dev/code-map.js'); process.exit(1); }
    console.log(`code-map: up to date (${r.n} files)`);
  } else { fs.writeFileSync(OUT, r.text); console.log(`code-map: wrote docs/CODE-MAP.md (${r.n} files${r.bare.length ? `, ${r.bare.length} with no comment` : ''})`); }
}
module.exports = { build, header, sentence };
