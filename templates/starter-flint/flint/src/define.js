// Turns a game's files (plain JSON + rule modules) into one frozen definition the simulation runs on, and says what is wrong
// with them in plain words. Same code in Node and in the page.
import { parse } from './expr.js';
import { noise, hash2, sin, cos, TAU } from './math.js';

export const VIEWS = ['third', 'side', 'top'];
export const BODIES = ['actor', 'crate', 'solid', 'ghost'];
// Every component a prefab can have: [type, what it does]. The checker, the guide and the tools all read this one table.
export const PARTS = {
  look: ['look', 'What it looks like: a model name ("hero"), or { model, color, scale, glow }, or { parts: [...] }.'],
  size: ['vec3', 'Collision box [width, height, depth] in metres. The position is the middle of its bottom.'],
  body: ['body', '"actor" walks and falls, "crate" falls and can be pushed, "solid" blocks, "ghost" touches but never blocks (default).'],
  team: ['string', 'Things on different teams can hurt each other. Players are "players".'],
  hp: ['number', 'Health.'],
  float: ['bool', 'Not pulled down (an actor that flies).'],
  player: ['object', 'Player tuning: speed, accel, jump, airJumps, dash, attack {damage, range, every}, shoot {prefab, speed, every}, lives.'],
  ai: ['object', 'mode "patrol" | "chase" | "wander" | "turret" | "still"; speed, range, path [[dx,dz]...], brave, strike {range, windup, damage, every}, shoot {prefab, speed, every}.'],
  pickup: ['object', 'Taken on touch: { add: { gems: 1 }, heal: 1 }.'],
  hurt: ['object', 'Hurts other teams on touch: { damage, knock }.'],
  shot: ['object', 'A flying hit: { damage, knock }. Goes out when it hits something.'],
  mover: ['object', 'Slides to an offset and back: { to: [x,y,z], time, pause, when, phase }. With `when` it is a door or a lift.'],
  plate: ['object', 'A floor button: { set: "gate" } is 1 while something stands on it. { stay: true } keeps it down.'],
  switch: ['object', 'Press Use beside it: { set: "lamp" } flips between 0 and 1. { once: true } only goes on.'],
  goal: ['object', 'Reaching it counts: { set: "home" }. { when } makes it wait.'],
  checkpoint: ['bool', 'Players come back here.'],
  bounce: ['number', 'Throws actors up at this speed.'],
  teleport: ['string', 'Sends actors to the thing with this name.'],
  spawner: ['object', '{ prefab, every, max, radius, when }.'],
  life: ['number', 'Disappears after this many seconds.'],
  drop: ['string', 'Prefab left behind when it dies.'],
  score: ['object', 'Added when it dies: { kills: 1 }.'],
  say: ['strings', 'Lines it says when a player presses Use beside it (or walks up, with near: true).'],
  near: ['bool', '`say` without pressing Use.'],
  light: ['object', '{ color, range } a light it carries.'],
  data: ['object', 'Anything your rules need; read it as w.kind(e).data.'],
};
const LEVEL_KEYS = ['ground', 'solids', 'things', 'scenery', 'spawn', 'look', 'next', 'floor', 'about'];
const GAME_KEYS = ['name', 'gist', 'view', 'players', 'look', 'levels', 'prefabs', 'rules', 'vars', 'show', 'goals', 'win', 'lose', 'gravity', 'limit', 'by', 'about', 'flint'];
export const BUILTINS = ['time', 'tick', 'players', 'alive', 'deaths', 'level'];
export const CALLS = ['count', 'done', 'min', 'max'];

const freeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const k in o) freeze(o[k]); } return o; };
const isV = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);

