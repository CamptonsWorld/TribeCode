// Flint in Telegram (docs/TELEGRAM.md): Settings › Tribe & admin › Telegram. The host pastes the token BotFather gave,
// taps "Add to a group", and picks what the group shares (mentions only, or the whole chat mirrored). The token goes to
// the server only (server/telegram.js); this page learns the bot's name and whether a group is linked.
// Public: window.TribeTelegram = { mount(el) }
(function () {
  'use strict';
  const C = () => window.TribeClient;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (m, k) => (window.TribeApp && window.TribeApp.toast ? window.TribeApp.toast(m, k) : null);

  function mount(el) {
    let st = null, line = '', editing = false, timer = null;
    async function load() { try { st = await C().api('/telegram'); } catch (e) { st = null; line = e.message; } draw(); }
    const tick = () => { clearTimeout(timer); if (!el.isConnected) return; timer = setTimeout(async () => { if (st && st.on && !st.chat && !editing) { await load(); } tick(); }, 4000); };
    async function patch(body, msg) { try { st = await C().api('/telegram', { method: 'PATCH', body }); line = msg || ''; if (msg) toast(msg); } catch (e) { line = e.message; } draw(); }

    function draw() {
      if (!el.isConnected) return;
      if (!st) { el.innerHTML = `<p class="rl-line" role="status">${esc(line || 'Looking…')}</p>`; return; }
      if (!st.on || editing) {
        el.innerHTML = `<ol class="tg-steps">
            <li>In Telegram, open <a href="https://t.me/BotFather" target="_blank" rel="noopener">@BotFather</a> and send <code>/newbot</code>.</li>
            <li>Name it Flint and pick a username that ends in <code>bot</code>.</li>
            <li>Paste the token BotFather gives you here.</li>
          </ol>
          <form class="rl-form" id="tg-form" autocomplete="off">
            <input class="input" id="tg-token" type="password" placeholder="${st.on ? 'New bot token (saved; paste to replace)' : '123456789:AA…'}" aria-label="Bot token" maxlength="80" spellcheck="false">
            <div class="rl-acts"><button type="submit" class="btn primary" id="tg-save">Save</button>${st.on ? '<button type="button" class="btn" id="tg-cancel">Cancel</button><button type="button" class="btn" id="tg-off">Turn off</button>' : ''}</div>
          </form>
          <p class="rl-line" id="tg-line" role="status">${esc(line || 'The token stays on this computer. Nobody\'s browser gets it.')}</p>`;
        el.querySelector('#tg-form').onsubmit = async e => {
          e.preventDefault();
          const token = el.querySelector('#tg-token').value.trim(); if (!token) return;
          line = 'Checking the token with Telegram…'; el.querySelector('#tg-line').textContent = line;
          try { st = await C().api('/telegram', { method: 'PUT', body: { token } }); editing = false; line = ''; toast(`@${st.bot.username} is ready`); tick(); } catch (err) { line = err.message; }
          draw();
        };
        const cancel = el.querySelector('#tg-cancel'); if (cancel) cancel.onclick = () => { editing = false; line = ''; draw(); };
        const off = el.querySelector('#tg-off'); if (off) off.onclick = async () => { try { st = await C().api('/telegram', { method: 'PUT', body: { token: '' } }); editing = false; line = 'Telegram is off.'; } catch (err) { line = err.message; } draw(); };
        return;
      }
      const bot = st.bot || {}, err = st.status && st.status.ok === false ? `Telegram isn't answering: ${st.status.error}` : '';
      const head = `<div class="rl-on"><span class="rl-dot" data-ok="${err ? 'no' : 'yes'}" aria-hidden="true"></span><div><b>@${esc(bot.username)}</b>
          <small>${st.chat ? `Linked to “${esc(st.chat.title)}”. Messages land in ${esc(st.channelName)}.` : 'Ready. Add it to a group to link it.'}</small></div></div>`;
      const hear = bot.readsAll || (st.chat && st.chat.admin) ? '' : `<p class="tg-note">So Flint hears “@flint” in the group: in BotFather send <code>/setprivacy</code>, pick @${esc(bot.username)}, choose Disable, then add the bot again. Or make the bot an admin of the group. “/flint …” works either way.</p>`;
      if (!st.chat) {
        el.innerHTML = `${head}
          <div class="rl-acts"><a class="btn primary" id="tg-add" href="${esc(st.addLink)}" target="_blank" rel="noopener">Add to a group</a><button type="button" class="btn" id="tg-change">Change bot</button></div>
          ${st.pending.length ? `<div class="tg-pending"><small>Groups the bot is in:</small>${st.pending.map(g => `<div class="tg-row"><span>${esc(g.title)}</span><button type="button" class="btn sm" data-tg-link="${esc(g.id)}">Link this group</button></div>`).join('')}</div>` : ''}
          ${hear}
          <p class="rl-line" id="tg-line" role="status">${esc(err || line || 'Add to a group opens Telegram. Pick the group, and it links here by itself.')}</p>`;
        el.querySelectorAll('[data-tg-link]').forEach(b => b.onclick = () => patch({ chat: b.dataset.tgLink }, 'Group linked'));
        el.querySelector('#tg-change').onclick = () => { editing = true; line = ''; draw(); };
        return;
      }
      const chOpts = st.channels.map(c => `<option value="${esc(c.id)}"${c.id === st.channel ? ' selected' : ''}>#${esc(c.name)}</option>`).join('');
      el.innerHTML = `${head}
        <div class="set-seg tg-mode" role="radiogroup" aria-label="What the group shares">
          <button type="button" role="radio" class="${st.mode === 'mentions' ? 'on' : ''}" aria-checked="${st.mode === 'mentions'}" data-tg-mode="mentions">Mentions only</button>
          <button type="button" role="radio" class="${st.mode === 'mirror' ? 'on' : ''}" aria-checked="${st.mode === 'mirror'}" data-tg-mode="mirror">Mirror the chat</button>
        </div>
        <small class="rl-help">${st.mode === 'mirror' ? 'Everything said in the group shows here, and messages in the channel go to the group. The group was told.' : 'Only messages that ask Flint come here, with his answers. A reply here to one of them goes back to the group.'}</small>
        <label class="tg-ch"><span>Channel</span><select class="input" id="tg-channel" aria-label="Channel">${chOpts}</select></label>
        ${hear}
        <div class="rl-acts"><button type="button" class="btn" id="tg-test">Say hello</button><button type="button" class="btn" id="tg-unlink">Unlink group</button><button type="button" class="btn" id="tg-change">Change bot</button></div>
        <p class="rl-line" id="tg-line" role="status">${esc(err || line)}</p>`;
      el.querySelectorAll('[data-tg-mode]').forEach(b => b.onclick = () => { if (b.dataset.tgMode !== st.mode) patch({ mode: b.dataset.tgMode }, b.dataset.tgMode === 'mirror' ? 'Mirroring on. The group was told.' : 'Mentions only'); });
      el.querySelector('#tg-channel').onchange = e => patch({ channel: e.target.value }, 'Channel changed');
      el.querySelector('#tg-test').onclick = async () => { try { await C().api('/telegram/test', { method: 'POST', body: {} }); line = 'Flint said hello in the group.'; } catch (e) { line = e.message; } draw(); };
      el.querySelector('#tg-unlink').onclick = () => patch({ unlink: true }, 'Group unlinked');
      el.querySelector('#tg-change').onclick = () => { editing = true; line = ''; draw(); };
    }
    load().then(tick);
  }
  window.TribeTelegram = { mount };
})();
