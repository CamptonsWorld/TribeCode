// "What your AI can do here" (docs/AI-CAN.md, USER-JOURNEY item 5): one sheet that says, in plain words, what a
// linked AI can do in this tribe and whether it is listening. It reads what the app already has: the member row
// (online, since, paused) and, for your own helper, its six switches from GET /api/invite-agent. Nothing is changed
// here; "Change what it may do" opens the invite sheet.
//
//   window.TribeAiCan = { open(agentId), close(), awake(agent), groups(scopes), html(agent, scopes) }
//     awake(agent) -> 'awake' | 'asleep' | 'paused' | 'new'   the same word for any view that shows an AI
(function () {
  'use strict';
  const C = window.TribeClient;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = (s, v) => { let t = window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) || s : s; if (v) for (const k in v) t = t.split('{' + k + '}').join(v[k]); return t; };
  const svg = (k, s = 16) => (window.TribeIcons ? window.TribeIcons.svg(k, s) : '');
  const isPhone = () => matchMedia('(max-width: 820px)').matches;
  const toast = (m, k, a) => window.TribeApp && window.TribeApp.toast && window.TribeApp.toast(m, k, a);
  const tokOf = n => String(n || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

  // One row per switch in server/inviteagent.js (SCOPES). The words name kinds of work, not tools, so they stay true
  // as tools are added (scopeOfTool decides which switch a tool sits behind).
  const ROWS = [
    { id: 'chat', icon: 'chat', title: 'Talk', can: 'Reads the channels it is in, answers when someone writes @{tok}, reacts and votes.', ask: 'say hello and tell us what you can do here' },
    { id: 'tasks', icon: 'tasks', title: 'Plan', can: 'Adds tasks, takes one, moves it along, hands it off and keeps the plan.', ask: 'look at our open tasks and tell me which one to do first' },
    { id: 'docs', icon: 'notes', title: 'Write', can: 'Reads and writes notes, docs, sheets, slides and whiteboards.', ask: 'write a one-page note on what this project is' },
    { id: 'files', icon: 'code', title: 'Build', can: 'Reads, searches and changes the project’s code and files, saves versions and runs checks.', ask: 'read the project’s files and tell me what is here' },
    { id: 'website', icon: 'design', title: 'Design', can: 'Builds the website, a phone app or a motion clip, and takes preview pictures.', ask: 'make a first draft of our website' },
    { id: 'approvals', icon: 'hand', title: 'Ask first', can: 'Sends a big change to a person for a yes or no before it happens.', ask: '' },
  ];
  const NEVER = 'It never reads private messages, invites people, changes its own limits, publishes without a person, or does more than its owner may.';

  // scopes: an array for your own helper; null when the app can't know (someone else's helper).
  const groups = scopes => ROWS.map(r => ({ ...r, on: scopes ? scopes.includes(r.id) : null }));

  function awake(a) {
    if (!a) return 'new';
    if (a.paused) return 'paused';
    if (a.online) return 'awake';
    return a.since || a.joined || a.lastSeen ? 'asleep' : 'new';
  }
  const ago = iso => { const s = (Date.now() - Date.parse(iso)) / 1000; if (!Number.isFinite(s)) return ''; if (s < 90) return T('a minute ago'); if (s < 3600) return T('{n} min ago', { n: Math.floor(s / 60) }); if (s < 86400) return T('{n} h ago', { n: Math.floor(s / 3600) }); return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' }); };
  function stateLine(a) {
    const w = awake(a), app = a.kindLabel || T('its app'), seen = a.since || a.lastSeen || a.joined;
    if (w === 'awake') return `<b>${esc(T('Awake'))}</b> ${esc(T('It is listening now.'))}`;
    if (w === 'paused') return `<b>${esc(T('Paused'))}</b> ${esc(a.mine ? T('You paused it. It does nothing until you turn it back on.') : T('Its owner paused it.'))}`;
    if (w === 'asleep') return `<b>${esc(T('Asleep'))}</b> ${esc(a.mine ? T('It only works while {app} is open. Open it to wake it.', { app }) : T('It only works while its owner has it open.'))}${seen ? ' ' + esc(T('Last here {when}.', { when: ago(seen) })) : ''}`;
    return `<b>${esc(T('Not connected yet'))}</b> ${esc(a.mine ? T('Finish connecting it and it shows up here.') : T('It has not joined yet.'))}`;
  }

  function html(a, scopes) {
    const tok = tokOf(a.name), w = awake(a);
    const rows = groups(scopes).map(r => `<li class="aic-row ${r.on === false ? 'is-off' : ''}" data-aic-row="${r.id}"><span class="aic-ic" aria-hidden="true">${svg(r.icon, 16)}</span><b>${esc(T(r.title))}</b>${r.on === false ? `<span class="aic-off">${esc(T('Off'))}</span>` : '<span></span>'}
      <p>${esc(T(r.can, { tok }))}</p>${r.ask && r.on !== false ? `<button type="button" class="linkish aic-try" data-aic-try="${r.id}">${esc(T('Try this'))}: “${esc(T(r.ask))}”</button>` : ''}</li>`).join('');
    return `<header class="aic-h"><h2 id="aic-t">${esc(T('What {name} can do here', { name: a.name }))}</h2><button class="tb-icon" data-aic="close" aria-label="${esc(T('Close'))}">${svg('x', 18)}</button></header>
      <p class="aic-state is-${w}" id="aic-state"><span class="aic-dot" aria-hidden="true"></span><span>${stateLine(a)}</span></p>
      <ul class="aic-rows">${rows}</ul>
      <p class="aic-note" id="aic-who">${esc(a.mine ? T('It acts as you, and never above your own role. You chose which of these are on.') : T('This is what an AI helper can do in a tribe. {owner} picks which of these are on.', { owner: a.ownerName || T('Its owner') }))}</p>
      <p class="aic-note" id="aic-never">${esc(T(NEVER))}</p>
      <div class="aic-acts">${a.mine ? `<button class="btn primary" data-aic="change">${esc(T('Change what it may do'))}</button>` : ''}<button class="btn ${a.mine ? 'ghost' : ''}" data-aic="close">${esc(T('Close'))}</button></div>`;
  }

  // ---------- the sheet ----------
  let st = null;
  function close() {
    if (!st) return; const s = st; st = null;
    document.removeEventListener('keydown', onKey, true);
    s.el.remove(); s.scrim.remove();
    try { s.back && s.back.focus && s.back.focus(); } catch {}
  }
  function onKey(e) { if (e.key === 'Escape' && st) { e.stopPropagation(); close(); } }
  // The member row the app already has, plus (for your own helper) its switches.
  async function find(id) {
    const s = C && C.state ? C.state() : {}, me = s.me || {};
    const m = (s.members || []).find(x => x.id === id) || null;
    let mine = null;
    if (!m || m.owner === me.id) { try { mine = ((await C.api('/invite-agent')).agents || []).find(x => x.id === id) || null; } catch {} }
    if (!m && !mine) return null;
    const a = { ...(m || {}), ...(mine || {}), mine: !!mine || !!(m && m.owner === me.id) };
    if (m && m.since && !a.since) a.since = m.since;
    return { a, scopes: mine && Array.isArray(mine.scopes) ? mine.scopes : null };
  }
  function tryIt(row) {
    const a = st.a, r = ROWS.find(x => x.id === row); if (!r) return;
    const text = `@${tokOf(a.name)} ${T(r.ask)}`;
    close();
    const go = () => { const i = document.getElementById('chat-input'); if (!i) return; i.value = text; i.dispatchEvent(new Event('input', { bubbles: true })); i.focus(); };
    if (window.TribeDM && window.TribeDM.current && String(window.TribeDM.current() || '').startsWith('dm-') && window.TribeDM.back) window.TribeDM.back();
    if (window.TribeApp && window.TribeApp.show) window.TribeApp.show('chat');
    setTimeout(go, 60);
    toast(T('It is in the message box. Press send when it reads right.'), 'info');
  }
  async function open(id, anchor) {
    if (!id) return;
    if (!C || !C.connected || !C.connected()) { toast(T('Connect to your tribe first.')); return; }
    const f = await find(id); if (!f) { toast(T('That AI helper is not in this tribe.')); return; }
    close();
    const scrim = document.createElement('div'); scrim.className = 'aic-scrim'; scrim.onclick = close;
    const el = document.createElement('div'); el.className = 'aic' + (isPhone() ? ' sheet' : ''); el.id = 'aic';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'aic-t');
    el.innerHTML = html(f.a, f.scopes);
    document.body.append(scrim, el);
    st = { id, el, scrim, a: f.a, back: anchor || document.activeElement };
    document.addEventListener('keydown', onKey, true);
    el.addEventListener('click', e => {
      const t = e.target.closest('[data-aic],[data-aic-try]'); if (!t || !st) return;
      if (t.dataset.aicTry) return tryIt(t.dataset.aicTry);
      if (t.dataset.aic === 'close') return close();
      if (t.dataset.aic === 'change') { const k = st.a.agentKind; close(); return window.TribeInviteAgent && window.TribeInviteAgent.open(k ? { kind: k } : undefined); }
    });
    const x = el.querySelector('[data-aic="close"]'); if (x) x.focus();
  }

  // Your own AI joins for the first time: the "joined" note carries one button to this card. Once per helper.
  const KEY = 'tribecode.aican.shown.v1';
  const shown = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
  if (C && C.on) C.on('ws', m => {
    if (!m || m.type !== 'agent-joined' || !m.agent || !m.agent.id) return;
    const s = shown(); if (s.includes(m.agent.id)) return;
    s.push(m.agent.id); try { localStorage.setItem(KEY, JSON.stringify(s.slice(-40))); } catch {}
    setTimeout(() => toast(T('{name} joined. See what it can do here.', { name: m.agent.name || T('Your AI') }), 'ok', { label: T('What it can do'), run: () => open(m.agent.id) }), 400);
  });

  window.TribeAiCan = { open, close, awake, groups, html, ROWS };
})();
