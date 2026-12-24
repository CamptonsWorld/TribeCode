// What changed, who changed it, and a way back. Each change is one small file in .flint/history.
import fs from 'node:fs';
import path from 'node:path';
import { listFiles } from './load.mjs';
import { write, readText } from './edit.mjs';

const home = dir => path.join(dir, '.flint', 'history'), MINE = /^(game\.json|index\.html|(levels|prefabs|rules)\/.*\.(json|js))$/;
// History and players' notes stay on this computer: git skips the folder, whatever the project's own .gitignore says.
export function keepOut(dir) { const d = path.join(dir, '.flint'), f = path.join(d, '.gitignore'); fs.mkdirSync(d, { recursive: true }); if (!fs.existsSync(f)) fs.writeFileSync(f, '*\n'); }
export function entries(dir) { let l; try { l = fs.readdirSync(home(dir)).filter(f => /^\d+\.json$/.test(f)).sort(); } catch { return []; } return l.map(f => { try { return JSON.parse(fs.readFileSync(path.join(home(dir), f), 'utf8')); } catch { return null; } }).filter(Boolean); }
export function record(dir, { who, say, changes, undoes }) {
  keepOut(dir); fs.mkdirSync(home(dir), { recursive: true }); let id = Math.max(0, ...fs.readdirSync(home(dir)).map(f => parseInt(f, 10) || 0)) + 1;
  for (;;) { try { fs.writeFileSync(path.join(home(dir), `${String(id).padStart(5, '0')}.json`), JSON.stringify({ id, at: new Date().toISOString(), who: String(who || '').slice(0, 40), say: String(say || '').slice(0, 200), ...(undoes ? { undoes } : {}), changes }), { flag: 'wx' }); break; } catch (e) { if (e.code !== 'EEXIST') throw e; id++; } }
  seen.set(path.resolve(dir), read(dir)); return id;
}
// Takes one change back (the newest that still stands, or the one named) without touching anything done to other files since.
export function undo(dir, id) {
  const all = entries(dir), gone = new Set(all.map(e => e.undoes).filter(Boolean)), e = id ? all.find(x => x.id === +id) : all.filter(x => !x.undoes && !gone.has(x.id)).pop();
  if (!e) return { ok: false, error: id ? `There is no change ${id}.` : 'There is nothing to undo.' }; if (gone.has(e.id)) return { ok: false, error: `Change ${e.id} was already undone.` };
  const now = {}, later = []; for (const c of e.changes) { now[c.file] = readText(dir, c.file); if (now[c.file] !== c.after) { const m = c.before !== null && c.after !== null && now[c.file] !== null ? unpatch(now[c.file], c.after, c.before) : null; if (m === null) later.push(c.file); else c.back = m; } }
  if (later.length) return { ok: false, error: `${later.join(', ')} changed again in the same place since then. Undo the newer changes first.` };
  const changes = e.changes.map(c => ({ file: c.file, before: now[c.file], after: c.back ?? c.before })); for (const c of changes) write(dir, c.file, c.after);
  return { ok: true, undid: e.id, say: e.say, id: record(dir, { who: 'undo', say: `Undid ${e.id}: ${e.say}`, changes, undoes: e.id }), changed: changes.map(c => c.file) };
}
// Lines that differ between two texts, as one block. Good enough to read, and to take back a change when others came after it.
function block(a, b) { const x = a.split('\n'), y = b.split('\n'); let s = 0; while (s < x.length && s < y.length && x[s] === y[s]) s++; let e = 0; while (e < x.length - s && e < y.length - s && x[x.length - 1 - e] === y[y.length - 1 - e]) e++; return { x, y, s, e }; }
function unpatch(now, after, before) { const { x, y, s, e } = block(after, before), put = x.slice(s, x.length - e), back = y.slice(s, y.length - e), ctx = [x.slice(Math.max(0, s - 1), s), x.slice(x.length - e, x.length - e + 1)], find = [...ctx[0], ...put, ...ctx[1]].join('\n'); if (!find.trim() || now.split(find).length !== 2) return null; return now.replace(find, () => [...ctx[0], ...back, ...ctx[1]].join('\n')); }
export function diff(before, after, max = 40) { if (before === null) return `new, ${after.split('\n').length} lines`; if (after === null) return 'deleted'; const { x, y, s, e } = block(before, after), out = [...x.slice(s, x.length - e).map(l => `- ${l}`), ...y.slice(s, y.length - e).map(l => `+ ${l}`)]; return [`line ${s + 1}`, ...out.slice(0, max), ...(out.length > max ? [`(${out.length - max} more lines)`] : [])].join('\n'); }
export const feed = (dir, n = 20) => { const all = entries(dir), gone = new Set(all.map(e => e.undoes).filter(Boolean)); return all.slice(-n).reverse().map(e => ({ id: e.id, at: e.at, who: e.who, say: e.say, files: e.changes.map(c => c.file), ...(gone.has(e.id) ? { undone: true } : {}) })); };

// Changes made straight to the files, by a person or another tool, are kept too while the game is running.
const seen = new Map(), read = dir => new Map(listFiles(dir).filter(f => MINE.test(f)).map(f => [f, readText(dir, f)]));
export function watchOutside(dir) { const k = path.resolve(dir), was = seen.get(k), now = read(dir); seen.set(k, now); if (!was) return; const changes = []; for (const f of new Set([...was.keys(), ...now.keys()])) if ((was.get(f) ?? null) !== (now.get(f) ?? null)) changes.push({ file: f, before: was.get(f) ?? null, after: now.get(f) ?? null }); if (changes.length) record(dir, { who: 'files', say: `Changed ${changes.map(c => c.file).join(', ')}`, changes }); }
