// Bug inbox: self-sorting (triage by brain or heuristics), self-healing (duplicates merge,
// bugs resolve when their linked task is done). One Markdown file per bug in bugs/.
// Triage columns: New (new|triaged) → Confirmed → In progress → Fixed (resolved); closed = wontfix|duplicate.
// Each bug can carry repro steps, screenshots/attachments (files, below), an assignee (a person or an
// agent: "Give to agent"), a linked task and branch, and a duplicate-of link.
(function (root, make) { const api = make(); if (typeof module === 'object' && module.exports) module.exports = api; else (root.TribeBoth = root.TribeBoth || {}).bugs = api; })(typeof self !== 'undefined' ? self : this, function () {
'use strict';
const SEVERITIES = ['critical', 'high', 'normal', 'low'];
const AREAS = ['ui', 'sync', 'docs', 'tasks', 'board', 'brain', 'install', 'other'];
const STATUSES = ['new', 'triaged', 'confirmed', 'progress', 'resolved', 'wontfix', 'duplicate'];
const CLOSED = ['resolved', 'wontfix', 'duplicate'];

// files: { has(bug id, name), put(bug id, name, base64, type), send(req, res, bug id, name) } keeps what is attached to a bug
function bugs({ store, id, str, broadcast, postChat, brain, createTask, getTask, saveTask = null, getMembers = () => [], tellAgent = () => {}, can = () => true, seePrivate = () => true, bus, files }) {   // can(me, cap): feat/roles tasks.triage
  const rel = b => `bugs/${b.id}.md`;
  const all = () => store.listMd('bugs').map(f => { const r = store.readMd(f); return r && { ...r.meta, body: r.body }; }).filter(b => b && b.id);
  const load = bid => { const r = store.readMd(`bugs/${bid}.md`); return r && { ...r.meta, body: r.body }; };
  const save = b => { const { body = '', ...meta } = b; store.writeMd(rel(b), meta, body); if (!b.private) broadcast({ type: 'bug', bug: b }); return b; };

  const words = t => new Set(String(t).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length > 2));
  function similar(a, b) {
    const A = words(a), B = words(b); if (!A.size || !B.size) return 0;
    let n = 0; for (const w of A) if (B.has(w)) n++;
    return n / (A.size + B.size - n);
  }

  function heuristic(text) {
    const t = text.toLowerCase();
    const severity = /crash|data loss|lost (my )?work|cannot start|won'?t (open|start)|corrupt/.test(t) ? 'critical'
      : /error|exception|broken|fails?|can'?t|cannot|stuck|freez/.test(t) ? 'high'
      : /typo|color|colour|spacing|align|cosmetic|nit/.test(t) ? 'low' : 'normal';
    const area = /sync|connect|socket|offline|reconnect/.test(t) ? 'sync' : /doc|markdown|editor/.test(t) ? 'docs'
      : /task|board|drag|kanban/.test(t) ? 'tasks' : /proposal|vote|milestone/.test(t) ? 'board' : /brain|ollama|summary|standup/.test(t) ? 'brain'
      : /install|update|exe|launch/.test(t) ? 'install' : /button|layout|theme|ui|screen|modal|click/.test(t) ? 'ui' : 'other';
    return { severity, area };
  }

  async function triage(b) {
    let out = heuristic(`${b.title}\n${b.body}`);
    try {
      const r = brain && await brain.generate(`Bug report:\n${b.title}\n${String(b.body).slice(0, 3000)}\n\nReply with exactly two words: severity (critical, high, normal or low) and area (${AREAS.join(', ')}).`, { maxTokens: 12 });
      if (r) { const [sv, ar] = r.toLowerCase().split(/\W+/).filter(Boolean); if (SEVERITIES.includes(sv)) { out.severity = sv; out.by = 'brain'; } if (AREAS.includes(ar)) { out.area = ar; out.by = 'brain'; } }
    } catch {}
    return out;
  }

  async function report({ title, details = '', repro = '', logs = '', view = '', version = '', auto = false }, me) {
    title = str(title, 160) || 'Untitled bug';
    const now = new Date().toISOString();
    // Self-healing #1: merge duplicates instead of piling up reports.
    const dup = all().find(x => !CLOSED.includes(x.status) && similar(x.title, title) >= 0.6);
    if (dup) {
      dup.count = (dup.count || 1) + 1; dup.lastSeen = now; dup.reporters = [...new Set([...(dup.reporters || []), me.id])];
      if (logs) dup.body += `\n\n### Also seen ${now.slice(0, 16).replace('T', ' ')} by ${me.name}\n\`\`\`\n${str(logs, 4000)}\n\`\`\``;
      if (dup.count >= 3 && SEVERITIES.indexOf(dup.severity) > 1) dup.severity = 'high';
      save(dup);
      return { bug: dup, merged: true };
    }
    const body = [str(details, 8000), view && `**Where:** ${view}`, version && `**Version:** ${version}`, logs && `### Logs\n\`\`\`\n${str(logs, 8000)}\n\`\`\``].filter(Boolean).join('\n\n');
    const b = { id: `b-${Date.now().toString(36)}-${id(3).toLowerCase()}`, title, status: 'new', severity: 'normal', area: 'other', by: me.id, created: now, lastSeen: now, count: 1, reporters: [me.id], auto: !!auto, repro: str(repro, 4000) || undefined, body };
    Object.assign(b, await heuristic(`${title}\n${body}`)); save(b);
    if (!auto) postChat('general', 'tribecode', `🐞 ${me.name} reported a bug: **${title}**`);
    const critical = x => bus.notify({ type: 'bug-critical', priority: 'high', from: auto ? null : me.id, title: `Critical bug: ${x.title}`.slice(0, 160), body: `${x.area} · reported by ${me.name}`, view: 'bugs', ref: x.id });
    if (b.severity === 'critical') critical(b);
    triage(b).then(t => { const fresh = load(b.id); if (fresh && fresh.status === 'new') { const was = fresh.severity; Object.assign(fresh, { severity: t.severity, area: t.area, status: 'triaged', triagedBy: t.by || 'rules' }); save(fresh); if (fresh.severity === 'critical' && was !== 'critical') critical(fresh); } });
    return { bug: b, merged: false };
  }

  // feat/betakit: Send feedback. A private entry (the sender and the owner and admins see it), never merged with
  // another report and never announced in chat. Its picture rides along as a data URL; the same cid twice is one report.
  function feedback({ text, log = '', view = '', version = '', cid = '', shot = '' }, me) {
    if (cid) { const was = all().find(x => x.kind === 'feedback' && x.cid === cid && x.by === me.id); if (was) return { bug: was, again: true }; }
    const now = new Date().toISOString(), first = String(text).split('\n')[0];
    const body = [str(text, 4000), view && `**Where:** ${view}`, version && `**Version:** ${version}`, log && `### Short log\n\`\`\`\n${str(log, 8000)}\n\`\`\``].filter(Boolean).join('\n\n');
    let b = { id: `b-${Date.now().toString(36)}-${id(3).toLowerCase()}`, title: str(`Feedback: ${first.slice(0, 80)}${first.length > 80 ? '…' : ''}`, 160), kind: 'feedback', private: true, cid: cid || undefined,
      status: 'new', severity: 'normal', area: 'other', by: me.id, created: now, lastSeen: now, count: 1, reporters: [me.id], body };
    save(b);
    if (shot && /^data:image\/(png|jpeg|webp);base64,/.test(shot)) { try { b = attach(b, { name: 'screenshot.' + (/jpeg/.test(shot) ? 'jpg' : /webp/.test(shot) ? 'webp' : 'png'), data: shot }, me); } catch {} }
    return { bug: b, again: false };
  }
  const visible = (x, me) => !x.private || x.by === me.id || seePrivate(me);

  // Self-healing #2: when a linked task is done, the bug resolves itself (and reopens if the task reopens).
  function onTask(task) {
    for (const b of all().filter(x => x.task === task.id)) {
      if (task.status === 'done' && b.status !== 'resolved') { b.status = 'resolved'; b.resolved = new Date().toISOString(); save(b); postChat('general', 'tribecode', `✅ Bug resolved by finishing its task: **${b.title}**`); }
      else if (task.status !== 'done' && b.status === 'resolved') { b.status = task.status === 'doing' ? 'progress' : 'confirmed'; delete b.resolved; save(b); }
      else if (task.status === 'doing' && ['new', 'triaged', 'confirmed'].includes(b.status)) { b.status = 'progress'; save(b); }
      // Take it on the bug's task: whoever has the task is on the bug too (Hand back clears it)
      if (task.status !== 'done' && (task.assignee || task.handedBack) && (b.assignee || null) !== (task.assignee || null)) { const f = load(b.id); if (f) { if (task.assignee) f.assignee = task.assignee; else delete f.assignee; save(f); } }
    }
  }

  // ---------- attachments: <bug id>/<safe name> ----------
  const safeName = n => String(n || 'file').replace(/[^\w.-]+/g, '_').replace(/^\.+/, '').slice(-80) || 'file';
  function attach(bug, { name, data }, me) {
    const m = /^data:([\w/+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(String(data || ''));
    if (!m) throw Object.assign(new Error('send the file as a data: URL'), { status: 400 });
    const size = Math.floor(m[2].length * 3 / 4) - (/=*$/.exec(m[2])[0].length);
    if (size > 8 * 1024 * 1024) throw Object.assign(new Error('attachments are limited to 8 MB'), { status: 413 });
    let n = safeName(name); if (!/\.\w{1,5}$/.test(n)) n += '.' + ((m[1].split('/')[1] || 'bin').replace(/[^a-z0-9]/g, '').slice(0, 5) || 'bin');
    let final = n, k = 2; while (files.has(bug.id, final)) final = n.replace(/(\.\w+)?$/, `-${k++}$1`);
    files.put(bug.id, final, m[2], m[1]);
    bug.attachments = [...(bug.attachments || []), { name: final, type: m[1], size, by: me.id, at: new Date().toISOString() }].slice(-20);
    return save(bug);
  }
  // Copy as Markdown for Claude: everything an agent needs to fix it.
  function markdown(b) {
    return [`# Bug: ${b.title}`, `- id: ${b.id}`, `- severity: ${b.severity} · area: ${b.area} · status: ${b.status}`, b.count > 1 ? `- seen ${b.count} times` : '', b.task ? `- task: ${b.task}` : '', b.branch ? `- branch: ${b.branch}` : '',
      b.repro ? `\n## Steps to reproduce\n${b.repro}` : '', b.body ? `\n## Details\n${b.body}` : '', (b.attachments || []).length ? `\n## Attachments\n${b.attachments.map(a => `- ${a.name} (${a.type})`).join('\n')}` : '',
      '\n## Ask\nFind the root cause, fix it on its own branch, add a test if you can, then call request_review.'].filter(Boolean).join('\n');
  }
  function linkTask(bug, me, assignee) {
    let t = bug.task && getTask(bug.task);
    if (!t) { t = createTask({ title: `Fix: ${bug.title}`, by: me.id, source: 'bug', assignee: assignee || null, status: assignee ? 'doing' : 'backlog', body: `Bug ${bug.id} (${bug.severity}, ${bug.area}).\n\n${bug.repro ? '## Steps to reproduce\n' + bug.repro + '\n\n' : ''}${String(bug.body || '').slice(0, 4000)}` }); bug.task = t.id; }
    else if (assignee && t.assignee !== assignee && saveTask) { t.assignee = assignee; if (t.status === 'backlog') t.status = 'doing'; t.updated = new Date().toISOString(); t.updatedBy = me.id; saveTask(t); }
    if (!bug.branch) bug.branch = `task/${t.id}`;
    return t;
  }

  // ---------- a project that moves (moving.js) ----------
  // Feedback somebody sent in private stays where it was sent. What is attached to a bug follows by itself, through attach().
  const pack = me => all().filter(b => !b.private).slice(-1000).map(({ by, assignee, reporters, branch, ...b }) => ({ ...b, by: by === me.id ? 'me' : '', byName: (getMembers().find(x => x.id === by) || {}).name, mine: assignee === me.id }));
  function bring(list, me, h) {
    let n = 0;
    for (const x of h.list(list, 1000)) {
      const bid = h.id(x.id), title = str(x.title, 160), status = h.one(x.status, STATUSES, 'new'), from = x.by !== 'me' && str(x.byName, 32); if (!bid || !title) continue;
      n++; if (load(bid)) continue;
      save({ id: bid, title, status, severity: h.one(x.severity, SEVERITIES, 'normal'), area: h.one(x.area, AREAS, 'other'), by: me.id, created: h.at(x.created), lastSeen: h.at(x.lastSeen || x.created), count: h.num(x.count, 999) || 1, reporters: [me.id], auto: x.auto === true,
        ...(x.mine === true ? { assignee: me.id } : {}), ...(status === 'resolved' ? { resolved: h.at(x.resolved) } : {}), ...(status === 'duplicate' && h.id(x.dupOf) ? { dupOf: h.id(x.dupOf) } : {}), ...(h.id(x.task) ? { task: h.id(x.task) } : {}),
        repro: str(x.repro, 4000) || undefined, body: [h.text(x.body, 20000), from && `Reported by ${from}.`].filter(Boolean).join('\n\n') });
    }
    return n;
  }

  async function route(req, res, { m, b, c, parts = [], me, readBody, send, fail }) {
    if (m === 'GET' && !b) {
      const order = { critical: 0, high: 1, normal: 2, low: 3 };
      return send(res, 200, { bugs: all().filter(x => visible(x, me)).sort((x, y) => CLOSED.includes(x.status) - CLOSED.includes(y.status) || order[x.severity] - order[y.severity] || String(y.lastSeen).localeCompare(String(x.lastSeen))) });
    }
    if (m === 'POST' && !b) { const body = await readBody(req); return send(res, 200, await report(body, me)); }
    const bug = b && load(b); if (!bug || !visible(bug, me)) return fail(res, 404, 'bug not found');
    if (m === 'GET' && c === 'files' && parts[3]) {
      const n = safeName(decodeURIComponent(parts[3])), a = (bug.attachments || []).find(x => x.name === n), from = (a && a.from) || bug.id;
      if (!a || !files.has(from, n)) return fail(res, 404, 'no such file');
      return files.send(req, res, from, n);
    }
    if (m === 'GET' && c === 'markdown') return send(res, 200, { markdown: markdown(bug) });
    if (me.role === 'spectator') return fail(res, 403, 'spectators are read-only');
    if (m === 'POST' && c === 'task') {
      if (bug.task && getTask(bug.task)) return send(res, 200, { bug, task: getTask(bug.task) });
      const t = linkTask(bug, me); bug.status = CLOSED.includes(bug.status) ? 'confirmed' : bug.status; save(bug);
      return send(res, 200, { bug, task: t });
    }
    if (m === 'POST' && c === 'agent') {   // "Give to agent": your Claude Code gets the bug, a task and a branch
      const body = await readBody(req);
      const ag = getMembers().find(x => x.role === 'agent' && (body.agent ? x.id === body.agent && (x.owner === me.id || me.role === 'host') : x.owner === (me.role === 'agent' ? me.owner : me.id)));
      if (!ag) return fail(res, 400, body.agent ? 'that agent is not yours' : 'Connect your Claude Code first (right panel → Connect your Claude Code)');
      bug.assignee = ag.id; bug.status = 'progress';
      const t = linkTask(bug, me, ag.id); save(bug);
      tellAgent(ag.id, 'bug', `${me.name} gave you bug ${bug.id}: "${bug.title}". Task ${t.id}, branch ${bug.branch}. Read it with list_tasks; details:\n${markdown(bug).slice(0, 1500)}`, me.id);
      postChat('general', 'tribecode', `🐞 ${me.name} gave **${bug.title}** to ${ag.name}`);
      return send(res, 200, { bug, task: t, agent: { id: ag.id, name: ag.name } });
    }
    if (m === 'POST' && c === 'duplicate') {   // merge into another bug: counts, reporters, notes
      const body = await readBody(req); const into = body.of && load(String(body.of));
      if (!into || into.id === bug.id) return fail(res, 400, 'pick the bug this one duplicates');
      into.count = (into.count || 1) + (bug.count || 1); into.reporters = [...new Set([...(into.reporters || []), ...(bug.reporters || [])])];
      into.attachments = [...(into.attachments || []), ...(bug.attachments || []).map(a => ({ ...a, from: a.from || bug.id }))].slice(-20);
      into.body += `\n\n### Merged duplicate ${bug.id} (${me.name})\n${bug.title}${bug.repro ? '\n\n' + bug.repro : ''}`;
      if (SEVERITIES.indexOf(bug.severity) < SEVERITIES.indexOf(into.severity)) into.severity = bug.severity;
      bug.status = 'duplicate'; bug.dupOf = into.id; save(bug); save(into);
      return send(res, 200, { bug, into });
    }
    if (m === 'POST' && c === 'attach') { const body = await readBody(req, 12 * 1024 * 1024); try { return send(res, 200, { bug: attach(bug, body, me) }); } catch (e) { return fail(res, e.status || 400, e.message); } }
    if (m === 'PATCH') {
      const mine = (bug.reporters || []).includes(me.id) || bug.by === me.id || bug.assignee === me.id;
      if (!mine && !can(me, 'tasks.triage')) return fail(res, 403, 'your role can only change bugs you reported or own');   // feat/roles
      const body = await readBody(req);
      if (SEVERITIES.includes(body.severity)) bug.severity = body.severity;
      if (AREAS.includes(body.area)) bug.area = body.area;
      if (STATUSES.includes(body.status)) { bug.status = body.status; if (body.status === 'resolved') bug.resolved = new Date().toISOString(); else delete bug.resolved; if (body.status !== 'duplicate') delete bug.dupOf; }
      if (body.assignee !== undefined) { const to = body.assignee === 'me' ? me.id : body.assignee; bug.assignee = to && getMembers().some(x => x.id === to) ? to : undefined; if (bug.assignee && ['new', 'triaged'].includes(bug.status)) bug.status = 'confirmed'; }
      if (body.repro !== undefined) bug.repro = str(body.repro, 4000) || undefined;
      if (body.branch !== undefined) bug.branch = str(body.branch, 120).replace(/[^\w./-]/g, '') || undefined;
      if (body.title !== undefined) bug.title = str(body.title, 160) || bug.title;
      return send(res, 200, { bug: save(bug) });
    }
    return null;
  }

  return { route, report, feedback, onTask, markdown, STATUSES, all, pack, bring };
}
return bugs;
});
