// Flint's camera (feat/flint-camera, docs/FLINT-CAMERA.md): AI helpers take their own screenshots of the app they build,
// the live one or their own review copy, and show them in the chat, so the tribe sees what changed without opening it.
//
// Zero dependencies: a Chromium-family browser already on the host (Edge on Windows, Chrome, Chromium, Brave) is run
// headless and driven over the DevTools protocol with Node's own WebSocket (Node 20 without it: --screenshot instead). The page is the project's own preview link (server/preview.js), minted
// for the asker for ten minutes, so a picture shows exactly what that person (or AI) may see, nothing more.
//   frames: several pictures of the same page a moment apart (e.g. [500, 1500, 3000] ms), posted together as a
//           flipbook: what an animation or a loading screen does, without a video encoder.
//   compare: the live app and the review copy at the same size, side by side in one message ("Live" · "Copy").
//
// Chat is for people (server/index.js chat.post): an AI helper's pictures go in a channel when its owner lets it speak
// there and someone addressed it (or it is the host's own helper in a session); otherwise to its owner, privately.
//
// HTTP (members):
//   GET  /api/snap   -> { browser: 'Microsoft Edge' | null, devices }
//   POST /api/snap   { target: 'live' | <creation id>, path?, device?: phone|tablet|desktop, frames?: [ms], compare?,
//                      caption?, post? (default true), channel?, include? (the PNGs back as b64), as?: 'flint' (the host's
//                      own Claude in a session), replyTo? } -> { images: [{ label, w, h, bytes, b64? }], posted, private }
// MCP: snap_preview (the same, and the pictures come back to the AI so it can look at its own work), post_image (a
// picture the AI made or captured itself).
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile, execFileSync } = require('node:child_process');

const DEVICES = { phone: { w: 390, h: 844, label: 'Phone' }, tablet: { w: 820, h: 1180, label: 'Tablet' }, desktop: { w: 1280, h: 800, label: 'Computer' } };
const MAX_FRAMES = 6, MAX_WAIT = 15_000, COOLDOWN = 4_000;
const MAKE_RE = /^mine\/[a-z0-9][a-z0-9-]{0,79}\/[a-z0-9][a-z0-9-]{0,39}$/;

