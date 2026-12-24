// The room's side of playing together. It keeps the clock, decides which presses count for each tick, and runs the same
// simulation to hand to newcomers and to catch anyone whose copy went wrong. One small game costs a sliver of one core.
import { create, step, clone, hash, carry, REST } from './sim.js';
import { define } from './define.js';

export function makeRoom(def, files, { seed = 1, src = {}, log } = {}) {
  let S = create(def, { seed }), held = {}, tick = 0, system = [], marks = new Map(), out = { from: 1, changes: [], system: [] }; const people = new Map(); let nextId = 1;
  const sendAll = m => { const s = JSON.stringify(m); for (const p of people.values()) p.send(s); };
  const info = () => sendAll(['info', { people: [...people.values()].filter(p => p.slot >= 0).map(p => ({ slot: p.slot, name: p.name })), watching: [...people.values()].filter(p => p.slot < 0).length, max: def.maxPlayers }]);
  const flush = () => { if (out.from <= tick) { sendAll(['f', out.from, tick, out.changes, out.system.length ? out.system : undefined]); out = { from: tick + 1, changes: [], system: [] }; } };
  // The last 10 to 20 seconds, kept so a pinned note can be replayed: a copy of the state, then what was pressed.
  const reel = () => ({ from: tick, state: clone(S), held: structuredClone(held), input: [], system: [] }); let tape = [reel()];
  const room = {
    clip() { const r = tape[0]; return structuredClone({ flint: 'replay/1', seed: S.seed, level: S.level, players: S.players.map(p => ({ slot: p.slot, name: p.name })), state: r.state, held: r.held, ticks: tick - r.from, input: r.input, system: r.system, marks: [], end: hash(S) }); },
    get S() { return S; }, get def() { return def; }, get people() { return people; }, get tick() { return tick; }, stats: { late: 0, resync: 0, ticks: 0 },
    enter(send) { const p = { id: nextId++, slot: -1, name: '', send, q: new Map(), at: 0, n: 0, last: [...REST] }; people.set(p.id, p); return p; },
    leave(p) { if (!people.delete(p.id)) return; if (p.slot >= 0) { system.push({ leave: p.slot }); delete held[p.slot]; } info(); },
    hear(p, m) {
      if (++p.n > 400) return; if (!Array.isArray(m)) return;   // at most 400 messages a second from one page
      if (m[0] === 'i' && p.slot >= 0) { const t = m[1], v = m[2]; if (!Number.isInteger(t) || !Array.isArray(v) || v.length !== 4 || !v.every(Number.isInteger)) return; const c = [Math.max(-127, Math.min(127, v[0])), Math.max(-127, Math.min(127, v[1])), v[2] & 31, v[3] & 1023]; if (t <= tick) { room.stats.late++; if (t > p.at) { p.at = t; p.q.set(tick + 1, c); } } else if (t < tick + 180) { p.at = t; p.q.set(t, c); } }
      else if (m[0] === 'p') p.send(JSON.stringify(['p', m[1]]));
      else if (m[0] === 'hi' && !p.name) { const used = new Set([...people.values()].map(x => x.slot)); p.name = String(m[1] || '').replace(/[^\p{L}\p{N} _.'-]/gu, '').trim().slice(0, 20) || `Player ${people.size}`; for (let s = 0; s < def.maxPlayers; s++) if (!used.has(s)) { p.slot = s; break; } flush(); p.send(JSON.stringify(['you', p.slot, tick, S, held, { files, src }])); if (p.slot >= 0) system.push({ join: p.slot, name: p.name }); info(); log?.(`${p.name} ${p.slot < 0 ? 'is watching' : 'joined'}`); }
      else if (m[0] === 'h') { const h = marks.get(m[1]); if (h && h !== m[2]) { room.stats.resync++; log?.(`${p.name}'s copy differed at ${m[1]}; sent a fresh one`); room.sync(p); } }
      else if (m[0] === 'sync') { if (Date.now() - (p.synced || 0) > 1000) { p.synced = Date.now(); room.sync(p); } }
      else if (m[0] === 'sys' && m[1] && m[1].restart !== undefined && S.over && p.slot >= 0 && !system.some(s => s.restart !== undefined)) system.push({ restart: (S.seed + 1) >>> 0 });
    },
    sync(p) { flush(); p.send(JSON.stringify(['you', p.slot, tick, S, held])); },
    advance() {   // one tick
      tick++; room.stats.ticks++; for (const p of people.values()) { if (p.slot < 0) continue; const v = p.q.get(tick); if (v) { if (v.join() !== (held[p.slot] || []).join()) { out.changes.push([tick, p.slot, ...v]); for (const r of tape) r.input.push([tick - r.from, p.slot, ...v]); } held[p.slot] = v; } if (tick % 60 === 0) { p.n = 0; for (const k of p.q.keys()) if (k <= tick) p.q.delete(k); } else p.q.delete(tick); }
      const sys = system; system = []; if (sys.length) for (const r of tape) r.system.push([tick - r.from, structuredClone(sys)]); for (const s of sys) { out.system.push([tick, s]); if (s.leave !== undefined) delete held[s.leave]; } step(def, S, held, sys.length ? sys : null); if (tick % 600 === 0) tape = [...tape.slice(-1), reel()]; if (tick % 60 === 0) { marks.set(tick, hash(S)); marks.delete(tick - 600); } if (tick - out.from >= 2 || sys.length) flush();
    },
    // Files changed while people play: keep the state, swap the rules and the level, tell everyone.
    change(newDef, newFiles, note, newSrc = src) { flush(); const old = def; def = newDef; files = newFiles; src = newSrc; S = carry(old, def, clone(S)); marks.clear(); tape = [reel()]; sendAll(['def', { files, src }, S, tick, note, held]); },
    news(t) { sendAll(['news', t]); },
  };
  return room;
}
