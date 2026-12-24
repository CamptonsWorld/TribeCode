// The self-playing tester. It never sees the screen: it copies the state, tries a few moves ahead in the real simulation,
// keeps the most promising futures and goes on from there, until the game is won or it runs out of ideas. What it finds is a
// replay, so "can this be finished?" gets a proof you can watch, and a test you can run after every change.
import { create, step, clone, hash, api, ent, BTN } from '../src/sim.js';
import { nearness } from '../src/expr.js';
import { recorder } from '../src/replay.js';
import { rampTop } from '../src/physics.js';

const CELL = 0.75, HOP = 12;
// How far every standable spot is from a target, on foot, counting jumps, drops and moving platforms (anywhere they go).
export function fieldTo(def, S, target) {
  const L = def.levels[S.level], pk = def.kinds[def.playerKind], c = pk.player, g = def.gravity, side = def.view === 'side';
  const jumpH = c.jump * c.jump / (2 * g) * 0.94 * (1 + (c.airJumps || 0) * 0.8), reach = c.jump ? c.speed * (2 * c.jump / g) * (1 + (c.airJumps || 0) * 0.6) * 0.9 : 0;
  const cols = new Map(), key = (i, j) => (i + 4096) * 8192 + j + 4096;
  const boxes = L.solids.map(s => ({ ...s }));
  for (const e of S.ents) { const k = def.kinds[e.kind]; if (k.body !== 'solid') continue; const m = k.mover, b = { x0: e.x - k.size[0] / 2, x1: e.x + k.size[0] / 2, z0: e.z - k.size[2] / 2, z1: e.z + k.size[2] / 2, y0: e.y, y1: e.y + k.size[1] };
    if (!m) { boxes.push(b); continue; } for (let t = 0; t <= 6; t++) { const f = t / 6, q = m.to || [0, 3, 0]; const dx = e.hx + q[0] * f - e.x, dy = e.hy + q[1] * f - e.y, dz = e.hz + q[2] * f - e.z; boxes.push({ x0: b.x0 + dx, x1: b.x1 + dx, y0: b.y0 + dy, y1: b.y1 + dy, z0: b.z0 + dz, z1: b.z1 + dz, soft: true }); } }
  const h = pk.size[1], half = Math.min(L.ground.none ? 60 : L.ground.half, 60);
  const lane = side ? Math.round(L.spawn[0][2] / CELL) : 0;
  const col = (i, j) => {
    const k = key(i, j); let v = cols.get(k); if (v) return v; v = []; cols.set(k, v); if (side && j !== lane) return v;
    const x = i * CELL, z = side ? L.spawn[0][2] : j * CELL; if (Math.abs(x) > half + 20 || Math.abs(z) > half + 20) return v;
    const tops = [], gy = L.ground.at(x, z); if (gy > -500) tops.push(gy);
    const here = boxes.filter(b => x > b.x0 - 0.2 && x < b.x1 + 0.2 && z > b.z0 - 0.2 && z < b.z1 + 0.2);
    for (const b of here) if (!b.kill) tops.push(b.up ? rampTop(b, x, z) : b.y1);
    for (const y of tops) if (!here.some(b => !b.soft && !b.up && b.y0 < y + h - 0.1 && b.y1 > y + 0.05)) v.push({ i, j, y, d: Infinity, x, z });
    return v;
  };
  const buckets = [[]], put = (n, d) => { if (d >= n.d) return; n.d = d; const b = Math.floor(d); (buckets[b] ||= []).push(n); };
  for (const t of target) { const i = Math.round(t.x / CELL), j = side ? lane : Math.round(t.z / CELL); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const n of col(i + a, j + b)) { const dy = t.y - n.y; if (dy > -1.4 && dy < jumpH + h * 0.8) put(n, Math.hypot(n.x - t.x, side ? 0 : n.z - t.z) + Math.max(0, dy) * 0.6); } }
  const R = Math.max(1, Math.min(HOP, Math.floor(reach / CELL))); const ring = [];
  for (let a = -R; a <= R; a++) for (let b = side ? 0 : -R; b <= (side ? 0 : R); b++) { const d = Math.hypot(a, b); if (d > 0 && d <= R && (d < 1.5 || (a % 2 === 0 && b % 2 === 0))) ring.push([a, b, d * CELL]); }
  if (!reach) { ring.length = 0; for (let a = -1; a <= 1; a++) for (let b = side ? 0 : -1; b <= (side ? 0 : 1); b++) if (a || b) ring.push([a, b, Math.hypot(a, b) * CELL]); }
  // backwards from the target: can you get FROM m TO n?
  for (let b = 0; b < buckets.length && b < 400; b++) for (let q = 0; buckets[b] && q < buckets[b].length; q++) {
    const n = buckets[b][q]; if (n.d < b) continue;
    for (const [a, c2, d] of ring) for (const m of col(n.i + a, n.j + c2)) {
      const up = n.y - m.y, near = d < CELL * 1.5; if (up > jumpH) continue; if (!near && up > 0 && d > reach * (1 - 0.45 * up / jumpH)) continue; if (up < -9) continue;
      put(m, n.d + d * (near ? 1 : 1.15) + (up > 0.4 ? up * 0.8 : 0) + (near && Math.abs(up) < 0.4 ? 0 : 0.4));
    }
  }
  return (x, y, z) => { const i = Math.round(x / CELL), j = side ? lane : Math.round(z / CELL); let best = Infinity; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const n of col(i + a, j + b)) if (n.y <= y + 0.5) { const v = n.d + Math.hypot(n.x - x, side ? 0 : n.z - z) + Math.max(0, y - n.y - 2) * 0.1; if (v < best) best = v; } return best; };
}

