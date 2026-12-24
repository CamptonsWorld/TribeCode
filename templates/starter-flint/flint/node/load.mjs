// Reads a game folder into a definition. Rule files are real JavaScript: running a game runs its rules, so treat a stranger's
// game like any other program. (The swapped-in Math and Date keep a game exact; they are not a wall.)
import fs from 'node:fs'; import path from 'node:path';
import { define } from '../src/define.js';
import { SAFE_LINE } from '../src/math.js';

export function listFiles(dir) {
  const out = []; const walk = (d, rel) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { if (f.name.startsWith('.') || ['node_modules', 'flint', 'dist'].includes(f.name)) continue; const r = rel ? `${rel}/${f.name}` : f.name; if (f.isDirectory()) walk(path.join(d, f.name), r); else out.push(r); } };
  walk(dir, ''); return out.sort();
}
let n = 0;
export async function loadGame(dir) {
  const files = {}, problems = [], all = listFiles(dir);
  for (const f of all) if (/^(game\.json|(prefabs|levels)\/.*\.json)$/.test(f)) { try { files[f] = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8').replace(/^\uFEFF/, '')); } catch (e) { problems.push({ level: 'error', where: f, msg: `is not valid JSON: ${e.message}` }); } }
  const g = files['game.json'] || {}, rules = [];
  for (const [key, list] of [['prefabs', g.prefabs], ['levels', g.levels], ['rules', g.rules]]) for (const f of all.filter(x => x.startsWith(`${key}/`) && /\.(json|js)$/.test(x))) if (!(list || []).includes(f)) problems.push({ level: 'warn', where: f, msg: `is not listed in game.json › ${key}, so it is not used`, fix: `Add "${f}" to "${key}".` });
  for (const f of g.rules || []) {
    const p = path.join(dir, f); if (!all.includes(f)) { problems.push({ level: 'error', where: 'game.json', msg: `rules lists ${f}, which is not there` }); continue; }
    const src = fs.readFileSync(p, 'utf8'); problems.push(...lintRule(f, src));
    try { const m = await import(`data:text/javascript;charset=utf-8,${encodeURIComponent(SAFE_LINE + src)}#${n++}`); if (!m.default || typeof m.default !== 'object') throw new Error('has no "export default { ... }"'); rules.push({ file: f, rule: m.default }); }
    catch (e) { problems.push({ level: 'error', where: f, msg: e.message.split('\n')[0] }); }
  }
  const r = define(files, rules); const list = [...problems, ...r.problems];
  return { dir, files, all, def: r.def, problems: list, ok: !list.some(p => p.level === 'error') };
}
const LINT = [[/\bimport\s*(\(|[\w{*'"])/, 'a rule file stands alone: no imports', 'Keep shared helpers in the same file.'], [/^\s*(let|var)\s+\w+/, 'something kept outside the rules is lost on replay and differs between players', 'Keep it in w.vars or on the thing (e.myThing = 1).'], [/\b(document|window|localStorage|process|require)\b/, 'rules cannot touch the page or the computer', 'Use w.say, w.sound and w.burst; the screen follows the state.'], [/\bfor\s*\(\s*;\s*;\s*\)|while\s*\(\s*(true|1)\s*\)/, 'a loop that never ends would freeze the game']];
function lintRule(file, src) {
  const out = []; let depth = 0;
  src.split('\n').forEach((line, i) => { const code = line.replace(/\/\/.*$/, '').replace(/'[^']*'|"[^"]*"|`[^`]*`/g, "''"); LINT.forEach(([rx, msg, fix], n) => { if (rx.test(code) && (n !== 1 || depth === 0)) out.push({ level: n === 1 ? 'warn' : 'error', where: `${file}:${i + 1}`, msg, ...(fix ? { fix } : {}) }); }); depth += (code.match(/[{(\[]/g) || []).length - (code.match(/[})\]]/g) || []).length; });
  return out;
}
