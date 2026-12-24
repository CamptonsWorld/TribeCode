#!/usr/bin/env node
// Writes docs/DOCS-INDEX.md from docs/docs-map.json, so the index can't fall behind (docs/DOCS-AUDIT.md).
// Every doc sits under one topic with one line and a status. A doc nobody sorted yet is still listed, under
// "New, not sorted yet", with its own title: add it to docs/docs-map.json when you can.
//   node scripts/dev/docs-index.js           write docs/DOCS-INDEX.md
//   node scripts/dev/docs-index.js --check   exit 1 when the map names a doc that is gone, or the page is out of date
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..'), OUT = path.join(ROOT, 'docs', 'DOCS-INDEX.md');
const STATUS = { current: 'current', plan: 'being built', done: 'built', report: 'report', generated: 'made by a script' };
const list = (dir, deep) => { try { return fs.readdirSync(path.join(ROOT, dir)).filter(f => f.endsWith('.md')).map(f => (dir ? dir + '/' : '') + f); } catch { return []; } };

function build() {
  const map = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'docs-map.json'), 'utf8'));
  const onDisk = [...list(''), ...list('docs'), ...list('docs/ai'), ...list('docs/archive'), ...list('docs/handoff'), ...list('docs/milestones')];
  const known = new Set(), gone = [];
  const link = f => `[${f.replace(/^docs\//, '')}](${f.startsWith('docs/') ? f.slice(5) : '../' + f})`;
  const row = d => `| ${link(d.file)} | ${String(d.what).replace(/\|/g, '/')} | ${STATUS[d.status] || d.status} |`;
  const out = ['# Docs index', '', 'Every doc in the repo, one line each, by topic. Made by `node scripts/dev/docs-index.js` from `docs/docs-map.json`: do not edit this page by hand.',
    '', 'Status: **current** matches the app. **being built** is a plan in progress. **built** is a finished plan, kept as the record of why. **report** is a dated review or research. **made by a script** is written by a tool.',
    '', `The Guide people read in the app is \`docs/guide/\` (${list('docs/guide').length} pages), and the one-screen answers and lessons are \`templates/quickguides.json\`. The check of all of it is [DOCS-AUDIT.md](DOCS-AUDIT.md).`, ''];
  let n = 0;
  for (const t of map.topics) {
    const live = t.docs.filter(d => !d.archived), old = t.docs.filter(d => d.archived);
    for (const d of t.docs) { known.add(d.file); if (!fs.existsSync(path.join(ROOT, d.file))) gone.push(d.file); }
    out.push(`## ${t.title}`, '');
    if (t.start) out.push(`Start with ${link(t.start)}.`, '');
    out.push('| Doc | What it is | Status |', '| --- | --- | --- |', ...live.map(row));
    if (old.length) out.push('', 'In the archive: ' + old.map(d => `${link(d.file)} (${String(d.what).replace(/\|/g, '/')})`).join(' · '));
    out.push(''); n += t.docs.length;
  }
  const fresh = onDisk.filter(f => !known.has(f)).sort();
  if (fresh.length) {
    const title = f => { const m = /^# (.+)$/m.exec(fs.readFileSync(path.join(ROOT, f), 'utf8')); return m ? m[1].trim() : f; };
    out.push('## New, not sorted yet', '', '| Doc | What it is | Status |', '| --- | --- | --- |', ...fresh.map(f => row({ file: f, what: title(f), status: 'see the doc' })), '');
  }
  out.push(`${n + fresh.length} docs.`, '');
  return { text: out.join('\n'), gone, n: n + fresh.length, fresh };
}

if (require.main === module) {
  const r = build();
  if (r.gone.length) { console.error('docs/docs-map.json names docs that are gone:\n  ' + r.gone.join('\n  ')); process.exit(1); }
  if (process.argv.includes('--check')) {
    const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') : '';
    if (cur !== r.text) { console.error('docs/DOCS-INDEX.md is out of date. Run: node scripts/dev/docs-index.js'); process.exit(1); }
    console.log(`docs-index: up to date (${r.n} docs)`);
  } else { fs.writeFileSync(OUT, r.text); console.log(`docs-index: wrote docs/DOCS-INDEX.md (${r.n} docs${r.fresh.length ? `, ${r.fresh.length} not sorted yet` : ''})`); }
}
module.exports = { build };
