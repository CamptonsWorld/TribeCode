// One HTML file with everything in it: engine, game, rules. It opens from a folder, a play link or an e-mail, needs no server
// and asks nothing of the network.
import fs from 'node:fs';
import path from 'node:path';
import { loadGame } from './load.mjs';
import { ENGINE, page, readRules } from './serve.mjs';
import { SAFE_LINE } from '../src/math.js';

// The engine's own files use a few plain import and export forms, so joining them takes no bundler.
function engine() {
  const src = path.join(ENGINE, 'src'), done = new Map(), out = [], gives = new Map(), wants = [];
  const add = f => {
    if (done.has(f)) return done.get(f); const v = `m_${f.replace(/\W/g, '_')}`; done.set(f, v);
    let s = fs.readFileSync(path.join(src, f), 'utf8').replace(/^\s*\/\/.*$/gm, ''); const names = [], pre = [];
    s = s.replace(/\bimport\s+\*\s+as\s+(\w+)\s+from\s+'\.\/([\w.]+)';?/g, (_, n, g) => { pre.push(`const ${n}=${add(g)};`); return ''; });
    s = s.replace(/\bimport\s*\{([^}]*)\}\s*from\s*'\.\/([\w.]+)';?/g, (_, l, g) => { for (const n of l.split(',')) if (n.trim()) wants.push([f, g, n.trim().split(/\s/)[0]]); pre.push(`const {${l.replace(/(\w+)\s+as\s+(\w+)/g, '$1:$2')}}=${add(g)};`); return ''; });
    s = s.replace(/^export\s+\{\s*([^}]*)\};?/gm, (_, l) => { names.push(...l.split(',').map(x => x.trim()).filter(Boolean)); return ''; });
    s = s.replace(/\bexport\s+((?:async\s+)?(?:const|let|function\*?|class))\s+(\w+)/g, (_, k, n) => { names.push(n); return `${k} ${n}`; });
    s = s.replace(/await import\('\.\/build\.js'\)/, '{}').replace(/await import\(`data:[^;]*;[^)]*\)\}`\)/, '{}');
    if (/^\s*(import|export)\b/m.test(s) || /\bimport\(/.test(s)) throw new Error(`${f} uses an import or export form the builder does not know`);
    gives.set(f, names); out.push(`const ${v}=(()=>{${pre.join('')}\n${s.replace(/\n{2,}/g, '\n')}\nreturn {${names.join(',')}};})();`); return v;
  };
  // boot starts the game as it loads, so the game has to be there first
  add('boot.js');
  // a name that got lost on the way would only show up as odd numbers in play, so it stops the build here
  for (const [f, g, n] of wants) if (!gives.get(g).includes(n)) throw new Error(`${f} needs ${n} from ${g}, which the builder did not find: give it its own export line`);
  return out.join('\n');
}
const safe = s => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
export async function build(dir, { out } = {}) {
  const G = await loadGame(dir); if (!G.ok) return { ok: false, problems: G.problems.filter(p => p.level === 'error') };
  const g = G.files['game.json'], used = new Set(['game.json', ...(g.prefabs || []), ...(g.levels || [])]), files = Object.fromEntries(Object.entries(G.files).filter(([f]) => used.has(f))), rules = readRules(dir, G.files);
  const mods = Object.entries(rules).map(([f, s]) => { if ((s.match(/^export\s+default\b/gm) || []).length !== 1 || /^\s*export\s+(?!default)/m.test(s)) throw new Error(`${f}: a rule file has one "export default" at the start of a line and no other export`); return `${JSON.stringify(f)}:(()=>{${SAFE_LINE}let rule;\n${s.replace(/^export\s+default\b/m, 'rule=')}\n;return rule;})()`; });
  const eng = engine(), cut = eng.indexOf('const m_boot_js=');   // the game goes between the engine and its start
  const js = `"use strict";(()=>{\n${eng.slice(0, cut)}\nglobalThis.__flintGame={files:${JSON.stringify(files)},rules:{${mods.join(',\n')}}};\n${eng.slice(cut)}\n})();`;
  const html = page(G.def.name).replace('<script type="module" src="flint/src/boot.js"></script>', () => `<script>\n${safe(js)}\n</script>`), file = out || path.join(dir, 'dist', 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, html); return { ok: true, file, bytes: Buffer.byteLength(html), problems: G.problems };
}
