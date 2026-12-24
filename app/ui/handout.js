// Hand out work (docs/AGENTS-AREA.md): several jobs to several agents at once. One job per line, typed or pasted, and
// the open tasks on the board nobody took. TribeCode proposes who does what, a person changes any of it and presses
// Give (POST /api/agents/fleet/handout).
// The rule, with no AI, so anyone can say why a job went where it went:
//   1 a line that starts with an agent's name ("Cursor: fix the menu") goes to that agent;
//   2 every other job goes to whoever has the least to do, those who are here before those who are away, in order;
//   3 a paused agent gets nothing by itself.
//   window.TribeHandOut = { open({ text }), split(text), plan(jobs, agents) }     (split and plan also for Node: tests)
(function (root) {
  'use strict';
  const short = n => String(n || '').split(' · ')[0].trim();
  const bare = n => short(n).replace(/^.+?['’]s\s+/, '');

  // the lines of a pasted list, without its bullets, numbers and checkboxes
  function split(text) {
    const seen = new Set();
    return String(text || '').split(/\r?\n/).map(l => l.replace(/^\s*(?:[-*•‣–]\s+|\d{1,3}[.)]\s+)?(?:\[[ xX]?\]\s*)?/, '').trim().slice(0, 200)).filter(l => { const k = l.toLowerCase(); if (!/[\p{L}\p{N}]/u.test(l) || seen.has(k)) return false; seen.add(k); return true; }).slice(0, 30);
  }
  // jobs: [{ title, task? }], agents: [{ id, name, kindLabel, status, yours, queue }] in the order they are listed
  function plan(jobs, agents) {
    const free = agents.filter(a => a.status !== 'paused'), load = new Map(free.map(a => [a.id, (a.queue || []).length + (a.status === 'working' ? 1 : 0)]));
    const named = t => {
      const m = /^@?([^:,]{2,40})\s*[:,]\s+(\S.*)$/.exec(t); if (!m) return null;
      const w = m[1].trim().toLowerCase().replace(/’/g, '\'');
      const by = f => agents.filter(a => f(a).toLowerCase().replace(/’/g, '\'') === w);
      const l = [a => short(a.name), a => bare(a.name), a => a.kindLabel || ''].map(by).find(x => x.length) || [];
      const a = l.find(x => x.yours) || (l.length === 1 ? l[0] : null); return a ? { agent: a.id, title: m[2].trim().replace(/^./u, c => c.toUpperCase()) } : null;
    };
    return jobs.map(j => {
      const n = j.task ? null : named(j.title);
      let id = n && n.agent;
      if (!id) { let best = null; for (const a of free) { const s = (a.status === 'offline' ? 1000 : 0) + load.get(a.id); if (!best || s < best.s) best = { a, s }; } id = best ? best.a.id : ''; }
      if (load.has(id)) load.set(id, load.get(id) + 1);
      return { ...j, title: n ? n.title : j.title, agent: id, named: !!n };
    });
  }
  const core = { split, plan };
  if (typeof module !== 'undefined' && module.exports) { module.exports = core; return; }

  const C = root.TribeClient;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = (s, v) => { let t = root.TribeI18n && root.TribeI18n.t ? root.TribeI18n.t(s, s) || s : s; if (v) for (const k in v) t = t.split('{' + k + '}').join(v[k]); return t; };
  const toast = m => root.TribeApp && root.TribeApp.toast && root.TribeApp.toast(m);
  let sheet = null;

  async function open(o = {}) {
    const UI = root.TribeUI; if (!UI || !UI.sheet || !C) return;
    if (sheet) sheet.close();
    const st = { agents: [], tasks: [], more: false, picked: new Set(), put: {}, text: o.text || '' };   // put: a choice of yours, by job
    const sh = sheet = UI.sheet({ id: 'hand-sheet', wide: true, eyebrow: T('Agents'), title: 'Hand out work', body: '<div class="hand"></div>', foot: '<div class="hand-foot"></div>', onClose: () => { if (sheet === sh) sheet = null; } });
    const el = sh.body.querySelector('.hand'), foot = sh.foot.querySelector('.hand-foot');
    el.innerHTML = `<label class="hand-l"><span>${esc(T('Jobs, one per line'))}</span><textarea class="input" id="hand-text" rows="3" maxlength="6000" placeholder="${esc(T('Make the menu bigger\nAdd a sound when you win'))}"></textarea></label>
      <div class="hand-board" id="hand-board" hidden></div><div class="hand-plan" id="hand-plan" aria-live="polite"></div>`;
    const ta = el.querySelector('#hand-text'); ta.value = st.text;
    let fl; try { fl = await C.api('/agents/fleet'); } catch (e) { toast(e.message); sh.close(); return; }
    if (sheet !== sh) return;
    st.agents = (fl.agents || []).filter(a => a.everSeen || a.online);
    const all = root.TribeTasks && root.TribeTasks.all ? root.TribeTasks.all() : [];
    st.tasks = all.filter(t => !t.assignee && (t.status === 'backlog' || t.status === 'todo') && !t.archived);
    const idOf = j => j.task || j.raw;
    const jobs = () => [...split(ta.value).map(t => ({ title: t, raw: t })), ...st.tasks.filter(t => st.picked.has(t.id)).map(t => ({ title: t.title, task: t.id }))].slice(0, 30);
    const now = () => plan(jobs(), st.agents).map(j => ({ ...j, agent: st.put[idOf(j)] || j.agent }));
    function board() {
      const b = el.querySelector('#hand-board'); b.hidden = !st.tasks.length; if (b.hidden) return;
      const l = st.more ? st.tasks : st.tasks.slice(0, 6);
      b.innerHTML = `<span class="hand-t">${esc(T('On the board, nobody took these'))}</span><div class="hand-chips">${l.map(t => `<label class="hand-chip"><input type="checkbox" data-id="${esc(t.id)}"${st.picked.has(t.id) ? ' checked' : ''}><span>${esc(t.title)}</span></label>`).join('')}${st.tasks.length > l.length ? `<button type="button" class="linkish" id="hand-more">${esc(T('{n} more', { n: st.tasks.length - l.length }))}</button>` : ''}</div>`;
    }
    function draw() {
      const l = now(), p = el.querySelector('#hand-plan'), n = l.filter(j => j.agent).length;
      const opts = id => st.agents.map(a => `<option value="${esc(a.id)}"${a.id === id ? ' selected' : ''}>${esc(short(a.name))}${a.status === 'paused' ? ` · ${esc(T('Paused'))}` : a.status === 'offline' ? ` · ${esc(T('Away'))}` : ''}</option>`).join('');
      p.innerHTML = !st.agents.length ? `<p class="hand-q">${esc(T('No agent has connected yet. Add one first.'))}</p>` : !l.length ? `<p class="hand-q">${esc(T('Each job goes to whoever has the least to do. You can change any of it before you give it.'))}</p>`
        : `<span class="hand-t">${esc(T('Who does what'))}</span><ul class="hand-rows">${l.map(j => `<li><span>${esc(j.title)}</span><select class="input" data-job="${esc(idOf(j))}" aria-label="${esc(T('Who does “{t}”', { t: j.title }))}">${j.agent ? '' : `<option value="" selected>${esc(T('Pick one'))}</option>`}${opts(j.agent)}</select></li>`).join('')}</ul><p class="hand-q">${esc(T('Each job goes to whoever has the least to do. Start a line with a name to pick: “Cursor: fix the menu”.'))}</p>`;
      foot.innerHTML = `<button type="button" class="btn primary" id="hand-give"${n ? '' : ' disabled'}>${esc(n === 1 ? T('Give 1 job') : n ? T('Give {n} jobs', { n }) : T('Give'))}</button>`;
    }
    board(); draw(); ta.focus();
    ta.addEventListener('input', draw);
    el.addEventListener('change', e => { const t = e.target; if (t.dataset.job) { st.put[t.dataset.job] = t.value; const k = t.dataset.job; draw(); const s = [...el.querySelectorAll('[data-job]')].find(x => x.dataset.job === k); if (s) s.focus(); } else if (t.type === 'checkbox') { if (t.checked) st.picked.add(t.dataset.id); else st.picked.delete(t.dataset.id); draw(); } });
    el.addEventListener('click', e => { if (e.target.id === 'hand-more') { st.more = true; board(); } });
    foot.addEventListener('click', async e => {
      const b = e.target.closest('#hand-give'); if (!b) return;
      const l = now().filter(j => j.agent); b.disabled = true;
      try {
        const r = await C.api('/agents/fleet/handout', { method: 'POST', body: { items: l.map(j => ({ agent: j.agent, ...(j.task ? { task: j.task } : { title: j.title }) })) } });
        if (r.failed.length) {   // keep what could not be given, so nothing typed is lost
          const bad = new Set(r.failed.map(x => x.i)); ta.value = l.filter((j, i) => bad.has(i) && !j.task).map(j => j.raw).join('\n'); st.picked = new Set(l.filter((j, i) => bad.has(i) && j.task).map(j => j.task)); board(); draw();
          toast(T('{n} given. {m} could not be given: {why}', { n: r.given.length, m: r.failed.length, why: r.failed[0].error }));
        } else { sh.close(); toast(r.given.length === 1 ? T('1 job given. It hears about it at once.') : T('{n} jobs given. They hear about it at once.', { n: r.given.length })); }
        if (root.TribeTasks && root.TribeTasks.load) root.TribeTasks.load(); if (root.TribeCoord && root.TribeCoord.refresh) root.TribeCoord.refresh(); if (root.TribeOffice && root.TribeOffice.refresh) root.TribeOffice.refresh();
      } catch (err) { toast(err.message); b.disabled = false; }
    });
  }
  root.TribeHandOut = { open, ...core };
})(typeof window !== 'undefined' ? window : globalThis);
