#!/usr/bin/env node
// One name, one feature. The app's stylesheets are served as one file, so when two features give the same class a look
// of its own, each gets a bit of the other's: the chat's header on a phone wore the Company page's box, a switch in
// Settings was as tall as a colour swatch. This test reads the stylesheets of app/ui/index.html and names every class
// that two stylesheets define from scratch (a rule for ".xy" alone, outside a media query) and that two scripts draw.
// Give yours another prefix.
//   node app/test/css_names_test.js
const fs = require('fs'), path = require('path');
const UI = path.join(__dirname, '..', 'ui');

// Sheets that dress other features on purpose: the shared pieces, the colours, and the layouts for phones.
const LAYERS = new Set(['uikit.css', 'palette.css', 'readability.css', 'emojiflat.css', 'styles.css', 'live.css', 'creatorshell.css', 'shell.css', 'motionui.css', 'motion.css', 'mobile.css', 'mobile2.css']);
// One look in several places on purpose: small helpers, and pieces that two files of one feature share.
const SHARED = {
  linkish: 'a button that looks like a link', 'sr-only': 'words for screen readers only', sr: 'words for screen readers only',
  apc: 'the App Creator and its second file', 'apc-hint': 'the App Creator and its second file', 'apc-mid': 'the App Creator and its second file',
  'ac-back': 'Learn and its quick guides', reacts: 'reactions in the chat', rx: 'reactions in the chat', 'day-sep': 'the line with the day, in chat and threads', 'pvw-body': 'the preview and its pins',
};

const sheets = [...new Set([...fs.readFileSync(path.join(UI, 'index.html'), 'utf8').matchAll(/href="([\w-]+\.css)/g)].map(m => m[1]))].filter(f => !LAYERS.has(f) && fs.existsSync(path.join(UI, f)));
const own = new Map();   // class -> the sheets that define it from scratch
for (const f of sheets) {
  const css = fs.readFileSync(path.join(UI, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''); let depth = 0;
  for (const part of css.match(/[^{}]*[{}]/g) || []) {
    if (part.endsWith('}')) { depth--; continue; }
    const sel = part.slice(0, -1).trim();
    if (depth++ === 0 && !sel.startsWith('@')) for (const s of sel.split(',')) { const m = /^\.([\w-]+)$/.exec(s.trim()); if (m) own.set(m[1], (own.get(m[1]) || new Set()).add(f)); }
  }
}
const scripts = fs.readdirSync(UI).filter(f => f.endsWith('.js') && !f.startsWith('i18n')).map(f => fs.readFileSync(path.join(UI, f), 'utf8'));
const drawn = name => scripts.filter(t => new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(t)).length;
const twice = [...own].filter(([name, files]) => files.size > 1 && drawn(name) > 1);
let bad = 0;
for (const [name, files] of twice) if (!SHARED[name]) { bad++; console.log(`  ✗ .${name} is defined in ${[...files].join(' and ')}: give one of them its own name`); }
for (const n of Object.keys(SHARED)) if (!twice.some(([name]) => name === n)) { bad++; console.log(`  ✗ .${n} is on this test's list of shared names, but it isn't shared any more: take it off`); }
console.log(bad ? `css_names_test: ${bad} to put right` : `css_names_test: PASS, ${own.size} names in ${sheets.length} stylesheets, each belongs to one feature`);
process.exit(bad ? 1 : 0);
