// Desk pet (docs/DESK-PET-PLAN.md): a small standalone agent chat. A pixel pet with a face you choose, a brain you plug
// in, and a chat whose look it can change when you ask. Everything stays on this device (localStorage); nothing is sent
// anywhere unless you pick a brain that needs it. Works with no AI: the pet's own commands answer first.
//   deskpet.html          the chat window (pet in the header, chats and folders in the rail)
//   deskpet.html?pet=1    only the pet: a small always-on-top window in the desktop app; press it to open the chat
// The window design follows Lens Chat (docs/DESIGN-PHILOSOPHY-WINDOWS.md).
// Public: window.TribeDeskPet = { themeFrom, command, state, open }
(function () {
  'use strict';
  const T = window.TribePortrait, K = T.color, KEY = 'tribe.deskpet.v1', KEYS = 'tribe.deskpet.key';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const tauri = () => window.__TAURI__ || null;
  const PET_ONLY = /[?&]pet=1\b/.test(location.search);
  const I = {   // 1.6px line icons
    rail: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>', plus: '<path d="M12 5v14M5 12h14"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>',
    send: '<path d="M12 19V5M5 12l7-7 7 7"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', chev: '<path d="m9 6 6 6-6 6"/>',
    doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>', more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    pin: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>', back: '<path d="m15 6-6 6 6 6"/>', chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  };
  const ico = k => `<svg class="dp-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>`;

  // ---------- what is kept (this device only) ----------
  const DATA = window.TribePortraitData || {};
  const fresh = () => ({ v: 1, pet: { name: 'Nova', about: '', portrait: DATA.nova || T.fromText('magenta wavy hair, gold star, blue circuit board', { name: 'Nova' }), md: '', remember: [] },
    brain: { kind: 'none', app: 'chatgpt', local: { url: 'http://localhost:11434', model: '' }, key: { provider: 'anthropic', model: '', url: '' } },
    theme: { accent: null, tint: null, tone: 'dark', size: 1 }, keep: true, folders: [], chats: [], docs: [], cur: '' });
  let S = fresh(), mem = {};   // mem: this run only (the view, drafts)
  function load() {
    try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && d.v === 1) { const f = fresh(); S = { ...f, ...d, pet: { ...f.pet, ...d.pet }, brain: { ...f.brain, ...d.brain, local: { ...f.brain.local, ...(d.brain || {}).local }, key: { ...f.brain.key, ...(d.brain || {}).key } }, theme: { ...f.theme, ...d.theme } }; } } catch {}
    for (const k of ['folders', 'chats', 'docs']) if (!Array.isArray(S[k])) S[k] = [];
    if (!S.pet.portrait || !S.pet.portrait.px) S.pet.portrait = fresh().pet.portrait;
    if (!Array.isArray(S.pet.remember)) S.pet.remember = [];
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S.keep ? S : { ...S, chats: S.chats.map(c => ({ ...c, msgs: [] })) })); return true; }
    catch { toast('This device is out of room for the pet. Export your chats, then delete some.'); return false; }
  }
  const key = { get: () => { try { return localStorage.getItem(KEYS) || ''; } catch { return ''; } }, set: v => { try { v ? localStorage.setItem(KEYS, v) : localStorage.removeItem(KEYS); } catch {} } };
  const chat = () => S.chats.find(c => c.id === S.cur) || null;
  function newChat(title) { const c = { id: uid(), title: title || '', folder: '', at: Date.now(), msgs: [] }; S.chats.unshift(c); S.cur = c.id; mem.view = 'chat'; return c; }

  // ---------- the look: a theme is three things (an accent, a tint for the surfaces, dark or light) ----------
  const ratio = (a, b) => { const x = K.lum(K.rgb(a)), y = K.lum(K.rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const shade = (hexc, L, cmax) => { const l = K.lab(K.rgb(hexc)), c = Math.hypot(l[1], l[2]) || 1, k = Math.min(c, cmax) / c; return K.hex(K.unlab([L, l[1] * k, l[2] * k])); };
  // the same colour, lighter or darker until text in it reads on a surface (4.5:1)
  function readable(hexc, on) {
    const l = K.lab(K.rgb(hexc)), up = K.lum(K.rgb(on)) < 0.4; let out = hexc;
    for (let i = 0; i < 24 && ratio(out, on) < 4.5; i++) { l[0] = Math.max(0, Math.min(1, l[0] + (up ? 0.03 : -0.03))); out = K.hex(K.unlab(l)); }
    return out;
  }
  function themeVars(t) {
    const v = {}, light = t.tone === 'light';
    if (t.tint) { const L = light ? [0.965, 0.995, 0.94, 0.885] : [0.2, 0.245, 0.285, 0.34], c = light ? 0.014 : 0.03; ['--canvas', '--surface', '--surface-2', '--edge'].forEach((k, i) => { v[k] = shade(t.tint, L[i], c); }); v['--page'] = v['--canvas']; v['--border'] = v['--edge']; }
    if (t.accent) {
      const surf = v['--surface'] || (light ? '#FFFFFF' : '#1B2028');   // the token values of --surface, only to measure contrast against
      v['--dp-accent'] = t.accent; v['--dp-on-accent'] = ratio('#FFFFFF', t.accent) >= 4.5 ? '#FFFFFF' : ratio('#12151A', t.accent) >= ratio('#FFFFFF', t.accent) ? '#12151A' : '#FFFFFF';
      v['--dp-accent-ink'] = readable(t.accent, surf);
    }
    v['--dp-fs'] = [13.5, 14.5, 16][t.size == null ? 1 : t.size] + 'px';
    return v;
  }
  const VARS = ['--canvas', '--page', '--surface', '--surface-2', '--edge', '--border', '--dp-accent', '--dp-on-accent', '--dp-accent-ink', '--dp-fs'];
  function applyTheme() {
    const b = document.body, v = themeVars(S.theme);
    b.classList.toggle('light', S.theme.tone === 'light'); b.classList.toggle('dark', S.theme.tone !== 'light');
    for (const k of VARS) v[k] ? b.style.setProperty(k, v[k]) : b.style.removeProperty(k);
  }
  // the picture's own colours: its strongest colour as the accent, its most common dark one as the tint
  function petColours(p) {
    const cnt = new Array(p.palette.length).fill(0); for (const ch of p.px) cnt[parseInt(ch, 36)]++;
    let acc = p.palette[0], best = -1, tint = p.palette[0], tb = -1;
    p.palette.forEach((h, i) => { const l = K.lab(K.rgb(h)), c = Math.hypot(l[1], l[2]), share = cnt[i] / p.px.length; const a = c * (0.4 + Math.min(share, 0.15) * 4) * (l[0] > 0.35 && l[0] < 0.85 ? 1 : 0.4); if (a > best) { best = a; acc = h; } const tt = share * (l[0] < 0.5 ? 1 : 0.3) * (0.3 + c * 6); if (tt > tb) { tb = tt; tint = h; } });
    const l = K.lab(K.rgb(acc)), c = Math.hypot(l[1], l[2]) || 1, k = Math.min(0.19, Math.max(c * 1.35, 0.12)) / c;   // lift it into a clear mid tone: a portrait's strongest colour is often dark
    return { accent: K.hex(K.unlab([Math.min(0.72, Math.max(0.58, l[0])), l[1] * k, l[2] * k])), tint };
  }
  // "make it moss green", "go light", "use your colours", "bigger text", "reset the look" -> { theme, say } or null.
  // Only when the words ask for a change: "what does a blue whale eat" is a question, not a theme.
  const ASK = /^(please\s+)?(can you\s+|could you\s+)?((make|turn|paint|set|change|switch)\s+(it|this|the chat|the theme|the look|everything|the app|the window|the buttons?|the bubbles?|the background|the accent|the colou?rs?|the text|the font|to)\b|(theme|look)\s*:?\s+\S|(reset|go|try|use|i want|i'd like|let'?s (go|try|use))\s+\S+(\s+\S+){0,3}$)|\b(bigger|larger|smaller)\s+(text|font)\b|\b(text|font)\s+(bigger|larger|smaller)\b/i;
  function themeFrom(text, cur, portrait) {
    const t = String(text || '').toLowerCase().trim(), th = { ...cur };
    if (!ASK.test(t)) return null;
    if (/\b(reset|default|normal|original|plain)\b/.test(t) && /\b(theme|look|colou?rs?|it|back)\b/.test(t)) return { theme: { accent: null, tint: null, tone: 'dark', size: 1 }, say: 'Back to the plain look.' };
    if (/\b(your|my|[a-z]+'s)\s+(own\s+)?colou?rs\b/.test(t) && portrait) { const c = petColours(portrait); return { theme: { ...th, ...c }, say: `Done. The chat now wears my colours: ${T.nameOf(c.accent)} on ${T.nameOf(c.tint)}.` }; }
    const said = [];
    let rest = t;   // "light" and "dark" alone are the tone; "light blue" is a colour
    const LIGHT = /\b(light|day|bright) (mode|theme|look)\b|\b(go|switch to|make it|turn it|try) (light|bright|white)(?! (blue|green|pink|grey|gray|purple|red|orange|yellow|teal))\b/, DARK = /\b(dark|night) (mode|theme|look)\b|\b(go|switch to|make it|turn it|try) (dark|black)(?! (blue|green|pink|grey|gray|purple|red|orange|yellow|teal))\b/;
    if (LIGHT.test(t)) { th.tone = 'light'; said.push('light'); rest = rest.replace(LIGHT, ' '); }
    else if (DARK.test(t)) { th.tone = 'dark'; said.push('dark'); rest = rest.replace(DARK, ' '); }
    if (/\b(bigger|larger)\b.*\b(text|font|words|letters)\b|\b(text|font|words|letters)\b.*\b(bigger|larger)\b/.test(t)) { th.size = Math.min(2, (th.size == null ? 1 : th.size) + 1); said.push('bigger text'); }
    else if (/\bsmaller\b.*\b(text|font|words|letters)\b|\b(text|font|words|letters)\b.*\bsmaller\b/.test(t)) { th.size = Math.max(0, (th.size == null ? 1 : th.size) - 1); said.push('smaller text'); }
    const c = T.findColor(rest);
    if (c) {
      const only = /\b(button|buttons|accent|bubble|bubbles|highlight|send)\b/.test(t) ? 'accent' : /\b(background|backdrop|window|surface|surfaces|panel|panels)\b/.test(t) ? 'tint' : '';
      if (only !== 'tint') th.accent = c.hex; if (only !== 'accent') th.tint = c.hex;
      said.push(only === 'accent' ? `${c.name} buttons and bubbles` : only === 'tint' ? `a ${c.name} tint behind everything` : c.name);
    }
    if (/\b(calmer|softer|quieter|muted)\b/.test(t) && th.accent) { th.accent = shade(th.accent, K.lab(K.rgb(th.accent))[0], 0.07); said.push('calmer'); }
    if (!said.length) return null;
    return { theme: th, say: `Done: ${said.join(', ')}.` };
  }

  // ---------- brains ----------
  const TIER = { none: 'No AI', local: 'On this computer', relay: 'Pasted by you', key: 'Your key' };
  const APPS = { chatgpt: 'ChatGPT', claude: 'Claude' };
  const PROV = { anthropic: { label: 'Claude', model: 'claude-haiku-5-5', ph: 'sk-ant-…' }, openai: { label: 'ChatGPT', model: 'gpt-5-mini', ph: 'sk-…' }, custom: { label: 'Another service', model: '', ph: 'Key (if it needs one)' } };
  const brainLine = () => { const b = S.brain; return b.kind === 'local' ? `Thinks on this computer${b.local.model ? ' · ' + b.local.model : ''}` : b.kind === 'relay' ? `Thinks through your ${APPS[b.app] || 'AI'}, by copy and paste` : b.kind === 'key' ? `Thinks with your ${PROV[b.key.provider].label} key` : 'No AI · everything stays here'; };
  function persona() {
    const p = S.pet;
    return [`You are ${p.name}, a small desktop companion who lives in a chat window on the person's own computer.`, p.about ? `About you: ${p.about}` : '', p.md ? `Your personality notes:\n${p.md.slice(0, 6000)}` : '',
      p.remember.length ? `Things you were asked to remember:\n${p.remember.map(x => '- ' + x).join('\n')}` : '',
      'Talk plainly and briefly, like a friend. No exclamation marks. Say so when you do not know.',
      'You can change this chat\'s look. Only when asked, end your reply with one line: THEME: accent=#RRGGBB; tint=#RRGGBB; tone=dark (or light). Leave out the parts you are not changing.'].filter(Boolean).join('\n\n');
  }
  async function post(url, headers, body, ms = 60000) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { method: 'POST', signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(clip((d.error && (d.error.message || d.error)) || `It answered ${r.status}`, 160));
      return d;
    } catch (e) { throw new Error(e.name === 'AbortError' ? 'It took too long to answer.' : e.message === 'Failed to fetch' ? 'Could not reach it.' : e.message); }
    finally { clearTimeout(t); }
  }
  // messages: [{ role: 'user' | 'assistant', content }]
  async function think(system, messages) {
    const b = S.brain;
    if (b.kind === 'local') {
      if (!b.local.model) throw new Error('Pick a model in Brain settings first.');
      const d = await post(b.local.url.replace(/\/+$/, '') + '/api/chat', {}, { model: b.local.model, stream: false, messages: [{ role: 'system', content: system }, ...messages] }, 120000);
      return String((d.message && d.message.content) || '').trim();
    }
    if (b.kind === 'key') {
      const k = key.get(), p = b.key.provider, model = b.key.model || PROV[p].model;
      if (p === 'anthropic') { if (!k) throw new Error('Add your key in Brain settings first.'); const d = await post('https://api.anthropic.com/v1/messages', { 'x-api-key': k, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, { model, max_tokens: 1000, system, messages }); return (d.content || []).filter(x => x.type === 'text').map(x => x.text).join('').trim(); }
      const base = p === 'openai' ? 'https://api.openai.com/v1' : String(b.key.url || '').replace(/\/+$/, '');
      if (p === 'openai' && !k) throw new Error('Add your key in Brain settings first.');
      if (!/^https?:\/\//.test(base)) throw new Error('Add the service\'s address in Brain settings first.');
      if (!model) throw new Error('Add the model\'s name in Brain settings first.');
      const d = await post(base + '/chat/completions', k ? { Authorization: 'Bearer ' + k } : {}, { model, messages: [{ role: 'system', content: system }, ...messages] });
      return String((d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '').trim();
    }
    return '';
  }
  // a model only proposes a look; the same rules check it
  function takeTheme(text) {
    const m = String(text).match(/^\s*THEME:\s*(.+)$/im); if (!m) return { text, theme: null };
    const th = {}, a = m[1].match(/accent\s*=\s*(#[0-9a-f]{6})\b/i), ti = m[1].match(/tint\s*=\s*(#[0-9a-f]{6})\b/i), to = m[1].match(/tone\s*=\s*(dark|light)\b/i);
    if (a) th.accent = a[1].toUpperCase(); if (ti) th.tint = ti[1].toUpperCase(); if (to) th.tone = to[1].toLowerCase();
    return { text: String(text).replace(m[0], '').trim(), theme: Object.keys(th).length ? th : null };
  }

  // ---------- commands and the pet's own answers (no AI) ----------
  const CMDS = [['/help', 'What I can do'], ['/new', 'Start a new chat'], ['/theme', 'Change the look: /theme moss green'], ['/name', 'Rename me: /name Lumina'], ['/remember', 'Keep a note about you'], ['/forget', 'Forget every note'],
    ['/doc', 'Save my last answer as a document: /doc Title'], ['/design', 'Start a design document: /design a reading app'], ['/folder', 'Put this chat in a folder: /folder Ideas'], ['/export', 'Save this chat as a file'], ['/clear', 'Empty this chat'], ['/brain', 'Open Brain settings'], ['/look', 'My colours and marks']];
  const HELP = () => `Here is what I can do with no AI at all:\n- Change the look: say "make it moss green", "go light", "use your colours" or "reset the look".\n- Remember things: "remember I like short answers". Ask "what do you remember?" or say "forget everything".\n- Keep chats apart: New chat, and folders in the list on the left.\n- Write things down: /doc saves my last answer, /design starts a design document.\n- Type / to see every command.\n\nFor real conversation, give me a brain in Settings: a model on this computer, your own ChatGPT or Claude by copy and paste, or your own key.`;
  function designDoc(about) {
    const th = S.theme, pc = petColours(S.pet.portrait), acc = th.accent || pc.accent, tint = th.tint || pc.tint;
    return `# ${about}: design notes\n\nStarted ${new Date().toLocaleDateString()} with ${S.pet.name}.\n\n## What it is for\nOne paragraph: who uses it, at what moment, and why it matters.\n\n## How it should feel\nCalm, clear, a little warm. Three words of your own:\n- \n- \n- \n\n## Colours\n- Accent: ${T.nameOf(acc)} ${acc} (buttons and the one thing that is on)\n- Tint: ${T.nameOf(tint)} ${tint} (a quiet wash behind everything)\n- Surfaces: flat, with 1px lines. Depth from lighter and darker steps, not shadows.\n\n## Type\nOne rounded sans (Inter). Big clear titles, body text at 1.6 line height, about 65 characters a line.\n\n## The parts\n1. \n2. \n3. \n\n## The first screen\nWhat a new person sees, and the one main button.\n\n## Open questions\n- \n`;
  }
  const say = (t, extra = {}) => ({ r: 'pet', t, at: Date.now(), tier: 'none', ...extra });
  function setTheme(th, text) { const prev = { ...S.theme }; S.theme = { ...S.theme, ...th }; applyTheme(); return say(text, { undo: prev }); }
  // returns a pet message when the pet can answer by itself, else null (then a brain answers, if there is one)
  function command(text) {
    const t = text.trim(), c = chat(), m = t.match(/^\/(\w+)\s*([\s\S]*)$/), arg = m ? m[2].trim() : '';
    if (m) {
      switch (m[1].toLowerCase()) {
        case 'help': return say(HELP());
        case 'new': newChat(clip(arg, 60)); return { nav: true };
        case 'theme': { const r = themeFrom('make it ' + arg, S.theme, S.pet.portrait); return r ? setTheme(r.theme, r.say) : say('Tell me a colour or a mood: /theme moss green, /theme light, /theme your colours, /theme reset.'); }
        case 'name': if (!arg) return say('What should I be called? /name Lumina'); S.pet.name = clip(arg, 24); return say(`${S.pet.name} it is.`, { redraw: true });
        case 'remember': if (!arg) return say('What should I remember? /remember I like short answers'); S.pet.remember.push(clip(arg, 200)); S.pet.remember = S.pet.remember.slice(-40); return say('Noted. It is in my notes on this device only.');
        case 'forget': { const n = S.pet.remember.length; S.pet.remember = []; return say(n ? `Forgotten: ${n} note${n === 1 ? '' : 's'}.` : 'I had no notes about you.'); }
        case 'doc': { const last = [...(c ? c.msgs : [])].reverse().find(x => x.r === 'pet' && x.tier !== 'none') || [...(c ? c.msgs : [])].reverse().find(x => x.r === 'pet'); const d = { id: uid(), title: clip(arg, 60) || 'Notes', text: last ? last.t : '', at: Date.now() }; S.docs.unshift(d); return say(`Saved as "${d.title}".`, { doc: d.id, redraw: true }); }
        case 'design': { const about = clip(arg, 60) || 'A new idea', d = { id: uid(), title: about, text: designDoc(about), at: Date.now() }; S.docs.unshift(d); return say(`I started a design document for "${about}" with our colours in it. Fill in the blanks, or give me a brain and ask me to.`, { doc: d.id, redraw: true }); }
        case 'folder': { if (!arg) return say('Which folder? /folder Ideas'); if (!c) return say('Open a chat first.'); const name = clip(arg, 30); let f = S.folders.find(x => x.name.toLowerCase() === name.toLowerCase()); if (!f) { f = { id: uid(), name, open: true }; S.folders.push(f); } c.folder = f.id; f.open = true; return say(`This chat is in "${f.name}" now.`, { redraw: true }); }
        case 'export': if (c) download(`${(c.title || 'chat').replace(/[^\w -]+/g, '').trim() || 'chat'}.md`, chatMd(c)); return say(c && c.msgs.length ? 'Saved this chat as a file.' : 'There is nothing in this chat yet.');
        case 'clear': if (c && c.msgs.length) { const was = c.msgs; c.msgs = []; setTimeout(() => toast('Chat emptied.', () => { c.msgs = was; save(); draw(); })); } return { nav: true };
        case 'brain': mem.view = 'settings'; mem.open = 'brain'; return { nav: true };
        case 'look': return say(T.look(S.pet.portrait).replace(/^## Look\n\n/, '').trim());
        default: return say(`I don't know /${m[1]}. Type / to see what I know.`);
      }
    }
    const l = t.toLowerCase();
    const th = themeFrom(t, S.theme, S.pet.portrait); if (th) return setTheme(th.theme, th.say);
    let r;
    if ((r = t.match(/^(?:please\s+)?remember\s+(?:that\s+)?(.{3,})$/i))) { S.pet.remember.push(clip(r[1], 200)); S.pet.remember = S.pet.remember.slice(-40); return say('Noted. It is in my notes on this device only.'); }
    if (/^forget (everything|it all|all( of it)?)\b/.test(l)) return command('/forget');
    if (/\bwhat do you (remember|know)( about me)?\b/.test(l)) return say(S.pet.remember.length ? 'This is everything I keep about you:\n' + S.pet.remember.map(x => '- ' + x).join('\n') + '\n\nSay "forget everything" to clear it.' : 'Nothing yet. Say "remember ..." and I will keep it on this device.');
    if ((r = t.match(/^(?:call yourself|your name is|i(?:'ll| will) call you)\s+(.{1,24})$/i))) return command('/name ' + r[1].replace(/[.!]+$/, ''));
    if (/^(help|what can you do|what do you do|commands)\??$/.test(l)) return say(HELP());
    if ((r = t.match(/^(?:start|make|write|create)\s+(?:a\s+)?design (?:doc|document|notes)\s*(?:for|about|on)?\s*(.*)$/i))) return command('/design ' + r[1]);
    if (/^(new chat|start a new chat)$/.test(l)) return command('/new');
    if (S.brain.kind !== 'none') return null;
    if (/^(hi|hello|hey|yo|good (morning|evening|afternoon))\b/.test(l)) return say(`Hello. I'm ${S.pet.name}. I can change how this chat looks, keep notes and documents, and with a brain I can really talk. Try "make it moss green".`);
    if (/\bwho are you\b|\babout you\b/.test(l)) return say(`I'm ${S.pet.name}${S.pet.about ? ': ' + S.pet.about : ', your desk pet'}. I live on this device and nothing you write here leaves it.`);
    if (/\b(time|date|day is it)\b/.test(l)) return say(`It is ${new Date().toLocaleString([], { weekday: 'long', hour: 'numeric', minute: '2-digit', month: 'long', day: 'numeric' })}.`);
    return say('I can\'t answer that by myself: I have no brain connected, only my own short list of tricks. Give me one in Settings and I will answer properly.', { acts: [['settings:brain', 'Brain settings'], ['say:/help', 'What I can do']] });
  }
  const chatMd = c => `# ${c.title || 'Chat'}\n\n${c.msgs.filter(m => m.r !== 'relay').map(m => `**${m.r === 'me' ? 'You' : S.pet.name}** (${new Date(m.at).toLocaleString()}${m.r === 'pet' ? ', ' + (TIER[m.tier] || '') : ''})\n\n${m.t}\n`).join('\n')}`;
  function download(name, text, type = 'text/markdown') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }

  // ---------- sending ----------
  // what a brain sees: only the turns a brain answered, then the new question. The pet's own no-AI lines (a theme
  // change, a note) and their asks are left out, so the roles always alternate and start with the person.
  function recent(c) {
    const ms = c.msgs.filter(m => m.r === 'me' || m.r === 'pet'), out = [];
    for (let i = 0; i < ms.length; i++) { const m = ms[i], nx = ms[i + 1]; if (m.r !== 'me') continue; if (!nx) out.push({ role: 'user', content: m.t }); else if (nx.r === 'pet' && nx.tier !== 'none') out.push({ role: 'user', content: m.t }, { role: 'assistant', content: nx.t }); }
    const tail = out.slice(-13); return tail[0] && tail[0].role === 'assistant' ? tail.slice(1) : tail;
  }
  const relayPrompt = (c, text) => `${persona()}\n\n${recent(c).slice(0, -1).slice(-6).map(m => `${m.role === 'user' ? 'Me' : S.pet.name}: ${m.content}`).join('\n')}\n\nMe: ${text}\n\nReply as ${S.pet.name}, with only the reply.`;
  async function send(text) {
    text = String(text || '').trim(); if (!text || mem.busy) return;
    const isCmd = text[0] === '/'; let c = chat(); if (!c && !isCmd) c = newChat();
    if (!isCmd) { c.msgs.push({ r: 'me', t: text, at: Date.now() }); if (!c.title) c.title = clip(text, 44); c.at = Date.now(); }
    const own = command(text);
    const refocus = () => { const i = $('.dp-in'); if (i) i.focus(); };
    if (own && own.nav) { save(); draw(); return refocus(); }
    if (own) { const target = chat() || c || newChat(); target.msgs.push(own); save(); if (own.redraw) { draw(); refocus(); } else { drawRail(); drawMsgs(true); } return petReact(own.undo ? 'spark' : 'blink'); }
    if (!c) c = newChat();
    if (S.brain.kind === 'relay') { c.msgs.push({ r: 'relay', t: relayPrompt(c, text), at: Date.now() }); save(); drawRail(); return drawMsgs(true); }
    mem.busy = c.id; drawRail(); drawMsgs(true); petReact('spark');
    try {
      const out = takeTheme(await think(persona(), recent(c)));
      if (!out.text && !out.theme) throw new Error('It sent back nothing.');
      const msg = { r: 'pet', t: out.text || 'Done.', at: Date.now(), tier: S.brain.kind };
      if (out.theme) { msg.undo = { ...S.theme }; S.theme = { ...S.theme, ...out.theme }; applyTheme(); }
      c.msgs.push(msg);
    } catch (e) { c.msgs.push({ r: 'pet', t: `My brain didn't answer. ${e.message}`, at: Date.now(), tier: 'none', err: true, acts: [['settings:brain', 'Brain settings']] }); }
    mem.busy = ''; save(); drawRail(); if (S.cur === c.id && (mem.view || 'chat') === 'chat') drawMsgs(true); petReact('blink');
  }

  // ---------- drawing ----------
  let root = null, live = [];
  const $ = (q, el = root) => el.querySelector(q);
  const md = s => esc(s).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/^#{1,3} (.+)$/gm, '<b>$1</b>').replace(/^- (.*)$/gm, '<span class="dp-li">$1</span>').replace(/\n/g, '<br>').replace(/(<\/span>)<br>/g, '$1');
  function toast(t, undo) {
    document.querySelectorAll('.dp-toast').forEach(x => x.remove());
    const el = document.createElement('div'); el.className = 'dp-toast'; el.setAttribute('role', 'status'); el.innerHTML = `<span>${esc(t)}</span>${undo ? '<button type="button" class="dp-lnk">Undo</button>' : ''}`;
    document.body.appendChild(el); const tm = setTimeout(() => el.remove(), undo ? 7000 : 3500);
    if (undo) el.querySelector('button').onclick = () => { clearTimeout(tm); el.remove(); undo(); };
  }
  const petReact = k => live.forEach(m => m.react && m.react(k));
  function mountPets() {
    live.forEach(m => m.stop()); live = [];
    root.querySelectorAll('[data-pet]').forEach(el => live.push(T.mount(el, S.pet.portrait, { size: +el.dataset.pet, label: S.pet.name })));
  }
  function draw() {
    if (PET_ONLY) return drawPetOnly();
    applyTheme();
    const v = mem.view || 'chat';
    root.className = 'dp' + (mem.rail ? ' dp-rail-open' : '');
    root.innerHTML = `<aside class="dp-rail" aria-label="Chats"></aside><button type="button" class="dp-veil" data-a="rail" aria-label="Close the list"></button>
      <section class="dp-main"><header class="dp-head">
        <button type="button" class="dp-ib" data-a="rail" aria-label="Chats and folders" title="Chats and folders">${ico('rail')}</button>
        <button type="button" class="dp-who" data-a="settings" data-open="profile" title="Profile"><span class="dp-av" data-pet="40"></span><span class="dp-id"><b>${esc(S.pet.name)}</b><small>${esc(brainLine())}</small></span></button>
        <span class="dp-sp"></span>
        ${tauri() ? `<button type="button" class="dp-ib" data-a="desk" aria-label="Show ${esc(S.pet.name)} on the desktop" title="Show on the desktop">${ico('pin')}</button>` : ''}
        <button type="button" class="dp-ib" data-a="${v === 'settings' ? 'chatview' : 'settings'}" aria-label="${v === 'settings' ? 'Back to the chat' : 'Settings'}" title="${v === 'settings' ? 'Back to the chat' : 'Settings'}" aria-pressed="${v === 'settings'}">${ico(v === 'settings' ? 'chat' : 'gear')}</button>
      </header><div class="dp-body"></div></section>`;
    drawRail();
    const body = $('.dp-body');
    if (v === 'settings') body.innerHTML = settingsHtml();
    else if (v === 'doc' && S.docs.find(d => d.id === mem.doc)) body.innerHTML = docHtml(S.docs.find(d => d.id === mem.doc));
    else { mem.view = 'chat'; body.innerHTML = `<div class="dp-scroll" role="log" aria-live="polite" aria-label="Messages"></div><form class="dp-foot" autocomplete="off"><div class="dp-menu" role="listbox" aria-label="Commands" hidden></div>
        <div class="dp-well"><textarea class="dp-in" rows="1" aria-label="Message ${esc(S.pet.name)}" placeholder="Message ${esc(S.pet.name)}"></textarea><button type="submit" class="dp-send" aria-label="Send" disabled>${ico('send')}</button></div></form>`; drawMsgs(true); const i = $('.dp-in'); if (i && mem.draft) { i.value = mem.draft; sizeIn(i); } }
    mountPets();
    if (v === 'settings') afterSettings();
  }
  function drawRail() {
    const el = $('.dp-rail'); if (!el) return;
    const row = c => `<div class="dp-row${c.id === S.cur && (mem.view || 'chat') === 'chat' ? ' on' : ''}"><button type="button" class="dp-rb" data-a="open" data-id="${c.id}">${esc(c.title || 'New chat')}${mem.busy === c.id ? '<i class="dp-dots" aria-label="thinking"></i>' : ''}</button><button type="button" class="dp-ib sm" data-a="chatmenu" data-id="${c.id}" aria-label="More for ${esc(c.title || 'this chat')}">${ico('more')}</button></div>`;
    const loose = S.chats.filter(c => !S.folders.some(f => f.id === c.folder));
    el.innerHTML = `<div class="dp-rtop"><button type="button" class="btn dp-new" data-a="new">${ico('plus')}New chat</button><button type="button" class="dp-ib" data-a="newfolder" aria-label="New folder" title="New folder">${ico('folder')}</button></div>
      <nav class="dp-list">${loose.map(row).join('') || (S.folders.length ? '' : '<p class="dp-hint">Your chats show up here.</p>')}
      ${S.folders.map(f => { const cs = S.chats.filter(c => c.folder === f.id); return `<div class="dp-folder${f.open ? ' open' : ''}"><div class="dp-row"><button type="button" class="dp-rb dp-fb" data-a="fold" data-id="${f.id}" aria-expanded="${!!f.open}">${ico('chev')}<span>${esc(f.name)}</span><small>${cs.length}</small></button><button type="button" class="dp-ib sm" data-a="foldermenu" data-id="${f.id}" aria-label="More for ${esc(f.name)}">${ico('more')}</button></div>${f.open ? `<div class="dp-kids">${cs.map(row).join('') || '<p class="dp-hint">Empty. Move a chat here from its menu.</p>'}</div>` : ''}</div>`; }).join('')}
      ${S.docs.length ? `<h3 class="dp-eyebrow">Documents</h3>${S.docs.map(d => `<div class="dp-row${mem.view === 'doc' && mem.doc === d.id ? ' on' : ''}"><button type="button" class="dp-rb" data-a="doc" data-id="${d.id}">${ico('doc')}<span>${esc(d.title || 'Untitled')}</span></button></div>`).join('')}` : ''}</nav>
      <p class="dp-foot-note">${S.keep ? 'Kept on this device only.' : 'Chats are not being kept.'}</p>`;
  }
  const SUGGEST = ['Make it moss green', 'Use your colours', 'What can you do?', 'Start a design document'];
  function drawMsgs(toEnd) {
    const el = $('.dp-scroll'); if (!el) return; const c = chat(), ms = c ? c.msgs : [];
    if (!ms.length) { mem.shown = c ? { id: c.id, n: 0 } : null; el.innerHTML = `<div class="dp-empty"><span class="dp-hero" data-pet="144"></span><h1>${esc(S.pet.name)}</h1><p>${esc(S.brain.kind === 'none' ? 'I can change this chat\'s look, keep notes and write things down. Give me a brain when you want to really talk.' : 'Ask me anything. I can also change how this chat looks.')}</p><div class="dp-sug">${SUGGEST.map(s => `<button type="button" data-a="say" data-t="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>`; mountPets(); return; }
    const from = mem.shown && mem.shown.id === c.id ? mem.shown.n : ms.length, nw = i => (i >= from ? ' new' : ''); mem.shown = { id: c.id, n: ms.length };
    el.innerHTML = ms.map((m, i) => {
      if (m.r === 'me') return `<div class="dp-m me${nw(i)}"><div class="dp-b">${esc(m.t).replace(/\n/g, '<br>')}</div></div>`;
      if (m.r === 'relay') return m.done ? '' : `<div class="dp-m pet${nw(i)}"><div class="dp-card" data-i="${i}"><b>Ask your ${esc(APPS[S.brain.app] || 'AI')}</b><p>Copy my question into ${esc(APPS[S.brain.app] || 'your AI')}, then paste what it says here.</p><div class="dp-acts"><button type="button" class="btn sm" data-a="relaycopy" data-i="${i}">Copy the question</button></div><textarea class="input dp-ta" rows="3" aria-label="Its answer" placeholder="Paste its answer"></textarea><div class="dp-acts"><button type="button" class="btn sm" data-a="relayskip" data-i="${i}">Skip</button><button type="button" class="btn primary sm" data-a="relayuse" data-i="${i}">Use the answer</button></div></div></div>`;
      const acts = [...(m.undo ? [['undo:' + i, 'Undo']] : []), ...(m.doc && S.docs.some(d => d.id === m.doc) ? [['doc:' + m.doc, 'Open it']] : []), ...(m.acts || [])];
      return `<div class="dp-m pet${m.err ? ' err' : ''}${nw(i)}"><div class="dp-b">${md(m.t)}</div><div class="dp-meta"><span class="dp-tier">${esc(TIER[m.tier] || '')}</span>${acts.map(([k, l]) => `<button type="button" class="dp-lnk" data-a="act" data-k="${esc(k)}">${esc(l)}</button>`).join('')}</div></div>`;
    }).join('') + (c && mem.busy === c.id ? `<div class="dp-m pet new"><div class="dp-b dp-think" aria-label="${esc(S.pet.name)} is thinking"><i></i><i></i><i></i></div></div>` : '');
    if (toEnd) el.scrollTop = el.scrollHeight;
  }
  const sizeIn = i => { i.style.height = 'auto'; i.style.height = Math.min(140, i.scrollHeight) + 'px'; };
  function drawMenu(i) {
    const m = $('.dp-menu'); if (!m) return; const v = i.value;
    const hits = /^\/\w*$/.test(v) ? CMDS.filter(([c]) => c.startsWith(v.toLowerCase())) : [];
    m.hidden = !hits.length; mem.pick = Math.min(mem.pick || 0, Math.max(0, hits.length - 1));
    m.innerHTML = hits.map(([c, d], n) => `<button type="button" role="option" aria-selected="${n === mem.pick}" data-a="cmd" data-c="${c}"><b>${c}</b><span>${esc(d)}</span></button>`).join('');
  }

  // ---------- documents ----------
  const docHtml = d => `<div class="dp-page"><div class="dp-bar"><button type="button" class="dp-ib" data-a="chatview" aria-label="Back to the chat">${ico('back')}</button><input class="dp-title" data-doc="title" aria-label="Title" maxlength="80" value="${esc(d.title)}"><span class="dp-sp"></span><button type="button" class="btn sm" data-a="docsave">Save a copy</button><button type="button" class="btn sm" data-a="docdel">Delete</button></div><textarea class="dp-doc" data-doc="text" aria-label="Document" spellcheck="true" placeholder="Write here. It saves as you type, on this device.">${esc(d.text)}</textarea></div>`;

  // ---------- settings: five short sections, one open at a time ----------
  function settingsHtml() {
    const b = S.brain, open = mem.open || 'profile', p = PROV[b.key.provider], hasKey = !!key.get();
    const sec = (id, title, sub, html) => `<details class="dp-sec" data-sec="${id}"${open === id ? ' open' : ''}><summary><span><b>${title}</b><small>${esc(sub)}</small></span>${ico('chev')}</summary><div class="dp-secb">${html}</div></details>`;
    const opt = (k, title, sub) => `<button type="button" class="dp-opt" role="radio" aria-checked="${b.kind === k}" data-a="brain" data-k="${k}"><b>${title}</b><small>${sub}</small></button>`;
    return `<div class="dp-page dp-set"><h1>Settings</h1>
      ${sec('profile', 'Profile', `${S.pet.name}${S.pet.about ? ' · ' + clip(S.pet.about, 40) : ''}`, `
        <div class="dp-prof"><span class="dp-pic" data-pet="96"></span><div class="dp-fields"><label>Name<input class="input" data-set="name" maxlength="24" value="${esc(S.pet.name)}"></label><label>In a few words<input class="input" data-set="about" maxlength="120" placeholder="Curious, kind, a little dry" value="${esc(S.pet.about)}"></label></div></div>
        <div class="dp-sub"><b>Picture</b><div class="dp-picks">${Object.entries(DATA).map(([k, pp]) => `<button type="button" class="dp-tile" data-a="builtin" data-k="${esc(k)}" aria-label="${esc(pp.name || k)}"><img src="${T.png(pp, 96)}" alt="" width="48" height="48"><span>${esc(pp.name || k)}</span></button>`).join('')}
          <label class="btn sm dp-file">From a picture<input type="file" accept="image/*" data-set="file"></label><button type="button" class="btn sm" data-a="words">From words</button></div><div class="dp-maker" hidden></div></div>`)}
      ${sec('brain', 'Brain', brainLine(), `<div class="dp-opts" role="radiogroup" aria-label="Where it thinks">
          ${opt('none', 'No AI', 'Its own commands only. Free, private, instant.')}${opt('local', 'On this computer', 'A model you run yourself with Ollama. Nothing leaves.')}
          ${opt('relay', 'Your ChatGPT or Claude', 'No key. You copy the question over and paste the answer back.')}${opt('key', 'Your own key', 'Fast. Your messages go straight to the service you pick.')}</div>
        ${b.kind === 'local' ? `<div class="dp-fields"><label>Address<input class="input" data-set="localurl" value="${esc(b.local.url)}" spellcheck="false"></label><label>Model<input class="input" data-set="localmodel" list="dp-models" placeholder="qwen3" value="${esc(b.local.model)}" spellcheck="false"><datalist id="dp-models"></datalist></label></div><div class="dp-acts l"><button type="button" class="btn sm" data-a="testlocal">Look for models</button><small class="dp-note" data-note="local"></small></div>` : ''}
        ${b.kind === 'relay' ? `<div class="dp-seg" role="radiogroup" aria-label="Which one">${Object.entries(APPS).map(([k, l]) => `<button type="button" role="radio" aria-checked="${b.app === k}" data-a="app" data-k="${k}">${l}</button>`).join('')}</div>` : ''}
        ${b.kind === 'key' ? `<div class="dp-seg" role="radiogroup" aria-label="Which service">${Object.entries(PROV).map(([k, x]) => `<button type="button" role="radio" aria-checked="${b.key.provider === k}" data-a="prov" data-k="${k}">${x.label}</button>`).join('')}</div>
          <div class="dp-fields">${b.key.provider === 'custom' ? `<label>Address<input class="input" data-set="keyurl" placeholder="http://localhost:1234/v1" value="${esc(b.key.url)}" spellcheck="false"></label>` : ''}<label>Model<input class="input" data-set="keymodel" placeholder="${esc(p.model || 'its name')}" value="${esc(b.key.model)}" spellcheck="false"></label>
          <label>Key<input class="input" type="password" data-set="key" autocomplete="off" placeholder="${hasKey ? 'Saved on this device' : esc(p.ph)}"></label></div>
          <div class="dp-acts l">${hasKey ? '<button type="button" class="btn sm" data-a="keydel">Remove the key</button>' : ''}<small class="dp-note">The key stays on this device and is never shown again.</small></div>` : ''}`)}
      ${sec('personality', 'Personality', S.pet.md ? `${S.pet.md.length.toLocaleString()} letters${S.pet.remember.length ? ` · ${S.pet.remember.length} note${S.pet.remember.length === 1 ? '' : 's'}` : ''}` : 'How it talks and what it knows about you', `
        <p class="dp-lead">Plain text, yours to read and change. A brain reads it before every answer.</p><textarea class="input dp-ta" data-set="md" rows="7" placeholder="Name: Nova&#10;Personality: curious and warm&#10;How you talk: short, plain, a little playful" aria-label="Personality notes">${esc(S.pet.md)}</textarea>
        <div class="dp-acts l"><button type="button" class="btn sm" data-a="transfer">Bring it from ChatGPT or Claude</button><button type="button" class="btn sm" data-a="addlook">Add its look</button><button type="button" class="btn sm" data-a="mdsave">Save a copy</button></div>
        ${S.pet.remember.length ? `<div class="dp-sub"><b>Notes about you</b><ul class="dp-notes">${S.pet.remember.map((x, i) => `<li><span>${esc(x)}</span><button type="button" class="dp-ib sm" data-a="unremember" data-i="${i}" aria-label="Forget this">${ico('x')}</button></li>`).join('')}</ul></div>` : ''}`)}
      ${sec('look', 'Look', S.theme.accent ? `${T.nameOf(S.theme.accent)}${S.theme.tone === 'light' ? ', light' : ''}` : 'Plain', `
        <p class="dp-lead">Ask in the chat ("make it moss green"), or pick here.</p><div class="dp-swatches">${['moss', 'teal', 'sky', 'indigo', 'magenta', 'rose', 'ember', 'gold'].map(k => `<button type="button" class="dp-sw" style="--sw:${T.COLORS[k]}" data-a="swatch" data-k="${k}" aria-label="${k}" aria-pressed="${S.theme.accent === T.COLORS[k]}"></button>`).join('')}</div>
        <div class="dp-acts l"><button type="button" class="btn sm" data-a="tone">${S.theme.tone === 'light' ? 'Go dark' : 'Go light'}</button><button type="button" class="btn sm" data-a="mycolours">Use ${esc(S.pet.name)}'s colours</button><button type="button" class="btn sm" data-a="resetlook">Reset</button></div>`)}
      ${sec('data', 'Your data', S.keep ? `${S.chats.length} chat${S.chats.length === 1 ? '' : 's'} on this device` : 'Chats are not kept', `
        <p class="dp-lead">Chats, documents, the picture and settings live in this app on this device. Nothing is sent anywhere unless you pick a brain that needs it.</p>
        <label class="dp-check"><input type="checkbox" data-set="keep"${S.keep ? ' checked' : ''}><span>Keep my chats between visits</span></label>
        <div class="dp-acts l"><button type="button" class="btn sm" data-a="exportall">Save everything as a file</button><button type="button" class="btn sm dp-danger" data-a="wipe">Delete everything</button></div>`)}</div>`;
  }
  function afterSettings() { root.querySelectorAll('.dp-sec').forEach(d => d.addEventListener('toggle', () => { if (d.open) { mem.open = d.dataset.sec; root.querySelectorAll('.dp-sec[open]').forEach(o => { if (o !== d) o.open = false; }); } })); }

  // the picture maker: an inspiration picture or a few words -> a pixel portrait you can check before keeping
  function maker(kind, img) {
    const el = $('.dp-maker'); if (!el) return; el.hidden = false;
    const st = mem.mk = { kind, img, frame: 'bust', colors: 14, words: kind === 'words' ? (mem.mk && mem.mk.words) || '' : '', p: null, eyes: null, tap: 0 };
    const make = () => { try { st.p = kind === 'words' ? T.fromText(st.words || S.pet.name, { name: S.pet.name }) : T.fromImage(img, { frame: st.frame, colors: st.colors, name: S.pet.name, ...(st.eyes ? { eyes: st.eyes } : {}) }); } catch (e) { st.p = null; toast(e.message); } };
    const paint = () => {
      make(); const pv = $('.dp-prev', el); if (!pv) return;
      pv.innerHTML = st.p ? `<img class="dp-big" src="${T.png(st.p, 192)}" alt="The new picture" width="192" height="192"><img class="dp-round" src="${T.png(st.p, 96)}" alt="" width="40" height="40">` : '';
      const n = $('[data-note="mk"]', el); if (n) n.textContent = kind === 'words' ? '' : st.tap ? 'Now press the other eye.' : st.p && st.p.eyes.length ? 'It found the eyes. Wrong? Press each eye on the picture.' : 'Press each eye on the picture so it can blink.';
    };
    el.innerHTML = `${kind === 'words' ? `<label>Describe it<input class="input" data-mk="words" maxlength="160" placeholder="silver wispy hair, moss green cloak, golden ember, moonlit forest" value="${esc(st.words)}"></label>`
      : `<div class="dp-seg" role="radiogroup" aria-label="How much of the picture">${[['whole', 'Whole'], ['bust', 'Head and shoulders'], ['face', 'Face']].map(([k, l]) => `<button type="button" role="radio" aria-checked="${k === st.frame}" data-mk="frame" data-k="${k}">${l}</button>`).join('')}</div>
         <div class="dp-seg" role="radiogroup" aria-label="How many colours">${[[8, 'Fewer colours'], [14, 'Balanced'], [22, 'More colours']].map(([k, l]) => `<button type="button" role="radio" aria-checked="${k === st.colors}" data-mk="colors" data-k="${k}">${l}</button>`).join('')}</div>`}
      <div class="dp-prev"></div><small class="dp-note" data-note="mk"></small>
      <div class="dp-acts l"><button type="button" class="btn primary sm" data-a="mkuse">Use this picture</button><button type="button" class="btn sm" data-a="mkrefine">Polish it with an AI</button><button type="button" class="btn sm" data-a="mkcancel">Cancel</button></div><div class="dp-refine" hidden></div>`;
    el.oninput = e => { if (e.target.dataset.mk === 'words') { st.words = e.target.value; paint(); } };
    el.onclick = e => {
      const b = e.target.closest('[data-mk]');
      if (b && b.dataset.k) { st[b.dataset.mk] = b.dataset.mk === 'colors' ? +b.dataset.k : b.dataset.k; st.eyes = null; st.tap = 0; el.querySelectorAll(`[data-mk="${b.dataset.mk}"]`).forEach(x => x.setAttribute('aria-checked', String(x === b))); return paint(); }
      const big = e.target.closest('.dp-big');
      if (big && kind !== 'words' && st.p) { const r = big.getBoundingClientRect(), s = st.p.size, x = Math.max(1, Math.min(s - 2, Math.floor((e.clientX - r.left) / r.width * s))), y = Math.max(0, Math.min(s - 2, Math.floor((e.clientY - r.top) / r.height * s)));
        if (!st.tap) { st.first = [x - 1, y, 3, 2]; st.tap = 1; paint(); } else { st.eyes = [st.first, [x - 1, y, 3, 2]].sort((a, b2) => a[0] - b2[0]); st.tap = 0; paint(); } }
    };
    paint();
  }

  // ---------- small menus and prompts (one at a time) ----------
  function menu(anchor, items) {
    document.querySelectorAll('.dp-pop').forEach(x => x.remove());
    const el = document.createElement('div'); el.className = 'dp-pop'; el.setAttribute('role', 'menu');
    el.innerHTML = items.map((it, i) => it === '-' ? '<hr>' : `<button type="button" role="menuitem" data-i="${i}"${it.danger ? ' class="dp-danger"' : ''}>${esc(it.label)}</button>`).join('');
    document.body.appendChild(el);
    const r = anchor.getBoundingClientRect(); el.style.top = Math.min(innerHeight - el.offsetHeight - 8, r.bottom + 4) + 'px'; el.style.left = Math.max(8, Math.min(innerWidth - el.offsetWidth - 8, r.right - el.offsetWidth)) + 'px';
    const off = e => { if (e.type === 'keydown' && e.key !== 'Escape') return; if (e.type !== 'keydown' && el.contains(e.target)) return; el.remove(); document.removeEventListener('pointerdown', off, true); document.removeEventListener('keydown', off, true); if (e.type === 'keydown') anchor.focus(); };
    setTimeout(() => { document.addEventListener('pointerdown', off, true); document.addEventListener('keydown', off, true); const f = el.querySelector('button'); if (f) f.focus(); });
    el.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; el.remove(); document.removeEventListener('pointerdown', off, true); document.removeEventListener('keydown', off, true); items[+b.dataset.i].run(); };
  }
  // one small question in a flat sheet: ask('Name the folder', 'Ideas') -> the text, or null
  function ask(title, value = '', okLabel = 'Save', body = '') {
    return new Promise(res => {
      const v = document.createElement('div'); v.className = 'dp-ask';
      v.innerHTML = `<form class="dp-askc" role="dialog" aria-modal="true" aria-label="${esc(title)}"><b>${esc(title)}</b>${body}${value === null ? '' : `<input class="input" maxlength="80" value="${esc(value)}" aria-label="${esc(title)}">`}<div class="dp-acts"><button type="button" class="btn sm" data-x>Cancel</button><button type="submit" class="btn primary sm">${esc(okLabel)}</button></div></form>`;
      document.body.appendChild(v); const i = v.querySelector('input,textarea'); if (i) { i.focus(); if (i.select) i.select(); } else v.querySelector('[type=submit]').focus();
      const done = x => { v.remove(); document.removeEventListener('keydown', onKey, true); res(x); };
      const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } };
      document.addEventListener('keydown', onKey, true);
      v.addEventListener('pointerdown', e => { if (e.target === v) done(null); });
      v.querySelector('[data-x]').onclick = () => done(null);
      v.querySelector('form').onsubmit = e => { e.preventDefault(); const t = v.querySelector('textarea'); done(t ? t.value : i ? i.value.trim() : true); };
    });
  }
  const transferPrompt = () => `I'm setting up a small desktop companion called "${S.pet.name}" that lives in a chat window on my own computer. I want it to talk and think the way you do with me. Write its "transfer brain": what another AI needs to be like you with me. Use what you know about me from our chats. Leave out anything private (passwords, health, money, addresses, other people's details).\n\nReply with only this block, filled in:\n\nDESK PET\nName: ${S.pet.name}\nPersonality: <three or four words>\nHow you talk: <one or two sentences>\nAbout me: <what helps you help me, in a few lines>\nHow you help me: <one or two sentences>\nNever: <what to avoid>\nThings to remember:\n- <up to six short lines>\nEND`;

  // ---------- actions ----------
  async function act(a, el) {
    const id = el.dataset.id, c = id && S.chats.find(x => x.id === id), k = el.dataset.k;
    const redrawSet = sec => { if (sec) mem.open = sec; save(); const y = $('.dp-body') ? $('.dp-body').scrollTop : 0; draw(); if ($('.dp-body')) $('.dp-body').scrollTop = y; };
    switch (a) {
      case 'rail': mem.rail = !mem.rail; root.classList.toggle('dp-rail-open', mem.rail); break;
      case 'new': newChat(); mem.rail = false; save(); draw(); { const i = $('.dp-in'); if (i) i.focus(); } break;
      case 'open': S.cur = id; mem.view = 'chat'; mem.rail = false; save(); draw(); break;
      case 'doc': mem.view = 'doc'; mem.doc = id; mem.rail = false; draw(); break;
      case 'chatview': mem.view = 'chat'; draw(); break;
      case 'settings': mem.view = 'settings'; if (el.dataset.open) mem.open = el.dataset.open; mem.rail = false; draw(); break;
      case 'fold': { const f = S.folders.find(x => x.id === id); if (f) { f.open = !f.open; save(); drawRail(); } break; }
      case 'newfolder': { const n = await ask('Name the folder', '', 'Add'); if (n) { S.folders.push({ id: uid(), name: clip(n, 30), open: true }); save(); drawRail(); } break; }
      case 'chatmenu': if (c) menu(el, [{ label: 'Rename', run: async () => { const n = await ask('Rename the chat', c.title); if (n) { c.title = clip(n, 60); save(); drawRail(); } } },
        ...S.folders.filter(f => f.id !== c.folder).map(f => ({ label: `Move to ${f.name}`, run: () => { c.folder = f.id; f.open = true; save(); drawRail(); } })),
        ...(S.folders.some(f => f.id === c.folder) ? [{ label: 'Take out of the folder', run: () => { c.folder = ''; save(); drawRail(); } }] : []),
        { label: 'Save as a file', run: () => download(`${(c.title || 'chat').replace(/[^\w -]+/g, '').trim() || 'chat'}.md`, chatMd(c)) }, '-',
        { label: 'Delete', danger: true, run: () => { const at = S.chats.indexOf(c), was = S.cur; S.chats.splice(at, 1); if (S.cur === c.id) S.cur = (S.chats[0] || {}).id || ''; save(); draw(); toast('Chat deleted.', () => { S.chats.splice(Math.min(at, S.chats.length), 0, c); S.cur = was; save(); draw(); }); } }]); break;
      case 'foldermenu': { const f = S.folders.find(x => x.id === id); if (f) menu(el, [{ label: 'Rename', run: async () => { const n = await ask('Rename the folder', f.name); if (n) { f.name = clip(n, 30); save(); drawRail(); } } },
        { label: 'Remove the folder', danger: true, run: () => { const at = S.folders.indexOf(f), had = S.chats.filter(x => x.folder === f.id); S.folders.splice(at, 1); had.forEach(x => { x.folder = ''; }); save(); drawRail(); toast('Folder removed. Its chats are kept.', () => { S.folders.splice(at, 0, f); had.forEach(x => { x.folder = f.id; }); save(); drawRail(); }); } }]); break; }
      case 'say': send(el.dataset.t); break;
      case 'cmd': { const i = $('.dp-in'); i.value = el.dataset.c + ' '; i.focus(); drawMenu(i); $('.dp-send').disabled = false; break; }
      case 'act': {
        const [kind, v] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)];
        if (kind === 'undo') { const m = chat() && chat().msgs[+v]; if (m && m.undo) { S.theme = { ...fresh().theme, ...m.undo }; delete m.undo; applyTheme(); save(); drawMsgs(); toast('The look is back as it was.'); } }
        else if (kind === 'doc') { mem.view = 'doc'; mem.doc = v; draw(); }
        else if (kind === 'settings') { mem.view = 'settings'; mem.open = v; draw(); }
        else if (kind === 'say') send(v);
        break; }
      case 'relaycopy': { const m = chat().msgs[+el.dataset.i]; try { await navigator.clipboard.writeText(m.t); el.textContent = 'Copied'; } catch { await ask('Copy this', null, 'Done', `<textarea class="input dp-ta" rows="8" readonly>${esc(m.t)}</textarea>`); } break; }
      case 'relayuse': case 'relayskip': { const ch = chat(), m = ch.msgs[+el.dataset.i], ta = el.closest('.dp-card').querySelector('textarea'), txt = ta.value.trim();
        if (a === 'relayuse' && !txt) { ta.focus(); return; } m.done = true;
        if (a === 'relayuse') { const out = takeTheme(txt), msg = { r: 'pet', t: out.text || 'Done.', at: Date.now(), tier: 'relay' }; if (out.theme) { msg.undo = { ...S.theme }; S.theme = { ...S.theme, ...out.theme }; applyTheme(); } ch.msgs.push(msg); petReact('spark'); }
        ch.msgs = ch.msgs.filter(x => !(x.r === 'relay' && x.done)); save(); drawMsgs(true); break; }
      // documents
      case 'docsave': { const d = S.docs.find(x => x.id === mem.doc); if (d) download(`${(d.title || 'notes').replace(/[^\w -]+/g, '').trim() || 'notes'}.md`, d.text); break; }
      case 'docdel': { const d = S.docs.find(x => x.id === mem.doc), at = S.docs.indexOf(d); if (!d) break; S.docs.splice(at, 1); mem.view = 'chat'; save(); draw(); toast('Document deleted.', () => { S.docs.splice(at, 0, d); save(); draw(); }); break; }
      // settings
      case 'brain': S.brain.kind = k; redrawSet('brain'); break;
      case 'app': S.brain.app = k; redrawSet('brain'); break;
      case 'prov': S.brain.key.provider = k; S.brain.key.model = ''; key.set(''); redrawSet('brain'); break;
      case 'keydel': key.set(''); redrawSet('brain'); toast('The key is gone from this device.'); break;
      case 'testlocal': { const n = $('[data-note="local"]'); n.textContent = 'Looking…';
        try { const r = await fetch(S.brain.local.url.replace(/\/+$/, '') + '/api/tags', { credentials: 'omit' }), d = await r.json(), names = (d.models || []).map(x => x.name).filter(Boolean);
          if (!names.length) { n.textContent = 'Ollama is running but has no models. In a terminal: ollama pull qwen3'; break; }
          if (!S.brain.local.model || !names.includes(S.brain.local.model)) S.brain.local.model = names[0]; save();
          const i = $('[data-set="localmodel"]'); if (i) i.value = S.brain.local.model; const dl = $('#dp-models'); if (dl) dl.innerHTML = names.map(x => `<option value="${esc(x)}">`).join('');
          n.textContent = `Found ${names.length}: ${clip(names.join(', '), 80)}.`; const sm = $('.dp-id small'); if (sm) sm.textContent = brainLine();
        } catch { n.textContent = 'Nothing answered there. Is Ollama running on this computer?'; } break; }
      case 'builtin': { const p = DATA[k]; if (!p) break; S.pet.portrait = p; if (/^(nova|lumina|pet|)$/i.test(S.pet.name.trim())) S.pet.name = p.name || S.pet.name; redrawSet('profile'); break; }
      case 'words': maker('words'); break;
      case 'mkcancel': { const m = $('.dp-maker'); m.hidden = true; m.innerHTML = ''; mem.mk = null; break; }
      case 'mkuse': if (mem.mk && mem.mk.p) { S.pet.portrait = mem.mk.p; mem.mk = null; redrawSet('profile'); toast('New picture set.'); } break;
      case 'mkrefine': { const st = mem.mk, box = $('.dp-refine'); if (!st || !st.p) break; box.hidden = false; const hasBrain = S.brain.kind === 'local' || S.brain.kind === 'key';
        box.innerHTML = `<p class="dp-lead">A strong AI (Claude Opus is good at this) can redraw the grid more cleanly. It gets the picture as text, never the original image.</p><div class="dp-acts l">${hasBrain ? '<button type="button" class="btn sm" data-a="mkask">Ask my brain</button>' : ''}<button type="button" class="btn sm" data-a="mkcopy">Copy for my AI</button></div><textarea class="input dp-ta" rows="3" data-mk="back" placeholder="Paste what it sends back" aria-label="What the AI sent back"></textarea><div class="dp-acts l"><button type="button" class="btn sm" data-a="mkapply">Use its version</button><small class="dp-note" data-note="refine"></small></div>`; break; }
      case 'mkcopy': try { await navigator.clipboard.writeText(T.refinePrompt(mem.mk.p)); el.textContent = 'Copied'; } catch { toast('Could not copy here.'); } break;
      case 'mkask': { const n = $('[data-note="refine"]'); n.textContent = 'Asking…'; el.disabled = true; try { const out = await think('You edit pixel art given as text. Reply with only the block.', [{ role: 'user', content: T.refinePrompt(mem.mk.p) }]); $('[data-mk="back"]').value = out; n.textContent = T.refined(out) ? 'It sent a picture. Press Use its version to see it.' : 'It did not send back a usable picture. A stronger model does better.'; } catch (e) { n.textContent = e.message; } el.disabled = false; break; }
      case 'mkapply': { const p = T.refined($('[data-mk="back"]').value, S.pet.name), n = $('[data-note="refine"]'); if (!p || !mem.mk) { n.textContent = 'That is not a picture block. It starts with PIXEL PORTRAIT and ends with END PORTRAIT.'; break; }
        if (p.size !== mem.mk.p.size) { n.textContent = 'It changed the size, so I kept yours.'; break; } mem.mk.p = p; $('.dp-prev').innerHTML = `<img class="dp-big" src="${T.png(p, 192)}" alt="The new picture" width="192" height="192"><img class="dp-round" src="${T.png(p, 96)}" alt="" width="40" height="40">`; n.textContent = 'Here is its version. Use this picture to keep it.'; break; }
      case 'transfer': { try { await navigator.clipboard.writeText(transferPrompt()); toast('Prompt copied. Paste it into your ChatGPT or Claude.'); } catch {}
        const back = await ask('Paste what it wrote', null, 'Use it', `<p class="dp-lead">1. The prompt is on your clipboard. Send it in a new chat with your ChatGPT or Claude.<br>2. Paste the block it writes here.</p><details class="dp-peek"><summary>See the prompt</summary><pre>${esc(transferPrompt())}</pre></details><textarea class="input dp-ta" rows="6" placeholder="DESK PET&#10;Name: …" aria-label="What it wrote"></textarea>`);
        if (back && back.trim()) { const body = (back.match(/DESK PET[\s\S]*?(?:\nEND\b|$)/i) || [back])[0].replace(/\nEND\s*$/i, '').trim(), nm = body.match(/^\s*Name\s*:\s*(.+)$/im); S.pet.md = body.slice(0, 8000); if (nm) S.pet.name = clip(nm[1].replace(/[*<>]/g, ''), 24); redrawSet('personality'); toast('Its brain is here.'); } break; }
      case 'addlook': S.pet.md = (S.pet.md.replace(/\n*## Look\n[\s\S]*?(?=\n## |$)/, '').trim() + '\n\n' + T.look(S.pet.portrait)).trim() + '\n'; redrawSet('personality'); break;
      case 'mdsave': download(`${S.pet.name.replace(/[^\w -]+/g, '') || 'pet'}.md`, `# ${S.pet.name}\n\n${S.pet.md}\n${S.pet.remember.length ? '\nThings to remember:\n' + S.pet.remember.map(x => '- ' + x).join('\n') + '\n' : ''}\n${T.encode(S.pet.portrait)}\n`); break;
      case 'unremember': S.pet.remember.splice(+el.dataset.i, 1); redrawSet('personality'); break;
      case 'swatch': S.theme.accent = T.COLORS[k]; S.theme.tint = T.COLORS[k]; redrawSet('look'); break;
      case 'tone': S.theme.tone = S.theme.tone === 'light' ? 'dark' : 'light'; redrawSet('look'); break;
      case 'mycolours': Object.assign(S.theme, petColours(S.pet.portrait)); redrawSet('look'); break;
      case 'resetlook': S.theme = fresh().theme; redrawSet('look'); break;
      case 'exportall': download('desk-pet.json', JSON.stringify({ ...S, exported: new Date().toISOString() }, null, 1), 'application/json'); break;
      case 'wipe': if (await ask('Delete everything?', null, 'Delete', '<p class="dp-lead">Every chat, document, note, the picture and the key are removed from this device. This cannot be undone.</p>')) { try { localStorage.removeItem(KEY); } catch {} key.set(''); S = fresh(); mem = {}; draw(); toast('Everything is gone.'); } break;
      case 'desk': openPetWindow(); break;
    }
  }
  function onSet(el) {
    const k = el.dataset.set, v = el.value, b = S.brain;
    if (k === 'name') { S.pet.name = clip(v, 24) || 'Pet'; const n = $('.dp-id b'); if (n) n.textContent = S.pet.name; }
    else if (k === 'about') S.pet.about = v.slice(0, 120);
    else if (k === 'md') S.pet.md = v.slice(0, 8000);
    else if (k === 'localurl') b.local.url = v.trim(); else if (k === 'localmodel') b.local.model = v.trim();
    else if (k === 'keyurl') b.key.url = v.trim(); else if (k === 'keymodel') b.key.model = v.trim();
    else if (k === 'key') { if (v.trim()) key.set(v.trim()); return; }
    else if (k === 'keep') S.keep = el.checked;
    else return;
    save(); const sm = $('.dp-id small'); if (sm) sm.textContent = brainLine();
  }

  // ---------- the desktop app: the pet as its own small window ----------
  async function openPetWindow() {
    const W = tauri() && tauri().webviewWindow; if (!W) return;
    try { const old = await W.WebviewWindow.getByLabel('deskpet-pet'); if (old) { await old.setFocus(); return; }
      new W.WebviewWindow('deskpet-pet', { url: 'deskpet.html?pet=1', title: S.pet.name, width: 148, height: 148, resizable: false, decorations: false, transparent: true, shadow: false, alwaysOnTop: true, skipTaskbar: true });
    } catch { toast('The desktop pet could not open.'); }
  }
  async function openChatWindow() {
    const W = tauri() && tauri().webviewWindow; if (!W) { location.href = 'deskpet.html'; return; }
    try { const old = await W.WebviewWindow.getByLabel('deskpet-chat'); if (old) { await old.show(); await old.setFocus(); return; }
      new W.WebviewWindow('deskpet-chat', { url: 'deskpet.html', title: S.pet.name, width: 420, height: 660, minWidth: 340, minHeight: 460 });
    } catch { location.href = 'deskpet.html'; }
  }
  function drawPetOnly() {
    document.body.classList.add('dp-petonly'); applyTheme();
    root.className = 'dp-pet'; root.innerHTML = `<button type="button" class="dp-petb" aria-label="Open the chat with ${esc(S.pet.name)}" ><span data-pet="120"></span></button><button type="button" class="dp-petx" aria-label="Put ${esc(S.pet.name)} away">${ico('x')}</button>`;
    mountPets();
    let moved = false, at = null;   // a press opens the chat; a drag moves the window
    const b = $('.dp-petb');
    b.addEventListener('pointerdown', e => { at = [e.screenX, e.screenY]; moved = false; });
    b.addEventListener('pointermove', e => { if (at && !moved && e.buttons === 1 && Math.hypot(e.screenX - at[0], e.screenY - at[1]) > 4) { moved = true; try { tauri().window.getCurrentWindow().startDragging(); } catch {} } });
    b.addEventListener('pointerup', () => { at = null; });
    b.addEventListener('click', () => { if (!moved) { petReact('spark'); openChatWindow(); } });
    $('.dp-petx').onclick = async () => { try { await tauri().window.getCurrentWindow().close(); } catch { history.length > 1 ? history.back() : (location.href = 'deskpet.html'); } };
  }

  // ---------- start ----------
  function start() {
    root = document.getElementById('deskpet'); if (!root) return;
    load(); if (PET_ONLY) { window.addEventListener('storage', e => { if (e.key === KEY) { load(); draw(); } }); return draw(); }
    if (!chat()) S.cur = (S.chats[0] || {}).id || '';
    draw();
    root.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (el && root.contains(el)) { e.preventDefault(); act(el.dataset.a, el); } });
    root.addEventListener('submit', e => { e.preventDefault(); const i = $('.dp-in'); if (!i) return; if (mem.busy) return toast(`${S.pet.name} is still thinking.`); const v = i.value; i.value = ''; mem.draft = ''; sizeIn(i); $('.dp-send').disabled = true; drawMenu(i); send(v); });
    root.addEventListener('input', e => {
      const el = e.target;
      if (el.classList.contains('dp-in')) { mem.draft = el.value; mem.pick = 0; sizeIn(el); $('.dp-send').disabled = !el.value.trim(); drawMenu(el); }
      else if (el.dataset.set && el.type !== 'file' && el.type !== 'checkbox') onSet(el);
      else if (el.dataset.doc) { const d = S.docs.find(x => x.id === mem.doc); if (d) { d[el.dataset.doc] = el.value; d.at = Date.now(); clearTimeout(mem.dt); mem.dt = setTimeout(() => { save(); drawRail(); }, 400); } }
    });
    root.addEventListener('change', e => {
      const el = e.target;
      if (el.dataset.set === 'keep') { onSet(el); drawRail(); }
      if (el.dataset.set === 'file' && el.files && el.files[0]) { const f = el.files[0]; el.value = ''; if (!/^image\//.test(f.type)) return toast('Pick a picture file.'); const url = URL.createObjectURL(f), img = new Image(); img.onload = () => { maker('image', img); URL.revokeObjectURL(url); }; img.onerror = () => { URL.revokeObjectURL(url); toast('That picture could not be read.'); }; img.src = url; }
      if (el.dataset.set === 'key') { el.value = ''; el.placeholder = key.get() ? 'Saved on this device' : el.placeholder; if (key.get()) toast('Key saved on this device.'); }
    });
    root.addEventListener('keydown', e => {
      const el = e.target; if (!el.classList.contains('dp-in')) return;
      const m = $('.dp-menu'), openMenu = m && !m.hidden, opts = openMenu ? [...m.querySelectorAll('[data-c]')] : [];
      if (openMenu && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); mem.pick = ((mem.pick || 0) + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length; opts.forEach((o, n) => o.setAttribute('aria-selected', String(n === mem.pick))); return; }
      if (openMenu && (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey && opts[mem.pick || 0] && el.value.trim() !== opts[mem.pick || 0].dataset.c))) { e.preventDefault(); act('cmd', opts[mem.pick || 0]); return; }
      if (e.key === 'Escape' && openMenu) { m.hidden = true; return; }
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (el.value.trim()) el.form.requestSubmit(); }
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && mem.rail && !document.querySelector('.dp-ask, .dp-pop')) { mem.rail = false; root.classList.remove('dp-rail-open'); } });
    window.addEventListener('storage', e => { if (e.key === KEY && !mem.busy && document.hidden) { load(); draw(); } });
  }
  window.TribeDeskPet = { themeFrom, themeVars, petColours, command: t => command(t), state: () => S, open: openChatWindow, send };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
