// Starts a game in a page. Three ways in, one engine: a folder (index.html beside game.json), one self-contained file (the
// game is inside the page), or a room (serve.mjs keeps the clock and friends join by link).
import { define } from './define.js'; import { create, carry, clone, hash, REST } from './sim.js'; import { SAFE_LINE } from './math.js';
import { renderer } from './gl.js'; import { controls } from './input.js'; import { hud, icon } from './hud.js'; import { solo, join, spots } from './net.js'; import { recorder } from './replay.js'; import * as sound from './sound.js';

const meta = n => document.querySelector(`meta[name="flint-${n}"]`)?.content;
async function ruleFrom(src) { const m = await import(`data:text/javascript;charset=utf-8,${encodeURIComponent(SAFE_LINE + src)}`); return m.default; }
export async function fetchGame(base = '.') {
  const get = async f => { const r = await fetch(`${base}/${f}`, { cache: 'no-store' }); if (!r.ok) throw new Error(`${f} is missing (${r.status})`); return r; }, g = await (await get('game.json')).json(), files = { 'game.json': g }, src = {};
  await Promise.all([...(g.prefabs || []), ...(g.levels || [])].map(async f => { files[f] = await (await get(f)).json(); })); await Promise.all((g.rules || []).map(async f => { src[f] = await (await get(f)).text(); })); return { files, src };
}
// A built page has its rules inside it already (pack.rules); otherwise each rule file is read from its text.
const rulesOf = async (files, src, ready) => ready ? Object.entries(ready).map(([file, rule]) => ({ file, rule })) : Promise.all((files['game.json'].rules || []).filter(f => src[f] !== undefined).map(async f => { try { return { file: f, rule: await ruleFrom(src[f]) }; } catch (e) { return { file: f, rule: {}, broken: e.message }; } }));