// files: { 'game.json': object, 'levels/one.json': object, ... }, rules: [{ file, rule }]
export function define(files, rules = []) {
  const problems = [], bad = (where, msg, fix) => problems.push({ level: 'error', where, msg, ...(fix ? { fix } : {}) });
  const warn = (where, msg, fix) => problems.push({ level: 'warn', where, msg, ...(fix ? { fix } : {}) });
  const g = files['game.json'] || {};
  if (!files['game.json']) bad('game.json', 'is missing');
  for (const k in g) if (!GAME_KEYS.includes(k)) warn('game.json', `"${k}" is not something the engine reads`, `Known keys: ${GAME_KEYS.join(', ')}`);
  const view = g.view || 'third'; if (!VIEWS.includes(view)) bad('game.json', `view "${view}" does not exist`, `Use one of ${VIEWS.join(', ')}`);
  const vars = { ...(g.vars || {}) };
  const kinds = {}, exprs = {};
  const ex = (where, src) => { if (src === undefined) return; if (typeof src !== 'string') return bad(where, 'a condition has to be text, like "gems >= 3"'); try { exprs[src] ||= parse(src); } catch (e) { bad(where, e.message); } };

  // ---- prefabs
  for (const f of g.prefabs || []) {
    const set = files[f]; if (!set) { bad('game.json', `prefabs lists ${f}, which is not there`); continue; }
    for (const [name, p] of Object.entries(set)) {
      if (kinds[name]) bad(f, `"${name}" is also defined in another prefab file`);
      kinds[name] = kindOf(name, p, `${f} › ${name}`);
    }
  }
  function kindOf(name, p, where) {
    if (!p || typeof p !== 'object') { bad(where, 'has to be an object'); p = {}; }
    for (const [k, v] of Object.entries(p)) {
      const d = PARTS[k]; if (!d) { warn(where, `"${k}" is not something the engine reads`, near(k, Object.keys(PARTS))); continue; }
      const t = d[0], ok = t === 'number' ? Number.isFinite(v) : t === 'string' ? typeof v === 'string' : t === 'bool' ? typeof v === 'boolean' : t === 'vec3' ? isV(v, 3) && v.every(n => n > 0)
        : t === 'body' ? BODIES.includes(v) : t === 'look' ? typeof v === 'string' || (v && typeof v === 'object') : t === 'strings' ? typeof v === 'string' || Array.isArray(v) : v && typeof v === 'object' && !Array.isArray(v);
      if (!ok) bad(where, `"${k}" is ${JSON.stringify(v)?.slice(0, 40)}, but it should be: ${d[1]}`);
    }
    const k = { name, size: [0.6, 0.6, 0.6], body: 'ghost', ...p };
    if (!isV(k.size, 3)) k.size = [0.6, 0.6, 0.6];
    if (k.player) { k.team ??= 'players'; if (!p.body) k.body = 'actor'; k.player = { speed: 6, accel: 60, jump: 10.5, airJumps: 0, dash: 0, ...k.player }; }
    if (k.ai) { if (!p.body) k.body = 'actor'; k.team ??= 'foes'; k.ai = { mode: 'patrol', speed: 2.5, range: 9, ...k.ai }; }
    if (k.mover && !p.body) k.body = 'solid';
    if (typeof k.say === 'string') k.say = [k.say];
    ex(where, k.mover?.when); ex(where, k.goal?.when); ex(where, k.spawner?.when);
    return k;
  }
  const mustKind = (where, n) => { if (n !== undefined && !kinds[n]) bad(where, `there is no prefab called "${n}"`, near(n, Object.keys(kinds))); };
  for (const [n, k] of Object.entries(kinds)) {
    mustKind(n, k.drop); mustKind(n, k.spawner?.prefab); mustKind(n, k.player?.shoot?.prefab); mustKind(n, k.ai?.shoot?.prefab);
  }
  const playerKind = g.players?.prefab || Object.keys(kinds).find(k => kinds[k].player);
  if (!playerKind) bad('prefabs', 'nobody can play: no prefab has a "player" part', 'Add "hero": { "look": "hero", "size": [0.7, 1.6, 0.7], "hp": 3, "player": {} }');
  else mustKind('game.json › players', playerKind);

  // ---- levels
  const levels = {}, order = [];
  for (const f of g.levels || []) {
    const id = f.replace(/^.*\//, '').replace(/\.json$/, ''), L = files[f];
    if (!L) { bad('game.json', `levels lists ${f}, which is not there`); continue; }
    for (const k in L) if (!LEVEL_KEYS.includes(k)) warn(f, `"${k}" is not something the engine reads`, near(k, LEVEL_KEYS));
    levels[id] = levelOf(id, f, L); order.push(id);
  }
  if (!order.length) bad('game.json', 'has no levels', 'Add "levels": ["levels/one.json"]');

  function levelOf(id, f, L) {
    const ground = makeGround(L.ground, f);
    const solids = [], scenery = [], things = [];
    (L.solids || []).forEach((s, i) => {
      const w = `${f} › solids[${i}]`, b = s.box || s.ramp;
      if (!isV(b, 6) || b[3] <= 0 || b[4] <= 0 || b[5] <= 0) return bad(w, 'needs "box": [x, y, z, width, height, depth] (y is its bottom)');
      if (s.ramp && !['+x', '-x', '+z', '-z'].includes(s.up)) bad(w, 'a ramp needs "up": "+x", "-x", "+z" or "-z" (the way it climbs)');
      solids.push({ x0: b[0] - b[3] / 2, x1: b[0] + b[3] / 2, y0: b[1], y1: b[1] + b[4], z0: b[2] - b[5] / 2, z1: b[2] + b[5] / 2, up: s.ramp ? s.up || '+x' : null, kill: !!s.kill, color: s.color || null, look: s.look || null, i });
    });
    (L.scenery || []).forEach((s, i) => {
      const w = `${f} › scenery[${i}]`;
      if (typeof s.model !== 'string') return bad(w, 'needs a "model", like "tree"');
      const put = (x, y, z, scale, yaw) => {
        scenery.push({ model: s.model, x, y, z, scale, yaw, color: s.color || null });
        if (s.solid) { const r = s.solid === true ? 0.35 : s.solid; solids.push({ x0: x - r * scale, x1: x + r * scale, y0: y, y1: y + 3 * scale, z0: z - r * scale, z1: z + r * scale, up: null, hidden: true, i: -1 }); }
      };
      if (s.at) { const [x, y, z] = s.at.length === 2 ? [s.at[0], ground.at(s.at[0], s.at[1]), s.at[1]] : s.at; put(x, y, z, s.scale || 1, (s.turn || 0) * TAU / 360); }
      else if (s.scatter) {
        const [cx, cz, r, inner = 0] = s.scatter, n = Math.min(s.count || 20, 600), sd = s.seed ?? i + 1;
        for (let k = 0, made = 0; k < n * 8 && made < n; k++) {
          const a = hash2(k, sd, 1) * TAU, d = Math.sqrt(inner * inner + (r * r - inner * inner) * hash2(k, sd, 2)), x = cx + cos(a) * d, z = cz + sin(a) * d;
          if (solids.some(b => !b.hidden && x > b.x0 - 0.6 && x < b.x1 + 0.6 && z > b.z0 - 0.6 && z < b.z1 + 0.6)) continue;
          const y = ground.at(x, z); if (y < -500 || (ground.water !== null && y < ground.water + 0.1)) continue;
          put(x, y, z, (s.scale || 1) * (0.7 + hash2(k, sd, 3) * 0.7), hash2(k, sd, 4) * TAU); made++;
        }
      } else bad(w, 'needs "at": [x, z] or [x, y, z], or "scatter": [x, z, radius, innerRadius]');
    });
    const names = new Set(), seen = {};
    (L.things || []).forEach((t, i) => {
      const w = `${f} › things[${i}]`, { is, at, turn, name, ...over } = t;
      if (!is) return bad(w, 'needs "is": the prefab name');
      if (!kinds[is]) return mustKind(w, is);
      if (!Array.isArray(at) || !(isV(at, 3) || isV(at, 2))) return bad(w, 'needs "at": [x, y, z], or [x, z] to stand on the ground');
      if (name) { if (names.has(name)) bad(w, `another thing is already called "${name}"`); names.add(name); }
      let kind = is;
      if (Object.keys(over).length) { kind = `${is}@${id}#${i}`; const base = kinds[is], merged = {}; for (const k in over) merged[k] = plain(base[k]) && plain(over[k]) ? { ...base[k], ...over[k] } : over[k]; const { name: _n, ...b } = base; kinds[kind] = { ...kindOf(is, { ...b, ...merged }, w), name: is }; }
      const [x, y, z] = at.length === 2 ? [at[0], ground.at(at[0], at[1]), at[1]] : at;
      things.push({ kind, x, y, z, yaw: (turn || 0) * TAU / 360, name: name || null, key: name || `${is}:${at.join(',')}:${seen[is + at] = (seen[is + at] || 0) + 1}`, i });
    });
    for (const t of things) { const k = kinds[t.kind]; if (k.teleport && !names.has(k.teleport)) bad(`${f} › things[${t.i}]`, `teleports to "${k.teleport}", but no thing in this level has that name`); }
    let spawn = (L.spawn || [[0, 0]]).map(p => p.length === 2 ? [p[0], ground.at(p[0], p[1]), p[1]] : p).filter(p => isV(p, 3));
    if (!L.spawn) warn(f, 'has no "spawn", so players start at 0, 0'); if (!spawn.length) spawn = [[0, 0, 0]];
    if (L.next && !(g.levels || []).some(x => x === L.next || x.endsWith(`/${L.next}.json`))) bad(f, `next is "${L.next}", which is not in game.json › levels`);
    return { id, file: f, ground, solids, scenery, things, spawn, look: { ...(g.look || {}), ...(L.look || {}) }, next: L.next ? L.next.replace(/^.*\//, '').replace(/\.json$/, '') : null, floor: L.floor ?? -20, grid: gridOf(solids) };
  }

  for (const k of Object.values(kinds)) {   // anything a thing can set is a var, starting at 0
    for (const c of ['plate', 'switch', 'goal']) if (k[c]?.set && !(k[c].set in vars)) vars[k[c].set] = 0;
    for (const v of [...Object.keys(k.pickup?.add || {}), ...Object.keys(k.score || {})]) if (!(v in vars)) vars[v] = 0;
  }

  // ---- goals, win, lose
  const goals = (g.goals || []).map((o, i) => {
    const w = `game.json › goals[${i}]`; if (!o.when) bad(w, 'needs "when"'); ex(w, o.when);
    if (!o.say) warn(w, 'has no "say", so players will not see it');
    if (o.at && !kinds[o.at] && !Object.values(levels).some(L => L.things.some(t => t.name === o.at))) bad(w, `at is "${o.at}", which is neither a prefab nor a named thing`, near(o.at, Object.keys(kinds)));
    return { id: o.id || `goal${i + 1}`, say: o.say || '', when: o.when || 'false', at: o.at || null, level: o.level || null };
  });
  ex('game.json › win', g.win); ex('game.json › lose', g.lose);
  if (!g.win && !goals.length) warn('game.json', 'nothing says when the game is won', 'Add "win": "gems >= 5" or some goals');
  for (const r of rules) for (const v of Object.keys(r.rule?.vars || {})) if (!(v in vars)) vars[v] = r.rule.vars[v];
  for (const [src, { names, calls }] of Object.entries(exprs)) {
    for (const n of names) if (!(n in vars) && !BUILTINS.includes(n)) bad('conditions', `"${src}" asks about "${n}", but nothing sets it`, near(n, [...Object.keys(vars), ...BUILTINS]));
    for (const [n, args] of calls) { if (!CALLS.includes(n)) bad('conditions', `"${src}" calls ${n}(), which does not exist`, `Known: ${CALLS.join(', ')}`); if (n === 'count') mustKind(`"${src}"`, args[0]?.[1]); }
  }
  const def = { name: said(g.name) || 'Untitled', gist: said(g.gist), by: g.by || '', view, vars, show: g.show || Object.keys(vars).filter(v => Object.values(kinds).some(k => k.pickup?.add?.[v])),
    playerKind, maxPlayers: Math.max(1, Math.min(16, g.players?.max || 4)), respawn: g.players?.respawn ?? 1.5, friendly: !!g.players?.friendlyFire,
    kinds, levels, order, goals, win: g.win || (goals.length ? null : 'false'), lose: g.lose || null, limit: g.limit || 0, gravity: g.gravity ?? 28, look: g.look || {}, rules, exprs };
  for (const k of ['kinds', 'goals', 'look', 'vars']) freeze(def[k]);
  return { def, problems, ok: !problems.some(p => p.level === 'error') };
}
// Templates that were filled in for a web page write & as &amp;. The screen shows text as it is, so turn those back.
const said = v => String(v || '').replace(/&(amp|lt|gt|quot|#92);/g, (_, n) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#92': '\\' })[n]);
const plain = v => v && typeof v === 'object' && !Array.isArray(v);

// "Did you mean" for the checker.
export function near(word, list) {
  word = String(word); let best = null, bd = 4;
  for (const c of list) { if (c.includes('@')) continue; const d = dist(word.toLowerCase(), c.toLowerCase()); if (d < bd) { bd = d; best = c; } }
  return best ? `Did you mean "${best}"?` : undefined;
}
function dist(a, b) { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; } return p[b.length]; }

// ---- ground: { kind: 'flat'|'hills'|'none', size, height, scale, seed, water, flat: [[x, z, radius, y]] }
function makeGround(g, f) {
  g = { kind: 'flat', size: 80, y: 0, ...(g || {}) };
  const half = g.size / 2, pads = g.flat || [], none = g.kind === 'none', hills = g.kind === 'hills', h = g.height || 3, sc = g.scale || 18, sd = g.seed || 1;
  const exact = (x, z) => {
    if (none || x < -half || x > half || z < -half || z > half) return -1000;
    let y = g.y;
    if (hills) y += (noise(x / sc, z / sc, sd) * 0.7 + noise(x / sc * 2.1, z / sc * 2.1, sd + 7) * 0.3 - 0.5) * 2 * h;
    for (const [px, pz, r, py] of pads) { const d = Math.sqrt((x - px) * (x - px) + (z - pz) * (z - pz)); if (d < r * 1.6) { const t = d <= r ? 0 : (d - r) / (r * 0.6); y = (py ?? g.y) + (y - (py ?? g.y)) * t * t * (3 - 2 * t); } }
    return y;
  };
  // Heights are sampled once a metre and read between; the picture uses the same samples, so feet meet what you see.
  let at = exact;
  if (!none && (hills || pads.length)) {
    const n = Math.ceil(half), W = 2 * n + 1, H = new Float64Array(W * W);
    for (let i = 0; i < W; i++) for (let j = 0; j < W; j++) H[i * W + j] = exact(Math.max(-half, Math.min(half, i - n)), Math.max(-half, Math.min(half, j - n)));
    at = (x, z) => {
      if (x < -half || x > half || z < -half || z > half) return -1000;
      let i = Math.floor(x) + n, j = Math.floor(z) + n; if (i >= W - 1) i = W - 2; if (j >= W - 1) j = W - 2;
      const u = x + n - i, v = z + n - j, a = H[i * W + j], b = H[(i + 1) * W + j], c = H[i * W + j + 1], d = H[(i + 1) * W + j + 1];
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
  }
  return { at, none, hills, half, size: g.size, water: g.water ?? null, color: g.color || null, grass: g.grass ?? 1, open: !!g.open };
}
const C = 4;
function gridOf(solids) {
  const m = new Map();
  solids.forEach((s, i) => { for (let a = Math.floor(s.x0 / C); a <= Math.floor(s.x1 / C); a++) for (let b = Math.floor(s.z0 / C); b <= Math.floor(s.z1 / C); b++) { const k = a * 4096 + b; let l = m.get(k); if (!l) m.set(k, l = []); l.push(i); } });
  return m;
}
export function staticsNear(L, x0, x1, z0, z1, out) {
  out.length = 0;
  const a0 = Math.floor(x0 / C), a1 = Math.floor(x1 / C), b0 = Math.floor(z0 / C), b1 = Math.floor(z1 / C);
  for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) { const l = L.grid.get(a * 4096 + b); if (l) for (const i of l) { const s = L.solids[i]; if (a0 === a1 && b0 === b1 || !out.includes(s)) out.push(s); } }
  return out;
}
