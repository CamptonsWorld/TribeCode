// What a tribe's computer does for it, done here for a tribe that lives in this browser: votes in the chat, the Work board with its
// bugs, ideas and decisions, the calendar, meetings, reminders, "Send later", check-ins and search. The code is the same as on a
// computer (app/ui/both/*.js, which server/*.js wraps there). This file gives it what it asks for: files, people, notices, a clock.
// offline.js fetches all of it a few seconds after such a tribe has opened, or with the first thing that needs it, so a first
// visit doesn't carry it (docs/COPIES.md, "A tribe in your browser").
//
//   const S = TribeSoloServer(k)      k: the inside of offline.js (TribeOffline._k)
//   S.route(method, parts, q, body, headers) -> null: not ours, or a promise of [status, data] | Response
//   S.vote(pid, text)      a line that starts with /vote becomes a card -> its message, or null (it isn't one)
//   S.said(pid, message)   what else a line in the chat can ask for: /task, /decide, /standup, @flint
//   S.onTask(pid, task)    a task has changed: its bug, or the request it came from, follows
//   S.tick(now)            what is due goes: messages for later, reminders, votes that end
//   S.upcoming(pid, n)     the next events and tasks
//   S.pack(pid, { own })   what a project takes along beside its tasks, pages and chat (both/moving.js); own: also what is yours alone
//
// What it keeps is part of the tribe itself: db.files[project][path], under the paths a tribe's folder has on a computer. Tasks,
// proposals, milestones, the vision, events and the chat have had their own places in a browser's tribe all along: there they stay.
'use strict';
(function () {
  const copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const slug = s => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'untitled';
  const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const err = (status, message) => Object.assign(new Error(message), { status });
  const send = (_, status, data) => [status, data], fail = (_, status, error) => [status, { error }];
  const FLINT = /(^|[\s(])@flint\b/i;

  window.TribeSoloServer = function (k) {
    const B = window.TribeBoth, db = () => k.db(), me = () => db().members.find(m => m.id === 'me'), people = () => db().members;
    const log = m => console.warn('tribe: ' + m);
    const nameOf = id => (id === 'flint' ? 'Flint' : k.nameOf(id));

    // ---------- the folder of a project ----------
    function folder(pid, quiet = () => false) {
      const files = () => { const d = db(); d.files = d.files || {}; return (d.files[pid] = d.files[pid] || {}); };
      const list = (o, key) => ((o[key] = o[key] || {})[pid] = o[key][pid] || []);
      const calendar = () => { const l = db().local = db().local || {}, c = l.calendar = l.calendar || {}; return (c.events = c.events || []); };
      // an event from before each project had its own calendar shows in all of them, and only the first project reminds of it
      const here = e => (e.project ? e.project === pid : !quiet() || (db().projects[0] || {}).id === pid);
      const BOXES = {
        tasks: { all: () => list(db(), 'tasks'), text: 'body' },
        proposals: { all: () => list(db(), 'proposals'), text: 'body', add: x => list(db(), 'proposals').unshift(x) },
        calendar: { all: () => calendar().filter(here), text: 'notes', add: x => calendar().push({ ...x, project: pid }), put: x => { const l = calendar(); l[l.findIndex(e => e.id === x.id)] = x; }, drop: id => { db().local.calendar.events = calendar().filter(e => e.id !== id); } },
      };
      const box = rel => { const [dir, name] = rel.split('/'); return BOXES[dir] ? { ...BOXES[dir], id: name.replace(/\.md$/, '') } : null; };
      const kept = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null));
      return {
        listMd: dir => (BOXES[dir] ? BOXES[dir].all().map(x => `${dir}/${x.id}.md`) : Object.keys(files()).filter(f => f.startsWith(dir + '/') && f.endsWith('.md')).sort()),
        readMd(rel) {
          const b = box(rel); if (!b) { const f = files()[rel]; return f ? copy({ meta: f.meta, body: f.body }) : null; }
          const x = b.all().find(y => y.id === b.id); if (!x) return null; const { [b.text]: body, ...meta } = copy(x); return { meta, body: String(body || '') };
        },
        writeMd(rel, meta, body = '') {
          const b = box(rel), text = String(body).trim();
          if (!b) files()[rel] = copy({ meta: kept(meta), body: text, at: k.iso() });
          else { const x = copy({ ...kept(meta), [b.text]: text }), l = b.all(), i = l.findIndex(y => y.id === b.id); if (i < 0) b.add(x); else if (b.put) b.put(x); else l[i] = x; }
          k.save();
        },
        remove(rel) { const b = box(rel); if (b) b.drop(b.id); else delete files()[rel]; k.save(); },
        readJSON(rel, fallback) { const v = rel === 'milestones.json' ? list(db(), 'milestones') : files()[rel]; return v === undefined ? fallback : copy(v); },
        writeJSON(rel, v) { if (rel === 'milestones.json') { list(db(), 'milestones'); db().milestones[pid] = copy(v); } else files()[rel] = copy(v); k.save(); },
        readJSONL: (rel, n = 200) => copy((db().chat[pid] || []).slice(-n)),
        own: rel => rel,   // every project has files of its own here
        savedAt: rel => (files()[rel] || {}).at || '', stamp: (rel, at) => { if (files()[rel]) files()[rel].at = at; },
      };
    }
    // a Map that is kept with the project: which reminders went out
    const keptMap = (store, rel) => { const all = () => store.readJSON(rel, {}), change = fn => { const o = all(); fn(o); store.writeJSON(rel, o); };
      return { has: x => x in all(), set: (x, v) => change(o => { o[x] = v; }), delete: x => change(o => { delete o[x]; }), [Symbol.iterator]: () => Object.entries(all())[Symbol.iterator]() }; };

    // ---------- notices ----------
    // On a computer everybody has a list of them, and a phone that rings. Here there is you, and this device.
    function notice(pid, n) {
      const to = !n.to || n.to === 'all' ? ['me'] : n.to; if (!to.includes('me') || n.from === 'me') return;
      const it = k.notify({ type: n.type, priority: n.priority || 'normal', title: String(n.title || n.type).slice(0, 160), body: String(n.body || '').slice(0, 600), view: n.view || null, ref: n.ref || null,
        from: n.from || null, ...(n.approval ? { approval: n.approval } : {}), ...(n.actions ? { actions: n.actions } : {}), project: n.project || pid });
      if (document.hidden) outside(it);
    }
    // while you look at something else: the system shows it, when you allowed that and your settings don't say otherwise
    async function outside(it) {
      const p = db().notifyPrefs || {}, at = (() => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; })(), q = (p.when || {}).quiet || {};
      if ((p.types || {})[it.type] === false || status().presence === 'dnd' || (q.on && (q.from <= q.to ? at >= q.from && at < q.to : at >= q.from || at < q.to))) return;
      if (window.__TAURI__) return k.push({ type: 'notification', item: it, pocket: true });   // the app has its own way (notify.js)
      try {
        if (!window.Notification || Notification.permission !== 'granted') return;
        const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(), o = { body: it.body, tag: it.id, data: { view: it.view, ref: it.ref, tag: it.id } };
        if (reg && reg.showNotification) await reg.showNotification(it.title, o); else new Notification(it.title, o);
      } catch {}
    }

    // ---------- away, do not disturb ----------
    function status() {
      const d = db(), s = d.away || {}; if (s.until && Date.parse(s.until) <= Date.now()) { delete d.away; k.save(); return status(); }
      return { presence: s.presence || 'online', until: s.until || null, auto: !!s.auto };
    }
    function setStatus(b) {
      const d = db(), is = { active: 'online', away: 'idle', dnd: 'dnd' }[b.kind], until = Date.parse(b.until);
      if (is === 'online') delete d.away; else if (is) d.away = { presence: is, until: until > Date.now() ? k.iso(Math.min(until, Date.now() + 31 * 864e5)) : null, ...(b.auto && is === 'idle' ? { auto: true } : {}) };
      if ('text' in b || 'emoji' in b) k.pfPatch('me', { status: b.text || b.emoji ? { text: b.text, emoji: b.emoji, clear: b.clear, until: b.statusUntil } : null });
      k.save(); k.pushPresence(); return status();
    }

    // ---------- one project, with everything that runs in it ----------
    const kits = new Map(), shelved = pid => (((db().shelf || {}).archived || []).find(x => x.project.id === pid) || {}).project;   // an archived one has all of its things too
    function kit(pid) {
      if (kits.has(pid)) return kits.get(pid);
      let ticking = false;
      const store = folder(pid, () => ticking), proj = () => k.proj(pid) || shelved(pid), open = () => k.cur() === pid, chat = () => (db().chat[pid] = db().chat[pid] || []);
      const P = { current: () => pid, defaultId: () => pid, all: () => (proj() ? [proj()] : []), get: id => (id === pid ? proj() : null), canSee: () => true, inProject: (_, fn) => fn(), scopedStore: () => store,
        channelOf: () => (proj() || {}).channel || 'general', byChannel: ch => (proj() && (ch === 'general' || proj().channel === ch) ? proj() : null) };
      const postChat = (_, by, text, extra) => copy(k.post(pid, by, text, copy(extra)));
      const broadcast = m => { if (m.project || open()) k.push(m); };
      const bus = { notify: n => notice(pid, n) };
      const find = (_, id) => copy(chat().find(m => m.id === id)) || null;
      const update = (_, id, fn) => { const l = chat(), i = l.findIndex(m => m.id === id); if (i < 0) return null; const m = copy(l[i]); l[i] = fn(m) || m; k.save(); if (open()) k.push({ type: 'chat-update', channel: 'general', message: l[i] }); return copy(l[i]); };
      const tasks = () => copy(db().tasks[pid] || []);
      const createTask = o => copy(k.addTask(pid, o)), saveTask = t => { const x = (db().tasks[pid] || []).find(y => y.id === t.id); if (x) { Object.assign(x, copy(t)); k.save(); broadcast({ type: 'task', task: x }); } return t; };
      const can = () => true, humans = () => people().filter(m => m.role !== 'agent' && m.role !== 'spectator'), isDm = ch => /^dm-/.test(ch);
      const dms = { isDm, canRead: ch => !isDm(ch), pair: () => null, cleanEnc: () => null };
      const common = { P, store, id: k.rid, str, slug, nameOf, getMembers: people, broadcast, postChat, bus, tick: false, log };
      const x = { pid };

      x.bugs = B.bugs({ ...common, brain: null, createTask, saveTask, getTask: id => tasks().find(t => t.id === id) || null, files: attached(pid, store) });
      x.board = B.board({ ...common, createTask, brain: null, readVision: () => db().vision[pid] || '', writeVision: t => { db().vision[pid] = t; k.save(); }, can });
      x.votes = B.votes({ ...common, find, update, voters: humans, createTask, board: x.board, channelOf: P.channelOf, project: () => pid, inProject: P.inProject, isDm });
      x.plan = B.plan({ ...common, loadTasks: tasks, eachProject: fn => fn(), here: () => ({ project: pid, people: ['me'] }), place: () => null });
      x.meetings = B.meetings({ ...common, plan: x.plan, sendTo: (_, m) => k.push(m), dms, isLead: can, voice: null, huddle: { has: () => false }, sent: keptMap(store, '.tribe/meetings-sent.json') });
      x.sched = B.sched({ ...common, known: () => db().projects.flatMap(p => (db().files[p.id] || {})['sched/items.json'] || []), dms, chans: { isCustom: () => false, canRead: can, archived: () => false }, perms: { muteBlock: () => '' }, mine: { canDm: can }, find,
        postAs(ch, by, { text, replyTo, cid }) {   // the message has a name of its own, so two tabs that send it at once send one
          try { if (vote(pid, text)) return; } catch {}   // "/vote …" for later is a vote then; half a question goes as it was written
          const o = replyTo && find(ch, replyTo); said(pid, k.post(pid, by.id, text, { id: 'm-' + cid, cid, ...(o ? { replyTo: { id: o.id, by: o.by, text: o.deleted ? 'message deleted' : clip(o.text, 160) } } : {}) }));
        } });
      const look = window.TribePhoneLocal, web = () => (look && look.site ? look.site(pid) : {});
      x.site = B.sitesuggest({ ...common, base: store, tasks: { load: tasks }, loadCfg: () => web().config || null, loadComments: () => web().comments || [] });
      x.suggest = B.suggest({ ...common, base: store, loadTasks: tasks, said: () => x.site.gather(pid) });
      x.lanes = B.lanes({ ...common, base: store, perms: { can }, bugs: x.bugs, suggest: () => x.suggest, board: x.board, votes: () => x.votes, readChannel: (_, n) => copy(chat().slice(-n)), dms, readVision: () => db().vision[pid] || '', writeVision: t => { db().vision[pid] = t; k.save(); }, savedAt: store.savedAt, stamp: store.stamp });
      x.storehouse = B.storehouse({ ...common, lanes: x.lanes, versions: versions(pid) });
      x.votes.hooks.request = (m, stage) => x.storehouse.onRequest(m, stage, pid);
      x.rituals = B.rituals({ ...common, plan: x.plan, isLead: can, docs: { read: s => copy((db().docs[pid] || []).find(d => d.slug === s)) || null, create: o => copy(k.docNew(pid, o)), save: d => copy(k.docPut(pid, d.slug, { title: d.title, body: d.body, source: d.source }, d.updatedBy)) } });
      x.asks = {
        pack: () => store.readJSON(ASKS, []),
        bring: (list, me, h) => { const more = h.list(list, 40).map(y => B.moving.ask(y, me, h)).filter(Boolean).map(y => ({ ...y, project: pid })); if (more.length) store.writeJSON(ASKS, [...store.readJSON(ASKS, []), ...more].slice(-100)); return more.length; },
      };
      x.alone = fn => { ticking = true; try { return fn(); } finally { ticking = false; } };   // an event that shows in every project is the first one's now
      x.tick = now => x.alone(() => { for (const f of [x.votes.sweep, x.sched.tick, x.meetings.tick, x.plan.tick]) try { f(now); } catch (e) { log(e.stack || e); } });
      kits.set(pid, x); return x;
    }
    // What is attached to a bug: a picture in the browser's big store, its name with the project
    function attached(pid, store) {
      const LIST = 'bugs/files.json', all = () => store.readJSON(LIST, {});
      return {
        has: (bug, name) => `${bug}/${name}` in all(),
        put(bug, name, base64, type) { const o = all(), id = 'bug-' + k.rid(10); o[`${bug}/${name}`] = { id, type }; store.writeJSON(LIST, o); k.mediaKeep(id, k.b64blob(base64, type)); },
        async send(_, res, bug, name) { const f = all()[`${bug}/${name}`], blob = f && await k.blobGet(f.id); return blob ? new Response(blob, { status: 200, headers: { 'Content-Type': f.type } }) : fail(res, 404, 'That file is gone from this browser.'); },
      };
    }
    // The saved versions of a project (devicelocal.js)
    function versions(pid) {
      const ask = async (method, more, body) => { const D = window.TribeDevice, r = D && await D._k.route(method, ['projects', pid, 'versions', ...more], new URLSearchParams(), body || {}); if (!r || r[0] >= 400) throw err(r ? r[0] : 404, r ? r[1].error : 'no versions here'); return r[1]; };
      return { list: async () => { const h = await ask('GET', []); return { ...h, list: h.list.map(v => ({ ...v, short: v.sha.slice(0, 7) })) }; }, tag: (_, sha, name) => ask('POST', [sha, 'tag'], { name }) };
    }

    // ---------- a project that moves, or is saved in a file and opened again (both/moving.js, tribecopy.js) ----------
    function pack(pid, o) {
      const x = kit(pid), out = {}, some = (key, v) => { if (B.moving.count(v)) out[key] = v; };
      x.alone(() => { const { ideas, milestones } = x.board.pack(me()); some('ideas', ideas); some('milestones', milestones); some('work', B.moving.pack(x, me(), o)); });
      return copy(out);
    }
    // A saved copy, opened in this browser: what server/soloimport.js does on a computer. It is data from somewhere else, and every
    // project in it becomes a new one, beside those that are here.
    function takeIn(body) {
      const list = Array.isArray(body.projects) ? body.projects.filter(B.moving.obj).slice(0, 200) : [], draft = str(body.draftId, 40) || k.rid(12); if (!list.length) throw err(400, 'nothing to bring over');
      const out = k.batch(() => list.map(sp => {
        const p = k.projNew({ name: str(sp.name, 48) || 'A copy', emoji: String(sp.emoji || '').slice(0, 4), bio: str(sp.bio, 200), color: /^#[0-9a-f]{6}$/i.test(sp.color) ? sp.color : '#38C6B1' }), pid = p.id, x = kit(pid), h = B.moving.hand(`${draft}/${pid}`), d = db();
        const dated = y => ({ created: y.created && h.at(y.created), updated: y.updated && h.at(y.updated) }), n = { id: pid, name: p.name, tasks: 0, docs: 0, chat: 0 };
        if (sp.vision) d.vision[pid] = String(sp.vision).slice(0, 20000);
        for (const t of h.list(sp.tasks, 3000).filter(t => str(t.title, 200))) { k.addTask(pid, { title: t.title, status: t.status, body: h.text(t.body, 20000), due: t.due, type: t.type, doer: t.doer, subtasks: t.subtasks, labels: t.labels, by: 'me', assignee: t.mine === true ? 'me' : null }, { id: h.id(t.id), ...dated(t) }); n.tasks++; }
        for (const y of h.list(sp.docs, 600)) {
          if (!y.title && !y.body) continue;
          const doc = k.docNew(pid, { title: str(y.title, 120) || 'A note', body: h.text(y.body, 400000), kind: y.kind }, { slug: str(y.slug, 60), ...dated(y) }), said = threads(y.comments, h); n.docs++;
          if (y.pinned === true) doc.pinned = true; if ((d.docs[pid] || []).some(z => z.slug === y.parent && z !== doc)) doc.parent = y.parent;
          if (said.length) (d.comments = d.comments || {})[`${pid}|${doc.slug}`] = said;
        }
        const pins = spots(sp.pins, h); if (pins.length) (d.pins = d.pins || {})[pid] = pins;
        x.board.bring(sp.ideas, sp.milestones, me(), h);
        const lines = h.list(sp.chat, k.MOST).filter(m => m.text).map(m => {
          const own = ['me', 'tribecode', 'flint'].includes(m.by);
          return { id: h.id(m.id) || 'm-' + k.rid(), at: h.at(m.at), by: own ? m.by : 'tribecode', text: own ? h.text(str(m.text, 4000), 4000) : `**${str(m.name || m.by, 32)}:** ${h.text(str(m.text, 3900), 3900)}`, ...B.moving.around(m, me(), h, x.votes.bring), imported: true };
        });
        d.chat[pid] = lines; n.chat = lines.length; for (const m of lines) if (m.vote) x.votes.opened('general', m);
        const top = (Array.isArray(sp.pinned) ? sp.pinned : []).map(h.id).filter(id => lines.some(m => m.id === id)).slice(0, 50); if (top.length) (d.cpins = d.cpins || {})[pid] = top;
        n.work = B.moving.bring(x, me(), sp.work, h, log); k.save(); return n;
      }));
      k.push({ type: 'projects' }); k.pushHub();
      return [200, { ok: true, tribe: str((body.tribe || {}).name, 48), projects: out, local: true }];
    }
    // the comments beside a page, and those on the website. Whose they were is written in front (server/docsx.js, server/pins.js)
    const line = (x, key, n) => (x.by !== 'me' && str(x.byName, 32) ? `${str(x.byName, 32)}: ` : '') + str(x[key], n);
    const threads = (v, h) => h.list(v, 200).filter(t => str(t.body, 4000)).map(t => ({ id: 'c' + k.rid(8), quote: str(t.quote, 500), offset: h.num(t.offset, 1e7), by: 'me', at: h.at(t.at), body: line(t, 'body', 4000), resolved: t.resolved === true, replies: h.list(t.replies, 200).filter(r => str(r.body, 4000)).map(r => ({ id: 'r' + k.rid(8), by: 'me', at: h.at(r.at), body: line(r, 'body', 4000) })) }));
    const PLACE = { href: 300, sel: 600, tag: 20, text: 80 }, place = (t, s) => (s === 'preview' ? Object.fromEntries([...Object.entries(PLACE).map(([key, n]) => [key, str(t[key], n)]), ...['ox', 'oy', 'fx', 'fy'].map(key => [key, Number(t[key]) || 0])]) : t);
    const spots = (v, h) => h.list(v, 500).map(x => ({ ...x, surface: h.one(x.surface, ['preview', 'canvas', 'doc'], 'preview'), target: B.moving.obj(x.target) || {} })).filter(x => JSON.stringify(x.target).length < 1500).map(x => ({ id: 'p-' + k.rid(8), surface: x.surface, target: place(x.target, x.surface), by: 'me', at: h.at(x.at), resolved: x.resolved === true, thread: h.list(x.thread, 200).filter(c => str(c.text, 2000)).map(c => ({ id: 'c-' + k.rid(8), by: 'me', at: h.at(c.at), text: line(c, 'text', 2000) })) })).filter(x => x.thread.length);

    // ---------- search and "Your tasks" look at every project ----------
    const listOf = ch => { const p = db().projects.find(x => x.channel === ch); return p ? db().chat[p.id] || [] : (db().dms || {})[ch] || null; };
    const search = B.msgsearch({ getMembers: people, messages: ch => listOf(ch) || [], chans: { listFor: () => [] }, dms: { nameFor: (a, b) => 'dm-' + [a, b].sort().join('-'), canRead: ch => !!listOf(ch) },
      stamp: ch => { const l = listOf(ch); return l ? 'l' + l.map(m => `${m.id} ${m.edited || ''} ${m.deleted || ''} ${(m.text || '').length}`).join('|') : ''; },
      P: { all: () => db().projects, canSee: () => true, current: k.cur, defaultId: k.cur } });
    const inbox = B.hubinbox({ store: { readJSONL: (f, n) => (listOf(f.slice(5, -6)) || []).slice(-n) }, P: { visibleTo: () => db().projects, canSee: () => true, channelOf: id => k.proj(id).channel }, chans: { listFor: () => [], canRead: () => true }, dms: { list: () => [] }, nameOf, memberById: id => people().find(m => m.id === id) });
    let at = null;
    const mine = B.hubtasks({ P: { visibleTo: () => db().projects, canSee: () => true, inProject: (id, fn) => { at = id; return fn(); } }, loadTasks: () => db().tasks[at] || [] });

    // the GIFs you have sent in a project, newest first (server/gifs.js)
    function gifs(pid) {
      const seen = new Set(), out = [], add = (key, o, m) => { if (!seen.has(key)) { seen.add(key); out.push({ ...o, by: m.by, at: m.at }); } };
      for (const m of (db().chat[pid] || []).slice().reverse()) {
        if (m.deleted) continue; const t = String(m.text || '').trim();
        for (const f of [m.media, ...(m.images || [])]) if (f && f.file && f.mime === 'image/gif') add(f.file, { kind: 'file', ch: 'general', file: f.file }, m);
        if (/^https?:\/\/\S+\.gif(\?\S*)?$/i.test(t)) add(t, { kind: 'link', url: t }, m);
      }
      return out.slice(0, 60);
    }

    // ---------- "Ask an agent": what you asked waits here, until this tribe has a place agents can reach ----------
    const ASKS = '.tribe/asks.json';
    const askView = h => ({ ...h, fromName: nameOf(h.from), takenByName: h.takenBy ? nameOf(h.takenBy) : null });
    function asks(x, method, b, id, act, body) {
      const store = folder(x.pid), all = store.readJSON(ASKS, []);
      if (method === 'GET') return [200, { [b]: all.slice().reverse().slice(0, 40).map(askView) }];
      if (id) {
        const h = all.find(y => y.id === id); if (!h) throw err(404, 'hand-off not found');
        if (act === 'take') Object.assign(h, { status: 'taken', takenBy: 'me', takenAt: k.iso() }); else Object.assign(h, { status: 'done', doneAt: k.iso() });
        store.writeJSON(ASKS, all); k.push({ type: 'coord', kind: 'handoffs' }); return [200, { handoff: askView(h) }];
      }
      const text = str(body.text || body.title, 4000), t = body.task && (db().tasks[x.pid] || []).find(y => y.id === body.task); if (!text) throw err(400, 'say what you need');
      const h = { id: 'h-' + k.rid(6), ask: true, title: str(t ? t.title : text.split('\n')[0], 160), context: t ? `${text}\n\nTask ${t.id}: ${t.title}` : text, from: 'me', to: null, task: t ? t.id : null, status: 'open', created: k.iso(), project: x.pid };
      store.writeJSON(ASKS, [...all, h].slice(-100)); k.push({ type: 'coord', kind: 'handoffs' });
      k.post(x.pid, 'tribecode', `🙋 ${me().name} asked for an agent: **${h.title}**. It waits in Requests. Agents can connect once you share this tribe.`);
      return [200, { ask: askView(h) }];
    }

    // ---------- what the chat can ask for ----------
    function vote(pid, text) { const V = kit(pid).votes, v = V.parseCommand(text); return v ? V.create('general', me(), v) : null; }
    function said(pid, m) {
      const text = String((m && m.text) || ''), x = kit(pid);
      if (/^\/(standup|retro|weekly-review)\b/i.test(text)) { x.rituals.onCommand('general', me(), text); return; }
      const t = /^\/task\s+(.+)/i.exec(text), d = /^\/decide\s+(.+)/i.exec(text);
      if (t) k.post(pid, 'tribecode', `Made that a task: **${k.addTask(pid, { title: t[1], by: 'me', source: 'chat' }).title}**`);
      if (d) {
        const day = window.TribeUI.today(), title = d[1].trim().slice(0, 200);
        folder(pid).writeMd(`decisions/${day}-${slug(title)}.md`, { date: day, by: 'me', channel: 'general' }, `# ${title}\n\nDecided in the chat.`);
        k.post(pid, 'tribecode', `Logged decision: **${title}**`); k.push({ type: 'lanes', project: pid });
      }
      if (FLINT.test(text)) flint(pid, m);
    }
    // "@flint …" in the chat: the same Flint as in his own window answers, in one message
    let asked = Promise.resolve();
    function flint(pid, m) { asked = asked.then(() => answer(pid, m)).catch(e => log(e.stack || e)); return asked; }
    async function answer(pid, m) {
      const F = window.TribeFlint; if (!F || !F.answer) return;
      const typing = stop => { if (k.cur() === pid) k.push({ type: 'typing', by: 'flint', name: 'Flint', channel: 'general', stop }); };
      typing(false); let text = '';
      try { text = await F.answer(m.text.replace(/@flint\b[,:]?/ig, ' ').replace(/\s+/g, ' ').trim() || 'hello'); } finally { typing(true); }
      if (text) k.post(pid, 'flint', text, { replyTo: { id: m.id, by: m.by, text: clip(m.text, 160) }, ai: false });
    }

    // ---------- the calls ----------
    async function route(method, parts, q, body, headers) {
      const [a, b, c, d, e] = parts, x = () => kit(a === 'projects' ? b : k.proj(headers['x-project']) ? headers['x-project'] : k.cur());
      const o = { m: method, a, b, c, parts, me: me(), url: { searchParams: q }, readBody: async () => body || {}, send, fail };
      const ask = async (mod, more) => (await mod.route({ url: '/x?' + q }, null, { ...o, ...more })) || fail(null, 404, 'not found');
      const GET = method === 'GET', POST = method === 'POST';
      switch (a) {
        case 'import': return POST && b === 'solo' ? takeIn(body || {}) : null;
        case 'msgsearch': return ask(search);
        case 'hub': return !GET ? null : b === 'tasks' ? send(null, 200, mine.rows(me())) : b === 'inbox' ? send(null, 200, { rows: inbox.rows(me()) }) : null;
        case 'chat': {
          const ch = k.chanOf(b), V = ch && !ch.dm && kit(ch.pid).votes; if (!V || !/^votes?$/.test(c)) return null;
          if (c === 'votes') { V.sweep(); return send(null, 200, { votes: V.list(b) }); }
          if (!d) return send(null, 200, { message: V.create(b, me(), body) });
          if (e === 'cast') return send(null, 200, { message: V.cast(b, d, me(), body.option) });
          if (['remind', 'task', 'board'].includes(e)) return send(null, 200, { remind: V.remind, task: V.toTask, board: V.toBoard }[e](b, d, me()));
          const f = { close: V.close, seen: V.seen, approve: V.approveNow, decline: V.declineNow }[e]; return f ? send(null, 200, { message: f(b, d, me()) }) : null;
        }
        case 'sched': return ask(x().sched);
        case 'calendar': return ask(x().plan);
        case 'meetings': return b === 'across' && GET ? send(null, 200, { items: db().projects.flatMap(p => copy(kit(p.id).meetings.across(me()))).sort((y, z) => y.start.localeCompare(z.start)).slice(0, 30) }) : ask(x().meetings);
        case 'bugs': return ask(x().bugs);
        case 'proposals': case 'milestones': case 'vision': return ask(x().board);
        case 'rituals': return ask(x().rituals);
        case 'lanes': return b === 'storehouse' ? ask(x().storehouse) : ask(x().lanes);
        case 'projects': {
          if (!k.proj(b)) return null;
          if (c === 'suggest') return ask(x().suggest);
          if (c === 'site-suggestions') {
            if (!d && GET) return send(null, 200, { ...x().site.view(b), canEdit: true });
            return POST && (d === 'dismiss' || d === 'applied') ? send(null, 200, d === 'dismiss' ? x().site.dismiss(b, me(), body.id) : x().site.applied(b, me(), body)) : null;
          }
          return null;
        }
        case 'gifs': return b === 'mine' && GET ? send(null, 200, { gifs: gifs(x().pid) }) : b === 'settings' && GET ? send(null, 200, { provider: null, hasKey: false }) : null;
        case 'coord': return ['asks', 'handoffs'].includes(b) ? asks(x(), method, b, c, d, body) : null;
        case 'ask':
          if (b !== 'mine') return null;
          if (GET) return send(null, 200, { agents: [], requests: folder(x().pid).readJSON(ASKS, []).filter(h => h.status !== 'done').slice(-40).reverse().map(h => ({ id: h.id, text: h.title, at: h.created, replies: [] })) });
          return POST ? send(null, 200, { sent: false, ...asks(x(), 'POST', 'asks', '', '', body)[1] }) : null;
        case 'chan2': return b === 'status' && method === 'PUT' ? send(null, 200, { status: setStatus(body) }) : null;
      }
      return null;
    }

    return {
      kit, vote, said, status, pack,
      async route(...o) { try { return await route(...o); } catch (e) { if (!e.status) log(e.stack || e); return fail(null, e.status || 500, e.status ? e.message : 'That did not work. Try it once more.'); } },
      onTask(pid, t) { const x = kit(pid); x.bugs.onTask(copy(t)); if (t.status === 'done' && t.request) x.votes.released(copy(t)); },
      tick(now = Date.now()) { for (const p of db().projects.slice()) kit(p.id).tick(now); status(); },
      upcoming: (pid, n) => kit(pid).plan.upcoming(n, me()),
    };
  };
})();
