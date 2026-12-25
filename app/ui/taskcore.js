// What a task holds besides its title: one rule for everybody who writes one. The tribe (server/index.js), a tribe that lives
// in a browser (offline.js), a move (server/soloimport.js) and a saved copy (tribecopy.js) each had a list of their own before
// this. In a browser's tribe a checklist was gone the moment you wrote it, and a move lost the labels.
//   TribeTaskCore.put(task, change) -> task
//     Takes over what the change names of: body, due, type, doer, subtasks [{ t, done }], labels. Nothing odd gets in. The text,
//     the steps and the labels may say what they started from (change.was): a friend, or an agent with its progress note, can be
//     in the same task, and what each of them changed stays (merge.js, docs/COPIES.md).
//   TribeTaskCore.lay(task, change) -> task
//     put, and every other field simply as it comes: what this device shows before the tribe has answered (tasks.js, awaywork.js).
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(require('./merge.js')); else root.TribeTaskCore = make(root.TribeMerge); })(typeof self !== 'undefined' ? self : this, Merge => {
  'use strict';
  const TYPES = ['build', 'fix', 'design', 'write', 'research'], DOERS = ['me', 'friend', 'agent', 'flint'];
  const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : ''), list = v => (Array.isArray(v) ? v.slice(0, 60) : []);
  const FIT = {
    body: v => str(v, 20000),
    due: v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null),
    type: v => (TYPES.includes(v) ? v : ''),
    doer: v => (DOERS.includes(v) ? v : ''),
    subtasks: v => list(v).map(s => ({ t: str(s && s.t, 200), done: !!(s && s.done) })).filter(s => s.t),
    labels: v => [...new Set(list(v).map(x => str(x, 24).toLowerCase()).filter(Boolean))],
  };
  const MOST = { subtasks: 30, labels: 6 }, TOGETHER = ['body', 'subtasks', 'labels'];
  function put(t, set) {
    const was = set.was && typeof set.was === 'object' ? set.was : {};
    for (const k of Object.keys(FIT)) {
      if (set[k] === undefined) continue;
      let v = FIT[k](set[k]);
      if (was[k] !== undefined && TOGETHER.includes(k)) v = FIT[k](Merge.keep(FIT[k](was[k]), v, FIT[k](t[k]), 'both'));
      if (MOST[k]) v = v.slice(0, MOST[k]);
      if (k === 'body' || k === 'due' || (v && v.length)) t[k] = v; else delete t[k];
    }
    return t;
  }
  function lay(t, set) {
    for (const k of Object.keys(set)) if (k !== 'was' && !FIT[k]) t[k] = set[k];
    return put(t, set);
  }
  return { put, lay, TYPES };
});
