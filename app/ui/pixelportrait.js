// Pixel portraits (docs/DESK-PET-PLAN.md): a profile picture for a helper or desk pet, made on the spot from an
// inspiration image or a few words. No network, no AI.
//   From an image: crop, cut the colours to a small palette (k-means in OKLab), shrink to a 48x48 grid by taking each
//                  block's most common colour (flat matte: no blends), tidy stray pixels, calm the backdrop, then find
//                  the eyes and the brightest warm spot (a star, an ember) so the picture can blink and twinkle.
//   From words:    "magenta wavy hair, gold star, blue circuit board" is drawn as a bust from a few shapes.
// A portrait is plain data: { v, size, palette: ['#rrggbb'], px: one base-36 digit per pixel, eyes: [[x,y,w,h]],
// spark: [x,y], light, warm }. It fits in a .md file, and an AI can refine it by editing the grid (refinePrompt/refined).
// Public: window.TribePortrait = { color: { lab, unlab, hex, rgb, lum, mix }, fromImage, fromText, canvas, png, sheet, mount, look, encode, decode, refinePrompt,
//                                  refined, nameOf, findColor, COLORS, FRAMES }
(function () {
  'use strict';
  const B36 = '0123456789abcdefghijklmnopqrstuvwxyz';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hex = c => '#' + c.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('').toUpperCase();
  const rgb = h => { const m = String(h || '').trim().match(/^#?([0-9a-f]{6})$/i); const n = parseInt(m ? m[1] : '808080', 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lab = ([r, g, b]) => {
    r = lin(r); g = lin(g); b = lin(b);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  };
  const unlab = ([L, a, b]) => {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
      .map(v => { v = clamp(v, 0, 1); return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); });
  };
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const lum = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; };

  // ---------- colour words (also used by the desk pet's "make it moss green") ----------
  const COLORS = { moss: '#6B8F4E', 'moss green': '#6B8F4E', forest: '#2F6B46', 'forest green': '#2F6B46', sage: '#9DB39A', olive: '#8A8B3A', green: '#3BA35C', mint: '#7AD9B0', teal: '#38C6B1',
    cyan: '#3CC3E0', sky: '#5BB4F0', 'sky blue': '#5BB4F0', blue: '#3D7BF2', navy: '#27408B', cobalt: '#2F5FD0', indigo: '#6C7CFF', violet: '#8B6CF0', purple: '#8E5AD6', lavender: '#B7A6F2', plum: '#7A3F78',
    magenta: '#C9347F', crimson: '#B3243F', pink: '#F27FAE', rose: '#E5647F', red: '#E04848', coral: '#F2765A', ember: '#F26B1D', orange: '#F28A2E', amber: '#F2B13C', gold: '#E0B040', yellow: '#EDD04A',
    sand: '#CDB58A', cream: '#EADFC8', brown: '#8B5E3C', chocolate: '#5E3B26', copper: '#B8703F', silver: '#C3CAD6', white: '#F1F3F6', grey: '#8A93A1', gray: '#8A93A1', slate: '#5B6B80', charcoal: '#3A4048',
    black: '#1B1E24', blonde: '#E3C878', ginger: '#C4622D', peach: '#F2B59A', lilac: '#C7A9E8', turquoise: '#33BFC0', lime: '#9BD14B', maroon: '#7A2338', burgundy: '#7A2338', ice: '#BFE3F2', midnight: '#1F2A4D' };
  const SWATCH = Object.entries(COLORS).filter(([k]) => !/ /.test(k) && k !== 'gray' && k !== 'burgundy').map(([k, v]) => [k, lab(rgb(v))]);
  // the plain name of a colour: "deep magenta", "pale gold"
  function nameOf(h) {
    const c = rgb(h), L = lab(c); let best = 'grey', bd = 9;
    for (const [k, v] of SWATCH) { const d = (L[1] - v[1]) ** 2 + (L[2] - v[2]) ** 2 + 0.18 * (L[0] - v[0]) ** 2; if (d < bd) { bd = d; best = k; } }
    const chroma = Math.hypot(L[1], L[2]);
    if (chroma < 0.022) return L[0] < 0.3 ? 'black' : L[0] < 0.5 ? 'charcoal' : L[0] < 0.72 ? 'grey' : L[0] < 0.9 ? 'silver' : 'white';
    const ref = SWATCH.find(x => x[0] === best)[1][0], dl = L[0] - ref;
    return (dl < -0.2 ? 'dark ' : dl < -0.09 ? 'deep ' : dl > 0.2 ? 'pale ' : dl > 0.09 ? 'light ' : '') + best;
  }
  // the first colour named in some words ("make it moss green" -> { name, hex }), or a #hex
  function findColor(text) {
    const t = ' ' + String(text || '').toLowerCase().replace(/[^a-z0-9# ]+/g, ' ') + ' ', m = t.match(/#([0-9a-f]{6})\b/);
    if (m) return { name: '#' + m[1].toUpperCase(), hex: '#' + m[1].toUpperCase() };
    let hit = null;
    for (const k of Object.keys(COLORS).sort((a, b) => b.length - a.length)) { const i = t.indexOf(' ' + k + ' '); if (i >= 0 && (!hit || i < hit.i)) hit = { i, name: k, hex: COLORS[k] }; }
    if (!hit) return null;
    let c = rgb(hit.hex); const before = t.slice(Math.max(0, hit.i - 12), hit.i + 1);
    if (/\b(dark|deep)\s$/.test(before)) c = mix(c, [0, 0, 0], 0.32); else if (/\b(light|pale|soft)\s$/.test(before)) c = mix(c, [255, 255, 255], 0.38);
    return { name: (/\b(dark|deep|light|pale|soft)\s$/.exec(before) || [''])[0] + hit.name, hex: hex(c) };
  }

  // ---------- from an image ----------
  const FRAMES_OF = { whole: [1, 0.5], bust: [0.78, 0.38], face: [0.52, 0.36] };   // share of the short side, and where its middle sits (0 top, 1 bottom)
  function cropOf(w, h, o) {
    if (o.crop && o.crop.w > 0) return o.crop;
    const [k, cy] = FRAMES_OF[o.frame] || FRAMES_OF.bust, s = Math.min(w, h) * k;
    return { x: (w - s) / 2, y: clamp(h * cy - s / 2, 0, h - s), w: s, h: s };
  }
  // shrink in halves so thin lines don't shimmer, then to the working size
  function shrink(src, c, W) {
    let cur = src, cw = c.w, ch = c.h, sx = c.x, sy = c.y;
    while (cw / 2 >= W * 1.5) {
      const n = mk(Math.round(cw / 2), Math.round(ch / 2)), x = n.getContext('2d');
      x.imageSmoothingQuality = 'high'; x.drawImage(cur, sx, sy, cw, ch, 0, 0, n.width, n.height); cur = n; cw = n.width; ch = n.height; sx = sy = 0;
    }
    const out = mk(W), x = out.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high'; x.drawImage(cur, sx, sy, cw, ch, 0, 0, W, W);
    return x.getImageData(0, 0, W, W).data;
  }
  function kmeans(pts, k, wt) {
    const n = pts.length, cen = [];
    let m = [0, 0, 0]; for (const p of pts) { m[0] += p[0]; m[1] += p[1]; m[2] += p[2]; } cen.push(m.map(v => v / n));
    const near = new Float64Array(n).fill(Infinity);
    while (cen.length < k) {   // the next centre is the point furthest from every centre so far: small accents get a colour
      const last = cen[cen.length - 1]; let bi = 0, bd = -1;
      for (let i = 0; i < n; i += 3) { const d = d2(pts[i], last); if (d < near[i]) near[i] = d; if (near[i] > bd) { bd = near[i]; bi = i; } }
      if (bd < 1e-5) break; cen.push(pts[bi].slice());
    }
    const idx = new Uint8Array(n);
    for (let it = 0; it < 10; it++) {
      const sum = cen.map(() => [0, 0, 0, 0]);
      for (let i = 0; i < n; i++) { let b = 0, bd = Infinity; for (let c = 0; c < cen.length; c++) { const d = d2(pts[i], cen[c]); if (d < bd) { bd = d; b = c; } } idx[i] = b; const s = sum[b], w = wt ? wt[i] : 1; s[0] += pts[i][0] * w; s[1] += pts[i][1] * w; s[2] += pts[i][2] * w; s[3] += w; }
      for (let c = 0; c < cen.length; c++) if (sum[c][3]) cen[c] = [sum[c][0] / sum[c][3], sum[c][1] / sum[c][3], sum[c][2] / sum[c][3]];
    }
    return idx;
  }
  // two dark spots side by side on a lighter face, near the middle: the eyes (or [] when it can't tell)
  function findEyes(L, S) {
    const at = (x, y) => L[clamp(y, 0, S - 1) * S + clamp(x, 0, S - 1)], u = S / 48, cw = Math.max(2, Math.round(3 * u)), chh = Math.max(1, Math.round(2 * u));
    const box = (x, y, w, h) => { let v = 0; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) v += at(x + i, y + j); return v / (w * h); };
    // darker than the skin on its left, on its right and under it (a hair edge is only darker than one side)
    const mid = []; for (let y = Math.round(S * 0.25); y < S * 0.6; y++) for (let x = Math.round(S * 0.36); x < S * 0.64; x++) mid.push(at(x, y));
    const skin = mid.sort((a, b) => a - b)[(mid.length * 0.6) | 0];   // the face is the big light shape in the middle
    const score = (x, y) => { const around = Math.min(box(x - cw, y, cw - 1, chh), box(x + cw + 1, y, cw - 1, chh), box(x, y + chh + 1, cw, chh)); return around < skin - 0.1 ? 0 : around - box(x, y, cw, chh); };
    const cand = [];
    for (let y = Math.round(S * 0.15); y < S * 0.62; y++) for (let x = Math.round(S * 0.2); x < S * 0.8 - cw; x++) { const s = score(x, y); if (s > 0.035) cand.push([x, y, s]); }
    let best = null, bs = 0;
    for (const a of cand) for (const b of cand) {
      const dx = b[0] - a[0]; if (dx < S * 0.1 || dx > S * 0.34 || Math.abs(a[1] - b[1]) > u) continue;
      const mid = (a[0] + b[0] + cw) / 2; if (Math.abs(mid - S / 2) > S * 0.14) continue;
      const s = Math.min(a[2], b[2]) * 2 - Math.abs(a[2] - b[2]) - Math.abs(mid - S / 2) / S * 0.5;
      if (s > bs) { bs = s; best = [a, b]; }
    }
    return best ? best.map(e => [e[0], e[1], cw, chh]) : [];
  }
  function fromImage(src, o = {}) {
    const S = clamp(o.size || 48, 24, 64), K = clamp(o.colors || 14, 4, 30), Q = 3, W = S * Q;
    const sw = src.naturalWidth || src.videoWidth || src.width, sh = src.naturalHeight || src.videoHeight || src.height;
    if (!sw || !sh) throw new Error('That picture could not be read.');
    const d = shrink(src, cropOf(sw, sh, o), W), n = W * W, pts = new Array(n), raw = new Array(n);
    for (let i = 0; i < n; i++) pts[i] = lab([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]);
    // the matte grade: stretch the lightness to the full range, lift the mid tones, and push the colour, so a dim or
    // painterly picture still gives clear flat colours (o.grade: 0 none, 1 the default)
    if (o.balance > 0) {   // take a colour cast out of the light parts (moonlight, a tinted lamp): o.balance 0..1
      const byL = pts.map((p, i) => i).sort((i, j) => pts[j][0] - pts[i][0]).slice(0, (n * 0.1) | 0); let ma = 0, mb = 0;
      for (const i of byL) { ma += pts[i][1]; mb += pts[i][2]; } ma = ma / byL.length * o.balance; mb = mb / byL.length * o.balance;
      for (const p of pts) { p[1] -= ma; p[2] -= mb; }
    }
    const gr = o.grade == null ? 1 : o.grade, ls = Float32Array.from(pts, p => p[0]).sort(), lo = ls[(n * 0.02) | 0], hi = Math.max(lo + 0.05, ls[(n * 0.985) | 0]);
    const ch = Float32Array.from(pts, p => Math.hypot(p[1], p[2])).sort(), gain = clamp(0.15 / (ch[(n * 0.9) | 0] || 0.01), 1.15, 2.8);   // a muted painting gets more colour than a vivid photo
    const wt = new Float32Array(n);   // the middle of the picture (the person) counts for more when choosing colours
    for (let i = 0; i < n; i++) { const x = (i % W) / W - 0.5, y = ((i / W) | 0) / W - 0.45; wt[i] = 1 + 4 * Math.exp(-(x * x + y * y) / 0.1); }
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      if (gr > 0) { const t = clamp((p[0] - lo) / (hi - lo), 0, 1), k = 1 + (gain - 1) * Math.min(1, gr); p[0] = p[0] + (0.06 + 0.9 * Math.pow(t, 1 - 0.18 * gr) - p[0]) * Math.min(1, gr); p[1] *= k; p[2] *= k; }
      raw[i] = unlab(p); pts[i] = lab(raw[i]);
    }
    const idx = kmeans(pts, K, wt), sum = [];
    for (let i = 0; i < n; i++) { const s = sum[idx[i]] || (sum[idx[i]] = [0, 0, 0, 0]); s[0] += raw[i][0]; s[1] += raw[i][1]; s[2] += raw[i][2]; s[3]++; }
    let pal = sum.map(s => (s ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : [0, 0, 0]));
    // the grid: each block takes its most common colour (ties: the middle pixel), and its mean lightness for finding eyes
    let g = new Uint8Array(S * S); const L = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const cnt = {}; let b = idx[(y * Q + 1) * W + x * Q + 1], bc = 0, l = 0;
      for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const p = (y * Q + j) * W + x * Q + i, v = idx[p]; cnt[v] = (cnt[v] || 0) + 1; l += pts[p][0]; if (cnt[v] > bc) { bc = cnt[v]; b = v; } }
      g[y * S + x] = b; L[y * S + x] = l / (Q * Q);
    }
    // the brightest warm spot in the lower middle: a star, an ember, a gem
    let spark = null, light = -1, warm = -1;
    if (o.spark !== false) {
      let bx = 0, by = 0, bv = 0;
      const warmth = p => { const c = raw[p]; return (c[0] + c[1] * 0.75 - c[2] * 1.5) / 255 * pts[p][0]; };
      if (Array.isArray(o.spark)) { bx = Math.round(o.spark[0] * Q + 1); by = Math.round(o.spark[1] * Q + 1); bv = 1; }
      else for (let y = Math.round(W * 0.45); y < W - 2; y++) for (let x = Math.round(W * 0.22); x < W * 0.78; x++) { let v = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) v += warmth((y + j) * W + x + i); v /= 9; if (v > bv) { bv = v; bx = x; by = y; } }
      if (bv > 0.5) {
        spark = [Math.floor(bx / Q), Math.floor(by / Q)];
        const core = [0, 0, 0, 0], halo = [0, 0, 0, 0];
        for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) { const x = bx + i, y = by + j; if (x < 0 || y < 0 || x >= W || y >= W) continue; const r = Math.hypot(i, j), c = raw[y * W + x], t = r <= 1.5 ? core : r >= 3 && r <= 5.2 && warmth(y * W + x) > bv * 0.35 ? halo : null; if (t) { t[0] += c[0]; t[1] += c[1]; t[2] += c[2]; t[3]++; } }
        const cc = core.slice(0, 3).map(v => v / core[3]), hc = halo[3] > 3 ? halo.slice(0, 3).map(v => v / halo[3]) : mix(cc, [226, 140, 40], 0.55);
        light = pal.push(mix(cc, [255, 246, 214], 0.5)) - 1; warm = pal.push(mix(hc, [240, 168, 48], 0.6)) - 1;
      }
    }
    const eyes = Array.isArray(o.eyes) ? o.eyes : o.eyes === false ? [] : findEyes(L, S);
    const safe = new Uint8Array(S * S);   // pixels the tidy-up must not touch
    for (const [ex, ey, ew, eh] of eyes) for (let j = -1; j <= eh; j++) for (let i = -1; i <= ew; i++) { const x = ex + i, y = ey + j; if (x >= 0 && y >= 0 && x < S && y < S) safe[y * S + x] = 1; }
    // draw the eyes the way pixel artists do: a dark lash line, a dark pupil under its middle
    if (eyes.length && o.eyeInk !== false) {
      let ink = 0, il = 9; for (const [ex, ey, ew, eh] of eyes) for (let j = -2; j < eh + 2; j++) for (let i = -2; i < ew + 2; i++) { const v = g[clamp(ey + j, 0, S - 1) * S + clamp(ex + i, 0, S - 1)], l = lum(pal[v]); if (l < il) { il = l; ink = v; } }
      for (const [ex, ey, ew] of eyes) { for (let i = 0; i < ew; i++) g[ey * S + ex + i] = ink; g[(ey + 1) * S + ex + (ew >> 1)] = ink; }
    }
    if (spark) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const x = spark[0] + i, y = spark[1] + j; if (x >= 0 && y >= 0 && x < S && y < S) safe[y * S + x] = 1; }
    // a calm backdrop: colours that mostly live on the top and side edges are the backdrop; fold its rare colours
    // (glints, glows) into its main two or three, so the person reads first
    if (o.backdrop !== 'keep') {
      const edge = {}, all = {}; let en = 0;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const v = g[y * S + x]; all[v] = (all[v] || 0) + 1; if (y < S * 0.7 && (x < 2 || x >= S - 2 || y < 2)) { edge[v] = (edge[v] || 0) + 1; en++; } }
      const back = Object.keys(edge).map(Number).filter(v => edge[v] / en > 0.04).sort((a, b) => edge[b] - edge[a]);
      {
        const share = v => (edge[v] || 0) / all[v], isBack = v => share(v) > 0.17, keep = back.filter(isBack).slice(0, o.backdropColors || 3);
        const seen = new Uint8Array(S * S), q = [];
        const push = (x, y) => { const p = y * S + x; if (!seen[p] && !safe[p] && isBack(g[p])) { seen[p] = 1; q.push(p); } };
        for (let i = 0; i < S; i++) { push(i, 0); if (i < S * 0.7) { push(0, i); push(S - 1, i); } }
        while (q.length) { const p = q.pop(), x = p % S, y = (p / S) | 0; if (x > 0) push(x - 1, y); if (x < S - 1) push(x + 1, y); if (y > 0) push(x, y - 1); if (y < S - 1) push(x, y + 1); }
        const lk = keep.map(v => lab(pal[v]));
        if (keep.length) for (let p = 0; p < S * S; p++) if (seen[p] && !keep.includes(g[p])) { const l = lab(pal[g[p]]); let b = 0, bd = Infinity; lk.forEach((c, i) => { const dd = d2(l, c); if (dd < bd) { bd = dd; b = i; } }); g[p] = keep[b]; }
      }
    }
    // tidy: a pixel with no neighbour of its own colour takes its neighbours' most common colour (twice)
    for (let pass = 0; pass < 2; pass++) {
      const o2 = g.slice();
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const p = y * S + x; if (safe[p]) continue; const cnt = {}; let same = 0, b = g[p], bc = 0;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j) continue; const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= S || yy >= S) continue; const v = g[yy * S + xx]; if (v === g[p]) same++; cnt[v] = (cnt[v] || 0) + 1; if (cnt[v] > bc) { bc = cnt[v]; b = v; } }
        if (same === 0 || (same === 1 && bc >= 6)) o2[p] = b;
      }
      g = o2;
    }
    return pack(S, pal, g, eyes, spark, light, warm, o.name);
  }
  // keep only the colours in use, dark to light, so the same picture always gives the same data
  function pack(S, pal, g, eyes, spark, light, warm, name) {
    const used = new Set(g); if (light >= 0) used.add(light); if (warm >= 0) used.add(warm);
    const order = [...used].sort((a, b) => lum(pal[a]) - lum(pal[b])).slice(0, 36), map = {}; order.forEach((v, i) => { map[v] = i; });
    const near = v => { const l = lab(pal[v]); let b = 0, bd = Infinity; order.forEach((o, i) => { const dd = d2(l, lab(pal[o])); if (dd < bd) { bd = dd; b = i; } }); return b; };
    let px = ''; for (let i = 0; i < g.length; i++) px += B36[map[g[i]] ?? near(g[i])];
    return { v: 1, size: S, ...(name ? { name } : {}), palette: order.map(v => hex(pal[v])), px, eyes: eyes || [], spark: spark || null, light: light >= 0 ? map[light] : -1, warm: warm >= 0 ? map[warm] : -1 };
  }

  // ---------- from words ----------
  const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const HAIR = /\b(hair|locks|curls|mane|fur|feathers)\b/, CLOTH = /\b(cloak|shirt|top|hoodie|jacket|robe|dress|coat|scarf|sweater|armou?r|cape|shawl)\b/, BACK = /\b(background|backdrop|behind|sky|night|forest|circuit|board|wall|room|sea|space|ruins?|garden|city)\b/, MARK = /\b(star|ember|flame|spark|sparkle|gem|heart|leaf|moon|sun|pendant|light)\b/;
  // the colour word nearest a noun in a comma- or and-separated phrase list
  function colourNear(text, re) {
    for (const part of String(text || '').toLowerCase().split(/[,.;\n]| and | with /)) if (re.test(part)) { const c = findColor(part); if (c) return c.hex; }
    return null;
  }
  function fromText(text, o = {}) {
    const t = String(text || '').toLowerCase(), S = 48, seed = hash(o.name || t || 'pet'), pick = (arr, k = 0) => arr[(seed >>> (k * 5)) % arr.length];
    const hairC = rgb(colourNear(t, HAIR) || pick(['#C9347F', '#5E3B26', '#E3C878', '#3D7BF2', '#C3CAD6', '#1B1E24', '#C4622D'], 1));
    const clothC = rgb(colourNear(t, CLOTH) || hex(mix(hairC, [40, 40, 60], 0.45)));
    const backC = rgb(colourNear(t, BACK) || pick(['#27408B', '#2F6B46', '#5B6B80', '#7A3F78'], 2));
    const markC = rgb(colourNear(t, MARK) || '#F2B13C');
    const skinC = rgb(/\b(dark|deep brown) skin\b/.test(t) ? '#8B5E3C' : /\b(tan|olive|brown) skin\b/.test(t) ? '#C99A6B' : /\b(pale|fair|moonlit)\b/.test(t) ? '#EBDDD8' : '#EFC2A5');
    const eyeC = rgb(colourNear(t, /\beyes?\b/) || '#3A4048');
    const long = !/\bshort\b/.test(t), wavy = /\b(wavy|curly|curls|wispy|wild|messy|windswept)\b/.test(t), mark = (t.match(MARK) || [])[1] || '';
    const scene = /\bcircuit|chip|tech|board\b/.test(t) ? 'circuit' : /\bforest|tree|wood|ruin|arch|garden|moss\b/.test(t) ? 'forest' : /\bnight|star|space|moon|sky\b/.test(t) ? 'night' : 'plain';
    const pal = [], ix = c => { const h = hex(c); let i = pal.findIndex(p => hex(p) === h); if (i < 0) i = pal.push(c.map(Math.round)) - 1; return i; };
    const sh = (c, k) => mix(c, [12, 14, 22], k), ti = (c, k) => mix(c, [255, 255, 255], k);
    const back = ix(sh(backC, 0.62)), back2 = ix(sh(backC, 0.42)), backHi = ix(backC), hair = ix(hairC), hairD = ix(sh(hairC, 0.38)), hairL = ix(ti(hairC, 0.25)), skin = ix(skinC), skinD = ix(sh(skinC, 0.2)),
      cloth = ix(clothC), clothD = ix(sh(clothC, 0.35)), eye = ix(eyeC), ink = ix(sh(skinC, 0.72)), lip = ix(mix(skinC, [190, 80, 90], 0.45)), light = ix(ti(markC, 0.7)), warm = ix(markC);
    const g = new Uint8Array(S * S).fill(back), set = (x, y, v) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < S && y < S) g[y * S + x] = v; }, rect = (x, y, w, h, v) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, v); };
    const blob = (cx, cy, rx, ry, v) => { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) set(x, y, v); };
    // the backdrop
    if (scene === 'circuit') { for (let i = 0; i < 7; i++) { const x = 3 + ((seed >>> i) % 6) + i * 7, y0 = (seed >>> (i + 3)) % 10, len = 14 + ((seed >>> (i * 2)) % 26); rect(x, y0, 1, len, back2); rect(x, y0 + len, 4, 1, back2); rect(x - 1, y0 + len - 1, 3, 3, backHi); set(x, y0 + len, back); } }
    else if (scene === 'forest') { for (let i = 0; i < 5; i++) { const x = 1 + i * 11 + ((seed >>> i) % 4); rect(x, 0, 3, S, back2); blob(x + 1, 6 + ((seed >>> (i + 2)) % 8), 6, 4, back2); } blob(39, 7, 3, 3, backHi); }
    else if (scene === 'night') { for (let i = 0; i < 14; i++) set((seed >>> i) % S, ((seed >>> (i + 7)) * 7) % 30, i % 3 ? back2 : backHi); blob(40, 7, 3, 3, backHi); }
    else rect(0, 34, S, 14, back2);
    // hair behind, shoulders, neck, head, hair in front
    const wave = y => (wavy ? Math.round(Math.sin(y / 2.2 + seed % 5) * 1.4) : 0);
    blob(24, 19, 13, 13, hairD);
    if (long) for (let y = 18; y < 40; y++) { rect(10 + wave(y), y, 6, 1, hairD); rect(32 - wave(y + 3), y, 6, 1, hairD); }
    for (let y = 37; y < S; y++) { const w = Math.min(21, 9 + (y - 37) * 3); rect(24 - w, y, w * 2, 1, y < 39 ? clothD : cloth); }
    for (let y = 40; y < S; y++) rect(24 - (y - 39), y, 1, 1, clothD), rect(23 + (y - 39), y, 1, 1, clothD);
    rect(21, 31, 6, 7, skinD); rect(21, 35, 6, 3, skin);
    blob(24, 21, 8.6, 10.4, skin); rect(16, 22, 1, 6, skinD); rect(31, 22, 1, 6, skinD); rect(20, 30, 8, 1, skinD);
    blob(24, 11.5, 10, 5.5, hair); rect(14, 12, 3, 9, hair); rect(31, 12, 3, 9, hair); rect(18, 9, 9, 1, hairL); rect(15, 13, 1, 5, hairL);
    if (long) for (let y = 20; y < 38; y++) { rect(12 + wave(y), y, 3, 1, hair); rect(33 - wave(y + 3), y, 3, 1, hair); if (y % 4 === 0) { set(13 + wave(y), y, hairL); set(34 - wave(y + 3), y, hairL); } }
    // the face: eyes 3x2 with a catch-light, brows, nose, mouth
    const eyes = [[18, 21, 3, 2], [27, 21, 3, 2]];
    for (const [ex, ey] of eyes) { rect(ex, ey, 3, 2, eye); set(ex + 1, ey, ink); set(ex + 2, ey, ix(ti(eyeC, 0.6))); rect(ex, ey - 2, 3, 1, hairD); }
    rect(24, 24, 1, 2, skinD); rect(22, 28, 5, 1, lip); set(21, 28, skinD); set(27, 28, skinD);
    // the mark at the chest
    const spark = /\b(no|without) (star|mark|spark)/.test(t) ? null : [24, 42];
    if (spark) { set(24, 42, light); if (mark === 'heart') { set(23, 41, warm); set(25, 41, warm); set(23, 42, warm); set(25, 42, warm); set(24, 43, warm); } else if (/ember|flame/.test(mark)) { set(24, 41, warm); set(24, 40, warm); set(23, 42, warm); set(25, 42, warm); set(24, 43, warm); } else { set(23, 42, warm); set(25, 42, warm); set(24, 41, warm); set(24, 43, warm); } }
    return pack(S, pal, g, eyes, spark, light, warm, o.name);
  }

  // ---------- drawing and the idle animation ----------
  // frame: { blink, spark: 0..3 }. The twinkle is square pixels in two palette colours: no glow.
  const TW = [[], [[0, -1], [1, 0], [0, 1], [-1, 0]], [[0, -1], [1, 0], [0, 1], [-1, 0], [0, -2], [2, 0], [0, 2], [-2, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]], [[0, -1], [1, 0], [0, 1], [-1, 0], [0, -2], [2, 0], [0, 2], [-2, 0], [0, -3], [3, 0], [0, 3], [-3, 0]]];
  const FRAMES = [{ spark: 0 }, { spark: 1 }, { spark: 2 }, { spark: 3 }, { spark: 2 }, { spark: 1 }, { spark: 0 }, { spark: 0, blink: true }];
  function grid(p, f = {}) {
    const S = p.size, g = new Uint8Array(S * S); for (let i = 0; i < g.length; i++) g[i] = B36.indexOf(p.px[i]);
    const at = (x, y) => g[clamp(y, 0, S - 1) * S + clamp(x, 0, S - 1)], set = (x, y, v) => { if (v >= 0 && x >= 0 && y >= 0 && x < S && y < S) g[y * S + x] = v; };
    if (f.blink && p.eyes) for (const [ex, ey, ew, eh] of p.eyes) {   // closed: skin from just under the eye, a lash line of the eye's darkest colour on the bottom row
      let dark = at(ex, ey), dl = 9; for (let j = 0; j < eh; j++) for (let i = 0; i < ew; i++) { const v = at(ex + i, ey + j), l = lum(rgb(p.palette[v])); if (l < dl) { dl = l; dark = v; } }
      const skin = at(ex + (ew >> 1), ey + eh + 1);
      for (let j = 0; j < eh; j++) for (let i = 0; i < ew; i++) set(ex + i, ey + j, j === eh - 1 ? dark : skin);
    }
    if (p.spark && p.light >= 0) {
      const [sx, sy] = p.spark, k = clamp(f.spark | 0, 0, 3);
      TW[k].forEach(([dx, dy], i) => set(sx + dx, sy + dy, k >= 2 && i < 4 ? p.light : p.warm));
      set(sx, sy, p.light);
    }
    return g;
  }
  function canvas(p, px, f) {
    const S = p.size, small = mk(S), x = small.getContext('2d'), im = x.createImageData(S, S), g = grid(p, f), pal = p.palette.map(rgb);
    for (let i = 0; i < g.length; i++) { const c = pal[g[i]] || pal[0]; im.data[i * 4] = c[0]; im.data[i * 4 + 1] = c[1]; im.data[i * 4 + 2] = c[2]; im.data[i * 4 + 3] = 255; }
    x.putImageData(im, 0, 0);
    const want = px || S * 4, out = mk(want), o = out.getContext('2d'); o.imageSmoothingEnabled = false; o.drawImage(small, 0, 0, want, want);
    return out;
  }
  const png = (p, px, f) => canvas(p, px, f).toDataURL('image/png');
  // the idle frames side by side (FRAMES), for a CSS steps() animation or to save
  function sheet(p, px) {
    const w = px || p.size * 4, s = mk(w * FRAMES.length, w), x = s.getContext('2d');
    FRAMES.forEach((f, i) => x.drawImage(canvas(p, w, f), i * w, 0));
    return { url: s.toDataURL('image/png'), frames: FRAMES.length, size: w };
  }
  const still = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off'; } catch { return false; } };
  // a living picture: twinkles every few seconds, blinks now and then. Still under reduced motion, paused when hidden.
  function mount(el, p, o = {}) {
    const size = o.size || 96, S = p.size, c = mk(S); c.className = 'pxl-pic'; c.style.width = c.style.height = size + 'px'; c.style.imageRendering = 'pixelated';
    c.setAttribute('role', 'img'); c.setAttribute('aria-label', (o.label || p.name || 'Portrait') + ', pixel art');
    el.textContent = ''; el.appendChild(c);
    const x = c.getContext('2d'), pal = p.palette.map(rgb);
    const paint = f => { const g = grid(p, f), im = x.createImageData(S, S); for (let i = 0; i < g.length; i++) { const k = pal[g[i]] || pal[0]; im.data[i * 4] = k[0]; im.data[i * 4 + 1] = k[1]; im.data[i * 4 + 2] = k[2]; im.data[i * 4 + 3] = 255; } x.putImageData(im, 0, 0); };
    let t = 0, dead = false, seq = [], next = 0; const f = { spark: 0, blink: false };
    paint(f);
    const step = () => {
      if (dead) return; if (!c.isConnected) { dead = true; return; }
      if (still() || document.hidden) { f.spark = 0; f.blink = false; paint(f); t = setTimeout(step, 1500); return; }
      if (!seq.length) {
        const now = Date.now();
        if (now >= next) { next = now + 2600 + Math.random() * 3200; seq = Math.random() < 0.4 && p.eyes && p.eyes.length ? [['blink', 150]] : p.spark ? [[1, 150], [2, 150], [3, 190], [2, 150], [1, 150]] : [['blink', 150]]; }
        else { t = setTimeout(step, Math.max(80, next - now)); return; }
      }
      const [k, ms] = seq.shift(); f.blink = k === 'blink'; f.spark = f.blink ? 0 : k; paint(f);
      t = setTimeout(() => { if (!seq.length) { f.blink = false; f.spark = 0; paint(f); } step(); }, ms);
    };
    next = Date.now() + (o.lively === false ? 1e12 : 900); if (o.lively !== false) t = setTimeout(step, 900);
    return { el: c, react(kind) { if (dead || still()) return; seq = kind === 'blink' ? [['blink', 150]] : [[1, 110], [2, 110], [3, 150], [2, 110], [1, 110]]; next = 0; clearTimeout(t); step(); }, stop() { dead = true; clearTimeout(t); } };
  }

  // ---------- notes, sharing, refining ----------
  // "Look" notes for a brain .md: the colours by name and the marks, in plain words
  function look(p, o = {}) {
    const S = p.size, cnt = new Array(p.palette.length).fill(0); for (const ch of p.px) cnt[B36.indexOf(ch)]++;
    const top = cnt.map((n, i) => [n, i]).sort((a, b) => b[0] - a[0]).slice(0, 6).map(([n, i]) => `${nameOf(p.palette[i])} ${p.palette[i]} (${Math.round(n / (S * S) * 100)}%)`);
    const seen = new Set(), names = top.filter(s => { const k = s.split(' #')[0]; if (seen.has(k)) return false; seen.add(k); return true; });
    return [`## Look`, ``, `- Picture: a ${S}x${S} pixel portrait in ${p.palette.length} flat colours${o.from ? `, made from ${o.from}` : ''}.`, `- Main colours: ${names.join(', ')}.`,
      p.spark && p.light >= 0 ? `- Mark: a small light at the chest (${nameOf(p.palette[p.warm])} ${p.palette[p.warm]}, ${nameOf(p.palette[p.light])} ${p.palette[p.light]}). It twinkles every few seconds.` : null,
      p.eyes && p.eyes.length ? `- Eyes: blink now and then.` : null, ...(o.motifs || []).map(m => `- ${m}`),
      `- Theme: the chat can wear these colours. Ask: "use your colours".`, ``].filter(x => x !== null).join('\n');
  }
  const encode = p => `PIXEL PORTRAIT v1 ${p.size} ${p.palette.join(',')} eyes=${(p.eyes || []).map(e => e.join('.')).join('/') || '-'} spark=${p.spark ? p.spark.join('.') : '-'} light=${p.light} warm=${p.warm}\n${p.px.match(new RegExp(`.{1,${p.size}}`, 'g')).join('\n')}\nEND PORTRAIT`;
  function decode(text) {
    const m = String(text || '').replace(/\r/g, '').match(/PIXEL PORTRAIT v1 (\d+) ([#0-9A-Fa-f,]+) eyes=(\S+) spark=(\S+) light=(-?\d+) warm=(-?\d+)\n([\s\S]*?)\nEND PORTRAIT/);
    if (!m) return null;
    const size = +m[1], palette = m[2].split(',').map(h => hex(rgb(h))), px = m[7].replace(/[^0-9a-z]/g, '');
    if (size < 8 || size > 64 || palette.length < 1 || palette.length > 36 || px.length !== size * size) return null;
    for (const ch of px) if (B36.indexOf(ch) >= palette.length) return null;
    const box = (s, n) => s.split('.').map(Number).filter(v => Number.isInteger(v) && v >= 0 && v < size).slice(0, n);
    const eyes = m[3] === '-' ? [] : m[3].split('/').map(s => box(s, 4)).filter(e => e.length === 4).slice(0, 2), sp = m[4] === '-' ? [] : box(m[4], 2);
    const li = +m[5], wa = +m[6], ok = v => v >= 0 && v < palette.length;
    return { v: 1, size, palette, px, eyes, spark: sp.length === 2 && ok(li) && ok(wa) ? sp : null, light: ok(li) ? li : -1, warm: ok(wa) ? wa : -1 };
  }
  // where a stronger AI helps: it reads the grid as text and returns a cleaner one in the same format, which decode() checks
  const refinePrompt = (p, note = '') => `This is a ${p.size}x${p.size} pixel-art profile picture as text. The first line lists the colours; each grid character is one pixel (0-9 then a-z index into that list).
Tidy it into clean, readable pixel art for a small round avatar: a clear face (eyes, brows, mouth), hair with two or three flat shades, a calm backdrop of at most three colours, no stray single pixels, no dithering, no gradients. Keep the same person, colours and size. You may change up to 8 colours in the list. Keep the eyes= and spark= positions true to your grid.${note ? '\nAlso: ' + note : ''}
Reply with only the block, from PIXEL PORTRAIT to END PORTRAIT.

${encode(p)}`;
  const refined = (text, name) => { const p = decode(text); if (p && name) p.name = name; return p; };

  window.TribePortrait = { color: { lab, unlab, hex, rgb, lum, mix }, fromImage, fromText, canvas, png, sheet, mount, look, encode, decode, refinePrompt, refined, nameOf, findColor, COLORS, FRAMES, grid };
})();
