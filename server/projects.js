// Project rooms: a tribe has projects, and each project is its own room with its own people, chat
// channel, tasks, docs, proposals, calendar, bugs, repo, vision and context.
//
// How scoping works (kept out of the feature modules on purpose):
//  * Every API request, WebSocket message and MCP call runs inside `inProject(pid, fn)` (AsyncLocalStorage).
//  * The store handed to the modules is a project-aware view of the tribe folder:
//      - Markdown records in tasks/, docs/, proposals/, bugs/, calendar/, decisions/ carry a `project`
//        field. Lists and reads only see the current project's records; writes tag new records.
//      - Per-project files (VISION.md, TRIBE_CONTEXT.md, milestones.json, repo/, changes/) live under
//        projects/<id>/ for every project except the first, which keeps the original paths.
//      - chat/general.* means "this project's channel" (the first project's channel is `general`).
//  * Records without a `project` field belong to the first project, so old tribes keep working;
//    migrate() also writes the field into them once (idempotent, nothing is moved or deleted).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { AsyncLocalStorage } = require('node:async_hooks');

const TAGGED = new Set(['tasks', 'docs', 'proposals', 'bugs', 'calendar', 'decisions']);
const PER_PROJECT = /^(VISION\.md|TRIBE_CONTEXT\.md|milestones\.json|repo(\/|$)|changes(\/|$)|\.tribe\/context-state\.json$|\.tribe\/flint-facts\.json$)/;   // feat/ai-guides: project memory is kept with its project, as server/flintfacts.js says (it was one list for the whole tribe, so a person in one project read another's facts)
const ID_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const COLORS = ['#F26B1D', '#38C6B1', '#6C7CFF', '#FFB86B', '#9AE66E', '#E86A92'];
const ROLES = ['host', 'builder', 'spectator'];

