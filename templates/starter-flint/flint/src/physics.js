// Boxes against boxes, ramps and ground, 60 times a second. Small on purpose: no solver, no floating surprises, and every
// result is the same on every machine. Positions are the middle of a thing's bottom.
import { staticsNear } from './define.js';
import { DT, clamp } from './math.js';
const E = 1e-6, STEP = 0.36;

export const hw = k => k.size[0] / 2;
export const hd = k => k.size[2] / 2;
export function boxOf(e, k) { return { x0: e.x - k.size[0] / 2, x1: e.x + k.size[0] / 2, y0: e.y, y1: e.y + k.size[1], z0: e.z - k.size[2] / 2, z1: e.z + k.size[2] / 2, up: null, e, k }; }
export const overlap = (a, b, m = 0) => a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.y0 < b.y1 + m && a.y1 > b.y0 - m && a.z0 < b.z1 + m && a.z1 > b.z0 - m;
export function rampTop(s, x, z) {
  const t = s.up === '+x' ? (x - s.x0) / (s.x1 - s.x0) : s.up === '-x' ? (s.x1 - x) / (s.x1 - s.x0) : s.up === '+z' ? (z - s.z0) / (s.z1 - s.z0) : (s.z1 - z) / (s.z1 - s.z0);
  return s.y0 + (s.y1 - s.y0) * clamp(t, 0, 1);
}

