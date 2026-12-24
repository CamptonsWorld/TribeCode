// Phone tribe -> real host (docs/MOBILE.md). A tribe started "on this phone" lives only in that browser
// (app/ui/offline.js, solo mode). When a real host exists, the phone sends everything here in one call and it
// becomes ordinary projects on the host: tasks, docs, the vision and the chat history.
//   POST /api/import/solo   { tribe: { name }, projects: [{ name, emoji, color, bio, vision, tasks: [], docs: [], chat: [] }] }
//                           -> { ok, projects: [{ id, name, tasks, docs, chat }] }      (anyone who may start projects)
// Everything is clipped and re-validated: the phone's copy is data, never trusted shapes.
// feat/setup-local: the same call takes a local draft from the dashboard's instant setup (app/ui/setuplocal.js).
//   draftId   the host remembers each draft it took (solo-imports.json), so sending it again (a retry after a dropped
//             connection) returns the first result instead of a second copy: { ...first, again: true }
//   company   { name, mission, seats: { ceo|cto|growth|ops: 'me' | 'ai' | 'later' } } makes the project a company
//             (server/company.js, the blank template) and gives 'me' seats to the person moving it; the rest stay open
//   docs[].kind 'sheet' | 'deck' keeps a sheet a sheet
//   github    { repo: 'owner/name', branch } a draft linked to GitHub: when the host moves it, the repo is cloned and bound as
//             the project's code repository (connectRepo, like connecting a repo by URL); answer: projects[].repo 'connecting'
//   parts     how many more requests this project comes in, when it is too big for one (a tribe that moves here):
//   POST /api/import/more   { draftId, part, project, tasks: [], docs: [], chat: [] } -> { ok, tasks, docs, chat }   the same person,
//             into a project that draft made. A part that was sent already adds nothing; the chat says "Moved …" after the last.
//   chat[].media, chat[].images   a picture, a voice note or a file in the chat: { file, mime, size, name?, dur? }. The bytes follow
//             under that name, answer: projects[].media says how many are expected (app/ui/moveover.js)
//   POST /api/import/media?draftId=&project=&file=   those bytes, from the same person; sent again they are written again
//   tasks[].mine, docs[].pinned, docs[].comments, pins, ideas, milestones: what else one person alone can have in a project
'use strict';
const fs = require('node:fs');