module.exports = function projects({ store, tribe, slug, defaultRepo }) {
  const als = new AsyncLocalStorage();
  const FILE = '.tribe/projects.json';
  let list = store.readJSON(FILE, []);
  const save = () => store.writeJSON(FILE, list);

  // ---------- registry ----------
  function ensureFirst() {
    if (list.length) return;
    const name = defaultRepo ? path.basename(defaultRepo) : (tribe.name || 'My Project');
    list.push({ id: slug(name).slice(0, 40) || 'main', name, emoji: '🏕️', color: COLORS[0], channel: 'general', repo: defaultRepo || null, members: {}, created: new Date().toISOString() });
    save();
  }
  ensureFirst();
  // --repo keeps working: it is the first project's repo.
  if (defaultRepo && list[0].repo !== defaultRepo) { list[0].repo = defaultRepo; save(); }

  const all = () => list;
  const get = pid => list.find(p => p.id === pid) || null;
  const defaultId = () => list[0].id;
  const current = () => als.getStore() || null;
  const inProject = (pid, fn) => als.run(pid, fn);
  const channelOf = pid => (get(pid) || list[0]).channel;
  const byChannel = ch => list.find(p => p.channel === ch) || null;
  const pdir = pid => `projects/${pid}`;
  const okId = v => typeof v === 'string' && ID_RE.test(v);

  function uniqueId(name) {
    const base = slug(name).slice(0, 36) || 'project'; let s = base, n = 2;
    while (get(s) || s === 'general') s = `${base}-${n++}`;
    return s;
  }
  function create({ name, emoji, color, repo, workspace, by, role = 'host' }) {
    const nm = String(name || '').trim().slice(0, 48) || 'New project';
    const pid = uniqueId(nm);
    const p = { id: pid, name: nm, emoji: String(emoji || '').slice(0, 4), color: COLORS.includes(color) || /^#[0-9a-fA-F]{6}$/.test(color || '') ? color : COLORS[list.length % COLORS.length],
      channel: `p-${pid}`.slice(0, 32), repo: repo || null, workspace: !!workspace, members: by ? { [by]: role } : {}, created: new Date().toISOString(), by: by || null };
    list.push(p); save();
    fs.mkdirSync(store.p(pdir(pid), '.tribe'), { recursive: true });
    return p;
  }
  function update(pid, patch) {
    const p = get(pid); if (!p) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) p.name = patch.name.trim().slice(0, 48);
    if (typeof patch.emoji === 'string') p.emoji = patch.emoji.slice(0, 4) || p.emoji;
    if (/^#[0-9a-fA-F]{6}$/.test(patch.color || '')) p.color = patch.color;
    if (patch.image === null || patch.image === '') delete p.image;
    else if (typeof patch.image === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(patch.image) && patch.image.length <= 300_000) p.image = patch.image;
    if (typeof patch.bio === 'string') { const b = patch.bio.replace(/\s+/g, ' ').trim().slice(0, 200); if (b) p.bio = b; else delete p.bio; }
    if (patch.repo !== undefined) p.repo = patch.repo;
    if (patch.workspace !== undefined) p.workspace = !!patch.workspace;
    if (patch.folder !== undefined) { if (patch.folder) p.folder = patch.folder; else delete p.folder; }   // feat/folder-sync: a folder on the host is the project's home (server/folderhome.js)
    if (typeof patch.hidden === 'boolean') { if (patch.hidden) p.hidden = true; else delete p.hidden; }
    // docs/TIDY-PROJECTS.md: archive = off every list, everything kept (the same fold as hidden), and who did it when
    if (patch.archived !== undefined) { if (patch.archived) { p.hidden = true; p.archived = { at: new Date().toISOString(), by: patch.archived.by || null }; } else { delete p.hidden; delete p.archived; } }
    if (typeof patch.huddleSummary === 'boolean') { if (patch.huddleSummary) p.huddleSummary = true; else delete p.huddleSummary; }   // server/huddlesum.js
    save(); return p;
  }
  function remove(pid) { if (pid === defaultId()) return; list = list.filter(p => p.id !== pid); save(); }
  // Delete from the app: off the list, and its tribe data (chat, docs, tasks…) moved to .tribe/trash/<id>-<time>. Its
  // line in the list is written beside the data (.project.json) so Recently deleted can restore it (docs/TIDY-PROJECTS.md).
  const trashDir = () => store.p('.tribe', 'trash');
  const TKEY = /^([a-z0-9][a-z0-9-]{0,39})-([a-z0-9]+)$/;
  function trash(pid, by) {
    const p = get(pid); if (pid === defaultId() || !p) return false;
    const key = `${pid}-${Date.now().toString(36)}`, src = store.p(pdir(pid)), dest = path.join(trashDir(), key);
    try {
      fs.mkdirSync(trashDir(), { recursive: true });
      if (fs.existsSync(src)) fs.renameSync(src, dest); else fs.mkdirSync(dest, { recursive: true });
      fs.writeFileSync(path.join(dest, '.project.json'), JSON.stringify({ project: p, deleted: new Date().toISOString(), by: by || null }, null, 1));
    } catch (e) { console.error('trash project:', e.message); }
    remove(pid); made.delete(pid); gone.add(pid); return key;
  }
  // What is in the trash, newest first. A project deleted before .project.json existed is listed by its id.
  function trashed() {
    let names = []; try { names = fs.readdirSync(trashDir(), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name); } catch {}
    return names.map(key => {
      const k = TKEY.exec(key); if (!k) return null;
      let m = null; try { m = JSON.parse(fs.readFileSync(path.join(trashDir(), key, '.project.json'), 'utf8')); } catch {}
      const t = parseInt(k[2], 36), old = (m && m.project) || {};
      return { key, id: k[1], name: old.name || k[1], emoji: old.emoji || '', color: old.color || COLORS[0], at: (m && m.deleted) || (Number.isFinite(t) && t > 1e12 && t < 1e14 ? new Date(t).toISOString() : null), by: (m && m.by) || null };
    }).filter(Boolean).sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
  }
  // Bring one back: its folder returns to projects/<id> and its line returns to the list. It keeps its id, so its
  // tasks and docs (they carry the id) are its own again; if a newer project took the id, it comes back under a new one.
  function restore(key) {
    const k = TKEY.exec(String(key || '')); if (!k) return null;
    const src = path.join(trashDir(), k[0]); if (!fs.existsSync(src)) return null;
    let m = null; try { m = JSON.parse(fs.readFileSync(path.join(src, '.project.json'), 'utf8')); } catch {}
    const old = (m && m.project) || {}, same = !get(k[1]) && k[1] !== 'general', pid = same ? k[1] : uniqueId(old.name || k[1]);
    const dest = store.p(pdir(pid));
    try {
      if (fs.existsSync(dest)) { if (fs.readdirSync(dest).length) return null; fs.rmdirSync(dest); }
      fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.renameSync(src, dest);
      try { fs.unlinkSync(path.join(dest, '.project.json')); } catch {}
    } catch (e) { console.error('restore project:', e.message); return null; }
    const p = { id: pid, name: String(old.name || k[1]).slice(0, 48), emoji: String(old.emoji || '').slice(0, 4), color: /^#[0-9a-fA-F]{6}$/.test(old.color || '') ? old.color : COLORS[list.length % COLORS.length],
      channel: same && old.channel ? old.channel : `p-${pid}`.slice(0, 32), repo: old.repo || null, workspace: !!old.workspace, members: old.members && typeof old.members === 'object' ? old.members : {}, created: old.created || new Date().toISOString(), by: old.by || null };
    for (const f of ['image', 'bio', 'folder', 'huddleSummary']) if (old[f] !== undefined) p[f] = old[f];
    list.push(p); save(); made.delete(pid); regone();
    return p;
  }
  function addMember(pid, mid, role = 'builder') {
    const p = get(pid); if (!p || !mid) return;
    if (p.members[mid] === role) return;
    if (!p.members[mid] || role === 'host') { p.members[mid] = ROLES.includes(role) ? role : 'builder'; save(); }
  }

  // ---------- access ----------
  // Tribe-wide members (no `projects` list) see every project; project-scoped friends see only theirs.
  const scoped = m => !!m && Array.isArray(m.projects);
  const canSee = (m, pid) => !!m && !!get(pid) && (!scoped(m) || m.projects.includes(pid));
  // hidden: a project folded away (e.g. the built-in first project once you work elsewhere); it keeps its data and links
  const visibleTo = m => { const v = list.filter(p => canSee(m, p.id)), shown = v.filter(p => !p.hidden); return shown.length ? shown : v; };
  // Which project a request is about: explicit (header/query/argument) if visible, else a sensible default.
  function pick(m, wanted, fallback) {
    if (wanted && get(wanted)) return canSee(m, wanted) ? wanted : null;   // a project that no longer exists (deleted) falls back below
    if (fallback && canSee(m, fallback)) return fallback;
    const v = visibleTo(m); return v.length ? v[0].id : null;
  }

  // ---------- project-aware store ----------
  const baseReadMd = store.readMd.bind(store);
  const dirOf = rel => String(rel).replace(/\\/g, '/').split('/')[0];
  // A deleted project's tasks and docs still carry its id. They stay its own (and out of every list) while it is in
  // the trash, instead of showing up in the first project (docs/TIDY-PROJECTS.md).
  const gone = new Set();
  function regone() { gone.clear(); try { for (const t of trashed()) if (!get(t.id)) gone.add(t.id); } catch {} }
  regone();
  const projectOfMeta = meta => (meta && okId(meta.project) && (get(meta.project) || gone.has(meta.project)) ? meta.project : defaultId());
  function mapRel(rel, pid) {
    rel = String(rel).replace(/\\/g, '/');
    if (!pid || pid === defaultId()) return rel;
    if (PER_PROJECT.test(rel)) { ensureDir(pid); return `${pdir(pid)}/${rel}`; }
    if (/^chat\/general(\.|$)/.test(rel)) return rel.replace(/^chat\/general/, `chat/${channelOf(pid)}`);
    return rel;
  }
  const made = new Set();
  function ensureDir(pid) { if (made.has(pid)) return; for (const d of ['repo', 'changes', '.tribe']) fs.mkdirSync(store.p(pdir(pid), d), { recursive: true }); made.add(pid); }
  // getPid: () => project id (defaults to the current request's project).
  function scopedStore(getPid = current) {
    const s = Object.create(store);
    s.p = (...parts) => store.p(mapRel(parts.join('/'), getPid()));
    s.listMd = dir => {
      const files = store.listMd.call(s, dir), pid = getPid();
      if (!pid || !TAGGED.has(dirOf(dir))) return files;
      return files.filter(f => projectOfMeta((baseReadMd(f) || {}).meta) === pid);
    };
    s.readMd = rel => {
      const r = store.readMd.call(s, rel), pid = getPid();
      if (r && pid && TAGGED.has(dirOf(rel)) && projectOfMeta(r.meta) !== pid) return null;
      return r;
    };
    s.writeMd = (rel, meta, body) => {
      if (TAGGED.has(dirOf(rel))) {
        const prev = baseReadMd(mapRel(rel, getPid()));
        const proj = (prev && prev.meta.project && get(prev.meta.project) && prev.meta.project) || (okId(meta.project) && get(meta.project) && meta.project) || getPid() || defaultId();
        meta = { ...meta, project: proj };
      }
      return store.writeMd.call(s, rel, meta, body);
    };
    // The records of all projects lie in the same folders. When another project has one of that name already (both decided the
    // same thing on the same day), a new one gets a name beside it.
    const others = rel => { const r = baseReadMd(rel); return !!r && projectOfMeta(r.meta) !== (getPid() || defaultId()); };
    s.own = rel => { let r = rel; for (let n = 2; others(r); n++) r = rel.replace(/\.md$/, `-${n}.md`); return r; };
    s.scoped = true;
    return s;
  }

  // ---------- migration: tag untagged records with the first project (idempotent) ----------
  function migrate() {
    let n = 0;
    for (const dir of TAGGED) for (const f of store.listMd(dir)) {
      const r = baseReadMd(f); if (!r || r.meta.project) continue;
      store.writeMd(f, { ...r.meta, project: defaultId() }, r.body); n++;
    }
    return n;
  }

  const view = (p, extra = {}) => p && ({ id: p.id, name: p.name, emoji: p.emoji || '', image: p.image || null, bio: p.bio || '', color: p.color, channel: p.channel, hasRepo: !!p.repo, workspace: !!p.workspace, hasFolder: !!p.folder, huddleSummary: !!p.huddleSummary,
    members: Object.entries(p.members || {}).map(([id, role]) => ({ id, role })), created: p.created, default: p.id === defaultId(), ...extra });

  const reload = () => { list = store.readJSON(FILE, []); ensureFirst(); regone(); };   // cloud save put the files back
  return { reload, als, all, get, defaultId, current, inProject, channelOf, byChannel, okId, create, update, remove, trash, trashed, restore, addMember, canSee, visibleTo, pick, scoped,
    scopedStore, migrate, view, pdir, TAGGED };
};