const D = [[0, 127], [90, 90], [127, 0], [90, -90], [0, -127], [-90, -90], [-127, 0], [-90, 90]];
export function playthrough(def, { seed = 1, seconds = 240, width = 36, budgetMs = 45000, log } = {}) {
  const began = Date.now(), pk = def.kinds[def.playerKind].player, side = def.view === 'side', dirs = side ? [D[2], D[6]] : D;
    const S0 = create(def, { seed }); step(def, S0, {}, [{ join: 0, name: 'Tester' }]);
  let beam = [{ S: S0, up: null, act: null, n: 0 }], ticks = 0, best = null, bestScore = -Infinity, bestAt = 0; const fields = new Map(), notes = [];
  const scoreVars = [...new Set(Object.values(def.kinds).flatMap(k => Object.keys(k.score || {})))];
  const plateVars = new Set(Object.values(def.kinds).map(k => k.plate?.set).filter(Boolean));
  const goalOf = S => def.goals.find(g => !S.done[g.id] && (!g.level || g.level === S.level));

  const pushes = Object.values(def.kinds).some(k => k.body === 'crate');
  function targets(S, g) {
    const want = [], P = ent(S, S.players[0]?.id), at = (e) => want.push({ x: e.x, y: e.y, z: e.z });
    // what stands in the way first: closed doors opened by a plate or a switch
    for (const e of S.ents) {
      const m = def.kinds[e.kind].mover; if (m?.when === undefined) continue; const w = api(def, S, def.levels[S.level], [], () => {}); const open = w.is(m.when), crates = pushes ? S.ents.filter(o => def.kinds[o.kind].body === 'crate') : []; if (open && !crates.length) continue;
      const names = def.exprs[m.when].names; for (const o of S.ents) { const k = def.kinds[o.kind], v = k.plate?.set || k.switch?.set; if (!v || !names.includes(v)) continue; const held = k.plate && !k.plate.stay && crates.length ? crates.some(c => Math.abs(c.x - o.x) < 0.75 && Math.abs(c.z - o.z) < 0.75) : S.vars[v]; if (!held) want.push({ x: o.x, y: o.y, z: o.z, key: k.plate ? 'plate' : 'switch', id: o.id, door: true }); }
    }
    const main = []; if (g?.at) for (const e of S.ents) if (!e.gone && (e.nm === g.at || def.kinds[e.kind].name === g.at)) main.push({ x: e.x, y: e.y + 0.2, z: e.z, id: e.id });
    return { doors: want.filter(t => t.door), main, P };
  }
  function field(S, list, tag) { const k = `${S.level}|${tag}|${list.map(t => `${t.x.toFixed(1)},${t.y.toFixed(1)},${t.z.toFixed(1)}`).join(';')}`; let f = fields.get(k); if (!f) { if (fields.size > 400) fields.clear(); fields.set(k, f = fieldTo(def, S, list)); } return f; }
  function score(n) {
    const S = n.S, P = ent(S, S.players[0].id), w = api(def, S, def.levels[S.level], [], () => {}); let v = 0; n.near = null;
    if (S.over) return S.over.won ? 1e9 - S.tick : -1e9;
    v += Object.keys(S.done).length * 100000; const lv = def.order.indexOf(S.level); v += lv * 1000;
    const g = goalOf(S); if (g) v += nearness(def.exprs[g.when].ast, w._get, w._call) * 20000;
    if (def.lose) v -= nearness(def.exprs[def.lose].ast, w._get, w._call) * 3000;
    v -= S.deaths * 4000; v += (P?.hp || 0) * 150; if (P?.dead) return v - 3000;
    const t = targets(S, g); let d = 0;
    if (t.main.length && !(pushes && t.doors.length)) { const f = field(S, t.main, 'm'); d = f(P.x, P.y, P.z); if (d > 300) d = 300; v -= d * 12; let c = 6; for (const q of t.main) c = Math.min(c, Math.hypot(q.x - P.x, (q.y - P.y - 0.6) * 1.3, q.z - P.z)); v -= c * 14; }
    const done = Object.keys(S.vars).filter(x => S.vars[x] === 1 && !plateVars.has(x)).length;
    if (t.doors.length) {
      if (pushes) v -= 4000;
      let c = 0; const crates = S.ents.filter(e => def.kinds[e.kind].body === 'crate'), used = new Set();
      for (const q of t.doors) { if (q.key === 'plate' && crates.length) { let b = null, bd = 1e9; for (const cr of crates) if (!used.has(cr.id)) { const x = Math.abs(cr.x - q.x) + Math.abs(cr.z - q.z); if (x < bd) { bd = x; b = cr; } } if (b) { used.add(b.id); if (bd > 0.35) c += bd * 60 + 40; if (!n.near) { const ax = q.x - b.x, az = q.z - b.z, along = Math.abs(ax) > Math.abs(az) ? [Math.sign(ax), 0] : [0, Math.sign(az)], bx = b.x - along[0] * 1.15, bz = b.z - along[1] * 1.15; const f = field(S, [{ x: bx, y: q.y, z: bz }], 'c'); c += Math.min(60, f(P.x, P.y, P.z)) * 24; n.near = b.id; } } }
        else { const f = field(S, [q], 'd'); c += Math.min(300, f(P.x, P.y, P.z)) * 12 + 200; } }
      v -= c;
    }
    v += done * 400;
    if (!t.main.length && !t.doors.length) {   // a fight: stay near what can be hit, and hit it
      let bd = 40, hp = 0, any = 0; for (const e of S.ents) { const k = def.kinds[e.kind]; if (e.slot === undefined && k.team && k.team !== 'players' && k.hp && !e.gone) { const x = Math.hypot(e.x - P.x, e.z - P.z); hp += e.hp; any = 1; if (x < bd) bd = x; } }
      for (const q of scoreVars) v += (S.vars[q] || 0) * 700;
      v -= hp * 120 + (any ? Math.max(0, bd - 1.6) * 14 : 0);
    } else for (const e of S.ents) { const k = def.kinds[e.kind]; if (k.ai && k.hp && Math.hypot(e.x - P.x, e.z - P.z) < 3) v -= (e.hp || 0) * 6; }
    return v;
  }
  const useful = S => { const P = ent(S, S.players[0].id); return P && P.near; };
  const layers = Math.ceil(seconds * 60 / 8);
  for (let l = 0; l < layers; l++) {
    const seen = new Map();
    for (const n of beam) {
      const P0 = ent(n.S, n.S.players[0].id), acts = [], can = [0]; let foe = 99;   // only moves that could do something right now
      for (const e of n.S.ents) { const k = def.kinds[e.kind]; if (e.slot === undefined && k.hp && k.team && k.team !== 'players') foe = Math.min(foe, Math.hypot(e.x - P0.x, e.z - P0.z)); }
      if (pk.jump && !P0.dead && (P0.co > 0 || P0.g || P0.hold || P0.air < pk.airJumps && n.act && !(n.act[2] & BTN.jump))) can.push(BTN.jump);
      for (const d of dirs) for (const b of can) acts.push([d[0], d[1], b, 0]); acts.push([0, 0, 0, 0]);
      if (pk.attack && foe < pk.attack.range + 1.5) acts.push([0, 0, BTN.attack, 0]); if (pk.shoot && foe < (pk.shoot.range || 14)) acts.push([0, 0, BTN.shoot, 0]); if (useful(n.S)) acts.push([0, 0, BTN.use, 0]); if (pk.dash && n.S.tick % 24 < 8) for (const d of dirs) acts.push([d[0], d[1], BTN.dash | (pk.jump ? BTN.jump : 0), 0]);
      for (const a of acts) {
        const S = clone(n.S); let broke = null; const len = a[2] & (BTN.use | BTN.dash) ? 8 : 8;
        for (let t = 0; t < len; t++) { const q = a[2] & BTN.jump && t > 6 && !ent(S, S.players[0].id)?.hold ? [a[0], a[1], a[2] & ~BTN.jump, 0] : a; for (const e of step(def, S, { 0: q })) if (e.t === 'broken') broke = e; ticks++; if (S.over) break; }
        if (broke) return { ok: false, broken: broke, ticks, ms: Date.now() - began };
        const m = { S, up: n, act: a, n: S.tick - n.S.tick }; m.v = score(m); const P = ent(S, S.players[0].id);
        const k = P ? `${S.level}|${Math.round(P.x)}|${Math.round(P.y * 1.5)}|${Math.round(P.z)}|${P.g}|${Object.values(S.vars).join()}|${pushes ? S.ents.filter(e => def.kinds[e.kind].body === 'crate').map(e => `${Math.round(e.x * 2)},${Math.round(e.z * 2)}`).join() : ''}` : 'x';
        const o = seen.get(k); if (!o || m.v > o.v) seen.set(k, m);
      }
    }
    beam = [...seen.values()].filter(m => !m.S.over || m.S.over.won).sort((a, b) => b.v - a.v).slice(0, width);
    const top = beam[0]; if (!top) break;
    const fight = !goalOf(top.S)?.at; if (fight || top.v > bestScore + 5) { bestScore = top.v; best = top; bestAt = l; }
    const dn = Object.keys(top.S.done).length; if (dn > notes.length) { for (const g of Object.keys(top.S.done)) if (!notes.some(x => x.goal === g)) notes.push({ goal: g, at: +(top.S.tick / 60).toFixed(1) }); log?.(`${notes.at(-1).goal} at ${notes.at(-1).at}s`); }
    if (top.S.over?.won) { best = top; break; }
    if (Date.now() - began > budgetMs || l - bestAt > 220) break;
  }
  // walk back up the chosen line and write it down as a replay
  const line = []; for (let n = best; n; n = n.up) if (n.act) line.push(n); line.reverse();
  const S = create(def, { seed }), rec = recorder(seed, { players: [{ slot: 0, name: 'Tester' }] }); let first = true, down = [];
  const go = q => { const sys = first ? [{ join: 0, name: 'Tester' }] : null, i = first ? {} : { 0: q }; first = false; for (const e of step(def, S, i, sys)) if (e.t === 'down') down.push({ at: +(S.tick / 60).toFixed(1), x: +e.x.toFixed(1), y: +e.y.toFixed(1), z: +e.z.toFixed(1) }); rec.push(i, sys, S); };
  go(); for (const n of line) for (let t = 0; t < n.n; t++) { const a = n.act; go(a[2] & BTN.jump && t > 6 && !ent(S, S.players[0].id)?.hold ? [a[0], a[1], a[2] & ~BTN.jump, 0] : a); }
  rec.data.end = hash(S); rec.data.by = 'tester'; const P = ent(S, S.players[0].id), g = goalOf(S);
  return { ok: !!S.over?.won, won: !!S.over?.won, seconds: +(S.tick / 60).toFixed(1), goals: notes, down, replay: rec.data, ticks, ms: Date.now() - began,
    ...(S.over?.won ? {} : { stuck: { goal: g ? g.say || g.id : null, where: P ? [P.x, P.y, P.z].map(v => +v.toFixed(1)) : null, level: S.level, vars: { ...S.vars } } }) };
}