const near = [];
export function makeMover(S, L, def, ev) {
  // the moving solids of this tick (doors, lifts, crates)
  const dyn = []; for (const e of S.ents) { const k = def.kinds[e.kind]; if (!e.gone && (k.body === 'solid' || k.body === 'crate')) dyn.push(boxOf(e, k)); }
  const list = (e, k, m) => {
    const x0 = e.x - hw(k) - m, x1 = e.x + hw(k) + m, z0 = e.z - hd(k) - m, z1 = e.z + hd(k) + m;
    staticsNear(L, x0, x1, z0, z1, near); const n = near.length;
    for (const d of dyn) if (d.e !== e && d.x0 < x1 && d.x1 > x0 && d.z0 < z1 && d.z1 > z0) near.push(d);
    return n;
  };
  const topAt = (s, e, k) => s.up ? Math.max(rampTop(s, e.x - hw(k), e.z - hd(k)), rampTop(s, e.x + hw(k), e.z + hd(k))) : s.y1;
  const inside = (s, x, y, z, k, m = E) => x - hw(k) < s.x1 - m && x + hw(k) > s.x0 + m && z - hd(k) < s.z1 - m && z + hd(k) > s.z0 + m && y < s.y1 - m && y + k.size[1] > s.y0 + m;
  function free(e, k, y) { for (const s of near) if (s.e !== e && !s.up && inside(s, e.x, y, e.z, k)) return false; return true; }

  function slide(e, k, ax, d, canPush) {
    if (!d) return;
    e[ax] += d; const half = ax === 'x' ? hw(k) : hd(k), v = 'v' + ax;
    for (const s of near.slice()) {
      if (s.e === e || !inside(s, e.x, e.y, e.z, k)) continue;
      const top = topAt(s, e, k);
      if (s.up && e.y >= top - E) continue;
      if (e.g !== 0 && top - e.y <= STEP && free(e, k, top)) { e.y = top; continue; }
      if (s.up && top - e.y <= STEP) { e.y = top; continue; }
      if (canPush && s.k && s.k.body === 'crate' && e.g !== 0) {   // lean on a crate
        const c = s.e, was = c[ax]; push(c, s.k, ax, clamp(d, -0.05, 0.05)); c.push = 2;
        s.x0 += ax === 'x' ? c.x - was : 0; s.x1 += ax === 'x' ? c.x - was : 0; s.z0 += ax === 'z' ? c.z - was : 0; s.z1 += ax === 'z' ? c.z - was : 0;
        list(e, k, 0.5);
      }
      const lo = s[ax + '0'], hi = s[ax + '1'];
      e[ax] = d > 0 ? lo - half : hi + half; e[v] = 0; e.wall = 1;
    }
    const h = L.ground.half; if (!L.ground.none) { if (e[ax] < -h + half) { e[ax] = -h + half; e.wall = 1; } else if (e[ax] > h - half) { e[ax] = h - half; e.wall = 1; } }
  }
  function push(c, k, ax, d) { const keep = near.slice(); list(c, k, 0.5); slide(c, k, ax, d, false); near.length = 0; near.push(...keep); }

  function move(e, k) {
    const m = 0.6; e.wall = 0;
    const lift = e.on ? S.ents.find(o => o.id === e.on) : null; list(e, k, m);
    if (lift && lift.dx !== undefined) { slide(e, k, 'x', lift.dx, false); slide(e, k, 'z', lift.dz, false); if (lift.dy) e.y += lift.dy; }
    const was = e.g; e.on = 0;
    if (!k.float) { e.vy -= def.gravity * DT; if (e.vy < -38) e.vy = -38; }
    const px = e.vx, pz = e.vz, n = Math.max(1, Math.ceil(Math.max(Math.abs(e.vx), Math.abs(e.vz), Math.abs(e.vy)) * DT / 0.3));
    let g = 0;
    for (let i = 0; i < n; i++) {
      slide(e, k, 'x', e.vx * DT / n, true); slide(e, k, 'z', e.vz * DT / n, true);
      const dy = e.vy * DT / n; e.y += dy;
      for (const s of near) {
        if (s.e === e) continue;
        if (s.up) { if (e.x - hw(k) < s.x1 && e.x + hw(k) > s.x0 && e.z - hd(k) < s.z1 && e.z + hd(k) > s.z0) { const t = topAt(s, e, k); if (e.y <= t + (was && e.vy <= 0 ? STEP : 0) && e.y > t - 0.9 && e.vy <= 0) { e.y = t; e.vy = 0; g = 1; } else if (e.vy > 0 && e.y + k.size[1] > s.y0 && e.y < s.y0) { e.y = s.y0 - k.size[1]; e.vy = 0; } } continue; }
        if (!inside(s, e.x, e.y, e.z, k)) continue;
        if (dy <= 0 && e.y - dy >= s.y1 - 0.12 - (s.e && s.e.dy > 0 ? s.e.dy : 0)) { e.y = s.y1; if (e.vy < 0) e.vy = 0; g = 1; if (s.e) e.on = s.e.id; if (s.kill) e.lava = 1; }
        else if (dy > 0 && e.y + k.size[1] - dy <= s.y0 + 0.12) { e.y = s.y0 - k.size[1]; e.vy = 0; }
      }
      const gy = L.ground.at(e.x, e.z);
      if (e.y <= gy + (was && e.vy <= 0 && !k.float ? 0.25 : 0) && gy > -500) { e.y = gy; if (e.vy < 0) e.vy = 0; g = 1; }
    }
    // still inside something (a door closed on it, a lift came up): out the shortest way
    for (const s of near) if (s.e !== e && !s.up && inside(s, e.x, e.y, e.z, k, 0.01)) {
      const o = [['x', s.x0 - hw(k) - e.x], ['x', s.x1 + hw(k) - e.x], ['z', s.z0 - hd(k) - e.z], ['z', s.z1 + hd(k) - e.z], ['y', s.y1 - e.y]].sort((a, b) => Math.abs(a[1]) - Math.abs(b[1]))[0];
      e[o[0]] += o[1]; if (o[0] === 'y') { g = 1; if (e.vy < 0) e.vy = 0; }
    }
    // standing on a plain solid: remember lava underfoot
    if (g && !e.lava) for (const s of near) if (s.kill && e.y <= s.y1 + 0.02 && e.y >= s.y0 && e.x > s.x0 && e.x < s.x1 && e.z > s.z0 && e.z < s.z1) e.lava = 1;
    if (g && !was && ev) ev('land', e); e.g = g; e.hit = px !== e.vx || pz !== e.vz ? 1 : 0;
  }
  function footing(e, k, dx, dz) {   // is there something to stand on just ahead?
    const x = e.x + dx * (hw(k) + 0.25), z = e.z + dz * (hd(k) + 0.25); if (L.ground.at(x, z) > e.y - 1.2) return true;
    staticsNear(L, x - 0.1, x + 0.1, z - 0.1, z + 0.1, near);
    for (const s of near) if (!s.kill && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) { const t = s.up ? rampTop(s, x, z) : s.y1; if (t > e.y - 1.2 && t < e.y + 0.6) return true; }
    for (const s of dyn) if (x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && s.y1 > e.y - 1.2 && s.y1 < e.y + 0.6) return true;
    return false;
  }
  function clear(ax, ay, az, bx, by, bz) {   // straight line between two points, for "can it see me"
    const n = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(bz - az), Math.abs(by - ay)) / 0.4);
    for (let i = 1; i < n; i++) {
      const t = i / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t; if (L.ground.at(x, z) > y) return false;
      staticsNear(L, x, x, z, z, near); for (const s of near) if (x > s.x0 && x < s.x1 && y > s.y0 && y < (s.up ? rampTop(s, x, z) : s.y1) && z > s.z0 && z < s.z1) return false;
      for (const s of dyn) if (x > s.x0 && x < s.x1 && y > s.y0 && y < s.y1 && z > s.z0 && z < s.z1) return false;
    }
    return true;
  }
  return { move, footing, clear };
}
