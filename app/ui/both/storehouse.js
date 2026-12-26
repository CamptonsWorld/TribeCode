// The storehouse (docs/WORK-BOARD-PLAN.md, wave 2): the Work board's last chip. Everything a project has made and
// decided, grouped into iterations, with each released request as a numbered version of the project.
//
// It reads what already exists and copies nothing:
//   versions     released request cards (server/votes.js) in the order they were released: Version 1, Version 2, ...
//                who asked, who approved, who built it, and the saved version of the files it points to
//   decisions    decisions/*.md            tasks   tasks/*.md that are done        bugs   fixed bugs
//   plan         plan changes a lead decided, and milestones (milestones.json)
//   saves        the project's own history (server/versions.js): how many times the files were saved in each stretch
// and keeps two small records next to the Work board's own (.tribe/lanes/<pid>.json):
//   releases     { <card id>: { base, approved, sha, at } }  the saved version when a request was approved and released
//   iterations   [{ id, name, start, end, by, byName, sha, tagged }]  closed stretches; the open one is "now"
// Closing an iteration names the newest saved version in History (versions.tag), so "put the project back to the end of
// Iteration 2" is the restore that History already has. Nothing is restored from here.
//
//   GET    /api/lanes/storehouse                    { project, name, totals, iterations: [{ ..., entries }], history, can }
//   POST   /api/lanes/storehouse/iterations         { name? }  leads: close the open iteration
//   DELETE /api/lanes/storehouse/iterations/last    leads: undo the last close
// Test hook: TRIBE_STORE_SETTLE_MS (how long after a release the saved version is read; saves land a few seconds late).
(function (root, make) { const api = make(); if (typeof module === 'object' && module.exports) module.exports = api; else (root.TribeBoth = root.TribeBoth || {}).storehouse = api; })(typeof self !== 'undefined' ? self : this, function () {
'use strict';

const MAX_ROWS = 80;

function storehouse({ P, lanes, versions, store, nameOf = x => x, broadcast = () => {}, log = () => {}, env = {} }) {
  const SETTLE_MS = Number(env.TRIBE_STORE_SETTLE_MS) || 6000;
  const err = (status, message) => Object.assign(new Error(message), { status });
  const clip = (t, n) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim().slice(0, n);
  const inP = (pid, fn) => (P.inProject ? P.inProject(pid, fn) : fn());
  const pidNow = () => P.current() || P.defaultId();
  const ms = t => { const n = Date.parse(t || ''); return Number.isFinite(n) ? n : 0; };
  const history = async pid => { try { return await versions.list(pid); } catch (e) { log('storehouse history: ' + e.message); return { kind: null, list: [], dirty: 0, tags: [] }; } };
  const headOf = async pid => { const h = await history(pid); return h.list[0] ? h.list[0].sha : null; };

  // ---------- the link from a request to a saved version, written as it happens ----------
  // (server/index.js: chatx.votes.hooks.request). Never throws: a request must go through even if the history can't be read.
  function onRequest(m, stage, pid) {
    if (!m || !m.id || !pid || (stage !== 'approved' && stage !== 'released')) return;
    const write = async () => {
      const sha = await headOf(pid); const s = lanes.load(pid), r = s.releases[m.id] || {};
      if (stage === 'approved') Object.assign(r, { base: sha, approved: new Date().toISOString() });
      else Object.assign(r, { sha, at: r.at || new Date().toISOString() });
      s.releases[m.id] = r;
      const keys = Object.keys(s.releases); if (keys.length > 500) for (const k of keys.slice(0, keys.length - 500)) delete s.releases[k];
      lanes.save(pid, s);
    };
    const run = () => write().catch(e => log('storehouse release: ' + e.message));
    if (stage === 'released') { const t = setTimeout(run, SETTLE_MS); if (t.unref) t.unref(); } else run();
  }

  // ---------- reading ----------
  async function view(me, pid) {
    const p = (P.get && P.get(pid)) || {}, s = lanes.load(pid), L = lanes.lanesOf(pid, me), plan = lanes.planNow(pid), H = await history(pid);
    const entries = [];
    // versions: released requests, numbered in the order they were released
    L.requests.filter(x => x.stage === 'released').sort((a, b) => ms(a.released || a.at) - ms(b.released || b.at)).forEach((x, i) => {
      const rel = s.releases[x.id] || {}, from = ms(rel.approved || x.closed || x.at), to = ms(x.released || x.at) + SETTLE_MS + 2000;
      const saves = H.list.filter(v => ms(v.at) > from && ms(v.at) <= to);
      const sha = rel.sha && rel.sha !== rel.base ? rel.sha : saves[0] ? saves[0].sha : rel.sha || null;
      entries.push({ kind: 'version', id: x.id, n: i + 1, title: x.title, at: x.released || x.at, askedBy: x.byName, approvedBy: x.approvedBy || [], builtBy: x.helper || '', link: x.link,
        saves: saves.length, files: saves.reduce((a, v) => a + (v.files || 0), 0), ...(sha ? { sha, short: sha.slice(0, 7) } : {}), ...(rel.base && rel.base !== sha ? { base: rel.base } : {}) });
    });
    const versionIds = new Set(entries.map(e => e.id));   // the approval of a released request is part of its version entry, not a second row
    for (const x of L.decisions) if (!(x.how === 'vote' && x.link && versionIds.has(x.link.msgId))) entries.push({ kind: 'decision', id: x.id, title: x.title, at: x.at, result: x.result || '', counts: x.counts || '', byName: x.byName || '', how: x.how, ...(x.link ? { link: x.link } : {}) });
    for (const x of L.fixed) entries.push({ kind: 'bug', id: x.id, title: x.title, at: x.at, byName: x.assigneeName || '' });
    for (const x of L.plan.filter(x => x.status && x.status !== 'proposed')) entries.push({ kind: 'plan', id: x.id, title: x.title, at: x.decidedAt || x.at, result: x.status === 'accepted' ? 'Accepted' : 'Declined', byName: x.decidedByName || '' });
    for (const m of plan.milestones) entries.push({ kind: 'milestone', id: m.version, title: `${m.version}: ${m.title}`, at: m.at, result: m.status === 'released' ? 'Released' : 'Planned' });
    try {
      inP(pid, () => { for (const f of store.listMd('tasks')) { const r = store.readMd(f), t = r && r.meta; if (t && t.id && t.status === 'done' && !t.request) entries.push({ kind: 'task', id: t.id, title: clip(t.title, 200), at: t.updated || t.created || '', byName: t.assignee ? nameOf(t.assignee) : '' }); } });
    } catch (e) { log('storehouse tasks: ' + e.message); }

    // iterations: the closed stretches, then the open one
    const closed = s.iterations.slice().sort((a, b) => ms(a.end) - ms(b.end));
    const spans = closed.map((it, i) => ({ id: it.id, name: it.name, start: i ? closed[i - 1].end : p.created || '', end: it.end, open: false, closedByName: it.byName || '', ...(it.sha ? { sha: it.sha, short: it.sha.slice(0, 7) } : {}), named: !!it.tagged }));
    spans.push({ id: 'now', name: `Iteration ${closed.length + 1}`, start: closed.length ? closed[closed.length - 1].end : p.created || '', end: null, open: true });
    const spanOf = at => { const t = ms(at); return spans.find(sp => !sp.end || t <= ms(sp.end)) || spans[spans.length - 1]; };
    for (const sp of spans) Object.assign(sp, { entries: [], counts: { version: 0, decision: 0, task: 0, bug: 0, plan: 0, milestone: 0 }, saves: 0 });
    for (const e of entries) { const sp = spanOf(e.at); sp.entries.push(e); sp.counts[e.kind]++; }
    for (const v of H.list) spanOf(v.at).saves++;
    for (const sp of spans) { sp.entries.sort((a, b) => ms(b.at) - ms(a.at)); sp.more = Math.max(0, sp.entries.length - MAX_ROWS); sp.entries = sp.entries.slice(0, MAX_ROWS); }
    const totals = { version: 0, decision: 0, task: 0, bug: 0, plan: 0, milestone: 0, saves: H.list.length };
    for (const e of entries) totals[e.kind]++;
    return { project: pid, name: p.name || 'This project', totals, iterations: spans.reverse(),
      history: { kind: H.kind, dirty: H.dirty || 0, latest: H.list[0] ? { sha: H.list[0].sha, short: H.list[0].short, at: H.list[0].at, message: H.list[0].message, tags: H.list[0].tags || [] } : null },
      can: { close: lanes.isLead(me, pid), undo: lanes.isLead(me, pid) && closed.length > 0 } };
  }

  // ---------- iterations ----------
  async function close(me, pid, body) {
    if (!lanes.isLead(me, pid)) throw err(403, 'A lead closes an iteration.');
    const s = lanes.load(pid), n = s.iterations.length + 1;
    const name = clip(body && body.name, 60) || `Iteration ${n}`;
    if (s.iterations.some(it => it.name.toLowerCase() === name.toLowerCase())) throw err(409, 'An iteration already has that name. Pick another.');
    const H = await history(pid), head = H.list[0] || null;
    const it = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, end: new Date().toISOString(), by: me.id, byName: nameOf(me.id), ...(head ? { sha: head.sha } : {}) };
    // name that saved version in History, unless a person already named it (their name stays)
    if (head && !(head.tags || []).length) { try { await versions.tag(pid, head.sha, name, me); it.tagged = true; } catch (e) { log('storehouse tag: ' + e.message); } }
    s.iterations = s.iterations.concat(it).slice(-200); lanes.save(pid, s);
    try { broadcast({ type: 'storehouse', project: pid }); } catch {}
    return { ok: true, iteration: it, named: !!it.tagged };
  }
  async function undo(me, pid) {
    if (!lanes.isLead(me, pid)) throw err(403, 'A lead undoes a close.');
    const s = lanes.load(pid); if (!s.iterations.length) throw err(404, 'No iteration has been closed yet.');
    const last = s.iterations.slice().sort((a, b) => ms(a.end) - ms(b.end)).pop();
    if (last.tagged && last.sha) { try { await versions.tag(pid, last.sha, '', me); } catch (e) { log('storehouse untag: ' + e.message); } }
    s.iterations = s.iterations.filter(it => it.id !== last.id); lanes.save(pid, s);
    try { broadcast({ type: 'storehouse', project: pid }); } catch {}
    return { ok: true, undone: last.name };
  }

  async function route(req, res, { m, c, parts = [], me, readBody, send, fail }) {
    if (!me) return fail(res, 401, 'not a member of this tribe');
    const pid = pidNow();
    if (P.get && !P.get(pid)) return fail(res, 404, 'project not found');
    if (P.canSee && me.role !== 'agent' && !P.canSee(me, pid)) return fail(res, 404, 'project not found');
    try {
      if (!c && m === 'GET') return send(res, 200, await view(me, pid));
      if (c === 'iterations' && !parts[3] && m === 'POST') return send(res, 200, await close(me, pid, (await readBody(req)) || {}));
      if (c === 'iterations' && parts[3] === 'last' && m === 'DELETE') return send(res, 200, await undo(me, pid));
      return fail(res, 404, 'not found');
    } catch (e) { if (!e.status) log('storehouse: ' + (e.stack || e.message)); return fail(res, e.status || 500, e.status ? e.message : 'The storehouse could not do that just now.'); }
  }

  return { route, view, close, undo, onRequest };
}
return storehouse;
});
