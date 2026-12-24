// The simulation. One plain-JSON state, one step function: step(def, S, inputs) -> events. The same def, seed and inputs give
// the same state, bit for bit, in a browser, on a phone and in Node. Everything else (netcode, replays, the tester) leans on that.
import { DT, TAU, sin, cos, atan2, len, turn, toward, seedRng, next, clamp } from './math.js';
import { evaluate } from './expr.js';
import { makeMover, boxOf, overlap } from './physics.js';

export const BTN = { jump: 1, attack: 2, use: 4, dash: 8, shoot: 16 };
export const REST = Object.freeze([0, 0, 0, 0]);      // an input: [moveX, moveZ (-127..127, world directions), buttons, aim (0..1023)]
const T = s => Math.round(s * 60);

export function create(def, { seed = 1, level = def.order[0] } = {}) {
  const S = { v: 1, tick: 0, seed, rng: seedRng(seed), nid: 1, level: null, ents: [], vars: {}, players: [], deaths: 0, done: {}, over: null, timers: [] };
  for (const k in def.vars) S.vars[k] = def.vars[k];
  enter(def, S, level, []); return S;
}
export const ent = (S, id) => S.ents.find(e => e.id === id) || null;
export function add(def, S, kind, x, y, z, extra) {
  const k = def.kinds[kind]; if (!k) throw new Error(`there is no prefab called "${kind}"`);
  const e = { id: S.nid++, kind, key: null, nm: null, x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0, g: 0, on: 0, hp: k.hp || 0, inv: 0, born: S.tick, ...extra };
  if (k.mover || k.ai || k.float) { e.hx = x; e.hy = y; e.hz = z; } if (k.mover) e.mt = T(k.mover.phase || 0);
  S.ents.push(e); return e;
}
function enter(def, S, id, events) {
  const L = def.levels[id]; if (!L) throw new Error(`there is no level called "${id}"`);
  S.level = id; S.ents = []; S.cp = null; S.t0 = S.tick;
  for (const t of L.things) add(def, S, t.kind, t.x, t.y, t.z, { yaw: t.yaw, key: t.key, nm: t.name });
  for (const p of S.players) place(def, S, p);
  events.push({ t: 'level', level: id });
}
function place(def, S, p) {
  const L = def.levels[S.level], s = S.cp || L.spawn[p.slot % L.spawn.length], n = S.cp ? p.slot * 0.5 : 0, k = def.kinds[def.playerKind];
  let e = p.id && ent(S, p.id);
  if (!e) { e = add(def, S, def.playerKind, s[0] + n, s[1], s[2], { slot: p.slot }); p.id = e.id; }
  Object.assign(e, { x: s[0] + n, y: s[1], z: s[2], vx: 0, vy: 0, vz: 0, g: 0, on: 0, hp: k.hp || 1, dead: 0, inv: 60, lava: 0, air: 0, jb: 0, co: 0 });
}

