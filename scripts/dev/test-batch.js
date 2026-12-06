#!/usr/bin/env node
// Run the npm test chain in batches, without stopping at the first failure (docs/BATCH-TESTING.md).
//
//   node scripts/dev/test-batch.js                    every step, one at a time, then a list of what failed
//   node scripts/dev/test-batch.js --shard 2/6        only the 2nd of 6 equal slices (the nightly runs 6 at once)
//   node scripts/dev/test-batch.js --only msgwin,deskpet   just the steps whose file name has one of these words
//   node scripts/dev/test-batch.js --list             print the steps and stop
//   --report <file>                                   also write the result as Markdown (the nightly's summary)
//
// The steps come from package.json "test" (split on &&), so this never drifts from npm test. TRIBE_NO_DOWNLOAD=1 is set.
'use strict';
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const argv = process.argv.slice(2);
const opt = k => { const i = argv.indexOf(k); return i < 0 ? null : argv[i + 1]; };

function steps() {
  const chain = require(path.join(ROOT, 'package.json')).scripts.test;
  return chain.split('&&').map(s => s.trim()).filter(s => s && !/^export\s/.test(s));
}
// "TRIBE_SHOTS=0 python3 app/test/x.py" -> { env: { TRIBE_SHOTS: '0' }, cmd: 'python3', args: [...] }
function parse(step) {
  const words = step.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g).map(w => w.replace(/^["']|["']$/g, ''));
  const env = {};
  while (words.length && /^[A-Z_][A-Z0-9_]*=/.test(words[0])) { const [k, ...v] = words.shift().split('='); env[k] = v.join('='); }
  return { env, cmd: words[0], args: words.slice(1) };
}
const nameOf = step => { const m = step.match(/app\/test\/([^\s]+)|scripts\/[^\s]+/); return m ? (m[1] || m[0]) : step; };

function pick(all) {
  let list = all;
  const only = opt('--only');
  if (only) { const ws = only.split(',').map(s => s.trim()).filter(Boolean); list = list.filter(s => ws.some(w => nameOf(s).includes(w))); }
  const shard = opt('--shard');
  if (shard) {
    const [i, n] = shard.split('/').map(Number);
    if (!(n >= 1 && i >= 1 && i <= n)) throw new Error('--shard wants i/n, like 2/6');
    list = list.filter((_, k) => k % n === i - 1);   // round robin, so slow neighbours spread out
  }
  return list;
}

function main() {
  const list = pick(steps());
  if (argv.includes('--list')) { list.forEach(s => console.log(s)); return 0; }
  const results = []; const t0 = Date.now();
  const limit = +(opt('--timeout') || 900) * 1000;   // a step that hangs for 15 minutes counts as failed
  for (const [k, s] of list.entries()) {
    const { env, cmd, args } = parse(s); const t = Date.now();
    const r = spawnSync(cmd, args, { cwd: ROOT, env: { ...process.env, TRIBE_NO_DOWNLOAD: '1', ...env }, encoding: 'utf8', timeout: limit, maxBuffer: 64 * 1024 * 1024, detached: process.platform !== 'win32' });   // its own process group: a test that cleans up its group can't stop the batch
    const ok = r.status === 0; const secs = Math.round((Date.now() - t) / 1000);
    const tail = ((r.stdout || '') + (r.stderr || '')).trim().split('\n').slice(-25).join('\n');
    results.push({ step: s, name: nameOf(s), ok, secs, tail, timedOut: r.error && r.error.code === 'ETIMEDOUT' });
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${String(k + 1).padStart(3)}/${list.length} ${nameOf(s)} (${secs}s)`);
    if (!ok) console.log(tail.split('\n').map(l => '      ' + l).join('\n'));
  }
  const failed = results.filter(r => !r.ok);
  const mins = Math.round((Date.now() - t0) / 60000);
  console.log(`\n${results.length - failed.length} of ${results.length} passed in ${mins} min.${failed.length ? ' Failed: ' + failed.map(f => f.name).join(', ') : ''}`);
  const rep = opt('--report');
  if (rep) {
    const md = [`### ${opt('--shard') ? 'Slice ' + opt('--shard') : 'All tests'}: ${results.length - failed.length} of ${results.length} passed (${mins} min)`, ''];
    for (const f of failed) md.push(`<details><summary>${f.timedOut ? 'Timed out' : 'Failed'}: ${f.name}</summary>`, '', '```', f.tail, '```', '', '</details>', '');
    fs.mkdirSync(path.dirname(path.resolve(rep)), { recursive: true }); fs.writeFileSync(rep, md.join('\n'));
  }
  return failed.length ? 1 : 0;
}

if (require.main === module) { try { process.exitCode = main(); } catch (e) { console.error(e.message); process.exitCode = 2; } }   // exitCode, not exit(): let the summary finish writing to a pipe
module.exports = { steps, parse, pick, nameOf };
