// "Where is my stuff?" (docs/WHERE-IS-MY-STUFF.md, USER-JOURNEY item 6): one sheet that lists every copy of your work,
// where it is, when it was last saved and the one button for it; Download as a zip for everyone; and one note when a
// project lives only in this browser. It is a map: every button calls the screen that already owns that copy
// (browserfolder.js, tribecopy.js, ghconnect.js, setuplocal.js, the host's /api/backup). Nothing on the server changes.
//
//   window.TribeMyStuff = { open(), close(), copies() -> Promise<rows>, verdict(rows), zip(), nudge(), untar(bytes) }
(function () {
  'use strict';
  const C = window.TribeClient;
  const OFF = () => window.TribeOffline, BF = () => window.TribeBrowserFolder, LS = () => window.TribeLocalSetup;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = (s, v) => { let t = window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) || s : s; if (v) for (const k in v) t = t.split('{' + k + '}').join(v[k]); return t; };
  const svg = (k, s = 16) => (window.TribeIcons ? window.TribeIcons.svg(k, s) : '');
  const toast = (m, k, a) => window.TribeApp && window.TribeApp.toast && window.TribeApp.toast(m, k, a);
  const isPhone = () => matchMedia('(max-width: 820px)').matches;
  const desktop = () => !!window.__TAURI__;
  const solo = () => !!(OFF() && OFF().solo && OFF().solo());
  const live = () => !solo() && !!(C && C.hasToken && C.hasToken() && C.connected && C.connected());
  const safe = s => String(s || '').replace(/[\\/:*?"<>|\x00-\x1F]+/g, '-').replace(/^\.+/, '').trim().slice(0, 80) || 'untitled';
  const ago = iso => { const t = typeof iso === 'number' ? iso : Date.parse(iso), s = (Date.now() - t) / 1000; if (!Number.isFinite(s)) return ''; if (s < 90) return T('just now'); if (s < 3600) return T('{n} min ago', { n: Math.floor(s / 60) }); if (s < 86400) return T('{n} h ago', { n: Math.floor(s / 3600) }); if (s < 86400 * 30) return T('{n} days ago', { n: Math.max(1, Math.floor(s / 86400)) }); return new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }); };
  const get = async p => { try { return await C.api(p); } catch { return null; } };

  // when this device last downloaded a zip of each project
  const ZKEY = 'tribecode.mystuff.zip.v1';
  const zips = () => { try { return JSON.parse(localStorage.getItem(ZKEY) || '{}'); } catch { return {}; } };
  const zipAt = pid => zips()[pid] || '';
  const setZip = pid => { const z = zips(); z[pid] = new Date().toISOString(); try { localStorage.setItem(ZKEY, JSON.stringify(z)); } catch {} };
  const fresh = (iso, days) => !!iso && Date.now() - Date.parse(iso) < days * 864e5;

  function project() {
    if (solo()) { const db = OFF().state() || {}, p = (db.projects || []).find(x => x.id === db.current) || (db.projects || [])[0] || {}; return { id: p.id || '', name: p.name || (db.tribe || {}).name || T('My project'), bio: p.bio || '' }; }
    const s = C && C.state ? C.state() : {}, pid = (C && C.project && C.project()) || '', p = (s.projects || []).find(x => x.id === pid) || {};
    return { id: pid, name: p.name || (s.tribe || {}).name || T('My project'), bio: p.bio || '' };
  }

  // ---------- the rows ----------
  // A row: { id, icon, title, text, when?, safe (counts as a real second copy), missing (not set up yet), acts: [[key, label, primary?]] }
  async function copies() {
    const p = project(), rows = [], here = isPhone() ? T('This phone') : desktop() ? T('This app') : T('This browser');
    if (solo()) {
      const db = OFF().state() || {}, gh = ((db.homes || {})[p.id] || {}).github, bf = BF(), fname = bf && bf.name(p.id);
      rows.push({ id: 'here', icon: 'device', title: here, main: true, text: T('The working copy. Everything you make is saved here as you go. It is lost if this browser’s data is cleared.'), when: T('Saved as you work') });
      if (!isPhone() && bf) rows.push(fname ? { id: 'folder', icon: 'files', title: T('A folder on this computer'), text: fname, at: bf.savedAt(p.id), safe: true, acts: [['again', T('Save again')]] }
        : { id: 'folder', icon: 'files', title: T('A folder on this computer'), missing: true, text: bf.can() ? T('Not saved to a folder yet.') : T('This browser can’t open folders. Use the download instead.'), acts: bf.can() ? [['bfolder', T('Choose a folder')]] : [] });
      rows.push(gh ? { id: 'github', icon: 'github', title: T('GitHub'), text: gh.repo, safe: true, acts: [['ghsolo', T('Backup settings')]] }
        : { id: 'github', icon: 'github', title: T('GitHub'), missing: true, text: T('Not on GitHub yet. A copy there is kept for you online.'), acts: LS() ? [['ghsolo', T('Connect GitHub')]] : [] });
      rows.push(zipRow(p));
      rows.push({ id: 'tribe', icon: 'cloud', title: T('A tribe'), missing: true, text: T('Not in a tribe yet. A free cloud tribe keeps it online and lets friends in.'), acts: [['cloud', T('Put it in the cloud')]] });
      return rows;
    }
    if (!live()) {
      rows.push({ id: 'here', icon: 'device', title: here, main: true, text: C && C.hasToken && C.hasToken() ? T('This device’s copy of the tribe. The tribe can’t be reached right now, so the other copies can’t be checked.') : T('Your notes and drafts are kept here. Start or join a tribe to keep your work somewhere else too.'), when: T('Saved as you work'), acts: C && C.hasToken && C.hasToken() ? [] : [['start', T('Start or join a tribe')]] });
      return rows;
    }
    const s = C.state(), me = s.me || {}, hostM = (s.members || []).find(m => m.role === 'host'), key = (window.TribeStatus && window.TribeStatus.now().key) || '';
    const [folder, desk, sync, vers] = await Promise.all([get('/tribe/folder'), get('/tribe/desktop'), get(`/projects/${encodeURIComponent(p.id)}/sync`), get(`/projects/${encodeURIComponent(p.id)}/versions`)]);
    const mine = !!(folder && folder.canOpen), last = vers && vers.list && vers.list[0];
    const where = mine ? T('On this computer, in the folder {path}.', { path: folder.path })
      : key === 'cloud' || key === 'server' ? T('On a cloud server. It stays on when your computer is off.')
      : hostM && hostM.id !== me.id ? T('On {name}’s computer. It can be reached while that computer is on.', { name: String(hostM.name || '').split(' ')[0] })
      : T('On the computer that runs the tribe.');
    rows.push({ id: 'tribe', icon: 'tribe', title: T('The tribe'), main: true, text: where + ' ' + T('Everyone works on this copy.'), when: last && last.at ? T('Last saved version {when}', { when: ago(last.at) }) : T('Saved as you work'), acts: mine ? [['openfolder', T('Open the folder')]] : [] });
    if (!mine) { const L = window.TribeStatus && window.TribeStatus.copyLine ? window.TribeStatus.copyLine() : { text: '' }; rows.push({ id: 'here', icon: 'device', title: here, text: T('A copy for reading and working when the tribe can’t be reached. It is not a backup.'), when: L.text }); }
    if (mine && desk && desk.on && desk.display) rows.push({ id: 'desktop', icon: 'files', title: T('A folder on your Desktop'), text: desk.display, safe: true, acts: desk.canOpen ? [['opendesktop', T('Open it')]] : [] });
    if (!mine && desktop() && window.TribeCopy) { const l = window.TribeCopy.lastSaved(); rows.push(l ? { id: 'computer', icon: 'files', title: T('A copy on this computer'), text: l.file || T('Saved from this app.'), at: l.at, safe: true, acts: [['savecopy', T('Save again')]] } : { id: 'computer', icon: 'files', title: T('A copy on this computer'), missing: true, text: T('Not saved on this computer yet.'), acts: [['savecopy', T('Save on this computer')]] }); }
    const st = sync && sync.status;
    if (st && st.connected) { const ship = st.lastShip && (st.lastShip.at || st.lastShip); rows.push({ id: 'github', icon: 'github', title: T('GitHub'), text: (st.repo || '') + (st.pending ? ' · ' + (st.pending === 1 ? T('1 change not sent yet') : T('{n} changes not sent yet', { n: st.pending })) : ''), at: typeof ship === 'string' ? ship : '', safe: true, acts: [['ghlive', T('Backup settings')]] }); }
    else rows.push({ id: 'github', icon: 'github', title: T('GitHub'), missing: true, text: T('This project is not on GitHub yet. A copy there is kept for you online.'), acts: window.TribeGitHubConnect ? [['ghlive', T('Connect GitHub')]] : [] });
    const z = zipRow(p); if (me.role === 'host') z.acts.push(['backup', T('Download the whole tribe')]); rows.push(z);
    return rows;
  }
  // Your own projects that wait on this device beside the tribe that is open (offline.js aside()): no copies of this one.
  function waiting() {
    const tribe = live() ? (C.state().tribe || {}).name || '' : '';
    return (OFF() && OFF().aside ? OFF().aside() : []).map(d => ({ id: 'aside', icon: 'device', title: d.projects.map(p => p.name).join(', ') || d.tribe,
      text: T('Only on this device.') + (tribe ? ' ' + T('Bring it in and everyone in {tribe} can see it.', { tribe }) : ''),
      acts: [...(tribe && LS() && LS().bring ? [['bring:' + d.id, T('Bring it into this tribe')]] : []), ['reopen:' + d.id, T('Open it')]] }));
  }
  function zipRow(p) {
    const at = zipAt(p.id);
    return { id: 'zip', icon: 'download', title: T('A download'), text: at ? T('A zip of this project. Work since then is not in it.') : T('A zip of this project’s notes, tasks and files, to keep anywhere.'), at, safe: fresh(at, 30), missing: !at, acts: [['zip', T('Download as a zip'), true]] };
  }
  function verdict(rows) {
    const main = rows.find(r => r.main) || rows[0] || {}, extra = rows.filter(r => r.safe && !r.main).length;
    if (extra) return { tone: 'ok', n: extra + 1, text: extra === 1 ? T('Your work is in 2 places. Losing one does not lose it.') : T('Your work is in {n} places. Losing one does not lose it.', { n: extra + 1 }) };
    if (main.id === 'tribe') return { tone: 'warn', n: 1, text: T('Your work is in one place: the tribe. Add one more copy to be safe.') };
    return { tone: 'warn', n: 1, text: isPhone() ? T('This lives only on this phone. Keep a copy somewhere else too.') : T('This lives only in this browser. Keep a copy somewhere else too.') };
  }

  // ---------- Download as a zip ----------
  // A tar is 512-byte headers each followed by the file, padded to 512 (git archive writes one for the latest version).
  function untar(u8) {
    const out = [], dec = new TextDecoder(), str = (o, n) => { let e = o; while (e < o + n && u8[e]) e++; return dec.decode(u8.subarray(o, e)); };
    let off = 0, long = '';
    while (off + 512 <= u8.length) {
      const name = str(off, 100); if (!name) break;
      const size = parseInt(str(off + 124, 12).trim() || '0', 8) || 0, type = String.fromCharCode(u8[off + 156] || 48), prefix = str(off + 345, 155);
      const body = u8.subarray(off + 512, off + 512 + size);
      if (type === 'x') { const m = /\d+ path=([^\n]+)\n/.exec(dec.decode(body)); long = m ? m[1] : ''; }
      else if (type === 'L') long = dec.decode(body).replace(/\0+$/, '');
      else if (type === '0' || type === '\0') { out.push([long || (prefix ? prefix + '/' + name : name), body]); long = ''; }
      else if (type !== 'g') long = '';
      off += 512 + Math.ceil(size / 512) * 512;
    }
    return out;
  }
  async function liveFiles(p) {
    const files = [], notes = [];
    const [tk, vis, dl, vers] = await Promise.all([get('/tasks'), get('/vision'), get('/docs'), get(`/projects/${encodeURIComponent(p.id)}/versions`)]);
    notes.push(['README.md', `# ${p.name}\n\n${p.bio ? p.bio + '\n\n' : ''}${T('Downloaded from TribeCode on {day}. This is a copy; the tribe keeps the working one.', { day: new Date().toLocaleDateString() })}\n`]);
    if (vis && vis.text) notes.push(['VISION.md', String(vis.text)]);
    const tasks = (tk && tk.tasks) || [];
    if (tasks.length) { const by = k => tasks.filter(t => (t.status || 'backlog') === k).map(t => `- [${k === 'done' ? 'x' : ' '}] ${t.title}`).join('\n') || '_none_'; notes.push(['TASKS.md', `# Tasks\n\n## To do\n\n${tasks.filter(t => !['doing', 'review', 'done'].includes(t.status)).map(t => `- [ ] ${t.title}`).join('\n') || '_none_'}\n\n## Doing\n\n${by('doing')}\n\n## Review\n\n${by('review')}\n\n## Done\n\n${by('done')}\n`]); }
    for (const d of ((dl && dl.docs) || []).slice(0, 300)) { const r = await get('/docs/' + encodeURIComponent(d.slug)); if (r && r.doc) notes.push([`docs/${safe(d.slug || d.title)}.md`, String(r.doc.body || '')]); }
    if (vers && vers.kind && vers.list && vers.list.length) {
      try {
        const tok = window.TribeStore && window.TribeStore.get().server.token;
        const res = await fetch(`${C.base()}/api/projects/${encodeURIComponent(p.id)}/versions/latest/tar`, { headers: tok ? { Authorization: 'Bearer ' + tok } : {} });
        if (res.ok) for (const f of untar(new Uint8Array(await res.arrayBuffer()))) files.push(f);
      } catch {}
    }
    // the project's own files sit at the top; TribeCode's notes go beside them in one folder so nothing is written over
    return files.length ? [...files, ...notes.map(([n, t]) => ['tribecode-notes/' + n, t])] : notes;
  }
  let zipping = false;
  async function zip() {
    if (zipping) return null; zipping = true;
    try {
      const p = project();
      if (solo()) { const r = BF().zip(p.id); setZip(p.id); toast(T('Saved {name}', { name: r.name }), 'ok'); return r; }
      if (!live()) throw new Error(T('Connect to your tribe first.'));
      const X = window.TribeExport; if (!X || !X.zip) throw new Error(T('This browser can’t make a zip.'));
      const list = await liveFiles(p), blob = X.zip(list, 'application/zip'), name = safe(p.name) + '.zip';
      const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000);
      setZip(p.id); toast(T('Saved {name}', { name }), 'ok');
      return { files: list.length, name, blob };
    } catch (e) { toast(e.message || String(e), 'err'); return null; } finally { zipping = false; }
  }
  async function backup() {
    try {
      const tok = window.TribeStore.get().server.token, res = await fetch(C.base() + '/api/backup', { headers: { Authorization: 'Bearer ' + tok } });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
      const name = (/filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '') || [])[1] || 'tribe-backup.tar.gz';
      const u = URL.createObjectURL(await res.blob()), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000);
      toast(T('Saved {name}', { name }), 'ok');
    } catch (e) { toast(T('Backup failed: {why}', { why: e.message || e }), 'err'); }
  }

  // ---------- the sheet ----------
  let st = null;
  function close() {
    if (!st) return; const s = st; st = null;
    document.removeEventListener('keydown', onKey, true); s.el.remove(); s.scrim.remove();
    try { s.back && s.back.focus && s.back.focus(); } catch {}
  }
  function onKey(e) { if (e.key === 'Escape' && st) { e.stopPropagation(); close(); } }
  function html(rows) {
    const v = verdict(rows), p = project();
    const li = rows.map(r => `<li class="stuff-row ${r.missing ? 'is-missing' : ''}" data-stuff-row="${r.id}"><span class="stuff-ic" aria-hidden="true">${svg(r.icon, 16)}</span><b>${esc(r.title)}</b>
      ${(r.acts || []).length ? `<span class="stuff-acts">${r.acts.map(([k, l, pr]) => `<button type="button" class="btn sm ${pr ? 'primary' : ''}" data-stuff="${k}">${esc(l)}</button>`).join('')}</span>` : '<span></span>'}
      <p>${esc(r.text || '')}${r.at || r.when ? `<span class="stuff-when">${esc(r.at ? T('Saved {when}', { when: ago(r.at) }) : r.when)}</span>` : ''}</p></li>`).join('');
    return `<header class="stuff-h"><h2 id="stuff-t">${esc(T('Where is my stuff?'))}</h2><button class="tb-icon" data-stuff="close" aria-label="${esc(T('Close'))}">${svg('x', 18)}</button></header>
      <p class="stuff-verdict is-${v.tone}" id="stuff-verdict" data-n="${v.n}"><span class="stuff-dot" aria-hidden="true"></span><span>${esc(v.text)}</span></p>
      <ul class="stuff-rows" aria-label="${esc(T('Every copy of {name}', { name: p.name }))}">${li}</ul>
      <p class="stuff-note">${esc(T('Sign-ins, keys and private messages are never in a download.'))}</p>
      <div class="stuff-foot"><button class="btn ghost" data-stuff="close">${esc(T('Close'))}</button></div>`;
  }
  async function redraw() { if (!st) return; const rows = [...(await copies()), ...waiting()]; if (st) st.el.innerHTML = html(rows); }
  async function run(k, btn) {
    const p = project();
    if (k === 'close') return close();
    if (k === 'zip') { const was = btn.textContent; btn.disabled = true; btn.textContent = T('Packing…'); await zip(); if (btn.isConnected) { btn.disabled = false; btn.textContent = was; } return redraw(); }
    if (k === 'backup') { const was = btn.textContent; btn.disabled = true; btn.textContent = T('Packing…'); await backup(); if (btn.isConnected) { btn.disabled = false; btn.textContent = was; } return; }
    if (k === 'again') { try { const r = await BF().again(p.id); if (r) toast(T('Saved {n} files to {folder}', { n: r.files, folder: r.folder }), 'ok'); } catch (e) { toast(e.message, 'err'); } return redraw(); }
    if (k === 'openfolder') { try { await C.api('/tribe/folder/open', { method: 'POST' }); } catch (e) { toast(e.message, 'err'); } return; }
    if (k === 'opendesktop') { try { await C.api('/tribe/desktop/open', { method: 'POST', body: {} }); } catch (e) { toast(e.message, 'err'); } return; }
    if (k.startsWith('bring:')) {
      btn.disabled = true;
      try {
        const d = await LS().bring(k.slice(6), t => { btn.textContent = t; }), to = ((d && d.projects) || [])[0]; close();
        toast(T('{name} is in {tribe} now.', { name: d.projects.map(x => x.name).join(', '), tribe: (C.state().tribe || {}).name || '' }), 'ok');
        if (to && window.TribeProjects) window.TribeProjects.switchTo(to.id, 'home');
      } catch (e) { toast(e.message || String(e), 'err'); redraw(); }
      return;
    }
    close();   // the rest open the screen that owns that copy
    if (k.startsWith('reopen:')) return window.TribeAccounts && window.TribeAccounts.switchTo('local:' + k.slice(7));
    if (k === 'bfolder') return LS() && LS().choose('bfolder');
    if (k === 'ghsolo') return LS() && LS().choose('github');
    if (k === 'cloud') return LS() && !isPhone() ? LS().choose('cloud') : window.TribePhoneHost ? window.TribePhoneHost.open() : window.open('https://tribecode.org/start', '_blank', 'noopener');
    if (k === 'ghlive') return window.TribeGitHubConnect && window.TribeGitHubConnect.open({ name: p.name });
    if (k === 'savecopy') return window.TribeCopy && window.TribeCopy.save();
    if (k === 'start') return window.TribeApp && window.TribeApp.openInvite && window.TribeApp.openInvite();
  }
  async function open(anchor) {
    close();
    const scrim = document.createElement('div'); scrim.className = 'stuff-scrim'; scrim.onclick = close;
    const el = document.createElement('div'); el.className = 'stuff' + (isPhone() ? ' sheet' : ''); el.id = 'stuff';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'stuff-t');
    el.innerHTML = `<header class="stuff-h"><h2 id="stuff-t">${esc(T('Where is my stuff?'))}</h2><button class="tb-icon" data-stuff="close" aria-label="${esc(T('Close'))}">${svg('x', 18)}</button></header><p class="stuff-note" id="stuff-loading">${esc(T('Looking…'))}</p><div class="stuff-foot"></div>`;
    document.body.append(scrim, el);
    st = { el, scrim, back: (anchor && anchor.focus ? anchor : null) || document.activeElement };
    document.addEventListener('keydown', onKey, true);
    el.addEventListener('click', e => { const b = e.target.closest('[data-stuff]'); if (b && st) run(b.dataset.stuff, b); });
    await redraw();
    const x = st && st.el.querySelector('[data-stuff="close"]'); if (x) x.focus();
  }

  // ---------- one note for a project that lives only in this browser ----------
  const NKEY = 'tribecode.mystuff.nudged.v1', WORK = 5;
  function nudge(force) {
    if (!solo()) return false;
    const db = OFF().state() || {}, p = project(); if (!p.id) return false;
    const work = ((db.tasks || {})[p.id] || []).length + ((db.docs || {})[p.id] || []).length;
    if (work < WORK) return false;
    if (((db.homes || {})[p.id] || {}).github || (BF() && BF().name(p.id)) || fresh(zipAt(p.id), 14)) return false;
    let last = 0; try { last = Number(localStorage.getItem(NKEY)) || 0; } catch {}
    if (!force && Date.now() - last < 7 * 864e5) return false;
    try { localStorage.setItem(NKEY, String(Date.now())); } catch {}
    toast(isPhone() ? T('This project lives only on this phone. Keep a copy somewhere else too.') : T('This project lives only in this browser. Keep a copy somewhere else too.'), 'warn', { label: T('Where is my stuff?'), run: () => open() });
    return true;
  }
  setTimeout(() => { try { nudge(); } catch {} }, 15000);
  setInterval(() => { try { if (document.visibilityState === 'visible') nudge(); } catch {} }, 5 * 60 * 1000);

  window.TribeMyStuff = { open, close, copies, verdict, zip, nudge, untar, zipAt };
})();