module.exports = function soloImport({ P, docs, postChat, store, str, saveTask, createTask, rooms, base = null, company = () => null, connectRepo = null, chatx = null, docsx = null, pins = null, board = null }) {
  const SEEN = 'solo-imports.json';
  const seenAll = () => { try { return base ? JSON.parse(fs.readFileSync(base.p(SEEN), 'utf8')) : {}; } catch { return {}; } };
  const remember = (id, out, o = {}) => { if (!base || !id) return; const all = seenAll(); all[id] = { at: new Date().toISOString(), out, ...o }; const keys = Object.keys(all); for (const k of keys.slice(0, Math.max(0, keys.length - 500))) delete all[k]; try { fs.writeFileSync(base.p(SEEN), JSON.stringify(all)); } catch {} };
  const LIM = { projects: 200, tasks: 3000, docs: 600, chat: 1500 };
  const STATUS = ['backlog', 'doing', 'review', 'done'];
  // tasks, docs and chat into the project the caller is in, counted in n
  function fill(p, sp, me, n) {
    for (const t of (Array.isArray(sp.tasks) ? sp.tasks : []).slice(0, LIM.tasks)) {
      const task = createTask({ title: t.title, by: me.id, assignee: t.mine === true ? me.id : null, status: STATUS.includes(t.status) ? t.status : 'backlog', body: t.body, source: 'phone', due: t.due, type: t.type });
      if (Array.isArray(t.subtasks) && t.subtasks.length) { task.subtasks = t.subtasks.slice(0, 30).map(s => ({ t: str(s && s.t, 200), done: !!(s && s.done) })).filter(s => s.t); saveTask(task); }
      n.tasks++;
    }
    for (const d of (Array.isArray(sp.docs) ? sp.docs : []).slice(0, LIM.docs)) {
      if (!d || (!d.title && !d.body)) continue;
      const made = docs.create({ title: str(d.title, 120) || 'A note', body: String(d.body || '').slice(0, 400_000), by: me.id, ...(d.kind === 'sheet' || d.kind === 'deck' ? { kind: d.kind } : {}) }); n.docs++;
      if (docsx && d.pinned === true) docsx.setMeta(made.slug, { pinned: true });
      if (docsx && d.comments) docsx.bring(made.slug, d.comments, me);
    }
    if (pins && sp.pins) pins.bring(p.id, sp.pins, me);
    if (board && (sp.ideas || sp.milestones)) board.bring(sp.ideas, sp.milestones, me);
    const things = list => (chatx ? list.map(chatx.moved).filter(Boolean) : []);
    const chat = (Array.isArray(sp.chat) ? sp.chat : []).slice(-LIM.chat).filter(Boolean).map(m => ({ ...m, has: things(m.images ? (Array.isArray(m.images) ? m.images.slice(0, 10) : []) : [m.media]) })).filter(m => m.text || m.has.length);
    if (chat.length) {
      const channel = P.channelOf(p.id), here = new Set(store.readJSONL(`chat/${channel}.jsonl`, 20).filter(m => m.by === 'tribecode' && !m.imported).map(m => m.text));   // "Camp started the tribe" is said once
      for (const m of chat) {
        n.chat++; if (m.by === 'tribecode' && here.has(m.text)) continue;
        const by = m.by === 'me' ? me.id : 'tribecode';
        const text = m.by === 'me' || m.by === 'tribecode' ? str(m.text, 4000) : `**${str(m.name || m.by, 32)}:** ${str(m.text, 3900)}`;
        store.appendJSONL(`chat/${channel}.jsonl`, { id: 'ph' + Math.random().toString(36).slice(2, 12), at: typeof m.at === 'string' ? m.at.slice(0, 30) : new Date().toISOString(), by, text, ...(m.has.length > 1 ? { images: m.has } : m.has.length ? { media: m.has[0] } : {}), imported: true });
        n.media += m.has.length;
      }
    }
  }
  function said(p, n, me, from) {
    const has = [['task', n.tasks], ['doc', n.docs], ['message', n.chat]].filter(x => x[1]).map(([word, k]) => `${k} ${word}${k === 1 ? '' : 's'}`), last = has.pop();
    postChat('general', 'tribecode', `Moved **${p.name}** over from ${str(me.name, 32)}’s ${from}${last ? `: ${has.length ? has.join(', ') + ' and ' : ''}${last}` : ''}.`);
  }
  function run(body, me) {
    const draftId = /^[A-Za-z0-9_-]{6,40}$/.test(String(body && body.draftId || '')) ? String(body.draftId) : '';
    if (draftId) { const prev = seenAll()[draftId]; if (prev && prev.out) return { ...prev.out, again: true }; }
    const list = Array.isArray(body && body.projects) ? body.projects.slice(0, LIM.projects) : [];
    if (!list.length) { const e = new Error('nothing to bring over'); e.code = 400; throw e; }
    const out = [];
    // fix/p12-copies: the server's own first project, still empty, takes the first moved project, so moving a tribe from
    // a browser to this computer leaves one project, not an empty "My Tribe" beside the real one.
    const first = P.all().find(x => x.id === P.defaultId());
    let empty = !!(first && rooms && rooms.untouched && rooms.untouched(first, { anyMembers: true }));
    for (const sp of list) {
      let p;
      if (empty) {
        empty = false;
        p = P.update(first.id, { name: str(sp.name, 48) || first.name, emoji: str(sp.emoji, 4), color: sp.color });
        if (P.addMember) P.addMember(p.id, me.id, 'host');
      } else p = P.create({ name: str(sp.name, 48) || 'From my phone', emoji: str(sp.emoji, 4), color: sp.color, by: me.id });
      if (sp.bio) P.update(p.id, { bio: str(sp.bio, 200) });
      const n = { id: p.id, name: p.name, tasks: 0, docs: 0, chat: 0, media: 0 };
      P.inProject(p.id, () => {
        if (sp.vision) try { fs.writeFileSync(store.p('VISION.md'), str(sp.vision, 20000) + '\n'); } catch {}
        fill(p, sp, me, n);
        if (!(draftId && sp.parts > 0)) said(p, n, me, draftId ? 'device' : 'phone');
      });
      const co = sp.company && typeof sp.company === 'object' && company();
      if (co) {   // the Company basics from setup: anything left for later stays an open seat
        try {
          co.createFrom(p.id, me, { template: 'blank', name: str(sp.company.name, 60) || p.name, mission: str(sp.company.mission, 400), replace: true });
          const seats = sp.company.seats || {};
          for (const k of ['cto', 'growth', 'ops']) if (seats[k] === 'me') try { co.assign(p.id, me, k, { person: me.id }); } catch {}
          if (seats.ceo === 'later') try { co.assign(p.id, me, 'ceo', { person: null }); } catch {}
          n.company = true;
        } catch (e) { n.company = false; n.companyError = e.message; }
      }
      const gh = sp.github && /^[\w.-]+\/[\w.-]+$/.test(String(sp.github.repo || '')) ? String(sp.github.repo) : '';
      if (gh) {
        n.github = gh;
        const say = t => P.inProject(p.id, () => postChat('general', 'tribecode', t));
        const branch = str(sp.github.branch, 60) || 'tribe/suggestions';
        // polish: the host binds the repo as the project's code repository at once (the same clone as connecting a repo
        // by URL, server/rooms.js); idempotent: a repeat draft returns the first result, and a project with a repo keeps it
        if (connectRepo && me.role === 'host') {
          n.repo = 'connecting';
          connectRepo(p.id, gh).then(r => say(r && r.already ? `Code repository: already connected to https://github.com/${gh}.` : `Connected https://github.com/${gh} as this project's code repository (suggestions stay on the \`${branch}\` branch).`))
            .catch(e => say(`This project is mirrored to GitHub: https://github.com/${gh}. Connecting it as the code repository didn't work (${str(e.message, 160)}); try again under Code repository.`));
        } else say(`This project is mirrored to GitHub: https://github.com/${gh} (suggestions on the \`${branch}\` branch). Ask the host to connect it under Code repository to keep it in sync from here.`);
      }
      out.push(n);
    }
    try { rooms.pushProjects(); } catch {}
    const result = { ok: true, tribe: str(body.tribe && body.tribe.name, 48), projects: out };
    remember(draftId, result, { by: me.id });
    return result;
  }
  function more(body, me) {
    const all = seenAll(), draftId = String((body && body.draftId) || ''), was = Object.hasOwn(all, draftId) ? all[draftId] : null, part = Number(body && body.part) | 0;
    const n = was && was.by === me.id && was.out && was.out.projects.find(x => x.id === body.project), p = n && P.get(n.id);
    if (!p) throw Object.assign(new Error('bring the project itself first'), { code: 404 });
    const got = was.parts || (was.parts = []); if (got.includes(part)) return { ok: true, again: true, tasks: n.tasks, docs: n.docs, chat: n.chat };
    P.inProject(p.id, () => { fill(p, body, me, n); if (body.last === true) said(p, n, me, 'device'); });
    got.push(part); remember(draftId, was.out, { by: was.by, parts: got });
    return { ok: true, tasks: n.tasks, docs: n.docs, chat: n.chat };
  }
  // a picture, voice note or file the chat of a moved project speaks of: from the person who moved it, and only what a message names
  const bytes = (req, max) => new Promise((done, no) => {
    const got = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > max) { no(Object.assign(new Error('files up to 8 MB in chat'), { status: 413 })); req.destroy(); } else got.push(c); });
    req.on('end', () => done(Buffer.concat(got))); req.on('error', no);
  });
  async function media(req, me, q) {
    const all = seenAll(), draftId = q.get('draftId') || '', was = Object.hasOwn(all, draftId) ? all[draftId] : null, file = q.get('file') || '';
    const p = was && was.by === me.id && was.out && was.out.projects.some(x => x.id === q.get('project')) && P.get(q.get('project'));
    if (!p || !chatx || !chatx.moved({ file }) || !P.inProject(p.id, () => chatx.hasMedia(P.channelOf(p.id), file))) throw Object.assign(new Error('no message speaks of that file'), { status: 404 });
    const buf = await bytes(req, chatx.MAX_FILE);
    P.inProject(p.id, () => chatx.bring(file, buf));
    return { ok: true };
  }
  async function route(req, res, { m, b, me, url, readBody, send, fail, isBoss }) {
    if (m !== 'POST') return fail(res, 405, 'POST only');
    if (!isBoss(me)) return fail(res, 403, 'you need permission to start projects in this tribe');
    try { return send(res, 200, b === 'media' ? await media(req, me, url.searchParams) : (b === 'more' ? more : run)(await readBody(req, 8 * 1024 * 1024), me)); }
    catch (e) { return fail(res, e.code || e.status || 500, e.message); }
  }
  return { route, run, more };
};
