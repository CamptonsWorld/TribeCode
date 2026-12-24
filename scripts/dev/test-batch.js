#!/usr/bin/env node
// Run the npm test chain in batches, without stopping at the first failure (docs/BATCH-TESTING.md).
//
//   node scripts/dev/test-batch.js                    every step, one at a time, then a list of what failed
//   node scripts/dev/test-batch.js --shard 2/6        only the 2nd of 6 equal slices (the nightly runs 6 at once)
//   node scripts/dev/test-batch.js --only msgwin,deskpet   just the steps whose file name has one of these words
//   node scripts/dev/test-batch.js --list             print the steps and stop
//   --report <file>                                   also write the result as Markdown (the nightly's summary)
//   --once                                            no second try for what failed
//
// The steps come from package.json "test" (split on &&), so this never drifts from npm test. TRIBE_NO_DOWNLOAD=1 is set.
'use strict';
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const RETRY = 15;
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
// What a failure's last lines are mostly made of: Playwright's and Node's own calls. Without them they say where the test stopped.
const own = out => out.replace(/^  File "[^"\n]*\/(?:site-packages|lib\/python[\d.]+)\/[^\n]*\n(?: {4}[^\n]*\n)*/gm, '').replace(/^ +at [^\n]*\(?node:internal[^\n]*\n/gm, '');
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
  const run = s => {
    const { env, cmd, args } = parse(s); const t = Date.now();
    const r = spawnSync(cmd, args, { cwd: ROOT, env: { ...process.env, TRIBE_NO_DOWNLOAD: '1', ...env }, encoding: 'utf8', timeout: limit, maxBuffer: 64 * 1024 * 1024, detached: process.platform !== 'win32' });   // its own process group: a test that cleans up
    return { step: s, name: nameOf(s), ok: r.status === 0, secs: Math.round((Date.now() - t) / 1000), tail: own((r.stdout || '') + (r.stderr || '')).trim().split('\n').slice(-25).join('\n'), timedOut: r.error && r.error.code === 'ETIMEDOUT' };
  };
  const say = (r, n) => {
    console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${n} ${r.name} (${r.secs}s)`);
    if (!r.ok) console.log(r.tail.split('\n').map(l => '      ' + l).join('\n'));
  };
  for (const [k, s] of list.entries()) { const r = run(s); results.push(r); say(r, `${String(k + 1).padStart(3)}/${list.length}`); }
  // A browser test trips over a busy machine now and then, and a night that is red for that is a night nobody reads. So
  // what failed runs once more at the end, with nothing beside it. It passes then: it counts, and the result says it needed
  // a second try (the same name there night after night has a reason of its own). More than RETRY failures aren't chance.
  const again = results.filter(r => !r.ok), second = [];
  if (again.length && again.length <= RETRY && !argv.includes('--once')) {
    console.log(`\nOnce more, ${again.length === 1 ? 'the one that failed' : `the ${again.length} that failed`}:`);
    for (const f of again) { const r = run(f.step); say(r, '2nd try'); if (r.ok) { f.ok = true; second.push(f); } else Object.assign(f, r); }
  }
  const failed = results.filter(r => !r.ok);
  const mins = Math.round((Date.now() - t0) / 60000);
  console.log(`\n${results.length - failed.length} of ${results.length} passed in ${mins} min.${second.length ? ' On the second try: ' + second.map(f => f.name).join(', ') + '.' : ''}${failed.length ? ' Failed: ' + failed.map(f => f.name).join(', ') : ''}`);
  const rep = opt('--report');
  if (rep) {
    const md = [`### ${opt('--shard') ? 'Slice ' + opt('--shard') : 'All tests'}: ${results.length - failed.length} of ${results.length} passed (${mins} min)`, ''];
    for (const f of failed) md.push(`<details><summary>${f.timedOut ? 'Timed out' : 'Failed'}: ${f.name}</summary>`, '', '```', f.tail, '```', '', '</details>', '');
    for (const f of second) md.push(`<details><summary>Passed on the second try: ${f.name}</summary>`, '', '```', f.tail, '```', '', '</details>', '');   // the first try's last lines
    fs.mkdirSync(path.dirname(path.resolve(rep)), { recursive: true }); fs.writeFileSync(rep, md.join('\n'));
  }
  return failed.length ? 1 : 0;
}

if (require.main === module) { try { process.exitCode = main(); } catch (e) { console.error(e.message); process.exitCode = 2; } }   // exitCode, not exit(): let the summary finish writing to a pipe
module.exports = { steps, parse, pick, nameOf };
