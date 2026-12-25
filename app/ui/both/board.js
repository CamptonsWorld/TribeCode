// Approval board: proposals, votes, milestones and VISION.md. A released milestone is tagged in the project's code.
(function (root, make) { const api = make(typeof module === 'object' && module.exports ? require('../merge.js') : root.TribeMerge); if (typeof module === 'object' && module.exports) module.exports = api; else (root.TribeBoth = root.TribeBoth || {}).board = api; })(typeof self !== 'undefined' ? self : this, function (Merge) {
'use strict';
const VOTES = ['yes', 'no'];

function board({ store, id, slug, str, getMembers, nameOf = x => (getMembers().find(m => m.id === x) || {}).name || '', broadcast, postChat, createTask, brain, readVision, writeVision, hasRepo = () => false, tag = null, bus, can = (me) => me.role === 'host', counting = () => null, passMark = (need, n) => Math.floor(n / 2) + 1 }) {   // can(me, cap): feat/roles (server/perms.js); tag(version, title): name this moment in the code
  const file = p => `proposals/${p.id}.md`;
  const load = pid => { const r = store.readMd(`proposals/${pid}.md`); return r && { ...r.meta, body: r.body }; };
  const all = () => store.listMd('proposals').map(f => { const r = store.readMd(f); return r && { ...r.meta, body: r.body }; })
    .filter(p => p && p.id).sort((a, b) => String(b.created).localeCompare(String(a.created)));
  const save = p => { const { body = '', ...meta } = p; store.writeMd(file(p), meta, body); broadcast({ type: 'proposal', proposal: p }); return p; };

  const milestones = () => store.readJSON('milestones.json', []);
  const saveMilestones = m => { store.writeJSON('milestones.json', m); broadcast({ type: 'milestones', milestones: m }); };
  function nextVersion() {
    const ms = milestones();
    const last = ms.map(m => m.version.replace(/^v/, '').split('.').map(Number)).sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2])[0] || [0, 0, 0];
    return `v${last[0]}.${last[1] + 1}.0`;
  }

  function tally(p) {
    // feat/group-styles: the group's one counting rule. Under a council only the council's votes count.
    const rule = counting(), ids = rule ? new Set(rule.ids) : null;
    const members = getMembers().filter(m => m.role !== 'spectator' && m.role !== 'agent' && (!ids || ids.has(m.id)));
    const voters = members.length || 1, ok = new Set(members.map(m => m.id));
    const cast = Object.entries(p.votes || {}).filter(([mid]) => !ids || ok.has(mid));
    const yes = cast.filter(([, v]) => v === 'yes').length;
    const no = cast.filter(([, v]) => v === 'no').length;
    return { yes, no, voters, pending: Math.max(0, voters - yes - no), needed: rule ? passMark(rule.need, voters) : Math.floor(voters / 2) + 1, ...(rule ? { council: true } : {}) };
  }

  function resolve(p, by) {
    if (p.status !== 'open') return p;
    const t = tally(p);
    if (t.yes >= t.needed) return approve(p, by);
    if (t.no >= t.needed || t.no > t.voters - t.needed || (t.pending === 0 && t.yes < t.needed)) {
      p.status = 'parked'; p.closed = new Date().toISOString(); save(p);
      postChat('general', 'tribecode', `Proposal parked: **${p.title}** (${t.yes} yes · ${t.no} no)`);
    }
    return p;
  }

  function approve(p, by) {
    if (p.kind === 'integration') {   // a merge sign-off, not a feature: no milestone, no tasks
      p.status = 'approved'; p.closed = new Date().toISOString(); save(p);
      postChat('general', 'tribecode', `Approved: **${p.title}**. The integrator can merge now.`);
      return p;
    }
    const version = nextVersion();
    p.status = 'approved'; p.closed = new Date().toISOString(); p.milestone = version;
    // Checklist lines in the proposal become tasks.
    const items = (p.body.match(/^\s*[-*]\s+\[ \]\s+(.+)$/gm) || []).map(l => l.replace(/^\s*[-*]\s+\[ \]\s+/, '').trim()).slice(0, 30);
    const taskIds = items.map(title => createTask({ title, by: p.by, source: 'proposal', body: `From proposal **${p.title}** (${version}).` }).id);
    p.tasks = taskIds;
    save(p);
    const ms = milestones(); ms.push({ version, title: p.title, proposal: p.id, created: p.closed, status: 'planned', tasks: taskIds }); saveMilestones(ms);
    const day = p.closed.slice(0, 10);
    store.writeMd(store.own(`decisions/${day}-${slug(p.title)}.md`), { date: day, proposal: p.id, milestone: version, votes: p.votes },
      `# Approved: ${p.title}\n\nMilestone ${version}. ${items.length} task(s) created.\n\n${p.body}`);
    postChat('general', 'tribecode', `Approved: **${p.title}** → milestone **${version}**${items.length ? `, ${items.length} task${items.length > 1 ? 's' : ''} created` : ''} 🎉`);
    return p;
  }

  async function release(version, me) {
    const ms = milestones(); const m = ms.find(x => x.version === version);
    if (!m) throw Object.assign(new Error('milestone not found'), { status: 404 });
    if (m.status === 'released') throw Object.assign(new Error('already released'), { status: 409 });
    const out = { tagged: false, pushed: false, note: '' };
    const done = tag && await tag(version, m.title);
    if (done) Object.assign(out, done);
    else out.note = 'This project has no code repository yet, so the milestone was recorded without a git tag. Set one up under Code repository to tag releases.';
    m.status = 'released'; m.released = new Date().toISOString(); m.releasedBy = me.id; m.git = out;
    saveMilestones(ms);
    postChat('general', 'tribecode', `Released **${version}**: ${m.title}${out.pushed ? ' · tag pushed to GitHub 🚀' : out.tagged ? ' · tagged in git' : ''}`);
    bus.notify({ type: 'release', priority: 'low', from: me.id, title: `Released ${version}`, body: m.title, view: 'board', ref: version });
    return { milestone: m, ...out };
  }

  async function route(req, res, { m, a, b, c, me, readBody, send, fail }) {
    if (a === 'vision') {
      if (m === 'GET') return send(res, 200, { text: readVision() });
      if (m === 'PUT') {
        if (!can(me, 'settings.edit')) return fail(res, 403, 'only the host or an admin edits VISION.md directly; propose a change instead');
        const body = await readBody(req); let text = str(body.text, 20000);
        if (typeof body.was === 'string') {   // the text it started from: what another admin changed since stays (docs/COPIES.md)
          const now = readVision().replace(/\r\n?/g, '\n').trim();
          if (!/Replace these lines together/.test(now)) text = Merge.keep(body.was.replace(/\r\n?/g, '\n').trim(), text.trim(), now, 'both').slice(0, 20000);   // the starter's own lines are nobody's
        }
        writeVision(text + '\n');
        postChat('general', 'tribecode', 'The vision was updated'); broadcast({ type: 'vision' });   // feat/setup-flow: the checklist and stage.js tick live
        return send(res, 200, { ok: true, text });
      }
    }
    if (a === 'milestones') {
      if (m === 'GET' && !b) return send(res, 200, { milestones: milestones(), next: nextVersion(), repo: !!hasRepo() });
      if (m === 'POST' && b && c === 'release') {
        if (!can(me, 'repo.merge')) return fail(res, 403, 'only the host or an admin can release milestones');
        return send(res, 200, await release(b, me));
      }
    }
    if (a === 'proposals') {
      if (m === 'GET' && !b) return send(res, 200, { proposals: all().map(p => ({ ...p, tally: tally(p) })) });
      if (me.role === 'spectator') return fail(res, 403, 'spectators are read-only');
      if (m === 'POST' && !b) {
        const body = await readBody(req); const title = str(body.title, 160);
        if (!title) return fail(res, 400, 'title required');
        const p = propose(title, body.body, me);
        return send(res, 200, { proposal: { ...p, tally: tally(p) } });
      }
      const p = b && load(b); if (!p) return fail(res, 404, 'proposal not found');
      if (m === 'POST' && c === 'vote') {
        if (me.role === 'agent') return fail(res, 403, 'agents cannot vote; their humans do');
        if (p.status !== 'open') return fail(res, 409, 'voting is closed');
        const rule = counting(); if (rule && !rule.ids.includes(me.id)) return fail(res, 403, 'the council decides proposals here');
        const body = await readBody(req);
        if (body.vote === 'clear') delete p.votes[me.id];
        else if (VOTES.includes(body.vote)) p.votes = { ...p.votes, [me.id]: body.vote };
        else return fail(res, 400, 'vote must be yes, no or clear');
        save(p); resolve(p, me);
        const fresh = load(p.id); return send(res, 200, { proposal: { ...fresh, tally: tally(fresh) } });
      }
      if (m === 'POST' && c === 'comment') {   // approval cards: a short comment under the vote
        if (me.role === 'agent') return fail(res, 403, 'agents comment in chat; their humans comment here');
        const body = await readBody(req); const text = str(body.text, 1000); if (!text) return fail(res, 400, 'say something');
        p.comments = [...(p.comments || []), { by: me.id, text, at: new Date().toISOString() }].slice(-50); save(p);
        return send(res, 200, { proposal: { ...p, tally: tally(p) } });
      }
      if (m === 'DELETE') {
        if (p.by !== me.id && !can(me, 'board.manage')) return fail(res, 403, 'only the author, a mod or the host can withdraw');
        if (p.status !== 'open') return fail(res, 409, 'only open proposals can be withdrawn');
        p.status = 'withdrawn'; save(p); return send(res, 200, { ok: true });
      }
    }
    return null; // not handled
  }

  function propose(title, text, me, opts = {}) {
    title = str(title, 160) || 'Untitled proposal';
    const now = new Date().toISOString();
    // An agent's proposal starts with no votes: only humans vote. opts.votes carries ballots over (a passed chat vote, server/votes.js).
    const carried = opts.votes && typeof opts.votes === 'object' ? Object.fromEntries(Object.entries(opts.votes).filter(([mid, v]) => VOTES.includes(v) && getMembers().some(x => x.id === mid && x.role !== 'agent' && x.role !== 'spectator'))) : null;
    const p = save({ id: `p-${Date.now().toString(36)}-${id(3).toLowerCase()}`, title, kind: opts.kind || 'feature', status: 'open', by: me.id, created: now,
      votes: carried || (me.role === 'agent' ? {} : { [me.id]: 'yes' }), body: str(text, 20000), ...(opts.votes ? { from: 'chat-vote' } : {}) });
    postChat('general', 'tribecode', `New proposal from ${me.name}: **${title}**. Vote on the Work board.`);
    bus.notify({ type: 'proposal', priority: 'normal', to: getMembers().filter(x => x.role !== 'agent' && x.role !== 'spectator' && x.id !== me.id && x.id !== me.owner).map(x => x.id),
      from: me.id, title: `New proposal from ${me.name}`, body: title, view: 'board', ref: p.id });
    if (brain && p.kind !== 'integration') brain.visionCheck({ vision: readVision(), title, body: p.body }).then(v => {
      if (!v) return; const fresh = load(p.id); if (!fresh) return;
      fresh.vision = v; save(fresh);
      if (!v.fits) postChat('general', 'tribecode', `Heads up: **${title}** may conflict with VISION.md. ${v.note}`);
    }).catch(() => {});
    return resolve(p, me);
  }
  const open = () => all().filter(p => p.status === 'open');

  // ---------- a project that moves (moving.js) ----------
  // What was decided stays decided: nobody votes again, and no task is made twice.
  const pack = me => ({ ideas: all().filter(p => p.kind !== 'integration').slice(0, 200).map(({ by, votes, comments, ...p }) => ({ ...p, by: by === me.id ? 'me' : '', byName: nameOf(by), vote: (votes || {})[me.id], comments: (comments || []).map(c => ({ by: c.by === me.id ? 'me' : '', byName: nameOf(c.by), text: c.text, at: c.at })) })), milestones: milestones() });
  function bring(ideas, list, me, h) {
    const other = x => x.by !== 'me' && str(x.byName, 32), version = v => (/^v\d{1,4}(\.\d{1,4}){1,2}$/.test(v) ? v : ''), ids = v => (Array.isArray(v) ? v : []).map(h.id).filter(Boolean).slice(0, 60); let n = 0;
    for (const x of h.list(ideas, 200)) {
      const pid = h.id(x.id), title = str(x.title, 160), vote = x.vote || Object.values(x.votes || {})[0]; if (!pid || !title) continue;
      n++; if (load(pid)) continue;
      save({ id: pid, title, kind: 'feature', status: h.one(x.status, ['open', 'approved', 'parked'], 'parked'), by: me.id, created: h.at(x.created), votes: VOTES.includes(vote) ? { [me.id]: vote } : {}, body: [h.text(str(x.body, 20000), 20000), other(x) && `Suggested by ${other(x)}.`].filter(Boolean).join('\n\n'),
        ...(x.closed ? { closed: h.at(x.closed) } : {}), ...(version(x.milestone) ? { milestone: x.milestone } : {}), ...(ids(x.tasks).length ? { tasks: ids(x.tasks) } : {}), comments: h.list(x.comments, 50).map(c => ({ by: me.id, text: (other(c) ? `${other(c)}: ` : '') + str(c.text, 1000), at: h.at(c.at) })).filter(c => c.text) });
    }
    const ms = milestones(), more = h.list(list, 200).filter(x => version(x.version) && !ms.some(y => y.version === x.version)).map(x => ({ version: x.version, title: str(x.title, 160) || x.version, ...(h.id(x.proposal) ? { proposal: h.id(x.proposal) } : {}), created: h.at(x.created), ...(x.status === 'released' ? { status: 'released', released: h.at(x.released), releasedBy: me.id } : { status: 'planned' }), tasks: ids(x.tasks) }));
    if (more.length) saveMilestones([...ms, ...more]);
    return n + more.length;
  }

  return { route, tally, propose, open, all, pack, bring };
}
return board;
});
