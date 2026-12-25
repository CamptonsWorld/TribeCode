// Copies of the tribe (fix/p12-copies): one way to keep, send, show and move a tribe.
//   Save on this computer   desktop app: the tribe is already a real folder here, so it says where and opens it.
//                           browser: downloads one .tribe file (projects, designs, docs, tasks, the chat you can see, comments,
//                           the Work board, dates; never keys, tokens or anyone's direct messages) and offers the desktop app.
//   Open a saved tribe      reads a .tribe file (untrusted data: checked, clipped, rebuilt field by field, here and where it is
//                           taken in) and adds its projects here, through the same call a move uses (POST /api/import/solo,
//                           soloserver.js in a browser). In a file somebody else saved, "me" is that person: their words
//                           get their name, and what was only theirs (tasks given to them, reminders) stays out.
//   Show a friend           a read-only link with the project inside it (small projects) and a QR. The friend sees the
//                           website and the plan, read-only, and taps Make my own copy (a new project, credited).
//   Send a copy             the same project as a .tribe file.
//   Move to the cloud       one button for the host (docs/SCAN-FIXES.md section 2): a new cloud tribe, every project in it with
//                           its code, designs and all of the above, then this place shows everyone a "moved" banner with
//                           the new address. Every Free cloud button of a tribe that runs somewhere already lands here.
//                           By hand, to a server of your own: save a copy, start the new place, open the copy there.
// Reached from Where your tribe runs (agentsoffice.js) and Where it lives (wherelives.js). The dashboard card says
// where the tribe is kept and when a copy was last saved (TribeCopy.line()).
// Public: window.TribeCopy = { save, open, showFriend, sendCopy, move, byHand, inCloud, line, lastSaved, fromLink, check, pack, unpack }
(function () {
  'use strict';
  const C = window.TribeClient;
  const T = s => (window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) || s : s);
  const F = (s, v) => T(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = m => (window.TribeApp && window.TribeApp.toast ? window.TribeApp.toast(m) : console.log(m));
  const SH = () => window.TribeUI;
  const OFF = () => window.TribeOffline;
  const solo = () => !!(OFF() && OFF().solo && OFF().solo());
  const desktop = () => !!window.__TAURI__;
  const online = () => !!(C && C.hasToken && C.hasToken() && C.connected && C.connected());
  const RELEASES = (window.TribeWeb && window.TribeWeb.RELEASES) || 'https://github.com/CamptonsWorld/TribeCode/releases/latest';
  const PAGES = 'https://camptonsworld.github.io/TribeCode/';
  const PEND = 'tribecode.pendingCopy', FORMAT = 'tribecode-tribe', MAX_FILE = 20 * 1024 * 1024, MAX_LINK = 7000, KEY = 'tribecode.savedCopy';
  const S = (v, n) => String(v == null ? '' : v).slice(0, n);
  const slug = s => S(s, 48).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'tribe';

  // ---------- the file ----------
  async function fromSolo(only) {
    const d = await OFF().packed({ own: !only }).catch(() => OFF().exportSolo()); if (!d) return null;   // that part isn't on this device and there is no internet: better half of it than none
    const PL = window.TribePhoneLocal || {}, DS = (PL.designs && PL.designs()) || {}, projects = [];
    for (const { github, company, ...p } of d.projects.filter(x => !only || x.key === only)) {
      const game = PL.madeGame ? await PL.madeGame(p.key).catch(() => null) : null;
      if (DS[p.key] || game) p.designs = { ...DS[p.key], ...(game ? { game } : {}) };
      p.chat = p.chat.filter(m => m.text).map(({ media, images, ...m }) => m);
      projects.push(p);
    }
    return { format: FORMAT, version: 1, saved: new Date().toISOString(), who: ((C.state && C.state().me) || {}).name, tribe: d.tribe, projects };
  }
  async function build(only) {
    if (solo()) return fromSolo(only);
    return C.api('/tribe/copy' + (only ? `?one=${encodeURIComponent(only)}` : ''));
  }
  // A game made from a sentence travels as the built-in starter's name and its settings (numbers, colors, short texts),
  // never as code: the other side puts it together from its own starters.
  function gameOf(g) {
    if (!g || typeof g !== 'object' || !/^[a-z0-9-]{1,40}$/.test(String(g.starter || ''))) return null;
    const values = {}; for (const [k, v] of Object.entries(g.values && typeof g.values === 'object' ? g.values : {}).slice(0, 40)) if (/^\w{1,40}$/.test(k) && ['string', 'number', 'boolean'].includes(typeof v)) values[k] = typeof v === 'string' ? S(v, 400) : v;
    return { starter: g.starter, name: S(g.name, 48), values };
  }
  // An opened file is someone else's data: only known fields of known shapes come through, every text is clipped. What stands in
  // comments, ideas and work is checked where it is taken in (both/moving.js, server/soloimport.js).
  function check(raw) {
    if (!raw || typeof raw !== 'object' || raw.format !== FORMAT || !Array.isArray(raw.projects)) throw new Error(T('This is not a saved tribe.'));
    const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : null, rows = (v, n) => (Array.isArray(v) ? v : []).filter(obj).slice(0, n), was = x => ({ created: S(x.created, 30), updated: S(x.updated, 30) });
    const projects = raw.projects.slice(0, 200).filter(obj).map(p => {
      const ds = obj(p.designs), motion = ds && obj(ds.motion);
      return {
        key: S(p.key, 64), name: S(p.name, 48) || T('A copy'), emoji: S(p.emoji, 4), color: /^#[0-9a-f]{6}$/i.test(p.color || '') ? p.color : '', bio: S(p.bio, 200), vision: S(p.vision, 20000),
        tasks: rows(p.tasks, 3000).map(t => window.TribeTaskCore.put({ id: S(t.id, 64), ...was(t), title: S(t.title, 200), status: S(t.status, 12), mine: t.mine === true }, t)).filter(t => t.title),
        docs: rows(p.docs, 600).map(d => ({ slug: S(d.slug, 60), parent: S(d.parent, 60), ...was(d), title: S(d.title, 120), body: S(d.body, 400000), pinned: d.pinned === true, comments: rows(d.comments, 200), ...(d.kind === 'sheet' || d.kind === 'deck' ? { kind: d.kind } : {}) })),
        chat: rows(p.chat, 1e5).slice(-1500).map(({ media, images, ...m }) => ({ ...m, by: ['me', 'tribecode', 'flint'].includes(m.by) ? m.by : 'friend', name: S(m.name, 32), at: S(m.at, 30), text: S(m.text, 4000) })).filter(m => m.text),
        pinned: (Array.isArray(p.pinned) ? p.pinned : []).slice(0, 50).map(x => S(x, 64)), pins: rows(p.pins, 1000), ideas: rows(p.ideas, 200), milestones: rows(p.milestones, 200), work: obj(p.work), archived: p.archived === true,
        designs: ds ? { site: obj(ds.site), app: obj(ds.app), game: gameOf(ds.game), motion: motion ? Object.fromEntries(Object.entries(motion).slice(0, 100).filter(([k, v]) => /^[a-z0-9][a-z0-9-]{0,63}$/.test(k) && obj(v))) : null } : null,
      };
    });
    if (!projects.length) throw new Error(T('This saved tribe has no projects in it.'));
    return { tribe: { name: S(raw.tribe && raw.tribe.name, 48) }, from: S(raw.from, 32), who: S(raw.who, 32), projects };
  }
  // Somebody else saved this file, so nothing in it is by you: their words get their name, and what was theirs alone goes.
  const ALONE = ['mine', 'ballot', 'ballots', 'going', 'reactions'];
  function theirs(p, who) {
    const walk = x => (Array.isArray(x) ? x.map(walk) : !x || typeof x !== 'object' ? x : { ...Object.fromEntries(Object.entries(x).filter(([k]) => !ALONE.includes(k)).map(([k, v]) => [k, walk(v)])), ...(x.by === 'me' ? { by: '', byName: who } : {}) });
    const { sched, ...work } = p.work || {}, { designs, ...o } = p, out = walk({ ...o, work });
    return { ...out, designs, ideas: out.ideas.map(({ vote, votes, ...x }) => x), chat: out.chat.map((m, i) => (p.chat[i].by === 'me' ? { ...m, name: who } : m)) };   // a message has its writer in name
  }
  // code in this browser that a saved copy can't carry: files written here, a game whose code was changed by hand
  const ownCode = only => { const PL = window.TribePhoneLocal; if (!solo() || !PL || !PL.handmade) return false; const d = OFF().exportSolo(); return !!d && d.projects.some(p => (!only || p.key === only) && PL.handmade(p.key)); };
  function download(copy, name) {
    const blob = new Blob([JSON.stringify(copy)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  function remember(o) { try { localStorage.setItem(KEY, JSON.stringify({ at: new Date().toISOString(), ...o })); } catch {} }
  function lastSaved() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } }
  const when = iso => { try { return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); } catch { return ''; } };
  // one line for the dashboard: where the tribe is kept, and the last copy
  function line() {
    const l = lastSaved();
    const where = solo() ? T('Kept in this browser') : desktop() ? T('Kept in a folder on this computer') : '';
    return [where, l ? F('Copy saved {when}', { when: when(l.at) }) : ''].filter(Boolean).join(' · ');
  }

  // ---------- Save on this computer ----------
  async function save() {
    if (!solo() && desktop() && online()) {
      let f = null; try { f = await C.api('/tribe/folder'); } catch {}
      if (f && f.path) return folderSheet(f);
    }
    return saveFile();
  }
  async function saveFile(only) {
    let copy; try { copy = await build(only); } catch (e) { return toast(e.message || T('Could not make the copy.')), null; }
    if (!copy || !copy.projects || !copy.projects.length) return toast(T('There is nothing to save yet.')), null;
    const name = `${slug(only ? copy.projects[0].name : (copy.tribe && copy.tribe.name) || 'tribe')}.tribe`;
    download(copy, name); remember({ file: name, where: 'downloads' });
    if (!only && SH() && SH().sheet) {
      const sh = SH().sheet({ id: 'tcp-saved', eyebrow: 'Save on this computer', title: 'Saved',
        body: `<p>${esc(F('{file} is in your Downloads. In it are your projects: designs, docs, tasks, chat, bugs, ideas and dates. Pictures, uploaded files, keys and direct messages are not in it.', { file: name }))}</p>
          ${ownCode(only) ? `<p class="faint" id="tcp-code">${esc(T('Code you wrote or changed yourself is not in this file. Download the zip in Where is my stuff? to keep it.'))}</p>` : (copy.codeLeftOut || []).length ? `<p class="faint" id="tcp-code">${esc(F('The code of {names} is not in this file. Download the zip in Where is my stuff? to keep it.', { names: copy.codeLeftOut.join(', ') }))}</p>` : ''}
          ${solo() && !desktop() ? `<p class="faint">${esc(T('For a real folder you can open, get TribeCode for your computer and open this file there.'))}</p><div class="tcp-row"><a class="btn primary" href="${esc(RELEASES)}" target="_blank" rel="noopener">${esc(T('Get TribeCode for your computer'))}</a></div>` : ''}` });
      return sh;
    }
    return name;
  }
  function folderSheet(f) {
    const sh = SH().sheet({ id: 'tcp-folder', eyebrow: 'Save on this computer', title: 'Kept in a folder on this computer',
      body: `<p>${esc(T('Everything in this tribe is real files in this folder. It saves by itself as you work.'))}</p><p class="tcp-path"><code id="tcp-path">${esc(f.path)}</code></p>
        <div class="tcp-row">${f.canOpen ? `<button type="button" class="btn primary" data-tcp="reveal">${esc(T('Open the folder'))}</button>` : ''}<button type="button" class="btn" data-tcp="file">${esc(T('Download a copy'))}</button></div>` });
    sh.body.addEventListener('click', async e => {
      const b = e.target.closest('[data-tcp]'); if (!b) return;
      if (b.dataset.tcp === 'reveal') { try { const r = await C.api('/tribe/folder/open', { method: 'POST' }); remember({ where: 'folder', file: f.path }); if (!r.revealed) toast(F('The folder is {path}', { path: r.path })); } catch (er) { toast(er.message); } }
      if (b.dataset.tcp === 'file') { sh.close(); saveFile(); }
    });
    return sh;
  }

  // ---------- Open a saved tribe / Make my own copy ----------
  function pick() {
    return new Promise(res => {
      const i = document.createElement('input'); i.type = 'file'; i.accept = '.tribe,application/json'; i.style.display = 'none';
      i.onchange = () => { const f = i.files && i.files[0]; i.remove(); res(f || null); };
      document.body.appendChild(i); i.click();
    });
  }
  async function open(file) {
    const f = file || await pick(); if (!f) return null;
    if (f.size > MAX_FILE) return toast(T('That file is too big to be a saved tribe.')), null;
    let data; try { data = check(JSON.parse(await f.text())); } catch (e) { return toast(e instanceof SyntaxError ? T('This is not a saved tribe.') : e.message), null; }
    return bring(data);
  }
  // A project cut into requests: a tribe takes 4 MB, 300 tasks, 60 docs and 1,500 messages at once. The first request makes
  // the project, the others add what did not fit. A tribe in this browser takes everything at once.
  const PART = 3e6, size = v => new Blob([typeof v === 'string' ? v : JSON.stringify(v)]).size;
  function inParts(p) {
    if (solo()) return [{ tasks: p.tasks, docs: p.docs, chat: p.chat, pinned: p.pinned, work: p.work }];
    const none = () => ({ tasks: [], docs: [], chat: [] }), out = [none()], last = () => out[out.length - 1]; let n = size([p.vision, p.pins, p.ideas, p.milestones]);
    const add = (x, full, put) => { const s = size(x); if ((n && n + s > PART) || full(last())) { out.push(none()); n = 0; } put(last()); n += s; };
    for (const [kind, max] of [['tasks', 300], ['docs', 60], ['chat', 1500]]) (p[kind] || []).forEach(x => add(x, o => o[kind].length >= max, o => o[kind].push(x)));
    // and what those are linked with: work is { bugs: [...], lanes: { items: [...], decisions: [...] } } and so on (both/moving.js)
    const row = (k, l, x) => add(x, () => false, o => { const w = o.work = o.work || {}, at = l ? (w[k] = w[k] || {}) : w; (at[l || k] = at[l || k] || []).push(x); });
    for (const [k, v] of Object.entries(p.work || {})) if (Array.isArray(v)) v.forEach(x => row(k, '', x)); else for (const [l, list] of Object.entries(v || {})) (Array.isArray(list) ? list : []).forEach(x => row(k, l, x));
    last().pinned = p.pinned;
    return out;
  }
  async function putDesigns(api, ds, id) {   // answers how many were refused
    const pp = `/projects/${encodeURIComponent(id)}`; let missed = 0;
    const put = (p, body, method = 'PUT', good = x => !(x && x.error)) => api(p, { method, body, project: id }).then(x => { if (!good(x)) missed++; }).catch(() => missed++);
    if (ds.site) await put(`${pp}/site-config`, { config: ds.site, force: true });
    if (ds.app) await put(`${pp}/app-config`, { config: ds.app, force: true });
    for (const [k, doc] of Object.entries(ds.motion || {})) await put(`${pp}/motion/${encodeURIComponent(k)}`, { doc });
    if (ds.game) await put(`${pp}/flint/build`, { ...ds.game, ask: '' }, 'POST', x => !!(x && x.built));
    return missed;
  }
  // One project into a tribe: this one (an opened copy) or the one in the new place (move, which has its code too, and where
  // everything keeps its name). Sent again with the same draftId nothing arrives twice. Answers { id, name, tasks, docs, chat,
  // work, designs, missed, files, left, linked }
  async function into(api, tribe, p, draftId, keep) {
    const { designs, code, key, archived, pinned, work, ...own } = p, [head, ...rest] = inParts(p);
    const r = await api('/import/solo', { method: 'POST', body: { draftId, ...(keep ? { keep } : {}), tribe, projects: [{ ...own, ...head, ...(rest.length ? { parts: rest.length } : {}), ...(code && code.github ? { github: { repo: code.github } } : {}) }] } });
    let to = r && r.projects && r.projects[0]; if (!to || !to.id) throw new Error((r && r.error) || T('Could not open it.'));
    for (let i = 0; i < rest.length; i++) {
      try { to = { ...to, ...await api('/import/more', { method: 'POST', body: { draftId, part: i + 1, project: to.id, ...rest[i], last: i === rest.length - 1 } }) }; }
      catch (e) { if (e.status !== 404 && e.status !== 405) throw e; break; }   // a TribeCode from before that call: the counts below say what is missing
    }
    const made = designs ? Object.keys(designs.motion || {}).length + ['site', 'app', 'game'].filter(k => designs[k]).length : 0;
    const out = { id: to.id, name: to.name || p.name, tasks: to.tasks, docs: to.docs, chat: to.chat, work: to.work || {}, designs: made, missed: made ? await putDesigns(api, designs, to.id) : 0, files: 0, left: [], linked: false };
    if (code) Object.assign(out, await bringCode(api, p.name, code, to.id));
    if (archived) await api(`/projects/${encodeURIComponent(to.id)}`, { method: 'PATCH', body: { archived: true }, project: to.id }).catch(() => {});
    return out;
  }
  // a project's code, a few megabytes at a time (server/flintfree.js bring)
  async function bringCode(api, name, code, id) {
    const all = Object.keys(code.files || {}), left = [...(code.left || [])], from = code.from || {}; let files = 0, linked = false, part = {}, n = 0;
    const send = async () => {
      const names = Object.keys(part); if (!names.length) return;
      try {
        const r = await api(`/projects/${encodeURIComponent(id)}/flint/bring`, { method: 'POST', project: id, body: { name, files: part, from: Object.fromEntries(names.filter(f => from[f]).map(f => [f, from[f]])), moved: true } });
        linked = !!r.linked; files += names.length - (r.skipped || []).length; left.push(...(r.skipped || []));
      } catch (e) { if (![403, 404, 405, 413].includes(e.status)) throw e; left.push(...names); }   // only the host may start a project's code there, or that TribeCode is from before this call
      part = {}; n = 0;
    };
    for (const f of all) { const s = size(code.files[f]) + f.length; if (n && (n + s > PART * 2 || Object.keys(part).length >= 1000)) await send(); part[f] = code.files[f]; n += s; }
    await send();
    return { files, linked, left: left.filter(f => !(linked && from[f])) };   // what GitHub has came along with its repository
  }
  async function bring(data, { credit } = {}) {
    if (!online() && !solo()) { toast(T('Start or join a tribe first, then open the copy.')); return null; }
    const draft = 'c-' + Math.random().toString(36).slice(2, 14), got = [], who = data.who && data.who !== ((C.state && C.state().me) || {}).name ? data.who : ''; let missed = 0;
    for (const [i, own] of data.projects.entries()) {
      const p = who ? theirs(own, who) : own;
      const o = credit ? { ...p, name: S(F('{name} (my copy)', { name: p.name }), 48), bio: S(F('A copy of {name}, shared by {who}.', { name: p.name, who: credit }), 200), chat: [] } : p;
      try { const r = await into(C.api, data.tribe, o, `${draft}-${i}`); got.push(r); missed += r.missed; }
      catch (e) { if (!got.length) { toast(e.message); return null; } toast(F('{name} did not arrive: {why}', { name: p.name, why: e.message })); break; }
    }
    const n = got.length;
    if (n === data.projects.length) toast(missed ? T('The projects arrived. Some designs did not; open the file again to try them.') : n === 1 ? F('{name} is here now.', { name: got[0].name }) : F('{n} projects are here now.', { n }));
    try { if (window.TribeProjects && window.TribeProjects.switchTo) window.TribeProjects.switchTo(got[0].id, 'home'); } catch {}
    return { ok: true, projects: got };
  }

  // ---------- Show a friend (read-only link) / Send a copy ----------
  const b64u = buf => { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64u = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  async function pack(obj) {
    const raw = new TextEncoder().encode(JSON.stringify(obj));
    if (typeof CompressionStream === 'undefined') return '0' + b64u(raw);
    return '1' + b64u(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
  }
  async function unpack(s) {
    const z = s[0] === '1', bytes = unb64u(s.slice(1)); if (bytes.length > 2 * 1024 * 1024) throw new Error('too big');
    const txt = z ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : new TextDecoder().decode(bytes);
    if (txt.length > 8 * 1024 * 1024) throw new Error('too big');
    return JSON.parse(txt);
  }
  // what a read-only link carries: the website, the app, the game, the plan and the task list; never chat or docs
  function forLink(copy, from) {
    const p = copy.projects[0];
    return { format: FORMAT, version: 1, from: S(from, 32), tribe: { name: '' }, projects: [{ name: p.name, emoji: p.emoji, color: p.color, bio: p.bio, vision: p.vision, tasks: (p.tasks || []).map(t => ({ title: t.title, status: t.status })), docs: [], chat: [], designs: p.designs ? { site: p.designs.site || null, app: p.designs.app || null, game: p.designs.game || null } : null }] };
  }
  // a person who has not picked a name yet is "You" or "Me" here, which would read "Shared by You" to the friend
  const myName = () => { try { const n = ((C.state && C.state().me) || {}).name || ''; return n === 'You' || n === 'Me' ? '' : n; } catch { return ''; } };
  const linkBase = () => (/^https:$/.test(location.protocol) && !/^(localhost|127\.|\[::1\])/.test(location.hostname) ? location.origin + location.pathname.replace(/[^/]*$/, '') : PAGES);
  async function showFriend(pid) {
    pid = pid || (C && C.project && C.project()) || ''; if (!pid && solo()) { const d = OFF().exportSolo(); pid = d && d.projects[0] && d.projects[0].key; }
    let copy; try { copy = await build(pid); } catch (e) { return toast(e.message), null; }
    if (!copy || !copy.projects || !copy.projects.length) return toast(T('There is nothing to show yet.')), null;
    const code = await pack(forLink(copy, myName())), link = code.length <= MAX_LINK ? `${linkBase()}#copy=${code}` : '';
    let qr = ''; try { if (link && window.TribeQR) qr = `<div class="tcp-qr qr">${window.TribeQR.svg(link)}</div>`; } catch {}   // a QR holds short links only; a longer one goes by message
    const sh = SH().sheet({ id: 'tcp-show', eyebrow: copy.projects[0].name, title: 'Show a friend',
      body: link ? `<p>${esc(T('This link has the project inside it. Your friend sees it read-only and can make their own copy. Chat and docs stay out.'))}</p>
          <div class="tcp-row"><input class="input tcp-link" id="tcp-link" readonly value="${esc(link)}"><button type="button" class="btn primary" data-tcp="copy">${esc(T('Copy link'))}</button></div>${qr}
          <div class="tcp-row"><button type="button" class="btn" data-tcp="send">${esc(T('Send a copy as a file'))}</button></div>`
        : `<p>${esc(T('This project is too big for a link. Put it online and share that address, or send a copy as a file.'))}</p>
          <div class="tcp-row"><button type="button" class="btn primary" data-tcp="online">${esc(T('Put it online'))}</button><button type="button" class="btn" data-tcp="send">${esc(T('Send a copy as a file'))}</button></div>` });
    sh.body.addEventListener('click', e => {
      const b = e.target.closest('[data-tcp]'); if (!b) return;
      if (b.dataset.tcp === 'copy') { try { navigator.clipboard.writeText(link); toast(T('Link copied.')); } catch { const i = sh.body.querySelector('#tcp-link'); i.select(); document.execCommand('copy'); } }
      if (b.dataset.tcp === 'send') { sh.close(); sendCopy(pid); }
      if (b.dataset.tcp === 'online') { sh.close(); if (window.TribePublish) window.TribePublish.open(pid, 'pages'); }
    });
    return sh;
  }
  function sendCopy(pid) { return saveFile(pid || (C && C.project && C.project()) || ''); }

  // the friend's side: #copy=… opens read-only, with Make my own copy
  async function fromLink() {
    const m = /[#&]copy=([01][A-Za-z0-9_-]+)/.exec(location.hash || ''); if (!m) return null;
    let data; try { data = check(await unpack(m[1])); } catch { toast(T('This link is broken or cut off. Ask for it again.')); return null; }
    try { history.replaceState(null, '', location.pathname + location.search); } catch {}
    const p = data.projects[0], site = p.designs && p.designs.site, SC = window.TribeSiteCfg;
    let preview = ''; try { if (site && SC && SC.render) preview = SC.render(site); } catch {}
    const g = p.designs && p.designs.game, FL = window.TribeFirstLook; let game = ''; try { if (g && FL && FL.starterPage) game = await FL.starterPage(g.starter, { values: g.values }); } catch {}
    const tasks = p.tasks.slice(0, 12).map(t => `<li${t.status === 'done' ? ' class="tcp-done"' : ''}>${esc(t.title)}</li>`).join('');
    const sh = SH().sheet({ id: 'tcp-view', wide: true, eyebrow: data.from ? F('Shared by {who}', { who: data.from }) : 'Shared with you', title: `${p.emoji ? p.emoji + ' ' : ''}${p.name}`,
      body: `<p class="tcp-ro"><span class="tcp-tag">${esc(T('Read-only'))}</span> ${esc(p.bio || '')}</p>
        ${game ? `<iframe class="tcp-frame" id="tcp-game" sandbox="allow-scripts allow-pointer-lock" title="${esc(T('Game'))}" referrerpolicy="no-referrer"></iframe>` : ''}
        ${preview ? `<iframe class="tcp-frame" id="tcp-frame" sandbox="" title="${esc(T('Website'))}" referrerpolicy="no-referrer"></iframe>` : ''}
        ${p.vision ? `<section class="tcp-sec"><span class="eyebrow">${esc(T('The plan'))}</span><p class="tcp-read">${esc(p.vision.slice(0, 1200))}</p></section>` : ''}
        ${tasks ? `<section class="tcp-sec"><span class="eyebrow">${esc(T('Tasks'))}</span><ul class="tcp-tasks">${tasks}</ul></section>` : ''}
        <div class="tcp-row"><button type="button" class="btn primary" data-tcp="mine">${esc(T('Make my own copy'))}</button></div>
        <small class="faint">${esc(T('Your copy is yours to change. Theirs stays as it is.'))}</small>` });
    const fr = sh.body.querySelector('#tcp-frame'); if (fr) fr.srcdoc = preview;
    const gf = sh.body.querySelector('#tcp-game'); if (gf) gf.srcdoc = window.TribeFrameRun ? window.TribeFrameRun.wrap(game) : game;
    sh.body.addEventListener('click', async e => {
      const b = e.target.closest('[data-tcp="mine"]'); if (!b) return;
      if (!online() && !solo() && OFF() && OFF().start) {   // no tribe yet: one starts in this browser (it may reload; the copy waits)
        try { sessionStorage.setItem(PEND, JSON.stringify(data)); } catch {}
        try { await OFF().start('solo'); } catch {}
        if (!solo()) return;
        try { sessionStorage.removeItem(PEND); } catch {}
      }
      b.disabled = true; const r = await bring(data, { credit: data.from || T('a friend') }); if (r) sh.close(); else b.disabled = false;
    });
    return sh;
  }

  // ---------- Move to the cloud ----------
  // The host names the tribe and presses Move it there. Each project is copied here first and then put in the new place;
  // last, this place tells everyone where the tribe went. Nothing is deleted here. Try again goes on where it stopped: the
  // new tribe is remembered (cloudhome.js), and every project has a draft id of its own, so nothing arrives twice.
  const CH = () => window.TribeCloudHome;
  const tribe = () => ((C.state && C.state().tribe) || {});
  const amHost = () => ((C.state && C.state().me) || {}).role === 'host';
  const hostName = () => { const h = ((C.state && C.state().members) || []).find(m => m.role === 'host'); return S(h && h.name, 32).split(' ')[0] || T('The host'); };
  const inCloud = () => { const st = window.TribeStatus && window.TribeStatus.now ? window.TribeStatus.now() : {}; let h = ''; try { h = new URL(C.base()).hostname; } catch {} return st.key === 'server' && /\.tribecode\.org$/i.test(h); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // a steady id for one project of this tribe, the same after a reload
  function draftOf(pid) {
    const text = `${tribe().id || C.base()}/${pid}`;
    return 'm-' + [5381, 52711].map(h => { for (let i = 0; i < text.length; i++) h = Math.imul(h, 33) ^ text.charCodeAt(i); return (h >>> 0).toString(36).padStart(7, '0'); }).join('');
  }
  // the same calls as C.api, to the tribe in its new place. No answer, or a server that is still waking: tried again.
  const away = (server, token) => async (path, { method = 'GET', body, project } = {}) => {
    for (let i = 0; ; i++) {
      let r = null; const o = { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, ...(project ? { 'X-Project': project } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) };
      try { r = await (OFF() && OFF().realFetch ? OFF().realFetch(`${server}/api${path}`, o) : fetch(`${server}/api${path}`, o)); } catch {}
      if (r && !(r.status >= 502 && r.status <= 504)) {
        const d = await r.json().catch(() => ({})); if (r.ok) return d;
        throw Object.assign(new Error(d.error || `${T('The server said')} ${r.status}.`), { status: r.status });
      }
      if (i === 4) throw new Error(T('The new place stopped answering. Check your connection, then try again.'));
      await wait(900 * (i + 1));
    }
  };
  async function carry(pick, say) {
    const shelf = await C.api('/projects/_shelf').catch(() => ({})), list = [...(await C.api('/projects')).projects.filter(p => !p.untouched), ...(shelf.archived || [])];   // the empty first project a tribe starts with stays
    const whole = p => { say(F('Copying {name}…', { name: p.name })); return C.api(`/tribe/copy?one=${encodeURIComponent(p.id)}&code=1`).then(c => c.projects[0]); };
    let next = list.length ? await whole(list[0]) : null;   // before anything is made there: a tribe that can't be copied stops here
    say(T('Starting your cloud tribe…'));
    const me = window.TribeStore.get(), to = await CH().connect({ ...pick, name: me.name, color: me.color }), there = away(to.server, to.token), came = [];
    for (const [i, p] of list.entries()) {
      const src = next || await whole(p); next = null;
      say(F('Bringing {name} over… {i} of {n}', { name: p.name, i: i + 1, n: list.length }));
      const r = await into(there, { name: tribe().name || '' }, src, draftOf(p.id), true);
      r.left.push(...await bugFiles(src, r.id, there));
      if (p.image) await there(`/projects/${encodeURIComponent(r.id)}`, { method: 'PATCH', body: { image: p.image } }).catch(() => {});
      came.push({ ...r, github: (src.code && src.code.github) || '', short: { tasks: src.tasks.length - r.tasks, docs: src.docs.filter(d => d.title || d.body).length - r.docs, chat: src.chat.length - r.chat } });
    }
    say(T('Telling everyone here…'));
    const l = await there('/tribe-link').catch(() => ({})), link = (l.on !== false && to.share) || l.short || l.link || to.server;   // the link the sheet showed: friends type a name and are in
    const told = await C.api('/tribe/moved', { method: 'PUT', body: { url: link } }).then(() => true, () => false);   // only an https address can be told
    CH().done(to.server);
    try { localStorage.setItem(MOVED + C.base(), JSON.stringify({ server: to.server, token: to.token, url: link })); if (came[0]) localStorage.setItem('tribecode.project:' + to.server, came[0].id); } catch {}
    return { ...to, link, told, came };
  }
  // the pictures and files that belong to a bug, unless an earlier try brought them -> the names of those that stayed
  async function bugFiles(p, id, there) {
    const left = [], bugs = ((p.work || {}).bugs || []).filter(b => (b.attachments || []).length); if (!bugs.length) return left;
    const here = Object.fromEntries(((await there('/bugs', { project: id }).catch(() => ({}))).bugs || []).map(b => [b.id, (b.attachments || []).map(f => f.name)]));
    for (const b of bugs) for (const f of b.attachments.filter(f => !(here[b.id] || []).includes(f.name))) try {
      const r = await fetch(`${C.base()}/api/bugs/${encodeURIComponent(b.id)}/files/${encodeURIComponent(f.name)}`, { headers: { Authorization: 'Bearer ' + window.TribeStore.get().server.token, 'X-Project': p.key } }); if (!r.ok) throw new Error(r.status);
      await there(`/bugs/${encodeURIComponent(b.id)}/attach`, { method: 'POST', project: id, body: { name: f.name, data: await window.TribeMoveOver.dataUrl(await r.blob()) } });
    } catch { left.push(f.name); }
    return left;
  }
  // Open the tribe in its new place, signed in: a web page goes to the new address, the app changes its server.
  const MOVED = 'tribecode.moved:';
  async function enter({ server, token }) {
    try { sessionStorage.setItem('tribecode.view', 'home'); } catch {}
    if (/^https?:$/.test(location.protocol) && !desktop() && server !== location.origin) {
      const l = await away(server, token)('/device-link', { method: 'POST', body: { label: T('This browser') } }).catch(() => null);
      if (l && l.path) { location.href = server + l.path; return; }
    }
    window.TribeStore.set({ server: { url: server, token }, hosting: false }); location.reload();
  }

  const some = (n, one, many) => (window.TribeI18n && window.TribeI18n.n ? window.TribeI18n.n(n, { one, other: many }) : F(n === 1 ? one : many, { n }));
  function receipt(c) {   // what one project has in the new place, and what stayed here
    const list = o => [['1 file', '{n} files', o.files], ['1 design', '{n} designs', o.designs], ['1 doc', '{n} docs', o.docs], ['1 task', '{n} tasks', o.tasks], ['1 bug', '{n} bugs', (o.work || {}).bugs], ['1 message', '{n} messages', o.chat]].filter(x => x[2] > 0).map(([one, many, n]) => some(n, one, many));
    const has = list({ ...c, designs: c.designs - c.missed }).join(', '), less = list({ ...c.short, designs: c.missed });
    if (c.left.length) less.push(`${some(c.left.length, '1 file', '{n} files')} (${c.left.slice(0, 4).join(', ')}${c.left.length > 4 ? '…' : ''})`);
    return `<li><b>${esc(c.name)}</b>: ${esc(has || T('nothing in it yet'))}${less.length ? `<br><span class="faint tcp-left">${esc(F('Stayed here: {what}', { what: less.join(', ') }))}</span>` : ''}${c.github && !c.linked ? `<br><span class="faint">${esc(F('It is not connected to GitHub ({repo}) there yet. Connect GitHub in the new tribe to back it up.', { repo: c.github }))}</span>` : ''}</li>`;
  }

  let job = null, moveSheet = null;   // job: { say, pick, result, error } the move under way, kept while its sheet is closed
  function move() {
    if (solo()) return window.TribeLocalSetup && window.TribeLocalSetup.choose('cloud');
    if (!online()) { toast(T('This tribe can’t be reached right now. Move it when it is back.')); return null; }
    if (inCloud()) { toast(T('Your tribe already runs in TribeCode Cloud.')); return null; }
    if (moveSheet) moveSheet.close();
    const name = tribe().name || '', head = { id: 'tcp-move', eyebrow: 'Free cloud', title: 'Move it to the cloud' };
    if (!amHost()) {
      const sh = SH().sheet({ ...head, body: `<p class="ph-lead ch-lead" id="tcm-who">${esc(F('{name} runs this tribe, so {name} is the one who can move it.', { name: hostName() }))}</p>
        <p class="ph-note">${esc(T('You can keep a copy of the projects you see, or start a cloud tribe of your own beside this one.'))}</p>
        <div class="tcp-row"><button type="button" class="btn" data-tcp="m-save">${esc(T('Save a copy'))}</button><button type="button" class="btn" data-tcp="m-own">${esc(T('Start my own cloud tribe'))}</button></div>` });
      sh.body.addEventListener('click', e => { const b = e.target.closest('[data-tcp]'); if (!b) return; sh.close(); if (b.dataset.tcp === 'm-save') saveFile(); else window.TribePhoneHost.cloud({ fresh: true }); });
      return sh;
    }
    const sh = moveSheet = SH().sheet({ ...head, body: '', foot: `<button type="button" class="linkish" data-tcp="m-hand">${esc(T('Move it by hand instead'))}</button><span style="flex:1"></span><button type="button" class="btn primary" id="tcm-go">${esc(T('Move it there'))}</button>`,
      onClose: () => { if (moveSheet === sh) moveSheet = null; if (job && !job.result && !job.error) toast(T('Still moving your tribe. Keep this page open.')); else { if (job && job.result) setTimeout(movedBanner, 200); job = null; } } });
    const go = sh.el.querySelector('#tcm-go'), hand = sh.el.querySelector('[data-tcp="m-hand"]');
    const form = () => {
      sh.body.innerHTML = `${CH().fields('tcm', { cloud: name, lead: 'Your tribe moves to TribeCode’s servers, so friends can get in while your computer is off.', facts: ['Every project comes along: code, designs, docs, tasks, chat, bugs, ideas and dates.',
        'Friends and AIs join there with a new link. Pictures, uploaded files, whiteboards, notes, money, other channels and direct messages stay here.', 'Nothing here is deleted. TribeCode Cloud is free while it is new, and sleeps when nobody is there.'] })}
        <p class="ph-err hidden" id="tcm-err" role="alert"></p><div class="su-prog" id="tcm-prog" role="status" aria-live="polite" hidden><span class="su-spin" aria-hidden="true"></span><span id="tcm-prog-t"></span></div>`;
      CH().wire(sh.body, 'tcm', go);
    };
    const draw = () => {   // the sheet as the move stands: asking, moving, stopped or there
      if (moveSheet !== sh) return;
      const busy = !!job && !job.result && !job.error, q = x => sh.body.querySelector(x);
      if (job && job.result) return there(job.result);
      sh.body.querySelectorAll('input').forEach(i => { i.disabled = busy; });
      go.disabled = busy; go.textContent = T(busy ? 'Moving…' : job ? 'Try again' : 'Move it there'); hand.hidden = busy;
      q('#tcm-prog').hidden = !busy; if (busy) q('#tcm-prog-t').textContent = job.text || '';
      const er = q('#tcm-err'); er.textContent = job && job.error ? job.error.message : ''; er.classList.toggle('hidden', !er.textContent);
      if (job && job.error) { er.scrollIntoView({ block: 'nearest' }); const f = q(job.error.field === 'code' ? '#tcm-code' : job.error.field === 'addr' ? '#tcm-addr' : '#tcm-cname'); if (f && job.error.field) f.focus(); }
    };
    const there = r => {
      sh.setTitle(F('{tribe} is in the cloud', { tribe: name || T('Your tribe') }));
      sh.body.innerHTML = `${r.came.length ? `<ul class="ch-facts" id="tcm-came">${r.came.map(receipt).join('')}</ul>` : `<p>${esc(T('It is empty and ready for your first project.'))}</p>`}
        <label class="ph-lab" for="tcm-link">${esc(T('Send your friends the new link'))}</label>
        <div class="tcp-row"><input class="input tcp-link" id="tcm-link" readonly value="${esc(r.link)}"><button type="button" class="btn" data-tcp="m-copy">${esc(T('Copy link'))}</button></div>
        <p class="ph-note" id="tcm-told">${esc(T(r.told ? 'Everyone who opens the tribe here sees where it went. Nothing was deleted here.' : 'Nothing was deleted here.'))}</p>`;
      hand.hidden = true; go.disabled = false; go.textContent = T('Open it'); go.classList.add('primary');
    };
    form(); if (job) draw();
    go.onclick = async () => {
      if (job && job.result) { go.disabled = true; go.textContent = T('Opening…'); return enter(job.result); }
      const now = job = { pick: CH().read(sh.body, 'tcm'), text: '' }; draw();
      const say = t => { now.text = t; const x = moveSheet && moveSheet.body.querySelector('#tcm-prog-t'); if (x) x.textContent = t; };
      try { now.result = await carry(now.pick, say); } catch (e) { now.error = e; }
      if (moveSheet) moveSheet.redraw(); else if (job === now) move();   // it was closed meanwhile: show how it went
    };
    hand.onclick = () => { sh.close(); byHand(); };
    sh.body.addEventListener('click', e => { const b = e.target.closest('[data-tcp="m-copy"]'); if (b) copyLink(sh.body.querySelector('#tcm-link')); });
    sh.redraw = draw;
    return sh;
  }
  function copyLink(input) {
    try { navigator.clipboard.writeText(input.value).then(() => toast(T('Link copied.')), () => { input.select(); document.execCommand('copy'); toast(T('Link copied.')); }); }
    catch { input.select(); document.execCommand('copy'); toast(T('Link copied.')); }
  }
  // The same move by hand, to any server that stays on: four steps.
  function byHand() {
    const steps = [
      ['1', 'Save a copy here', 'One file with every project you can see: designs, docs, tasks, chat, bugs, ideas and dates.', `<button type="button" class="btn primary" data-tcp="m-save">${esc(T('Save a copy'))}</button>`],
      ['2', 'Start the new place', 'A server of your own that stays on.', `<button type="button" class="btn" data-tcp="m-server">${esc(T('Run your own server'))}</button>`],
      ['3', 'Open the copy there', 'In the new place, open Where your tribe runs and choose Open a saved tribe.', ''],
      ['4', 'Bring your friends', 'Paste the new address. Everyone who opens this tribe sees it and moves with one tap. Then invite them from the new place.', `<div class="tcp-row"><input class="input" id="tcp-new" placeholder="https://…" inputmode="url"><button type="button" class="btn" data-tcp="m-tell">${esc(T('Tell everyone'))}</button></div>`],
    ];
    const body = `<p class="faint">${esc(T('Nothing is deleted here. This place keeps working until you turn it off.'))}</p>
      <ol class="tcp-steps">${steps.map(([n, t, s, a]) => `<li class="tcp-step"><span class="tcp-n">${n}</span><div><b>${esc(T(t))}</b><p class="faint">${esc(T(s))}</p>${a ? `<div class="tcp-row">${a}</div>` : ''}</div></li>`).join('')}</ol>
      <small class="faint">${esc(T('The file has no code in it: put the code on GitHub first and connect it in the new place. People join there again with a new link, and direct messages stay here.'))}</small>`;
    const sh = SH().sheet({ id: 'tcp-hand', wide: true, eyebrow: 'Where your tribe runs', title: 'Move it by hand', body });
    sh.body.addEventListener('click', async e => {
      const b = e.target.closest('[data-tcp]'); if (!b) return; const k = b.dataset.tcp;
      if (k === 'm-save') saveFile();
      if (k === 'm-server') { if (window.TribeOwnServer) window.TribeOwnServer.open(); }
      if (k === 'm-tell') {
        const v = S(sh.body.querySelector('#tcp-new').value.trim(), 300);
        if (!/^https:\/\/[^\s/]+\.[^\s]+$/.test(v)) return toast(T('Paste the new address, starting with https://'));
        try { await C.api('/tribe/moved', { method: 'PUT', body: { url: v } }); toast(T('Everyone here will see the new address.')); } catch (er) { toast(er.message); }
      }
    });
    return sh;
  }
  // This place says where the tribe went: one plain banner with one button. The person who moved it goes there signed in,
  // and can take the notice down.
  let told = '';
  async function movedBanner() {
    if (!online() || solo() || moveSheet) return;
    let f = null; try { f = await C.api('/tribe/folder'); } catch { return; }
    unsavedBanner((f && f.unsavedSince) || 0);
    const old = document.getElementById('tcp-moved');
    if (!f || !f.movedTo) { if (old) old.remove(); told = ''; return; }
    if (told === f.movedTo || old) return;
    told = f.movedTo;
    let mine = null; try { mine = JSON.parse(localStorage.getItem(MOVED + C.base()) || 'null'); } catch {}
    if (!mine || mine.url !== f.movedTo || !mine.token) mine = null;
    const el = document.createElement('div'); el.id = 'tcp-moved'; el.className = 'tcp-moved'; el.setAttribute('role', 'status');
    el.innerHTML = `<span>${esc(F('{tribe} moved to a new place.', { tribe: f.name || T('This tribe') }))}</span>${amHost() ? `<button type="button" class="linkish" data-tcp="untell">${esc(T('Take this down'))}</button>` : ''}<a class="btn primary" href="${esc(f.movedTo)}" rel="noopener">${esc(T('Go there'))}</a><button type="button" class="ui-x" aria-label="${esc(T('Close'))}">×</button>`;
    el.querySelector('.ui-x').onclick = () => el.remove();
    if (mine) el.querySelector('a').onclick = e => { e.preventDefault(); enter(mine); };
    const un = el.querySelector('[data-tcp="untell"]'); if (un) un.onclick = async () => { try { await C.api('/tribe/moved', { method: 'PUT', body: { url: '' } }); el.remove(); toast(T('Nobody sees it any more.')); } catch (er) { toast(er.message); } };
    document.body.appendChild(el);
  }

  // TribeCode Cloud has tried for ten minutes and can't save this tribe (tell() in server/farm.js). Everyone in it sees that and
  // can keep a copy, until a save works again.
  let closed = 0;
  function unsavedBanner(since) {
    const old = document.getElementById('tcp-unsaved');
    if (!since) { if (old) { old.remove(); toast(T('Your tribe is saved in the cloud again.')); } return; }
    if (old || closed === since) return;
    const el = document.createElement('div'); el.id = 'tcp-unsaved'; el.className = 'tcp-moved'; el.setAttribute('role', 'status');
    el.innerHTML = `<span>${esc(T('TribeCode Cloud can’t save this tribe right now. It keeps trying. Keep a copy to be safe.'))}</span><button type="button" class="btn primary" data-tcp="keep">${esc(T('Save a copy'))}</button><button type="button" class="ui-x" aria-label="${esc(T('Close'))}">×</button>`;
    el.querySelector('[data-tcp="keep"]').onclick = () => saveFile();
    el.querySelector('.ui-x').onclick = () => { closed = since; el.remove(); };
    document.body.appendChild(el);
  }

  function boot() {
    if (/[#&]copy=/.test(location.hash || '')) setTimeout(() => fromLink(), 600);
    let pend = null; try { pend = JSON.parse(sessionStorage.getItem(PEND) || 'null'); sessionStorage.removeItem(PEND); } catch {}
    if (pend) setTimeout(() => { try { const d = check(pend); if (solo() || online()) bring(d, { credit: d.from || T('a friend') }); } catch {} }, 1500);
    setTimeout(movedBanner, 2500);
    if (C && C.on) C.on('ws', m => { if (m && m.type === 'tribe') movedBanner(); });   // the host just moved it, or took the notice down
    window.addEventListener('hashchange', () => { if (/[#&]copy=/.test(location.hash || '')) fromLink(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  window.TribeCopy = { save, saveFile, open, bring, showFriend, sendCopy, move, byHand, inCloud, line, lastSaved, fromLink, check, pack, unpack, movedBanner };
})();