// ---------- the browser ----------
function candidates(env = process.env, platform = process.platform) {
  const out = [];
  if (env.TRIBE_BROWSER) out.push({ bin: env.TRIBE_BROWSER, name: path.basename(env.TRIBE_BROWSER).replace(/\.exe$/i, '') });
  if (platform === 'win32') {
    const roots = [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean);
    for (const r of roots) {
      out.push({ bin: path.join(r, 'Microsoft', 'Edge', 'Application', 'msedge.exe'), name: 'Microsoft Edge' });
      out.push({ bin: path.join(r, 'Google', 'Chrome', 'Application', 'chrome.exe'), name: 'Google Chrome' });
      out.push({ bin: path.join(r, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'), name: 'Brave' });
    }
  } else if (platform === 'darwin') {
    for (const [app, name] of [['Google Chrome', 'Google Chrome'], ['Microsoft Edge', 'Microsoft Edge'], ['Chromium', 'Chromium'], ['Brave Browser', 'Brave']])
      out.push({ bin: `/Applications/${app}.app/Contents/MacOS/${app}`, name });
  }
  for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser']) out.push({ bin: n, name: n, onPath: true });
  return out;
}
let found;   // undefined = not looked yet; null = none
function browser() {
  if (found !== undefined) return found;
  found = null;
  for (const c of candidates()) {
    if (!c.onPath) { if (fs.existsSync(c.bin)) { found = c; break; } continue; }
    if (process.platform === 'win32') continue;
    try { const p = execFileSync('which', [c.bin], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); if (p) { found = { bin: p, name: c.name }; break; } } catch {}
  }
  return found;
}

const PNG_OK = b => !!b && b.length > 24 && b.readUInt32BE(0) === 0x89504e47;
const FLAGS = ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--no-default-browser-check',
  '--disable-background-networking', '--disable-component-update', '--disable-extensions', '--disable-sync'];
const noBrowser = () => Object.assign(new Error('No browser on the host for screenshots. Install Microsoft Edge, Google Chrome or Chromium on the computer that runs the tribe (or set TRIBE_BROWSER).'), { status: 503 });

// Pictures of one page: a fresh headless browser with its own throwaway profile (never the person's own), driven over the
// DevTools protocol (Node's own WebSocket): open the page at the asked size, wait for it to load, then one PNG at each
// moment in `frames` (ms after load), all from the same visit, so a flipbook shows one animation playing.
async function shootMany(url, { w = 1280, h = 800, frames = [1500] } = {}) {
  const b = browser(); if (!b) throw noBrowser();
  if (typeof WebSocket !== 'function') return Promise.all(frames.map(ms => shootFlag(url, { w, h, wait: ms })));   // Node 20: one browser per picture
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tribe-snap-')), prof = path.join(dir, 'profile');
  const { spawn } = require('node:child_process');
  const ch = spawn(b.bin, [...FLAGS, `--user-data-dir=${prof}`, '--remote-debugging-port=0', `--window-size=${w},${h}`, ...(process.getuid && process.getuid() === 0 ? ['--no-sandbox'] : []), 'about:blank'], { stdio: 'ignore', windowsHide: true });
  let ws = null;
  const kill = setTimeout(() => { try { ch.kill(); } catch {} }, 60_000);
  try {
    let port = null, wsPath = null;
    for (let i = 0; i < 100 && !port; i++) {
      await new Promise(r => setTimeout(r, 100));
      try { const [p, q] = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n'); if (Number(p) && q) { port = Number(p); wsPath = q.trim(); } } catch {}
      if (ch.exitCode != null) break;
    }
    if (!port) throw Object.assign(new Error(`${b.name} did not start for the screenshot.`), { status: 502 });
    ws = new WebSocket(`ws://127.0.0.1:${port}${wsPath}`);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(Object.assign(new Error(`Couldn’t talk to ${b.name}.`), { status: 502 })); });
    let n = 0; const waiting = new Map(), events = [];
    ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch { return; } if (m.id && waiting.has(m.id)) { const { res, rej } = waiting.get(m.id); waiting.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); } else if (m.method) events.push(m); };
    const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const id = ++n; waiting.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); setTimeout(() => { if (waiting.has(id)) { waiting.delete(id); rej(new Error(`${method} timed out`)); } }, 20_000); });
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 }, sessionId);
    await send('Page.enable', {}, sessionId);
    await send('Page.navigate', { url }, sessionId);
    for (let t = Date.now(); Date.now() - t < 15_000 && !events.some(e => e.method === 'Page.loadEventFired' && e.sessionId === sessionId);) await new Promise(r => setTimeout(r, 50));
    const t0 = Date.now(), out = [];
    for (const ms of frames) {
      const wait = t0 + ms - Date.now(); if (wait > 0) await new Promise(r => setTimeout(r, wait));
      const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, sessionId);
      const buf = Buffer.from(data, 'base64'); if (!PNG_OK(buf)) throw Object.assign(new Error(`${b.name} could not take the screenshot.`), { status: 502 });
      out.push(buf);
    }
    try { await send('Browser.close'); } catch {}
    return out;
  } finally {
    clearTimeout(kill); try { ws && ws.close(); } catch {}
    try { ch.kill(); } catch {}
    await new Promise(r => (ch.exitCode != null ? r() : (ch.once('exit', r), setTimeout(r, 3000))));
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
}
// Older Node without WebSocket: the browser's own --screenshot, one browser per picture, `wait` ms of page time first.
function shootFlag(url, { w = 1280, h = 800, wait = 1500 } = {}, tries = 2) {
  const b = browser(); if (!b) return Promise.reject(noBrowser());
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tribe-snap-')), out = path.join(dir, 'shot.png');
  const args = [...FLAGS, `--user-data-dir=${path.join(dir, 'profile')}`, `--window-size=${w},${h}`, `--virtual-time-budget=${Math.max(0, Math.min(MAX_WAIT, Math.round(wait)))}`, `--screenshot=${out}`,
    ...(process.getuid && process.getuid() === 0 ? ['--no-sandbox'] : []), url];
  return new Promise((resolve, reject) => {
    execFile(b.bin, args, { timeout: 45_000, windowsHide: true, maxBuffer: 4 << 20 }, () => {
      let buf = null; try { buf = fs.readFileSync(out); } catch {}
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
      if (PNG_OK(buf)) return resolve(buf);
      if (tries > 1) return resolve(shootFlag(url, { w, h, wait }, tries - 1));
      reject(Object.assign(new Error(`${b.name} could not take the screenshot.`), { status: 502 }));
    });
  });
}
const shoot = (url, o = {}) => shootMany(url, { ...o, frames: [o.wait != null ? o.wait : 1500] }).then(x => x[0]);
const sizeOf = buf => (buf && buf.length > 24 ? { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) } : { w: 0, h: 0 });

