#!/usr/bin/env node
// Split a one-file experience (an index.html with its CSS and JS inside) into a folder of plain files, so a session's
// helpers (the host's Claude, a guest's AI) edit small files instead of one huge page (docs/SESSION-LINKS.md).
//
//   node scripts/split-html.js "<folder or index.html>" [--dry]
//
// Each inline <style> becomes styles.css (styles-2.css…) and each inline classic <script> becomes app.js (app-2.js…),
// linked from the same place in the page, so the order the browser runs them in does not change. Scripts with a src,
// modules, JSON and other data blocks stay where they are. The folder's git history gets a commit before and after
// (git is started if the folder has none), so the split is one step back in History.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');

function split(html) {
  const files = [];
  let css = 0, js = 0;
  let out = html.replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi, (all, attrs, body) => {
    if (/\bmedia\s*=/.test(attrs) || !body.trim()) return all;   // keep media-specific or empty blocks as they are
    const name = ++css === 1 ? 'styles.css' : `styles-${css}.css`;
    files.push({ name, text: body.replace(/^\n+/, '').replace(/\s+$/, '') + '\n' });
    return `<link rel="stylesheet" href="${name}">`;
  });
  out = out.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (all, attrs, body) => {
    if (/\bsrc\s*=/.test(attrs) || !body.trim()) return all;
    const type = (attrs.match(/\btype\s*=\s*["']?([^"'\s>]+)/i) || [])[1];
    if (type && !/^(text|application)\/(javascript|ecmascript)$/i.test(type)) return all;   // modules, JSON, templates stay inline
    if (/<\/?script/i.test(body) || /\bdocument\.write\s*\(/.test(body)) return all;          // odd cases stay as they were
    const name = ++js === 1 ? 'app.js' : `app-${js}.js`;
    files.push({ name, text: body.replace(/^\n+/, '').replace(/\s+$/, '') + '\n' });
    const keep = attrs.replace(/\btype\s*=\s*["'][^"']*["']/i, '').trim();
    return `<script src="${name}"${keep ? ' ' + keep : ''}></script>`;
  });
  return { html: out, files };
}
module.exports = { split };

if (require.main === module) {
  const arg = process.argv[2], dry = process.argv.includes('--dry');
  if (!arg) { console.log('node scripts/split-html.js "<folder or index.html>" [--dry]'); process.exit(1); }
  let f = path.resolve(arg); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { console.error('  No index.html there: ' + f); process.exit(1); }
  const dir = path.dirname(f), r = split(fs.readFileSync(f, 'utf8'));
  if (!r.files.length) { console.log('  Nothing inline to split. The page already uses separate files.'); process.exit(0); }
  const clash = r.files.find(x => fs.existsSync(path.join(dir, x.name)));
  if (clash) { console.error(`  ${clash.name} is already in the folder. Move it first so nothing is overwritten.`); process.exit(1); }
  console.log(`  ${path.basename(f)} -> ${r.files.map(x => `${x.name} (${Math.round(x.text.length / 1024)} KB)`).join(', ')}`);
  if (dry) process.exit(0);
  const git = (...a) => { try { execFileSync('git', a, { cwd: dir, stdio: 'ignore' }); } catch {} };
  if (!fs.existsSync(path.join(dir, '.git'))) git('init', '-q');
  git('add', '-A'); git('-c', 'user.name=TribeCode', '-c', 'user.email=session@tribecode.local', 'commit', '-qm', 'Before splitting the page into files');
  for (const x of r.files) fs.writeFileSync(path.join(dir, x.name), x.text);
  fs.writeFileSync(f, r.html);
  git('add', '-A'); git('-c', 'user.name=TribeCode', '-c', 'user.email=session@tribecode.local', 'commit', '-qm', 'Split the page into index.html, styles and scripts');
  console.log('  Done. The page works the same; helpers now edit the smaller files.');
}
