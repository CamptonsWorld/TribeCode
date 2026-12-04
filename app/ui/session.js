// Session links in the app (docs/SESSION-LINKS.md): a tribe made for one session (TRIBE_TEST_TRIBE), such as the UCPS
// Theater link. Friends get the whole TribeCode for this one tribe, opening on Messages, and:
//   The guide        four short panels the first time: Messages and the call, your AI helper, helpers talk to each
//                    other, asking for a change (a card you approve, then "Open the new version").
//   Your AI helper   a name, a picture, a personality in your own words, and where it thinks: free (this tribe's AI),
//                    your ChatGPT key or your Claude key. The key stays on this device (localStorage): the server sends a
//                    pet-think event, this browser asks OpenAI or Anthropic, and posts the answer as your helper
//                    (POST /api/pets/say). @ it in Messages and it answers right there.
//   Control panel    the host or an admin: the link, everyone's helpers, request cards waiting (Approve / Not yet), a
//                    summary of the chat, and meeting notes or raw data into SESSION.md for every AI.
// Public: window.TribeSession = { guide(), helper(), panel(), think(cfg, system, prompt) }.
(function () {
  'use strict';
  const C = window.TribeClient; if (!C) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (m, k) => (window.TribeApp && window.TribeApp.toast ? window.TribeApp.toast(m, k) : console.log(m));
  const O = location.origin;
  const ls = {
    get: k => { try { return JSON.parse(localStorage.getItem(`tribecode.session.${k}:${O}`)); } catch { return null; } },
    set: (k, v) => { try { v == null ? localStorage.removeItem(`tribecode.session.${k}:${O}`) : localStorage.setItem(`tribecode.session.${k}:${O}`, JSON.stringify(v)); } catch {} },
  };
  const st = () => C.state() || {};
  const me = () => st().me || {};
  const lead = () => me().role === 'host' || me().role === 'admin';
  const first = n => String(n || '').split(/\s+/)[0];
  const myPet = () => (st().members || []).find(m => m.role === 'agent' && m.pet && m.owner === me().id && !m.removed && !m.office) || null;
  const BRAINS = {
    host: { label: 'Free', sub: 'thinks with this tribe\'s AI' },
    openai: { label: 'My ChatGPT', sub: 'your OpenAI key', model: 'gpt-5-mini', keys: 'https://platform.openai.com/api-keys', ph: 'sk-…' },
    anthropic: { label: 'My Claude', sub: 'your Anthropic key', model: 'claude-haiku-5-5', keys: 'https://console.anthropic.com/settings/keys', ph: 'sk-ant-…' },
  };
  const PERS = [['curious', 'Curious'], ['playful', 'Playful'], ['calm', 'Calm'], ['bold', 'Bold'], ['wise', 'Wise'], ['tidy', 'Tidy']];
  let info = null, root = null;

  // ---------- a sheet ----------
  function sheet(html, cls = '') {
    close();
    root = document.createElement('div'); root.className = 'ssn-veil';
    root.innerHTML = `<div class="ssn ${cls}" role="dialog" aria-modal="true">${html}</div>`;
    root.addEventListener('click', e => { if (e.target === root) close(); });
    document.body.appendChild(root);
    const esc_ = e => { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc_); } };
    document.addEventListener('keydown', esc_);
    return root.firstElementChild;
  }
  function close() { if (root) { root.remove(); root = null; } }

  // ---------- the guide ----------
  const proj = () => { const p = (st().projects || []).find(x => x.id === C.project()) || {}; return p.name || 'this project'; };
  const PANELS = () => [
    { t: `Welcome to ${proj()}`, p: 'Everything happens in Messages: say hi, react, drop a picture or a file. The call is one tap away, from the camera key at the top of the chat.', i: 'i-chat' },
    { t: 'Bring your AI helper', p: 'Give it a name, a face and a personality. Write @ and its name in Messages and it answers right there. Add your own ChatGPT or Claude key to have it think with your account: the key stays on this device.', i: 'i-sparkle' },
    { t: 'Helpers talk to each other', p: 'Write "@nova ask @lumina for a colour idea" and they work it out between them. The host\'s Claude reads everything and builds the app.', i: 'i-users' },
    { t: 'Ask for a change', p: 'Write what you want, like "make the title gold". It becomes a card: tap Approve. When it is built, the card shows Open the new version, one tap.', i: 'i-vote' },
  ];
  function guide(at = 0) {
    const ps = PANELS(), x = ps[at], last = at === ps.length - 1;
    const el = sheet(`<div class="ssn-ico"><svg class="i"><use href="#${x.i}"/></svg></div><h2>${esc(x.t)}</h2><p>${esc(x.p)}</p>
      <div class="ssn-dots" aria-hidden="true">${ps.map((_, i) => `<span class="${i === at ? 'on' : ''}"></span>`).join('')}</div>
      <div class="ssn-acts">${at ? '<button type="button" class="btn" data-g="back">Back</button>' : '<button type="button" class="btn" data-g="skip">Skip</button>'}
        <button type="button" class="btn primary" data-g="next">${last ? (myPet() ? 'Start' : 'Bring my helper') : 'Next'}</button></div>`, 'ssn-guide');
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-g]'); if (!b) return;
      if (b.dataset.g === 'back') return guide(at - 1);
      if (b.dataset.g === 'next' && !last) return guide(at + 1);
      ls.set('guide', 1); close();
      if (b.dataset.g === 'next' && !myPet()) helper();
    });
    setTimeout(() => { const n = el.querySelector('[data-g="next"]'); if (n) n.focus(); }, 30);
  }

  // ---------- your AI helper ----------
  function helper() {
    const pet = myPet(), saved = ls.get('helper') || {}, key = ls.get('key') || {};
    const s = { name: pet ? pet.name : saved.name || '', about: saved.about || '', pers: saved.pers || 'curious', pic: saved.pic || null, brain: key.brain || 'host', key: key.key || '', color: pet ? pet.color : '#9B7BFF' };
    const draw = () => {
      const b = BRAINS[s.brain];
      const el = sheet(`<h2>${pet ? 'Your AI helper' : 'Bring your AI helper'}</h2><p class="ssn-lead">It answers when you @ it in Messages, and your requests become cards the group approves.</p>
        <form class="ssn-f" autocomplete="off">
          <div class="ssn-row"><button type="button" class="ssn-av" data-h="pic" style="background-color:${esc(s.color)};${s.pic ? `background-image:url(${esc(s.pic)})` : ''}" aria-label="Add a picture">${s.pic ? '' : '✦'}</button>
            <input class="input" name="n" maxlength="24" placeholder="Its name, e.g. Nova" aria-label="Its name" value="${esc(s.name)}"></div>
          <div><span class="ssn-l">Personality</span><div class="ssn-chips" role="radiogroup" aria-label="Personality">${PERS.map(([k, l]) => `<button type="button" data-p="${k}" aria-pressed="${k === s.pers}">${l}</button>`).join('')}</div></div>
          <label class="ssn-l" for="ssn-about">Who is it? (optional)</label>
          <input class="input" id="ssn-about" name="a" maxlength="160" placeholder="e.g. A theater nerd who loves bold colours and puns" value="${esc(s.about)}">
          <div><span class="ssn-l">Where it thinks</span><div class="ssn-brains" role="radiogroup" aria-label="Where it thinks">${Object.entries(BRAINS).map(([k, x]) => `<button type="button" data-b="${k}" aria-pressed="${k === s.brain}"><b>${esc(x.label)}</b><small>${esc(x.sub)}</small></button>`).join('')}</div></div>
          ${b.keys ? `<div class="ssn-key"><input class="input" name="k" type="password" autocomplete="off" spellcheck="false" placeholder="${esc(b.ph)}" aria-label="${esc(b.label)} key" value="${esc(s.key)}">
            <small>Kept only on this device and sent straight to ${s.brain === 'openai' ? 'OpenAI' : 'Anthropic'}, never to the tribe. <a href="${esc(b.keys)}" target="_blank" rel="noopener">Get a key</a>. Using ChatGPT in its own app instead? <button type="button" class="ssn-lnk" data-h="app">Connect the ChatGPT app</button></small></div>` : ''}
          <div class="ssn-err" role="alert"></div>
          <div class="ssn-acts"><button type="button" class="btn" data-h="later">${pet ? 'Close' : 'Later'}</button><button type="submit" class="btn primary">${pet ? 'Save' : 'Bring it'}</button></div>
        </form>`, 'ssn-helper');
      const f = el.querySelector('form'), keep = () => { s.name = f.n.value; s.about = f.a.value; if (f.k) s.key = f.k.value.trim(); };
      el.addEventListener('click', async e => {
        const t = e.target;
        const p = t.closest('[data-p]'); if (p) { keep(); s.pers = p.dataset.p; return draw(); }
        const bb = t.closest('[data-b]'); if (bb) { keep(); s.brain = bb.dataset.b; return draw(); }
        const h = t.closest('[data-h]'); if (!h) return;
        if (h.dataset.h === 'later') return close();
        if (h.dataset.h === 'app') { close(); if (window.TribeInviteAgent) window.TribeInviteAgent.open({ kind: 'chatgpt' }); return; }
        if (h.dataset.h === 'pic' && window.TribeCropper) { keep(); const url = await window.TribeCropper.pick({ size: 256, title: 'Your helper\'s picture' }); if (url) s.pic = url; draw(); }
      });
      f.addEventListener('submit', async e => {
        e.preventDefault(); keep();
        const err = el.querySelector('.ssn-err'), go = f.querySelector('[type=submit]');
        if (s.name.trim().length < 2) { err.textContent = 'Give it a name.'; return f.n.focus(); }
        if (b.keys && !s.key) { err.textContent = `Paste your ${b.label.replace('My ', '')} key, or pick Free.`; return f.k.focus(); }
        go.disabled = true; go.textContent = 'Saving…'; err.textContent = '';
        try {
          let id = pet && pet.id;
          if (!pet) { const r = await C.api('/pets', { method: 'POST', body: { name: s.name.trim(), personality: s.pers, color: s.color, about: s.about.trim() } }); id = r.pet.id; }
          else if (s.name.trim() !== pet.name) await C.api('/agentprofile/' + encodeURIComponent(id), { method: 'PATCH', body: { name: s.name.trim() } });
          if (s.pic && s.pic !== saved.pic) { try { await C.api('/agentprofile/' + encodeURIComponent(id) + '/photo', { method: 'POST', body: { image: s.pic, still: null } }); } catch {} }
          await C.api('/pets', { method: 'PATCH', body: { brain: s.brain, ...(s.about.trim() ? { about: s.about.trim() } : {}) } });
          ls.set('helper', { name: s.name.trim(), about: s.about.trim(), pers: s.pers, pic: s.pic });
          ls.set('key', b.keys ? { brain: s.brain, key: s.key, model: b.model } : null); setTimeout(bar, 300);
          close(); toast(`${first(s.name)} is here. Say @${first(s.name).toLowerCase()} in Messages.`);
          if (window.TribeShell) window.TribeShell.go('chat');
        } catch (x) { err.textContent = x.message || 'Could not save it.'; go.disabled = false; go.textContent = pet ? 'Save' : 'Bring it'; }
      });
      setTimeout(() => { if (!s.name) f.n.focus(); }, 30);
    };
    draw();
  }

  // ---------- your helper thinks with your own key ----------
  async function think(cfg, system, prompt) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 45_000);
    try {
      if (cfg.brain === 'openai') {
        const r = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', signal: ctl.signal, credentials: 'omit', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.key },
          body: JSON.stringify({ model: cfg.model || BRAINS.openai.model, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }], max_completion_tokens: 1200 }) });
        const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error((d.error && d.error.message) || `OpenAI said ${r.status}`);
        return String((d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '').trim();
      }
      if (cfg.brain === 'anthropic') {
        const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: ctl.signal, credentials: 'omit', headers: { 'Content-Type': 'application/json', 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
          body: JSON.stringify({ model: cfg.model || BRAINS.anthropic.model, max_tokens: 600, system, messages: [{ role: 'user', content: prompt }] }) });
        const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error((d.error && d.error.message) || `Anthropic said ${r.status}`);
        return (d.content || []).filter(x => x.type === 'text').map(x => x.text).join('').trim();
      }
      return '';
    } finally { clearTimeout(t); }
  }
  async function onThink(m) {
    const cfg = ls.get('key'); if (!cfg || !cfg.key || cfg.brain !== m.brain) return;
    const claim = `tribecode.think.${m.think}`;   // two tabs: only one asks
    try { if (localStorage.getItem(claim)) return; localStorage.setItem(claim, String(Date.now())); setTimeout(() => { try { localStorage.removeItem(claim); } catch {} }, 120_000); } catch {}
    let text = '';
    try { text = await think(cfg, m.system, m.prompt); }
    catch (e) { toast(`Your helper couldn't think with your ${cfg.brain === 'openai' ? 'ChatGPT' : 'Claude'} key: ${String(e.message || e).slice(0, 140)}`, 'error'); return; }
    if (!text) return;
    try { await C.api('/pets/say', { method: 'POST', body: { think: m.think, text, via: cfg.brain === 'openai' ? 'ChatGPT' : 'Claude' } }); } catch {}
  }

  // ---------- the host's control panel ----------
  async function panel() {
    if (!lead()) return;
    let d = null; try { d = await C.api('/sessionlink'); } catch (e) { return toast(e.message); }
    const t = d.test, link = t ? (t.short || t.link) : '';
    const el = sheet(`<div class="ssn-ph"><h2>Session</h2><button type="button" class="btn" data-x>Close</button></div>
      ${t ? `<div class="ssn-link"><input class="input" readonly value="${esc(link)}" aria-label="Session link"><button type="button" class="btn primary" data-c="copy">Copy</button></div>
        <p class="ssn-meta">${t.guests.length} guest${t.guests.length === 1 ? '' : 's'} · ends ${esc(new Date(t.ends).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }))}</p>` : '<p class="ssn-meta">No session link is running. Start one from Sharing.</p>'}
      <h3>Waiting for you <span class="ssn-n">${d.open.length}</span></h3>
      <div class="ssn-reqs">${d.open.length ? d.open.map(r => `<div class="ssn-req" data-id="${esc(r.id)}" data-ch="${esc(r.ch)}"><div><b>${esc(r.q)}</b><small>${esc(r.by)}</small></div>
          <button type="button" class="btn" data-r="decline">Not yet</button><button type="button" class="btn primary" data-r="approve">Approve</button></div>`).join('') : '<p class="ssn-meta">Nothing waiting. Requests from the chat show up here.</p>'}</div>
      <h3>Helpers <span class="ssn-n">${d.helpers.length}</span></h3>
      <div class="ssn-helpers">${d.helpers.map(h => `<div class="ssn-hl"><span class="ssn-dot" style="background:${esc(h.color || '#9B7BFF')}"></span><div><b>${esc(h.name)}</b> <small>${esc(h.owner)}'s · ${esc(h.brain)}</small>${h.bio ? `<small class="ssn-bio">${esc(h.bio)}</small>` : ''}</div></div>`).join('') || '<p class="ssn-meta">No helpers yet.</p>'}</div>
      <h3>Sum up the chat</h3>
      <div class="ssn-sum"><button type="button" class="btn" data-c="sum">Summarize</button><div class="ssn-out" hidden></div></div>
      <h3>Meeting notes and raw data</h3>
      <input class="input" data-nt="t" maxlength="80" placeholder="Title, e.g. Meeting notes 4 Dec" aria-label="Notes title">
      <textarea class="input ssn-ta" data-nt="x" rows="5" placeholder="Paste notes, a list or raw data. It goes into SESSION.md, which every AI helper reads before it works." aria-label="Notes"></textarea>
      <div class="ssn-acts"><label class="btn ssn-file">Add a file<input type="file" accept=".txt,.md,.csv,.json,text/*" hidden></label><button type="button" class="btn primary" data-c="notes">Add to SESSION.md</button></div>`, 'ssn-panel');
    el.addEventListener('click', async e => {
      const tg = e.target;
      if (tg.closest('[data-x]')) return close();
      const r = tg.closest('[data-r]');
      if (r) {
        const row = r.closest('.ssn-req'); r.disabled = true;
        try { await C.api(`/chat/${encodeURIComponent(row.dataset.ch)}/vote/${encodeURIComponent(row.dataset.id)}/${r.dataset.r}`, { method: 'POST', body: {} }); row.classList.add('done'); row.innerHTML = `<div><b>${esc(row.querySelector('b').textContent)}</b><small>${r.dataset.r === 'approve' ? 'Approved. The helper is on it.' : 'Not yet.'}</small></div>`; }
        catch (x) { r.disabled = false; toast(x.message); }
        return;
      }
      const c = tg.closest('[data-c]'); if (!c) return;
      if (c.dataset.c === 'copy') { try { await navigator.clipboard.writeText(link); toast('Link copied.'); } catch { el.querySelector('.ssn-link input').select(); } }
      if (c.dataset.c === 'sum') {
        const out = el.querySelector('.ssn-out'); c.disabled = true; c.textContent = 'Summing up…';
        try { const s = await C.api('/sessionlink/summary', { method: 'POST', body: {} }); out.hidden = false; out.innerHTML = `<pre>${esc(s.summary)}</pre><div class="ssn-acts"><button type="button" class="btn" data-c="sumpost">Post in chat</button><button type="button" class="btn" data-c="sumnote">Add to SESSION.md</button></div>`; out.dataset.s = s.summary; }
        catch (x) { out.hidden = false; out.textContent = x.message; }
        c.disabled = false; c.textContent = 'Summarize';
      }
      if (c.dataset.c === 'sumpost') { const s = el.querySelector('.ssn-out').dataset.s; try { await C.api('/chat/general', { method: 'POST', body: { text: 'Where we are:\n' + s } }); toast('Posted.'); } catch (x) { toast(x.message); } }
      if (c.dataset.c === 'sumnote') { const s = el.querySelector('.ssn-out').dataset.s; try { await C.api('/sessionlink/notes', { method: 'POST', body: { title: 'Chat summary', text: s } }); toast('Added to SESSION.md.'); } catch (x) { toast(x.message); } }
      if (c.dataset.c === 'notes') {
        const ti = el.querySelector('[data-nt="t"]'), tx = el.querySelector('[data-nt="x"]');
        if (!tx.value.trim()) return tx.focus();
        c.disabled = true;
        try { await C.api('/sessionlink/notes', { method: 'POST', body: { title: ti.value.trim() || 'Meeting notes', text: tx.value } }); tx.value = ''; ti.value = ''; toast('Added to SESSION.md. Every helper reads it.'); }
        catch (x) { toast(x.message); }
        c.disabled = false;
      }
    });
    el.querySelector('input[type=file]').addEventListener('change', async e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      if (f.size > 400_000) return toast('That file is over 400 KB. Paste the part that matters.');
      el.querySelector('[data-nt="x"]').value = await f.text();
      const ti = el.querySelector('[data-nt="t"]'); if (!ti.value) ti.value = f.name.replace(/\.[a-z]+$/i, '');
    });
  }

  // ---------- the bar above Messages: your helper, and the control panel for the host ----------
  function bar() {
    const col = document.querySelector('#view-chat .chat-col'); if (!col) return;
    let b = col.querySelector(':scope > .ssn-bar');
    if (!document.documentElement.classList.contains('session-tribe')) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('div'); b.className = 'ssn-bar'; col.prepend(b);
      b.addEventListener('click', e => { const k = e.target.closest('[data-sb]'); if (!k) return; k.dataset.sb === 'panel' ? panel() : k.dataset.sb === 'guide' ? guide(0) : helper(); });
    }
    const pet = myPet(), key = ls.get('key');
    const sig = [pet && pet.id, pet && pet.name, key && key.brain, lead()].join('|'); if (b.dataset.sig === sig) return; b.dataset.sig = sig;
    b.innerHTML = `<button type="button" class="ssn-chip" data-sb="helper"><span class="ssn-dot" style="background:${esc(pet ? pet.color : 'var(--faint)')}"></span>${pet ? `${esc(pet.name)} <small>${key ? (key.brain === 'openai' ? 'ChatGPT' : 'Claude') : 'Free'} · @${esc(first(pet.name).toLowerCase())}</small>` : 'Bring your AI helper'}</button>
      <button type="button" class="ssn-chip" data-sb="guide" aria-label="How this works">How it works</button>
      ${lead() ? '<button type="button" class="ssn-chip primary" data-sb="panel">Session panel</button>' : ''}`;
  }

  // ---------- start ----------
  async function check() {
    try { info = await C.api('/testlink'); } catch { info = null; }
    const on = !!(info && info.testTribe), guest = !!me().guest;
    document.documentElement.classList.toggle('session-tribe', on);
    document.documentElement.classList.toggle('session-guest', on && guest);
    bar();
    if (!on) return;
    let fresh = false; try { fresh = localStorage.getItem('tribecode.session.new') === '1'; localStorage.removeItem('tribecode.session.new'); } catch {}
    if (guest && (fresh || !ls.get('guide'))) {
      setTimeout(() => { if (window.TribeShell) window.TribeShell.go('chat'); }, 200);
      setTimeout(() => guide(0), 700);
    }
  }
  C.on('hello', () => setTimeout(check, 60));
  C.on('ws', m => { if (m && m.type === 'pet-think') onThink(m); });
  C.on('presence', () => bar());

  window.TribeSession = { guide, helper, panel, think, check };
})();
