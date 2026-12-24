// Light and colour. One "hour" is a whole painted set: sky, sun, shade, haze, grass. Both renderers read it.
export const NAMED = { stone: '#a9a294', darkstone: '#6f6a72', wood: '#9a6b43', plank: '#b98a58', sand: '#d9bf8c', snow: '#eef3f6', brick: '#b0634b', moss: '#7d9463', ice: '#a9d4e2', gold: '#e2b04a', iron: '#77808a', lava: '#ff6a2c', white: '#f4efe4', black: '#2b2833', red: '#c8553d', blue: '#3d6b8c', green: '#5f8f57', purple: '#6d5a9e' };
const cache = new Map();
export function rgb(c) {
  if (Array.isArray(c)) return c; let v = cache.get(c); if (v) return v; let s = NAMED[c] || c || '#a9a294'; if (!/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(s)) s = '#ff00ff'; if (s.length === 4) s = '#' + [...s.slice(1)].map(x => x + x).join('');
  v = [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16) / 255); cache.set(c, v); return v;
}
export const isColor = c => typeof c === 'string' && (c in NAMED || /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(c));
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const HOURS = {
  morning: { sky: ['#6fa8c9', '#f6dcc0'], sun: [-0.6, 0.55, 0.45], light: '#fff0d6', shade: '#8d93b8', haze: '#eadfd2', fog: 0.012, grass: ['#93a964', '#6f9159'], stars: 0, lamp: 0.55 },
  noon: { sky: ['#4f93c4', '#cfe6ea'], sun: [0.35, 0.85, 0.4], light: '#fffaf0', shade: '#7f94b4', haze: '#cfe3e8', fog: 0.009, grass: ['#8cb05c', '#67964f'], stars: 0, lamp: 0.4 },
  golden: { sky: ['#5c7fa8', '#ffcf94'], sun: [-0.72, 0.42, 0.5], light: '#ffe0a8', shade: '#8a7ba6', haze: '#f3c79a', fog: 0.012, grass: ['#b3a953', '#7f9450'], stars: 0, lamp: 0.75 },
  dusk: { sky: ['#3b3f73', '#e58a72'], sun: [-0.8, 0.25, 0.4], light: '#ffb890', shade: '#5f5a8c', haze: '#b0708a', fog: 0.016, grass: ['#7f7f5c', '#56705a'], stars: 0.4, lamp: 1.1 },
  night: { sky: ['#0f1630', '#33406b'], sun: [0.45, 0.7, 0.35], light: '#8fa6d8', shade: '#2c3560', haze: '#28325a', fog: 0.02, grass: ['#45604f', '#2f4a49'], stars: 1, lamp: 1.6 },
};
export function hourOf(look = {}) {
  const h = HOURS[look.hour] || HOURS.golden, s = look.sun || h.sun, l = Math.sqrt(s[0] ** 2 + s[1] ** 2 + s[2] ** 2) || 1, sky = look.sky || h.sky, grass = look.grass || h.grass;
  return { sky: [rgb(sky[0]), rgb(sky[1])], sun: [s[0] / l, s[1] / l, s[2] / l], light: rgb(look.light || h.light), shade: rgb(look.shade || h.shade), haze: rgb(look.haze || h.haze), fog: look.fog ?? h.fog, grass: [rgb(grass[0]), rgb(grass[1])], stars: h.stars, lamp: h.lamp, ink: rgb(look.ink || '#2a2238') };
}
