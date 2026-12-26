// One page per agent (docs/AGENTS-AREA.md): what it is doing, what it needs from you, what comes next, what it changed,
// what it did lately, a box to talk to it, and its settings. The same page everywhere: on Agents it takes the place of
// Working on in the side panel (officefull.js, a bottom sheet on phones), next to a chat it opens in the right panel.
// It reads what the tribe already keeps: the fleet row (server/agentshub.js), its changes (server/aichanges.js), the
// reviews it asked for, and your private thread with it (agentyoke.js). Every action uses the route that thing has.
//   window.TribeAgentView = { open(id, { project, go }), close(), isOpen(), decide(ask, what, note), noteForm(ask), titleOf(change), openTask(id), STATE }
//     decide  an answer to something an agent asks: { approval?, key?, project? }, 'approve' | 'deny' | 'changes' (with a note)
(function () {
  'use strict';
  const C = window.TribeClient;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = (s, v) => { let t = window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) || s : s; if (v) for (const k in v) t = t.split('{' + k + '}').join(v[k]); return t; };
  const ico = (n, s = 16) => (window.TribeIcons && window.TribeIcons.svg ? window.TribeIcons.svg(n, s) : '');
  const toast = (m, k, a) => window.TribeApp && window.TribeApp.toast && window.TribeApp.toast(m, k, a);
  const enc = encodeURIComponent;
  const short = n => String(n || '').split(' · ')[0];
  const ago = iso => { const s = (Date.now() - Date.parse(iso)) / 1000; if (!Number.isFinite(s)) return ''; if (s < 90) return T('now'); if (s < 3600) return T('{n} min ago', { n: Math.round(s / 60) }); if (s < 86400) return T('{n} h ago', { n: Math.round(s / 3600) }); return T('{n} d ago', { n: Math.round(s / 86400) }); };
  const kfmt = n => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
  const clean = t => String(t || '').replace(/\btask\/t-[\w-]+/gi, '').replace(/^Claimed\s+/i, 'Working on ').replace(/\s{2,}/g, ' ').trim();
  const STATE = { in: 'Went in', waiting: 'Waiting for an OK', back: 'Sent back', clash: 'Needs a person', undone: 'Undone' };

  let st = null, seq = 0;   // the page that is open: { id, project, host, where: 'side' | 'panel', d, note, drafts }

  // A change its agent said nothing about is told by its files.
  function titleOf(c) {
    const n = (c.names || []).map(f => String(f).split('/').pop()); if (!c.bare || !n.length) return c.title || T('A change');
    return n.length < 3 && n.length === c.files ? T('Wants to change {files}', { files: n.join(', ') }) : T('Wants to change {files} and {n} more', { files: n[0], n: Math.max(1, (c.files || n.length) - 1) });
  }

  // ---------- answering an agent ----------
  // Changes that wait have a key: approving adds them, asking for changes sends the note back to the agent. Anything
  // else an agent asks is an approval: a question goes back with your words.
  async function decide(ask, what, note) {
    const project = ask.project || undefined, text = String(note || '').trim();
    if (what === 'changes' && !text) throw new Error(T(ask.key ? 'Say what to change first.' : 'Write your question first.'));
    if (ask.key) {
      const pid = ask.project || (C.project && C.project()) || (C.lastProject && C.lastProject());
      const r = await C.api(`/projects/${enc(pid)}/living/waiting/${enc(ask.key)}/${what === 'approve' ? 'approve' : 'changes'}`, { method: 'POST', body: text ? { note: text } : {}, project });
      if (r && r.conflict) { if (window.TribeVersions) window.TribeVersions.open(pid, { waiting: ask.key }); throw new Error(T('It touches lines that changed since. Pick what to keep.')); }
      return r;
    }
    return what !== 'changes' ? C.api(`/approvals/${enc(ask.approval)}/${what === 'deny' ? 'deny' : 'approve'}`, { method: 'POST', body: {}, project }) : C.api(`/approvals/${enc(ask.approval)}/question`, { method: 'POST', body: { text }, project });
  }
  const DONE = { approve: 'Approved', deny: 'Denied', changes: 'Sent. It can change it and ask again.', ask: 'Sent. Its answer comes back to you.' };
  // the one line that opens under "Ask for changes" or "Ask something" (also in Working on and in Changes)
  const noteForm = (attrs = '', ask = false) => `<form class="agv-note" ${attrs}><input class="input" maxlength="300" autocomplete="off" placeholder="${esc(T(ask ? 'What do you want to know?' : 'What should be different?'))}" aria-label="${esc(T(ask ? 'What do you want to know?' : 'What should be different?'))}"><button class="btn sm primary">${esc(T('Send'))}</button></form>`;

  // ---------- what the page shows ----------
  function statusOf(a) {
    if (a.status === 'paused') return ['paused', T('Paused')];
    if (a.status === 'working') return ['working', T('Working')];
    if (a.status === 'idle') return ['idle', a.queue && a.queue.length ? T('Here, about to start') : T('Ready for work')];
    return ['offline', a.lastSeen ? T('Away, last here {ago}', { ago: ago(a.lastSeen) }) : T('Not connected yet')];
  }
  const sec = (id, title, inner, extra = '') => `<section class="agv-sec" id="agv-${id}"><header class="agv-h"><h3>${esc(T(title))}</h3>${extra}</header>${inner}</section>`;
  const quiet = s => `<p class="agv-quiet">${esc(T(s))}</p>`;
  const face = a => { const L = window.TribeOfficeLooks, u = L && L.faceUrl ? L.faceUrl(a.id) : null; if (u) return `<img src="${esc(u)}" alt="">`; const H = window.TribeAgentsHub; return H && H.glyph ? H.glyph(a.kind, 22) : ico('agent', 22); };

  function headHtml(a, d) {
    const [cls, word] = statusOf(a), steer = a.yours || d.host;
    const whose = a.yours ? T('Yours') : T('{name}\'s', { name: String(a.ownerName || '').split(' ')[0] });
    const ctl = !steer || a.status === 'offline' ? '' : a.status === 'paused' ? `<button type="button" class="btn sm primary" data-agv="resume">${esc(T('Resume'))}</button>` : `<button type="button" class="btn sm" data-agv="pause">${esc(T('Pause'))}</button>`;
    return `<header class="agv-top">${st.where === 'side' ? `<button type="button" class="agv-back" data-agv="back">${ico('chev', 14)}<span>${esc(T('All agents'))}</span></button>` : ''}
      <div class="agv-id"><span class="agv-face" aria-hidden="true">${face(a)}</span><div class="agv-name"><h2 tabindex="-1">${esc(short(a.name))}</h2><p>${esc([whose, a.kindLabel, st.project && a.projectName].filter(Boolean).join(' · '))}</p></div>${ctl}</div>
      <p class="agv-st s-${cls}"><i aria-hidden="true"></i>${esc(word)}</p>
      ${st.go && a.project ? `<button type="button" class="btn sm agv-go" data-agv="go">${esc(T('Open {project}', { project: a.projectName || T('Project') }))}</button>` : ''}</header>`;
  }
  function nowHtml(a) {
    const on = a.task && a.task.status === 'doing' ? a.task : null, files = a.files || [];
    if (!on && !files.length) return sec('now', 'Doing now', quiet(a.status === 'offline' ? 'Nothing right now.' : a.status === 'paused' ? 'It is paused. Resume it when you want it to go on.' : 'Nothing right now. Add a job below and it starts.'));
    return sec('now', 'Doing now', `${on ? `<button type="button" class="agv-row agv-task" data-agv="task" data-id="${esc(on.id)}"><b>${esc(clean(on.title))}</b></button>` : ''}
      ${files.length ? `<p class="agv-files"><span>${esc(T('Files it holds'))}</span>${files.slice(0, 6).map(f => `<code title="${esc(f)}">${esc(f.split('/').filter(Boolean).pop() || f)}</code>`).join('')}${files.length > 6 ? `<small>+${files.length - 6}</small>` : ''}</p>` : ''}`);
  }
  // everything of this agent that waits for a person, each thing once
  function asksOf(d, a) {
    const out = [], seen = new Set();
    for (const c of d.changes || []) if (c.kind === 'waiting' && (c.state === 'waiting' || c.state === 'clash')) { seen.add(c.key); out.push({ key: c.key, project: c.project, title: titleOf(c), sub: T(c.files === 1 ? '1 file' : '{n} files', { n: c.files }), can: c.canDecide, clash: c.state === 'clash' }); }
    for (const x of d.next || []) if (x.kind === 'approval' && x.agent === a.id && !(x.key && seen.has(x.key))) out.push({ approval: x.approval, key: x.key || '', project: x.project, title: x.sub || x.title, can: true });
    for (const r of d.reviews || []) if (r.by === a.id && r.status === 'pending') out.push({ review: r.id, title: r.title, sub: T('Review'), can: r.canDecide });
    return out;
  }
  const idOf = x => x.key || x.approval || x.review;
  const plain = x => !x.key && !x.review;   // a question of its own, not a change that waits
  function needHtml(a, d) {
    const list = asksOf(d, a); if (!list.length) return '';
    return sec('need', 'Waiting for an OK', `<div class="agv-asks">${list.map(x => `<div class="agv-ask" data-key="${esc(idOf(x))}"><b>${esc(x.title)}</b>${x.sub ? `<span>${esc(x.sub)}</span>` : ''}
      <div class="agv-acts">${!x.can ? `<em>${esc(T('Someone else decides this one'))}</em>` : `${x.clash ? '' : `<button type="button" class="btn sm primary" data-agv="ok">${esc(T('Approve'))}</button>`}${plain(x) ? `<button type="button" class="btn sm" data-agv="no">${esc(T('Deny'))}</button><button type="button" class="linkish" data-agv="note" aria-expanded="${st.note === idOf(x)}">${esc(T('Ask something'))}</button>` : `<button type="button" class="btn sm" data-agv="note" aria-expanded="${st.note === idOf(x)}">${esc(T('Ask for changes'))}</button>`}`}
      ${x.key ? `<button type="button" class="linkish" data-agv="see">${esc(T(x.clash ? 'Pick what to keep' : 'See the change'))}</button>` : ''}</div>${st.note === idOf(x) ? noteForm('', plain(x)) : ''}</div>`).join('')}</div>`);
  }
  function nextHtml(a, d) {
    const q = a.queue || [], can = d.can, sug = d.open.slice(0, 3);
    return sec('next', 'Up next', `${q.length ? `<ol class="agv-q">${q.map(t => `<li><button type="button" class="agv-row" data-agv="task" data-id="${esc(t.id)}">${esc(clean(t.title))}</button>${can ? `<button type="button" class="agv-x" data-agv="unassign" data-id="${esc(t.id)}" aria-label="${esc(T('Take this job back'))}" title="${esc(T('Take this job back'))}">${ico('x', 14)}</button>` : ''}</li>`).join('')}</ol>` : ''}
      ${can ? `<form class="agv-add" data-agv-form="job"><input class="input" data-agv-in="job" maxlength="200" autocomplete="off" placeholder="${esc(T('Add a job…'))}" aria-label="${esc(T('A job for {name}', { name: short(a.name) }))}"><button class="btn">${esc(T('Add'))}</button></form>` : q.length ? '' : quiet('Nothing planned.')}
      ${can && sug.length ? `<div class="agv-sug"><span>${esc(T('From the board'))}</span>${sug.map(t => `<button type="button" class="agv-chip" data-agv="give" data-id="${esc(t.id)}" title="${esc(t.title)}">${ico('plus', 12)}<span>${esc(t.title)}</span></button>`).join('')}</div>` : ''}`);
  }
  function madeHtml(a, d) {
    const list = (d.changes || []).filter(c => c.state !== 'waiting' && c.state !== 'clash').slice(0, 4);
    if (!list.length) return d.changes ? sec('made', 'What it changed', quiet('Nothing yet. What it changes in your project shows up here.')) : '';
    return sec('made', 'What it changed', `<ul class="agv-list">${list.map(c => `<li><button type="button" class="agv-row" data-agv="change" data-id="${esc(c.id)}"><span class="agv-t"><b>${esc(titleOf(c))}</b><small>${esc([T(STATE[c.state] || c.state), T(c.files === 1 ? '1 file' : '{n} files', { n: c.files || 0 }), ago(c.at)].join(' · '))}</small></span></button>${c.canUndo ? `<button type="button" class="btn sm quiet" data-agv="undo" data-id="${esc(c.id)}">${esc(T('Undo'))}</button>` : ''}</li>`).join('')}</ul>`,
      `<button type="button" class="linkish" data-agv="allchanges">${esc(T('All its changes'))}</button>`);
  }
  function didHtml(a) {
    const l = (a.recent || []).slice(0, 3); if (!l.length) return '';
    return sec('did', 'Lately', `<ul class="agv-did">${l.map(x => `<li><span>${esc(clean(x.text))}</span><time>${esc(ago(x.at))}</time></li>`).join('')}</ul>`, window.TribePeople ? `<button type="button" class="linkish" data-agv="timeline">${esc(T('Everything it did'))}</button>` : '');
  }
  function talkHtml(a, d) {
    if (!d.can) return '';
    const msgs = a.yours && d.talk ? (d.talk.messages || []).filter(m => m.by === 'owner' || m.by === 'ai').slice(-3) : [];
    return sec('talk', 'Talk', `${msgs.length ? `<ol class="agv-msgs">${msgs.map(m => `<li class="${m.by === 'owner' ? 'me' : 'ai'}"><span>${esc(m.by === 'owner' ? T('You') : short(a.name))}</span><p>${esc(m.text)}</p></li>`).join('')}</ol>` : ''}
      <form class="agv-add" data-agv-form="msg"><input class="input" data-agv-in="msg" maxlength="2000" autocomplete="off" placeholder="${esc(T('Message {name}…', { name: short(a.name) }))}" aria-label="${esc(T('Message {name}…', { name: short(a.name) }))}"><button class="btn">${esc(T('Send'))}</button></form>
      <p class="agv-hint">${esc(T(a.yours ? 'Only the two of you see this. It reads it the next time it looks.' : 'Everyone in the tribe can read this, in the agents’ own channel.'))}</p>`,
      a.yours && window.TribeYoke ? `<button type="button" class="linkish" data-agv="thread">${esc(T('Open the whole talk'))}</button>` : '');
  }
  function setHtml(a, d) {
    const row = (k, icon, title, sub) => `<button type="button" class="agv-set" data-agv="${k}">${ico(icon, 16)}<span><b>${esc(T(title))}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span></button>`;
    const steer = a.yours || d.host, used = a.tokens ? (a.budget ? T('Used {n} of {total} tokens', { n: kfmt(a.tokens), total: kfmt(a.budget) }) : T('Used {n} tokens', { n: kfmt(a.tokens) })) : '';
    return sec('set', 'About it', `<div class="agv-sets">${window.TribeAiCan ? row('can', 'key', 'What it may do', used) : ''}${window.TribeAgentProf ? row('prof', 'user', steer ? 'Name, picture and role' : 'Its profile') : ''}
      ${steer && d.desk && window.TribeOfficeLooks ? row('look', 'palette', 'Its look on the floor') : ''}${a.yours ? row('key', 'plug', 'Connect it again', T('A new key, for when you moved it or lost the old one')) : ''}${a.yours ? row('remove', 'delete', 'Remove it') : ''}</div>
      ${st.key ? keyHtml(a) : ''}`);
  }
  function keyHtml(a) {
    if (st.key === true) return `<div class="agv-key"><p>${esc(T('This makes a new key for {name}. The old one stops working at once.', { name: short(a.name) }))}</p><div class="agv-acts"><button type="button" class="btn sm primary" data-agv="newkey">${esc(T('Make a new key'))}</button><button type="button" class="btn sm" data-agv="key">${esc(T('Not now'))}</button></div></div>`;
    return `<div class="agv-key"><pre>${esc(st.key)}</pre><div class="agv-acts"><button type="button" class="btn sm primary" data-agv="copykey">${esc(T('Copy'))}</button></div><p>${esc(T('Run this where the agent lives. Keep it to yourself: the key is in it.'))}</p></div>`;
  }
  const html = (a, d) => headHtml(a, d) + needHtml(a, d) + nowHtml(a) + nextHtml(a, d) + madeHtml(a, d) + didHtml(a) + talkHtml(a, d) + setHtml(a, d);

  // ---------- loading and painting ----------
  const spot = b => (b.tagName === 'H2' ? 'h2' : b.dataset.agv ? `[data-agv="${b.dataset.agv}"]${b.dataset.id ? `[data-id="${CSS.escape(b.dataset.id)}"]` : ''}` : '');
  function paint() { const s = st; if (s && s.d) window.TribeUI.calm(s.host, () => { if (st === s) draw(); }); }   // never under a press
  function draw() {
    const h = st.host, a = st.d.a, act = document.activeElement, box = act && h.contains(act) && act.matches('input') ? act : null;
    const key = box && (box.dataset.agvIn || 'note'), at = box ? [box.selectionStart, box.selectionEnd] : null, keep = {};
    h.querySelectorAll('input').forEach(i => { keep[i.dataset.agvIn || 'note'] = i.value; });
    const on = box ? '' : act && h.contains(act) ? spot(act) : act === document.body ? st.at || '' : ''; st.at = '';   // the heading or button you are on keeps the focus
    const sc = h.closest('.ofl-pane') || h.parentElement, top = sc ? sc.scrollTop : 0;
    h.innerHTML = `<div class="agv" data-agent="${esc(a.id)}">${html(a, st.d)}</div>`;
    h.querySelectorAll('input').forEach(i => { const v = keep[i.dataset.agvIn || 'note']; if (v) i.value = v; });
    if (key) { const i = h.querySelector(key === 'note' ? '.agv-note input' : `[data-agv-in="${key}"]`); if (i) { i.focus({ preventScroll: true }); try { i.setSelectionRange(at[0], at[1]); } catch {} } }
    if (on) { const n = h.querySelector(on) || h.querySelector('h2'); if (n) n.focus({ preventScroll: true }); }
    if (sc) sc.scrollTop = top;
  }
  const alive = s => st === s && s.host.isConnected;
  async function load() {
    const s = st, n = ++seq; if (!s) return;
    const opt = { project: s.project || undefined }, get = p => C.api(p, opt).catch(() => null);
    const [fl, rv] = await Promise.all([C.api('/agents/fleet', opt).catch(e => ({ error: e })), get('/coord/reviews')]);
    if (!alive(s) || n !== seq) return;
    const a = (fl.agents || []).find(x => x.id === s.id);
    if (!a) { if (!s.d) s.host.innerHTML = `<div class="agv">${s.where === 'side' ? `<button type="button" class="agv-back" data-agv="back">${ico('chev', 14)}<span>${esc(T('All agents'))}</span></button>` : ''}${quiet(fl.error ? 'The tribe isn’t answering right now. Try again in a moment.' : 'This agent isn’t in this project any more.')}</div>`; else if (!fl.error && s.where === 'side') close(); return; }
    const TT = window.TribeTasks, mineProject = !s.project || s.project === (C.project && C.project());
    const open = mineProject && TT && TT.all ? TT.all().filter(t => !t.assignee && (t.status === 'backlog' || t.status === 'todo') && !t.archived) : (((fl.next || []).find(x => x.kind === 'tasks') || {}).tasks || []);
    const desks = window.TribeOffice && window.TribeOffice.state && window.TribeOffice.state();
    s.d = { ...(s.d || {}), a, next: fl.next || [], host: !!(fl.you && fl.you.host), can: !!(fl.you && fl.you.canAct), reviews: (rv && rv.reviews) || [], open, desk: ((desks && desks.desks) || []).find(x => x.id === s.id) || null };
    paint();
    // the slower pieces fill in after the first paint
    get(`/ai-changes?agent=${enc(s.id)}`).then(r => { if (alive(s) && r) { s.d.changes = r.changes || []; paint(); } });
    if (a.yours) get(`/yoke/${enc(s.id)}`).then(r => { if (alive(s) && r) { s.d.talk = r; paint(); } });
  }

  // ---------- opening ----------
  const onAgents = () => { const f = document.querySelector('.ao-full'); return !!(f && f.offsetParent && /^(coord|agents-hub)$/.test(document.body.dataset.view || '')); };
  function open(id, o = {}) {
    if (!id || !C || !C.api) return;
    const FU = window.TribeOfficeFull, S = window.TribeShell, side = onAgents() && FU && FU.agent;
    let host;
    if (side) host = FU.agent(true);
    else { if (!S || !S.preview) return; const m = (C.state().members || []).find(x => x.id === id) || {}; S.preview({ kind: T('Agent'), title: short(m.name || o.name || ''), html: '<div class="agv-host"></div>' }); host = document.querySelector('#preview-body .agv-host'); const room = document.getElementById('tour-room'); if (room) room.dataset.agent = id; }
    if (!host) return;
    st = { id, project: o.project || '', host, where: side ? 'side' : 'panel', d: null, note: null, key: null, go: o.go || null };
    const known = window.TribeFleet && window.TribeFleet.state && (window.TribeFleet.state().data || {}).agents, a = (known || []).find(x => x.id === id);
    if (a) { const d = window.TribeFleet.state().data; st.d = { a: { queue: [], ...a }, next: d.next || [], host: !!(d.you && d.you.host), can: !!(d.you && d.you.canAct), reviews: [], open: [], changes: null }; paint(); }
    else host.innerHTML = `<div class="agv">${quiet('Looking…')}</div>`;
    if (!host.__agv) { host.__agv = true; host.addEventListener('click', click); host.addEventListener('submit', submit); host.addEventListener('keydown', e => { if (e.key === 'Escape' && st && st.where === 'side' && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); if (st.note != null || st.key) { st.note = st.key = null; paint(); } else close(); } }); }
    const h = host.querySelector('h2'); if (h) h.focus({ preventScroll: true });
    load();
  }
  function close() {
    const s = st; st = null; if (!s) return;
    if (s.where === 'side') { const FU = window.TribeOfficeFull; if (FU && FU.agent) FU.agent(false); s.host.innerHTML = ''; const r = document.querySelector(`#ao-work [data-fl-agent="${CSS.escape(s.id)}"] .fl-lhead`); if (r) r.focus({ preventScroll: true }); }
    else if (window.TribeShell && window.TribeShell.closePreview) window.TribeShell.closePreview();
  }

  // ---------- doing ----------
  async function run(b, fn, done) {
    if (b) { if (st && b === document.activeElement) st.at = spot(b) || 'h2'; b.disabled = true; }   // a button that is off loses the focus
    try { const r = await fn(); if (done) toast(T(done)); await load(); refreshRest(); return r; }
    catch (e) { toast(e.message); if (b && b.isConnected) b.disabled = false; }
  }
  const refreshRest = () => { if (window.TribeCoord && window.TribeCoord.refresh && onAgents()) window.TribeCoord.refresh(); if (window.TribeOffice && window.TribeOffice.refresh) window.TribeOffice.refresh(); };
  const opt = (method, body) => ({ method, body, project: (st && st.project) || undefined });
  // by its name, not by its place: a new one may have come in while you were pressing
  function askOf(el) { const k = el.closest('.agv-ask').dataset.key, x = asksOf(st.d, st.d.a).find(y => idOf(y) === k); if (!x) { toast(T('This one is answered already')); paint(); } return x; }
  const pidOf = x => x.project || (st && st.project) || (C.project && C.project()) || (C.lastProject && C.lastProject());
  async function click(e) {
    const b = e.target.closest && e.target.closest('[data-agv]'); if (!b || !st) return;
    e.stopPropagation();
    const k = b.dataset.agv, id = b.dataset.id, a = st.d && st.d.a, W = window;
    if (k === 'back') return close();
    if (!a) return;
    if (k === 'go') { const go = st.go; close(); return go(); }
    if (k === 'pause' || k === 'resume') return run(b, () => C.api(`/coord/agents/${enc(a.id)}/control`, opt('POST', { action: k })), k === 'pause' ? 'Asked it to pause' : 'It can carry on');
    if (k === 'task') return openTask(id);
    if (k === 'give') return run(b, () => C.api(`/agents/fleet/${enc(a.id)}/task`, opt('POST', { task: id })), 'Task given');
    if (k === 'unassign') return run(b, () => C.api(`/tasks/${enc(id)}`, opt('PATCH', { assignee: null })), 'It’s back on the board');
    if (k === 'ok') { const x = askOf(b); return x && run(b, () => (x.review ? C.api(`/coord/reviews/${enc(x.review)}/approve`, opt('POST', {})) : decide(x, 'approve')), DONE.approve); }
    if (k === 'no') { const x = askOf(b); return x && run(b, () => decide(x, 'deny'), DONE.deny); }
    if (k === 'note') { const x = askOf(b); if (!x) return; st.note = st.note === idOf(x) ? null : idOf(x); paint(); const inp = st.host.querySelector('.agv-note input'); if (inp) inp.focus(); return; }
    if (k === 'see') { const x = askOf(b); return x && W.TribeVersions && W.TribeVersions.open(pidOf(x), { waiting: x.key }); }
    if (k === 'change') { const c = (st.d.changes || []).find(x => x.id === id); if (c && W.TribeVersions) W.TribeVersions.open(c.project, c.kind === 'waiting' ? { waiting: c.key } : { sha: c.sha }); return; }
    if (k === 'undo') { const c = (st.d.changes || []).find(x => x.id === id); return c && run(b, () => undo(c)); }
    if (k === 'allchanges') return W.TribeAIChanges && W.TribeAIChanges.open({ agent: a.id });
    if (k === 'timeline') return W.TribePeople && (leave(), W.TribePeople.open(a.id, { stay: phone() }));
    if (k === 'thread') return W.TribeYoke && W.TribeYoke.open(a.id);
    if (k === 'can') return W.TribeAiCan.open(a.id);
    if (k === 'prof') return W.TribeAgentProf.open(a.id, b);
    if (k === 'look') return W.TribeOfficeLooks.openHelper(st.d.desk);
    if (k === 'key') { st.key = st.key ? null : true; paint(); const n = st.host.querySelector('.agv-key'); if (n) n.scrollIntoView({ block: 'nearest' }); return; }
    if (k === 'newkey') { b.disabled = true; const s = st; return C.api('/agents', opt('POST', { kind: a.kind, ...(a.label ? { label: a.label } : {}) })).then(r => { if (!alive(s)) return; s.key = window.TribeFleet.commandOf(r); paint(); }, err => { toast(err.message); b.disabled = false; }); }
    if (k === 'copykey') return window.TribeFleet.copy(st.key).then(ok => toast(T(ok ? 'Copied.' : 'Press and hold the text to copy it.')));
    if (k === 'remove') {
      if (!await window.TribeUI.sure('Remove {name}? Its key stops working at once.', { name: short(a.name), yes: 'Remove' })) return;
      b.disabled = true;
      return C.api('/agents/mine?id=' + enc(a.id), opt('DELETE')).then(r => { toast(`${T('Removed.')} ${r.remove || ''}`); close(); refreshRest(); }, err => { toast(err.message); b.disabled = false; });
    }
  }
  const phone = () => matchMedia('(max-width: 820px)').matches;
  const leave = () => { if (phone() && window.TribeOfficeFull && window.TribeOfficeFull.close) window.TribeOfficeFull.close(); };   // a phone shows one sheet at a time
  // a job opens on the Work board, where its details live
  function openTask(id) { leave(); if (window.TribeApp && window.TribeApp.show) window.TribeApp.show('tasks'); setTimeout(() => window.TribeTasks && window.TribeTasks.open && window.TribeTasks.open(id), 200); }
  // Undo one change, and offer the way back in the same breath (an undo is a version too).
  async function undo(c) {
    const p = `/projects/${enc(c.project)}/versions/`, r = await C.api(`${p}${enc(c.sha)}/undo`, { method: 'POST', body: {}, project: c.project });
    toast(T('Undone. Everything after it is still there.'), 'info', { label: T('Bring it back'), run: async () => { try { await C.api(`${p}${enc(r.version)}/undo`, { method: 'POST', body: {}, project: c.project }); toast(T('It’s back.')); document.dispatchEvent(new CustomEvent('tribe-ai-changes')); load(); } catch (e) { toast(e.message); } } });
    document.dispatchEvent(new CustomEvent('tribe-ai-changes'));
    return r;
  }
  function submit(e) {
    const f = e.target; e.preventDefault(); e.stopPropagation(); if (!st || !st.d) return;
    const inp = f.querySelector('input'), text = inp.value.trim(), btn = f.querySelector('button'), a = st.d.a;
    if (!text) return inp.focus();
    const clear = r => { inp.value = ''; return r; };
    if (f.matches('.agv-note')) { const x = askOf(f); return x && run(btn, async () => { await (x.review ? C.api(`/coord/reviews/${enc(x.review)}/deny`, opt('POST', { note: text })) : decide(x, 'changes', text)); clear(); if (st) st.note = null; }, plain(x) ? DONE.ask : DONE.changes); }
    if (f.dataset.agvForm === 'job') return run(btn, () => C.api(`/agents/fleet/${enc(a.id)}/task`, opt('POST', { title: text })).then(clear), 'Task given');
    if (a.yours) return run(btn, () => C.api(`/yoke/${enc(a.id)}`, opt('POST', { text })).then(clear));
    return run(btn, () => C.api('/agents/channel', opt('POST', { text, to: a.id })).then(clear), 'Sent');
  }

  // ---------- live ----------
  let soon = 0;
  const later = () => { if (!st) return; if (!st.host.isConnected || !st.host.querySelector('.agv')) { st = null; return; } clearTimeout(soon); soon = setTimeout(() => { if (st && st.host.isConnected && document.visibilityState === 'visible') load(); }, 600); };
  if (C && C.on) {
    C.on('ws', m => { if (st && m && /^(agents|coord|tasks?|claims|approval|versions|living|yoke)/.test(m.type || '')) later(); });
    C.on('project', () => { if (st && st.where === 'side') close(); });
  }
  document.addEventListener('tribe-tasks', later);

  window.TribeAgentView = { open, close, isOpen: () => !!(st && st.host.isConnected), current: () => st && st.id, decide, noteForm, undo, titleOf, openTask, STATE, DONE };
})();
