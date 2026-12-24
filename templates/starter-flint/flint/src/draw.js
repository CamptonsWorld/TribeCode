// Turns the state into a list of coloured shapes. The page's renderer and the one that runs without a screen both draw this
// same list, so a picture made for an AI shows what a player sees.
import { sin, cos, atan2, TAU, hash2, clamp, turn } from './math.js';
import { rgb, mix } from './look.js';

export function matrix(px, py, pz, ry, rx, rz, sx, sy, sz) {   // Y then X then Z turn, rows of a 3x4
  const cy = Math.cos(ry), sy2 = Math.sin(ry), cx = Math.cos(rx), sx2 = Math.sin(rx), cz = Math.cos(rz), sz2 = Math.sin(rz);
  return [(cy * cz + sy2 * sx2 * sz2) * sx, (-cy * sz2 + sy2 * sx2 * cz) * sy, sy2 * cx * sz, px, cx * sz2 * sx, cx * cz * sy, -sx2 * sz, py, (-sy2 * cz + cy * sx2 * sz2) * sx, (sy2 * sz2 + cy * sx2 * cz) * sy, cy * cx * sz, pz];
}
export function mul(a, b) { const r = new Array(12); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) r[i * 4 + j] = a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j] + (j === 3 ? a[i * 4 + 3] : 0); return r; }
// a part: [mesh, [x,y,z], [w,h,d], colour, { r: [x,y,z] turn, glow, ink, sway }]
const P = (m, at, size, c, o) => [m, at, size, c, o || {}];
const dark = (c, t = 0.35) => mix(rgb(c), [0.12, 0.09, 0.2], t), pale = (c, t = 0.3) => mix(rgb(c), [1, 0.96, 0.86], t);

