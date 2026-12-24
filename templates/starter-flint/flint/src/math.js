// Numbers that come out the same on every machine. +, -, *, / and sqrt are exact by the IEEE rules; Math.sin, cos, atan2,
// exp, log, pow and hypot are not, so the simulation never touches them and uses these instead.
export const PI = 3.141592653589793;
export const TAU = 6.283185307179586;
export const DT = 1 / 60;

export function sin(x) {
  x -= Math.floor(x / TAU + 0.5) * TAU;                    // -PI..PI
  if (x > PI / 2) x = PI - x; else if (x < -PI / 2) x = -PI - x;
  const q = x * x;
  return x * (1 + q * (-1 / 6 + q * (1 / 120 + q * (-1 / 5040 + q * (1 / 362880 + q * (-1 / 39916800 + q / 6227020800))))));
}
export const cos = x => sin(x + PI / 2);
export const tan = x => sin(x) / cos(x);
export function atan(x) {
  if (x < 0) return -atan(-x);
  if (x > 1) return PI / 2 - atan(1 / x);
  if (x > 0.4142135623730951) return PI / 4 + atan((x - 1) / (x + 1));
  const q = x * x; let s = 0;
  for (let n = 23; n >= 1; n -= 2) s = 1 / n - q * s;
  return x * s;
}
export function atan2(y, x) {
  if (x > 0) return atan(y / x);
  if (x < 0) return y >= 0 ? atan(y / x) + PI : atan(y / x) - PI;
  return y > 0 ? PI / 2 : y < 0 ? -PI / 2 : 0;
}
export const len = (x, z) => Math.sqrt(x * x + z * z);
export const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
export function hypot(...a) { let s = 0; for (const v of a) s += v * v; return Math.sqrt(s); }
export function exp(x) {
  if (x < -700) return 0; if (x > 700) return Infinity;
  const n = Math.floor(x / 0.6931471805599453 + 0.5), r = x - n * 0.6931471805599453;
  let s = 1; for (let i = 16; i >= 1; i--) s = 1 + s * r / i;
  return s * ipow(2, n);
}
export function log(x) {
  if (!(x > 0)) return x === 0 ? -Infinity : NaN;
  let k = 0; while (x > 1.5) { x /= 2; k++; } while (x < 0.75) { x *= 2; k--; }
  const t = (x - 1) / (x + 1), q = t * t; let s = 0;
  for (let n = 27; n >= 1; n -= 2) s = 1 / n + q * s;
  return 2 * t * s + k * 0.6931471805599453;
}
export function ipow(b, n) { let r = 1, m = n < 0 ? -n : n; while (m > 0) { if (m % 2 === 1) r *= b; b *= b; m = Math.floor(m / 2); } return n < 0 ? 1 / r : r; }
export function pow(b, n) { return n === Math.floor(n) && n < 1024 && n > -1024 ? ipow(b, n) : b === 0 ? 0 : exp(n * log(b)); }

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const turn = a => a - Math.floor(a / TAU + 0.5) * TAU;   // to -PI..PI
export function toward(v, to, by) { return v < to ? Math.min(to, v + by) : Math.max(to, v - by); }

// The random stream lives in the state (S.rng), so a snapshot also restores what comes next.
export function seedRng(seed) {
  let h = (seed >>> 0) ^ 0x9e3779b9; const out = [];
  for (let i = 0; i < 4; i++) { h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) + 0x6d2b79f5 | 0; h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); out.push((h ^= h >>> 16) >>> 0); }
  return out;
}
export function next(r) {   // sfc32
  const t = (((r[0] + r[1]) | 0) + r[3]) | 0;
  r[3] = (r[3] + 1) >>> 0; r[0] = (r[1] ^ (r[1] >>> 9)) >>> 0; r[1] = (r[2] + (r[2] << 3)) >>> 0;
  r[2] = (((r[2] << 21) | (r[2] >>> 11)) + t) >>> 0;
  return (t >>> 0) / 4294967296;
}
export const hash2 = (x, z, s = 0) => { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(s | 0, 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, z, s = 0) {
  const xi = Math.floor(x), zi = Math.floor(z), f = x - xi, g = z - zi, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return lerp(lerp(hash2(xi, zi, s), hash2(xi + 1, zi, s), u), lerp(hash2(xi, zi + 1, s), hash2(xi + 1, zi + 1, s), u), v);
}

// What rule files see instead of the browser's Math, Date and timers. Anything that could differ between two machines
// either has an exact version here or stops with a message that says what to use.
const no = (what, use) => () => { throw new Error(`${what} would make two screens disagree. ${use}`); };
const M = {};
for (const k of ['abs', 'floor', 'ceil', 'round', 'trunc', 'sign', 'min', 'max', 'sqrt', 'imul', 'fround', 'clz32']) M[k] = Math[k];
export const SafeMath = Object.freeze({ ...M, PI, E: 2.718281828459045, SQRT2: 1.4142135623730951, sin, cos, tan, atan, atan2, exp, log, pow, hypot,
  random: no('Math.random()', 'Use w.rand() or w.rand(min, max).') });
const time = 'Use w.time (seconds) or w.tick.';
export const SAFE = Object.freeze({ Math: SafeMath, Date: Object.freeze({ now: no('Date.now()', time) }), performance: Object.freeze({ now: no('performance.now()', time) }),
  crypto: undefined, fetch: undefined, WebSocket: undefined, XMLHttpRequest: undefined,
  setTimeout: no('setTimeout', 'Use w.after(seconds, name, data) and an `on.timer` rule.'), setInterval: no('setInterval', 'Use the tick rule.'),
  requestAnimationFrame: no('requestAnimationFrame', 'Use the tick rule.') });
export const SAFE_LINE = `const {${Object.keys(SAFE).join(',')}}=globalThis.__flintSafe;`;   // goes in front of a rule file, on its first line
if (typeof globalThis !== 'undefined') globalThis.__flintSafe = SAFE;
