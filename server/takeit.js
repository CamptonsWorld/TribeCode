// Take it (docs/TAKE-IT.md): one button on every piece of work. It claims the work and says how it gets done, then
// hands an AI everything it needs. The four ways:
//   me     I'll do it myself: yours, by hand.
//   ai     Send to my AI: your own AI helper gets the brief in your private thread ("You and <AI>", server/agentyoke.js),
//          posts progress with work_update and finishes with work_done, which moves the task to Review.
//   copy   Copy for any AI: yours, with a brief the browser copies for Claude, ChatGPT or Cursor in another app.
//   tribe  Ask the tribe's AI: an open "Ask an agent" hand-off (server/coord.js) that the next connected AI takes.
// Hand back lets go of it in one tap, with an optional reason. AI work always stops at Review: a person checks it.
//
// HTTP   POST /api/tasks/<id>/take { how, agent? } · POST /api/tasks/<id>/handback { reason? }
// MCP    work_update { id, note } · work_done { id, note }   (the AI that has the task)
'use strict';
const CORE = require('../app/ui/takeit-core.js');

module.exports = function takeIt({ P, getMembers, loadTasks, saveTask, taskFlow, yoke = () => null, coord = () => null, principles = () => '', postChat = () => {}, bus = null, nameOf = x => x, str }) {
  const err = (status, msg) => Object.assign(new Error(msg), { status });
  const now = () => new Date().toISOString();
  const pid = () => P.current() || P.defaultId();
  const mem = id => getMembers().find(m => m.id === id) || null;
  const isAgent = m => !!m && m.role === 'agent';
  const myAis = me => getMembers().filter(x => isAgent(x) && x.owner === me.id && !x.removed && (x.tokenHash || x.invited));
  const find = id => { const t = loadTasks().find(x => x.id === id); if (!t) throw err(404, 'task not found'); return t; };
  const say = text => { try { postChat((P.channelOf && P.channelOf(pid())) || 'general', 'tribecode', text); } catch {} };
  const pr = () => { try { const p = principles(pid()); return typeof p === 'string' ? p : (p && p.text) || ''; } catch { return ''; } };
  // you hold it: you took it, it is yours, or your AI has it
  const holds = (t, me) => (t.took && t.took.by === me.id) || t.assignee === me.id || (isAgent(mem(t.assignee)) && mem(t.assignee).owner === me.id);

  function take(t, me, how, agentId) {
    if (!me || me.role === 'spectator') throw err(403, 'Watchers can read the board but not take work.');
    if (me.role === 'agent') throw err(403, 'AI helpers take work with claim_task or update_task.');
    if (!CORE.HOWS.includes(how)) throw err(400, 'how: me, ai, copy or tribe');
    if (t.status === 'done') throw err(409, 'This is already done.');
    const offered = t.accept === 'pending' && holds(t, me);
    if (t.assignee && !holds(t, me) && !offered) throw err(409, `${nameOf(t.assignee)} already has this.`);
    if (t.took && t.took.by !== me.id && t.took.how === 'tribe' && !t.assignee) throw err(409, 'A tribe AI is already asked to do this.');
    const s = taskFlow.settings(), council = s.mode === 'council';
    if (council && s.claimLimit && how !== 'tribe' && !holds(t, me)) {
      const open = loadTasks().filter(x => x.status !== 'done' && x.claimed && x.claimed.by === me.id).length;
      if (open >= s.claimLimit) throw err(409, `You already have ${open} open (the limit is ${s.claimLimit}). Finish one first.`);
    }
    // what changes hands: an earlier hand-off to the tribe stays only if this is the same ask again
    const was = t.took || null;
    let ag = null, h = null;
    if (how === 'ai') {
      const mine = myAis(me);
      ag = (agentId && mine.find(x => x.id === agentId)) || mine[0] || null;
      if (!ag) throw err(400, 'Connect your AI first. Then Send to my AI hands it work.');
    }
    const at = now();
    if (how === 'tribe') {
      const C = coord(); if (!C || !C.ask) throw err(503, 'The tribe\'s AI queue is not on here.');
      h = C.ask({ text: CORE.brief(t, { mode: 'mcp', principles: pr() }), task: t.id }, me);
      t.assignee = null; delete t.accept; t.doer = 'agent';
    } else {
      t.assignee = ag ? ag.id : me.id; t.accept = 'accepted'; t.doer = ag ? 'agent' : 'me';
      t.assignedAt = at; if (t.status === 'backlog') t.status = 'doing';
      if (council) t.claimed = { by: me.id, at };
    }
    delete t.declined; delete t.assignedBy; delete t.handedBack;
    t.took = { how, by: me.id, at, ...(ag ? { agent: ag.id } : {}), ...(h ? { handoff: h.id } : {}) };
    if (!was || was.how !== how) delete t.progress;
    t.updated = at; t.updatedBy = me.id;
    saveTask(t);
    if (ag) {
      const Y = yoke();
      try { if (Y && Y.add) Y.add(ag, { by: 'owner', text: `Please take this on.\n\n${CORE.brief(t, { mode: 'mcp', principles: pr() })}`, task: t.id }); } catch {}
    }
    if (how !== 'tribe') say(`🙋 **${me.name}** took **${t.title}**${how === 'ai' ? ` and sent it to ${CORE.shortAi(ag.name)}` : how === 'copy' ? ' to do with an AI' : ''}`);
    return { task: t, ...(how === 'copy' ? { brief: CORE.brief(t, { mode: 'copy', principles: pr(), by: me.name }) } : {}) };
  }

  function handBack(t, me, reason) {
    if (!me || me.role === 'spectator') throw err(403, 'Watchers can read the board but not change it.');
    const lead = me.role !== 'agent' && taskFlow.isLead(me);
    if (!holds(t, me) && !(me.role === 'agent' && t.assignee === me.id) && !lead) throw err(403, 'Only who has it, or a lead, hands it back.');
    const why = str(reason, 300), k = t.took || null, ag = isAgent(mem(t.assignee)) ? mem(t.assignee) : null;
    if (k && k.how === 'ai' && ag && me.role !== 'agent') { const Y = yoke(); try { if (Y && Y.add && ag.owner) Y.add(ag, { by: 'owner', text: `Stop working on "${t.title}" (${t.id}). ${me.name} took it back${why ? `: ${why}` : '.'}`, task: t.id }); } catch {} }
    if (k && k.handoff) { const C = coord(); try { if (C && C.finishHandoff) C.finishHandoff(k.handoff, me); } catch {} }
    const at = now();
    t.assignee = null; delete t.accept; delete t.doer; delete t.claimed; delete t.assignedAt; delete t.assignedBy; delete t.took;
    if (t.status !== 'done') t.status = 'backlog';
    t.handedBack = { by: me.id, byName: me.name, at, ...(why ? { reason: why } : {}) };
    t.updated = at; t.updatedBy = me.id;
    saveTask(t);
    say(`↩️ **${me.name}** handed back **${t.title}**${why ? ` · “${why}”` : ''}. It is open again.`);
    return { task: t };
  }

  // ---------- an AI reports on work it holds ----------
  function note(t, me, text) {
    if (!isAgent(me)) throw err(403, 'For the AI that has the task.');
    if (t.assignee !== me.id) throw err(403, `This task is not yours. ${t.assignee ? nameOf(t.assignee) + ' has it.' : 'Nobody has it: take it first.'}`);
    const at = now(), line = { at, by: me.id, text: str(text, 400) || '…' };
    t.progress = [...(Array.isArray(t.progress) ? t.progress : []), line].slice(-10);
    if (t.took) t.took.last = at;
    t.updated = at; t.updatedBy = me.id;
    return line;
  }
  function update(t, me, text) { note(t, me, text); return saveTask(t); }
  function done(t, me, text) {
    if (t.status === 'done') throw err(409, 'This is already done.');
    note(t, me, `Done: ${str(text, 380) || 'finished'}`);
    t.status = 'review'; if (t.took) t.took.doneAt = t.updated;
    saveTask(t);
    const to = (t.took && t.took.by) || me.owner;
    if (to && bus) try { bus.notify({ type: 'task-ai-done', priority: 'normal', to: [to], from: me.id, title: `${CORE.shortAi(me.name)} finished a task · check it`, body: t.title, view: 'tasks', ref: t.id, project: pid() }); } catch {}
    const Y = yoke();
    if (me.owner && Y && Y.add) try { Y.add(me, { by: 'act', text: `${CORE.shortAi(me.name)} finished "${t.title}". It is in Review on the Work board.`, task: t.id }); } catch {}
    return t;
  }

  async function route(m, b, c, me, readBody) {
    if (m !== 'POST' || !b || !['take', 'handback'].includes(c)) return null;
    const t = find(b), body = await readBody();
    if (c === 'take') return take(t, me, String(body.how || ''), body.agent ? String(body.agent) : '');
    return handBack(t, me, body.reason);
  }

  const text = (t, isError) => ({ content: [{ type: 'text', text: t }], ...(isError ? { isError: true } : {}) });
  const S = (props, req = []) => ({ type: 'object', properties: props, required: req, additionalProperties: false });
  const wrap = fn => async (a, me) => { try { return text(await fn(a || {}, me)); } catch (e) { return text(e.message, true); } };
  const ID = { type: 'string', description: 'The task id (it is in the brief, and list_tasks shows them)' };
  const mcpTools = {
    work_update: { description: 'Post a short progress note on a task you are doing, so its card on the Work board shows what is happening (and nobody nudges you). Say when you are stuck, too.', inputSchema: S({ id: ID, note: { type: 'string', description: 'One short line: what you did or what blocks you' } }, ['id', 'note']),
      run: wrap((a, me) => { const t = update(find(String(a.id)), me, a.note); return `Noted on "${t.title}".`; }) },
    work_done: { description: 'Finish a task you were doing: it moves to Review with your one-line summary, and your person is told to check it. A person approves it; you never mark it done yourself.', inputSchema: S({ id: ID, note: { type: 'string', description: 'One line: what you did' } }, ['id', 'note']),
      run: wrap((a, me) => { const t = done(find(String(a.id)), me, a.note); return `"${t.title}" is in Review. A person checks it next.`; }) },
  };

  return { take, handBack, update, done, route, mcpTools };
};