// q: { t seconds, run 0..1, phase, air, vy, swing 0..1, hurt, dash, lit, size, seed, yaw }
export const MODELS = {
  hero(q, L) {
    const c = L.color || '#c8553d', a = L.accent || '#f2c14e', skin = L.skin || '#e8b48c', s = Math.sin(q.phase) * q.run, s2 = Math.cos(q.phase * 2) * q.run, sw = q.swing > 0 ? Math.sin(q.swing * 3.1) : 0, b = 0.03 * Math.sin(q.t * 2.2) * (1 - q.run), up = q.air ? 0.5 : 0, bob = Math.abs(s2) * 0.04 + b, lean = q.run * 0.14 + (q.dash ? 0.5 : 0);
    const out = [P('limb', [-0.13, 0.3 + (q.air ? 0.1 : Math.max(0, -s) * 0.12), 0.02 + s * 0.2], [0.34, 0.62, 0.34], dark(c, 0.55), { r: [-s * 0.8 - up, 0, 0] }), P('limb', [0.13, 0.3 + (q.air ? 0 : Math.max(0, s) * 0.12), 0.02 - s * 0.2], [0.34, 0.62, 0.34], dark(c, 0.55), { r: [s * 0.8 + up * 0.6, 0, 0] }),
      P('bell', [0, 0.78 + bob, 0], [0.72, 0.86, 0.6], c, { r: [lean, sw * 0.6, 0] }), P('cyl', [0, 0.72 + bob, 0.01], [0.6, 0.09, 0.52], a, { r: [lean, 0, 0] }),
      P('limb', [-0.3, 0.86 + bob, 0.02 - s * 0.16], [0.26, 0.52, 0.26], dark(c, 0.15), { r: [s * 0.9 - up * 1.4, 0, -0.35 - up] }), P('limb', [0.3, 0.88 + bob, 0.05 + s * 0.16 + sw * 0.3], [0.26, 0.52, 0.26], dark(c, 0.15), { r: [-s * 0.9 - sw * 1.9 - up, 0, 0.35 + up] }),
      P('ball', [0, 1.3 + bob, 0.03 + lean * 0.3], [0.44, 0.44, 0.42], skin), P('ball', [-0.085, 1.31 + bob, 0.235 + lean * 0.3], [0.055, 0.085, 0.04], '#2a2238', { ink: 0 }), P('ball', [0.085, 1.31 + bob, 0.235 + lean * 0.3], [0.055, 0.085, 0.04], '#2a2238', { ink: 0 }),
      P('blob', [0, 1.13 + bob, 0.02 + lean * 0.2], [0.5, 0.17, 0.48], a), P('limb', [0.06 + s * 0.05, 1.08 + bob, -0.3 - q.run * 0.12], [0.16, 0.5 + q.run * 0.2, 0.1], a, { r: [0.5 + q.run * 0.8 + 0.1 * Math.sin(q.t * 6), 0, 0.1] })];
    if (L.hat === 'wide') out.push(P('cyl', [0, 1.46 + bob, 0.02], [0.82, 0.05, 0.82], a), P('bell', [0, 1.6 + bob, 0.02], [0.46, 0.32, 0.46], a)); else if (L.hat === 'hood') out.push(P('drop', [0, 1.42 + bob, -0.06], [0.76, 0.62, 0.8], c, { r: [-0.35, 0, 0] })); else out.push(P('blob', [0, 1.45 + bob, -0.05], [0.5, 0.3, 0.5], L.hair || '#4a3142'), P('drop', [0.03, 1.6 + bob, -0.1], [0.24, 0.3, 0.2], L.hair || '#4a3142', { r: [-0.6, 0, 0.2] }));
    if (sw > 0.02) out.push(P('gem', [0.12, 0.98, 0.75], [0.16, 0.95, 0.5], a, { r: [1.5, 0, 1.4 - q.swing * 2.8], glow: 0.7, ink: 0 }), P('cyl', [0.0, 0.95, 0.35], [2.2 * sw, 0.02, 2.2 * sw], pale(a, 0.5), { glow: 0.8, ink: 0 }));
    return out;
  },
  shade(q, L) {
    const c = L.color || '#4b3f72', b = Math.sin(q.t * 3 + q.seed) * 0.05, w = q.wind || 0;
    return [P('bell', [0, 0.55 + b, 0], [0.95 + w * 0.2, 1.1 - w * 0.2, 0.9], c, { r: [q.run * 0.25 - w * 0.3, 0, 0] }), P('blob', [0, 0.98 + b - w * 0.12, 0.04], [0.68, 0.62, 0.62], dark(c, 0.25)), P('gem', [-0.13, 1.02 + b - w * 0.12, 0.33], [0.13, 0.17, 0.08], w ? '#ff5a3c' : '#ffe08a', { glow: 1, ink: 0 }), P('gem', [0.13, 1.02 + b - w * 0.12, 0.33], [0.13, 0.17, 0.08], w ? '#ff5a3c' : '#ffe08a', { glow: 1, ink: 0 }),
      P('limb', [-0.44, 0.62 + b + w * 0.4, 0.16], [0.2, 0.5, 0.2], dark(c, 0.2), { r: [-0.7 - w * 1.6 - q.swing * 1.5, 0, -0.3] }), P('limb', [0.44, 0.62 + b + w * 0.4, 0.16], [0.2, 0.5, 0.2], dark(c, 0.2), { r: [-0.7 - w * 1.6 - q.swing * 1.5, 0, 0.3] }), P('drop', [0, 1.32 + b, -0.12], [0.34, 0.4, 0.3], dark(c, 0.25), { r: [-0.7, 0, 0] })];
  },
  moth(q, L) { const c = L.color || '#b56576', f = Math.sin(q.t * 22 + q.seed) * 0.8; return [P('limb', [0, 0.3, 0], [0.3, 0.5, 0.3], dark(c), { r: [1.3, 0, 0] }), P('ball', [0, 0.38, 0.24], [0.24, 0.24, 0.22], c), P('drop', [-0.34, 0.38, 0], [0.62, 0.6, 0.1], pale(c), { r: [1.4, 0, 1.2 + f], glow: 0.15 }), P('drop', [0.34, 0.38, 0], [0.62, 0.6, 0.1], pale(c), { r: [1.4, 0, -1.2 - f], glow: 0.15 }), P('ball', [-0.07, 0.42, 0.34], [0.07, 0.07, 0.05], '#ffe08a', { glow: 1, ink: 0 }), P('ball', [0.07, 0.42, 0.34], [0.07, 0.07, 0.05], '#ffe08a', { glow: 1, ink: 0 })]; },
  ember(q, L) { const y = 0.45 + Math.sin(q.t * 2 + q.seed) * 0.08, f = 1 + Math.sin(q.t * 9 + q.seed) * 0.06; return [P('drop', [0, y, 0], [0.62 * f, 0.8, 0.62 * f], L.color || '#ff8a3c', { glow: 0.75, r: [0, q.t, 0] }), P('drop', [0, y - 0.05, 0], [0.36, 0.5 * f, 0.36], '#ffe6a0', { glow: 1, ink: 0 })]; },
  spark(q, L) { return [P('ball', [0, q.size[1] / 2, 0], [0.3, 0.3, 0.3], L.color || '#ffc46b', { glow: 1, ink: 0 }), P('drop', [0, q.size[1] / 2, -0.28], [0.26, 0.7, 0.26], L.color || '#ffc46b', { glow: 0.8, ink: 0, r: [-1.57, 0, 0] })]; },
  coin(q, L) { return [P('cyl', [0, 0.4 + Math.sin(q.t * 2 + q.seed) * 0.06, 0], [0.52, 0.09, 0.52], L.color || '#e2b04a', { r: [1.57, 0, 0], y: q.t * 2.4, glow: 0.2 })]; },
  gem(q, L) { return [P('gem', [0, 0.45 + Math.sin(q.t * 2 + q.seed) * 0.06, 0], [0.7, 0.8, 0.7], L.color || '#59b8c4', { r: [0, q.t * 1.4, 0], glow: 0.3 })]; },
  key(q, L) { const c = L.color || '#e2b04a', y = 0.5 + Math.sin(q.t * 2) * 0.06; return [P('cyl', [0, y + 0.22, 0], [0.34, 0.1, 0.34], c, { r: [1.57, 0, 0], y: q.t * 1.5, glow: 0.2 }), P('box', [0, y - 0.12, 0], [0.09, 0.46, 0.09], c, { r: [0, q.t * 1.5, 0], glow: 0.2 }), P('box', [0.0, y - 0.3, 0], [0.26, 0.08, 0.08], c, { r: [0, q.t * 1.5, 0], glow: 0.2 })]; },
  heart(q, L) { const y = 0.38 + Math.sin(q.t * 3) * 0.05, c = L.color || '#e0574f'; return [P('ball', [-0.12, y + 0.08, 0], [0.34, 0.34, 0.26], c, { glow: 0.25 }), P('ball', [0.12, y + 0.08, 0], [0.34, 0.34, 0.26], c, { glow: 0.25 }), P('cone', [0, y - 0.13, 0], [0.5, 0.36, 0.26], c, { r: [3.1416, 0, 0], glow: 0.25 })]; },
  crate(q, L) { const [w, h, d] = q.size, c = L.color || '#c98f4e', e = dark(c, 0.3); return [P('box', [0, h / 2, 0], [w * 0.94, h * 0.94, d * 0.94], c), ...[-1, 1].flatMap(s => [P('box', [s * w * 0.44, h / 2, 0], [w * 0.13, h, d], e), P('box', [0, h / 2 + s * h * 0.44, 0], [w * 0.98, h * 0.13, d * 0.98], e)])]; },
  slab(q, L) { const [w, h, d] = q.size, c = L.color || 'plank'; return [P('box', [0, h / 2, 0], [w, h, d], c), P('box', [0, h / 2, 0], [w * 1.04, h * 0.35, d * 1.04], dark(c, 0.35)), P('gem', [0, -0.1, 0], [Math.min(w, d) * 0.5, 0.7, Math.min(w, d) * 0.5], '#ffc46b', { glow: 0.6, ink: 0 })]; },
  gate(q, L) { const [w, h, d] = q.size, c = L.color || 'purple', o = [P('box', [0, h / 2, 0], [w, h, d * 0.6], c), P('box', [0, h - 0.12, 0], [w, 0.24, d], dark(c)), P('box', [0, 0.14, 0], [w, 0.28, d], dark(c))]; for (let i = 0; i < 4; i++) o.push(P('box', [-w / 2 + w * (i + 0.5) / 4, h / 2, 0], [0.12, h, d], dark(c, 0.2))); return o; },
  plate(q, L) { const [w, h, d] = q.size, y = q.lit ? 0.02 : 0.1; return [P('box', [0, 0.03, 0], [w * 1.12, 0.08, d * 1.12], 'darkstone'), P('box', [0, y, 0], [w * 0.9, 0.14, d * 0.9], q.lit ? '#ffcf6b' : L.color || '#d8a657', { glow: q.lit ? 0.7 : 0.08 })]; },
  lever(q, L) { const a = q.lit ? 0.7 : -0.7; return [P('box', [0, 0.16, 0], [0.6, 0.32, 0.5], 'darkstone'), P('limb', [Math.sin(a) * 0.3, 0.55, 0], [0.18, 0.8, 0.18], 'wood', { r: [0, 0, -a] }), P('ball', [Math.sin(a) * 0.55, 0.9, 0], [0.28, 0.28, 0.28], q.lit ? '#ffcf6b' : L.color || '#c8553d', { glow: q.lit ? 0.9 : 0.1 })]; },
  spring(q, L) { const c = L.color || '#59b8a4'; return [P('cyl', [0, 0.1, 0], [q.size[0], 0.2, q.size[2]], 'darkstone'), P('cyl', [0, 0.26 + Math.sin(q.t * 4) * 0.03, 0], [q.size[0] * 0.8, 0.14, q.size[2] * 0.8], c, { glow: 0.3 })]; },
  lantern(q, L) { const c = L.color || '#ffc46b', on = q.lit === undefined || q.lit || !q.check; return [P('cyl', [0, 0.08, 0], [0.5, 0.16, 0.5], 'darkstone'), P('cyl', [0, 0.85, 0], [0.12, 1.5, 0.12], 'wood'), P('box', [0, 1.75, 0], [0.38, 0.44, 0.38], c, { glow: on ? 1 : 0.15 }), P('cone', [0, 2.1, 0], [0.62, 0.3, 0.62], 'darkstone'), P('box', [0, 1.5, 0], [0.46, 0.07, 0.46], 'darkstone')]; },
  beacon(q, L) { const f = 1 + Math.sin(q.t * 7) * 0.05, on = !q.goal || q.lit; return [P('cyl', [0, 0.3, 0], [1.9, 0.6, 1.9], 'stone'), P('cyl', [0, 0.95, 0], [1.1, 0.8, 1.1], 'darkstone'), P('bell', [0, 1.55, 0], [1.7, 0.6, 1.7], 'iron', { r: [3.1416, 0, 0] }), ...(on ? [P('drop', [0, 2.35, 0], [1.35 * f, 1.5, 1.35 * f], L.color || '#ff8a3c', { glow: 0.85, r: [0, q.t * 2, 0] }), P('drop', [0, 2.2, 0], [0.8, 1 * f, 0.8], '#ffe6a0', { glow: 1, ink: 0 })] : [P('rock', [0, 1.85, 0], [0.9, 0.4, 0.9], '#3a2f3a')])]; },
  exit(q, L) { const c = L.color || '#ffe2a0', [w, h] = q.size, g = 0.55 + Math.sin(q.t * 2) * 0.12; return [P('box', [-w / 2, h / 2, 0], [0.3, h, 0.4], 'stone'), P('box', [w / 2, h / 2, 0], [0.3, h, 0.4], 'stone'), P('box', [0, h, 0], [w + 0.5, 0.34, 0.5], 'stone'), P('box', [0, h / 2 - 0.05, 0], [w - 0.2, h - 0.2, 0.05], c, { glow: g, ink: 0 })]; },
  chest(q, L) { const c = L.color || 'wood'; return [P('box', [0, 0.25, 0], [0.9, 0.5, 0.6], c), P('box', [0, 0.58, q.lit ? -0.25 : 0], [0.94, 0.22, 0.64], dark(c), { r: [q.lit ? -1.1 : 0, 0, 0] }), P('box', [0, 0.46, 0.32], [0.16, 0.2, 0.06], 'gold', { glow: 0.2 })]; },
  sign(q, L) { return [P('box', [0, 0.45, 0], [0.12, 0.9, 0.12], 'wood'), P('box', [0, 0.95, 0.04], [0.95, 0.5, 0.1], L.color || 'plank'), P('box', [0, 1.02, 0.1], [0.66, 0.05, 0.02], '#4a3142', { ink: 0 }), P('box', [-0.08, 0.9, 0.1], [0.5, 0.05, 0.02], '#4a3142', { ink: 0 })]; },
  flag(q, L) { const w = Math.sin(q.t * 4); return [P('cyl', [0, 1.2, 0], [0.09, 2.4, 0.09], 'wood'), P('box', [0.42, 2.05, w * 0.05], [0.8, 0.46, 0.05], q.lit || !q.check ? L.color || '#c8553d' : '#8d8796', { r: [0, w * 0.25, 0] })]; },
  barrel(q, L) { const c = L.color || 'wood'; return [P('cyl', [0, 0.45, 0], [0.7, 0.9, 0.7], c), P('cyl', [0, 0.24, 0], [0.76, 0.08, 0.76], 'iron'), P('cyl', [0, 0.68, 0], [0.76, 0.08, 0.76], 'iron')]; },
  tree(q, L) { const c = rgb(L.color || '#7b9a4e'), h = q.seed; return [P('cyl', [0, 1.1, 0], [0.34, 2.3, 0.34], '#7a5340'), P('blob', [0, 2.9, 0], [2.7, 2.1, 2.6], c, { sway: 1 }), P('blob', [0.85, 2.5, 0.35], [1.7, 1.4, 1.6], mix(c, [0.2, 0.3, 0.3], 0.22), { sway: 1, r: [0, h, 0] }), P('blob', [-0.75, 2.6, -0.4], [1.8, 1.5, 1.8], mix(c, [0.2, 0.3, 0.3], 0.14), { sway: 1, r: [0, h * 2, 0] }), P('blob', [0.1, 3.75, 0.1], [1.6, 1.2, 1.5], mix(c, [1, 0.95, 0.6], 0.2), { sway: 1.3, r: [0, h * 3, 0] })]; },
  pine(q, L) { const c = rgb(L.color || '#4f7a5c'); return [P('cyl', [0, 0.6, 0], [0.3, 1.3, 0.3], '#6d4b3e'), ...[0, 1, 2, 3].map(i => P('tuft', [0, 1.5 + i * 0.85, 0], [2.3 - i * 0.48, 1.5, 2.3 - i * 0.48], mix(c, [1, 0.95, 0.6], i * 0.06), { sway: 0.4 + i * 0.3, r: [0, i * 0.7 + q.seed, 0] }))]; },
  bush(q, L) { const c = rgb(L.color || '#7f9a50'); return [P('blob', [0, 0.35, 0], [1.2, 0.85, 1.1], c, { sway: 0.5 }), P('blob', [0.5, 0.26, 0.2], [0.75, 0.6, 0.7], mix(c, [0.2, 0.3, 0.3], 0.2), { sway: 0.5, r: [0, q.seed, 0] })]; },
  rock(q, L) { const c = L.color || 'stone'; return [P('rock', [0, 0.3, 0], [1.3, 0.95, 1.1], c, { r: [0, q.seed, 0] }), P('rock', [0.7, 0.14, 0.3], [0.6, 0.45, 0.55], dark(c, 0.15), { r: [0, q.seed * 2, 0] })]; },
  crystal(q, L) { const c = L.color || '#7fc7d9'; return [P('gem', [0, 0.8, 0], [0.9, 1.9, 0.9], c, { glow: 0.35, r: [0.1, q.seed, 0.1] }), P('gem', [0.42, 0.45, 0.1], [0.55, 1.1, 0.55], c, { glow: 0.3, r: [0, 0, -0.5] }), P('gem', [-0.38, 0.4, -0.15], [0.5, 1, 0.5], c, { glow: 0.3, r: [0.2, 0, 0.55] })]; },
  mushroom(q, L) { const c = L.color || '#c8604f'; return [P('cyl', [0, 0.3, 0], [0.24, 0.6, 0.24], '#efe3cc'), P('bell', [0, 0.72, 0], [0.95, 0.5, 0.95], c, { sway: 0.2 }), P('ball', [0.2, 0.78, 0.2], [0.14, 0.1, 0.14], '#f6ead2', { ink: 0, glow: 0.15 }), P('ball', [-0.2, 0.8, 0.08], [0.12, 0.1, 0.12], '#f6ead2', { ink: 0, glow: 0.15 })]; },
  flowers(q, L) { const C = ['#f2c14e', '#e58a72', '#f4efe4', '#b79ad1'], c = L.color || C[Math.floor(q.seed * 10) % 4], o = []; for (let i = 0; i < 4; i++) { const a = q.seed + i * 1.7, r = 0.12 + i * 0.13; o.push(P('ball', [Math.cos(a) * r, 0.24 + (i % 2) * 0.09, Math.sin(a) * r], [0.13, 0.09, 0.13], c, { ink: 0, sway: 0.4, glow: 0.12 }), P('box', [Math.cos(a) * r, 0.11, Math.sin(a) * r], [0.025, 0.24, 0.025], '#5f8f57', { ink: 0, sway: 0.2 })); } return o; },
  pillar(q, L) { const c = L.color || 'stone'; return [P('box', [0, 0.18, 0], [1.1, 0.36, 1.1], dark(c, 0.15)), P('cyl', [0, 1.6, 0], [0.74, 2.6, 0.74], c), P('box', [0, 3, 0], [1.05, 0.3, 1.05], dark(c, 0.15))]; },
  fence(q, L) { const c = L.color || 'plank'; return [P('box', [-0.9, 0.5, 0], [0.16, 1, 0.16], c), P('box', [0.9, 0.5, 0], [0.16, 1, 0.16], c), P('box', [0, 0.72, 0], [2, 0.12, 0.08], c), P('box', [0, 0.36, 0], [2, 0.12, 0.08], c)]; },
  cactus(q, L) { const c = L.color || '#6f9a63'; return [P('limb', [0, 0.95, 0], [0.9, 1.9, 0.9], c), P('limb', [0.48, 1.1, 0], [0.45, 0.9, 0.45], c), P('limb', [-0.46, 0.85, 0], [0.4, 0.8, 0.4], c)]; },
  box(q, L) { const [w, h, d] = q.size; return [P('box', [0, h / 2, 0], [w, h, d], L.color || 'stone', { glow: L.glow || 0 })]; },
  ball(q, L) { const [w, h, d] = q.size; return [P('ball', [0, h / 2, 0], [w, h, d], L.color || 'stone', { glow: L.glow || 0 })]; },
};
export const MODEL_NAMES = Object.keys(MODELS);

