// A play session as a small JSON file: the seed and what was pressed. Because the simulation is exact, that is enough to see
// the whole game again, on any machine, and to find the second where a change made it go differently.
import { create, step, clone, hash, REST } from './sim.js';

// frames: per tick { [slot]: input }. Stored as runs: [tick, slot, mx, mz, buttons, aim] only when a slot's input changes.
export function recorder(seed, { level, players = [{ slot: 0, name: 'Player 1' }] } = {}) {
  const r = { flint: 'replay/1', seed, ...(level ? { level } : {}), players, ticks: 0, input: [], system: [], marks: [] }, last = {};
  return { data: r, push(inputs, system, S) {
    r.ticks++; for (const s in inputs) { const i = inputs[s], k = i.join(); if (last[s] !== k) { r.input.push([r.ticks, +s, ...i]); last[s] = k; } }
    if (system?.length && r.ticks > 1) r.system.push([r.ticks, system]); if (S && r.ticks % 60 === 0) r.marks.push(hash(S));
  } };
}
export function* play(def, r) {
  const S = r.state ? clone(r.state) : create(def, { seed: r.seed, level: r.level }), cur = { ...r.held }; let i = 0, y = 0;
  for (let t = 1; t <= r.ticks; t++) {
    while (i < r.input.length && r.input[i][0] <= t) { const [, s, ...v] = r.input[i++]; cur[s] = v; }
    const sys = t === 1 && !r.state ? r.players.map(p => ({ join: p.slot, name: p.name })) : []; while (y < r.system.length && r.system[y][0] <= t) sys.push(...r.system[y++][1]);
    const events = step(def, S, cur, sys); yield { t, S, events, inputs: cur };
  }
}
// Runs a replay and reports what happened: did it still win, when did the picture first differ from the recording.
export function verify(def, r) {
  let last = null, split = null; const events = [];
  for (const f of play(def, r)) { last = f; for (const e of f.events) if (['done', 'win', 'lose', 'down', 'broken', 'level', 'checkpoint'].includes(e.t)) events.push({ at: +(f.t / 60).toFixed(2), ...e }); if (split === null && f.t % 60 === 0 && r.marks[f.t / 60 - 1] && r.marks[f.t / 60 - 1] !== hash(f.S)) split = f.t / 60; }
  return { same: split === null && (!r.end || r.end === hash(last.S)), split, won: !!last.S.over?.won, over: last.S.over, seconds: r.ticks / 60, end: hash(last.S), vars: { ...last.S.vars }, done: Object.keys(last.S.done), events, S: last.S };
}
export { REST };
