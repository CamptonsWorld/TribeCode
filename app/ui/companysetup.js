// Company setup by questions (feat/company3). Four plain questions, one at a time, inside the Company view:
//   1. What are you making?            -> which starting shape (templates/companies.json)
//   2. What's it called, and what for?  -> name + one line
//   3. Who does what?                   -> each role: me, a friend, my AI helper, or nobody yet
//   4. How do you want to check in?     -> daily / weekly / monthly, and one optional goal for the month
// Every step can be skipped ("Skip the questions" sets it up the usual way) and every answer can be changed later
// from the Company page. It only calls routes that already exist (server/company.js): POST …/company/template,
// POST …/seats/:id/assign, PUT …/company, POST …/goals.
// Public: window.TribeCompanySetup = { start({ sec, view, pid, me, done, cancel, skip }) }.
(function () {
  'use strict';
  const C = window.TribeClient;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = m => window.TribeApp && window.TribeApp.toast && window.TribeApp.toast(m);
  const leadWord = () => (a0 && a0.style === 'council' ? 'Council' : window.TribeGroupStyle ? window.TribeGroupStyle.words().lead || 'Lead' : 'Lead');
  let a0 = null;   // the answers so far (for the lead's name)
  const roleName = t => (t === 'CEO' ? leadWord() : t);
  // plain names for the starting shapes; anything new in the file falls back to its own name
  const KIND = { saas: 'An app or online tool', 'game-studio': 'A game', agency: 'Work for clients', creator: 'Videos, writing or a channel', local: 'A local shop or service', nonprofit: 'A cause or nonprofit', club: 'A club or community', blank: 'Something else, or not sure yet' };
  // wave 7 (docs/TRIBE-AGENTS-SEAMLESS.md): Company is turned on, never the default, and it starts with ONE question: how
  // changes reach the main app. C-suite, and only C-suite, unlocks the role powers (a step of its own).
  const HOW = [
    ['anyone', 'Anyone can add', 'Changes go straight into the main app. Good for a few friends.'],
    ['lead', 'A lead says OK', 'Changes wait until a lead approves them.'],
    ['vote', 'The group votes', 'Every change waits for the group to vote on it.'],
    ['csuite', 'C-suite', 'Roles with powers decide: who can ban, manage messages, vote, edit changes and have the final say.'],
  ];
  // the powers a C-suite role can hold, each one real permissions the server checks (server/perms.js)
  const POWERS = [
    ['ban', 'Ban and remove', 'Time someone out or remove them from the project', ['members.mute', 'members.remove']],
    ['messages', 'Manage messages', 'Delete or tidy anyone’s chat messages', ['chat.moderate']],
    ['vote', 'Vote on changes', 'Has a vote on every change to the main app', []],
    ['edit', 'Edit changes', 'Change anyone’s tasks, website, app design and clips', ['tasks.triage', 'site.edit', 'app.edit', 'motion.edit']],
    ['final', 'Executive decision', 'Can approve a change outright, even mid-vote', ['changes.final', 'approvals.approve', 'repo.merge']],
  ];
  const CROLES = [['exec', 'Executive', '#F26B1D', ['ban', 'messages', 'vote', 'edit', 'final']], ['build', 'Build lead', '#38C6B1', ['vote', 'edit']], ['mod', 'Moderator', '#6C7CFF', ['ban', 'messages']]];
  async function applyHow(pid, a) {   // writes the living rule (server/living.js) and the group's style (server/groupstyle.js) together
    const L = `/projects/${encodeURIComponent(pid)}/living`, G = body => C.api('/groupstyle', { method: 'PUT', body, project: pid });
    if (a.how === 'anyone') { await C.api(L, { method: 'PUT', body: { rule: 'everyone', vote: false } }); await G({ style: 'open', main: 'everyone' }); }
    if (a.how === 'lead') { await C.api(L, { method: 'PUT', body: { rule: 'leads', vote: false } }); await G({ style: 'lead', main: 'leads' }); }
    if (a.how === 'vote') { await C.api(L, { method: 'PUT', body: { rule: 'nobody', vote: true } }); await G({ style: 'council', main: 'nobody', council: { members: [], need: 'majority' } }); }
    if (a.how === 'csuite') {
      const roles = CROLES.map(([id, name, color]) => { const on = a.powers[id] || []; return { id: 'cs-' + id, name, color, purpose: on.map(k => (POWERS.find(p => p[0] === k) || [])[1]).filter(Boolean).join(' · '), caps: [...new Set(on.flatMap(k => (POWERS.find(p => p[0] === k) || [, , , []])[3]))], members: a.holders[id] ? [a.holders[id]] : [] }; });
      const voters = [...new Set(CROLES.filter(([id]) => (a.powers[id] || []).includes('vote')).map(([id]) => a.holders[id]).filter(Boolean))];
      await C.api(L, { method: 'PUT', body: { rule: voters.length ? 'nobody' : 'leads', vote: voters.length > 0 } });
      await G({ style: 'custom', main: voters.length ? 'nobody' : 'leads', roles, council: { members: voters, need: 'majority' } });
    }
    if (window.TribeGroupStyle && window.TribeGroupStyle.load) await window.TribeGroupStyle.load();
  }

  function start({ sec, view, pid, me, done, cancel, skip }) {
    const tpls = (view.templates || []).slice().sort((a, b) => (a.id === 'blank') - (b.id === 'blank'));
    const proj = ((C.state() || {}).projects || []).find(p => p.id === pid) || {};
    const a = { step: 1, how: '', powers: Object.fromEntries(CROLES.map(r => [r[0], r[3].slice()])), holders: { exec: me.id }, tpl: '', name: proj.name || '', mission: '', who: {}, rhythms: { standup: true, weekly: true, board: true }, goal: '', target: '', busy: false, style: (window.TribeGroupStyle && (window.TribeGroupStyle.view() || {}).style) || 'lead' };
    a0 = a;
    // feat/group-styles: who has the final say is part of "Who does what?" (changeable later from the Company page)
    const STYLE = [['lead', 'One lead', 'One person has the final say.'], ['council', 'A council', 'Big things pass when enough of you agree.'], ['open', 'Everyone building', 'Anyone can do most things.']];
    const tpl = () => tpls.find(t => t.id === a.tpl) || tpls.find(t => t.id === 'blank') || tpls[0] || { id: 'blank', roles: [] };
    const roles = () => (tpl().roles || (tpl().seats || []).map(t => ({ kind: '', title: t, goal: '' })));
    const people = (view.people || []).filter(p => p.id !== me.id);

    const order = () => ['how', 'kind', 'name', 'who', ...(a.how === 'csuite' ? ['powers'] : []), 'check'];
    const K = () => order()[a.step - 1], STEPS_N = () => order().length;
    function body() {
      if (K() === 'how') return `<h1 id="cs-q">How should changes reach the main app?</h1><p class="co-lead">This is the one rule everything else follows. You can change it later.</p>
        <div class="co-set-opts co-how" role="radiogroup" aria-labelledby="cs-q">${HOW.map(([k, t, sub]) => `<button type="button" class="co-set-opt${a.how === k ? ' on' : ''}" role="radio" aria-checked="${a.how === k}" data-how="${k}"><b>${esc(t)}</b><small>${esc(sub)}</small></button>`).join('')}</div>`;
      if (K() === 'powers') return `<h1 id="cs-q">Who holds which powers?</h1><p class="co-lead">Each role gets the powers you switch on. Nobody else has them.</p>
        <div class="co-powers">${CROLES.map(([id, name]) => `<section class="co-pw" data-crole="${id}"><header><b>${esc(name)}</b><select class="input" data-holder="${id}" aria-label="Who is ${esc(name)}">
          <option value="">Nobody yet</option><option value="${esc(me.id)}"${a.holders[id] === me.id ? ' selected' : ''}>Me</option>${people.map(p => `<option value="${esc(p.id)}"${a.holders[id] === p.id ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></header>
          <div class="co-pw-list">${POWERS.map(([k, t, sub]) => `<label class="co-pw-row"><input type="checkbox" data-power="${id}:${k}" ${(a.powers[id] || []).includes(k) ? 'checked' : ''}><span><b>${esc(t)}</b><small>${esc(sub)}</small></span></label>`).join('')}</div></section>`).join('')}</div>`;
      if (K() === 'kind') return `<h1 id="cs-q">What are you making?</h1><p class="co-lead">This picks a sensible set of roles to start from. You can add or remove roles later.</p>
        <div class="co-set-opts" role="radiogroup" aria-labelledby="cs-q">${tpls.map(t => `<button type="button" class="co-set-opt${a.tpl === t.id ? ' on' : ''}" role="radio" aria-checked="${a.tpl === t.id}" data-tpl="${esc(t.id)}"><b>${esc(KIND[t.id] || t.name)}</b><small>${esc((t.roles || []).map(r => roleName(r.title)).join(' · ') || (t.seats || []).map(roleName).join(' · '))}</small></button>`).join('')}</div>`;
      if (K() === 'name') return `<h1 id="cs-q">What’s it called, and what is it for?</h1><p class="co-lead">The one line helps every person and AI helper know the point.</p>
        <label class="co-f"><span class="co-fl">Name</span><input class="input" id="cs-name" maxlength="60" value="${esc(a.name)}" placeholder="Your company or project name"></label>
        <label class="co-f"><span class="co-fl">What it’s for <span class="faint">one line, optional</span></span><input class="input" id="cs-mission" maxlength="400" value="${esc(a.mission)}" placeholder="e.g. Cozy little games for short breaks"></label>`;
      if (K() === 'who') return `<h1 id="cs-q">Who does what?</h1><p class="co-lead">Give each role to yourself, a friend or an AI helper. “Nobody yet” is fine; you can fill it later.</p>
        <ul class="co-set-roles">${roles().map((r, i) => { const lead = r.kind === 'ceo', v = a.who[i] !== undefined ? a.who[i] : lead ? 'me' : '';
          return `<li><div><b>${esc(roleName(r.title))}</b><small>${esc(lead ? (a.style === 'council' ? 'You decide the big things together' : a.style === 'open' ? 'Keeps everyone pointed at the goal' : 'Sets the goal and makes the final decisions') : r.goal || '')}</small></div>
            ${lead ? '<span class="co-set-you">You</span>' : `<select class="input" data-role="${i}" aria-label="Who does ${esc(roleName(r.title))}">
              <option value=""${v === '' ? ' selected' : ''}>Nobody yet</option><option value="me"${v === 'me' ? ' selected' : ''}>Me</option>
              ${people.map(p => `<option value="p:${esc(p.id)}"${v === 'p:' + p.id ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}
              ${view.myAgent ? `<option value="ai"${v === 'ai' ? ' selected' : ''}>${esc(view.myAgent.name)} (my AI helper)</option>` : ''}</select>`}</li>`; }).join('')}</ul>
        <p class="faint co-note">${view.myAgent ? 'An AI helper works alone on small, safe things and asks a person before spending money, publishing or emailing anyone.' : 'No AI helper is connected yet. You can invite one later and hand it a role.'}</p>`;
      return `<h1 id="cs-q">How do you want to check in?</h1><p class="co-lead">Short, regular check-ins keep everyone pointed the same way. Turn any of them off.</p>
        <div class="co-set-checks">${[['standup', 'A short update each weekday', 'What got done, what’s next. People get a nudge at 9:00; AI helpers post on their own.'], ['weekly', 'A weekly look-back on Mondays', 'Goals, what’s waiting on a decision, money spent.'], ['board', 'A one-page summary each month', 'Numbers, wins and risks, written for you on the 1st.']]
          .map(([k, t, sub]) => `<label class="co-rh-l"><input type="checkbox" data-rh="${k}" ${a.rhythms[k] ? 'checked' : ''}><span><b>${t}</b><small>${sub}</small></span></label>`).join('')}</div>
        <div class="co-f"><span class="co-fl">One thing to aim for this month <span class="faint">optional</span></span>
          <div class="co-set-goal"><input class="input" id="cs-goal" maxlength="160" value="${esc(a.goal)}" placeholder="e.g. Sign-ups" aria-label="Goal"><input class="input co-g-n" id="cs-target" type="number" min="1" value="${esc(a.target)}" placeholder="How many" aria-label="How many"></div></div>`;
    }
    function draw() {
      sec.innerHTML = `<div class="co-wrap"><section class="card co-setup" id="co-setup" data-step="${K()}" aria-labelledby="cs-q">
        <div class="co-set-h"><span class="eyebrow">Set up · question ${a.step} of ${STEPS_N()}</span><span class="co-set-bar" role="progressbar" aria-valuemin="1" aria-valuemax="${STEPS_N()}" aria-valuenow="${a.step}"><i style="width:${a.step / STEPS_N() * 100}%"></i></span></div>
        ${body()}
        <div class="co-set-f"><button class="btn" type="button" id="cs-back">${a.step === 1 ? 'Cancel' : 'Back'}</button><button class="linkish" type="button" id="cs-skip">Skip the questions</button><span style="flex:1"></span>
          <button class="btn primary" type="button" id="cs-next"${(K() === 'how' && !a.how) || (K() === 'kind' && !a.tpl) ? ' disabled' : ''}>${a.step === STEPS_N() ? 'Turn on Company' : 'Next'}</button></div>
      </section></div>`;
      wire();
      const f = sec.querySelector(K() === 'name' ? '#cs-name' : '#cs-q'); if (f && K() === 'name' && !matchMedia('(max-width: 820px)').matches) f.focus();
    }
    function read() {
      const v = id => { const el = sec.querySelector(id); return el ? el.value : undefined; };
      if (K() === 'name') { a.name = (v('#cs-name') || '').trim(); a.mission = (v('#cs-mission') || '').trim(); }
      if (K() === 'powers') { sec.querySelectorAll('[data-holder]').forEach(el => { a.holders[el.dataset.holder] = el.value; }); CROLES.forEach(([id]) => { a.powers[id] = POWERS.map(p => p[0]).filter(k => { const c = sec.querySelector(`[data-power="${id}:${k}"]`); return c && c.checked; }); }); }
      if (K() === 'who') sec.querySelectorAll('[data-role]').forEach(el => { a.who[el.dataset.role] = el.value; });
      if (K() === 'check') { sec.querySelectorAll('[data-rh]').forEach(el => { a.rhythms[el.dataset.rh] = el.checked; }); a.goal = (v('#cs-goal') || '').trim(); a.target = v('#cs-target') || ''; }
    }
    function wire() {
      sec.querySelectorAll('[data-gstyle]').forEach(b => b.onclick = () => { read(); a.style = b.dataset.gstyle; draw(); });
      sec.querySelectorAll('[data-tpl]').forEach(b => b.onclick = () => { a.tpl = b.dataset.tpl; a.who = {}; a.step++; draw(); });
      sec.querySelectorAll('[data-how]').forEach(b => b.onclick = () => { a.how = b.dataset.how; a.style = { anyone: 'open', lead: 'lead', vote: 'council', csuite: 'custom' }[a.how]; a.step++; draw(); });
      sec.querySelector('#cs-back').onclick = () => { read(); if (a.step === 1) return cancel(); a.step--; draw(); };
      sec.querySelector('#cs-skip').onclick = async () => { if (a.busy) return; if (a.how) { try { await applyHow(pid, a); } catch (e) { toast(e.message); } } skip(); };
      const next = sec.querySelector('#cs-next');
      next.onclick = () => { read(); if (a.step < STEPS_N()) { a.step++; return draw(); } finish(next); };
      sec.querySelectorAll('#cs-name, #cs-mission, #cs-goal, #cs-target').forEach(i => i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); next.click(); } });
    }
    async function finish(btn) {
      if (a.busy) return; a.busy = true; btn.disabled = true; btn.classList.add('busy');
      const P = `/projects/${encodeURIComponent(pid)}/company`;
      try {
        const r = await C.api(`${P}/template`, { method: 'POST', body: { template: tpl().id, ...(a.name ? { name: a.name } : {}), mission: a.mission } });
        const seats = r.company.seats;
        // answers that didn't save (say a friend left meanwhile) never undo the company: it exists, the rest is editable on the page
        const soft = async fn => { try { await fn(); } catch (e) { toast(e.message); } };
        for (const [i, v] of Object.entries(a.who)) {
          const seat = seats[Number(i)]; if (!seat || seat.kind === 'ceo' || !v) continue;
          const bodyA = v === 'me' ? { person: me.id } : v === 'ai' && view.myAgent ? { agent: view.myAgent.id } : v.startsWith('p:') ? { person: v.slice(2) } : null;
          if (bodyA) await soft(() => C.api(`${P}/seats/${encodeURIComponent(seat.id)}/assign`, { method: 'POST', body: bodyA }));
        }
        await soft(() => C.api(P, { method: 'PUT', body: { rhythms: a.rhythms } }));
        if (a.goal) { const target = Number(a.target) || 0; await soft(() => C.api(`${P}/goals`, { method: 'POST', body: { title: target ? `${target} ${a.goal}` : a.goal, results: target ? [{ text: a.goal, target, current: 0 }] : [] } })); }
        // last: under a council the answers above would each need the council
        if (a.how) await soft(() => applyHow(pid, a));   // wave 7: the approval rule (and C-suite's roles and powers) last, so the answers above don't each wait for a vote
        const fresh = await C.api(P, { project: pid }).catch(() => r);
        done(fresh && fresh.company ? fresh : r);
      } catch (e) { a.busy = false; btn.disabled = false; btn.classList.remove('busy'); toast(e.message); }
    }
    draw();
  }
  window.TribeCompanySetup = { start };
})();
