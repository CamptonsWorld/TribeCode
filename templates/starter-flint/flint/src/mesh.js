// The few shapes everything is built from, made in code. Each is about one unit big, centred, as plain triangles.
import { hash2 } from './math.js';
const S = Math.sqrt, V = (a, k) => [a[0] * k, a[1] * k, a[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = a => { const l = S(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function build(tris, smooth) {   // tris: [[a,b,c]...]; smooth(p) gives a normal, else flat
  const n = tris.length * 3, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let i = 0;
  for (const t of tris) { const f = norm(cross(sub(t[1], t[0]), sub(t[2], t[0]))); for (const p of t) { pos.set(p, i); nor.set(smooth ? norm(smooth(p, f)) : f, i); i += 3; } }
  return { pos, nor, n };
}
const quad = (a, b, c, d) => [[a, b, c], [a, c, d]];
function ico(sub2) {
  const t = (1 + S(5)) / 2, v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map(x => x.map(i => v[i]));
  const mid = (a, b) => norm([a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
  for (let i = 0; i < sub2; i++) f = f.flatMap(([a, b, c]) => { const x = mid(a, b), y = mid(b, c), z = mid(c, a); return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]]; });
  return f.map(t2 => t2.map(p => V(p, 0.5)));
}
const bump = (p, a, s) => { const q = Math.round(p[0] * 97 + p[1] * 57), r = Math.round(p[2] * 89 - p[1] * 31); return V(p, 1 + (hash2(q, r, s) - 0.5) * a); };
function lathe(rows, seg, flat) {   // rows: [y, radius] from bottom to top
  const T = [], P = (r, i) => { const a = i / seg * Math.PI * 2; return [Math.sin(a) * r[1], r[0], Math.cos(a) * r[1]]; };
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < seg; i++) { const a = P(rows[j], i), b = P(rows[j], i + 1), c = P(rows[j + 1], i + 1), d = P(rows[j + 1], i); if (rows[j][1] > 0) T.push([a, b, c]); if (rows[j + 1][1] > 0) T.push([a, c, d]); }
  return build(T, flat ? null : (p, f) => Math.abs(f[1]) > 0.95 ? f : p[0] * p[0] + p[2] * p[2] < 1e-9 ? [0, Math.sign(f[1]) || 1, 0] : [p[0], f[1] * S(p[0] * p[0] + p[2] * p[2]) / Math.max(0.05, S(1 - f[1] * f[1])), p[2]]);
}
const h = 0.5, c8 = [[-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h], [-h, -h, -h], [h, -h, -h], [h, h, -h], [-h, h, -h]];
const cap = []; for (let i = 0; i <= 4; i++) { const a = i / 4 * Math.PI / 2; cap.push([-0.25 - Math.cos(a) * 0.25, Math.sin(a) * 0.25]); } for (let i = 0; i <= 4; i++) { const a = i / 4 * Math.PI / 2; cap.push([0.25 + Math.sin(a) * 0.25, Math.cos(a) * 0.25]); }
export const MESHES = {
  box: build([[0, 1, 2, 3], [1, 5, 6, 2], [5, 4, 7, 6], [4, 0, 3, 7], [3, 2, 6, 7], [4, 5, 1, 0]].flatMap(q => quad(...q.map(i => c8[i])))),
  wedge: build([...quad(c8[0], c8[1], c8[2], c8[0]).slice(0, 1), [c8[5], c8[4], c8[6]], ...quad(c8[1], c8[5], c8[6], c8[2]), ...quad(c8[0], c8[2], c8[6], c8[4]), ...quad(c8[4], c8[5], c8[1], c8[0])]),   // climbs toward +x
  ball: build(ico(2), p => p), blob: build(ico(2).map(t => t.map(p => bump(p, 0.34, 3))), (p, f) => [p[0] * 1.2 + f[0] * 0.5, p[1] * 1.2 + f[1] * 0.5, p[2] * 1.2 + f[2] * 0.5]),
  rock: build(ico(1).map(t => t.map(p => bump(p, 0.5, 5)))), gem: lathe([[-0.5, 0], [0.05, 0.36], [0.5, 0]], 6, true),
  cyl: lathe([[-0.5, 0], [-0.5, 0.5], [0.5, 0.5], [0.5, 0]], 14), cone: lathe([[-0.5, 0], [-0.5, 0.5], [0.5, 0]], 12), tuft: lathe([[-0.5, 0], [-0.42, 0.5], [0.5, 0]], 7, true),
  drop: lathe([[-0.5, 0], [-0.4, 0.26], [-0.18, 0.36], [0.05, 0.28], [0.28, 0.12], [0.5, 0]], 10), limb: lathe(cap, 9), bell: lathe([[-0.5, 0], [-0.5, 0.5], [-0.1, 0.36], [0.3, 0.2], [0.5, 0]], 12),
};
export const MESH_NAMES = Object.keys(MESHES);