function emit(out, base, parts, o = {}) {
  for (const [m, at, size, c, x] of parts) { const r = x.r || [0, 0, 0]; let M = matrix(at[0], at[1], at[2], x.y !== undefined ? x.y : r[1], r[0], r[2], size[0], size[1], size[2]); M = mul(base, M);
    let col = rgb(c), glow = x.glow || 0; if (o.flash) { col = mix(col, [1, 0.95, 0.85], o.flash); glow = Math.max(glow, o.flash * 0.6); } if (o.tint) col = mix(col, o.tint, 0.55);
    out.push({ m, M, c: col, glow, ink: x.ink ?? 1, sway: x.sway || 0, seed: o.seed || 0 }); }
}
// parts written in a prefab: { "shape": "box", "at": [x,y,z], "size": [w,h,d], "turn": [x,y,z] degrees, "color", "glow", "spin", "bob", "swing" }
function custom(L, q) {
  return L.parts.map(p => { const r = (p.turn || [0, 0, 0]).map(d => d * TAU / 360), at = [...(p.at || [0, 0.5, 0])]; if (p.spin) r[1] += q.t * p.spin; if (p.bob) at[1] += Math.sin(q.t * 2.4 + q.seed) * p.bob; if (p.swing) r[0] += Math.sin(q.phase) * q.run * p.swing; return P(p.shape || 'box', at, p.size || [0.5, 0.5, 0.5], p.color || L.color || 'stone', { r, glow: p.glow || 0, ink: p.ink ?? 1, sway: p.sway || 0 }); });
}
export function partsOf(look, q) { const L = typeof look === 'string' ? { model: look } : look || {}; if (L.parts) return custom(L, q); const f = MODELS[L.model || 'box'] || MODELS.box; return f(q, L); }

