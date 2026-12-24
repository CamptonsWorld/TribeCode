#!/usr/bin/env node
// Puts Flint's small local model (Model2Vec potion-base-8M, MIT, about 30 MB) in app/ui/flint-model/, so it ships
// inside the TribeCode install (app/ui is the app's resource folder) and nobody is asked to download it.
// scripts/build-sidecar.js runs this before the app is built (the release workflow); a server running from a git checkout (TribeCode Dev) runs it
// by itself in the background on first start (server/flintmodel.js). Files already here are kept.
//   node scripts/fetch-flint-model.js [--dir <folder>] [--quiet]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DEFAULT } = require('../server/flintmodel');

const FILES = ['tokenizer.json', 'config.json', 'model.safetensors'];
async function fetchModel({ dir = path.join(__dirname, '..', 'app', 'ui', 'flint-model'), quiet = false } = {}) {
  const say = m => { if (!quiet) console.log(m); };
  fs.mkdirSync(dir, { recursive: true });
  for (const f of FILES) {
    const out = path.join(dir, f);
    if (fs.existsSync(out) && fs.statSync(out).size > 0) { say(`  have ${f}`); continue; }
    let last = null;
    for (let i = 0; i < 4; i++) {
      try {
        const r = await fetch(DEFAULT.base + f, { redirect: 'follow' });
        if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`);
        const buf = Buffer.from(await r.arrayBuffer());
        if (f.endsWith('.json')) JSON.parse(buf.toString('utf8'));   // a broken JSON file is not kept
        fs.writeFileSync(out + '.part', buf); fs.renameSync(out + '.part', out);
        say(`  got ${f} (${Math.round(buf.length / 1024)} KB)`); last = null; break;
      } catch (e) { last = e; await new Promise(r => setTimeout(r, 1500 * (i + 1))); }
    }
    if (last) throw last;
  }
  fs.writeFileSync(path.join(dir, 'flint-model.json'), JSON.stringify({ name: DEFAULT.name, license: DEFAULT.license, card: DEFAULT.card, bundled: true }, null, 2) + '\n');
  return dir;
}
module.exports = fetchModel;
if (require.main === module) {
  const a = process.argv.slice(2), i = a.indexOf('--dir');
  fetchModel({ dir: i >= 0 ? path.resolve(a[i + 1]) : undefined, quiet: a.includes('--quiet') })
    .then(d => console.log(`Flint's local model is in ${d}`))
    .catch(e => { console.error(`Could not fetch Flint's local model: ${e.message}`); process.exit(1); });
}
