// Tasks and pages while the tribe's computer is off (docs/COPIES.md, "Tasks and pages").
//
// You see what this device has a copy of (copies.js) and go on working. TribeClient.api() asks takes() before it sends a
// task or a page anywhere: what the tribe can't take right now waits in the outbox (tribe.js) and is sent, in order, once
// the tribe is back. Whoever asked gets the task or page back as it will be, marked `waiting`, so every part of the app
// that adds one works the same with the tribe off.
//   - Something made here is called "w-<cid>" until the tribe gives it a name. Changes to it wait behind it (tribe.js made()).
//   - A page somebody else changed in the meantime: lines changed in different places are put together. The same lines
//     changed by both: yours is kept as a page of its own, next to theirs. Nothing is written over without a word.
//   - What the tribe says no to stays on this device, with the tasks and pages made here without a tribe. left() counts
//     them; a line on the Work board and in Files offers to add them to the open project.
// Public: window.TribeAway = { on, tasks, docs, doc, over, overTasks, overDocs, waits, watch, takes, wait, words, left, together, bar }
(function () {
  'use strict';
  const C = window.TribeClient, CP = window.TribeCopies; if (!C || !CP) return;
  const T = (s, v) => { let t = window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) || s : s; if (v) for (const k in v) t = t.split('{' + k + '}').join(v[k]); return t; };
  const N = (n, one, other) => (window.TribeI18n && window.TribeI18n.n ? window.TribeI18n.n(n, { one, other }) : (n === 1 ? one : other).replace('{n}', n));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (m, k, act) => window.TribeApp && window.TribeApp.toast && window.TribeApp.toast(m, k, act);
  const demo = () => !!(window.TribeOffline && window.TribeOffline.active && window.TribeOffline.active());
  const on = () => C.hasToken() && !C.connected() && !demo();   // in a tribe that can't be reached (or not yet)
  const me = () => C.state().me || (C.last() || {}).me || {};
  const iso = at => new Date(at).toISOString();

  // ---------- what waits ----------
  const KIND = { tasks: 'task', docs: 'doc' }, PATH = /^\/(tasks|docs)(?:\/([\w-]+))?$/;
  function takes(method, path) {
    const m = PATH.exec(path); if (!m || (m[1] === 'tasks' && m[2] === 'settings')) return '';
    return method === 'POST' ? (m[2] ? '' : KIND[m[1]]) : m[2] && (method === 'DELETE' || method === (m[1] === 'tasks' ? 'PATCH' : 'PUT')) ? KIND[m[1]] : '';
  }
  const idOf = it => (PATH.exec(it.path) || [])[2] || '';
  const box = (kind, pid) => C.outbox().filter(it => it.kind === kind && (it.project || null) === (pid || C.lastProject()));
  const makes = (it, id) => it.method === 'POST' && 'w-' + it.body.cid === id;
  const waits = (kind, id, pid) => box(kind, pid).some(it => makes(it, id) || idOf(it) === id);
  const watch = (kind, fn) => { let was = ''; C.on('outbox', () => { const now = box(kind).map(it => [it.id, it.method, it.path, JSON.stringify(it.body).length, it.body.title, it.body.status]).join(); if (now !== was) { was = now; fn(); } }); };

  const asTask = it => ({ assignee: null, ...it.body, status: it.body.status || 'backlog', id: 'w-' + it.body.cid, by: me().id, created: iso(it.at), updated: iso(it.at), order: it.at, waiting: true });
  const asDoc = it => ({ ...it.body, title: it.body.title || 'Untitled', body: it.body.body || '', slug: 'w-' + it.body.cid, by: me().id, updatedBy: me().id, created: iso(it.at), updated: iso(it.at), version: 1, waiting: true });
  // was: the page a change starts from, { title, body, sent }. `sent` lists what may have reached the tribe already: then the
  // outbox looks at the page before it sends anything (tribe.js), so nothing goes in twice.
  function wait(method, path, body, pid, was) {
    pid = pid || C.lastProject();
    const [, what, id = ''] = PATH.exec(path), kind = KIND[what], mine = box(kind, pid);
    const from = mine.find(it => makes(it, id)), last = mine.filter(it => idOf(it) === id && id).pop();
    if (method === 'DELETE') {   // what never went out just goes; anything else waits its turn
      for (const it of mine) if ((it === from || idOf(it) === id) && !C.sending(it.id)) C.unqueue(it.id);
      if (!from || C.sending(from.id)) C.queue(path, {}, { method, kind, project: pid });
      return { ok: true, waiting: true };
    }
    const { baseVersion, force, ...set } = body || {}, text = set.body != null, first = text && !(last && last.body.body != null);   // first: the first words that wait for this page
    if (first && !was && !from) { const d = copy(path, pid).doc; if (d && d.version === baseVersion) was = { title: d.title, body: d.body }; }
    let it = null;
    if (method === 'POST') it = C.queue(path, body, { kind, label: body.title, project: pid });
    else if (kind === 'doc' && from && !last && C.amend(from.id, set)) it = from;                         // a page that still waits goes as it is now
    else if (last && last.method === method && C.amend(last.id, { ...set, ...(set.was ? { was: { ...set.was, ...last.body.was } } : {}), ...(text ? { force: undefined } : {}), ...(first ? { baseVersion } : {}) }, first ? was : null)) it = last;   // one change to it, not one for every key. The tribe still has what the first one started from
    else {
      if (text && !first) was = { ...last.was, sent: [...((last.was || {}).sent || []), last.body.body] };   // the ones before are on their way right now
      it = C.queue(path, body, { method, kind, label: set.title || (was || {}).title, project: pid, ...(text ? { was } : {}) });
    }
    return kind === 'task' ? { task: tasks(pid).find(t => t.id === (id || 'w-' + it.body.cid)) || { ...set, id, waiting: true }, waiting: true } : { doc: doc(id || 'w-' + it.body.cid, pid) || { slug: id, ...set, waiting: true }, waiting: true };
  }
  // What was typed on a page together with others and has no answer from the tribe yet (coedit.js): it goes on from here.
  const words = (slug, w, pid) => wait('PUT', '/docs/' + slug, { body: w.text, baseVersion: 0 }, pid, { body: w.was, sent: [w.sent] });

  // ---------- what you see: what the tribe has, or had, with what waits over it ----------
  function overTasks(list, pid) {
    let out = list.slice();
    for (const it of box('task', pid)) {
      const id = idOf(it);
      if (it.method === 'POST') out.push(asTask(it));
      else if (it.method === 'DELETE') out = out.filter(t => t.id !== id);
      else { const { was, ...set } = it.body; out = out.map(t => (t.id === id ? { ...window.TribeMerge.over(t, set, was), updated: iso(it.at), waiting: true } : t)); }
    }
    return out;
  }
  const card = ({ body, ...d }) => ({ ...d, ...(body == null ? {} : { words: body.split(/\s+/).filter(Boolean).length, excerpt: body.slice(0, 600), img: (/!\[[^\]]*\]\(([^)\s]+)/.exec(body) || [])[1] || '' }) });
  function overDocs(list, pid) {
    let out = list.slice();
    for (const it of box('doc', pid)) {
      const id = idOf(it), { baseVersion, force, ...set } = it.body;
      if (it.method === 'POST') out.unshift(card(asDoc(it)));
      else if (it.method === 'DELETE') out = out.filter(d => d.slug !== id);
      else out = out.map(d => (d.slug === id ? { ...d, ...card(set), updated: iso(it.at), updatedBy: me().id, waiting: true } : d));
    }
    return out;
  }
  const copy = (path, pid) => CP.peek(pid || C.lastProject(), path) || {};
  function over(path, data, pid) {   // for tribe.js: a copy it answers with
    if (path === '/tasks') data.tasks = overTasks(data.tasks || [], pid); else if (path === '/docs') data.docs = overDocs(data.docs || [], pid);
    else if (/^\/docs\/[\w-]+$/.test(path)) data.doc = doc(path.slice(6), pid) || data.doc;
    else if (/\/pulse$/.test(path)) { data.here = data.agents = []; data.team = (data.team || []).map(m => ({ ...m, online: false, here: false })); }   // nobody can be there now
    return data;
  }
  const tasks = pid => overTasks(copy('/tasks', pid).tasks || [], pid);
  const docs = pid => overDocs(copy('/docs', pid).docs || [], pid);
  function doc(slug, pid) {
    let d = null;
    for (const it of box('doc', pid)) if (makes(it, slug)) d = asDoc(it);
    d = d || copy('/docs/' + slug, pid).doc || null;
    for (const it of box('doc', pid)) if (idOf(it) === slug) {
      if (it.method === 'DELETE') return null; const { baseVersion, force, ...set } = it.body;
      d = { ...(d || { slug, title: it.label || slug, version: baseVersion || 1, updated: iso(it.at) }), ...set, waiting: true };
    }
    return d && d.body != null ? d : null;
  }

  // ---------- a page two people changed ----------
  // Both sides' changes to the same page (lines both added in one place: theirs, then mine), or null when they changed the same lines
  const same = (a, b) => window.TribeOT.bare(a, b);
  function together(was, mine, theirs) {
    if (same(mine, theirs) || same(theirs, was)) return mine; if (same(mine, was)) return theirs; if (was == null) return null;
    const [a, m, t] = [was, mine, theirs].map(x => x.trim().split('\n')), { hunks } = window.TribeOT;
    const O = hunks(a, t), key = x => JSON.stringify(x), both = new Set(O.map(key)), M = hunks(a, m).filter(x => !both.has(key(x)));
    if (M.some(x => O.some(y => x[0] < y[1] && y[0] < x[1]))) return null;
    const out = a.slice(); [...M, ...O].sort((x, y) => y[0] - x[0] || y[1] - x[1]).forEach(([f, t, lines]) => out.splice(f, t - f, ...lines));
    return out.join('\n');
  }
  const yours = title => `${String(title).slice(0, 80)} (${me().name ? T('{name}’s version', { name: me().name }) : 2})`;
  // it: your change { path, project, body, was }. theirs: the page as the tribe has it now.
  function settle(it, theirs) {
    const slug = idOf(it), was = it.was || {}, more = box('doc', it.project).find(x => x.id !== it.id && x.method === 'PUT' && idOf(x) === slug && x.body.body != null);   // more: you typed on while it was on its way
    const set = { ...it.body, ...(more ? more.body : {}) }, mine = set.body == null ? theirs.body : set.body; if (more) C.unqueue(more.id);
    const got = [...(was.sent || [])].reverse().find(x => same(together(was.body, x, theirs.body), theirs.body));   // what had got there after all
    const body = together(got == null ? was.body : got, mine, theirs.body), title = set.title && set.title !== was.title ? set.title : theirs.title;
    if (same(body, theirs.body) && title === theirs.title) return;
    if (body != null) { C.queue(it.path, { title, body, baseVersion: theirs.version }, { method: 'PUT', kind: 'doc', label: title, project: it.project, was: { title: theirs.title, body: theirs.body } }); return; }
    const name = yours(set.title || theirs.title); C.queue('/docs', { title: name, body: mine, kind: theirs.kind, cid: C.newId() }, { kind: 'doc', label: name, project: it.project });
    toast(T('“{title}” was changed while you were away, in the same place. Your version is kept next to it.', { title: theirs.title }));
  }

  // ---------- what the tribe said no to ----------
  C.on('outbox-failed', ({ item: it, error, status, data }) => {
    if (it.kind === 'doc' && it.method === 'PUT' && status === 409 && data && data.doc) return settle(it, data.doc);
    if (it.kind === 'doc' && it.method === 'PUT' && status === 404 && it.body.body) {   // somebody deleted it: what you wrote is still a page
      const title = it.body.title || it.label || 'Untitled'; C.queue('/docs', { title, body: it.body.body, cid: C.newId() }, { kind: 'doc', label: title, project: it.project });
      return toast(T('“{title}” was deleted while you were away. Your version is a page again.', { title }));
    }
    if (it.kind !== 'task' && it.kind !== 'doc') return;
    if (it.method === 'POST') {   // it stays here, with the changes that waited behind it
      const body = { ...it.body };
      for (const x of box(it.kind, it.project)) if (idOf(x) === 'w-' + it.body.cid) { const { baseVersion, force, ...set } = x.body; Object.assign(body, set); C.unqueue(x.id); }
      stays(it.kind, { at: it.at, body });
    } else if (it.kind === 'doc' && it.body.body) {   // your words on a page of the tribe: here they are a page of their own
      const d = copy(it.path, it.project).doc || {}; stays('doc', { at: Date.now(), body: { title: yours(it.body.title || it.label || d.title || 'Untitled'), body: it.body.body, kind: d.kind, cid: C.newId() } });
    }
    if (status !== 404 || it.method !== 'DELETE') toast(T('“{title}” didn’t reach your tribe: {why}', { title: it.label || (it.kind === 'task' ? T('Your change') : T('Your page')), why: error }), 'err');
  });

  // ---------- made on this device without a tribe ----------
  const LKEY = { task: 'tribecode.localTasks', doc: 'tribecode.localDocs' };
  const list = kind => { try { const l = JSON.parse(localStorage.getItem(LKEY[kind]) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
  const store = (kind, l) => { try { if (l.length) localStorage.setItem(LKEY[kind], JSON.stringify(l)); else localStorage.removeItem(LKEY[kind]); } catch {} };
  function stays(kind, it) {
    const l = 'l-' + it.body.cid; store(kind, list(kind).concat({ ...(kind === 'task' ? { ...asTask(it), id: l } : { ...asDoc(it), slug: l }), of: me().id, waiting: undefined })); draw();
  }
  // TribeCode up to 0.55 wrote the tribe's own tasks here too when one was changed with the tribe off: only l-… was made here
  const left = () => { const mine = x => !x.of || x.of === me().id; return C.hasToken() && !demo() ? { task: list('task').filter(t => /^l-/.test(t.id) && mine(t)), doc: list('doc').filter(mine) } : { task: [], doc: [] }; };
  function add() {
    const { task, doc } = left(), more = [];
    for (const t of task) {
      const cid = C.newId(), { title, status, type, assignee, due, body, labels, subtasks, doer } = t; more.push(['/tasks', { title, status, type, assignee: assignee === me().id ? assignee : null, due, body, cid }, 'task']);
      const rest = { ...(labels && labels.length ? { labels } : {}), ...(subtasks && subtasks.length ? { subtasks } : {}), ...(doer ? { doer } : {}) }; if (Object.keys(rest).length) more.push(['/tasks/w-' + cid, rest, 'task', 'PATCH', title]);
    }
    for (const d of doc) more.push(['/docs', { title: d.title, body: d.body || '', kind: d.kind, cid: C.newId() }, 'doc']);
    store('task', list('task').filter(t => /^l-/.test(t.id) && !task.some(x => x.id === t.id))); store('doc', list('doc').filter(d => !doc.some(x => x.slug === d.slug)));
    for (const [path, body, kind, method = 'POST', label = body.title] of more) C.queue(path, body, { method, kind, label });
    draw(); toast(C.connected() ? T('Added to {name}', { name: here() }) : T('They go to your tribe when it’s back'), 'ok');
  }
  const here = () => { try { const P = window.TribeProjects, id = P.current(); return ((P.list() || []).find(p => p.id === id) || {}).name || T('this project'); } catch { return T('this project'); } };
  const HID = 'tribecode.leftHidden', mark = l => l.task.map(t => t.id).concat(l.doc.map(d => d.slug)).join();
  function counted({ task, doc }) {
    const t = N(task.length, '{n} task', '{n} tasks'), d = N(doc.length, '{n} page', '{n} pages');
    return T('Only on this device: {what}', { what: task.length && doc.length ? T('{a} and {b}', { a: t, b: d }) : task.length ? t : d });
  }
  // One slim line at the top of the Work board and of Files. "Not now" keeps them here and stops asking until there are more.
  function bar(host) {
    if (!host) return; let el = host.querySelector(':scope > .aw-left'); const l = left(), n = l.task.length + l.doc.length;
    let hid = ''; try { hid = localStorage.getItem(HID) || ''; } catch {}
    if (!n || hid === mark(l)) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.className = 'aw-left'; el.setAttribute('role', 'status'); host.insertBefore(el, host.firstChild); }
    const h = `<span>${esc(counted(l))}</span><button type="button" class="btn sm primary" data-aw="add">${esc(T('Add to {name}', { name: here() }))}</button><button type="button" class="btn sm ghost" data-aw="hide">${esc(T('Not now'))}</button>`;
    if (el.innerHTML === h) return; el.innerHTML = h;
    el.querySelector('[data-aw="add"]').onclick = add;
    el.querySelector('[data-aw="hide"]').onclick = () => { try { localStorage.setItem(HID, mark(left())); } catch {} draw(); };
  }
  function draw() { const t = document.getElementById('view-tasks'), d = document.getElementById('view-docs'); bar(t); bar(d); }
  C.on('hello', () => setTimeout(draw, 1500));   // once the project's name is known

  window.TribeAway = { on, tasks, docs, doc, over, overTasks, overDocs, waits, watch, takes, wait, words, left, together, bar: draw };
})();
