// Every change to a game goes through here: small named steps, checked before they are written, kept in the history.
//   { file, set: "/things/3/at", value }     change one value ("/things/-" adds to a list, "/things/@door/at" finds by name)
//   { file, remove: "/things/3" }            take one value out
//   Either can carry "was": the value you expect there now. If someone changed it meanwhile, nothing is written.
//   { file, find, replace }                  change text that occurs exactly once (rule files)
//   { file, text }                           write a whole file       { file, delete: true }
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { loadGame, listFiles } from './load.mjs';
import { record } from './history.mjs';

const OK = /^(game\.json|(levels|prefabs)\/[\w-]+\.json|rules\/[\w-]+\.js|index\.html|README\.md|LANES\.json|replays\/[\w-]+\.json)$/;
export const readText = (dir, f) => { try { return fs.readFileSync(path.join(dir, f), 'utf8'); } catch { return null; } };

export async function applyEdit(dir, ops, { say = '', who = 'Claude', dry = false } = {}) {
  const files = new Map(), fail = (i, msg) => ({ ok: false, error: `Step ${i + 1}: ${msg}. Nothing was changed.` });
  if (!Array.isArray(ops) || !ops.length) return { ok: false, error: 'There are no steps. Send a list like [{ "file": "game.json", "set": "/name", "value": "My game" }].' };
  const get = f => { if (!files.has(f)) { const t = readText(dir, f); files.set(f, { before: t, after: t }); } return files.get(f); };
  for (const [i, op] of ops.entries()) {
    const f = String(op?.file || '');
    if (!OK.test(f)) return fail(i, `"${f}" is not a file a game has. Use game.json, levels/NAME.json, prefabs/NAME.json or rules/NAME.js`);
    if (linked(dir, f)) return fail(i, `${f} is a link to somewhere else`);
    const e = get(f);
    if (op.text !== undefined) { if (typeof op.text !== 'string') return fail(i, '"text" has to be text'); e.after = op.text; list(get, f, true); continue; }
    if (op.delete) { if (e.after === null) return fail(i, `${f} is not there`); e.after = null; list(get, f, false); continue; }
    if (op.find !== undefined) {
      if (e.after === null) return fail(i, `${f} is not there`);
      const n = op.find === '' ? 0 : e.after.split(op.find).length - 1; if (n !== 1) return fail(i, n ? `that text occurs ${n} times in ${f}, so include more of what is around it` : `that text is not in ${f}`);
      e.after = e.after.replace(op.find, () => String(op.replace ?? '')); continue;
    }
    if (!f.endsWith('.json')) return fail(i, `${f} is not JSON, so use "find" and "replace", or "text"`);
    let data; try { data = e.after === null ? {} : JSON.parse(e.after); } catch (x) { return fail(i, `${f} is not valid JSON (${x.message})`); }
    const isNew = e.after === null, r = op.remove !== undefined ? point(data, op.remove, undefined, true, op.was) : op.set !== undefined ? op.value === undefined ? 'there is no "value"' : point(data, op.set, op.value, false, op.was) : 'use "set" with "value", "remove", "find" with "replace", "text" or "delete"';
    if (r) return fail(i, `${f}: ${r}`); e.after = compact(data); if (isNew) list(get, f, true);
  }
  const changes = [...files].filter(([, e]) => e.before !== e.after).map(([file, e]) => ({ file, before: e.before, after: e.after }));
  if (!changes.length) return { ok: true, changed: [], problems: [], note: 'It was already like that.' };
  const tmp = copyWith(dir, changes); let G; try { G = await loadGame(tmp); } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  const errors = G.problems.filter(p => p.level === 'error'), warnings = G.problems.filter(p => p.level === 'warn');
  if (errors.length) return { ok: false, error: 'That would break the game, so nothing was changed.', problems: errors.slice(0, 12) };
  if (dry) return { ok: true, dry: true, changed: changes.map(c => c.file), problems: warnings };
  for (const c of changes) write(dir, c.file, c.after);
  return { ok: true, id: record(dir, { who, say, changes }), changed: changes.map(c => c.file), problems: warnings };
}
const linked = (dir, f) => f.split('/').some((_, i, a) => { try { return fs.lstatSync(path.join(dir, ...a.slice(0, i + 1))).isSymbolicLink(); } catch { return false; } });
export function write(dir, f, text) { const p = path.join(dir, f); if (text === null) { fs.rmSync(p, { force: true }); return; } fs.mkdirSync(path.dirname(p), { recursive: true }); const t = `${p}.${process.pid}.new`; fs.writeFileSync(t, text); fs.renameSync(t, p); }
// A new level, prefab or rule file is added to game.json by itself, and a deleted one is taken out.
function list(get, f, add) { const kind = f.match(/^(levels|prefabs|rules)\//)?.[1]; if (!kind) return; const e = get('game.json'); if (e.after === null) return; let g; try { g = JSON.parse(e.after); } catch { return; } const l = g[kind] || [], has = l.includes(f); if (has === add) return; g[kind] = add ? [...l, f] : l.filter(x => x !== f); e.after = compact(g); }
function copyWith(dir, changes) { const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'flint-try-')); for (const f of listFiles(dir)) if (/^(game\.json|(levels|prefabs|rules)\/.*\.(json|js))$/.test(f)) write(tmp, f, readText(dir, f)); for (const c of changes) write(tmp, c.file, c.after); return tmp; }

