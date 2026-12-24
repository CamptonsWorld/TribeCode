// Where the picture is taken from, for each view. The page and the screenless renderer share it.
export function camera(view, look, at, o = {}) {
  const c = look.camera || {}, fov = (c.fov || (view === 'third' ? 58 : 42)) * Math.PI / 180, aspect = o.aspect || 16 / 9, far = 260, tall = aspect < 0.8 ? 1.35 : 1;
  let yaw = o.yaw ?? 0, pitch = o.pitch ?? (view === 'top' ? c.pitch ?? 0.98 : view === 'side' ? 0.12 : c.pitch ?? 0.36), dist = (c.dist || (view === 'third' ? 7.5 : view === 'side' ? 15 : 17)) * (o.zoom || 1) * tall;
  const ty = at.y + (view === 'third' ? 1.35 : view === 'side' ? 1.6 : 0.6), cp = Math.cos(pitch), eye = [at.x + Math.sin(yaw) * cp * dist, ty + Math.sin(pitch) * dist, at.z + Math.cos(yaw) * cp * dist];
  if (o.floor !== undefined && eye[1] < o.floor + 0.5) eye[1] = o.floor + 0.5;
  return look3(eye, [at.x, ty, at.z], fov, aspect, 0.15, far);
}
export function look3(eye, to, fov, aspect, near, far) {
  let f = [to[0] - eye[0], to[1] - eye[1], to[2] - eye[2]], l = Math.hypot(...f) || 1; f = f.map(v => v / l); let r = [-f[2], 0, f[0]]; l = Math.hypot(...r) || 1; r = r.map(v => v / l); const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const t = 1 / Math.tan(fov / 2), A = t / aspect, d = (far + near) / (near - far), e = 2 * far * near / (near - far), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  // column-major view-projection
  const V = [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, eye), -dot(u, eye), dot(f, eye), 1];
  const vp = new Float32Array(16); for (let c = 0; c < 4; c++) { vp[c * 4] = A * V[c * 4]; vp[c * 4 + 1] = t * V[c * 4 + 1]; vp[c * 4 + 2] = d * V[c * 4 + 2] + e * V[c * 4 + 3]; vp[c * 4 + 3] = -V[c * 4 + 2]; }
  return { vp, eye, f, r, u, tan: Math.tan(fov / 2), aspect, near, far };
}
export function ortho(center, dir, size, depth) {   // for the sun's shadow map
  const f = [-dir[0], -dir[1], -dir[2]]; let r = [-f[2], 0, f[0]]; const l = Math.hypot(...r) || 1; r = r.map(v => v / l); const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const s = 1 / size, z = 1 / depth; return new Float32Array([r[0] * s, u[0] * s, f[0] * z, 0, r[1] * s, u[1] * s, f[1] * z, 0, r[2] * s, u[2] * s, f[2] * z, 0, -dot(r, center) * s, -dot(u, center) * s, -dot(f, center) * z, 1]);
}
