// Take it (docs/TAKE-IT.md): one button on every task and bug. Pressing it claims the work and asks how it gets done:
// by hand, by your own AI (it gets the brief in your private thread and reports back), with any AI (a ready brief is
// copied), or by the tribe's AI. Cards then say who has it and how ("Your AI · Pixel"), and Hand back lets go in one tap.
// The rules and the brief live in takeit-core.js, shared with the host (server/takeit.js).
//   window.TribeTakeIt = { open(task, { onAssign, onDone }), openBug(bug, opts), handBack(task, opts), chipHtml(task),
//                          how(task), stale(task), lastNote(task), mine(task) }
(function () {
  'use strict';
  const C = window.TribeClient, K = window.TribeTakeItCore;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n, z = 16) => (window.TribeIcons ? window.TribeIcons.svg(n, z) : '');
  const toast = (m, k) => window.TribeApp && window.TribeApp.toast && window.TribeApp.toast(m, k);
  const st = () => (C && C.state ? C.state() : {}) || {};
  const meId = () => (st().me || {}).id || '';
  const members = () => st().members || [];
  const nameOf = id => { const m = members().find(x => x.id === id); return m ? m.name : ''; };
  const myAis = () => members().filter(m => m.role === 'agent' && m.owner === meId() && !m.removed);
  const how = t => (K ? K.how(t, { nameOf, meId: meId() }) : null);
  const stale = t => !!(K && K.stale(t));
  const lastNote = t => (K ? K.lastNote(t) : null);
  // you hold it: you took it, it is yours, or your AI has it
  const mine = t => !!t && ((t.took && t.took.by === meId()) || t.assignee === meId() || myAis().some(a => a.id === t.assignee));
  const ICON = { hand: 'hand', ai: 'agent', copy: 'copy', tribe: 'people', wait: 'clock' };
  function chipHtml(t) {
    const h = how(t); if (!h) return '';
    const late = stale(t), n = lastNote(t);
    const tip = late ? `No news from ${h.ai || 'the AI'} for a while` : n ? n.text : h.text;
    return `<span class="tki-chip" data-how="${h.kind}"${late ? ' data-late="1"' : ''} title="${esc(tip)}">${ic(late ? 'clock' : ICON[h.kind], 12)}<span>${esc(late ? `No news from ${h.ai || 'the AI'}` : h.text)}</span></span>`;
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} ta.remove(); return ok; }
  }
  const refresh = o => { try { if (window.TribeTasks && window.TribeTasks.load) window.TribeTasks.load(); } catch {} try { if (o && o.onDone) o.onDone(); } catch {} };

  function open(t, o = {}) {
    if (!t || !window.TribeUI) return null;
    const ais = myAis(), ai = ais.find(a => a.online) || ais[0] || null, aiName = ai && K ? K.shortAi(ai.name) : '';
    const alone = !!(window.TribeOffline && window.TribeOffline.solo());   // a tribe in your browser: nobody else is there to ask
    const opt = (h, icon, title, sub, dis) => `<button type="button" class="tki-opt" data-how="${h}"${dis ? ' disabled aria-disabled="true"' : ''}><span class="tki-i" aria-hidden="true">${ic(icon, 18)}</span><span class="tki-tx"><b>${esc(title)}</b><small>${esc(sub)}</small></span></button>`;
    const body = `<div class="tki" role="group" aria-label="How it gets done">
      ${opt('me', 'hand', 'I’ll do it myself', 'It shows as yours, by hand.')}
      ${opt('ai', 'agent', ai ? `Send to ${aiName}` : 'Send to my AI', ai ? `${aiName} gets it in your private thread and reports back here.` : 'Connect your own AI first, then it can take work.', !ai)}
      ${!ai ? `<button type="button" class="linkish tki-connect" data-connect>${ic('plus', 13)}Connect your AI</button>` : ''}
      ${opt('copy', 'copy', 'Copy for any AI', 'A ready brief for Claude, ChatGPT or Cursor. You press Done after.')}
      ${alone ? '' : `<p class="tki-more"><button type="button" class="linkish" data-how="tribe">${ic('people', 13)}Ask the tribe’s AI</button>${o.onAssign ? `<button type="button" class="linkish" data-assign>${ic('user', 13)}Give it to someone</button>` : ''}</p>`}</div>`;
    const sh = window.TribeUI.sheet({ kind: 'steps', eyebrow: 'Take it', title: t.title, id: 'tki-sheet', body });
    const el = sh.el;
    el.querySelectorAll('[data-how]').forEach(b => b.onclick = async () => {
      if (b.disabled) return;
      el.querySelectorAll('[data-how]').forEach(x => { x.disabled = true; });
      try {
        const r = await C.api(`/tasks/${encodeURIComponent(t.id)}/take`, { method: 'POST', body: { how: b.dataset.how, ...(b.dataset.how === 'ai' && ai ? { agent: ai.id } : {}) } });
        refresh(o);
        if (b.dataset.how === 'copy' && r.brief) return showBrief(sh, r.brief, await copy(r.brief));
        sh.close();
        toast({ me: 'It is yours. It shows as by hand.', ai: `Sent to ${aiName}. It reports back on the card.`, tribe: 'Asked the tribe’s AI. The next one that connects picks it up.' }[b.dataset.how], 'ok');
      } catch (e) { toast(e.message, 'err'); el.querySelectorAll('[data-how]').forEach(x => { x.disabled = x.dataset.how === 'ai' && !ai; }); }
    });
    const cn = el.querySelector('[data-connect]'); if (cn) cn.onclick = () => { sh.close(); if (window.TribeInviteAgent && window.TribeInviteAgent.open) window.TribeInviteAgent.open(); };
    const as = el.querySelector('[data-assign]'); if (as) as.onclick = () => { sh.close(); o.onAssign(); };
    return sh;
  }
  function showBrief(sh, brief, ok) {
    sh.setTitle(ok ? 'Copied. Paste it into your AI' : 'Copy this into your AI');
    sh.body.innerHTML = `<div class="tki-brief"><textarea class="input tki-text" readonly rows="9" aria-label="The brief for your AI">${esc(brief)}</textarea>
      <p class="tki-note">When your AI is finished, press <b>Done</b> on the card. It goes to Review.</p>
      <div class="tki-row"><button type="button" class="btn" data-again>${ic('copy', 14)}Copy again</button><button type="button" class="btn primary" data-close>Got it</button></div></div>`;
    sh.body.querySelector('[data-again]').onclick = async () => toast((await copy(brief)) ? 'Copied.' : 'Select the text and copy it.');
    sh.body.querySelector('[data-close]').onclick = () => sh.close();
  }

  // A bug is taken through its task (POST /api/bugs/<id>/task makes or finds it), so it reaches Review the same way.
  async function openBug(bug, o = {}) {
    try { const r = await C.api(`/bugs/${encodeURIComponent(bug.id)}/task`, { method: 'POST', body: {} }); return open(r.task, o); }
    catch (e) { toast(e.message, 'err'); return null; }
  }

  function handBack(t, o = {}) {
    if (!t || !window.TribeUI) return null;
    const h = how(t), ai = h && (h.kind === 'ai' || h.kind === 'tribe');
    const sh = window.TribeUI.sheet({ kind: 'decision', eyebrow: 'Hand back', title: t.title, id: 'tki-back',
      body: `<form class="tki-back"><p class="tki-note">${ai ? `${esc(h.ai || 'The AI')} is told to stop. ` : ''}It goes back to the board for someone else to take.</p>
        <label class="tki-l"><span class="eyebrow">Why (optional)</span><input class="input" name="reason" maxlength="300" autocomplete="off" placeholder="Out of time, stuck on…"></label>
        <div class="tki-row"><button type="button" class="btn" data-close>Keep it</button><button type="submit" class="btn primary">Hand back</button></div></form>` });
    const f = sh.el.querySelector('form');
    sh.el.querySelector('[data-close]').onclick = () => sh.close();
    f.onsubmit = async e => {
      e.preventDefault(); const go = f.querySelector('[type="submit"]'); go.disabled = true;
      try { await C.api(`/tasks/${encodeURIComponent(t.id)}/handback`, { method: 'POST', body: { reason: f.reason.value } }); sh.close(); toast('Handed back. It is open again.'); refresh(o); }
      catch (err) { toast(err.message, 'err'); go.disabled = false; }
    };
    return sh;
  }

  window.TribeTakeIt = { open, openBug, handBack, chipHtml, how, stale, lastNote, mine };
})();
