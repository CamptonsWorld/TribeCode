// The critic: everything that can be known about a game without a person playing it. Fast checks run after every edit; the
// tester and the replays run when asked.
import fs from 'node:fs';
import path from 'node:path';
import { loadGame } from './load.mjs';
import { playthrough, mash } from './bot.mjs';
import { create, step, clone, hash } from '../src/sim.js';
import { verify } from '../src/replay.js';
import { MODEL_NAMES } from '../src/draw.js';
import { MESH_NAMES } from '../src/mesh.js';
import { isColor, HOURS } from '../src/look.js';
import { near } from '../src/define.js';

export function lookOver(def) {
  const out = [], warn = (where, msg, fix) => out.push({ level: 'warn', where, msg, ...(fix ? { fix } : {}) });
  const look = (where, l) => { if (!l) return; const L = typeof l === 'string' ? { model: l } : l; if (L.model && !MODEL_NAMES.includes(L.model)) warn(where, `there is no model called "${L.model}", so a box is drawn`, near(L.model, MODEL_NAMES)); for (const k of ['color', 'accent', 'hair', 'skin']) if (L[k] && !isColor(L[k])) warn(where, `"${L[k]}" is not a colour`, 'Use #rrggbb or a name from the guide.'); for (const p of L.parts || []) { if (p.shape && !MESH_NAMES.includes(p.shape)) warn(where, `there is no shape called "${p.shape}"`, near(p.shape, MESH_NAMES)); if (p.color && !isColor(p.color)) warn(where, `"${p.color}" is not a colour`); } };
  for (const [n, k] of Object.entries(def.kinds)) if (!n.includes('@')) { if (!k.look && !k.spawner) warn(n, 'has no "look", so it is drawn as a plain box'); look(n, k.look); if (k.light?.color && !isColor(k.light.color)) warn(n, `light: "${k.light.color}" is not a colour`); }
  for (const L of Object.values(def.levels)) {
    if (L.look.hour && !HOURS[L.look.hour]) warn(L.file, `there is no hour called "${L.look.hour}"`, `Use one of ${Object.keys(HOURS).join(', ')}`);
    for (const s of L.solids) if (s.color && !isColor(s.color)) warn(`${L.file} › solids[${s.i}]`, `"${s.color}" is not a colour`);
    for (const s of L.scenery) if (!MODEL_NAMES.includes(s.model)) { warn(L.file, `scenery uses "${s.model}", which is not a model`, near(s.model, MODEL_NAMES)); break; }
    const inside = (x, y, z, h) => L.solids.find(s => !s.up && !s.hidden && x > s.x0 + 0.05 && x < s.x1 - 0.05 && z > s.z0 + 0.05 && z < s.z1 - 0.05 && y + h > s.y0 + 0.05 && y < s.y1 - 0.15);
    const P = def.kinds[def.playerKind]?.size || [0.7, 1.6, 0.7];
    L.spawn.forEach((p, i) => { const s = inside(p[0], p[1], p[2], P[1]); if (s) warn(L.file, `players who start at spawn[${i}] are inside solids[${s.i}]`); else if (p[1] - 6 > L.ground.at(p[0], p[2]) && !L.solids.some(q => p[0] > q.x0 && p[0] < q.x1 && p[2] > q.z0 && p[2] < q.z1 && q.y0 < p[1])) warn(L.file, `nothing is under spawn[${i}]`); });
    for (const t of L.things) { const k = def.kinds[t.kind], s = inside(t.x, t.y, t.z, k.size[1] * 0.8); if (s && (k.pickup || k.goal || k.switch || k.body === 'actor' || k.body === 'crate')) warn(`${L.file} › things[${t.i}]`, `this ${k.name} is stuck inside solids[${s.i}]`); }
    if (L.solids.length + L.things.length > 700) warn(L.file, `${L.solids.length + L.things.length} pieces is a lot for one level; phones may struggle`);
  }
  return out;
}
// The same presses twice, the second time through a copy of the state made halfway. Any difference would split friends apart.
export function exact(def, seconds = 6) {
  const run = cut => { let S = create(def, { seed: 7 }), h = 99, cur = {}; const rnd = () => (h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0, (h >>> 0) / 4294967296); const N = Math.min(2, def.maxPlayers); let broke = null; for (let t = 0; t < seconds * 60; t++) { if (t % 14 === 0) for (let i = 0; i < N; i++) cur[i] = [Math.round(rnd() * 254) - 127, Math.round(rnd() * 254) - 127, Math.floor(rnd() * 32), 0]; for (const e of step(def, S, cur, t ? null : Array.from({ length: N }, (_, i) => ({ join: i })))) if (e.t === 'broken') broke ||= e; if (cut && t % 50 === 25) S = JSON.parse(JSON.stringify(S)); } return { h: hash(S), broke }; };
  const a = run(false), b = run(true); return { same: a.h === b.h, broke: a.broke };
}
export function replaysOf(dir) { const d = path.join(dir, 'replays'); try { return fs.readdirSync(d).filter(f => f.endsWith('.json')).sort().map(f => ({ file: `replays/${f}`, data: JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')) })); } catch { return []; } }

export async function check(dir, { play = false, budgetMs = 40000 } = {}) {
  const G = await loadGame(dir), problems = [...G.problems], out = { ok: false, name: G.def?.name, problems }; if (!G.ok) return out;
  problems.push(...lookOver(G.def)); const x = exact(G.def);
  if (x.broke) problems.push({ level: 'error', where: x.broke.file, msg: `stopped with an error while playing: ${x.broke.error}` });
  if (!x.same) problems.push({ level: 'error', where: 'rules', msg: 'the same presses gave two different games, so friends would drift apart', fix: 'Keep everything a rule remembers in w.vars or on things, and make it plain data.' });
  out.replays = replaysOf(dir).map(r => { try { const v = verify(G.def, r.data), was = r.data.won !== false; if (was && !v.won) problems.push({ level: 'error', where: r.file, msg: `this recorded run used to win and now ${v.over ? 'loses' : 'gets stuck'}${v.split ? `; it first goes differently at second ${v.split}` : ''}`, fix: 'If the game changed on purpose, run the tester again and save a new winning run.' }); return { file: r.file, wins: v.won, unchanged: v.same, seconds: +v.seconds.toFixed(1) }; } catch (e) { problems.push({ level: 'error', where: r.file, msg: `cannot be read: ${e.message}` }); return { file: r.file, wins: false }; } });
  if (play) {
    const m = mash(G.def, { runs: 3, seconds: 20 }); out.mash = { ticksPerSecond: m.slowest, falls: m.falls }; for (const b of m.broken.slice(0, 3)) problems.push({ level: 'error', where: b.file, msg: `stopped at second ${b.at} of a random run: ${b.error}` }); for (const b of m.bad.slice(0, 3)) problems.push({ level: 'error', where: b.thing, msg: 'ended up at a place that is not a number' }); if (m.slowest < 1200) problems.push({ level: 'warn', where: 'speed', msg: `only ${m.slowest} steps a second here; a phone needs about 1200 to keep up with friends` });
    const p = playthrough(G.def, { budgetMs }); out.play = { won: p.won, seconds: p.seconds, goals: p.goals, falls: p.down?.length || 0, ...(p.stuck ? { stuck: p.stuck } : {}) }; out.replay = p.replay; if (!p.won) problems.push({ level: 'warn', where: 'tester', msg: p.broken ? `a rule stopped: ${p.broken.error}` : `the tester did not finish: stuck on "${p.stuck?.goal}" near ${p.stuck?.where?.join(', ')}`, fix: 'It may be unreachable, or only hard for the tester. Look there, then try it by hand.' });
  }
  out.ok = !problems.some(p => p.level === 'error'); return out;
}
export const tell = r => [r.ok ? `${r.name}: fine${r.problems?.length ? `, with ${r.problems.length} thing${r.problems.length > 1 ? 's' : ''} to look at` : ''}` : `${r.name || 'The game'}: has errors`, ...(r.problems || []).map(p => `${p.level === 'error' ? 'ERROR' : 'look'}  ${p.where}: ${p.msg}${p.fix ? `  (${p.fix})` : ''}`), ...(r.replays || []).map(p => `run   ${p.file}: ${p.wins ? 'still wins' : 'no longer wins'} in ${p.seconds} s${p.unchanged ? ', exactly as recorded' : ''}`), ...(r.play ? [`play  the tester ${r.play.won ? `won in ${r.play.seconds} s` : 'did not finish'}${r.play.goals.length ? ` (${r.play.goals.map(g => `${g.goal} at ${g.at} s`).join(', ')})` : ''}`] : []), ...(r.mash ? [`speed ${r.mash.ticksPerSecond} steps a second (60 are needed)`] : [])].join('\n');