// inputs: { [slot]: [mx, mz, buttons, aim] }, plus system events: [{ join: slot, name }, { leave: slot }, { restart: seed }, { goto: level }]
export function step(def, S, inputs = {}, system) {
  const events = []; S.tick++;
  if (system) for (const s of system) {
    if (s.join !== undefined && !S.players.some(p => p.slot === s.join)) { const p = { slot: s.join, name: String(s.name || `Player ${s.join + 1}`).slice(0, 20), id: 0, pb: 0 }; S.players.push(p); S.players.sort((a, b) => a.slot - b.slot); place(def, S, p); events.push({ t: 'join', slot: p.slot, name: p.name }); }
    if (s.leave !== undefined) { const i = S.players.findIndex(p => p.slot === s.leave); if (i >= 0) { const p = S.players[i]; S.ents = S.ents.filter(e => e.id !== p.id); S.players.splice(i, 1); events.push({ t: 'leave', slot: p.slot, name: p.name }); } }
    if (s.restart !== undefined) { const keep = S.players.map(p => ({ slot: p.slot, name: p.name, id: 0, pb: 0 })), tick = S.tick, n = create(def, { seed: s.restart }); for (const k in S) delete S[k]; Object.assign(S, n, { tick, players: keep }); S.ents = []; enter(def, S, def.order[0], events); events.push({ t: 'restart' }); }
    if (s.goto !== undefined && def.levels[s.goto]) enter(def, S, s.goto, events);
  }
  const L = def.levels[S.level], K = e => def.kinds[e.kind];
  const ev = (t, e, more) => events.push({ t, id: e ? e.id : 0, x: e ? e.x : 0, y: e ? e.y : 0, z: e ? e.z : 0, ...more });
  const w = api(def, S, L, events, ev);
  if (S.tick === 1 || events.some(e => e.t === 'restart')) runRules('start');

  // 1. doors, lifts, platforms
  for (const e of S.ents) { const m = K(e).mover; if (!m) continue;
    const time = Math.max(1, T(m.time || 2)), ox = e.x, oy = e.y, oz = e.z; let f;
    if (m.when !== undefined) { const on = w.is(m.when); e.mt = toward(e.mt, on ? time : 0, 1); f = e.mt / time; if (e.was !== undefined && e.was !== on) ev(on ? 'open' : 'close', e); e.was = on; }
    else { e.mt++; const pause = T(m.pause ?? 0.4), c = 2 * (time + pause), q = e.mt % c; f = q < time ? q / time : q < time + pause ? 1 : q < 2 * time + pause ? 1 - (q - time - pause) / time : 0; }
    f = f * f * (3 - 2 * f); const to = m.to || [0, 3, 0]; e.x = e.hx + to[0] * f; e.y = e.hy + to[1] * f; e.z = e.hz + to[2] * f; e.dx = e.x - ox; e.dy = e.y - oy; e.dz = e.z - oz;
  }
  const P = makeMover(S, L, def, ev);
  const alive = S.players.map(p => ent(S, p.id)).filter(e => e && !e.dead);

  // 2. players
  for (const p of S.players) {
    const e = ent(S, p.id); if (!e) continue; const k = K(e), c = k.player, i = inputs[p.slot] || REST, b = i[2], press = b & ~p.pb; p.pb = b;
    if (e.dead) { if (--e.dead === 0) { const lives = c.lives; if (!lives || (e.lost || 0) < lives) place(def, S, p); else e.dead = 1e9; } continue; }
    let mx = clamp(i[0], -127, 127) / 127, mz = def.view === 'side' ? 0 : clamp(i[1], -127, 127) / 127; const l = len(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    if (S.over) mx = mz = 0;
    if (e.inv > 0) e.inv--; if (e.cd > 0) e.cd--; if (e.sd > 0) e.sd--; if (e.dc > 0) e.dc--;
    const ac = (e.g ? c.accel : c.accel * 0.45) * DT, stun = e.stun > 0; if (stun) e.stun--;
    if (e.dash > 0) { e.dash--; e.vx = sin(e.yaw) * c.dash; e.vz = def.view === 'side' ? 0 : cos(e.yaw) * c.dash; e.vy = 0; if (e.dash === 0) { e.vx *= 0.4; e.vz *= 0.4; } }
    else if (!stun) { const tx = mx * c.speed, tz = mz * c.speed, dx = tx - e.vx, dz = tz - e.vz, d = len(dx, dz); if (d <= ac) { e.vx = tx; e.vz = tz; } else { e.vx += dx / d * ac; e.vz += dz / d * ac; } }
    if (l > 0.1 && !stun) { const t = atan2(mx, mz), d = turn(t - e.yaw); e.yaw = turn(e.yaw + clamp(d, -0.28, 0.28)); }
    if (e.g) { e.co = 6; e.air = 0; } else if (e.co > 0) e.co--;
    if (press & BTN.jump) e.jb = 7; else if (e.jb > 0) e.jb--;
    if (!S.over && e.jb > 0 && c.jump) {
      if (e.co > 0) { e.vy = c.jump; e.co = 0; e.jb = 0; e.g = 0; e.on = 0; e.hold = 1; ev('jump', e); }
      else if (e.air < c.airJumps) { e.air++; e.vy = c.jump * 0.92; e.jb = 0; e.hold = 1; ev('jump', e, { air: 1 }); }
    }
    if (e.hold && !(b & BTN.jump)) { if (e.vy > c.jump * 0.45) e.vy = c.jump * 0.45; e.hold = 0; } if (e.vy <= 0) e.hold = 0;
    if (S.over) { P.move(e, k); continue; }
    if (c.dash && press & BTN.dash && !(e.dc > 0)) { e.dash = 10; e.dc = 48; e.inv = Math.max(e.inv, 12); if (l > 0.1) e.yaw = atan2(mx, mz); ev('dash', e); }
    if (c.attack && b & BTN.attack && !(e.cd > 0)) { e.cd = T(c.attack.every || 0.4); e.sw = 7; e.sa = S.tick; const t = nearest(e, c.attack.range + 1.2, o => foe(e, o)); if (t) e.yaw = atan2(t.x - e.x, t.z - e.z); ev('swing', e); }
    if (e.sw > 0 && --e.sw === 3) for (const o of S.ents) { if (!foe(e, o)) continue; const ok = K(o), d = len(o.x - e.x, o.z - e.z) - ok.size[0] / 2; if (d < c.attack.range && Math.abs(o.y - e.y) < 1.8 && (d < 0.5 || Math.abs(turn(atan2(o.x - e.x, o.z - e.z) - e.yaw)) < 1.25)) damage(o, c.attack.damage || 1, e, c.attack.knock ?? 6); }
    if (c.shoot && b & BTN.shoot && !(e.sd > 0)) { e.sd = T(c.shoot.every || 0.3); const t = nearest(e, c.shoot.range || 14, o => foe(e, o) && Math.abs(turn(atan2(o.x - e.x, o.z - e.z) - e.yaw)) < 0.9); if (t) e.yaw = atan2(t.x - e.x, t.z - e.z); e.sa = S.tick; fire(e, k, c.shoot, t); }
    P.move(e, k); if (def.view === 'side') { const s = L.spawn[0]; e.z = s[2]; }
    if (!L.ground.none && !L.ground.open) { const m = L.ground.half - 0.6; e.x = clamp(e.x, -m, m); e.z = clamp(e.z, -m, m); }   // nobody walks off the edge of the land
    // use: the nearest switch or talker
    let best = null, bd = 1.9; for (const o of S.ents) { const q = K(o); if (o.gone || !(q.switch || (q.say && !q.near))) continue; if (q.switch?.once && S.vars[q.switch.set]) continue; const d = len(o.x - e.x, o.z - e.z); if (d < bd && Math.abs(o.y - e.y) < 2) { bd = d; best = o; } }
    e.near = best ? best.id : 0;
    if (best && press & BTN.use) { const q = K(best); if (q.switch) { S.vars[q.switch.set] = q.switch.once ? 1 : S.vars[q.switch.set] ? 0 : 1; best.lit = S.vars[q.switch.set]; ev('switch', best, { by: e.id, on: best.lit }); runOn('switch', { thing: best, by: e }); } if (q.say) { const n = (best.said || 0) % q.say.length; best.said = n + 1; ev('say', best, { text: q.say[n], slot: p.slot }); runOn('talk', { thing: best, by: e }); } }
  }

  // 3. everyone else that moves by itself
  for (const e of S.ents) {
    const k = K(e); if (e.slot !== undefined || e.gone) continue;
    if (e.inv > 0) e.inv--;
    if (k.ai) think(e, k, k.ai); else if (k.body === 'crate' || (k.body === 'actor' && !k.player)) { e.vx = toward(e.vx, 0, 0.6); e.vz = toward(e.vz, 0, 0.6); if (e.push > 0) e.push--; P.move(e, k); }
    else if (k.shot) { const n = Math.max(1, Math.ceil(len(e.vx, e.vz) * DT / 0.3)); for (let i = 0; i < n && !e.gone; i++) { e.x += e.vx * DT / n; e.y += e.vy * DT / n; e.z += e.vz * DT / n; if (k.arc) e.vy -= k.arc * DT / n; if (L.ground.at(e.x, e.z) > e.y || !P.clear(e.x, e.y + 0.05, e.z, e.x + e.vx * 0.02, e.y + 0.05, e.z + e.vz * 0.02) || S.tick - e.born > 240) { e.gone = 1; ev('fizz', e); } } }
    if (k.life && S.tick - e.born >= T(k.life)) { e.gone = 1; ev('fade', e); }
    if (k.spawner && !S.over) { const s = k.spawner; e.sp = (e.sp ?? T(s.first ?? 0.5)) - 1; if (e.sp <= 0) { e.sp = T(s.every || 3); if ((!s.when || w.is(s.when)) && S.players.length && w.count(s.prefab) < (s.max || 5)) { const a = next(S.rng) * TAU, r = (s.radius || 0) * Math.sqrt(next(S.rng)); const x = e.x + cos(a) * r, z = e.z + (def.view === 'side' ? 0 : sin(a) * r); const n = add(def, S, s.prefab, x, Math.max(e.y, L.ground.at(x, z)), z); ev('spawn', n); } } }
    if (e.y < L.floor && (k.body === 'actor' || k.body === 'crate')) { if (k.body === 'crate' && e.key) { const t = L.things.find(q => q.key === e.key); if (t) { e.x = t.x; e.y = t.y + 0.1; e.z = t.z; e.vx = e.vy = e.vz = 0; continue; } } e.gone = 1; }
    if (e.lava && k.body === 'actor') kill(e, null);
  }

  // 4. touches
  const bodies = []; for (const o of S.ents) { const ok = K(o); if (!o.gone && !o.dead && (ok.body === 'actor' || ok.body === 'crate' || ok.hp)) bodies.push(o); }
  for (const e of S.ents) {
    if (e.gone) continue; const k = K(e);
    if (k.plate) { let on = 0; const a = boxOf(e, k); a.y1 += 0.25; for (const o of bodies) { const ok = K(o); if (o !== e && !o.gone && !o.dead && (ok.body === 'actor' || ok.body === 'crate') && overlap(a, boxOf(o, ok))) { on = 1; break; } } if (k.plate.stay && e.lit) on = 1; if (on !== (e.lit || 0)) { e.lit = on; ev('plate', e, { on }); let any = on; for (const o of S.ents) if (o !== e && o.lit && K(o).plate?.set === k.plate.set) any = 1; S.vars[k.plate.set] = any; runOn('plate', { thing: e, on }); } }
    if (!(k.pickup || k.hurt || k.shot || k.goal || k.checkpoint || k.bounce || k.teleport || k.say && k.near) || S.over) continue;
    const a = boxOf(e, k);
    for (const o of bodies) {
      if (o === e || o.gone || o.dead || Math.abs(o.x - e.x) > 8 || Math.abs(o.z - e.z) > 8) continue; const ok = K(o); if (ok.body !== 'actor' && !ok.hp) continue; const b = boxOf(o, ok), pl = o.slot !== undefined;
      if (!overlap(a, b, k.hurt || k.bounce ? 0.06 : 0)) continue;
      if (k.shot && e.by !== o.id && foe(e, o)) { damage(o, k.shot.damage || 1, e, k.shot.knock ?? 4); e.gone = 1; ev('fizz', e); break; }
      if (k.hurt && (k.team ? foe(e, o) : true) && !(o.inv > 0)) damage(o, k.hurt.damage || 1, e, k.hurt.knock ?? 7);
      if (k.bounce && o.vy <= 0.1 && o.y > e.y) { o.vy = k.bounce; o.g = 0; o.on = 0; o.co = 0; o.hold = 0; ev('bounce', e); }
      if (!pl) continue;
      if (k.pickup && !(k.pickup.heal && !k.pickup.add && o.hp >= (ok.hp || 1))) { e.gone = 1; for (const v in k.pickup.add || {}) S.vars[v] = (S.vars[v] || 0) + k.pickup.add[v]; if (k.pickup.heal) o.hp = Math.min(ok.hp, o.hp + k.pickup.heal); ev('pickup', e, { kind: k.name, by: o.id }); runOn('pickup', { thing: e, by: o }); break; }
      if (k.goal && !e.lit && (!k.goal.when || w.is(k.goal.when))) { e.lit = 1; if (k.goal.set) S.vars[k.goal.set] = 1; ev('goal', e, { by: o.id }); runOn('goal', { thing: e, by: o }); }
      if (k.checkpoint && !e.lit) { for (const q of S.ents) if (K(q).checkpoint) q.lit = 0; e.lit = 1; S.cp = [e.x, e.y + 0.05, e.z]; ev('checkpoint', e, { by: o.id }); }
      if (k.teleport && !(o.tp > S.tick)) { const d = w.find(k.teleport); if (d) { ev('teleport', o); o.x = d.x; o.y = d.y; o.z = d.z; o.tp = S.tick + 45; ev('teleport', o); } }
      if (k.say && k.near && !(e.sayAt > S.tick)) { e.sayAt = S.tick + 360; const n = (e.said || 0) % k.say.length; e.said = n + 1; ev('say', e, { text: k.say[n], slot: o.slot }); }
    }
  }
  for (const p of S.players) { const e = ent(S, p.id); if (e && !e.dead && (e.y < L.floor || e.lava) && !S.over) { e.lava = 0; e.inv = 0; e.hp = 0; kill(e, null); } }

  // 5. the game's own rules, timers, goals, the end
  if (!S.over) for (let i = S.timers.length - 1; i >= 0; i--) if (S.timers[i].at <= S.tick) { const t = S.timers.splice(i, 1)[0]; runOn('timer', { name: t.name, data: t.data }); }
  if (!S.over) runRules('tick');
  S.ents = S.ents.filter(e => !e.gone);
  if (!S.over && S.players.length) {
    for (const g of def.goals) if (!S.done[g.id] && (!g.level || g.level === S.level) && w.is(g.when)) { S.done[g.id] = S.tick; events.push({ t: 'done', goal: g.id, say: g.say }); runOn('done', { goal: g.id }); }
    const won = def.win ? w.is(def.win) : def.goals.every(g => S.done[g.id]), here = L.next && def.goals.filter(g => g.level === S.level);
    if (won) end(true); else if (def.lose && w.is(def.lose) || (def.limit && S.tick > def.limit * 60)) end(false);
    else if (here && here.length && here.every(g => S.done[g.id])) { S.hop = (S.hop || 0) + 1; if (S.hop > 75) { S.hop = 0; enter(def, S, L.next, events); } }
  }
  if (S.goto) { const g = S.goto; delete S.goto; enter(def, S, g, events); }
  return events;

  function end(won) { S.over = { won, tick: S.tick }; events.push({ t: won ? 'win' : 'lose' }); }
  function runRules(name) { for (const r of def.rules) if (r.rule && r.rule[name]) call(r, r.rule[name], undefined); }
  function runOn(name, info) { for (const r of def.rules) if (r.rule?.on?.[name]) call(r, r.rule.on[name], info); }
  function call(r, f, info) { if (r.broken) return; try { f(w, info); } catch (err) { r.broken = String(err && err.message || err); r.stack = String(err && err.stack || ''); events.push({ t: 'broken', file: r.file, error: r.broken }); } }   // a rule that throws is put aside; the game goes on
  function foe(a, b) { if (b.gone || b.dead || a === b) return false; const x = K(a).shot && a.team ? a.team : K(a).team, y = K(b).team; if (!(K(b).hp > 0) && !K(b).player) return false; return x !== y || (def.friendly && a.slot !== undefined && b.slot !== undefined); }
  function nearest(e, r, ok) { let best = null, bd = r; for (const o of S.ents) if (ok(o)) { const d = len(o.x - e.x, o.z - e.z); if (d < bd && Math.abs(o.y - e.y) < 5) { bd = d; best = o; } } return best; }
  function fire(e, k, s, t) {
    const q = def.kinds[s.prefab]; if (!q) return; const y = e.y + k.size[1] * 0.55, v = s.speed || 14; let dx = sin(e.yaw), dy = 0, dz = cos(e.yaw);
    if (t) { const tx = t.x - e.x, ty = t.y + K(t).size[1] * 0.5 - y, tz = t.z - e.z, d = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1; dx = tx / d; dy = ty / d; dz = tz / d; }
    if (def.view === 'side') dz = 0;
    add(def, S, s.prefab, e.x + dx * 0.5, y - q.size[1] / 2, e.z + dz * 0.5, { vx: dx * v, vy: dy * v, vz: dz * v, yaw: e.yaw, by: e.id, team: k.team }); ev('shoot', e);
  }
  function damage(o, n, from, knock) {
    if (o.inv > 0 || o.dead || o.gone || S.over) return; const k = K(o); o.hp -= n; o.inv = o.slot !== undefined ? 54 : 9; o.ht = S.tick;
    if (knock && from && k.body === 'actor') { const dx = o.x - from.x, dz = o.z - from.z, d = len(dx, dz) || 1; o.vx = dx / d * knock; o.vz = def.view === 'side' ? 0 : dz / d * knock; if (!k.float) o.vy = 4; o.g = 0; o.stun = 12; }
    ev('hurt', o, { n, player: o.slot !== undefined }); runOn('hurt', { thing: o, by: from, amount: n }); if (o.hp <= 0) kill(o, from);
  }
  function kill(o, by) {
    if (o.dead || o.gone) return; const k = K(o); o.lava = 0;
    if (o.slot !== undefined) { S.deaths++; o.lost = (o.lost || 0) + 1; o.dead = T(def.respawn) || 1; o.vx = o.vy = o.vz = 0; ev('down', o, { slot: o.slot }); runOn('down', { thing: o, by }); return; }
    o.gone = 1; for (const v in k.score || {}) S.vars[v] = (S.vars[v] || 0) + k.score[v]; ev('die', o, { kind: k.name }); if (k.drop) add(def, S, k.drop, o.x, o.y + 0.1, o.z); runOn('die', { thing: o, by });
  }
  function think(e, k, a) {
    if (e.cd > 0) e.cd--; let tx = 0, tz = 0, v = a.speed; const side = def.view === 'side';
    if (e.stun > 0) { e.stun--; P.move(e, k); return; }
    let see = null; if (a.mode !== 'patrol' || a.strike || a.shoot) { let bd = a.range; for (const p of alive) { const d = len(p.x - e.x, p.z - e.z); if (d < bd && Math.abs(p.y - e.y) < 4) { bd = d; see = p; } } if (see && a.sight !== false && S.tick % 6 !== e.id % 6) { if (!e.seen) see = null; } else if (see) { e.seen = a.sight === false || P.clear(e.x, e.y + k.size[1] * 0.7, e.z, see.x, see.y + 1, see.z) ? 1 : 0; if (!e.seen) see = null; } else e.seen = 0; }
    if (see && !e.mad) { e.mad = 1; ev('spot', e); } if (!see) e.mad = 0;
    if (a.strike && (e.wu > 0 || (see && len(see.x - e.x, see.z - e.z) < a.strike.range && !(e.cd > 0)))) {
      if (!(e.wu > 0)) { e.wu = T(a.strike.windup ?? 0.45); ev('windup', e); } if (see) e.yaw = turn(e.yaw + clamp(turn(atan2(see.x - e.x, see.z - e.z) - e.yaw), -0.08, 0.08));
      if (--e.wu === 0) { e.cd = T(a.strike.every ?? 1.2); e.sa = S.tick; ev('strike', e); for (const p of alive) if (len(p.x - e.x, p.z - e.z) < a.strike.range + 0.5 && Math.abs(p.y - e.y) < 1.6 && Math.abs(turn(atan2(p.x - e.x, p.z - e.z) - e.yaw)) < 1.1) damage(p, a.strike.damage || 1, e, 8); }
      e.vx = toward(e.vx, 0, 1); e.vz = toward(e.vz, 0, 1); P.move(e, k); return;
    }
    if (a.shoot && see && !(e.cd > 0)) { e.cd = T(a.shoot.every || 1.6); e.yaw = atan2(see.x - e.x, see.z - e.z); e.sa = S.tick; fire(e, k, a.shoot, see); }
    if (see && (a.mode === 'chase')) { tx = see.x - e.x; tz = see.z - e.z; v = a.chase || a.speed; const keep = a.keep || 0, d = len(tx, tz); if (keep && d < keep) { tx = -tx; tz = -tz; } else if (keep && d < keep + 1) tx = tz = 0; }
    else if (see && a.mode === 'turret') { e.yaw = turn(e.yaw + clamp(turn(atan2(see.x - e.x, see.z - e.z) - e.yaw), -0.1, 0.1)); }
    else if (a.mode === 'patrol' && a.path) { const pts = a.path, i = (e.pi || 0) % (pts.length + 1), q = i === 0 ? [0, 0] : pts[i - 1]; tx = e.hx + q[0] - e.x; tz = e.hz + q[1] - e.z; if (len(tx, tz) < 0.3) { e.pi = i + 1; tx = tz = 0; } else if (e.wall) { e.pi = i + 1; } }
    else if (a.mode === 'patrol') { e.dir ??= e.id % 2 ? 1 : -1; tx = e.dir; if (e.wall || !P.footing(e, k, tx, 0)) { e.dir = -e.dir; tx = 0; } }
    else if (a.mode === 'wander' || a.mode === 'chase') { if (!e.wt || e.wt < S.tick) { const g = next(S.rng) * TAU, r = next(S.rng) * (a.roam || 4); e.wx = e.hx + cos(g) * r; e.wz = e.hz + (side ? 0 : sin(g) * r); e.wt = S.tick + 90 + Math.floor(next(S.rng) * 150); } tx = e.wx - e.x; tz = e.wz - e.z; v = a.speed * 0.6; if (len(tx, tz) < 0.4) tx = tz = 0; }
    if (side) tz = 0; const d = len(tx, tz); if (d > 0) { tx /= d; tz /= d; }
    if (d > 0 && !k.float && !a.brave && e.g && !P.footing(e, k, tx, tz)) tx = tz = 0;
    if (d > 0 && e.wall && e.g && a.hop) { e.vy = a.hop; e.g = 0; }
    if (d > 0 && !k.float) for (const o of S.ents) if (o !== e && !o.gone && K(o).ai && K(o).team === k.team) { const sx = e.x - o.x, sz = e.z - o.z, q = len(sx, sz); if (q < 0.9 && q > 0.001) { tx += sx / q * 0.6; tz += side ? 0 : sz / q * 0.6; } }
    e.vx = toward(e.vx, tx * v, 0.5); e.vz = toward(e.vz, tz * v, 0.5);
    if (k.float) { const y = see && a.mode === 'chase' ? see.y + 0.6 : e.hy; e.vy = clamp((y - e.y) * 3, -3, 3); }
    if (tx || tz) e.yaw = turn(e.yaw + clamp(turn(atan2(tx, tz) - e.yaw), -0.15, 0.15)); P.move(e, k);
  }
}

// What rules and conditions can see and do. Rules get this as `w`.
export function api(def, S, L, events, ev) {
  const K = e => def.kinds[e.kind], is = (e, n) => K(e).name === n || e.nm === n;
  const w = {
    get tick() { return S.tick; }, get time() { return S.tick / 60; }, get levelTime() { return (S.tick - S.t0) / 60; }, get level() { return S.level; }, get over() { return S.over; }, vars: S.vars,
    get things() { return S.ents; }, kind: K,
    players: () => S.players.map(p => ent(S, p.id)).filter(Boolean),
    count: n => { let c = 0; for (const e of S.ents) if (!e.gone && is(e, n)) c++; return c; },
    all: n => S.ents.filter(e => !e.gone && is(e, n)), find: n => S.ents.find(e => !e.gone && is(e, n)) || null,
    near: (e, r, n) => S.ents.filter(o => o !== e && !o.gone && !o.dead && (!n || is(o, n)) && len(o.x - e.x, o.z - e.z) <= r),
    rand: (a = 1, b) => { const r = next(S.rng); return b === undefined ? r * a : a + r * (b - a); }, pick: l => l[Math.floor(next(S.rng) * l.length)],
    ground: (x, z) => L.ground.at(x, z),
    spawn: (n, x, y, z, more) => { if (S.ents.length > 600) return null; const e = add(def, S, n, x, y, z, more); ev('spawn', e); return e; },
    remove: e => { if (e && e.slot === undefined) e.gone = 1; }, after: (s, name, data) => { S.timers.push({ at: S.tick + Math.max(1, T(s)), name, data: data ?? null }); },
    say: (text, e) => ev('say', e || null, { text: String(text).slice(0, 200), slot: -1 }), sound: (name, e) => ev('sound', e || null, { name }), burst: (e, color) => ev('burst', e, { color }),
    win: () => { if (!S.over) { S.over = { won: true, tick: S.tick }; events.push({ t: 'win' }); } }, lose: () => { if (!S.over) { S.over = { won: false, tick: S.tick }; events.push({ t: 'lose' }); } },
    goto: id => { if (!def.levels[id]) throw new Error(`there is no level called "${id}"`); S.goto = id; },
    is: src => { const x = def.exprs[src]; return x ? !!evaluate(x.ast, get, call) : false; },
  };
  const get = n => n in S.vars ? S.vars[n] : n === 'time' ? S.tick / 60 : n === 'tick' ? S.tick : n === 'players' ? S.players.length : n === 'deaths' ? S.deaths : n === 'level' ? S.level : n === 'alive' ? S.players.reduce((c, p) => c + (ent(S, p.id)?.dead ? 0 : 1), 0) : 0;
  const call = (n, a) => n === 'count' ? w.count(a[0]) : n === 'done' ? (S.done[a[0]] ? 1 : 0) : n === 'min' ? Math.min(...a) : n === 'max' ? Math.max(...a) : 0;
  w._get = get; w._call = call; return w;
}

// ---- copies and fingerprints
export function clone(S) { return deep(S); }
function deep(o) { if (o === null || typeof o !== 'object') return o; if (Array.isArray(o)) { const r = new Array(o.length); for (let i = 0; i < o.length; i++) r[i] = deep(o[i]); return r; } const r = {}; for (const k in o) { const v = o[k]; r[k] = v !== null && typeof v === 'object' ? deep(v) : v; } return r; }
const F = new Float64Array(1), U = new Uint32Array(F.buffer);
export function hash(S) {   // 8 hex letters; reads every number's exact bits
  let h = 0x811c9dc5; const mix = n => { h = Math.imul(h ^ n, 0x01000193); h ^= h >>> 15; };
  const walk = v => {
    if (typeof v === 'number') { F[0] = v + 0; mix(U[0]); mix(U[1]); } else if (typeof v === 'string') { for (let i = 0; i < v.length; i++) mix(v.charCodeAt(i)); mix(0xff01); }
    else if (v === null) mix(0xff02); else if (v === undefined) mix(0); else if (typeof v === 'boolean') mix(v ? 0xff03 : 0xff04);
    else if (Array.isArray(v)) { mix(0xff05); for (const x of v) walk(x); } else { for (const k in v) { if (v[k] === undefined) continue; walk(k); walk(v[k]); } mix(0xff06); }
  };
  walk(S); return (h >>> 0).toString(16).padStart(8, '0');
}

// A running game keeps its state when its files change: new things appear, removed ones go, everything else stays where it is.
export function carry(oldDef, def, S) {
  if (!def.levels[S.level]) { enter(def, S, def.order[0], []); return S; }
  const was = new Map((oldDef.levels[S.level]?.things || []).map(t => [t.key, t])), now = new Map(def.levels[S.level].things.map(t => [t.key, t]));
  S.ents = S.ents.filter(e => e.slot !== undefined || (e.key ? now.has(e.key) : !!def.kinds[e.kind]));
  for (const e of S.ents) { if (e.slot !== undefined) { e.kind = def.playerKind; continue; } const a = was.get(e.key), b = now.get(e.key); if (!b) continue; e.kind = b.kind; const k = def.kinds[b.kind]; if (a && (a.x !== b.x || a.y !== b.y || a.z !== b.z || a.yaw !== b.yaw)) { e.x = b.x; e.y = b.y; e.z = b.z; e.yaw = b.yaw; } if (e.hx !== undefined || k.mover || k.ai || k.float) { e.hx = b.x; e.hy = b.y; e.hz = b.z; } if (k.mover && e.mt === undefined) e.mt = 0; if (k.hp && !e.hp) e.hp = k.hp; }
  for (const [key, t] of now) if (!was.has(key)) add(def, S, t.kind, t.x, t.y, t.z, { yaw: t.yaw, key: t.key, nm: t.name });
  for (const v in def.vars) if (!(v in S.vars)) S.vars[v] = def.vars[v];
  return S;
}