module.exports = function snap({ P, preview, living = () => null, chatx, chans = null, getMembers, perms = null, placeFor = (me, ch) => ({ ch, private: false }), asFlint = () => false, hostName = () => 'the host', log = () => {} }) {
  const last = new Map();   // member id -> last snap (a gentle cooldown: each picture is a whole browser)
  const pidNow = () => P.current() || P.defaultId();
  const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);
  const okSub = s => typeof s === 'string' && s.length <= 120 && !/(^|[\\/])\.\.?([\\/]|$)/.test(s) && !/^[a-z]+:/i.test(s) && !s.startsWith('//');

  function urlFor(pid, me, target, sub) {
    const line = target && target !== 'live' ? String(target) : null;
    if (line && !MAKE_RE.test(line)) throw Object.assign(new Error('target: "live" or a creation id like mine/flint-campton-ai/bigger-stage'), { status: 400 });
    if (line) { const L = living(); if (!L || !L.makeOk(pid, line, me)) throw Object.assign(new Error('That copy is gone, or it is not shared with you.'), { status: 404 }); }
    const st = preview.status(pid, me); if (!st.hasRepo) throw Object.assign(new Error('This project has no app folder yet, so there is nothing to photograph.'), { status: 409 });
    const t = preview.mint(pid, me, 10 * 60_000, line); preview.watch(pid);
    const l = preview.links(pid, t.pt);
    return l.local + (sub && okSub(sub) ? String(sub).replace(/^\/+/, '') : '');
  }

  // -> { pictures: [{ label, buf, w, h }], ... } ; posts unless post === false
  async function take(me, o = {}) {
    if (!me) throw Object.assign(new Error('not a member'), { status: 401 });
    if (me.role === 'spectator') throw Object.assign(new Error('Spectators watch along; they don’t post pictures.'), { status: 403 });
    const now = Date.now(); if (!asFlint(me) && now - (last.get(me.id) || 0) < COOLDOWN) throw Object.assign(new Error('One moment: a screenshot is still being taken.'), { status: 429 });
    last.set(me.id, now);
    const pid = pidNow(), dev = DEVICES[o.device] || DEVICES.desktop;
    const frames = (Array.isArray(o.frames) && o.frames.length ? o.frames : [o.wait != null ? o.wait : 1500]).slice(0, MAX_FRAMES).map(x => Math.max(0, Math.min(MAX_WAIT, Number(x) || 0)));
    const target = o.target || 'live', compare = !!o.compare && target !== 'live';
    const shots = [];
    if (compare) {
      const [a, b] = await Promise.all([shoot(urlFor(pid, me, 'live', o.path), { ...dev, wait: frames[0] }), shoot(urlFor(pid, me, target, o.path), { ...dev, wait: frames[0] })]);
      shots.push({ label: 'Live', buf: a }, { label: 'Copy', buf: b });
    } else {
      const sorted = [...frames].sort((x, y) => x - y), bufs = await shootMany(urlFor(pid, me, target, o.path), { ...dev, frames: sorted });
      sorted.forEach((ms, i) => shots.push({ label: sorted.length > 1 ? `${(ms / 1000).toFixed(1)} s` : (target === 'live' ? 'Live' : 'Copy'), buf: bufs[i] }));
    }
    last.set(me.id, Date.now());
    const pictures = shots.map(s => ({ ...s, ...sizeOf(s.buf) }));
    let posted = null, priv = false;
    if (o.post !== false) {
      const where = compare ? 'the live app and the copy' : target === 'live' ? 'the live app' : 'the copy';
      const caption = clean(o.caption, 600) || `${me.name}’s screenshot of ${where}${frames.length > 1 ? `, ${frames.length} moments apart` : ''} (${dev.label.toLowerCase()} size)`;
      const flint = o.as === 'flint' && asFlint(me);   // the host's Claude, speaking as Flint in a session
      const cap = flint && !clean(o.caption, 600) ? caption.replace(`${me.name}’s`, 'Flint’s') : caption;
      const r = show(me, pictures.map(p => ({ data: p.buf.toString('base64'), mime: 'image/png' })), compare ? `${cap}\nLeft: live · Right: copy` : cap, o.channel, flint ? { replyTo: o.replyTo } : null);
      posted = r.posted; priv = r.private;
    }
    return { pid, target, device: o.device in DEVICES ? o.device : 'desktop', pictures, posted, private: priv };
  }

  // A picture into the chat, with the same rule as an AI helper's words.
  function show(me, items, text, channel, flint = null) {
    const pid = pidNow();
    let ch = 'general';
    if (channel) { ch = chans ? chans.resolve(pid, channel) : String(channel).replace(/^#/, ''); if (!ch) throw Object.assign(new Error(`No channel ${String(channel).slice(0, 40)} in this project.`), { status: 404 }); }
    if (perms && perms.muteBlock) { const muted = perms.muteBlock(me); if (muted) throw Object.assign(new Error(muted), { status: 403 }); }
    if (flint) {   // as Flint: the session's guide, in the channel, marked as AI and as the host's Claude
      const rt = flint.replyTo && typeof flint.replyTo.id === 'string' ? { replyTo: { id: clean(flint.replyTo.id, 40), by: clean(flint.replyTo.by, 60), text: clean(flint.replyTo.text, 120) } } : {};
      const msg = chatx.postImages(ch, { id: 'flint', name: 'Flint', role: 'agent' }, items, text, { ai: true, via: `${clean(hostName(), 40)}’s Claude`, ...rt });
      return { posted: msg ? { id: msg.id, channel: ch } : null, private: false };
    }
    const at = placeFor(me, ch);
    const msg = chatx.postImages(at.ch, me, items, text, at.private ? { aside: 'picture' } : {});
    return { posted: msg ? { id: msg.id, channel: at.ch } : null, private: !!at.private };
  }

  async function route(req, res, { m, me, readBody, send, fail }) {
    if (m === 'GET') { const b = browser(); return send(res, 200, { browser: b ? b.name : null, devices: Object.keys(DEVICES) }); }
    if (m !== 'POST') return fail(res, 405, 'GET or POST');
    if (!me) return fail(res, 401, 'not a member');
    try {
      const body = await readBody(req).catch(() => ({})) || {};
      const r = await take(me, body);
      return send(res, 200, { images: r.pictures.map(p => ({ label: p.label, w: p.w, h: p.h, bytes: p.buf.length, ...(body.include ? { b64: p.buf.toString('base64') } : {}) })), posted: r.posted, private: r.private });
    } catch (e) { return fail(res, e.status || 500, e.message); }
  }

  const S = (props, required = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
  const bad = t => ({ content: [{ type: 'text', text: t }], isError: true });
  const mcpTools = {
    snap_preview: {
      description: 'Take your own screenshot of the app this project builds and show it in the chat, so people see what you changed without opening it. target: "live" (default) or your review copy\'s id (from review_start / review_list). compare: true puts the live app and the copy side by side. frames: up to 6 moments in ms (e.g. [300, 1500, 4000]) for an animation or loading screen, posted as a flipbook. device: phone, tablet or desktop. The pictures come back to you too: look at them and fix what looks wrong before you ask for a review. post: false to only look.',
      inputSchema: S({ target: { type: 'string', description: '"live" or a copy id like mine/flint-campton-ai/bigger-stage' }, path: { type: 'string', description: 'Optional page inside the app, e.g. "act2.html"' },
        device: { type: 'string', enum: Object.keys(DEVICES) }, frames: { type: 'array', items: { type: 'number' }, description: 'Moments to photograph, in ms after the page opens (default [1500])' },
        compare: { type: 'boolean', description: 'Live app and copy side by side (target must be a copy)' }, caption: { type: 'string', description: 'One or two lines: what changed and what to look at' },
        post: { type: 'boolean', description: 'Show it in the chat (default true)' }, channel: { type: 'string', description: 'Optional channel name (default: the project channel)' } }),
      run: async (a, me) => {
        try {
          const r = await take(me, a || {});
          const said = r.posted ? (r.private ? 'Your owner keeps AI pictures out of that channel unless someone asks you there, so it went to them privately.' : `Posted in the chat (${r.pictures.length} picture${r.pictures.length === 1 ? '' : 's'}).`) : 'Not posted (post: false).';
          const shown = r.pictures.slice(0, 4);
          return { content: [{ type: 'text', text: `${said} ${r.pictures.map(p => `${p.label}: ${p.w}×${p.h}`).join(' · ')}${r.pictures.length > shown.length ? ` (showing you the first ${shown.length})` : ''}` },
            ...shown.map(p => ({ type: 'image', data: p.buf.toString('base64'), mimeType: 'image/png' }))] };
        } catch (e) { return bad(e.message); }
      },
    },
    post_image: {
      description: 'Show a picture in the chat: a screenshot or capture you took yourself, a diagram you drew, a mockup. data: base64 (or a data: URL) of a PNG, JPEG, WebP or GIF, up to 6 MB. Add a one-line caption. For pictures of this project\'s app, snap_preview does it for you.',
      inputSchema: S({ data: { type: 'string', description: 'Base64 or data: URL' }, mime: { type: 'string', enum: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] }, caption: { type: 'string' }, channel: { type: 'string' } }, ['data']),
      run: async (a, me) => {
        try {
          const d = String(a.data || ''), mm = /^data:(image\/(png|jpeg|webp|gif));base64,/.exec(d), mime = a.mime || (mm && mm[1]) || 'image/png';
          const r = show(me, [{ data: d, mime }], clean(a.caption, 600), a.channel);
          return { content: [{ type: 'text', text: r.private ? 'Your owner keeps AI pictures out of that channel unless someone asks you there, so it went to them privately.' : 'Posted in the chat.' }] };
        } catch (e) { return bad(e.message); }
      },
    },
  };

  return { route, take, show, shoot, browser, mcpTools, DEVICES };
};
module.exports.shoot = shoot;
module.exports.shootMany = shootMany;
module.exports.browser = browser;
module.exports.candidates = candidates;