export function drawLevel(L) {
  const out = [];
  for (const s of L.solids) {
    if (s.hidden) continue; const w = s.x1 - s.x0, h = s.y1 - s.y0, d = s.z1 - s.z0, x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2, c = s.color || (s.kill ? 'lava' : 'stone'), glow = s.kill ? 0.7 : 0;
    if (s.up) { const yaw = { '+x': 0, '-z': Math.PI / 2, '-x': Math.PI, '+z': -Math.PI / 2 }[s.up], side = s.up[1] === 'z'; out.push({ m: 'wedge', M: matrix(x, s.y0 + h / 2, z, yaw, 0, 0, side ? d : w, h, side ? w : d), c: rgb(c), glow, ink: 1, sway: 0, seed: 0 }); continue; }
    if (s.look) { emit(out, matrix(x, s.y0, z, 0, 0, 0, 1, 1, 1), partsOf(s.look, still([w, h, d], s.i))); continue; }
    const lip = h > 0.7 && w > 1.4 && d > 1.4 && !s.kill, tall = lip ? h - 0.08 : h; out.push({ m: 'box', M: matrix(x, s.y0 + tall / 2, z, 0, 0, 0, w, tall, d), c: rgb(c), glow, ink: 1, sway: 0, seed: s.i });
    if (lip) out.push({ m: 'box', M: matrix(x, s.y1 - 0.11, z, 0, 0, 0, w + 0.14, 0.22, d + 0.14), c: mix(rgb(c), [1, 0.98, 0.9], 0.14), glow, ink: 1, sway: 0, seed: s.i });   // a lip, so an edge reads as an edge
  }
  L.scenery.forEach((s, i) => { const seed = hash2(i, 3, 9) * 6.28; emit(out, matrix(s.x, s.y - 0.05, s.z, s.yaw, 0, 0, s.scale, s.scale, s.scale), partsOf({ model: s.model, color: s.color }, still([1, 1, 1], seed)), { seed }); });
  return out;
}
const still = (size, seed) => ({ t: 0, run: 0, phase: 0, air: false, vy: 0, swing: 0, size, seed, lit: 0 });
export const TINTS = [null, [0.27, 0.5, 0.72], [0.38, 0.62, 0.4], [0.62, 0.42, 0.75], [0.9, 0.65, 0.25], [0.3, 0.7, 0.72], [0.85, 0.45, 0.6], [0.5, 0.5, 0.55]];

