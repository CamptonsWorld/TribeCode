#!/usr/bin/env node
// npm run prove: TribeCode's promises, checked on your own computer (docs/OVERHAUL-PLAN.md §0, site/proof.html).
// Each promise is one short test in app/test/prove/ that anyone can read. They start the real server in a throwaway
// folder with no test switches, use it, and look at what actually happened. Nothing is sent anywhere; your own tribes
// are never touched. Needs Node 22+; the "nothing leaves" check also opens the app in a browser (Playwright) and is
// skipped, and says so, when there is none.
//   node scripts/prove.js            the scorecard
//   node scripts/prove.js --json     the same as JSON (for the website's Proof page)
'use strict';
const { spawnSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..');

const PROMISES = [
  { id: 'no_outside_contact', says: 'No tracking: by itself TribeCode contacts nothing but a check for a new version', needs: 'playwright' },
  { id: 'plain_files', says: 'Your files are yours: plain files in one folder, readable without TribeCode' },
  { id: 'keys_stay_secret', says: 'Your key is in no log and no file, and a wrong key is refused' },
  { id: 'works_without_ai', says: 'Works with no AI, no key and no network' },
  { id: 'no_dependencies', says: 'Free and open: MIT, with no outside code packages' },
];
// Promises we do not make yet. Said out loud, here and on the Proof page, until a test above covers them.
const NOT_YET = [
  'Listening only on this computer until you turn sharing on. Today the host also answers on your home network from the start.',
  'A returning guest on a test link proves who they are. Today they are remembered by name; a come-back code is planned.',
  'A signed Mac app. Today a Mac asks you to allow TribeCode the first time you open it. The Windows installer is signed.',
  'Friends connect straight to your computer. Today that is true at home and with Tailscale; a permanent link goes through our relay, which passes everything on and keeps no copy.',
];

const json = process.argv.includes('--json');
const version = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const have = m => { try { require.resolve(m); return true; } catch { return false; } };
const results = [];
if (!json) console.log(`\n  TribeCode ${version}: promises, checked on this computer\n`);
for (const p of PROMISES) {
  if (p.needs && !have(p.needs)) { results.push({ ...p, state: 'skipped', note: `needs ${p.needs} (npm i -g playwright, or run it in CI)` }); if (!json) console.log(`  -  ${p.says}\n       skipped: needs ${p.needs}`); continue; }
  const t = Date.now();
  const r = spawnSync(process.execPath, [path.join(ROOT, 'app', 'test', 'prove', p.id + '.js')], { encoding: 'utf8', timeout: 180_000 });
  const ok = r.status === 0, lines = String(ok ? r.stdout : (r.stderr || r.stdout)).trim().split('\n');
  const note = ok ? lines.filter(l => /^ok:|^\s+listed:/.test(l)).map(l => l.replace(/^ok:\s*/, '').trim()).join('\n       ') : lines.slice(0, 3).join('\n       ');
  results.push({ id: p.id, says: p.says, state: ok ? 'proven' : 'failed', seconds: Math.round((Date.now() - t) / 100) / 10, note, test: `app/test/prove/${p.id}.js` });
  if (!json) console.log(`  ${ok ? '✓' : '✗'}  ${p.says}\n       ${note}`);
}
const failed = results.filter(r => r.state === 'failed').length, proven = results.filter(r => r.state === 'proven').length;
if (json) console.log(JSON.stringify({ version, at: new Date().toISOString(), proven, of: PROMISES.length, results, notYet: NOT_YET }, null, 2));
else {
  console.log('\n  Not yet, and we say so:');
  for (const n of NOT_YET) console.log('  ·  ' + n);
  console.log(`\n  ${proven} of ${PROMISES.length} proven${failed ? `, ${failed} failed` : ''}. Read the tests: app/test/prove/\n`);
}
process.exit(failed ? 1 : 0);
