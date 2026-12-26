// Take it, the pure part (docs/TAKE-IT.md). One button on every piece of work claims it and says *how* it gets done:
// by hand, by your own AI, with any AI (a copied brief), or by the tribe's AI. Shared by the browser
// (window.TribeTakeItCore, used by app/ui/takeit.js, tasks.js and lanes.js) and the host (server/takeit.js), so the
// brief an AI reads and the line a card shows are the same everywhere. No model: plain rules.
//   HOWS · NUDGE_MS · brief(task, { principles, mode: 'mcp' | 'copy', by }) · how(task, { nameOf, meId }) · stale(task, now)
//   take(task, { how, by, at, agent, handoff, council }) · back(task, { by, byName, at, reason }): what changes in the task when
//   it is taken and handed back, also for a tribe that lives in a browser (app/ui/offline.js)
// A taken task carries took: { how: 'me' | 'ai' | 'copy' | 'tribe', by, at, agent?, handoff?, last?, doneAt? } and
// progress: [{ at, by, text }] (the last 10 notes an AI sent with work_update / work_done).
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.TribeTakeItCore = api; })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const HOWS = ['me', 'ai', 'copy', 'tribe'];
  const NUDGE_MS = 2 * 3600_000;   // an AI-held card with no news for 2 hours asks whether to take it back
  const clip = (t, n) => { const s = String(t == null ? '' : t).replace(/\r/g, '').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };
  const first = n => String(n || '').trim().split(/\s+/)[0] || '';
  // "Camp's Pixel", "Pixel · laptop" -> "Pixel"
  const shortAi = n => String(n || 'your AI').replace(/^.+?['’]s\s+/, '').split(' · ')[0] || 'your AI';

  // What the AI reads: what to do, what "done" means, and how to say so. mode 'mcp' is a connected AI (it has the
  // work_update / work_done tools); 'copy' is any AI in another app (the person presses Done themselves).
  function brief(t, o = {}) {
    t = t || {}; const mode = o.mode === 'mcp' ? 'mcp' : 'copy';
    const subs = Array.isArray(t.subtasks) ? t.subtasks.filter(s => s && s.t) : [];
    const body = clip(t.body, 3000), pr = clip(o.principles, 800);
    const out = [`# ${clip(t.title, 200) || 'A task'}`];
    if (body) out.push('', body);
    if (subs.length) out.push('', '## Steps', ...subs.map(s => `- [${s.done ? 'x' : ' '}] ${clip(s.t, 200)}`));
    if (Array.isArray(t.labels) && t.labels.length) out.push('', `Labels: ${t.labels.join(', ')}`);
    if (pr) out.push('', '## Our principles', pr);
    out.push('', '## When you are done');
    if (mode === 'mcp') out.push(`This is task ${t.id} on the tribe's Work board. Post short progress notes with work_update (id "${t.id}") as you go, so the card shows what is happening. When it is finished, call work_done with a one-line summary. It goes to Review, where a person checks it. If you get stuck, say so with work_update.`);
    else out.push(`Keep it small and in plain words. Reply with "Done" and a one-line summary when it is finished${o.by ? `, so ${first(o.by)} can mark it done on the Work board` : ''}.`);
    return out.join('\n');
  }

  // The line a card shows: who has it, and how. kind: hand | ai | copy | tribe | wait (a tribe AI hasn't picked it up yet)
  function how(t, o = {}) {
    const nameOf = o.nameOf || (x => x), me = o.meId || '';
    const k = t && t.took; if (!k || !HOWS.includes(k.how)) return null;
    const who = k.by === me ? 'You' : first(nameOf(k.by)) || 'Someone';
    if (k.how === 'me') return { kind: 'hand', text: `${who} · by hand` };
    if (k.how === 'copy') return { kind: 'copy', text: `${who} · with an AI` };
    if (k.how === 'ai') { const ai = shortAi(nameOf(k.agent || t.assignee)); return { kind: 'ai', ai, text: `${k.by === me ? 'Your' : `${who}'s`} AI · ${ai}` }; }
    if (!t.assignee) return { kind: 'wait', text: 'Waiting for a tribe AI' };
    return { kind: 'tribe', ai: shortAi(nameOf(t.assignee)), text: `${shortAi(nameOf(t.assignee))} · tribe AI` };
  }

  // An AI has it, it is still being worked on, and nothing has come back for NUDGE_MS.
  function stale(t, now = Date.now()) {
    const k = t && t.took; if (!k || (k.how !== 'ai' && k.how !== 'tribe') || t.status !== 'doing') return false;
    const last = Date.parse(k.last || k.at || '') || 0;
    return !!last && now - last > NUDGE_MS;
  }
  const lastNote = t => (Array.isArray(t && t.progress) && t.progress.length ? t.progress[t.progress.length - 1] : null);

  // Taken: whose it is now, and how it gets done. Asked of the tribe's AI, it is nobody's until one picks it up.
  function take(t, { how: way, by, at, agent = '', handoff = '', council = false }) {
    const was = t.took || null;
    if (way === 'tribe') { t.assignee = null; delete t.accept; t.doer = 'agent'; }
    else {
      t.assignee = agent || by; t.accept = 'accepted'; t.doer = agent ? 'agent' : 'me';
      t.assignedAt = at; if (t.status === 'backlog') t.status = 'doing';
      if (council) t.claimed = { by, at };
    }
    delete t.declined; delete t.assignedBy; delete t.handedBack;
    t.took = { how: way, by, at, ...(agent ? { agent } : {}), ...(handoff ? { handoff } : {}) };
    if (!was || was.how !== way) delete t.progress;
    t.updated = at; t.updatedBy = by;
    return t;
  }
  // Handed back: open for the next one, with who let go of it and why.
  function back(t, { by, byName, at, reason = '' }) {
    t.assignee = null; for (const k of ['accept', 'doer', 'claimed', 'assignedAt', 'assignedBy', 'took']) delete t[k];
    if (t.status !== 'done') t.status = 'backlog';
    t.handedBack = { by, byName, at, ...(reason ? { reason } : {}) };
    t.updated = at; t.updatedBy = by;
    return t;
  }

  return { HOWS, NUDGE_MS, brief, how, stale, lastNote, shortAi, take, back };
});
