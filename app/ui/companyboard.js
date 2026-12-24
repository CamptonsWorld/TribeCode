// The slim board (docs/TRIBE-AGENTS-SEAMLESS.md wave 7c): the top of the Company page is one row per person and AI
// helper in the project: face, name, their roles, what they're on right now (their task in progress, or their change
// waiting for an OK) and a Moderator badge for anyone who can manage messages or remove people. Everything else on the
// Company page (role cards, check-ins, money, goals) sits under "More" (company.js).
// Public: window.TribeCompanyBoard = { mount(slot, company) }
(function () {
  'use strict';
  const C = window.TribeClient; if (!C) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const t = s => (window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) : s);
  const count = (n, one, many) => t(n === 1 ? one : many).replace('{n}', n);
  const initials = n => String(n || '?').split(/[\s·]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const MOD = ['chat.moderate', 'members.remove', 'members.mute'];
  async function mount(slot, c) {
    if (!slot) return;
    const pid = C.project(); if (!pid) return;
    const st = C.state() || {}, all = (st.members || []).filter(m => m.role !== 'spectator');
    const [tasks, lv, gs] = await Promise.all([C.api('/tasks').then(r => r.tasks || []).catch(() => []), C.api(`/projects/${encodeURIComponent(pid)}/living`).catch(() => null), C.api('/groupstyle', { project: pid }).catch(() => null)]);
    if (!slot.isConnected) return;
    const gRoles = ((gs && (gs.style && gs.style.roles)) || (gs && gs.roles) || []);
    const rows = all.map(m => {
      const seats = ((c && c.seats) || []).filter(x => (x.who.person && x.who.person.id === m.id) || (x.who.agent && x.who.agent.id === m.id)).map(x => x.title === 'CEO' ? (window.TribeGroupStyle ? window.TribeGroupStyle.leadName() : 'Lead') : x.title);
      const mine = gRoles.filter(r => (r.members || []).includes(m.id));
      const roles = [...new Set([...mine.map(r => r.name), ...seats])];
      const mod = m.role === 'mod' || m.role === 'admin' || m.role === 'host' || mine.some(r => (r.caps || []).some(k => MOD.includes(k)));
      const doing = tasks.find(x => x.assignee === m.id && x.status === 'doing') || tasks.find(x => x.assignee === m.id && x.status === 'review');
      const wait = ((lv && lv.waiting) || []).find(w => w.by === m.id && w.status !== 'draft');
      const on = doing ? `${doing.status === 'review' ? t('Waiting for review') + ': ' : ''}${doing.title}` : wait ? count(wait.files, '1 change waiting for an OK', '{n} changes waiting for an OK') : '';
      return { m, roles, mod, on, agent: m.role === 'agent' };
    }).sort((a, b) => (b.roles.length > 0) - (a.roles.length > 0) || (b.on ? 1 : 0) - (a.on ? 1 : 0) || a.agent - b.agent);
    const mods = rows.filter(r => r.mod && !r.agent).length;
    slot.innerHTML = `<section class="cbo" aria-labelledby="cb-t"><header class="cbo-h"><h2 id="cb-t">${esc(t('Who’s doing what'))}</h2><span class="cbo-sub">${esc(count(rows.length, '1 person', '{n} people and agents'))}${mods ? ` · ${esc(count(mods, '1 moderator', '{n} moderators'))}` : ''}</span></header>
      <ul class="cbo-list">${rows.map(r => `<li class="cbo-row" data-member="${esc(r.m.id)}"><span class="cbo-av" style="--c:${esc(r.m.color || 'var(--surface-2)')}" aria-hidden="true">${esc(initials(r.m.name))}</span>
        <span class="cbo-who"><b>${esc(r.m.name)}</b>${r.agent ? `<small>${esc(t('Agent'))}</small>` : ''}${r.mod && !r.agent ? `<em class="cbo-mod">${esc(t('Moderator'))}</em>` : ''}${r.roles.map(x => `<em class="cbo-role">${esc(x)}</em>`).join('')}</span>
        <span class="cbo-on">${r.on ? esc(r.on) : `<span class="cbo-calm">${esc(t('Nothing in progress'))}</span>`}</span></li>`).join('')}</ul></section>`;
  }
  window.TribeCompanyBoard = { mount };
})();
