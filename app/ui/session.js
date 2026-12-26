// Session links in the app (docs/SESSION-LINKS.md): a tribe made for one session (TRIBE_TEST_TRIBE), such as the UCPS
// Theater link. Friends get the whole TribeCode for this one tribe, opening on Messages, and:
//   The guide        four short panels the first time: Messages and the call, your agent, helpers talk to each
//                    other, asking for a change (a card you approve, then "Open the new version").
//   Your agent   a transferred brain: copy one prompt into your own ChatGPT or Claude, paste back the profile it writes
//                    (name, picture, how it talks, what it knows about you), add links or files. It lives on the host's
//                    computer and thinks through the host's Claude (scripts/claude-helper.js), quietly. @ it in Messages,
//                    or talk to it alone in its private chat (Edit and Change picture on the bar there).
//                    (The older own-key path still works for agents set up with a key: pet-think -> POST /api/pets/say.)
//   Control panel    the host or an admin: the link, everyone's agents, request cards waiting (Approve / Not yet), a
//                    summary of the chat, and meeting notes or raw data into SESSION.md for every AI.
// Public: window.TribeSession = { guide(), helper(), panel(), think(cfg, system, prompt) }.
(function () {
  'use strict';
  const C = window.TribeClient; if (!C) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (m, k) => (window.TribeApp && window.TribeApp.toast ? window.TribeApp.toast(m, k) : console.log(m));
  const O = location.origin;
  const ls = {
    get: k => { try { return JSON.parse(localStorage.getItem(`tribecode.session.${k}:${O}`)); } catch { return null; } },
    set: (k, v) => { try { v == null ? localStorage.removeItem(`tribecode.session.${k}:${O}`) : localStorage.setItem(`tribecode.session.${k}:${O}`, JSON.stringify(v)); } catch {} },
  };
  const st = () => C.state() || {};
  const me = () => st().me || {};
  // until the tribe has answered: who you are here and what the project is called, as this device remembers it
  const known = () => (st().me ? st() : C.last() || {});
  const lead = () => ['host', 'admin'].includes((known().me || {}).role);
  const first = n => String(n || '').split(/\s+/)[0];
  const myPet = () => (st().members || []).find(m => m.role === 'agent' && m.pet && m.owner === me().id && !m.removed && !m.office) || null;
  const BRAINS = {
    host: { label: 'Free', sub: 'thinks with this tribe\'s AI' },
    openai: { label: 'My ChatGPT', sub: 'your OpenAI key', model: 'gpt-5-mini', keys: 'https://platform.openai.com/api-keys', ph: 'sk-…' },
    anthropic: { label: 'My Claude', sub: 'your Anthropic key', model: 'claude-haiku-5-5', keys: 'https://console.anthropic.com/settings/keys', ph: 'sk-ant-…' },
  };
  const PERS = [['curious', 'Curious'], ['playful', 'Playful'], ['calm', 'Calm'], ['bold', 'Bold'], ['wise', 'Wise'], ['tidy', 'Tidy']];
  let info = null, root = null, landed = false, guideTurn = 'wait';   // the newcomer's guide: 'wait' (the tribe hasn't answered), 'due' (on its way or open), 'over'
  // A tribe made for an idea on another site (docs/TRIBE-ORIGIN.md): GET /api/origin, read once a connection says hello.
  let orig = null;
  const idea = () => (orig && orig.origin && orig.origin.source ? orig.origin : null);
  const openIdea = () => { const o = idea(); if (o) window.open(o.source, '_blank', 'noopener'); };
  const ideaWhere = () => (idea() ? `On ${idea().site || 'its site'}, where this tribe started` : '');
  // A session tribe (the UCPS link, TRIBE_TEST_TRIBE) says Session; any other tribe with the Test look says Tribe.
  const sess = () => !!(info && info.testTribe), W = () => (sess() ? 'Session' : 'Tribe');
  const ICO = id => `<svg class="i" aria-hidden="true"><use href="#${id}"/></svg>`;

  // ---------- a sheet ----------
  // closed: runs once this sheet is gone, however that happened; its next page passes the same function, so it keeps waiting
  function sheet(html, cls = '', closed) {
    if (root && root.closed === closed) root.closed = null;
    close();
    root = document.createElement('div'); root.className = 'ssn-veil'; root.closed = closed;
    root.innerHTML = `<div class="ssn ${cls}" role="dialog" aria-modal="true">${html}</div>`;
    root.addEventListener('click', e => { if (e.target === root) close(); });
    document.body.appendChild(root);
    const esc_ = e => { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc_); } };
    document.addEventListener('keydown', esc_);
    return root.firstElementChild;
  }
  function close() { const r = root; if (r) { root = null; r.remove(); if (r.closed) r.closed(); } if (hostWin()) setTimeout(() => { if (!root) panel(); }, 250); }
  // The host window (open <tribe>/#host in an app window): the Session panel fills the window and stays open, refreshing
  // itself while you are not typing. scripts/session-link.js prints the command; the panel is the same one as in Messages.
  const hostWin = () => /(^|[#&])host\b/.test(location.hash.slice(1)) && lead();
  setInterval(() => { if (document.hidden || !hostWin() || !root) return; const a = document.activeElement; if (a && root.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return; const y = root.firstElementChild ? root.firstElementChild.scrollTop : 0; panel().then(() => { if (root && root.firstElementChild) root.firstElementChild.scrollTop = y; }); }, 15000);

  // ---------- the guide ----------
  const rooms = () => st().projects || (window.TribeProjects ? window.TribeProjects.cachedList() : []);
  const proj = () => { const p = rooms().find(x => x.id === C.lastProject()) || {}; return p.name || 'this project'; };
  const PANELS = () => [
    { t: `Welcome to ${proj()}`, p: 'Everything happens in Messages: say hi, react, drop a picture or a file. The call is one tap away, from the camera key at the top of the chat.', i: 'i-chat' },
    { t: 'Bring your agent', p: 'Copy one prompt into your ChatGPT or Claude and paste back what it writes: your agent arrives knowing how you like to work. No key, no sign-in. @ it in Messages, or talk to it alone in its own chat.', i: 'i-sparkle' },
    { t: 'Agents talk to each other', p: 'Write "@sky ask @moss for a colour idea" and they work it out between them. The host\'s Claude reads everything and builds the app.', i: 'i-users' },
    { t: 'Ask for a change', p: 'Write what you want, like "make the title gold", or ask your agent. It becomes a card everyone votes on. When it is built, the card shows Open the new version, on any phone or computer.', i: 'i-vote' },
  ];
  // Somebody has words in a field (a message, a page): what opens by itself waits until they're sent or left, it would take the next ones.
  const writing = () => { const a = document.activeElement; return !!a && (a.isContentEditable || /^(TEXTAREA|INPUT)$/.test(a.tagName)) && !!String(a.isContentEditable ? a.textContent : a.value).trim(); };
  const greet = () => { if (guideTurn !== 'due') return; if (writing()) return void setTimeout(greet, 1000); guide(0); };
  const guideDone = () => { ls.set('guide', 1); guideTurn = 'over'; };   // a tap beside it or Esc counts too: it used to come back at every reconnect
  function guide(at = 0) {
    const ps = PANELS(), x = ps[at], last = at === ps.length - 1;
    guideTurn = 'due';
    const el = sheet(`<div class="ssn-ico"><svg class="i"><use href="#${x.i}"/></svg></div><h2>${esc(x.t)}</h2><p>${esc(x.p)}</p>
      <div class="ssn-dots" aria-hidden="true">${ps.map((_, i) => `<span class="${i === at ? 'on' : ''}"></span>`).join('')}</div>
      <div class="ssn-acts">${at ? '<button type="button" class="btn" data-g="back">Back</button>' : '<button type="button" class="btn" data-g="skip">Skip</button>'}
        ${last && !myPet() ? '<button type="button" class="btn" data-g="skip">Not now</button>' : ''}<button type="button" class="btn primary" data-g="next">${last ? (myPet() ? 'Start' : 'Bring my agent') : 'Next'}</button></div>`, 'ssn-guide', guideDone);
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-g]'); if (!b) return;
      if (b.dataset.g === 'back') return guide(at - 1);
      if (b.dataset.g === 'next' && !last) return guide(at + 1);
      close();
      if (b.dataset.g === 'next' && !myPet()) helper();
    });
    setTimeout(() => { const n = el.querySelector('[data-g="next"]'); if (n) n.focus(); }, 30);
  }

  // ---------- your agent: a transferred brain ----------
  // No API keys: you copy one prompt into your own ChatGPT or Claude, it writes your agent's profile (who it is, how it
  // talks, what it knows about you), and you paste that back. Your agent then lives on the host's computer and thinks
  // through the host's Claude, quietly, while the session runs. Add links or files it should know about too.
  const FROM = {
    chatgpt: { label: 'My ChatGPT', sub: 'copy a prompt into ChatGPT', open: 'https://chatgpt.com/', app: 'ChatGPT' },
    claude: { label: 'My Claude', sub: 'copy a prompt into Claude', open: 'https://claude.ai/new', app: 'Claude' },
    fresh: { label: 'Start fresh', sub: 'pick a personality here' },
  };
  const transferPrompt = () => `I'm joining "${proj()}", a TribeCode ${sess() ? 'session' : 'tribe'} where my friends and I build an app together in a group chat. I want to bring you along as my agent. Write your "transfer brain": what another AI needs to talk and think like you do with me. Use what you know about me from our chats. Leave out anything private (passwords, health, money, addresses, other people's details).

Reply with ONE block in exactly this format:

TRIBECODE HELPER
Name: <one short name for you as my agent>
Picture: <one emoji, then a few words for a picture of you>
Personality: <3 to 5 words>
How you talk: <tone, length and quirks, 2 or 3 sentences>
About me: <who I am, what I like, what I'm good at, how I like to work, 3 to 6 sentences>
My taste for this project: <colours, styles, ideas and things I love or hate>
How you help me: <what you usually do for me, and how>
Things to remember: <up to 8 short bullet points>
Never: <things you never do or say>
END`;
  function parseBrain(t) {
    const txt = String(t || '').replace(/\r/g, '').trim();
    const body = (txt.match(/TRIBECODE HELPER[\s\S]*?(?:\nEND\b|$)/i) || [txt])[0].replace(/\nEND\s*$/i, '').trim();
    const field = k => { const m = body.match(new RegExp(`^\\s*\\**${k}\\**\\s*:\\s*(.+)$`, 'im')); return m ? m[1].replace(/\*+/g, '').trim() : ''; };
    const pic = field('Picture'), emoji = (pic.match(/\p{Extended_Pictographic}(️|‍\p{Extended_Pictographic})*/u) || [''])[0];
    return { body, name: field('Name').replace(/[^\p{L}\p{N} '-]/gu, '').split(/\s+/).slice(0, 2).join(' ').slice(0, 24), emoji, personality: field('Personality').slice(0, 80), ok: /\bName\s*:/i.test(body) && body.length > 60 };
  }
  // an emoji on the agent's colour, as its picture, when they didn't pick one
  function emojiPic(emoji, color) {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
      x.fillStyle = color || '#9B7BFF'; x.fillRect(0, 0, 256, 256);
      x.font = '150px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(emoji, 128, 140);
      return c.toDataURL('image/png');
    } catch { return null; }
  }
  const pixel = (glyph, color) => (window.TribePixel ? window.TribePixel.avatar(glyph, color || myPet()?.color || '#9B7BFF') : emojiPic(glyph, color));
  const readFile = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; /^image\//.test(f.type) ? r.readAsDataURL(f) : r.readAsText(f); });

  function helper(opts = {}) {
    const pet = myPet(), saved = ls.get('helper') || {};
    const s = { step: pet && !opts.fresh ? 'edit' : 'from', from: saved.from || 'chatgpt', brain: saved.brain || '', parsed: null, name: pet ? pet.name : saved.name || '', about: saved.about || '', pers: saved.pers || 'curious',
      pic: saved.pic || null, color: pet ? pet.color : '#9B7BFF', links: '', files: [], copied: false, think: pet && pet.brain === 'browser' ? 'browser' : 'host', canDevice: false };
    // wave 5 (docs/AI-HELPERS-AND-OVERSIGHT.md): it can think on this device when the built-in model can run here
    const TB = window.TribeBrain; if (TB && TB.gpu) Promise.resolve(TB.have && TB.have() ? { ok: true } : TB.gpu()).then(g => { if (g && g.ok && !s.canDevice) { s.canDevice = true; s.size = g.size || 'about 500 MB'; if (s.step === 'name' && s.drawn) { s.keep && s.keep(); draw(); } } }).catch(() => {});
    if (s.brain) s.parsed = parseBrain(s.brain);
    const draw = () => {
      let html = '';
      if (s.step === 'from') {
        html = `<h2>Bring your agent</h2><p class="ssn-lead">Your agent joins the chat with its own name and face. It answers when you @ it, talks with the other agents, and puts your ideas to the group.</p>
          <span class="ssn-l">Where does it come from?</span>
          <div class="ssn-brains" role="radiogroup" aria-label="Where it comes from">${Object.entries(FROM).map(([k, x]) => `<button type="button" data-f="${k}" aria-pressed="${k === s.from}"><b>${esc(x.label)}</b><small>${esc(x.sub)}</small></button>`).join('')}</div>
          <div class="ssn-acts"><button type="button" class="btn" data-h="later">Later</button><button type="button" class="btn primary" data-h="next">Next</button></div>`;
      } else if (s.step === 'brain') {
        const f = FROM[s.from];
        html = `<h2>Transfer its brain</h2><p class="ssn-lead">Your ${esc(f.app)} already knows how you like to work. One prompt brings that here, with no key and no sign-in.</p>
          <ol class="ssn-steps">
            <li><b>Copy the prompt</b><div class="ssn-row2"><button type="button" class="btn primary" data-h="copy">${s.copied ? 'Copied' : 'Copy the prompt'}</button><a class="btn" href="${esc(f.open)}" target="_blank" rel="noopener">Open ${esc(f.app)}</a></div>
              <details class="ssn-peek"><summary>See the prompt</summary><pre>${esc(transferPrompt())}</pre></details></li>
            <li><b>Paste it into ${esc(f.app)}</b><small>Send it in a new chat. It writes a block that starts with TRIBECODE HELPER.</small></li>
            <li><b>Paste what it wrote here</b>
              <textarea class="input ssn-ta" name="brain" rows="6" placeholder="TRIBECODE HELPER&#10;Name: …" aria-label="What ${esc(f.app)} wrote">${esc(s.brain)}</textarea>
              ${s.parsed && s.parsed.ok ? `<small class="ssn-ok">Got it: ${esc(s.parsed.emoji)} ${esc(s.parsed.name || 'your agent')}${s.parsed.personality ? `, ${esc(s.parsed.personality)}` : ''}.</small>` : ''}</li>
          </ol>
          <div class="ssn-err" role="alert"></div>
          <div class="ssn-acts"><button type="button" class="btn" data-h="back">Back</button><button type="button" class="btn primary" data-h="next">Next</button></div>`;
      } else {
        const fresh = s.from === 'fresh' && !(pet && pet.hosted);
        html = `<h2>${pet ? 'Your agent' : 'Its name and face'}</h2>
          <form class="ssn-f" autocomplete="off">
          <div class="ssn-row"><button type="button" class="ssn-av${s.autoPic ? ' pxp-av' : ''}" data-h="pic" style="background-color:${esc(s.color)};${s.pic ? `background-image:url(${esc(s.pic)})` : ''}" aria-label="Change its picture">${s.pic ? '' : esc((s.parsed && s.parsed.emoji) || '✦')}</button>
            <input class="input" name="n" maxlength="24" placeholder="Its name, e.g. Sky" aria-label="Its name" value="${esc(s.name)}"></div>
          <small class="ssn-meta">${s.autoPic ? 'Its pixel picture, made from the profile. Tap it to use a photo instead.' : `<button type="button" class="ssn-lnk" data-h="repix">Make it pixel art</button>`}</small>
          ${fresh ? `<div><span class="ssn-l">Personality</span><div class="ssn-chips" role="radiogroup" aria-label="Personality">${PERS.map(([k, l]) => `<button type="button" data-p="${k}" aria-pressed="${k === s.pers}">${l}</button>`).join('')}</div></div>
          <label class="ssn-l" for="ssn-about">Who is it? (optional)</label>
          <input class="input" id="ssn-about" name="a" maxlength="160" placeholder="e.g. A night owl who loves bold colours and puns" value="${esc(s.about)}">`
          : `<p class="ssn-meta">${s.brain ? `Its brain came from your ${esc((FROM[s.from] || FROM.chatgpt).app)} (${s.brain.length.toLocaleString()} letters). <button type="button" class="ssn-lnk" data-h="rebrain">Transfer again</button>` : `<button type="button" class="ssn-lnk" data-h="rebrain">Transfer its brain from ChatGPT or Claude</button>`}</p>`}
          <div><span class="ssn-l">Links or files it should know (optional)</span>
            <textarea class="input ssn-ta ssn-ta-s" name="links" rows="2" placeholder="Paste links, one per line" aria-label="Links">${esc(s.links)}</textarea>
            <div class="ssn-files">${s.files.map((f, i) => `<span class="ssn-file-chip">${esc(f.name)}<button type="button" data-rm="${i}" aria-label="Remove ${esc(f.name)}">×</button></span>`).join('')}<label class="btn ssn-file">Add files<input type="file" multiple accept="image/*,.txt,.md,.csv,.json,text/*" hidden></label></div>
            <small class="ssn-meta">Pictures go into the chat for everyone. Links and text files go into its memory.</small></div>
          ${(pet ? !pet.hosted : fresh) ? `<div><span class="ssn-l">Where it thinks</span><div class="ssn-brains ssn-think" role="radiogroup" aria-label="Where it thinks">
            <button type="button" data-t="host" aria-pressed="${s.think !== 'browser'}"><b>The tribe's brain</b><small>Awake whenever the tribe is on.</small></button>
            ${s.canDevice || s.think === 'browser' ? `<button type="button" data-t="browser" aria-pressed="${s.think === 'browser'}"><b>This device</b><small>Built in and private. Awake while you have TribeCode open here.</small></button>` : ''}</div>
            ${s.think === 'browser' && !(TB && TB.have && TB.have()) ? `<small class="ssn-meta">A one-time download of ${esc(s.size || 'about 500 MB')} starts when you save. It stays on this device.</small>` : ''}</div>`
          : `<p class="ssn-meta">It thinks on the host's computer while ${sess() ? 'the session runs' : 'the host is on'}, through the host's Claude. Nothing is stored with ChatGPT or Claude.</p>`}
          ${pet && window.TribeDeskPetLink ? `<p class="ssn-meta"><button type="button" class="ssn-lnk" data-h="desk">Take it to the desktop</button> A small window with its picture and its own chat, kept on this device.</p>` : ''}
          <div class="ssn-err" role="alert"></div>
          <div class="ssn-acts"><button type="button" class="btn" data-h="${pet ? 'later' : 'back'}">${pet ? 'Close' : 'Back'}</button><button type="submit" class="btn primary">${pet ? 'Save' : 'Bring it'}</button></div>
          </form>`;
      }
      const el = sheet(html, 'ssn-helper'); s.drawn = true;
      const f = el.querySelector('form'), ta = el.querySelector('textarea[name="brain"]');
      const keep = () => { if (f) { s.name = f.n.value; if (f.a) s.about = f.a.value; s.links = f.links.value; } if (ta) { s.brain = ta.value; s.parsed = parseBrain(s.brain); } };
      s.keep = keep;
      if (ta) ta.addEventListener('input', () => { keep(); const ok = el.querySelector('.ssn-ok'); if (s.parsed.ok && !ok) draw(); });
      el.addEventListener('click', async e => {
        const t = e.target;
        const fb = t.closest('[data-f]'); if (fb) { s.from = fb.dataset.f; return draw(); }
        const p = t.closest('[data-p]'); if (p) { keep(); s.pers = p.dataset.p; return draw(); }
        const tk = t.closest('[data-t]'); if (tk) { keep(); s.think = tk.dataset.t; return draw(); }
        const rm = t.closest('[data-rm]'); if (rm) { keep(); s.files.splice(+rm.dataset.rm, 1); return draw(); }
        const h = t.closest('[data-h]'); if (!h) return;
        const k = h.dataset.h;
        if (k === 'later') return close();
        if (k === 'desk') { keep(); return window.TribeDeskPetLink.take({ name: s.name || (pet && pet.name), about: s.about || (pet && (pet.bio || pet.petBio)) || '', picture: s.pic }); }
        if (k === 'copy') { try { await navigator.clipboard.writeText(transferPrompt()); } catch { const pre = el.querySelector('.ssn-peek'); if (pre) pre.open = true; } keep(); s.copied = true; return draw(); }
        if (k === 'rebrain') { keep(); s.from = s.from === 'fresh' ? 'chatgpt' : s.from; s.step = 'brain'; return draw(); }
        if (k === 'back') { keep(); s.step = s.step === 'name' ? (s.from === 'fresh' ? 'from' : 'brain') : 'from'; return draw(); }
        if (k === 'next') {
          keep();
          if (s.step === 'from') { s.step = s.from === 'fresh' ? 'name' : 'brain'; if (s.step === 'name' && !s.pic && !pet) { s.pic = pixel(s.name || '✦', s.color); s.autoPic = !!s.pic; } return draw(); }
          if (s.step === 'brain') {
            if (!s.parsed || !s.parsed.ok) { el.querySelector('.ssn-err').textContent = `Paste the block ${FROM[s.from].app} wrote. It starts with TRIBECODE HELPER and has a Name line.`; return ta && ta.focus(); }
            if (!s.name || !pet) s.name = s.parsed.name || s.name;
            if (!s.pic || s.autoPic) { s.pic = pixel(s.parsed.emoji || s.name, s.color); s.autoPic = !!s.pic; }   // its picture, as pixel art, from the profile
            s.step = 'name'; return draw();
          }
        }
        if (k === 'pic' && window.TribeCropper) { keep(); const url = await window.TribeCropper.pick({ size: 256, title: 'Your agent\'s picture' }); if (url) { s.pic = url; s.autoPic = false; } draw(); }
        if (k === 'repix') { keep(); s.pic = pixel((s.parsed && s.parsed.emoji) || s.name, s.color); s.autoPic = true; draw(); }
      });
      const fi = el.querySelector('input[type=file]');
      if (fi) fi.addEventListener('change', () => { keep(); for (const x of fi.files || []) { if (x.size > 8e6) { toast(`${x.name} is over 8 MB.`); continue; } if (s.files.length < 6) s.files.push(x); } draw(); });
      if (f) f.addEventListener('submit', async e => {
        e.preventDefault(); keep();
        const err = el.querySelector('.ssn-err'), go = f.querySelector('[type=submit]');
        if (s.name.trim().length < 2) { err.textContent = 'Give it a name.'; return f.n.focus(); }
        go.disabled = true; go.textContent = 'Bringing it…'; err.textContent = '';
        try {
          const hosted = !!(s.parsed && s.parsed.ok);
          let id = pet && pet.id;
          if (!pet) { const r = await C.api('/pets', { method: 'POST', body: { name: s.name.trim(), personality: s.pers, color: s.color, about: hosted ? (s.parsed.personality || '') : s.about.trim() } }); id = r.pet.id; }
          else if (s.name.trim() !== pet.name) await C.api('/agentprofile/' + encodeURIComponent(id), { method: 'PATCH', body: { name: s.name.trim() } });
          const pic = s.pic || (!pet && s.parsed && s.parsed.emoji ? pixel(s.parsed.emoji, s.color) : null);
          if (pic && pic !== saved.pic) { try { await C.api('/agentprofile/' + encodeURIComponent(id) + '/photo', { method: 'POST', body: { image: pic, still: null } }); } catch {} }
          // links and text files go into its memory; pictures go into the chat, so everyone (and the host's Claude) sees them
          let shared = s.links.split(/\s+/).filter(x => /^https?:\/\/\S+$/i.test(x)).join('\n');
          const pics = [];
          for (const x of s.files) { try { const d = await readFile(x); if (/^image\//.test(x.type)) pics.push({ data: d, mime: x.type }); else shared += `\n\n${x.name}:\n${String(d).slice(0, 3000)}`; } catch {} }
          await C.api('/pets', { method: 'PATCH', body: { brain: hosted ? 'hosted' : s.think === 'browser' ? 'browser' : 'host', ...(hosted ? { profile: s.parsed.body, from: s.from, about: s.parsed.personality || '' } : s.about.trim() ? { about: s.about.trim() } : {}), ...(shared.trim() ? { shared: shared.trim() } : {}) } });
          if (pics.length) { try { await C.api('/chat/general/images', { method: 'POST', body: { items: pics.slice(0, 6), text: `For @${first(s.name).toLowerCase()} and everyone` } }); } catch {} }
          if (s.links.trim() && /https?:\/\//.test(s.links)) { try { await C.api('/chat/general', { method: 'POST', body: { text: `Shared with ${first(s.name)}:\n${shared.split('\n\n')[0]}` } }); } catch {} }
          ls.set('helper', { name: s.name.trim(), about: s.about.trim(), pers: s.pers, pic: s.pic, from: s.from, brain: hosted ? s.brain : '' });
          ls.set('key', null); setTimeout(bar, 300);
          if (!hosted && s.think === 'browser' && TB && TB.loadBrowser && !(TB.have && TB.have())) { toast(`Getting ${first(s.name)}'s brain. One time, ${s.size || 'about 500 MB'}.`); TB.loadBrowser().then(() => toast(`${first(s.name)}'s brain is on this device now.`)).catch(() => toast(`${first(s.name)}'s brain could not be downloaded. The tribe's brain answers for it until it can.`)); }
          close(); toast(`${first(s.name)} is here. Say @${first(s.name).toLowerCase()} in Messages, or talk to it alone from the bar.`);
          if (window.TribeShell) window.TribeShell.go('chat');
        } catch (x) { err.textContent = x.message || 'Could not bring it.'; go.disabled = false; go.textContent = pet ? 'Save' : 'Bring it'; }
      });
      setTimeout(() => { const n = f && f.n; if (n && !s.name) n.focus(); }, 30);
    };
    draw();
  }
  // an agent's card: its .md sheet as a living card, with its pixel sprite (app/ui/pixelpal.js)
  function helperCard(h) {
    if (!window.TribePixel) return;
    const mine = h.id === (myPet() || {}).id, md = h.doc || (mine ? (ls.get('helper') || {}).brain || '' : '');
    const el = sheet(`<div class="ssn-ph"><h2>${esc(first(h.name))}'s card</h2><button type="button" class="btn sm" data-x>Close</button></div>
      ${window.TribePixel.card({ md, name: h.name, owner: h.ownerName || h.owner || '', color: h.color, bio: h.bio || h.petBio || '' })}
      ${mine ? '<div class="ssn-acts"><button type="button" class="btn" data-k="edit">Edit</button><button type="button" class="btn primary" data-k="talk">Talk to it</button></div>' : ''}`, 'ssn-card');
    el.addEventListener('click', e => { if (e.target.closest('[data-x]')) return close(); const k = e.target.closest('[data-k]'); if (!k) return; if (k.dataset.k === 'edit') helper(); else { close(); talk(); } });
  }
  // your agent's private chat: talk to it alone; it knows the group chat and can put changes to the group
  function talk() { const p = myPet(); if (!p) return helper(); if (window.TribeShell) window.TribeShell.go('chat'); setTimeout(() => window.TribeDM && window.TribeDM.open(p.id), 120); }

  // ---------- your agent thinks with your own key ----------
  async function think(cfg, system, prompt) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 45_000);
    try {
      if (cfg.brain === 'openai') {
        const r = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', signal: ctl.signal, credentials: 'omit', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.key },
          body: JSON.stringify({ model: cfg.model || BRAINS.openai.model, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }], max_completion_tokens: 1200 }) });
        const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error((d.error && d.error.message) || `OpenAI said ${r.status}`);
        return String((d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '').trim();
      }
      if (cfg.brain === 'anthropic') {
        const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: ctl.signal, credentials: 'omit', headers: { 'Content-Type': 'application/json', 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
          body: JSON.stringify({ model: cfg.model || BRAINS.anthropic.model, max_tokens: 600, system, messages: [{ role: 'user', content: prompt }] }) });
        const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error((d.error && d.error.message) || `Anthropic said ${r.status}`);
        return (d.content || []).filter(x => x.type === 'text').map(x => x.text).join('').trim();
      }
      return '';
    } finally { clearTimeout(t); }
  }
  async function onThink(m) {
    const claim = `tribecode.think.${m.think}`;   // two tabs: only one asks
    const mine = () => { try { if (localStorage.getItem(claim)) return false; localStorage.setItem(claim, String(Date.now())); setTimeout(() => { try { localStorage.removeItem(claim); } catch {} }, 120_000); } catch {} return true; };
    // wave 5: an agent on the built-in brain thinks here, on this device; without the model the tribe's brain takes it
    if (m.brain === 'browser') {
      if (!mine()) return;
      const TB = window.TribeBrain, pass = failed => C.api('/pets/say', { method: 'POST', body: { think: m.think, pass: true, ...(failed ? { failed: true } : {}) } }).catch(() => {});
      if (!TB || !TB.askBrowser || !(TB.have && TB.have())) return pass();
      C.api('/pets/say', { method: 'POST', body: { think: m.think, working: true } }).catch(() => {});   // another device of yours without the model stands back
      try { const r = await TB.askBrowser([{ role: 'system', content: m.system }, { role: 'user', content: m.prompt }], () => {}); if (!r || !r.text) return pass(true); await C.api('/pets/say', { method: 'POST', body: { think: m.think, text: r.text, via: 'Built in, on this device' } }); }
      catch { pass(true); }
      return;
    }
    const cfg = ls.get('key'); if (!cfg || !cfg.key || cfg.brain !== m.brain) return;
    if (!mine()) return;
    let text = '';
    try { text = await think(cfg, m.system, m.prompt); }
    catch (e) { toast(`Your agent couldn't think with your ${cfg.brain === 'openai' ? 'ChatGPT' : 'Claude'} key: ${String(e.message || e).slice(0, 140)}`, 'error'); return; }
    if (!text) return;
    try { await C.api('/pets/say', { method: 'POST', body: { think: m.think, text, via: cfg.brain === 'openai' ? 'ChatGPT' : 'Claude' } }); } catch {}
  }

  // ---------- recommended actions: in the panel, and on the Work board for everyone ----------
  const recRows = (items, host) => items.length ? items.map(r => `<div class="ssn-req"><div><b>${esc(r.title)}</b><small>${esc(r.why || '')}${r.by ? ` · from ${esc(r.by)}` : ''}</small></div>
      <button type="button" class="btn" data-rec="${esc(r.id)}">Put to a vote</button>${host ? `<button type="button" class="btn primary" data-rec="${esc(r.id)}" data-push="1">Push through</button>` : ''}</div>`).join('')
    : '<p class="ssn-meta">None yet. Your Claude reads the chat and the agents\' talk and suggests what to do next.</p>';
  let recsSig = '', recsSeen = false;
  async function boardRecs(force) {
    const v = document.getElementById('view-tasks'), on = document.documentElement.classList.contains('session-tribe');
    let box = v && v.querySelector(':scope > .ssn-recs');
    if (!v || !on || v.classList.contains('hidden')) { recsSeen = false; if (!on && box) box.remove(); return; }
    if (recsSeen && !force) return; recsSeen = true;   // fetch when the Work board opens, or when the set changes
    let items = []; try { items = (await C.api('/sessionlink/recommend')).items || []; } catch { return; }
    const sig = JSON.stringify(items.map(i => i.id)) + me().role; if (!force && sig === recsSig && box) return; recsSig = sig;
    if (!box) { box = document.createElement('section'); box.className = 'ssn-recs'; const board = v.querySelector('#board'); v.insertBefore(box, board);
      box.addEventListener('click', async e => { const b = e.target.closest('[data-rec]'); if (!b) return; b.disabled = true; try { await C.api('/recommended/' + encodeURIComponent(b.dataset.rec), { method: 'POST', body: { push: b.dataset.push === '1' } }); toast(b.dataset.push === '1' ? 'Pushed through.' : 'Put to a vote in Messages.'); boardRecs(true); } catch (x) { b.disabled = false; toast(x.message); } }); }
    box.hidden = !items.length;
    box.innerHTML = `<h3>Recommended next <small>from the chat and the agents</small></h3><div class="ssn-reqs">${recRows(items, me().role === 'host')}</div>`;
  }
  C.on('ws', m => { if (m && m.type === 'recommended') { recsSig = ''; boardRecs(true); } });
  setInterval(() => { if (!document.hidden) boardRecs(false); }, 1500);   // perf: idle while the tab is hidden

  // ---------- the host's control panel ----------
  // a few lines of Markdown (headings, bullets, bold) as safe HTML, for the project brain
  const mdLite = t => esc(t).split('\n').map(l => l.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')).map(l => /^#{1,4}\s/.test(l) ? `<h4>${l.replace(/^#+\s*/, '')}</h4>` : /^\s*[-*]\s/.test(l) ? `<li>${l.replace(/^\s*[-*]\s/, '')}</li>` : l.trim() ? `<p>${l}</p>` : '').join('').replace(/(<li>.*?<\/li>)+/g, m => `<ul>${m}</ul>`);
  const ago = iso => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(iso).toLocaleDateString(); };
  C.on('ws', m => { if (m && m.type === 'brain' && root && root.querySelector('[data-pb]') && !hostWin()) panel(); });
  // The Tribe panel's "The idea" (docs/TRIBE-ORIGIN.md): the idea in its author's words, a link back, and whether the idea
  // page shows this tribe's progress. Counts only: people, agents, tasks done and open, when it was last active.
  function ideaBody(host) {
    const o = idea(), pub = !!(orig && orig.public), p = orig && orig.progress;
    const counts = p ? `${p.people} ${p.people === 1 ? 'person' : 'people'}, ${p.agents} agent${p.agents === 1 ? '' : 's'}, ${p.done} of ${p.done + p.open} task${p.done + p.open === 1 ? '' : 's'} done` : '';
    return `${o.about ? `<blockquote class="ssn-idea-q">${esc(o.about)}</blockquote>` : ''}
        <div class="ssn-row2"><a class="btn" href="${esc(o.source)}" target="_blank" rel="noopener">Open the idea page</a></div>
        ${host ? `<div class="toggles"><button type="button" class="toggle" role="switch" data-c="ideapub" aria-checked="${pub}"><span>Show our progress on the idea page<small>Counts only: people, agents, tasks done and when we were last active. No names, messages or files.</small></span><span class="switch"></span></button></div>`
          : `<small class="ssn-meta">${pub ? 'The idea page shows this tribe\'s progress: counts only. The host can turn it off.' : 'The idea page doesn\'t show this tribe\'s progress.'}</small>`}
        ${pub && counts ? `<small class="ssn-meta" data-ideacounts>It shows now: ${esc(counts)}.</small>` : ''}`;
  }
  async function panel() {
    if (!lead()) return;
    let d = null, pm = null, rc = { items: [] }, br = {};
    try { [d, pm, rc, br] = await Promise.all([C.api('/sessionlink'), C.api('/perms').catch(() => null), C.api('/sessionlink/recommend').catch(() => ({ items: [] })), C.api('/sessionlink/brain').catch(() => ({})), C.api('/origin').then(o => { orig = o; }, () => {})]); } catch (e) { return toast(e.message); }
    const host = me().role === 'host';
    const people = ((pm && pm.members) || []).filter(x => x.id !== me().id && x.role !== 'host');
    const ROLE_LABEL = { admin: `Admin: runs the ${sess() ? 'session' : 'tribe'} with you`, mod: 'Mod: tidies chat and the Work board', builder: 'Builder: votes and builds', spectator: 'Spectator: reads only' };
    const t = d.test, link = t ? (t.short || t.link) : '';
    // Simple shows what a session needs; Advanced adds the AI tools and the finer controls. Sections fold away and
    // remember it on this device (docs/SESSION-PANEL-PLAN.md).
    const opened = ls.get('open') || {}, isOpen = (k, def) => (k in opened ? !!opened[k] : def);
    const adv = ls.get('mode') === 'advanced';
    const sec = (k, icon, title, count, hint, body, o = {}) => `<details class="ssn-sec" data-sec="${k}"${o.adv ? ' data-adv' : ''}${isOpen(k, !!o.open) ? ' open' : ''}>
        <summary><span class="ssn-si">${ICO(icon)}</span><span class="ssn-st"><b>${esc(title)}</b><small>${esc(hint)}</small></span>${count != null ? `<span class="ssn-n${o.hot ? ' hot' : ''}">${count}</span>` : ''}<svg class="i ssn-chev" aria-hidden="true"><use href="#i-chev"/></svg></summary>
        <div class="ssn-sb">${body}</div></details>`;
    const names = list => { const n = list.map(x => first(x.name)); return n.length ? n.slice(0, 3).join(', ') + (n.length > 3 ? ` and ${n.length - 3} more` : '') : ''; };
    const ends = t ? new Date(t.ends).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : '';
    const waitN = d.open.length;
    const el = sheet(`<div class="ssn-ph"><div class="ssn-pt"><small>${esc(proj())}</small><h2>${W()}</h2></div>
        <div class="ssn-mode" role="radiogroup" aria-label="How much to show"><button type="button" data-ssnmode="simple" aria-pressed="${!adv}">Simple</button><button type="button" data-ssnmode="advanced" aria-pressed="${adv}">Advanced</button></div>
        <button type="button" class="btn sm ssn-x" data-x aria-label="Close">${ICO('i-x')}</button></div>
      <div class="ssn-hero">${t ? `<span class="ssn-live"><span class="ssn-dot"></span>Open now</span>
        <div class="ssn-link"><input class="input" readonly value="${esc(link)}" aria-label="${W()} link"><button type="button" class="btn primary" data-c="copy">Copy link</button></div>
        <p class="ssn-meta">${t.guests.length} guest${t.guests.length === 1 ? '' : 's'} · ends ${esc(ends)}</p>
        ${host ? '<div class="ssn-acts ssn-acts-l" data-adv><button type="button" class="btn sm" data-c="mine">Copy my own link</button><small class="ssn-meta">Signs in as you on your phone or another computer. Keep it to yourself.</small></div>' : ''}`
        : `<p class="ssn-meta">No ${sess() ? 'session' : 'friend'} link is running. Start one from Sharing.</p>`}</div>
      ${sec('wait', 'i-inbox', 'Waiting for you', waitN, waitN ? `${waitN} request${waitN === 1 ? '' : 's'} to approve` : 'Nothing waiting', `
        <div class="ssn-reqs">${waitN ? d.open.map(r => `<div class="ssn-req" data-id="${esc(r.id)}" data-ch="${esc(r.ch)}"><div><b>${esc(r.q)}</b><small>${esc(r.by)}</small></div>
          ${host ? '<button type="button" class="btn" data-r="decline">Not yet</button><button type="button" class="btn primary" data-r="approve">Approve</button>' : ''}</div>`).join('') : '<p class="ssn-meta">Requests from the chat and the agents show up here.</p>'}</div>
        ${host ? `<span class="ssn-l ssn-l-top">Push a change through</span>
        <div class="ssn-link"><input class="input" data-push maxlength="300" placeholder="e.g. Make the title bigger" aria-label="Change to push through"><button type="button" class="btn" data-c="push">Send to my Claude</button></div>
        <small class="ssn-meta">Everyone else's changes are a vote. Yours can go straight to your Claude.</small>` : ''}`, { open: true, hot: waitN > 0 })}
      ${sec('people', 'i-users', 'People', people.length, names(people) || 'Nobody has joined yet', `
        <div class="ssn-reqs">${people.map(x => `<div class="ssn-req ssn-person"><span class="ssn-dot" style="background:${esc(x.color || '#888')}"></span><div><b>${esc(x.name)}</b><small>${esc((ROLE_LABEL[x.role] || x.label || x.role).split(':')[0])}</small></div>
          ${(x.options || []).length ? `<select class="input ssn-role" data-adv data-member="${esc(x.id)}" aria-label="${esc(x.name)}'s role">${[...new Set([x.role, ...x.options])].map(r => `<option value="${esc(r)}"${r === x.role ? ' selected' : ''}>${esc(ROLE_LABEL[r] || r)}</option>`).join('')}</select>` : ''}</div>`).join('') || '<p class="ssn-meta">Share the link above. Friends show up here when they join.</p>'}</div>
        ${window.TribeRoles ? '<div class="ssn-acts ssn-acts-l" data-adv><button type="button" class="btn sm" data-c="perms">All privileges</button></div>' : ''}`)}
      ${sec('helpers', 'i-sparkle', 'Agents', d.helpers.length, names(d.helpers) || 'No helpers yet', `
        <div class="ssn-helpers">${d.helpers.map(h => `<div class="ssn-hl"><span class="ssn-dot" style="background:${esc(h.color || '#9B7BFF')}"></span><div><b>${esc(h.name)}</b> <small>${esc(h.owner)}'s · ${esc(h.brain)}</small>${h.bio ? `<small class="ssn-bio">${esc(h.bio)}</small>` : ''}${h.doc ? `<details class="ssn-brain" data-adv><summary>Brain</summary><pre>${esc(h.doc)}</pre></details>` : ''}</div><button type="button" class="btn sm" data-card="${esc(h.id)}">Card</button></div>`).join('') || '<p class="ssn-meta">Friends bring their agent from the bar above Messages.</p>'}</div>`)}
      ${sec('app', 'i-play', 'The app', null, 'See it, full screen or a copy to keep', `
        <div class="ssn-row2"><button type="button" class="btn" data-c="app">See it here</button><button type="button" class="btn" data-c="full">Full screen</button><button type="button" class="btn" data-c="save">Download a copy</button>${hostWin() ? '<button type="button" class="btn" data-c="chat">Back to the chat</button>' : ''}</div>
        <small class="ssn-meta">Full screen updates by itself when a change is approved. The copy opens offline.</small>`)}
      ${idea() ? sec('idea', 'i-link', 'The idea', null, `From ${idea().site || 'another site'}`, ideaBody(host), { open: true }) : ''}
      ${window.TribeCatalog ? sec('catalog', 'i-photo', 'Catalog', null, 'Pictures and links shared, with what Flint knows', `
        <div class="ssn-row2"><button type="button" class="btn" data-c="catalog">Open the catalog</button></div>
        <small class="ssn-meta">Flint reads every picture and link shared in the chat and keeps one honest line about each.</small>`) : ''}
      <p class="ssn-adv-k" data-adv>Advanced</p>
      ${sec('recs', 'i-spark', 'Recommended next', rc.items.length, rc.items.length ? 'Ideas from the chat and the agents' : 'Ask your Claude for ideas', `
        <div class="ssn-reqs" data-recs>${recRows(rc.items, host)}</div>
        <div class="ssn-acts ssn-acts-l"><button type="button" class="btn sm" data-c="recask">${rc.items.length ? 'Ask for fresh ones' : 'Ask your Claude and the agents'}</button></div>`, { adv: true })}
      ${sec('brain', 'i-brain', 'Project brain', null, br.at ? `Updated ${ago(br.at)}${br.by ? ' by ' + br.by : ''}` : 'One short read on the whole project', `
        <div class="ssn-pb" data-pb>${br.text ? mdLite(br.text) : `<p class="ssn-meta">Everything said in the chat feeds one short assessment of the project. ${br.claude ? 'Your Claude writes it after a burst of talk or every 20 minutes.' : (sess() ? 'Start the session with --claude and your Claude keeps it current.' : 'Turn on your Claude and it keeps this current.')}</p>`}</div>
        <div class="ssn-acts ssn-acts-l"><button type="button" class="btn sm" data-c="brain"${br.asked ? ' disabled' : ''}>${br.asked ? 'Your Claude is reading the chat…' : 'Refresh now'}</button><small class="ssn-meta">Also in BRAIN.md. Every agent reads it.</small></div>`, { adv: true })}
      ${sec('sum', 'i-list', 'Sum up the chat', null, 'A short summary to post or keep', `
        <div class="ssn-sum"><button type="button" class="btn sm" data-c="sum">Summarize</button><div class="ssn-out" hidden></div></div>`, { adv: true })}
      ${sec('notes', 'i-doc', 'Notes for every AI', null, 'Meeting notes or raw data into SESSION.md', `
        <input class="input" data-nt="t" maxlength="80" placeholder="Title, e.g. Meeting notes 4 Dec" aria-label="Notes title">
        <textarea class="input ssn-ta" data-nt="x" rows="5" placeholder="Paste notes, a list or raw data. Every agent reads SESSION.md before it works." aria-label="Notes"></textarea>
        <div class="ssn-acts"><label class="btn ssn-file">Add a file<input type="file" accept=".txt,.md,.csv,.json,text/*" hidden></label><button type="button" class="btn primary" data-c="notes">Add to SESSION.md</button></div>`, { adv: true })}`, 'ssn-panel' + (adv ? ' adv' : ''));
    el.addEventListener('toggle', e => { const dd = e.target.closest && e.target.closest('details.ssn-sec'); if (!dd || e.target !== dd) return; const o = ls.get('open') || {}; o[dd.dataset.sec] = dd.open; ls.set('open', o); }, true);
    el.querySelector('.ssn-mode').addEventListener('click', e => { const b = e.target.closest("[data-ssnmode]"); if (!b) return; const a = b.dataset.ssnmode === "advanced"; ls.set('mode', a ? 'advanced' : 'simple'); el.classList.toggle('adv', a); el.querySelectorAll("[data-ssnmode]").forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
    el.addEventListener('click', async e => {
      const tg = e.target;
      if (tg.closest('[data-x]')) return close();
      const r = tg.closest('[data-r]');
      if (r) {
        const row = r.closest('.ssn-req'); r.disabled = true;
        try { await C.api(`/chat/${encodeURIComponent(row.dataset.ch)}/vote/${encodeURIComponent(row.dataset.id)}/${r.dataset.r}`, { method: 'POST', body: {} }); row.classList.add('done'); row.innerHTML = `<div><b>${esc(row.querySelector('b').textContent)}</b><small>${r.dataset.r === 'approve' ? 'Approved. The agent is on it.' : 'Not yet.'}</small></div>`; }
        catch (x) { r.disabled = false; toast(x.message); }
        return;
      }
      const rr = tg.closest('[data-rec]'); if (rr) { rr.disabled = true; try { await C.api('/recommended/' + encodeURIComponent(rr.dataset.rec), { method: 'POST', body: { push: rr.dataset.push === '1' } }); const row = rr.closest('.ssn-req'); row.classList.add('done'); row.querySelectorAll('button').forEach(x => x.remove()); row.querySelector('small').textContent = rr.dataset.push === '1' ? 'Pushed through. Your Claude is on it.' : 'Put to a vote in Messages.'; } catch (x) { rr.disabled = false; toast(x.message); } return; }
      const hc = tg.closest('[data-card]'); if (hc) { const h = d.helpers.find(x => x.id === hc.dataset.card); if (h) helperCard(h); return; }
      const c = tg.closest('[data-c]'); if (!c) return;
      if (c.dataset.c === 'perms') { close(); window.TribeRoles.open(); return; }
      if (c.dataset.c === 'ideapub') {   // the host shows or hides this tribe's counts on the idea page (docs/TRIBE-ORIGIN.md)
        const on = c.getAttribute('aria-checked') !== 'true'; c.disabled = true;
        try { orig = await C.api('/origin', { method: 'POST', body: { public: on } }); const sb = c.closest('.ssn-sb'); if (sb) sb.innerHTML = ideaBody(true); toast(on ? 'The idea page shows your progress again.' : 'The idea page no longer shows your progress.'); }
        catch (x) { c.disabled = false; toast(x.message); }
        return;
      }
      if (c.dataset.c === 'brain') { c.disabled = true; try { await C.api('/sessionlink/brain', { method: 'POST', body: { ask: true } }); c.textContent = 'Your Claude is reading the chat…'; } catch (x) { c.disabled = false; toast(x.message); } return; }
      if (c.dataset.c === 'push') {
        const inp = el.querySelector('[data-push]'); if (!inp.value.trim()) return inp.focus();
        c.disabled = true; try { await C.api('/sessionlink/push', { method: 'POST', body: { text: inp.value.trim() } }); inp.value = ''; toast('Pushed through. Your Claude is on it; the card is in Messages.'); } catch (x) { toast(x.message); } c.disabled = false; return;
      }
      if (c.dataset.c === 'recask') {
        c.disabled = true; c.textContent = 'Asking…';
        try { const r = await C.api('/sessionlink/recommend', { method: 'POST', body: { ask: true } }); if (r.items) el.querySelector('[data-recs]').innerHTML = recRows(r.items, host); else toast('Your Claude is reading the chat. The actions show here and on the Work board in a minute.'); }
        catch (x) { toast(x.message); }
        c.disabled = false; c.textContent = 'Ask for fresh ones'; return;
      }
      if (c.dataset.c === 'app') { if (window.TribePreview) window.TribePreview.open(); return; }
      if (c.dataset.c === 'catalog') { close(); return window.TribeCatalog && window.TribeCatalog.open(); }
      if (c.dataset.c === 'full') return fullApp();
      if (c.dataset.c === 'save') return saveCopy();
      if (c.dataset.c === 'chat') { if (window.TribePreview) try { window.TribePreview.close(); } catch {} if (window.TribeShell) window.TribeShell.go('chat'); return; }
      if (c.dataset.c === 'mine') {
        c.disabled = true;
        try { const r = await C.api('/sessionlink/hostlink', { method: 'POST', body: {} }); const u = r.url && /^https?:/.test(r.url) ? r.url : location.origin + r.path; try { await navigator.clipboard.writeText(u); toast('Your own link is copied. It signs in as you, so keep it private.'); } catch { window.TribeUI.copy(u, 'Your own link. Keep it private.'); } }
        catch (x) { toast(x.message); }
        c.disabled = false; return;
      }
      if (c.dataset.c === 'copy') { try { await navigator.clipboard.writeText(link); toast('Link copied.'); } catch { el.querySelector('.ssn-link input').select(); } }
      if (c.dataset.c === 'sum') {
        const out = el.querySelector('.ssn-out'); c.disabled = true; c.textContent = 'Summing up…';
        try { const s = await C.api('/sessionlink/summary', { method: 'POST', body: {} }); out.hidden = false; out.innerHTML = `<pre>${esc(s.summary)}</pre><div class="ssn-acts"><button type="button" class="btn" data-c="sumpost">Post in chat</button><button type="button" class="btn" data-c="sumnote">Add to SESSION.md</button></div>`; out.dataset.s = s.summary; }
        catch (x) { out.hidden = false; out.textContent = x.message; }
        c.disabled = false; c.textContent = 'Summarize';
      }
      if (c.dataset.c === 'sumpost') { const s = el.querySelector('.ssn-out').dataset.s; try { await C.api('/chat/general', { method: 'POST', body: { text: 'Where we are:\n' + s } }); toast('Posted.'); } catch (x) { toast(x.message); } }
      if (c.dataset.c === 'sumnote') { const s = el.querySelector('.ssn-out').dataset.s; try { await C.api('/sessionlink/notes', { method: 'POST', body: { title: 'Chat summary', text: s } }); toast('Added to SESSION.md.'); } catch (x) { toast(x.message); } }
      if (c.dataset.c === 'notes') {
        const ti = el.querySelector('[data-nt="t"]'), tx = el.querySelector('[data-nt="x"]');
        if (!tx.value.trim()) return tx.focus();
        c.disabled = true;
        try { await C.api('/sessionlink/notes', { method: 'POST', body: { title: ti.value.trim() || 'Meeting notes', text: tx.value } }); tx.value = ''; ti.value = ''; toast('Added to SESSION.md. Every agent reads it.'); }
        catch (x) { toast(x.message); }
        c.disabled = false;
      }
    });
    el.querySelectorAll('.ssn-role').forEach(sel => sel.addEventListener('change', async () => {
      try { await C.api('/perms/assign', { method: 'POST', body: { member: sel.dataset.member, role: sel.value } }); toast('Role changed.'); sel.closest('.ssn-req').querySelector('small').textContent = (ROLE_LABEL[sel.value] || sel.value).split(':')[0]; }
      catch (x) { toast(x.message); }
    }));
    const nf = el.querySelector('.ssn-sec[data-sec="notes"] input[type=file]');
    if (nf) nf.addEventListener('change', async e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      if (f.size > 400_000) return toast('That file is over 400 KB. Paste the part that matters.');
      el.querySelector('[data-nt="x"]').value = await f.text();
      const ti = el.querySelector('[data-nt="t"]'); if (!ti.value) ti.value = f.name.replace(/\.[a-z]+$/i, '');
    });
  }

  // ---------- the bar above Messages: your agent, its private chat, and the control panel for the host ----------
  const inPetDm = p => !!p && !!window.TribeDM && document.body.classList.contains('dm-open') && window.TribeDM.current() === window.TribeDM.channelWith(p.id);
  // ---------- the app itself: full screen and a copy to keep (Campton, 2026-12-06) ----------
  // Full screen is the live preview in its own tab: the preview's live stream reloads it whenever the folder changes, so
  // a released change shows up for everyone at once. Download inlines the page's own stylesheets and scripts into one
  // HTML file that opens offline (pictures and fonts from other sites stay as links).
  function fullApp() {
    if (window.TribePreview && window.TribePreview.openTab) { try { return window.TribePreview.openTab(); } catch {} }
    toast('The app is still loading. Try again in a moment.');
  }
  async function saveCopy() {
    try {
      if (!window.TribePreview || !window.TribePreview.url) throw new Error('The app is still loading. Try again in a moment.');
      const here = () => window.TribePreview.html(), own = () => (here() ? location.href : window.TribePreview.url());   // here: the page itself, in a tribe that lives in this browser
      let u = own();
      if (!u) { try { window.TribePreview.open(); } catch {} await new Promise(r => setTimeout(r, 900)); u = own(); }
      if (!u) throw new Error('There is no app to download yet.');
      toast('Making your copy…');
      const base = new URL(u, location.href), get = async x => { const r = await fetch(x, { credentials: 'include' }); if (!r.ok) throw new Error('Could not read ' + x.pathname.split('/').pop()); return r.text(); };
      const doc = new DOMParser().parseFromString(here() || await get(base), 'text/html');
      const local = h => { try { const x = new URL(h, base); return x.origin === base.origin ? x : null; } catch { return null; } };
      // the page's own fonts go inside too, so the copy looks the same with no internet
      const fonts = async (css, at) => {
        for (const [whole, , f] of css.matchAll(/url\((['"]?)([^'")]+\.woff2?)\1\)/gi)) try {
          const x = new URL(f, at), r = x.origin === base.origin && await fetch(x, { credentials: 'include' }); if (!r || !r.ok) continue;
          const b = await r.blob(), d = await new Promise(ok => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(b); });
          css = css.split(whole).join(`url(${d})`);
        } catch {}
        return css;
      };
      for (const st of doc.querySelectorAll('style')) st.textContent = await fonts(st.textContent, base);
      for (const l of [...doc.querySelectorAll('link[rel~="stylesheet"][href]')]) {
        const x = local(l.getAttribute('href')); if (!x) continue;
        const st = doc.createElement('style'); st.textContent = await fonts(await get(x), x); l.replaceWith(st);
      }
      for (const sc of [...doc.querySelectorAll('script[src]')]) {
        const x = local(sc.getAttribute('src')); if (!x) continue;
        const n = doc.createElement('script'); for (const a of sc.attributes) if (a.name !== 'src') n.setAttribute(a.name, a.value);
        n.textContent = (await get(x)).replace(/<\/script/gi, '<\\/script'); sc.replaceWith(n);
      }
      doc.querySelectorAll('script').forEach(sc => { if (/__tribe\/live|__tcReload/.test(sc.textContent)) sc.remove(); });   // the preview's live-reload helper is not part of the app
      const html = '<!doctype html>\n' + doc.documentElement.outerHTML;
      const name = (proj() || 'app').replace(/[^A-Za-z0-9 _-]+/g, '').trim().replace(/\s+/g, '-') || 'app';
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' })); a.download = name + '.html';
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      toast(`Saved ${name}.html. It opens in any browser, offline.`);
    } catch (e) { toast(e.message || 'Could not make a copy.'); }
  }

  // One slim row that never wraps (docs/SESSION-PANEL-PLAN.md): your agent on the left; on the right the app (one menu:
  // see it here, full screen, a copy to keep), How it works, and for the host Session with what waits for you.
  let waiting = 0, waitAt = 0;
  async function pollWaiting() {
    if (!lead() || !C.connected() || !document.documentElement.classList.contains('session-tribe') || Date.now() - waitAt < 20000) return;
    waitAt = Date.now(); try { const d = await C.api('/sessionlink'); waiting = (d.open || []).length; } catch {}
  }
  C.on('ws', m => { if (m && m.type === 'chat' && lead()) waitAt = 0; });
  let amenu = null;
  function appMenu(anchor) {
    if (amenu) { amenu.remove(); amenu = null; return; }
    amenu = document.createElement('div'); amenu.className = 'ssn-amenu'; amenu.setAttribute('role', 'menu');
    amenu.innerHTML = [...(idea() ? [['idea', 'i-link', 'The idea', ideaWhere()]] : []), ['preview', 'i-eye', 'See it here', 'Beside the chat'], ['full', 'i-play', 'Full screen', 'In a new tab. Updates by itself'], ['save', 'i-box', 'Download a copy', 'One file that opens offline'], ['guide', 'i-map', 'How this works', 'The four-step guide again']]
      .map(([k, i, l, sub]) => `<button type="button" role="menuitem" data-am="${k}">${ICO(i)}<span><b>${esc(l)}</b><small>${esc(sub)}</small></span></button>`).join('');
    const r = anchor.getBoundingClientRect(); amenu.style.top = Math.round(r.bottom + 6) + 'px';
    if (anchor.closest('.ssn-side')) amenu.style.left = Math.max(8, Math.round(r.left)) + 'px'; else amenu.style.right = Math.max(8, Math.round(innerWidth - r.right)) + 'px';   // the sidebar's name opens to the right
    amenu.addEventListener('click', e => { const k = e.target.closest('[data-am]'); if (!k) return; amenu.remove(); amenu = null;
      if (k.dataset.am === 'idea') return openIdea(); if (k.dataset.am === 'full') return fullApp(); if (k.dataset.am === 'save') return saveCopy(); if (k.dataset.am === 'guide') return guide(0); preview(); });
    document.body.appendChild(amenu); const f = amenu.querySelector('button'); if (f) f.focus();
  }
  document.addEventListener('pointerdown', e => { if (amenu && !e.target.closest('.ssn-amenu, [data-sb="app"]')) { amenu.remove(); amenu = null; } }, true);
  document.addEventListener('keydown', e => { if (amenu && e.key === 'Escape') { amenu.remove(); amenu = null; } });
  // On a computer the bar is the top of the sidebar (the chat-header mock-up, option B): the app's name with its menu and
  // the host's Session button sit above the sections, so the chat header keeps only the channel and its tools. Your
  // helper's private chat keeps its own row above that chat, and phones keep theirs (tabs at the bottom, More).
  const wide = matchMedia('(min-width: 821px)');
  function bar() {
    const col = document.querySelector('#view-chat .chat-col'), side = document.getElementById('tour-side'); if (!col) return;
    let b = document.querySelector('.ssn-bar');
    if (!document.documentElement.classList.contains('session-tribe') || !known().me) { if (b) b.remove(); document.documentElement.classList.remove('ssn-side-on'); return; }
    const pet0 = myPet(), inSide = wide.matches && !!side && !inPetDm(pet0);
    { const h = document.documentElement.classList; if (!h.contains('ssn-ready')) h.add('ssn-ready'); }   // session.css kept this bar's place until now
    if (!b) {
      b = document.createElement('div'); b.className = 'ssn-bar';
      b.addEventListener('click', async e => {
        const k = e.target.closest('[data-sb]'); if (!k) return;
        const w = k.dataset.sb;
        if (w === 'idea') return;   // a plain link to the idea page, in a new tab
        if (w === 'panel') return panel();
        if (w === 'guide') return guide(0);
        if (w === 'talk') return talk();
        if (w === 'app') return appMenu(k);
        if (w === 'group') return window.TribeDM && window.TribeDM.back();
        if (w === 'card') { const p = myPet(); if (p) helperCard({ ...p, ownerName: me().name }); return; }
        helper();
      });
    }
    const host = inSide ? side : col;
    if (b.parentNode !== host) host.prepend(b);
    b.classList.toggle('ssn-side', inSide); document.documentElement.classList.toggle('ssn-side-on', inSide);
    pollWaiting();
    const pet = pet0, dm = inPetDm(pet);
    const sig = [pet && pet.id, pet && pet.name, pet && pet.color, dm, lead(), waiting, inSide, proj(), idea() && idea().source].join('|'); if (b.dataset.sig === sig) return; b.dataset.sig = sig;
    const ideaChip = idea() ? `<a class="ssn-chip ssn-idea${inSide ? '' : ' ssn-ic'}" data-sb="idea" href="${esc(idea().source)}" target="_blank" rel="noopener" title="The idea. ${esc(ideaWhere())}" aria-label="The idea, on ${esc(idea().site || 'its site')}">${ICO('i-link')}${inSide ? 'The idea' : ''}</a>` : '';
    b.classList.toggle('ssn-bar-dm', dm);
    b.innerHTML = dm
      ? `<button type="button" class="ssn-chip" data-sb="group" aria-label="Back to the group chat"><svg class="i ssn-back" aria-hidden="true"><use href="#i-chev"/></svg>Group chat</button>
         <span class="ssn-dmt"><b>${esc(pet.name)}</b> <small>just you two · it knows the group chat</small></span>
         <button type="button" class="ssn-chip" data-sb="card">Card</button><button type="button" class="ssn-chip" data-sb="helper">Edit</button>`
      : inSide
      ? `<div class="ssn-sh"><button type="button" class="ssn-sh-app" data-sb="app" aria-haspopup="menu" title="See the app, full screen or download a copy"><span class="ssn-sh-tile" aria-hidden="true">${ICO('i-play')}</span><span class="ssn-sh-name">${esc(proj())}</span><svg class="i ssn-dn" aria-hidden="true"><use href="#i-chev"/></svg></button>
         ${lead() ? `<button type="button" class="ssn-sh-panel" data-sb="panel" aria-label="${W()}${waiting ? `, ${waiting} waiting` : ''}" title="${W()}: requests, people, agents and the link">${ICO('i-grid')}${waiting ? `<span class="ssn-n hot">${waiting}</span>` : ''}</button>` : ''}</div>
         ${pet ? `<button type="button" class="ssn-chip ssn-me" data-sb="talk"><span class="ssn-dot" style="background:${esc(pet.color)}"></span>Talk to ${esc(first(pet.name))}</button>`
          : lead() ? '' : '<button type="button" class="ssn-chip ssn-me" data-sb="helper">' + ICO('i-sparkle') + 'Bring your agent</button>'}
         ${ideaChip}`
      : `${pet ? `<button type="button" class="ssn-chip ssn-me" data-sb="talk"><span class="ssn-dot" style="background:${esc(pet.color)}"></span>Talk to ${esc(first(pet.name))}</button>`
          : lead() ? '' : '<button type="button" class="ssn-chip ssn-me" data-sb="helper">' + ICO('i-sparkle') + 'Bring your agent</button>'}
      <span class="ssn-sp"></span>
      <button type="button" class="ssn-chip" data-sb="app" aria-haspopup="menu" title="See the app, full screen or download a copy">${ICO('i-play')}${esc(proj())}<svg class="i ssn-dn" aria-hidden="true"><use href="#i-chev"/></svg></button>
      ${ideaChip}<button type="button" class="ssn-chip ssn-ic" data-sb="guide" aria-label="How this works" title="How this works">?</button>
      ${lead() ? `<button type="button" class="ssn-chip ssn-panelb" data-sb="panel">${ICO('i-grid')}${W()}${waiting ? `<span class="ssn-n hot">${waiting}</span>` : ''}</button>` : ''}`;
  }
  wide.addEventListener('change', () => bar());
  setTimeout(bar, 0);   // in its place from the first moment: it used to come with the tribe's answer, and pushed the sections down

  // ---------- phones: one row of labelled tabs at the bottom (like Discord), everything else under More ----------
  // The chat header keeps the channel and the call; search, pins, invite, notifications and the summary move to More.
  const press = sel => { const b = document.querySelector(sel); if (b) { b.click(); return true; } return false; };
  const preview = () => { if (window.TribePreview && window.TribePreview.open) { try { return window.TribePreview.open(); } catch {} } location.hash = '#/preview/' + encodeURIComponent(C.project() || ''); };
  const offPreview = () => { if (document.body.classList.contains('pvw-on')) press('#pvw .pvw-back'); };
  const toChat = () => { offPreview(); if (window.TribeDM && document.body.classList.contains('dm-open')) window.TribeDM.back(); if (window.TribeShell) window.TribeShell.go('chat'); };
  function tabs() {
    let t = document.getElementById('ssn-tabs');
    if (!document.documentElement.classList.contains('session-tribe')) { if (t) t.remove(); return; }
    if (!t) {
      t = document.createElement('nav'); t.id = 'ssn-tabs'; t.className = 'ssn-tabs'; t.setAttribute('aria-label', W());
      document.body.appendChild(t);
      t.addEventListener('click', e => {
        const k = e.target.closest('[data-st]'); if (!k) return;
        const w = k.dataset.st;
        if (w === 'chat') toChat();
        else if (w === 'board') { offPreview(); if (window.TribeShell) window.TribeShell.go('tasks'); }
        else if (w === 'app') preview();
        else if (w === 'helper') { const p = myPet(); p ? talk() : helper(); }
        else if (w === 'panel') panel();
        else if (w === 'more') more();
        setTimeout(litTabs, 80);
      });
    }
    const pet = myPet(), sig = [lead(), pet && pet.id, pet && pet.name].join('|');
    if (t.dataset.sig !== sig) {
      t.dataset.sig = sig;
      const items = [['chat', 'i-chat', 'Chat'], ['board', 'i-vote', 'Work board'], ['app', 'i-play', 'App'],
        lead() && !pet ? ['panel', 'i-grid', 'Panel'] : ['helper', 'i-sparkle', pet ? first(pet.name) : 'Agent'], ['more', 'i-list', 'More']];
      t.innerHTML = items.map(([k, i, l]) => `<button type="button" data-st="${k}">${ICO(i)}<span>${esc(l)}</span><i class="ssn-n hot" role="img" hidden></i></button>`).join('');
    }
    litTabs();
  }
  // Mentions were easy to miss on a phone: the bell is hidden there. More counts what waits in your inbox (a mention, a message
  // to you, a vote, a task), and the inbox is its first row. A dot on Chat: somebody wrote while another screen was up.
  let news = false;
  const chatUp = () => !document.hidden && !document.body.classList.contains('pvw-on') && !!window.TribeApp && window.TribeApp.view() === 'chat';
  const inboxN = () => (window.TribeNotify ? window.TribeNotify.state().unread : 0);
  C.on('chat', ({ channel, message }) => {
    const NG = window.TribeNotifGroups; if (!message || message.by === me().id || message.by === 'tribecode' || chatUp()) return;
    if (!NG || NG.verdict({ type: 'message', ref: NG.refOf(channel) }).dot) { news = true; litTabs(); }
  });
  function litTabs() {
    const t = document.getElementById('ssn-tabs'); if (!t) return;
    const h = location.hash, vis = id => { const v = document.getElementById(id); return v && !v.classList.contains('hidden'); };
    const on = /preview/.test(h) || document.body.classList.contains('pvw-on') ? 'app' : document.body.classList.contains('dm-open') ? 'helper' : vis('view-tasks') ? 'board' : vis('view-chat') ? 'chat' : '';
    t.querySelectorAll('[data-st]').forEach(b => b.classList.toggle('on', b.dataset.st === on));
    if (chatUp()) news = false;
    const n = inboxN(), put = (k, text, dot) => { const i = t.querySelector(`[data-st="${k}"] .ssn-n`), was = `${text}|${!!dot}`; if (!i || i.dataset.is === was) return; i.dataset.is = was; i.hidden = !text && !dot; i.textContent = text; i.classList.toggle('dot', !!dot); i.setAttribute('aria-label', dot ? 'New messages' : `${text} new`); };
    put('more', n > 99 ? '99+' : n ? String(n) : ''); put('chat', '', !chatUp() && (news || (window.TribeDM ? window.TribeDM.total() : 0) > 0));
  }
  function more() {
    const row = (k, i, l, s, n) => `<button type="button" class="ssn-mi" data-m="${k}">${ICO(i)}<span><b>${esc(l)}</b>${s ? `<small>${esc(s)}</small>` : ''}</span>${n ? `<span class="ssn-n hot">${n > 99 ? '99+' : n}</span>` : ''}</button>`;
    const pet = myPet();
    const el = sheet(`<div class="ssn-ph"><h2>More</h2><button type="button" class="btn sm" data-x>Close</button></div>
      <div class="ssn-menu">
        ${window.TribeNotify ? row('inbox', 'i-bell', 'Inbox', 'Mentions, messages to you and what needs your answer', inboxN()) : ''}
        ${window.TribeHub ? row('dash', 'i-home', 'Your dashboard', 'Your own home: projects, notes and what needs you') : ''}
        ${lead() ? row('panel', 'i-grid', `${W()} panel`, 'Requests, people, agents and the link') : ''}
        ${lead() && pet ? row('helper', 'i-sparkle', `Talk to ${first(pet.name)}`, 'Your agent\'s own chat') : ''}
        ${row('search', 'i-search', 'Search this chat')}
        ${row('pins', 'i-pin', 'Pinned messages')}
        ${window.TribeCatalog ? row('catalog', 'i-photo', 'Catalog', 'Pictures and links shared, with what Flint knows') : ''}
        ${row('sum', 'i-spark', 'Summarize the chat', 'Or turn it into tasks')}
        ${window.TribeReview ? row('review', 'i-vote', 'Review copies', 'Try a change beside the live app; it goes live when everyone says yes') : ''}
        ${idea() ? row('idea', 'i-link', 'The idea', ideaWhere()) : ''}
        ${row('full', 'i-play', `${proj()} full screen`, 'Updates by itself when a change is released')}
        ${row('save', 'i-box', 'Download a copy', 'One HTML file that works offline')}
        ${row('files', 'i-folder', 'Files')}
        ${lead() ? row('invite', 'i-users', 'Invite someone') : ''}
        ${row('bell', 'i-bell', 'Notifications', 'How much this chat may tell you')}
        ${canInstall() ? row('install', 'i-upload', 'Get the app', 'On your home screen, signed in') : ''}
        ${row('guide', 'i-map', 'How this works')}
        ${row('gear', 'i-gear', 'Settings')}
      </div>`, 'ssn-more');
    el.addEventListener('click', e => {
      if (e.target.closest('[data-x]')) return close();
      const k = e.target.closest('[data-m]'); if (!k) return;
      const w = k.dataset.m; close();
      const inChat = fn => { toChat(); setTimeout(fn, 160); };
      if (w === 'inbox') return window.TribeNotify.openInbox(true);
      if (w === 'panel') return panel();
      if (w === 'dash') { offPreview(); return window.TribeHub && window.TribeHub.open('home'); }
      if (w === 'helper') return talk();
      if (w === 'guide') return guide(0);
      if (w === 'install') return install();
      if (w === 'files') return window.TribeShell && window.TribeShell.go('docs');
      if (w === 'review') return window.TribeReview.open();   // review copies (reviewcopy.js)
      if (w === 'full') return fullApp();
      if (w === 'idea') return openIdea();
      if (w === 'save') return saveCopy();
      if (w === 'catalog') return window.TribeCatalog && window.TribeCatalog.open();
      if (w === 'gear') return press('#ub-gear');
      if (w === 'search') return inChat(() => press('#view-chat [data-ms-chan]'));
      if (w === 'pins') return inChat(() => press('#view-chat .cb-pins'));
      if (w === 'sum') return inChat(() => press('#view-chat .ab-spark'));
      if (w === 'invite') return inChat(() => press('#view-chat .cb-inv'));
      if (w === 'bell') return inChat(() => press('#ng-chat-bell') || press('#m2-bell'));
    });
  }
  addEventListener('hashchange', () => setTimeout(litTabs, 60));

  // ---------- get the app: one small banner after your first message, and Install under More ----------
  // Sign-in already sticks: every key the server hands out also lands in an HttpOnly cookie (server/index.js
  // sessionCookie), so a closed tab, a cleared cache or the installed app opens straight back into this session.
  let installEvt = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
  const standalone = () => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch { return false; } };
  const ios = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const canInstall = () => !standalone() && !window.__TAURI__ && (!!installEvt || ios() || /Android/i.test(navigator.userAgent));
  async function install() {
    if (installEvt) { const e = installEvt; installEvt = null; try { e.prompt(); const r = await e.userChoice; if (r && r.outcome === 'accepted') ls.set('install', 'done'); } catch {} return; }
    const el = sheet(`<h2>Put ${esc(proj())} on your home screen</h2>
      <p class="ssn-lead">${ios() ? 'Tap the Share button <b>⬆︎</b> at the bottom of Safari, then <b>Add to Home Screen</b>, then <b>Add</b>.' : 'Open your browser menu <b>⋮</b> and choose <b>Install app</b> or <b>Add to Home screen</b>.'}</p>
      <p>It opens like an app, already signed in as you.</p>
      <div class="ssn-acts"><button type="button" class="btn primary" data-x>Got it</button></div>`);
    el.querySelector('[data-x]').onclick = () => { ls.set('install', 'shown'); close(); };
  }
  function installNudge() {
    if (info && info.still) return;
    if (ls.get('install') || !canInstall() || document.getElementById('ssn-get')) return;
    ls.set('install', 'shown');
    const b = document.createElement('div'); b.id = 'ssn-get'; b.className = 'ssn-get'; b.setAttribute('role', 'status');
    b.innerHTML = `<span>Get ${esc(proj())} as an app. You stay signed in.</span><button type="button" class="btn sm primary" data-g="go">Install</button><button type="button" class="ssn-get-x" data-g="x" aria-label="Not now">✕</button>`;
    b.addEventListener('click', e => { const k = e.target.closest('[data-g]'); if (!k) return; b.remove(); if (k.dataset.g === 'go') install(); });
    document.body.appendChild(b);
    setTimeout(() => b.remove(), 20000);
  }
  C.on('ws', m => { if (m && m.type === 'chat' && m.message && m.message.by === me().id && document.documentElement.classList.contains('session-tribe')) setTimeout(installNudge, 1500); });

  // ---------- start ----------
  // fix/tribe-jump: once the person clicks, taps or types, the screen is theirs. The Messages landing below only runs while
  // nothing has been chosen yet, so a tribe clicked on Home a moment after launch isn't pulled over to Messages.
  let moved = false;
  ['pointerdown', 'keydown', 'touchstart'].forEach(t => addEventListener(t, e => { if (e.isTrusted) moved = true; }, { capture: true, passive: true }));
  async function check() {
    // A weak line that drops this one question must not change the look (it turned the whole screen into the classic one until
    // the next reconnect): keep what the page has and ask again. A server too old to know the question has no Test look.
    try { info = await C.api('/testlink'); } catch (e) { if (!e.status || e.status >= 500 || e.status === 429) return void setTimeout(() => { if (C.connected()) check(); }, 4000); info = null; }
    C.api('/origin').then(o => { orig = o; bar(); }, () => {});
    // The Test look (server/sessionfeatures.js 'look', on for every tribe unless the host turns it off): every tribe opens on
    // Messages with the bar, the phone tabs, your agent and the panel. A newcomer who isn't the host sees the guide once.
    const on = !!(info && (info.testTribe || info.look)), still = !!(info && info.still), guest = !!me().guest, newcomer = guest || (!sess() && me().role && me().role !== 'host' && Date.now() - Date.parse(me().joined || 0) < 7 * 864e5);
    document.documentElement.classList.toggle('session-tribe', on);
    document.documentElement.classList.toggle('session-guest', on && guest);
    // app.js reads this on the next launch and opens straight on Messages instead of showing Home first and jumping.
    try { localStorage.setItem(`tribecode.lookStart:${C.base()}`, on ? '1' : '0'); } catch {}
    document.documentElement.classList.toggle('ssn-hostwin', on && hostWin());
    if (on && hostWin() && !root) { document.title = `${proj()} · Host`; setTimeout(() => { if (window.TribeShell) window.TribeShell.go('chat'); panel(); }, 300); }
    bar(); tabs();
    if (!on) { guideTurn = 'over'; return; }
    let fresh = false; try { fresh = localStorage.getItem('tribecode.session.new') === '1'; localStorage.removeItem('tribecode.session.new'); } catch {}
    const due = !still && (guest ? (fresh || !ls.get('guide')) : (newcomer && !ls.get('guide')));   // still: a test, where nothing opens by itself unless it is about that (docs/BATCH-TESTING.md)
    if (due && guideTurn === 'due') return;   // it is open already: a reconnect doesn't start it over
    if (due) {
      guideTurn = 'due';
      setTimeout(() => { if (window.TribeShell && !moved) window.TribeShell.go('chat'); }, 200);
      setTimeout(greet, 700);
    } else if (!still && !landed && !moved && !hostWin() && (!location.hash || /^#\/(hub|overview)?$/.test(location.hash))) {
      setTimeout(() => { if (window.TribeShell && !moved) window.TribeShell.go('chat'); }, 200);   // everyone opens on Messages, phone or computer (the host too)
    }
    if (guideTurn === 'wait') guideTurn = 'over';
    landed = true;
  }
  C.on('hello', () => setTimeout(check, 60));
  addEventListener('hashchange', () => { if (/(^|[#&])host\b/.test(location.hash.slice(1))) check(); });
  C.on('ws', m => { if (m && m.type === 'pet-think') onThink(m); });
  C.on('presence', () => bar());
  setInterval(() => { if (document.hidden) return; bar(); tabs(); }, 700);   // follows opening and leaving your agent's private chat (cheap: redraws only on change)

  // Another welcome waits while this is true: the guide is still to come or open, or one of these sheets is (app.js joinWelcome)
  const busy = () => guideTurn !== 'over' || !!root;
  window.TribeSession = { guide, busy, helper, helperCard, panel, think, check, talk, parseBrain, transferPrompt, install, installNudge, fullApp, saveCopy };
})();
