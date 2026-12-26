// Home's "Your tasks" (docs/HOME-AND-FLINT-PANE.md wave 2): the open tasks given to you or taken by you, across every
// project you can see, and how many open tasks nobody has taken yet.
//   GET /api/hub/tasks -> { mine: [{ id, title, status, due, type, project, projectName, created }], open, openIn }
// Read-only, from the same task files the Work board reads (loadTasks inside each project); nothing new is stored.
(function (root, make) { const api = make(); if (typeof module === 'object' && module.exports) module.exports = api; else (root.TribeBoth = root.TribeBoth || {}).hubtasks = api; })(typeof self !== 'undefined' ? self : this, function () {
'use strict';

function hubTasks({ P, loadTasks }) {
  const DONE = new Set(['done', 'archived', 'declined']);
  const rank = t => (t.status === 'doing' || t.status === 'review' ? 0 : 1);
  function rows(me, limit = 20) {
    if (!me || me.role === 'spectator') return { mine: [], open: 0, openIn: null };
    const mine = [], openBy = {};
    for (const p of P.visibleTo(me)) {
      if (!P.canSee(me, p.id)) continue;
      let list = []; try { list = P.inProject(p.id, () => loadTasks()) || []; } catch { list = []; }
      for (const t of list) {
        if (!t || !t.id || DONE.has(t.status) || t.archived || t.deleted) continue;
        if (t.assignee === me.id) mine.push({ id: t.id, title: String(t.title || '').slice(0, 200), status: t.status || 'backlog', due: t.due || null, type: t.type || 'task', project: p.id, projectName: p.name, created: t.created || '' });
        else if (!t.assignee && t.status !== 'doing' && t.status !== 'review') openBy[p.id] = (openBy[p.id] || 0) + 1;
      }
    }
    mine.sort((a, b) => rank(a) - rank(b) || (a.due || '9999').localeCompare(b.due || '9999') || String(a.created).localeCompare(String(b.created)));
    const open = Object.values(openBy).reduce((s, n) => s + n, 0);
    const openIn = Object.entries(openBy).sort((a, b) => b[1] - a[1])[0];   // the project with the most, for "Open the Work board"
    return { mine: mine.slice(0, limit), open, openIn: openIn ? openIn[0] : null };
  }
  return { rows };
}
return hubTasks;
});
