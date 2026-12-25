// The Work board (feat/board, docs/BOARD-RESEARCH.md, server/lanes.js): the Work board workspace sorts everything a tribe
// keeps track of. On top, a short "Our principles" card (leads edit). Under it, one row of lane chips with counts:
// All · Tasks · Requests · Ideas · Prompts · Plan · Bugs · Decisions · Storehouse (docs/WORK-BOARD-PLAN.md: each chip reads the
// real thing; the last one is app/ui/storehouse.js). Tasks is the task board as it was (#board); every
// other lane is one calm list: title, who, when, and one action for its lane (Approve, Use, Accept, I'll fix it, Make a
// task). The same single list works on phones. Anyone can flag an item "Doesn't fit our principles?"; a lead resolves it.
// Save to board: a chat chip (chatsense kind "board") and the message ••• menu guess the lane from the words and let the
// person change it in one tap. Every saved item keeps a link back to its message ("See in chat").
// Public: window.TribeLanes = { load, lane(k?), saveFrom(msg), menuItems(m, ch), menuAct(act, m, ch), data() }
(function () {
  'use strict';
  const C = window.TribeClient, K = window.TribeLanesCore;
  if (!C || !K) return;
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n, s = 15) => (window.TribeIcons ? window.TribeIcons.svg(n, s, 'ln-i') : '');
  const toast = (m, k) => window.TribeApp && window.TribeApp.toast && window.TribeApp.toast(m, k);
  const meId = () => ((C.state() || {}).me || {}).id || '';
  const meRole = () => ((C.state() || {}).me || {}).role || '';
  const first = n => String(n || '').trim().split(/\s+/)[0] || 'Someone';
  const tx = (s, v) => (window.TribeI18n ? window.TribeI18n.t(s, v) : v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)) : s);
  const addTo = l => tx('Add to {what}', { what: tx(l) });
  const LKEY = 'tribecode.lane';
  const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  // docs/WORK-BOARD-PLAN.md: the last chip is the storehouse (app/ui/storehouse.js): versions, iterations, everything kept
  const LANES = [['dash', 'Overview', 'gauge'], ['all', 'All', 'list'], ['task', 'Tasks', 'tasks'], ['request', 'Requests', 'inbox'], ['idea', 'Ideas', 'spark'], ['prompt', 'Prompts', 'quill'], ['plan', 'Plan', 'map'], ['bug', 'Bugs', 'bug'], ['decision', 'Decisions', 'vote'], ['store', 'Storehouse', 'shelf']];
  const ICON = Object.fromEntries(LANES.map(([k, , i]) => [k, i])); ICON.ask = 'inbox';
  const ADD = { request: ['Ask for something', 'Can someone record the song?'], idea: ['Add an idea', 'What if…'], prompt: ['Add a prompt', 'Name it, like “Level brief”'], plan: ['Propose a change to the plan', 'Co-op first, single player later'], decision: ['Log a decision', 'Go with the blue theme'], bug: ['Report a bug', 'What went wrong?'] };
  let cur = lsGet(LKEY) || 'dash', d = null, reqs = [], loading = null, asked = '', of = '', sig = '';   // asked: the project the running question is about; of: the one d belongs to
  if (!LANES.some(([k]) => k === cur)) cur = 'dash';

  function ago(iso) {
    const t = Date.parse(iso || ''); if (!t) return String(iso || '').slice(0, 10);
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return 'just now'; if (s < 3600) return `${Math.floor(s / 60)}m ago`; if (s < 86400) return `${Math.floor(s / 3600)}h ago`; if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
    return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
  const pid = () => (C.project && C.project()) || '';
  const on = () => C.connected && C.connected() && C.hasToken && C.hasToken();
  const away = () => window.TribeAway.on(), NONE = () => (away() ? !document.body.classList.contains('tribe-off') ? 'Loading…' : 'The Work board shows when your tribe is back. Tasks you add now wait and are sent then.' : 'The Work board shares what your tribe keeps track of. Start a tribe or join one to use it.');

  // ---------- data ----------
  async function load() {
    mountShell();
    if (!on()) { of = C.lastProject(); d = away() ? window.TribeCopies.peek(of, '/lanes') : null; draw(); return; }   // its computer is off: as this device last saw it
    const at = pid();
    if (of !== at) clear();
    if (loading && asked === at) return loading;
    if (!d) meanwhile();
    asked = at;
    const mine = loading = (async () => {
      const [got, rq] = await Promise.all([C.api('/lanes').catch(() => d),   // no answer: what is on the screen stays
        window.TribeRequests && at ? window.TribeRequests.list({ project: at }).catch(() => []) : [], d ? 0 : staged()]);
      if (at !== pid()) return;   // another project is open by now
      d = got; reqs = rq; { const v = $('#view-tasks'); if (v) v.classList.remove('ln-wait'); } draw();
    })().finally(() => { if (loading === mine) loading = null; });
    return loading;
  }
  // how far the project is decides if the row of tabs stands above the board (stage.js, shell.js): the first time, know that before the board shows
  const staged = () => new Promise(ok => {
    if (!window.TribeStage || window.TribeStage.steps()) return ok();
    const done = e => { if (e && !e.detail.steps) return; removeEventListener('tribe:stage', done); ok(); };
    addEventListener('tribe:stage', done); setTimeout(done, 3000);
  });
  // another project is open: the board of the one before goes at once
  function clear() {
    of = pid(); d = null; reqs = []; sig = '';
    const top = $('#lanes-top'), dash = $('#lanes-dash'); if (top) { top.__h = ''; top.innerHTML = ''; } if (dash) dash.hidden = true;
  }
  // Until the answer is here: as this device last saw it. The first time there is no copy, and the task board waits for the
  // Overview above it (4 seconds at most): it showed alone, and was then pushed a screen and a half down from under the mouse.
  function meanwhile() {
    const v = $('#view-tasks'), dash = $('#lanes-dash'), copy = pid() && window.TribeCopies ? window.TribeCopies.peek(pid(), '/lanes') : null;
    if (copy) { d = copy; return draw(); }
    if (!v || !dash || !dash.hidden || cur !== 'dash') return;
    v.classList.add('ln-wait'); clearTimeout(meanwhile.t); meanwhile.t = setTimeout(() => v.classList.remove('ln-wait'), 4000);
  }
  const tasks = () => { try { return (window.TribeTasks && window.TribeTasks.all ? window.TribeTasks.all() : []).filter(t => t.status !== 'done' && t.status !== 'archived'); } catch { return []; } };
  function items(lane) {
    const L = (d && d.lanes) || {};
    const map = {
      task: () => tasks().map(t => ({ id: t.id, lane: 'task', title: t.title, byName: t.assignee ? nameOf(t.assignee) : '', who: whoTask(t), at: t.updated || t.created, task: t })),
      // Requests: the request cards from chat (with their stage), changes waiting to be added, and saved asks
      request: () => (L.requests || []).concat(reqs.map(r => ({ id: r.key, lane: 'request', title: `${first(r.byName)} asks to add ${r.files || r.n || ''} change${(r.files || r.n) === 1 ? '' : 's'}`, byName: r.byName, at: r.at || r.sent || '', req: r }))).concat((L.asks || []).map(x => ({ ...x, lane: 'ask' }))),
      idea: () => L.ideas || [], prompt: () => L.prompts || [], plan: () => L.plan || [],
      bug: () => (L.bugs || []).concat(lane === 'all' ? [] : L.fixed || []),
      decision: () => (L.voting || []).concat(L.decisions || []),
    };
    const t = x => { const n = Date.parse(x.at || ''); return Number.isFinite(n) ? n : 0; };
    if (lane === 'all') return Object.keys(map).flatMap(k => map[k]()).sort((a, b) => t(b) - t(a));
    return map[lane] ? map[lane]() : [];
  }
  const nameOf = id => (((C.state() || {}).members || []).find(m => m.id === id) || {}).name || '';
  // Take it (docs/TAKE-IT.md): who has a task and how, what an AI last said, and when it has gone quiet
  const TK = () => window.TribeTakeIt || null;
  function whoTask(t) {
    const h = TK() && TK().how(t);
    if (!h) return t.assignee ? `${first(nameOf(t.assignee))} has it` : 'Nobody yet';
    if (t.status === 'review' && (h.kind === 'ai' || h.kind === 'tribe')) return `${h.ai} finished · check it`;
    if (TK().stale(t)) return `No news from ${h.ai || 'the AI'}`;
    const n = TK().lastNote(t);
    return n && (h.kind === 'ai' || h.kind === 'tribe') ? `${h.text}: ${n.text}` : h.text;
  }
  // the number on a chip is what is still open in that lane (Decisions and Prompts: everything kept)
  const OPEN = { request: x => !x.card || x.stage === 'vote' || x.stage === 'working', plan: x => x.status === 'proposed', bug: x => !x.fixed };
  const count = lane => lane === 'all' || lane === 'store' || lane === 'dash' ? null : items(lane).filter(OPEN[lane] || (() => true)).length;
  const keyOf = x => `${x.card ? 'card' : x.open ? 'vote' : x.lane === 'ask' ? 'ask' : x.src === 'proposal' ? 'proposal' : x.lane}:${x.id}`;

  // ---------- the shell inside the Work board view ----------
  function mountShell() {
    const v = $('#view-tasks'); if (!v) return;
    if (!$('#lanes-top')) { const t = document.createElement('div'); t.id = 'lanes-top'; const b = $('#board'); b ? b.before(t) : v.appendChild(t); }
    { const t = $('#lanes-top'), h = v.querySelector('.view-head'); if (h && h.nextElementSibling !== t) h.after(t); }   // first under the title (phones add their own line after it)
    if (!$('#lanes-dash')) { const x = document.createElement('div'); x.id = 'lanes-dash'; x.className = 'ln-dash'; x.hidden = true; const t = $('#lanes-top'); t ? t.after(x) : v.appendChild(x); }   // the Overview sits above the task board
    if (!$('#lanes-list')) { const l = document.createElement('div'); l.id = 'lanes-list'; l.className = 'ln-list-wrap'; const b = $('#board'); b ? b.after(l) : v.appendChild(l); }
    v.dataset.lane = cur;
  }
  function principlesHtml() {
    if (!d) return '';
    const p = d.principles || {}, lines = String(p.text || '').split('\n').map(l => l.replace(/^[-*]\s+/, '').trim()).filter(Boolean);
    return `<section class="ln-pr" id="ln-principles" aria-labelledby="ln-pr-h"><div class="ln-pr-head"><span class="eyebrow" id="ln-pr-h">Our principles</span>
      ${d.canLead ? `<button type="button" class="linkish ln-pr-edit" id="ln-pr-edit">${ic('quill', 14)}Edit</button>` : ''}</div>
      <ul class="ln-pr-list" id="ln-pr-text" title="${esc(lines.join(' · '))}">${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul></section>`;
  }
  function chipsHtml() {
    return `<div class="ln-chips" role="tablist" aria-label="Lanes" id="ln-chips">${LANES.map(([k, l, i]) => { const n = count(k); return `<button type="button" role="tab" class="ln-chip" data-lane="${k}" aria-selected="${k === cur}">${ic(i, 14)}<span>${l}</span>${n != null ? `<b class="ln-n${n ? '' : ' is-zero'}">${n}</b>` : ''}</button>`; }).join('')}</div>`;
  }
  function draw() {
    mountShell();
    const top = $('#lanes-top'), list = $('#lanes-list'); if (!top || !list) return;
    const v = $('#view-tasks'); if (v) { v.dataset.lane = cur; if (d || !loading) v.classList.remove('ln-wait'); }   // the tasks can come before the Overview: it still waits
    const s = JSON.stringify([d, reqs.map(r => [r.key, r.status]), cur, tasks().map(t => [t.id, t.title, t.assignee, t.status, t.took, (t.progress || []).length, TK() && TK().stale(t)])]);
    const editing = top.querySelector('#ln-pr-form');
    if (!editing) { const th = principlesHtml() + chipsHtml(); if (top.__h !== th) { top.__h = th; top.innerHTML = th; wireTop(top); } }
    if (s === sig && (list.firstChild || cur === 'dash' || cur === 'task')) return; sig = s;
    const dash = $('#lanes-dash');
    if (dash) dash.hidden = cur !== 'dash';
    if (cur === 'dash') { list.innerHTML = ''; list.hidden = true; if (dash) drawDash(dash); return; }
    if (cur === 'task') { list.innerHTML = ''; list.hidden = true; return; }
    list.hidden = false;
    if (!d) { list.innerHTML = `<p class="faint ln-none">${NONE()}</p>`; return; }
    if (cur === 'store') {   // the storehouse draws itself (app/ui/storehouse.js)
      if (!list.querySelector('#sth')) list.innerHTML = '<div id="sth" class="sth"></div>';
      if (window.TribeStorehouse) window.TribeStorehouse.mount(list.querySelector('#sth'), { project: pid(), canLead: !!d.canLead });
      else list.innerHTML = '<p class="faint ln-none">The storehouse is still loading.</p>';
      return;
    }
    const rows = items(cur), add = ADD[cur] && d.canAdd ? addHtml(cur) : '';
    const sec = (label, xs) => (xs.length ? `${label ? `<span class="eyebrow ln-sec">${esc(label)}</span>` : ''}<div class="ln-list" role="list">${xs.map(rowHtml).join('')}</div>` : '');
    let body;
    if (cur === 'request') {
      // one list, three kinds: request cards from chat, changes waiting to be added (app/ui/requests.js draws those), saved asks
      const cards = rows.filter(x => x.card), st = s => cards.filter(x => x.stage === s);
      body = sec('', st('vote')) + sec('Being worked on', st('working')) + `<div id="ln-req" class="ln-req"></div>` + sec('Asked on the board', rows.filter(x => x.lane === 'ask')) + sec('Released', st('released')) + sec('Not yet', st('declined'));
    } else if (cur === 'bug') body = sec('', rows.filter(x => !x.fixed)) + sec('Fixed lately', rows.filter(x => x.fixed));
    else if (cur === 'decision') body = sec('Being decided', rows.filter(x => x.open)) + sec(rows.some(x => x.open) ? 'Decided' : '', rows.filter(x => !x.open));
    else if (cur === 'plan') body = sec(rows.some(x => x.status === 'proposed') ? 'Changes proposed' : '', rows.filter(x => x.status === 'proposed')) + sec('Changes decided', rows.filter(x => x.status !== 'proposed'));
    else body = sec('', rows);
    const none = cur === 'plan' ? !rows.length && !hasPlan() : cur === 'bug' ? !rows.some(x => !x.fixed) : !rows.length;
    const empty = none ? `<p class="faint ln-none">${esc(EMPTY[cur] || 'Nothing here yet.')}</p>` : '';
    const was = list.querySelector('#ln-add'), back = was && was.dataset.lane === (cur === 'request' ? 'ask' : cur) ? window.TribeUI.typed(list) : () => {};   // half an idea stays when somebody adds theirs
    list.innerHTML = `${cur === 'plan' ? planHtml() : ''}${add}${cur === 'bug' ? empty : ''}${body}${cur === 'bug' ? '' : empty}`;   // the plan as it stands comes first
    if (cur === 'request' && window.TribeRequests && pid()) window.TribeRequests.mount(list.querySelector('#ln-req'), { project: pid(), bare: true, onCount: () => {} });
    wireList(list); back();
  }
  const EMPTY = { all: 'Nothing on the Work board yet. Save a chat message to it, or add something to a lane.', request: 'No requests yet. Ask for a change in Messages, like “@flint make the title gold”, or ask for something here.', idea: 'No ideas yet. “What if…” in chat can be saved here.', prompt: 'No prompts yet. Save one that worked, so the tribe can use it too.', plan: 'No plan written yet. Propose the first line of it here.', bug: 'No open bugs.', decision: 'No decisions yet. A vote in chat, “/decide”, or “Let’s go with…” saved from chat lands here.' };
  // Plan: the plan as it stands (the first lines of the vision, the milestones), above the changes proposed to it
  const hasPlan = () => !!(d && d.plan && ((d.plan.goal || []).length || (d.plan.milestones || []).length));
  function planHtml() {
    if (!hasPlan()) return '';
    const p = d.plan, ms = p.milestones || [];
    return `<section class="ln-plan" id="ln-plan" aria-labelledby="ln-plan-h"><div class="ln-pr-head"><span class="eyebrow" id="ln-plan-h">The plan</span><button type="button" class="linkish ln-pr-edit" id="ln-plan-open">${ic('open', 14)}Open the vision</button></div>
      ${(p.goal || []).length ? `<ul class="ln-pr-list" id="ln-plan-goal">${p.goal.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : '<p class="faint ln-plan-none">The vision has no lines yet.</p>'}
      ${ms.length ? `<ol class="ln-ms" id="ln-plan-ms" aria-label="Milestones">${ms.map(m => `<li class="ln-ms-row"><b>${esc(m.version)}</b><span class="ln-ms-t">${esc(m.title)}</span><span class="ln-state">${m.status === 'released' ? 'Released' : m.total ? `${m.done} of ${m.total} tasks done` : 'Planned'}</span></li>`).join('')}</ol>` : ''}</section>`;
  }
  function addHtml(lane) {
    const [label, ph] = ADD[lane], long = lane === 'prompt' || lane === 'plan';
    return `<form class="ln-add" id="ln-add" data-lane="${lane === 'request' ? 'ask' : lane}"><label class="ln-add-l"><span class="eyebrow">${esc(label)}</span>
      <span class="ln-add-row"><input class="input" id="ln-add-t" maxlength="160" placeholder="${esc(ph)}" aria-label="${esc(label)}" autocomplete="off">
      <button type="submit" class="btn primary ln-add-go">${ic('plus', 14)}Add</button></span></label>
      ${long ? `<textarea class="input ln-add-x" id="ln-add-x" rows="2" maxlength="6000" placeholder="${lane === 'prompt' ? 'The prompt itself' : 'Why, in a sentence (optional)'}" aria-label="${lane === 'prompt' ? 'Prompt text' : 'Why'}"></textarea>` : ''}</form>`;
  }
  function rowHtml(x) {
    const f = d && d.flags && d.flags[keyOf(x)];
    const who = x.who || (x.byName ? first(x.byName) : '');
    const sev = x.lane === 'bug' && /^(high|critical)$/.test(x.severity || '') ? (x.severity === 'critical' ? 'Critical' : 'High') : '';
    const meta = (x.card
      ? [`${who || 'Someone'} asked`, x.stage === 'vote' ? `${x.yes} of ${x.needed} needed to approve` : x.approvedBy && x.approvedBy.length ? `${names(x.approvedBy.map(first))} approved` : '', ago(x.stage === 'released' ? x.released || x.at : x.at)]
      : x.open ? [`${who || 'Someone'} asked`, `${x.voted} of ${x.n} voted`, ago(x.at)]
      : x.lane === 'decision' ? [x.counts || '', x.how === 'vote' && who ? `${who} asked` : who, x.milestone ? `milestone ${x.milestone}` : '', ago(x.at)]
      : [who, x.at ? ago(x.at) : '', x.lane === 'prompt' ? `used ${x.used || 0} time${x.used === 1 ? '' : 's'}` : '', sev, x.lane === 'bug' && x.assigneeName ? (x.fixed ? `fixed by ${first(x.assigneeName)}` : `${first(x.assigneeName)} is on it`) : '', x.lane === 'plan' && x.status !== 'proposed' ? `${x.status === 'accepted' ? 'Accepted' : 'Declined'} by ${first(x.decidedByName)}` : '']).filter(Boolean).join(' · ');
    const badge = cur === 'all' ? K.LABEL[x.lane] || '' : '', result = x.lane === 'decision' && !x.open && x.result ? x.result : '';
    const steps = x.card && x.stage === 'vote' && x.steps && x.steps.length ? `<ol class="ln-steps">${x.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : '';
    const menu = menuHtml(x);
    return `<article class="ln-row" role="listitem" data-key="${esc(keyOf(x))}" data-ln="${esc(x.lane)}" data-id="${esc(x.id)}"${x.card ? ` data-stage="${esc(x.stage)}"` : ''}>
      <span class="ln-ico" aria-hidden="true">${ic(ICON[x.lane] || 'list', 16)}</span>
      <div class="ln-main"><b class="ln-t" data-i18n-skip>${esc(x.title)}</b>
        <span class="ln-meta">${badge ? `<span class="ln-lane">${esc(badge)}</span>` : ''}${result ? `<span class="ln-lane ln-result">${esc(result)}</span>` : ''}<span>${esc(meta)}</span>${x.link ? `<button type="button" class="linkish ln-see" data-see="${esc(x.link.channel)}/${esc(x.link.msgId)}">See in chat</button>` : ''}</span>
        ${x.lane === 'prompt' && x.text ? `<p class="ln-text">${esc(String(x.text).slice(0, 220))}</p>` : (x.lane === 'plan' || x.lane === 'decision') && x.text && x.text !== x.title ? `<p class="ln-text">${esc(String(x.text).slice(0, 220))}</p>` : ''}
        ${steps}${f ? flagHtml(f) : ''}</div>
      <div class="ln-acts">${actHtml(x)}${menu ? `<button type="button" class="btn sm ghost ln-more" data-more aria-label="More for ${esc(x.title)}" aria-haspopup="menu">${ic('more', 15)}</button>` : ''}</div></article>`;
  }
  const names = l => (l.length <= 2 ? l.join(' and ') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
  function flagHtml(f) {
    if (f.resolved) return `<p class="ln-flag is-done">${ic('check', 13)}<span>Checked by ${esc(first(f.resolvedByName))}${f.note ? `: ${esc(f.note)}` : ''}</span></p>`;
    return `<p class="ln-flag" data-flag="1">${ic('flag', 13)}<span>${esc(first(f.byName))} asks if this fits our principles: “${esc(f.reason)}”</span>${d.canLead ? `<button type="button" class="linkish ln-resolve" data-resolve>Resolve</button>` : ''}</p>`;
  }
  function actHtml(x) {
    const b = (act, label, primary) => `<button type="button" class="btn sm${primary ? ' primary' : ''}" data-act="${act}">${esc(label)}</button>`;
    const state = t => `<span class="ln-state">${esc(t)}</span>`, canDo = meRole() !== 'spectator' && meRole() !== 'agent';
    if (x.card) {   // a request card from chat: the row says its stage, and the button is the next real step
      if (x.stage === 'vote') return x.canVote ? `<button type="button" class="btn sm" data-act="voteno" aria-pressed="${x.myVote === 'no'}">Not yet</button><button type="button" class="btn sm primary" data-act="voteyes" aria-pressed="${x.myVote === 'yes'}">${x.myVote === 'yes' ? 'Approved' : 'Approve'}</button>` : state('Voting');
      if (x.stage === 'working') return state(`${first(x.helper || 'A helper')} is working on it`) + (x.task ? b('cardtask', 'Open task') : '');
      if (x.stage === 'released') return state('Released') + b('seeit', 'See it');
      return state('Not yet');
    }
    if (x.open) return b('govote', 'Vote in chat', x.canVote && !x.myVote);
    switch (x.lane) {
      case 'task': {
        const t = x.task, T = TK();
        if (!t || !T || !canDo) return b('open', 'Open');
        if (t.status === 'backlog' && !t.assignee && !t.doer) return b('take', 'Take it', true);
        if (t.took && T.mine(t) && t.status === 'doing') return (T.stale(t) ? b('handback', 'Take back') : '') + b('done', 'Done', true);
        if (t.status === 'review' && t.took && T.mine(t)) return b('open', 'Check it', true);
        return b('open', 'Open');
      }
      case 'request': return x.req && x.req.canDecide && x.req.status === 'waiting' ? b('approve', 'Approve', true) : state(x.req && x.req.status === 'changes' ? 'Asked for changes' : 'Waiting');
      case 'ask': return canDo ? b('totask', 'Make a task') : '';
      case 'prompt': return b('use', 'Use', true);
      case 'plan': return x.status === 'proposed' ? (d.canLead ? b('decline', 'Decline') + b('accept', 'Accept', true) : state('Waiting for a lead')) : '';
      case 'bug': return x.fixed ? state('Fixed') : !canDo ? '' : !x.assignee ? (TK() ? b('take', 'Take it', true) : b('fix', 'I’ll fix it', true)) + (d.canLead ? b('assign', 'Assign') : '') : x.assignee === meId() || d.canLead ? b('fixed', 'Fixed', true) : '';
      case 'idea': return x.src === 'proposal' ? b('propvote', 'Vote') : canDo ? b('totask', 'Make a task') : '';
      default: return '';
    }
  }

  // ---------- Overview: the Work board as one dashboard (docs/WORK-BOARD-PLAN.md) ----------
  // One "add anything" line that guesses the kind, a row of counts, what needs *you*, a small card per lane, and what
  // happened lately. The task board stays right under it, so Tasks is still one scroll away.
  const QA = [['task', 'Task'], ['ask', 'Request'], ['bug', 'Bug'], ['idea', 'Idea'], ['decision', 'Decision'], ['prompt', 'Prompt'], ['plan', 'Plan']];
  const IDEA_WORDS = /\bwhat if\b|^\s*idea\b|\bhow about\b|\bmaybe we\b|\bimagine\b|\bwouldn'?t it be\b|\bcould we\b/i;
  let qaKind = 'task', qaPicked = false;
  function qaGuess(t) {
    if (!String(t || '').trim()) return 'task';
    const g = K.guess(t).lane;
    return g === 'idea' && !IDEA_WORDS.test(t) ? 'task' : g;
  }
  const allTasks = () => { try { return (window.TribeTasks && window.TribeTasks.all ? window.TribeTasks.all() : []).filter(t => t.status !== 'archived'); } catch { return []; } };
  const week = iso => { const t = Date.parse(iso || ''); return t && Date.now() - t < 7 * 86400000; };
  const canAct = () => meRole() !== 'spectator' && meRole() !== 'agent';
  function needsYou() {
    if (!d) return [];
    const me = meId(), out = [];
    items('request').forEach(x => { if (x.card && x.stage === 'vote' && x.canVote && !x.myVote) out.push(x); else if (x.req && x.req.canDecide && x.req.status === 'waiting') out.push(x); });
    items('decision').forEach(x => { if (x.open && x.canVote && !x.myVote) out.push(x); });
    items('bug').forEach(x => { if (!x.fixed && canAct() && (!x.assignee || x.assignee === me)) out.push(x); });
    if (d.canLead) items('plan').forEach(x => { if (x.status === 'proposed') out.push(x); });
    // your tasks, and what your AI finished (check it) or has gone quiet on (take it back?)
    const T = TK(), finished = t => t.status === 'review' && t.took && t.took.by === me && (t.took.how === 'ai' || t.took.how === 'tribe');
    tasks().forEach(t => { if ((t.assignee && t.assignee === me) || (T && t.took && t.took.by === me && (finished(t) || T.stale(t)))) out.push(items('task').find(x => x.id === t.id)); });
    const t = x => Date.parse(x.at || '') || 0;
    return out.filter(Boolean).sort((a, b) => t(a) - t(b));   // what has waited longest first
  }
  const KIND = { task: 'Task', request: 'Request', ask: 'Request', bug: 'Bug', idea: 'Idea', decision: 'Vote', prompt: 'Prompt', plan: 'Plan' };
  function dRow(x, withAct) {
    const who = x.who || (x.byName ? first(x.byName) : '');
    const meta = [x.card && x.stage === 'vote' ? `${x.yes} of ${x.needed} approve` : x.open ? `${x.voted} of ${x.n} voted` : x.lane === 'decision' && x.result ? x.result : '', who, x.at ? ago(x.at) : ''].filter(Boolean).join(' · ');
    return `<div class="ln-row ln-drow" data-key="${esc(keyOf(x))}" data-ln="${esc(x.lane)}"><span class="ln-dot" aria-hidden="true"></span>
      ${withAct ? `<span class="ln-kind">${esc(x.open ? 'Vote' : KIND[x.lane] || '')}</span>` : ''}<span class="ln-dt" data-i18n-skip>${esc(x.title)}</span><span class="ln-dm">${esc(meta)}</span>
      ${withAct ? `<span class="ln-acts">${actHtml(x)}</span>` : ''}</div>`;
  }
  function dCard(k, label, rows, open, foot) {
    const add = QA.some(([q]) => q === k || (k === 'request' && q === 'ask')) && d.canAdd && canAct();
    return `<section class="ln-card" data-card="${k}" aria-labelledby="ln-card-${k}"><header class="ln-card-h"><span class="ln-card-i" aria-hidden="true">${ic(ICON[k], 14)}</span>
      <h3 id="ln-card-${k}">${esc(label)}</h3>${open != null ? `<b class="ln-n${open ? '' : ' is-zero'}">${open}</b>` : ''}
      ${add ? `<button type="button" class="btn sm ghost ln-card-add" data-qa="${k === 'request' ? 'ask' : k}" aria-label="${esc(addTo(label))}">${ic('plus', 14)}</button>` : ''}</header>
      ${rows.length ? `<div class="ln-card-list">${rows.map(x => dRow(x)).join('')}</div>` : `<p class="faint ln-card-none">${esc(foot[1])}</p>`}
      <button type="button" class="linkish ln-card-all" data-go="${k}">${esc(foot[0])}</button></section>`;
  }
  function dashBody() {
    if (!d) return `<p class="faint ln-none">${NONE()}</p>`;
    const at = allTasks(), open = at.filter(t => t.status !== 'done'), nobody = open.filter(t => t.status === 'backlog' && !t.assignee).length;
    const doing = open.filter(t => t.status === 'doing').length, review = open.filter(t => t.status === 'review').length, doneWk = at.filter(t => t.status === 'done' && week(t.updated)).length;
    const req = items('request'), bugs = items('bug'), dec = items('decision'), need = needsYou();
    const voting = req.filter(x => x.card && x.stage === 'vote').length + dec.filter(x => x.open).length;
    const shipped = doneWk + req.filter(x => x.card && x.stage === 'released' && week(x.released || x.at)).length + bugs.filter(x => x.fixed && week(x.at)).length;
    const openBugs = bugs.filter(x => !x.fixed).length;
    const stat = (n, label, go, cls = '') => `<button type="button" class="ln-stat${cls}" data-go="${go}"><b>${n}</b><span>${esc(label)}</span></button>`;
    const pct = n => (open.length + doneWk ? Math.round(100 * n / (open.length + doneWk)) : 0);
    const lately = items('all').filter(x => x.at).slice(0, 5);
    const stages = x => (OPEN[x.lane] ? OPEN[x.lane](x) : true);
    const top = (xs, n = 4) => xs.filter(stages).concat(xs.filter(x => !stages(x))).slice(0, n);
    return `<div class="ln-stats" role="group" aria-label="At a glance">
        ${stat(need.length, 'Need you', 'needs', need.length ? ' is-hot' : '')}${stat(open.length, 'Open tasks', 'task')}
        ${stat(voting, 'Being voted on', 'decision')}${stat(openBugs, openBugs === 1 ? 'Open bug' : 'Open bugs', 'bug', openBugs ? ' is-bug' : '')}${stat(shipped, 'Finished this week', 'task', shipped ? ' is-done' : '')}</div>
      <section class="ln-card ln-needs" id="ln-needs" aria-labelledby="ln-needs-h"><header class="ln-card-h"><span class="ln-card-i" aria-hidden="true">${ic('bell', 14)}</span><h3 id="ln-needs-h">Needs you</h3><b class="ln-n${need.length ? '' : ' is-zero'}">${need.length}</b><span class="faint ln-card-sub">Longest waiting first</span></header>
        ${need.length ? `<div class="ln-card-list">${need.slice(0, 8).map(x => dRow(x, true)).join('')}</div>` : '<p class="faint ln-card-none">Nothing is waiting on you. Nice.</p>'}</section>
      <div class="ln-grid">
        <section class="ln-card" data-card="task" aria-labelledby="ln-card-task"><header class="ln-card-h"><span class="ln-card-i" aria-hidden="true">${ic('tasks', 14)}</span><h3 id="ln-card-task">Tasks</h3><b class="ln-n${open.length ? '' : ' is-zero'}">${open.length}</b></header>
          <div class="ln-bar" role="img" aria-label="${[['{n} to do', open.length - doing - review], ['{n} in progress', doing], ['{n} waiting for review', review], ['{n} done this week', doneWk]].map(([s, n]) => tx(s, { n })).join(', ')}"><span class="is-need" style="width:${pct(open.length - doing - review)}%"></span><span class="is-doing" style="width:${pct(doing)}%"></span><span class="is-review" style="width:${pct(review)}%"></span><span class="is-done" style="width:${pct(doneWk)}%"></span></div>
          <p class="ln-bar-key"><span>${open.length - doing - review} to do</span><span>${doing} in progress</span><span>${review} in review</span><span>${doneWk} done this week</span></p>
          ${open.length ? `<div class="ln-card-list">${items('task').slice(0, 4).map(x => dRow(x)).join('')}</div>` : '<p class="faint ln-card-none">No open tasks.</p>'}
          <button type="button" class="linkish ln-card-all" data-go="task">Open the task board</button></section>
        ${dCard('request', 'Requests', top(req), count('request'), ['Open all requests', 'No requests yet.'])}
        ${dCard('bug', 'Bugs', top(bugs), openBugs, ['Open all bugs', 'No open bugs.'])}
        ${dCard('decision', 'Decisions', dec.slice(0, 4), dec.filter(x => x.open).length, ['Open all decisions', 'No decisions yet.'])}
        ${dCard('plan', 'Plan', top(items('plan')), count('plan'), ['Open the plan', 'No plan written yet.'])}
        ${dCard('idea', 'Ideas', items('idea').slice(0, 4), count('idea'), ['Open all ideas', 'No ideas yet.'])}
        ${dCard('prompt', 'Prompts', items('prompt').slice(0, 4), count('prompt'), ['Open all prompts', 'No prompts saved yet.'])}
        <section class="ln-card" data-card="lately" aria-labelledby="ln-card-lately"><header class="ln-card-h"><span class="ln-card-i" aria-hidden="true">${ic('clock', 14)}</span><h3 id="ln-card-lately">Lately</h3></header>
          ${lately.length ? `<div class="ln-card-list">${lately.map(x => dRow(x)).join('')}</div>` : '<p class="faint ln-card-none">Nothing yet.</p>'}
          <button type="button" class="linkish ln-card-all" data-go="all">See everything</button></section>
        <section class="ln-card" data-card="store" aria-labelledby="ln-card-store"><header class="ln-card-h"><span class="ln-card-i" aria-hidden="true">${ic('shelf', 14)}</span><h3 id="ln-card-store">Storehouse</h3></header>
          <p class="faint ln-card-none">Every released version: who asked, who approved, who built it.</p>
          <button type="button" class="linkish ln-card-all" data-go="store">Open the storehouse</button></section>
      </div>
      <h2 class="eyebrow ln-tasks-h">The task board</h2>`;
  }
  function qaHtml() {
    if (!d || !d.canAdd || !canAct()) return '';
    return `<form class="ln-qa" id="ln-qa" autocomplete="off"><span class="ln-qa-i" aria-hidden="true">${ic('plus', 16)}</span>
      <input class="ln-qa-in" id="ln-qa-in" maxlength="160" placeholder="Add anything: a task, a bug, an idea, a request…" aria-label="Add anything to the Work board">
      <span class="ln-qa-kinds" role="radiogroup" aria-label="Save as">${QA.map(([k, l]) => `<button type="button" class="ln-qa-k" role="radio" data-k="${k}" aria-checked="${k === qaKind}">${esc(l)}</button>`).join('')}</span>
      <button type="submit" class="btn primary ln-qa-go">Add</button></form>`;
  }
  function setQa(form, k, picked) {
    qaKind = k; if (picked != null) qaPicked = picked;
    form.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.k === k)));
  }
  function drawDash(box) {
    if (!box.querySelector('#ln-dash-add')) box.innerHTML = '<div id="ln-dash-add"></div><div id="ln-dash-body"></div>';
    const addBox = box.querySelector('#ln-dash-add'), qh = qaHtml();
    if (addBox.__h !== qh && !(addBox.contains(document.activeElement) && addBox.firstChild)) { addBox.__h = qh; addBox.innerHTML = qh; wireQa(addBox.querySelector('#ln-qa')); }
    const body = box.querySelector('#ln-dash-body'), bh = dashBody();
    if (body.__h !== bh) { body.__h = bh; body.innerHTML = bh; wireDash(body); }
  }
  function wireQa(f) {
    if (!f) return;
    const inp = f.querySelector('#ln-qa-in');
    inp.oninput = () => { if (!qaPicked) setQa(f, qaGuess(inp.value)); if (!inp.value.trim()) setQa(f, 'task', false); };
    f.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { setQa(f, b.dataset.k, true); inp.focus(); });
    f.onsubmit = async e => {
      e.preventDefault();
      const title = inp.value.trim(); if (!title) return inp.focus();
      const go = f.querySelector('.ln-qa-go'); go.disabled = true;
      try {
        if (qaKind === 'task') { await window.TribeTasks.create(title, 'backlog'); toast('Added to Tasks.'); }
        else { const r = await C.api('/lanes/items', { method: 'POST', body: { lane: qaKind, title } }); toast(r.say || 'Added.'); }
        inp.value = ''; setQa(f, 'task', false); sig = ''; await load();
      } catch (err) { toast(err.message, 'err'); }
      go.disabled = false; inp.focus();
    };
  }
  function wireDash(body) {
    body.querySelectorAll('[data-go]').forEach(b => b.onclick = () => {
      const k = b.dataset.go;
      if (k === 'needs') { const n = body.querySelector('#ln-needs'); if (n) n.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
      setLane(k);
    });
    body.querySelectorAll('[data-qa]').forEach(b => b.onclick = () => { const f = $('#ln-qa'); if (!f) return; setQa(f, b.dataset.qa, true); const i = f.querySelector('#ln-qa-in'); i.focus(); });
    body.querySelectorAll('.ln-drow').forEach(row => {
      const x = items('all').concat(items('bug'), items('request'), items('plan')).find(i => keyOf(i) === row.dataset.key); if (!x) return;
      row.querySelectorAll('[data-act]').forEach(b => b.onclick = () => act(b.dataset.act, x, b));
      const t = row.querySelector('.ln-dt'); if (t && !row.querySelector('[data-act]')) { row.classList.add('is-link'); row.tabIndex = 0; row.setAttribute('role', 'button'); row.setAttribute('aria-label', `${KIND[x.lane] || ''}: ${x.title}`); const open = () => (x.lane === 'task' ? act('open', x) : setLane(x.lane === 'ask' ? 'request' : x.lane)); row.onclick = open; row.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }; }
    });
  }

  // ---------- wiring ----------
  function setLane(k) {
    if (!LANES.some(([x]) => x === k)) return;
    cur = k; lsSet(LKEY, k); sig = '';
    const run = () => { draw(); const c = document.querySelector(`#ln-chips [data-lane="${k}"]`); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
    window.TribeMotion && window.TribeMotion.swap ? window.TribeMotion.swap(run) : run();
    if (k === 'task' && window.TribeTasks && window.TribeTasks.render) try { window.TribeTasks.render(); } catch {}
  }
  function wireTop(top) {
    top.querySelectorAll('[data-lane]').forEach(b => b.onclick = () => setLane(b.dataset.lane));
    const tl = top.querySelector('#ln-chips');
    if (tl) tl.onkeydown = e => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; const bs = [...tl.querySelectorAll('[data-lane]')], i = bs.indexOf(document.activeElement); if (i < 0) return; const n = bs[(i + (e.key === 'ArrowRight' ? 1 : -1) + bs.length) % bs.length]; n.focus(); e.preventDefault(); };
    const ed = top.querySelector('#ln-pr-edit'); if (ed) ed.onclick = () => editPrinciples(top);
  }
  const show = v => window.TribeApp && window.TribeApp.show && window.TribeApp.show(v);
  function editPrinciples(top) {
    const box = top.querySelector('#ln-principles'); if (!box || box.querySelector('#ln-pr-form')) return;
    const text = (d.principles && d.principles.text) || '';
    box.querySelector('#ln-pr-text').outerHTML = `<form id="ln-pr-form" class="ln-pr-form"><textarea class="input" id="ln-pr-in" rows="5" maxlength="1200" aria-label="Our principles, one per line">${esc(text)}</textarea>
      <p class="faint ln-pr-hint">One per line. Short and plain. Agents read these too.</p>
      <div class="ln-pr-btns"><button type="button" class="btn" id="ln-pr-no">Cancel</button><button type="submit" class="btn primary" id="ln-pr-save">Save</button></div></form>`;
    const f = box.querySelector('#ln-pr-form'), inp = f.querySelector('#ln-pr-in'); inp.focus();
    box.querySelector('#ln-pr-edit').hidden = true;
    f.querySelector('#ln-pr-no').onclick = () => { f.remove(); top.__h = ''; draw(); };
    f.onsubmit = async e => {
      e.preventDefault();
      try { const r = await C.api('/lanes/principles', { method: 'PUT', body: { text: inp.value } }); d.principles = r.principles; f.remove(); top.__h = ''; draw(); toast('Principles saved. Agents read them too.'); }
      catch (err) { toast(err.message, 'err'); }
    };
  }
  function wireList(list) {
    const add = list.querySelector('#ln-add');
    if (add) add.onsubmit = async e => {
      e.preventDefault();
      const t = add.querySelector('#ln-add-t'), x = add.querySelector('#ln-add-x'), lane = add.dataset.lane; if (!t.value.trim()) return t.focus();
      const body = { lane, title: t.value.trim() }; if (x) { if (lane === 'prompt') body.text = x.value; else body.why = body.text = x.value; }
      try { const r = await C.api('/lanes/items', { method: 'POST', body }); toast(r.say || 'Added.'); t.value = ''; if (x) x.value = ''; await load(); const n = $('#ln-add-t'); if (n) n.focus(); }
      catch (err) { toast(err.message, 'err'); }
    };
    const po = list.querySelector('#ln-plan-open'); if (po) po.onclick = () => show('board');   // the vision lives on the Approval board
    list.querySelectorAll('.ln-row').forEach(row => {
      const x = items(cur).find(i => keyOf(i) === row.dataset.key) || items('all').find(i => keyOf(i) === row.dataset.key); if (!x) return;
      row.querySelectorAll('[data-act]').forEach(b => b.onclick = () => act(b.dataset.act, x, b));
      const see = row.querySelector('[data-see]'); if (see) see.onclick = () => { const [ch, id] = see.dataset.see.split('/'); jump(ch, id); };
      const more = row.querySelector('[data-more]'); if (more) more.onclick = () => moreMenu(x, more);
      const rs = row.querySelector('[data-resolve]'); if (rs) rs.onclick = () => resolve(x);
    });
  }
  async function act(a, x, btn) {
    if (btn) btn.disabled = true;
    try {
      if (a === 'open') { window.TribeTasks && window.TribeTasks.open && (setLane('task'), window.TribeTasks.open(x.id)); return; }
      if (a === 'approve') { await C.api(`/projects/${encodeURIComponent(pid())}/living/waiting/${encodeURIComponent(x.id)}/approve`, { method: 'POST', body: { note: '' } }); toast('Added to the main version.'); }
      // a request card: the same vote as its card in chat (server/votes.js); pressing your own choice again takes it back
      if (a === 'voteyes' || a === 'voteno') { const r = await C.api(`/chat/${encodeURIComponent(x.link.channel)}/vote/${encodeURIComponent(x.id)}/cast`, { method: 'POST', body: { option: a === 'voteyes' ? 'yes' : 'no' } }); const v = (r.message || {}).vote || {}; toast(v.status === 'passed' ? 'Approved. It is being worked on.' : v.status === 'failed' ? 'The group said not yet.' : (v.ballots || {})[meId()] ? 'Your vote is in.' : 'Your vote is taken back.'); }
      if (a === 'cardtask') { if (window.TribeTasks && window.TribeTasks.open) { setLane('task'); window.TribeTasks.open(x.task.id); } return; }
      if (a === 'seeit') { if (btn) btn.disabled = false; const Pv = window.TribePreview; if (Pv && Pv.open) { Pv.open(); setTimeout(() => { try { Pv.refresh(); } catch {} }, 300); } else show('preview'); return; }
      if (a === 'govote') { if (btn) btn.disabled = false; return jump(x.link.channel, x.link.msgId); }
      if (a === 'propvote') { if (btn) btn.disabled = false; return show('board'); }
      if (a === 'fixed') { await C.api(`/bugs/${encodeURIComponent(x.id)}`, { method: 'PATCH', body: { status: 'resolved' } }); toast('Marked as fixed.'); }
      if (a === 'use') {
        const text = x.text || x.title;
        try { await navigator.clipboard.writeText(text); } catch { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch {} ta.remove(); }
        window.__lnCopied = text;
        await C.api(`/lanes/items/${encodeURIComponent(x.id)}/use`, { method: 'POST', body: {} });
        toast('Copied. Paste it into your AI.');
      }
      if (a === 'accept' || a === 'decline') { await C.api(`/lanes/items/${encodeURIComponent(x.id)}/${a}`, { method: 'POST', body: {} }); toast(a === 'accept' ? 'Accepted. The plan and the vision now include it.' : 'Declined.'); }
      if (a === 'take') { if (btn) btn.disabled = false; const T = TK(), o = { onDone: () => { sig = ''; load(); } }; return x.lane === 'bug' ? T.openBug(x, o) : T.open(x.task, o); }
      if (a === 'handback') { if (btn) btn.disabled = false; return TK().handBack(x.task, { onDone: () => { sig = ''; load(); } }); }
      if (a === 'done') { await C.api(`/tasks/${encodeURIComponent(x.id)}`, { method: 'PATCH', body: { status: 'review' } }); toast('Done. It is waiting for review.'); if (window.TribeTasks && window.TribeTasks.load) window.TribeTasks.load(); }
      if (a === 'fix') { await C.api(`/bugs/${encodeURIComponent(x.id)}`, { method: 'PATCH', body: { assignee: 'me', status: 'progress' } }); toast('It is yours. Good luck.'); }
      if (a === 'assign') { if (btn) btn.disabled = false; return pickPerson(x); }
      if (a === 'totask') {
        await C.api('/tasks', { method: 'POST', body: { title: x.title, body: x.text ? String(x.text).slice(0, 1000) : undefined } });
        // it is a task now, so it leaves this lane: an idea is answered "yes" in the suggestion queue, a saved ask is taken off
        try { if (x.lane === 'ask') await C.api(`/lanes/items/${encodeURIComponent(x.id)}`, { method: 'DELETE' }); else if (x.src === 'suggest') await C.api(`/projects/${encodeURIComponent(pid())}/suggest/feedback`, { method: 'POST', body: { id: x.id, verdict: 'yes', kind: 'idea', title: x.title } }); } catch {}
        toast('Made it a task. It is in Tasks now.'); if (window.TribeTasks && window.TribeTasks.load) window.TribeTasks.load();
      }
    } catch (e) { toast(e.message, 'err'); if (btn) btn.disabled = false; return; }
    sig = ''; await load();
  }
  function pickPerson(x) {
    const ppl = ((C.state() || {}).members || []).filter(m => m.role !== 'spectator').slice(0, 12);
    const sh = window.TribeUI.sheet({ kind: 'decision', eyebrow: 'Bugs', title: `Who fixes “${x.title}”?`, id: 'ln-assign',
      body: `<div class="ln-people">${ppl.map(p => `<button type="button" class="btn ln-person" data-to="${esc(p.id)}">${esc(p.name)}</button>`).join('')}</div>` });
    sh.el.querySelectorAll('[data-to]').forEach(b => b.onclick = async () => {
      try { await C.api(`/bugs/${encodeURIComponent(x.id)}`, { method: 'PATCH', body: { assignee: b.dataset.to } }); sh.close(); toast(`Given to ${first(b.textContent)}.`); sig = ''; load(); } catch (e) { toast(e.message, 'err'); }
    });
  }
  function closePop() { const m = $('#ln-pop'); if (m) m.remove(); }
  // what the row's "more" menu holds; a row with nothing in it gets no button
  function menuHtml(x) {
    const own = x.by === meId(), canRm = ['prompt', 'plan', 'ask'].includes(x.lane) && !x.card && (own || (d && d.canLead));
    const f = d && d.flags && d.flags[keyOf(x)];
    return `${meRole() !== 'spectator' && (!f || f.resolved) ? `<button type="button" role="menuitem" data-m="flag">${ic('flag', 14)}Doesn’t fit our principles?</button>` : ''}${x.link ? `<button type="button" role="menuitem" data-m="see">${ic('chat', 14)}See in chat</button>` : ''}${x.lane === 'prompt' ? `<button type="button" role="menuitem" data-m="use">${ic('copy', 14)}Copy for my AI</button>` : ''}${canRm ? `<button type="button" role="menuitem" data-m="rm" class="danger">${ic('delete', 14)}Remove</button>` : ''}`;
  }
  function moreMenu(x, anchor) {
    closePop();
    const m = document.createElement('div'); m.id = 'ln-pop'; m.className = 'ln-pop'; m.setAttribute('role', 'menu');
    m.innerHTML = menuHtml(x);
    if (!m.querySelector('button')) return;
    document.body.appendChild(m);
    const r = anchor.getBoundingClientRect();
    m.style.top = Math.max(8, Math.min(innerHeight - m.offsetHeight - 8, r.bottom + 4)) + 'px';
    m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.right - m.offsetWidth)) + 'px';
    m.querySelector('button').focus();
    m.onclick = async e => {
      const b = e.target.closest('[data-m]'); if (!b) return; closePop();
      if (b.dataset.m === 'flag') return flagIt(x);
      if (b.dataset.m === 'see') return jump(x.link.channel, x.link.msgId);
      if (b.dataset.m === 'use') return act('use', x);
      if (b.dataset.m === 'rm') { try { await C.api(`/lanes/items/${encodeURIComponent(x.id)}`, { method: 'DELETE' }); toast('Removed.'); sig = ''; load(); } catch (err) { toast(err.message, 'err'); } }
    };
    setTimeout(() => document.addEventListener('click', function off(ev) { if (!ev.target.closest('#ln-pop')) { closePop(); document.removeEventListener('click', off, true); } }, true), 0);
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#ln-pop')) closePop(); });
  function flagIt(x) {
    const sh = window.TribeUI.sheet({ kind: 'decision', eyebrow: 'Our principles', title: 'Doesn’t fit our principles?', id: 'ln-flag-sheet',
      body: `<p class="faint ln-flag-what">“${esc(x.title)}”</p><label class="ln-flag-l"><span class="faint">Why might it not fit?</span><input class="input" id="ln-flag-in" maxlength="300" placeholder="It adds a second way to do the same thing" autocomplete="off"></label>`,
      foot: '<button type="button" class="btn" id="ln-flag-no">Cancel</button><button type="button" class="btn primary" id="ln-flag-go">Flag it</button>' });
    const inp = sh.el.querySelector('#ln-flag-in');
    const go = async () => {
      if (!inp.value.trim()) return inp.focus();
      try { await C.api('/lanes/flag', { method: 'POST', body: { key: keyOf(x), reason: inp.value.trim(), title: x.title } }); sh.close(); toast('Flagged. A lead will look at it.'); sig = ''; load(); } catch (e) { toast(e.message, 'err'); }
    };
    sh.el.querySelector('#ln-flag-go').onclick = go; sh.el.querySelector('#ln-flag-no').onclick = () => sh.close();
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go(); } };
  }
  function resolve(x) {
    const f = (d.flags || {})[keyOf(x)] || {};
    const sh = window.TribeUI.sheet({ kind: 'decision', eyebrow: 'Our principles', title: 'Resolve this flag', id: 'ln-resolve-sheet',
      body: `<p class="faint ln-flag-what">“${esc(x.title)}”: ${esc(f.reason || '')}</p><label class="ln-flag-l"><span class="faint">A note for the tribe (optional)</span><input class="input" id="ln-res-in" maxlength="300" placeholder="It fits: it replaces the old way" autocomplete="off"></label>`,
      foot: '<button type="button" class="btn" id="ln-res-no">Cancel</button><button type="button" class="btn primary" id="ln-res-go">Resolve</button>' });
    const go = async () => {
      try { await C.api('/lanes/flag/resolve', { method: 'POST', body: { key: keyOf(x), note: sh.el.querySelector('#ln-res-in').value.trim() } }); sh.close(); toast('Resolved.'); sig = ''; load(); } catch (e) { toast(e.message, 'err'); }
    };
    sh.el.querySelector('#ln-res-go').onclick = go; sh.el.querySelector('#ln-res-no').onclick = () => sh.close();
  }
  // back to the message a saved item came from
  function jump(ch, id) {
    const A = window.TribeApp; if (!A) return;
    A.show('chat');
    if (ch && ch !== 'general' && window.TribeDM && window.TribeDM.openChannel) try { window.TribeDM.openChannel(ch); } catch {}
    let n = 0;
    (function find() {
      const el = document.querySelector(`.chat:not(.hidden) .msg[data-id="${CSS.escape(id)}"], #chat-list .msg[data-id="${CSS.escape(id)}"]`);
      if (el) { el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1400); return; }
      if (++n < 20) setTimeout(find, 120); else toast('That message is further back than what is loaded.');
    })();
  }

  // ---------- Save to board ----------
  // msg: { id, channel, text }. Saves in one tap: the guessed lane is the primary button, every other lane a chip.
  function saveFrom(msg) {
    return new Promise(resolveP => {
      const g = K.guess(msg.text || '');
      let done = false;
      const others = K.SAVE.filter(l => l !== g.lane);
      const sh = window.TribeUI.sheet({ kind: 'decision', eyebrow: 'Save to board', title: 'Save this message', id: 'ln-save',
        body: `<div class="ln-save"><blockquote class="ln-quote">${esc(String(msg.text || '').slice(0, 300))}</blockquote>
          <label class="ln-save-l"><span class="faint">Title</span><input class="input" id="ln-save-t" maxlength="160" value="${esc(g.title)}" autocomplete="off"></label>
          <button type="button" class="btn primary ln-save-go" data-save="${g.lane}" id="ln-save-go">${ic(ICON[g.lane], 15)}Save to ${esc(K.LABEL[g.lane])}</button>
          <div class="ln-save-or"><span class="faint">Or save to</span><div class="ln-save-chips">${others.map(l => `<button type="button" class="ln-chip" data-save="${l}">${ic(ICON[l], 14)}<span>${esc(K.LABEL[l])}</span></button>`).join('')}</div></div></div>`,
        onClose: () => { if (!done) resolveP({ say: 'Not saved.' }); } });
      sh.el.querySelectorAll('[data-save]').forEach(b => b.onclick = async () => {
        sh.el.querySelectorAll('[data-save]').forEach(x => { x.disabled = true; });
        try {
          const r = await C.api('/lanes/save', { method: 'POST', body: { channel: msg.channel || 'general', msgId: msg.id, lane: b.dataset.save, title: sh.el.querySelector('#ln-save-t').value.trim() } });
          done = true; sh.close(); toast(r.say || 'Saved to the Work board.'); sig = ''; if (document.body.dataset.view === 'tasks') load(); else d = null;
          resolveP({ say: r.say || 'Saved to the Work board.', lane: r.lane });
        } catch (e) { toast(e.message, 'err'); sh.el.querySelectorAll('[data-save]').forEach(x => { x.disabled = false; }); }
      });
    });
  }
  // the message ••• menu (chatx.js)
  const menuItems = (m, ch) => m && m.text && !m.enc && !m.vote && !/^dm-/.test(String(ch || '')) && meRole() !== 'spectator' && meRole() !== 'agent' ? `<button role="menuitem" data-act="lane-save">${ic('pin', 15)}Save to board</button>` : '';
  const menuAct = (act, m, ch) => { if (act === 'lane-save') return saveFrom({ id: m.id, channel: ch, text: m.text }); };
  (function reg(n = 0) {
    if (window.TribeChatSense && window.TribeChatSense.register) { window.TribeChatSense.register('board', { run: msg => saveFrom(msg) }); return; }
    if (n < 50) setTimeout(() => reg(n + 1), 200);
  })();

  // ---------- live ----------
  const visible = () => document.body.dataset.view === 'tasks';
  if (C.on) {
    // a vote or a request card changing in chat changes Requests and Decisions too
    C.on('ws', m => { if (!m || !visible()) return; if (['lanes', 'bug', 'suggest', 'proposal', 'living', 'task', 'tasks', 'task-removed', 'milestones', 'vision'].includes(m.type) || ((m.type === 'chat-update' || m.type === 'chat') && m.message && m.message.vote)) { clearTimeout(load.t); load.t = setTimeout(load, 300); } });
    C.on('project', () => { if (of !== pid()) clear(); if (visible()) setTimeout(load, 200); });
    // back again: what changed meanwhile. Not reached yet: what this device last saw, or why there is nothing
    let was = ''; C.on('status', ({ status }) => { if (visible() && (status === 'online' ? was !== 'online' : !d)) { clearTimeout(load.t); load.t = setTimeout(load, 300); } was = status; });
  }
  // a reload that lands straight on the Work board can show it before this file is ready: draw once we are connected
  (function boot(n = 0) { if (visible() && on()) { if (!d) load(); return; } if (n < 100) setTimeout(() => boot(n + 1), 200); })();
  window.TribeLanes = { load, lane: k => (k ? setLane(k) : cur), needsYou, saveFrom, menuItems, menuAct, data: () => d, jump };
})();
