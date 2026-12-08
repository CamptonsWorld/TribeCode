// Flat matte stays true in the app's own styles (docs/DESIGN-PHILOSOPHY.md §2): no soft drop shadows, no text shadows,
// no blur and no gradients on surfaces. Allowed: 1px rings and inset bars (box-shadow with no blur, used as borders and
// "you are here" marks), the big spread that dims the page behind a spotlight, and the cropper's transparency checkerboard.
// Usage: node app/test/flat_matte_test.js   (--report lists everything and never fails)
'use strict';
const fs = require('node:fs'), path = require('node:path');
const UI = path.resolve(__dirname, '..', 'ui'), REPORT = process.argv.includes('--report');
const files = [...fs.readdirSync(UI).filter(f => f.endsWith('.css')), ...fs.readdirSync(path.join(UI, 'canvas')).filter(f => f.endsWith('.css')).map(f => 'canvas/' + f)];
const splitTop = s => { const out = []; let d = 0, cur = ''; for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && !d) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
const len = t => { const m = /^(-?[\d.]+)(px|rem|em)?$/.exec(t); return m ? parseFloat(m[1]) : null; };
const found = [];
for (const f of files) {
  const css = fs.readFileSync(path.join(UI, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  const lineOf = i => css.slice(0, i).split('\n').length;
  for (const m of css.matchAll(/(?<![\w-])(box-shadow|text-shadow|backdrop-filter|filter|background(?:-image)?)\s*:\s*([^;}]+)/g)) {
    const [, prop, raw] = m, val = raw.trim(), at = `${f}:${lineOf(m.index)}`;
    if (/^(none|initial|inherit|unset|var\(--(card-)?shadow[^)]*\))$/.test(val)) continue;
    if (prop === 'text-shadow') { found.push(`${at} text-shadow: ${val}`); continue; }
    if (prop === 'backdrop-filter' || prop === 'filter') { if (/blur\(|drop-shadow\(/.test(val)) found.push(`${at} ${prop}: ${val}`); continue; }
    if (prop.startsWith('background')) { if (/(linear|radial)-gradient\(/.test(val)) found.push(`${at} ${prop}: ${val.slice(0, 80)}`); continue; }
    for (const sh of splitTop(val)) {   // box-shadow: offset-x offset-y [blur [spread]] color
      const nums = sh.replace(/var\([^)]*\)|rgba?\([^)]*\)|hsla?\([^)]*\)|color-mix\((?:[^()]|\([^)]*\))*\)|#[0-9a-f]+|inset|[a-z-]+(?![\w.]*\d)/gi, ' ').trim().split(/\s+/).map(len).filter(n => n !== null);
      if (nums.length >= 3 && nums[2] > 0) { found.push(`${at} box-shadow: ${sh.trim()}`); break; }
    }
  }
}
if (REPORT || found.length) console.log(found.join('\n') || 'none');
if (found.length && !REPORT) { console.error(`flat_matte_test: ${found.length} soft shadow, blur or gradient rule(s) in app/ui. Use a 1px border and a luminance step instead.`); process.exit(1); }
console.log(`flat_matte_test: passed (${files.length} style files)`);