function point(data, ptr, value, remove, was) {
  if (typeof ptr !== 'string' || !ptr.startsWith('/')) return `"${ptr}" is not a place; write it like "/things/3/at"`;
  const parts = ptr.slice(1).split('/').map(p => p.replace(/~1/g, '/').replace(/~0/g, '~')); let o = data;
  if (parts.some(p => ['__proto__', 'constructor', 'prototype'].includes(p))) return `"${ptr}" is not a place`;
  for (let i = 0; i < parts.length; i++) {
    let k = parts[i]; const last = i === parts.length - 1, here = `/${parts.slice(0, i + 1).join('/')}`;
    if (o === null || typeof o !== 'object') return `there is nothing inside "/${parts.slice(0, i).join('/')}"`;
    if (Array.isArray(o)) { if (k.startsWith('@')) { const n = o.findIndex(x => x?.name === k.slice(1) || x?.id === k.slice(1)); if (n < 0) return `nothing in that list is called "${k.slice(1)}"`; k = n; } else if (k === '-' && !remove) k = o.length; else if (!/^\d+$/.test(k) || +k > o.length || (remove && +k >= o.length)) return `"${here}" is not in the list, which has ${o.length}`; else k = +k; }
    if (last && was !== undefined && JSON.stringify(o[k]) !== JSON.stringify(was)) return `"${here}" was changed by someone else in the meantime`;
    if (last) { if (remove) { if (!(k in o)) return `"${here}" is not there`; Array.isArray(o) ? o.splice(k, 1) : delete o[k]; } else o[k] = value; return null; }
    if (o[k] === undefined) { if (remove) return `"${here}" is not there`; o[k] = parts[i + 1] === '-' ? [] : {}; } o = o[k];
  }
}
// JSON people can read and compare: short things stay on one line.
export function compact(v) { const go = (x, pad) => { const flat = JSON.stringify(x), one = flat === undefined ? 'null' : flat.length + pad.length <= 116 ? spaced(x) : null; if (one !== null && (pad || typeof x !== 'object') && one.length + pad.length <= 124) return one; if (x === null || typeof x !== 'object') return flat; const p2 = `${pad}  `; return Array.isArray(x) ? x.length ? `[\n${x.map(y => p2 + go(y, p2)).join(',\n')}\n${pad}]` : '[]' : `{\n${Object.keys(x).filter(k => x[k] !== undefined).map(k => `${p2}${JSON.stringify(k)}: ${go(x[k], p2)}`).join(',\n')}\n${pad}}`; }; return `${go(v, '')}\n`; }
const spaced = x => x === null || typeof x !== 'object' ? JSON.stringify(x) : Array.isArray(x) ? `[${x.map(spaced).join(', ')}]` : Object.keys(x).length ? `{ ${Object.keys(x).filter(k => x[k] !== undefined).map(k => `${JSON.stringify(k)}: ${spaced(x[k])}`).join(', ')} }` : '{}';
