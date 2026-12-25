// What you made alone comes along when your tribe moves (docs/WHERE-IS-MY-STUFF.md). The projects themselves go in one call,
// POST /api/import/solo (setuplocal.js sendAll), with the Work board, dates and reminders. This brings what that call can't hold:
// your files, the pictures, voice notes and files of the chat and of bugs, whiteboards and sketches, your notes and money
// entries, the cards on the dashboard, comments on the website and your profile. Archived projects are archived there again.
// Each thing goes through the call the app itself makes for it, so a tribe with an older TribeCode takes it as well. What has
// arrived is written down on this device (db.sent), so Try again goes on where it stopped and nothing is there twice. The
// device keeps everything until all of it is there; what a tribe refuses stays here and is named (left).
//   window.TribeMoveOver = { pack(data) -> the chat's files, send({ server, token, data, answer, media, say }) -> [name],
//                            changed(server, data), dataUrl(blob), told(names), tell() }
(function () {
  'use strict';
  const OFF = () => window.TribeOffline, wait = ms => new Promise(r => setTimeout(r, ms));
  const T = (s, v) => (window.TribeI18n ? window.TribeI18n.t(s, v) : s.replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sentTo = server => { const db = OFF().state(), all = db.sent = db.sent || {}; return all[server] = all[server] || {}; };

  // ---------- the chat's pictures, voice notes and files ----------
  // A host takes a picture only under the ending its bytes have, so they are looked at here. Anything else goes as a file.
  const SOUND = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/aac': 'm4a', 'audio/mpeg': 'mp3' };
  async function ending(x, blob) {
    if (x.kind === 'voice') return SOUND[String(x.mime || '').split(';')[0].toLowerCase()] || 'bin';
    const s = x.kind === 'file' ? '' : String.fromCharCode(...new Uint8Array(await blob.slice(0, 12).arrayBuffer()));
    return s.startsWith('\x89PNG') ? 'png' : s.startsWith('\xff\xd8\xff') ? 'jpg' : s.startsWith('GIF8') ? 'gif' : /^RIFF[^]{4}WEBP/.test(s) ? 'webp' : 'bin';
  }
  // Says in each message what comes with it and answers those files. One whose bytes are gone from this browser is left out.
  async function pack(data) {
    const media = [];
    for (const [i, p] of data.projects.entries()) {
      for (const m of p.chat) {
        const had = m.images || (m.media ? [m.media] : []), has = []; delete m.images; delete m.media;
        for (const x of had) {
          const blob = await OFF().blob(x.file); if (!blob) continue;
          const end = await ending(x, blob), [stem, old] = x.file.split('.'), file = `${stem}.${end}`, name = x.name || `${x.kind === 'voice' ? 'voice-note' : 'picture'}.${end === 'bin' ? old : end}`;
          has.push({ file, name, mime: x.mime, size: blob.size, dur: x.dur });
          if (!media.some(y => y.file === file && y.i === i)) media.push({ i, file, name, blob });
        }
        if (has.length > 1) m.images = has; else if (has.length) m.media = has[0];
      }
      p.chat = p.chat.filter(m => m.text || m.media || m.images);
    }
    return media;
  }

  // Did anything change here since these projects went to that tribe? Then they go again as they are now.
  const print = data => { let a = 7, b = 11; const s = JSON.stringify(data.projects, (k, v) => (k === 'sched' ? undefined : v));   // a reminder that came due meanwhile is no change of yours
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return `${s.length}.${a >>> 0}.${b >>> 0}`; };
  function changed(server, data) { const s = sentTo(server), was = s.print, now = print(data); s.print = now; OFF().keep(); return !!was && was !== now; }

  const dataUrl = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
  // What a tribe from before both/moving.js leaves out of a project, by the name it has on the screen
  const WORK = { bugs: 'Bugs', lanes: 'Work board', plan: 'Calendar', sched: 'Reminders' };

  async function send({ server, token, data, answer, media, say = () => {} }) {
    const db = OFF().state(), sent = sentTo(server), left = [], L = db.local || {};
    const projects = data.projects.map((p, i) => ({ p, to: (answer.projects || [])[i] })).filter(x => x.to && x.to.id), home = projects.find(x => !x.p.archived) || projects[0]; if (!home) return left;
    async function call(method, path, body, project) {
      const raw = body instanceof Blob, o = { method, headers: { Authorization: 'Bearer ' + token, 'X-Project': project || home.to.id, ...(body ? { 'Content-Type': raw ? 'application/octet-stream' : 'application/json' } : {}) }, ...(body ? { body: raw ? body : JSON.stringify(body) } : {}) };
      for (let i = 0; ; i++) {
        let r = null; try { r = await OFF().realFetch(`${server}/api${path}`, o); } catch {}
        if (r && r.ok) return r.json().catch(() => ({}));
        if (r && r.status === 429 && i < 12) { await wait(10000); continue; }   // so many files a minute
        if (!r && i < 2) { await wait(700 * (i + 1)); continue; }
        throw Object.assign(new Error((r && (await r.json().catch(() => ({}))).error) || ''), { status: r ? r.status : 0 });
      }
    }
    // Once per thing. A plain no: the thing stays on this device. No answer, or a tribe in trouble: the move stops here.
    async function once(key, name, fn) {
      if (key in sent) return sent[key];
      try { sent[key] = await fn() || 1; OFF().keep(); return sent[key]; }
      catch (e) { if (![400, 403, 404, 405, 409, 413, 415].includes(e.status)) throw e; left.push(name); return null; }
    }
    const nice = fn => fn().catch(e => { if (!e.status) throw e; });   // good to have; nothing of yours is lost without it

    // ---------- files. The new place also knows them by the id they had here, so links to them keep working ----------
    const files = (db.uploads || []).map(f => ({ f, to: f.scope === 'project' ? (projects.find(x => x.p.key === f.project) || {}).to : { id: '' } })).filter(x => x.to), total = files.length + media.length; let n = 0;
    const next = () => say(T('Bringing your files over… {n} of {total}', { n: ++n, total })), upload = (o, blob, project) => call('POST', '/uploads?' + new URLSearchParams(o), blob, project).then(r => r.file.id);
    for (const { f, to } of files) {
      next(); const blob = await OFF().blob(f.id); if (!blob) continue;
      await once(`${to.id}/file:${f.id}`, f.name, () => upload({ name: f.name, scope: f.scope, was: f.id }, blob, to.id));
    }
    for (const x of media) {
      next(); const to = (projects.find(y => y.p === data.projects[x.i]) || {}).to; if (!to) continue;
      await once(`${to.id}/chat:${x.file}`, x.name, () => (to.media == null ? upload({ name: x.name, scope: 'project' }, x.blob, to.id)   // an older TribeCode: into the project's files
        : call('POST', '/import/media?' + new URLSearchParams({ draftId: data.draftId, project: to.id, file: x.file }), x.blob, to.id)));
    }

    // ---------- an older TribeCode drops these without a word, so they are named ----------
    for (const { p, to } of projects) {
      if (!to.work) for (const [k, name] of Object.entries(WORK)) if (k !== 'plan' && (p.work || {})[k]) left.push(`${p.name}: ${T(name)}`);   // the calendar follows below
      if (to.media != null) continue;
      for (const d of p.docs) { if (d.comments) left.push(`${d.title}: ${T('Comments')}`); if (/\/api\/uploads\/u-/.test(d.body)) left.push(`${d.title}: ${T('Pictures')}`); }
      if (p.pins) left.push(`${p.name}: ${T('Comments')}`);
      for (const x of p.ideas || []) if (x.status === 'open') left.push(x.title);
    }

    // ---------- boards and sketches: the newer change wins there too, so the same strokes twice change nothing ----------
    async function drawings(to, path, field, list) {
      for (const x of Object.values(list || {})) {
        const things = Object.values(x[field] || {}).filter(e => !e.del).map(e => (e.src ? { ...e, src: sent[`${to.id}/file:${e.src}`] || e.src } : e)); if (!things.length) continue;
        say(T('Bringing your boards over…'));
        const id = x.id === 'main' ? x.id : await once(`${to.id}${path}:${x.id}`, x.name, async () => { const r = await call('POST', path, { name: x.name }, to.id); return (r.board || r.file).id; }); if (!id) continue;
        await once(`${to.id}${path}:${x.id}:${x.updated}`, x.name, async () => { for (let part = [], size = 0, i = 0; i < things.length; i++) { part.push(things[i]); size += JSON.stringify(things[i]).length; if (part.length === 300 || size > 1e6 || i === things.length - 1) { await call('POST', `${path}/${id}/ops`, { ops: part }, to.id); part = []; size = 0; } } });
      }
    }
    // ---------- the cards on a dashboard, with what stands on them ----------
    async function cards(key, path, scope, list, project) {
      if (!list || !list.length) return;
      await once(`${project}/cards`, T('Dashboard'), async () => call('PUT', path, { widgets: [...((await call('GET', path, null, project)).widgets || []).filter(w => !list.some(x => x.id === w.id)), ...list].slice(0, 24) }, project));
      for (const w of list) {
        const d = (db.wdata || {})[`${key}|${w.id}`]; if (!d) continue;
        const act = o => call('POST', '/widgets/act', { scope, wid: w.id, ...o }, project);
        await once(`${project}/card:${w.id}`, w.title || w.key, async () => {
          if (w.key === 'note') await act({ op: 'set', text: d.text });
          if (w.key === 'countdown') await act({ op: 'set', title: d.title, date: d.date });
          for (const x of d.items || []) { const r = await act({ op: 'add', text: x.text, name: x.name, url: x.url }); if (x.done) await act({ op: 'toggle', item: r.data.items[r.data.items.length - 1].id }); }
        });
      }
    }
    for (const { p, to } of projects) {
      const here = db.projects.find(x => x.id === p.key) || {}, pp = `/projects/${encodeURIComponent(to.id)}`, book = (L.ledger || {})[p.key], site = (L.site || {})[p.key];
      const h = window.TribeBoth.moving.hand(`${data.draftId}/${to.id}`, data.keep);   // what a bug is called there (server/soloimport.js)
      if (to.work) for (const [k, f] of Object.entries(((db.files || {})[p.key] || {})['bugs/files.json'] || {})) {
        const [bug, name] = k.split('/'), blob = await OFF().blob(f.id); if (!blob) continue;
        await once(`${to.id}/bug:${k}`, name, async () => call('POST', `/bugs/${encodeURIComponent(h.id(bug))}/attach`, { name, data: await dataUrl(blob.slice(0, blob.size, f.type)) }, to.id));
      }
      await drawings(to, '/whiteboard', 'elements', (db.whiteboard || {})[p.key]);
      await drawings(to, '/canvas', 'nodes', (db.canvas || {})[p.key]);
      await cards(p.key, `${pp}/widgets`, to.id, (db.widgets || {})[p.key], to.id);
      for (const x of (book && book.entries) || []) await once(`${to.id}/money:${x.id}`, x.label, () => call('POST', `${pp}/ledger`, { kind: x.kind, amount: x.amount, currency: x.currency, label: x.label, category: x.category, at: x.at }, to.id));
      if (book && book.settings && book.settings.cash) await once(`${to.id}/cash`, T('Cash on hand'), () => call('PUT', `${pp}/ledger/settings`, { currency: book.settings.currency, cash: book.settings.cash }, to.id));
      for (const c of (site && site.comments) || []) await once(`${to.id}/site:${c.id}`, c.text, async () => { const r = await call('POST', `${pp}/site-comments`, c, to.id); if (c.status === 'resolved' && r.comment) await call('POST', `${pp}/site-comments/${r.comment.id}/resolve`, {}, to.id); });
      if (here.image) await nice(() => call('PATCH', pp, { image: here.image }, to.id));
      const tools = (db.studios || {})[p.key], kind = ((db.sense || {})[p.key] || {}).override;
      if (tools && tools.length) await nice(() => call('PUT', `${pp}/studios`, { pinned: tools }, to.id));
      if (kind) await nice(() => call('PUT', `${pp}/sense`, { kind }, to.id));
    }

    // ---------- yours, in every project ----------
    say(T('Bringing your notes over…'));
    const notes = (db.scratch || []).filter(x => String(x.text || '').trim()).map(x => ({ id: x.id, text: x.text }));
    if (notes.length) await once(`me/notes:${print({ projects: notes })}`, T('Your notes'), async () => { const there = (await call('GET', '/scratch')).notes || []; await call('PUT', '/scratch', { notes: [...notes, ...there.filter(x => !notes.some(y => y.id === x.id))], had: there.map(x => x.id) }); });
    if (!home.to.work) for (const e of (L.calendar || {}).events || []) await once(`me/event:${e.id}`, e.title, () => call('POST', '/calendar', { title: e.title, start: e.start, end: e.end, huddle: e.huddle, repeat: e.repeat, notes: e.notes }, (projects.find(x => x.p.key === e.project) || home).to.id));   // an older TribeCode
    for (const x of db.learned || []) await once(`me/phrase:${x.id}`, x.say, () => call('POST', '/flint/learned', { say: x.say, means: x.means }));
    await cards('~home', '/widgets/home', 'home', (db.widgets || {})['~home'], '');
    const empty = v => !v || (Array.isArray(v) && !v.length) || v.kind === 'initials', mine = (db.profiles || {}).me;   // your profile fills in what is still empty there
    if (mine) await nice(async () => { const there = (await call('GET', '/profile')).profile || {}, add = {}; for (const k of ['avatar', 'nameColor', 'pronouns', 'bio', 'banner', 'links', 'skills', 'featured']) if (!empty(mine[k]) && empty(there[k])) add[k] = mine[k]; if (Object.keys(add).length) await call('PATCH', '/profile', add); });
    const work = (L.talent || {}).profile;
    if (work && work.updated) await nice(async () => { const there = (await call('GET', '/talent/profile')).profile || {}; if (empty(there.skills) && empty(there.roles) && !there.bio) await call('PUT', '/talent/profile', { ...work, projects: [] }); });
    for (const { p, to } of projects) if (p.archived) await nice(() => call('PATCH', `/projects/${encodeURIComponent(to.id)}`, { archived: true }, to.id));
    return left;
  }

  // ---------- what a tribe did not take: said once the new tribe is open ----------
  const KEY = 'tribecode.moved.left';
  const told = names => { try { if (names.length) localStorage.setItem(KEY, JSON.stringify(names.slice(0, 50))); } catch {} };
  function tell() {
    let names = null; try { names = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {} if (!Array.isArray(names) || !names.length || !window.TribeUI || !window.TribeUI.sheet) return;
    try { localStorage.removeItem(KEY); } catch {}
    const sh = window.TribeUI.sheet({ id: 'mvo-left', title: 'Still on this device', body: `<p>${esc(T('This tribe did not take everything. What you see here is still on this device, with your project as it was:'))}</p><ul class="mvo-left" data-i18n-skip>${names.slice(0, 12).map(x => `<li>${esc(x)}</li>`).join('')}${names.length > 12 ? '<li>…</li>' : ''}</ul>
      <div class="tcp-row"><button type="button" class="btn primary" data-mvo="stuff">${esc(T('Where is my stuff?'))}</button></div>` });
    sh.body.querySelector('[data-mvo]').onclick = () => { sh.close(); if (window.TribeMyStuff) window.TribeMyStuff.open(); };
    return sh;
  }
  addEventListener('load', () => { if (!OFF() || !OFF().active()) setTimeout(tell, 1500); });
  window.TribeMoveOver = { pack, send, changed, dataUrl, told, tell };
})();