export async function boot({ canvas = document.querySelector('canvas'), game, auto = false } = {}) {
  if (!canvas) { canvas = document.createElement('canvas'); document.body.prepend(canvas); } canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none'; document.body.style.cssText += ';margin:0;background:#241d31;overflow:hidden;overscroll-behavior:none'; canvas.tabIndex = 0;
  const pack = game || globalThis.__flintGame || await fetchGame(); let src = pack.src || {}, D = define(pack.files, await rulesOf(pack.files, src, pack.rules)); if (!D.ok) throw new Error(D.problems.filter(p => p.level === 'error').map(p => `${p.where}: ${p.msg}`).join('\n')); let def = D.def, files = pack.files;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, phone = matchMedia('(pointer:coarse)').matches, R = renderer(canvas, { quality: phone ? 0.55 : 1 }), ui = hud(def), ctl = controls(canvas, def); document.title = def.name; if (phone) ui.root.classList.add('touch'); ui.touch(ctl);
  let game1 = solo(def, create(def, { seed: 1 }), { names: [] }), state = 'title', rec = null, paused = false, dpr = Math.min(devicePixelRatio || 1, phone ? 1.75 : 2), slow = 0, build = null, orbit = 0; const focus = { x: 0, y: 0, z: 0, set: false }, roomUrl = meta('room'), key = new URLSearchParams(location.hash.slice(1)).get('key');
  const size = () => { const w = Math.max(1, Math.round(innerWidth * dpr)), h = Math.max(1, Math.round(innerHeight * dpr)); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } }; size(); addEventListener('resize', size);
  const bs = icon('sound', 'Sound on or off'); bs.onclick = () => { sound.mute(!sound.muted()); bs.set(sound.muted() ? 'quiet' : 'sound'); }; const bp = icon('pause', 'Pause'); bp.onclick = () => pause(true); ui.right.append(bs, bp);
  function pause(on) { if (state !== 'play' || game1.S.over || build?.on) return; if (game1.kind === 'solo') { paused = on; sound.rest(on); } ui.pause(on, () => pause(false), game1.kind === 'solo' ? () => { pause(false); begin({ two: ctl.two }); } : null); }
  addEventListener('keydown', e => { if (e.code === 'Escape' && state === 'play') pause(ui.card.hidden); if (e.code === 'KeyM' && !/INPUT|TEXTAREA/.test(e.target.tagName)) bs.click(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && game1.kind === 'solo' && state === 'play') pause(true); });

  function begin({ two, name } = {}) {
    sound.wake(); sound.music(def.look.music); focus.set = false; ctl.look.yaw = 0; canvas.focus({ preventScroll: true });
    if (roomUrl) { const u = new URL(roomUrl, location.href.split('#')[0]); u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'; connect(u.href, name); return; }
    ctl.two = !!two; const seed = 1 + Math.floor(Math.random() * 1e9), names = two ? ['Player 1', 'Player 2'] : ['Player 1']; rec = recorder(seed, { players: names.map((n, i) => ({ slot: i, name: n })) }); game1 = solo(def, create(def, { seed }), { names, onTick: (i, s, S) => rec.push(structuredClone(i), s, S) }); state = 'play';
  }
  let tries = 0; function connect(url, name) {
    const N = join(url, def, { name, load: async p => { const d = define(p.files, await rulesOf(p.files, p.src || {})); return d.def; }, onReady: s => { tries = 0; game1 = N; state = 'play'; if (s < 0) ui.news('The game is full, so you are watching'); }, onNews: t => ui.news(t), onDef: (d, p) => { def = d; files = p.files; src = p.src || src; ui.set(d); R.reset(); },
      onLost: why => { if (why) return ui.news(why, 10); ui.news(tries ? 'Still trying to reach the game' : 'Lost the connection. Trying again', 4); if (tries++ < 40) setTimeout(() => connect(url, name), Math.min(8000, 800 * tries)); } });
  }
  function hear(events) {
    const S = game1.S, slot = game1.slots[0] ?? -1, me = S.players.find(p => p.slot === slot)?.id;
    for (const e of events) {
      const d = e.x !== undefined && e.id ? Math.hypot(e.x - focus.x, e.z - focus.z) : 0, k = e.id && S.ents.find(x => x.id === e.id), h = k ? def.kinds[k.kind].size[1] : 0.8;
      if (e.t === 'sound') sound.play(e.name, d); else if (e.t !== 'spawn') sound.play(e.t, d);
      if (e.t === 'pickup') R.burst(e.x, e.y + 0.5, e.z, '#ffd27a', 14, 3, 2.4); else if (e.t === 'land') R.burst(e.x, e.y + 0.05, e.z, '#8d8266', 5, 1.8, 0.8, 0.4, 0.07); else if (e.t === 'hurt') { R.burst(e.x, e.y + h * 0.6, e.z, e.player ? '#e0574f' : '#ffe6a0', 10, 5, 2, 0.4); if (e.id === me && !calm) R.shake(0.7); } else if (e.t === 'die') R.burst(e.x, e.y + 0.6, e.z, '#8f7bc9', 24, 5, 3, 0.8, 0.12); else if (e.t === 'fizz') R.burst(e.x, e.y, e.z, '#ffc46b', 6, 2.4, 0.6, 0.3); else if (e.t === 'dash') R.burst(e.x, e.y + 0.6, e.z, '#f6f0e4', 8, 1.6, 0.5, 0.35); else if (['bounce', 'teleport', 'checkpoint'].includes(e.t)) R.burst(e.x, e.y + 0.4, e.z, '#9fe0d0', 14, 3, 3); else if (e.t === 'goal') R.burst(e.x, e.y + 1.4, e.z, '#ffb347', 60, 6, 6, 1.2, 0.13); else if (e.t === 'burst') R.burst(e.x, e.y + h * 0.6, e.z, e.color || '#ffd27a', 26, 5, 3, 0.8);
      if (e.t === 'say') { if (e.id) ui.say(e.id, e.text); else ui.news(e.text, 4.2); } if (e.t === 'done' && e.say) ui.news(`Done: ${e.say}`); if (e.t === 'join' && S.players.length > 1) ui.news(`${e.name} joined`); if (e.t === 'leave') ui.news(`${e.name} left`); if (e.t === 'broken') { ui.error(`${e.file} stopped working: ${e.error}`); tell({ tc: 'error', msg: e.error, src: e.file, line: 0 }); }
      if (e.t === 'level') focus.set = false; if (e.t === 'restart') ui.card.hidden = true; if (e.t === 'win' || e.t === 'lose') { const S2 = game1.S; if (rec) rec.data.end = hash(S2); setTimeout(() => { if (game1.S.over) ui.end(game1.S, () => { if (game1.kind === 'solo') begin({ two: ctl.two }); else game1.system({ restart: 1 }); }); }, 1100); }
    }
  }
  const tell = m => { if (parent !== window) try { parent.postMessage(m, '*'); } catch {} };
  // ---- the loop: the simulation at 60 a second, the picture as often as the screen asks
  let last = performance.now(), acc = 0, t = 0, steps = 0, frames = 0, fps = 60, out = null;
  function draw(a) {
    const S = game1.S, ids = game1.slots.map(s => S.players.find(p => p.slot === s)?.id).filter(Boolean), who = ids.length ? ids : S.players.slice(0, 1).map(p => p.id), ps = who.map(id => { const e = S.ents.find(x => x.id === id), p = game1.prev?.get(id); return e && (p && Math.abs(p.x - e.x) + Math.abs(p.z - e.z) < 3 ? { x: p.x + (e.x - p.x) * a, y: p.y + (e.y - p.y) * a, z: p.z + (e.z - p.z) * a } : e); }).filter(Boolean), sp = def.levels[S.level].spawn[0];
    const c = ps.length ? ps.reduce((q, p) => ({ x: q.x + p.x / ps.length, y: q.y + p.y / ps.length, z: q.z + p.z / ps.length }), { x: 0, y: 0, z: 0 }) : { x: sp[0], y: sp[1], z: sp[2] }; if (!focus.set) { Object.assign(focus, c, { set: true }); } const k = def.view === 'third' ? 0.35 : 0.14; focus.x += (c.x - focus.x) * k; focus.z += (c.z - focus.z) * k; focus.y += (c.y - focus.y) * 0.12;
    const spread = ps.length > 1 ? Math.max(1, Math.hypot(ps[0].x - ps[1].x, ps[0].z - ps[1].z) / 9) : 1, yaw = state === 'title' && !calm ? Math.sin(orbit * 0.12) * 0.5 : ctl.look.yaw; out = R.frame(def, S, game1.prev, a, t, build?.on ? build.view(focus) : { focus, yaw, pitch: ctl.look.pitch, zoom: ctl.look.zoom * spread, still: calm }); ui.update(S, game1.slots[0] ?? -1, out.places, out.screen, ctl.two); ui.thumb(ctl.stick); build?.paint?.(out);
  }
  function loop(now) {
    requestAnimationFrame(loop); if (hold) return; const dt = Math.min(0.1, (now - last) / 1000); last = now; frames++; fps += (1 / Math.max(dt, 0.001) - fps) * 0.05; orbit += dt; if (paused) return; t += dt; acc += dt; let n = 0;
    while (acc >= 1 / 60 && n++ < 6) { acc -= 1 / 60; if (state === 'play') { const list = build?.on ? ctl.read().map(() => REST) : ctl.read(); hear(game1.tick(list)); steps++; footsteps(); } else hear(game1.tick([]).filter(e => e.t === 'broken')); } if (n >= 6) acc = 0;
    size(); draw(Math.min(1, acc * 60)); if (dt > 0.024 && frames > 60) { if (++slow > 40 && dpr > 0.75) { dpr = Math.max(0.75, dpr * 0.8); slow = 0; } } else slow = Math.max(0, slow - 0.5); if (ctl.sees.touch && !ui.root.classList.contains('touch')) ui.root.classList.add('touch');
  }
  let stride = 0; function footsteps() { const S = game1.S, e = S.ents.find(x => x.id === S.players.find(p => p.slot === game1.slots[0])?.id); if (e && e.g && !e.dead) { stride += Math.hypot(e.vx, e.vz) / 60; if (stride > 1.7) { stride = 0; sound.play('step'); } } }
  let hold = false; const toURL = canvas.toDataURL.bind(canvas); canvas.toDataURL = (...a) => { draw(1); return toURL(...a); };   // TribeCode takes pictures of the preview this way
  // for tests and helpers: window.flint
  const api = globalThis.flint = { get S() { return game1.S; }, get def() { return def; }, get state() { return state; }, get fps() { return Math.round(fps); }, get steps() { return steps; }, get net() { return game1; }, get replay() { return rec?.data; }, get out() { return out; }, begin, ui, ctl, R, focus, sound, hash: () => hash(game1.S), get files() { return files; }, get src() { return src; }, tell,
    hold(v = true) { hold = v; last = performance.now(); }, run(n, input = REST) { for (let i = 0; i < n; i++) { hear(game1.tick([input])); t += 1 / 60; steps++; } draw(1); }, draw: () => draw(1),
    async change(nf, ns, note) { src = { ...src, ...ns }; const d = define(nf, await rulesOf(nf, src)); if (!d.ok) { ui.error(d.problems.filter(p => p.level === 'error').map(p => `${p.where}: ${p.msg}`).join(' · ')); return d; } ui.error(''); files = nf; if (game1.kind === 'solo') { const S = carry(def, d.def, clone(game1.S)); def = d.def; game1.swap(def, S); ui.set(def); R.reset(); rec = null; } if (note) ui.news(note); return d; } };
  if (roomUrl) {
    const pin = icon('pin', 'Leave a note here'); pin.onclick = () => { if (state !== 'play' || !ui.card.hidden) return; const e = game1.S.ents.find(x => x.id === game1.S.players.find(p => p.slot === game1.slots[0])?.id), at = e && [e.x, e.y, e.z], name = game1.S.players.find(p => p.slot === game1.slots[0])?.name; ctl.typing = true;
      ui.note(async note => { let r; try { r = await (await fetch('api/pin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ note, name, at }) })).json(); } catch { r = { error: 'The note could not be sent.' }; } ui.news(r.ok ? 'Thank you. The note is saved.' : r.error); }, () => { ctl.typing = false; canvas.focus({ preventScroll: true }); }); }; ui.right.append(pin);
  }
  if (key && meta('room')) { const { builder } = await import('./build.js'); build = builder(api, canvas, key); const b = icon('build', 'Change the game (B)'); b.onclick = () => build.toggle(); ui.right.append(b); }
  ui.start({ onPlay: begin, room: !!roomUrl }); if (auto || new URLSearchParams(location.search).has('play')) { ui.card.hidden = true; begin({ name: new URLSearchParams(location.search).get('name') || '' }); } tell({ tc: 'flint', name: def.name }); requestAnimationFrame(loop); return api;
}
boot().catch(e => { console.error(e); const d = document.createElement('pre'); d.style.cssText = 'position:fixed;inset:0;margin:0;padding:24px;white-space:pre-wrap;background:#241d31;color:#f6f0e4;font:14px/1.5 ui-monospace,Consolas,monospace'; d.textContent = `This game could not start.\n\n${e.message}`; document.body.append(d); });