// S now, and the same things one tick earlier (prev: Map id -> {x,y,z,yaw}) blended by `a` for smooth motion
export function drawThings(def, S, prev, a, t) {
  const out = [], lights = [], places = new Map();
  for (const e of S.ents) {
    const k = def.kinds[e.kind], p = prev && prev.get(e.id); let x = e.x, y = e.y, z = e.z, yaw = e.yaw;
    if (p && Math.abs(p.x - x) + Math.abs(p.z - z) + Math.abs(p.y - y) < 3) { x = p.x + (x - p.x) * a; y = p.y + (y - p.y) * a; z = p.z + (z - p.z) * a; yaw = p.yaw + turn(yaw - p.yaw) * a; }
    if (e.dead) { if (e.dead > 1e6) continue; }
    places.set(e.id, { x, y, z, h: k.size[1], yaw }); const v = Math.sqrt(e.vx * e.vx + e.vz * e.vz), top = k.player?.speed || k.ai?.speed || 5;
    const q = { t, seed: e.id * 1.7, run: clamp(v / top, 0, 1), phase: t * (k.player ? 13 : 9) + e.id, air: !e.g && k.body === 'actor' && !k.float, vy: e.vy, swing: e.sa && S.tick - e.sa < 14 ? 1 - (S.tick - e.sa) / 14 : 0, wind: e.wu > 0 ? 1 : 0, dash: e.dash > 0, lit: e.lit || (k.switch && S.vars[k.switch.set]) ? 1 : 0, check: !!k.checkpoint, goal: !!k.goal, size: k.size };
    let s = (typeof k.look === 'object' && k.look.scale) || 1, sy = s, tilt = 0; if (k.life && S.tick - e.born > k.life * 60 - 60 && S.tick % 10 < 5) continue;
    if (e.inv > 0 && e.slot !== undefined && !e.dead && e.ht && S.tick - e.ht < 54 && S.tick % 8 < 3) continue; if (e.dead) { tilt = -1.4; } const age = S.tick - e.born; if (age < 12 && S.tick > 12 && !k.shot) { const g = 0.4 + age / 20; s *= g; sy *= g; }
    if (q.air) { sy *= 1 + clamp(Math.abs(e.vy) * 0.012, 0, 0.12); }
    emit(out, matrix(x, y + (e.dead ? 0.3 : 0), z, yaw, tilt, 0, s, sy, s), partsOf(e.slot > 0 && !k.look?.parts ? { ...(typeof k.look === 'string' ? { model: k.look } : k.look), color: TINTS[e.slot % TINTS.length] } : k.look || 'box', q), { flash: e.ht && S.tick - e.ht < 6 ? 0.8 : 0, seed: e.id });
    if (k.light && !(k.goal && !q.lit) && !(k.checkpoint && !q.lit)) lights.push({ x, y: y + k.size[1] * 0.75, z, c: rgb(k.light.color || '#ffc46b'), r: (k.light.range || 6) * (1 + Math.sin(t * 8 + e.id) * 0.03) });
  }
  return { list: out, lights, places };
}
