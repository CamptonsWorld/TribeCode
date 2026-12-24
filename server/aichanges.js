// Changes: what every agent changed, and what is waiting (wave 7 of docs/AI-HELPERS-AND-OVERSIGHT.md).
//
// It adds no new record. It reads what the tribe already keeps and puts it in one list a person can walk through:
//   went in    a version in a project's history whose author is an agent (server/versions.js; the Tribe-By key that
//              server/living.js writes on every save names the agent)
//   waiting    an agent's line that asks to be added (server/living.js waiting, agent: true)
//   sent back  the same line after a lead asked for changes
//   undone     a version that went in and was taken back later (versions.js undo; the history says so)
//   clash      the same line when it could not be added by itself and needs a person
// Each row says which agent, whose it is, which project, when, and how many files. The app opens the real differences
// in the Versions sheet (app/ui/versions.js), where Restore and Approve already live.
// A person sees only projects they can see. "New since you last looked" is kept per person.
//
//   GET  /api/ai-changes[?agent=<id>&project=<id>]  -> { agents, projects, changes, seen, fresh }
//   POST /api/ai-changes/seen                       -> { seen }   everything up to now has been looked at
'use strict';

const AI_MAIL = /-ai@users\.noreply\.tribecode$/i;
const WEEK = 7 * 86_400_000;

module.exports = function aiChanges({ P, versions, living, store, getMembers = () => [], presenceFor = () => [], nameOf = x => x, now = () => Date.now() }) {
  const FILE = '.tribe/ai-changes-seen.json';
  const seenAll = () => store.readJSON(FILE, {}) || {};
  const person = me => !!me && me.role !== 'agent';

  async function collect(me, { agent = '', project = '' } = {}) {
    const all = getMembers().filter(m => m && m.role === 'agent' && m.owner);
    const live = new Map(presenceFor(me).filter(m => m.role === 'agent').map(m => [m.id, m]));
    const byKey = new Map(all.map(a => [living.keyOf(a), a]));
    const changes = [], projects = [];
    for (const p of P.all()) {
      if (!P.canSee(me, p.id) || p.trashed) continue;
      if (project && p.id !== project) continue;
      let had = false;
      const row = o => { had = true; changes.push({ project: p.id, projectName: p.name || 'Project', ...o }); };
      let line = {}; try { line = (await living.state(p.id, me)) || {}; } catch {}
      const can = { main: person(me) && !['spectator', 'guest'].includes(me.role) && !!(line.can && line.can.main), decide: person(me) && !!(line.can && line.can.decide) };
      let list = []; try { list = (await versions.list(p.id)).list || []; } catch { list = []; }
      for (const v of list) {
        if (v.merge) continue;
        const ag = byKey.get(v.by) || null;
        if (!ag && !AI_MAIL.test(v.email || '')) continue;   // a person's save
        row({ id: `v:${p.id}:${v.sha}`, kind: 'version', state: v.undone ? 'undone' : 'in', agent: ag ? ag.id : '', agentName: ag ? ag.name : String(v.author || 'An agent').replace(/\s*\(.*$/, ''), ownerName: ag ? nameOf(ag.owner) : '', at: v.at, title: String(v.message || '').slice(0, 160), files: v.files || 0, sha: v.sha, canUndo: (can.main || can.decide) && !v.undone && !v.first });
      }
      for (const w of line.waiting || []) {
        if (!w.agent || w.status === 'draft') continue;
        const ag = all.find(a => a.id === w.by) || null;
        row({ id: `w:${p.id}:${w.key}`, kind: 'waiting', state: w.status === 'changes' ? 'back' : w.status === 'conflict' ? 'clash' : 'waiting', agent: w.by, agentName: ag ? ag.name : w.byName, ownerName: ag ? nameOf(ag.owner) : '', at: w.last || w.at,
          title: w.message || w.said ? String(w.message || w.said).slice(0, 160) : `Asks to add ${w.files} change${w.files === 1 ? '' : 's'}`, ...(w.message || w.said ? {} : { bare: true }), files: w.files, add: w.add, del: w.del, key: w.key, names: (w.names || []).slice(0, 6), note: w.note || '', waitingOn: w.waitingOn || [], canDecide: can.decide });
      }
      if (had) projects.push({ id: p.id, name: p.name || 'Project' });
    }
    const ms = x => Date.parse(x) || 0;   // a version's time carries its own time zone, a waiting line's is UTC
    changes.sort((a, b) => ms(b.at) - ms(a.at));
    const t = now(), wk = c => t - Date.parse(c.at) < WEEK;
    const count = id => { const mine = changes.filter(c => c.agent === id); return { in: mine.filter(c => c.state === 'in' && wk(c)).length, waiting: mine.filter(c => c.state === 'waiting' || c.state === 'clash').length, back: mine.filter(c => c.state === 'back').length, files: mine.filter(wk).reduce((n, c) => n + (c.files || 0), 0) }; };
    const agents = all.filter(a => !a.removed || changes.some(c => c.agent === a.id)).filter(a => live.has(a.id) || changes.some(c => c.agent === a.id))
      .map(a => { const l = live.get(a.id) || {}; return { id: a.id, name: a.name, color: a.color || '#38C6B1', owner: a.owner, ownerName: nameOf(a.owner), mine: a.owner === me.id, online: !!l.online, paused: !!a.paused, removed: !!a.removed, made: !!a.pet, counts: count(a.id) }; })
      .sort((a, b) => Number(b.mine) - Number(a.mine) || (b.counts.waiting - a.counts.waiting) || a.name.localeCompare(b.name));
    const seen = person(me) ? seenAll()[me.id] || '' : '';
    const shown = (agent ? changes.filter(c => c.agent === agent) : changes).slice(0, 200);
    return { agents, projects, changes: shown, seen, fresh: seen ? changes.filter(c => ms(c.at) > ms(seen)).length : 0, total: changes.length };
  }

  function markSeen(me) {
    if (!person(me)) return '';
    const s = seenAll(); s[me.id] = new Date(now()).toISOString(); store.writeJSON(FILE, s);
    return s[me.id];
  }

  async function route(req, res, { m, b, me, send, fail }) {
    if (!me) return fail(res, 401, 'not a member of this tribe');
    try {
      if (!b && m === 'GET') { const q = new URL(req.url, 'http://x').searchParams; return send(res, 200, await collect(me, { agent: String(q.get('agent') || '').slice(0, 80), project: String(q.get('project') || '').slice(0, 80) })); }
      if (b === 'seen' && m === 'POST') return send(res, 200, { seen: markSeen(me) });
      return fail(res, 404, 'not found');
    } catch (e) { return fail(res, e.status || 500, e.message); }
  }

  return { route, collect, markSeen };
};
