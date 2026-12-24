// Plays a few seconds from a short script and says what happened. For trying one jump or one fight without playing it all.
//   [{ "move": [1, 0], "press": ["jump"], "for": 0.5 }, { "to": [4, -3], "for": 3 }, { "wait": 1 }]
import { create, step, clone, ent, BTN, REST } from '../src/sim.js';
import { recorder } from '../src/replay.js';
export function drive(def, steps, { seed = 1, level, at, from, vars, players = 1 } = {}) {
  const S = from ? clone(from) : create(def, { seed, level: level || def.order[0] }), log = [], sys = Array.from({ length: players }, (_, i) => ({ join: i, name: `Player ${i + 1}` })), rec = recorder(seed, { level, players: sys.map(s => ({ slot: s.join, name: s.name })) });
  const round = v => +v.toFixed(2), go = q => { const first = S.tick === 0 && !from, s = first ? sys : null; for (const e of step(def, S, { 0: q }, s)) if (!['spawn', 'land', 'fizz', 'fade', 'swing'].includes(e.t)) { const o = { at: round(S.tick / 60), what: e.t }; for (const k of ['goal', 'say', 'text', 'kind', 'name', 'error', 'level', 'on']) if (e[k] !== undefined && e[k] !== '') o[k] = e[k]; if (e.x || e.z) o.where = [e.x, e.y, e.z].map(round); log.push(o); } rec.push({ 0: q }, s, S); };
  go(REST); const me = () => ent(S, S.players[0]?.id); if (vars) Object.assign(S.vars, vars); if (at && me()) { const e = me(); e.x = at[0]; e.z = at[at.length - 1]; e.y = at.length === 3 ? at[1] : def.levels[S.level].ground.at(at[0], at[1]); }
  let top = -1e9; const list = Array.isArray(steps) ? steps : [];
  for (const [i, s] of list.entries()) {
    let b = 0; for (const p of [].concat(s.press || [])) { if (!BTN[p]) throw new Error(`Step ${i + 1}: there is no button "${p}". Use ${Object.keys(BTN).join(', ')}.`); b |= BTN[p]; }
    const n = Math.min(3600, Math.round((s.wait ?? s.for ?? (s.to ? 5 : 0.25)) * 60)); if (!Number.isFinite(n)) throw new Error(`Step ${i + 1}: "for" has to be a number of seconds.`);
    for (let t = 0; t < n && S.tick < 36000; t++) { const e = me(); let m = s.move || [0, 0]; if (s.to && e) { const dx = s.to[0] - e.x, dz = s.to[s.to.length - 1] - e.z, d = Math.hypot(dx, dz); if (d < 0.25) break; m = [dx / d, dz / d]; } go([Math.round((m[0] || 0) * 127), Math.round((m[1] || 0) * 127), b, 0]); if (me()) top = Math.max(top, me().y); }
  }
  const e = me(); return { S, replay: rec.data, report: { seconds: round(S.tick / 60), level: S.level, player: e ? { at: [e.x, e.y, e.z].map(round), highest: round(top), hp: e.hp, ...(e.dead ? { down: true } : {}) } : null, vars: { ...S.vars }, done: Object.keys(S.done), over: S.over, happened: log.slice(-40) } };
}