// Presses everything at random, many times, looking for crashes, bad numbers and holes in the floor.
export function mash(def, { runs = 12, seconds = 30, players } = {}) {
  const out = { runs, seconds, broken: [], bad: [], falls: 0, fastest: 0, slowest: Infinity, things: 0 }; const N = players || Math.min(def.maxPlayers, 4);
  for (let r = 0; r < runs; r++) {
    const S = create(def, { seed: 1000 + r }); let h = 7919 * (r + 1); const rnd = () => (h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0, (h >>> 0) / 4294967296); const cur = {}, t0 = performance.now();
    for (let t = 0; t < seconds * 60; t++) {
      if (t % 12 === 0) for (let s = 0; s < N; s++) { const d = D[Math.floor(rnd() * 8)], on = rnd() < 0.85; cur[s] = [on ? d[0] : 0, on ? d[1] : 0, Math.floor(rnd() * 32), 0]; }
      for (const e of step(def, S, cur, t ? null : Array.from({ length: N }, (_, i) => ({ join: i, name: `P${i + 1}` })))) { if (e.t === 'broken') out.broken.push({ seed: 1000 + r, at: +(S.tick / 60).toFixed(2), file: e.file, error: e.error }); if (e.t === 'down' && e.y < def.levels[S.level].floor) out.falls++; }
      const b = S.ents.find(e => !Number.isFinite(e.x + e.y + e.z + e.vx + e.vy + e.vz)); if (b) { out.bad.push({ seed: 1000 + r, at: S.tick / 60, thing: def.kinds[b.kind].name }); break; }
      out.things = Math.max(out.things, S.ents.length); if (out.broken.length > 5) return out;
    }
    const rate = S.tick / (performance.now() - t0) * 1000; out.fastest = Math.max(out.fastest, Math.round(rate)); out.slowest = Math.min(out.slowest, Math.round(rate));
  }
  return out;
}
