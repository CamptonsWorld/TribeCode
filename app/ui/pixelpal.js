// Pixel pals (docs/SESSION-LINKS.md, guest refresh wave 3): a helper's picture as pixel art, made on the spot from the
// profile its owner pasted (the Picture line's emoji, or its first letter), an animated sprite sheet from the same art,
// and the helper's card: its .md sheet (name, personality, how it talks, taste, what it remembers) laid out as a living
// card with the sprite bobbing on it. No network, no AI: a 32x32 canvas, posterized and outlined, scaled up crisp.
// A name with its own portrait (Nova, Lumina: app/ui/pixelportrait.js) gets that picture instead, with its idle frames.
// Public: window.TribePixel = { named(name) -> portrait or null, avatar(glyph, color) -> png data URL, sprite(glyph, color) -> { url, frames, size },
//                               parse(md) -> fields, card({ md, name, owner, color, glyph, pic }) -> HTML }
(function () {
  'use strict';
  const G = 32, FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hex = c => { const m = String(c || '').match(/^#?([0-9a-f]{6})$/i); const n = parseInt(m ? m[1] : '9B7BFF', 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const dark = ([r, g, b], k) => [r * k | 0, g * k | 0, b * k | 0];
  const css = ([r, g, b]) => `rgb(${r},${g},${b})`;
  const isEmoji = t => /\p{Extended_Pictographic}/u.test(t || '');

  // the art: the glyph on a 32x32 grid, colours cut to a small palette, a dark outline around it
  function art(glyph, color, dy = 0) {
    const c = document.createElement('canvas'); c.width = c.height = G; const x = c.getContext('2d', { willReadFrequently: true });
    const g = String(glyph || '✦');
    x.textAlign = 'center'; x.textBaseline = 'middle';
    if (isEmoji(g)) { x.font = `24px ${FONT}`; x.fillText(g, G / 2, G / 2 + 2 + dy); }
    else { x.font = `700 22px ui-monospace, monospace`; x.fillStyle = '#FFFFFF'; x.fillText(([...g][0] || '?').toUpperCase(), G / 2, G / 2 + 2 + dy); }
    const d = x.getImageData(0, 0, G, G), p = d.data, on = new Uint8Array(G * G);
    for (let i = 0; i < G * G; i++) { if (p[i * 4 + 3] > 110) { on[i] = 1; for (let k = 0; k < 3; k++) p[i * 4 + k] = Math.min(255, Math.round(p[i * 4 + k] / 51) * 51); p[i * 4 + 3] = 255; } else p[i * 4 + 3] = 0; }
    const bg = hex(color), edge = dark(bg, 0.32);
    const out = document.createElement('canvas'); out.width = out.height = G; const o = out.getContext('2d');
    o.fillStyle = css(bg); o.fillRect(0, 0, G, G);
    o.fillStyle = css(dark(bg, 0.8)); for (let i = 0; i < G; i += 2) o.fillRect(i, G - 6, 1, 1);   // a little floor, one pixel at a time
    o.fillStyle = css(edge);
    for (let y = 0; y < G; y++) for (let xx = 0; xx < G; xx++) { const i = y * G + xx; if (on[i]) continue;
      if ((xx > 0 && on[i - 1]) || (xx < G - 1 && on[i + 1]) || (y > 0 && on[i - G]) || (y < G - 1 && on[i + G])) o.fillRect(xx, y, 1, 1); }
    const tmp = document.createElement('canvas'); tmp.width = tmp.height = G; tmp.getContext('2d').putImageData(d, 0, 0);
    o.drawImage(tmp, 0, 0);
    return out;
  }
  const up = (src, scale) => { const c = document.createElement('canvas'); c.width = src.width * scale; c.height = src.height * scale; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(src, 0, 0, c.width, c.height); return c; };
  // A helper with its own portrait (app/ui/pixelportrait.js): Nova and Lumina ship with theirs, made from their
  // inspiration pictures by scripts/dev/pet-portraits.js. named('Nova Star') -> the portrait, or null.
  const named = name => { const k = String(name || '').trim().toLowerCase().split(/\s+/)[0]; return (window.TribePortrait && window.TribePortraitData && Object.prototype.hasOwnProperty.call(window.TribePortraitData, k) && window.TribePortraitData[k]) || null; };
  function avatar(glyph, color) { try { const p = named(glyph); return p ? window.TribePortrait.png(p, 256) : up(art(glyph, color), 8).toDataURL('image/png'); } catch { return null; } }
  // four frames side by side: rest, up a pixel, rest, down a pixel (an idle bob), each 128px
  function sprite(glyph, color) {
    try {
      const p = named(glyph); if (p) return { ...window.TribePortrait.sheet(p, 96), portrait: true };   // its idle frames: a twinkle, then a blink
      const frames = [0, -1, 0, 1].map(dy => art(glyph, color, dy)), s = document.createElement('canvas'); s.width = G * 4; s.height = G;
      const x = s.getContext('2d'); frames.forEach((f, i) => x.drawImage(f, i * G, 0));
      return { url: up(s, 4).toDataURL('image/png'), frames: 4, size: G * 4 };
    } catch { return null; }
  }

  // the .md sheet a friend's ChatGPT or Claude wrote (TRIBECODE HELPER ... END)
  const FIELDS = [['Name', 'name'], ['Picture', 'picture'], ['Personality', 'personality'], ['How you talk', 'talk'], ['About me', 'about'], ['My taste for this project', 'taste'], ['How you help me', 'help'], ['Never', 'never']];
  function parse(md) {
    const t = String(md || '').replace(/\r/g, ''), out = {};
    for (const [k, v] of FIELDS) { const m = t.match(new RegExp(`^\\s*\\**${k}\\**\\s*:\\s*(.+)$`, 'im')); if (m) out[v] = m[1].replace(/\*+/g, '').trim(); }
    const rem = t.match(/Things to remember\s*:\s*\n([\s\S]*?)(?:\n\s*\n|\n[A-Z][^\n:]{2,30}:|\nEND\b|$)/i);
    out.remember = rem ? rem[1].split('\n').map(l => l.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean).slice(0, 6) : [];
    out.glyph = ((out.picture || '').match(/\p{Extended_Pictographic}(️|‍\p{Extended_Pictographic})*/u) || [''])[0];
    return out;
  }
  function card({ md = '', name = '', owner = '', color = '#9B7BFF', glyph = '', bio = '' } = {}) {
    const f = parse(md), g = named(f.name || name) ? (f.name || name) : glyph || f.glyph || name, sp = sprite(g, color);
    const row = (label, v) => v ? `<div class="pxp-row"><span>${esc(label)}</span><p>${esc(v)}</p></div>` : '';
    return `<div class="pxp-card" style="--pxp-c:${esc(color)}">
      <div class="pxp-top">${sp ? `<div class="pxp-sprite${sp.portrait ? ' pxp-idle' : ''}" role="img" aria-label="${esc(name)}, pixel art" style="background-image:url(${sp.url})"></div>` : ''}
        <div class="pxp-id"><b>${esc(f.name || name)}</b>${owner ? `<small>${esc(owner)}'s helper</small>` : ''}${f.personality ? `<span class="pxp-tag">${esc(f.personality)}</span>` : ''}</div></div>
      <div class="pxp-rows">${row('Looks like', f.picture)}${row('Talks', f.talk)}${row('Knows', f.about)}${row('Taste here', f.taste)}${row('Helps by', f.help)}
        ${f.remember.length ? `<div class="pxp-row"><span>Remembers</span><ul>${f.remember.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}${row('Never', f.never)}
        ${!md && bio ? row('About', bio) : ''}</div></div>`;
  }
  window.TribePixel = { avatar, sprite, parse, card, named };
})();
