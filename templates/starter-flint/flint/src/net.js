// Playing together. Everyone runs the whole game; only button presses travel. The room decides which presses count for which
// tick, so nobody can drift apart: your own moves show at once, friends' moves are guessed for a moment and quietly corrected.
import { step, clone, hash, REST } from './sim.js';
import { define } from './define.js';

// A game on this device only (one or two players).
export function solo(def, S, { names = ['Player 1'], onTick } = {}) {
  let sys = names.map((n, i) => ({ join: i, name: n })), prev = null;
  return { kind: 'solo', def, get S() { return S; }, get prev() { return prev; }, slots: names.map((_, i) => i), ping: 0,
    system(e) { (sys ||= []).push(e); }, tick(list) { prev = spots(S); const inp = {}; list.forEach((v, i) => { inp[i] = v; }); const s = sys; sys = null; const ev = step(this.def, S, inp, s); onTick?.(inp, s, S); return ev; }, swap(d, s) { this.def = d; S = s; }, close() {} };
}
export const spots = S => { const m = new Map(); for (const e of S.ents) m.set(e.id, { x: e.x, y: e.y, z: e.z, yaw: e.yaw }); return m; };

// A room reached over a WebSocket (serve.mjs keeps it). Messages are small JSON lists; see room.js for the other end.
export function join(url, def, { name, onReady, onInfo, onLost, onDef, onNews, load, make = u => new WebSocket(u), now = () => performance.now() } = {}) {
  const ws = make(url), N = { kind: 'room', def, S: null, prev: null, slots: [], ping: 80, lead: 4, resims: 0, resyncs: 0 };
  let sure = null, sureInputs = {}, mine = new Map(), guess = new Map(), pendingSys = new Map(), local = 0, serverAt = 0, serverTick = 0, last = [...REST], queue = [], shown = new Set(), open = true, jitter = 10, beats = 0, frames = 0;
  const send = m => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
  ws.onopen = () => send(['hi', String(name || '').slice(0, 20)]); ws.onclose = () => { if (open) onLost?.(); }; ws.onerror = () => {};
  // A new version of the game brings its rule files along. Reading them takes a moment, so later messages wait their turn.
  const inbox = []; let busy = false;
  ws.onmessage = m => { let d; try { d = JSON.parse(m.data); } catch { return; } inbox.push(d); if (!busy) drain(); };
  function drain() { while (inbox.length && !busy) { const d = inbox.shift(), pack = d[0] === 'def' ? d[1] : d[0] === 'you' ? d[5] : null; if (pack && load) { busy = true; load(pack).then(nd => { if (nd) { N.def = nd; onDef?.(nd, pack); } }, () => {}).then(() => { busy = false; handle(d, true); drain(); }); } else handle(d, false); } }
  const handle = (d, loaded) => { const pack = d[0] === 'def' ? d[1] : d[0] === 'you' ? d[5] : null; if (pack && !loaded) use(pack); H[d[0]]?.(...d.slice(1)); };
  const at = () => serverTick + (now() - serverAt) * 0.06;
  const H = {
    you(slot, tick, S, inputs) { N.slots = slot < 0 ? [] : [slot]; sure = S; sureInputs = inputs || {}; serverTick = tick; serverAt = now(); local = S.tick; N.S = clone(S); N.prev = null; mine.clear(); guess.clear(); queue = []; onReady?.(slot); },
    // the room's word on what counted: ticks from..to, the changes inside, and joins/leaves
    f(from, to, changes, system) {
      if (!sure || from !== sure.tick + 1) { if (sure && from > sure.tick + 1) send(['sync']); return; }
      const est = at(); if (to > est || est - to > 30) { serverTick = to; serverAt = now(); } else { serverTick = est + (to - est) * 0.1; serverAt = now(); }
      let wrong = false, i = 0; for (let t = from; t <= to; t++) { while (i < changes.length && changes[i][0] <= t) { const [, s, ...v] = changes[i++]; sureInputs[s] = v; } const sys = system?.filter(x => x[0] === t).map(x => x[1]); const g = guess.get(t); if (g !== undefined && (g !== key(sureInputs) || sys?.length)) wrong = true; if (g === undefined && t <= local) wrong = true; const ev = step(N.def, sure, sureInputs, sys?.length ? sys : null); fresh(ev, sure.tick); guess.delete(t); mine.delete(t); }
      if (to % 60 < to - from + 1) send(['h', sure.tick, hash(sure)]);
      if (wrong || local < sure.tick) { N.resims++; const target = Math.max(local, sure.tick); N.S = clone(sure); guess.clear(); local = sure.tick; while (local < target) ahead(mine.get(local + 1) || last, true); }
    },
    p(t0) { const d = now() - t0; jitter += (Math.abs(d - N.ping) - jitter) * 0.15; N.ping += (d - N.ping) * (beats < 4 ? 0.6 : 0.15); }, def(pack, S, tick, note, held) { H.you(N.slots[0] ?? -1, tick, S, held); if (note) onNews?.(note); }, info(d) { onInfo?.(d); }, bye(why) { open = false; onLost?.(why); ws.close(); }, news(t) { onNews?.(t); },
  };
  function use(pack) { const { def: d } = define(pack.files, N.def.rules); N.def = d; onDef?.(d, pack); }
  const key = o => Object.keys(o).sort().map(k => `${k}:${o[k].join()}`).join('|');
  function fresh(ev, tick) { for (const e of ev) { const k = `${e.t}:${e.id || e.slot || e.goal || ''}`, was = shown.has(`${k}@${tick}`) || shown.has(`${k}@${tick - 1}`) || shown.has(`${k}@${tick + 1}`); if (was) continue; shown.add(`${k}@${tick}`); queue.push(e); } if (shown.size > 3000) shown = new Set([...shown].slice(-1200)); }
  function ahead(mineNow, quiet) { local++; const inp = { ...sureInputs }; if (N.slots.length) inp[N.slots[0]] = mineNow; guess.set(local, key(inp)); const ev = step(N.def, N.S, inp, null); if (!quiet) fresh(ev.filter(e => e.t !== 'broken'), N.S.tick); }
  let lastSent = '';
  N.tick = list => {   // called 60 times a second
    if (!sure) return []; if (frames++ % (beats < 6 ? 12 : 60) === 0) { beats++; send(['p', now()]); } N.lead = Math.max(3, Math.min(34, Math.ceil((N.ping + jitter * 1.5) * 0.06) + 2)); const want = Math.round(at() + N.lead); N.prev = spots(N.S); let n = local < want - 20 ? want - local : local < want - 1 ? 2 : local > want + 2 ? 0 : 1; if (local - sure.tick > 90) n = 0;
    const v = list[0] || REST; last = v; for (let i = 0; i < n; i++) { mine.set(local + 1, v); if (N.slots.length) { const s = v.join(); if (s !== lastSent || (local + 1) % 12 === 0) { send(['i', local + 1, v]); lastSent = s; } } ahead(v, false); }
    const q = queue; queue = []; return q;
  };
  N.send = send; N.system = e => send(['sys', e]); N.close = () => { open = false; ws.close(); }; N.sure = () => sure; return N;
}
