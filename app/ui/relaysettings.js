// Calls that work anywhere (docs/TEST-LINK.md): Settings › Tribe & admin › Calls. The host picks a relay, pastes its
// key and presses Test. The key goes to the server only (server/calls.js); this page learns just whether one is saved.
//   Cloudflare (recommended): 1,000 GB free a month, then $0.05 per GB. A Turn Token ID and an API token.
//   Metered Open Relay: 20 GB a month free. The app name from your Metered address and an API key.
// Public: window.TribeRelaySettings = { mount(el) }
(function () {
  'use strict';
  const C = () => window.TribeClient;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (m, k) => (window.TribeApp && window.TribeApp.toast ? window.TribeApp.toast(m, k) : null);
  const NAMES = { cloudflare: 'Cloudflare', metered: 'Metered Open Relay', none: 'No relay' };

  function mount(el) {
    let relay = { provider: 'none' }, pick = '', editing = false, line = '';
    async function load() { try { relay = (await C().api('/calls/config')).relay || { provider: 'none' }; } catch { relay = { provider: 'none' }; } pick = relay.on ? relay.provider : (pick || 'cloudflare'); draw(); }
    function draw() {
      if (!el.isConnected) return;
      const on = !!relay.on;
      if (on && !editing) {
        el.innerHTML = `<div class="rl-on"><span class="rl-dot" data-ok="${relay.ok === false ? 'no' : relay.ok ? 'yes' : ''}" aria-hidden="true"></span><div><b>${esc(NAMES[relay.provider])}</b>
            <small>${esc(relay.provider === 'cloudflare' ? 'Turn Token ID ' + (relay.keyId || '').slice(0, 6) + '…' : (relay.app || '') + '.metered.live')}. Key saved on this computer.${relay.checked ? ` ${relay.ok ? 'Worked' : 'Failed'} on the last test.` : ''}</small></div></div>
          <p class="rl-line" id="rl-line" role="status">${esc(line)}</p>
          <div class="rl-acts"><button type="button" class="btn primary" id="rl-test">Test</button><button type="button" class="btn" id="rl-change">Change</button><button type="button" class="btn" id="rl-off">Turn off</button></div>`;
        el.querySelector('#rl-test').onclick = test;
        el.querySelector('#rl-change').onclick = () => { editing = true; line = ''; draw(); };
        el.querySelector('#rl-off').onclick = () => save({ provider: 'none' }, 'Relay turned off. Calls connect directly, as before.');
        return;
      }
      const cf = pick === 'cloudflare';
      el.innerHTML = `<div class="rl-pick" role="radiogroup" aria-label="Relay">
          <label class="rl-opt"><input type="radio" name="rl-p" value="cloudflare"${cf ? ' checked' : ''}><span><b>Cloudflare</b> <i class="rl-rec">Recommended</i><small>1,000 GB free a month, then $0.05 per GB.</small></span></label>
          <label class="rl-opt"><input type="radio" name="rl-p" value="metered"${cf ? '' : ' checked'}><span><b>Metered Open Relay</b><small>20 GB a month free, with a sign-up.</small></span></label>
        </div>
        <form class="rl-form" id="rl-form" autocomplete="off">
          ${cf ? `<input class="input" id="rl-a" placeholder="Turn Token ID" aria-label="Turn Token ID" maxlength="80" spellcheck="false" value="${esc(relay.provider === 'cloudflare' && relay.keyId || '')}">
                  <input class="input" id="rl-b" type="password" placeholder="${relay.provider === 'cloudflare' ? 'API token (saved; paste to replace)' : 'API token'}" aria-label="API token" maxlength="200" spellcheck="false">
                  <small class="rl-help">In Cloudflare: Realtime › TURN Server › Create. Copy the Turn Token ID and the API token.</small>`
                : `<input class="input" id="rl-a" placeholder="App name (the part before .metered.live)" aria-label="Metered app name" maxlength="63" spellcheck="false" value="${esc(relay.provider === 'metered' && relay.app || '')}">
                  <input class="input" id="rl-b" type="password" placeholder="${relay.provider === 'metered' ? 'API key (saved; paste to replace)' : 'API key'}" aria-label="Metered API key" maxlength="200" spellcheck="false">
                  <small class="rl-help">In Metered: Dashboard › TURN Server › your app's API key.</small>`}
          <div class="rl-acts"><button type="submit" class="btn primary" id="rl-save">Save and test</button>${on ? '<button type="button" class="btn" id="rl-cancel">Cancel</button>' : ''}</div>
        </form>
        <p class="rl-line" id="rl-line" role="status">${esc(line || 'Without a relay, calls work as today, and the call says plainly when a friend couldn\'t connect.')}</p>`;
      el.querySelectorAll('input[name="rl-p"]').forEach(r => r.onchange = () => { pick = r.value; line = ''; draw(); });
      const cancel = el.querySelector('#rl-cancel'); if (cancel) cancel.onclick = () => { editing = false; line = ''; draw(); };
      el.querySelector('#rl-form').onsubmit = e => {
        e.preventDefault();
        const a = el.querySelector('#rl-a').value.trim(), b = el.querySelector('#rl-b').value.trim();
        save(cf ? { provider: 'cloudflare', keyId: a, token: b } : { provider: 'metered', app: a, apiKey: b }, null, true);
      };
    }
    async function save(body, msg, thenTest) {
      try { relay = (await C().api('/calls/config', { method: 'PUT', body: { relay: body } })).relay || { provider: 'none' }; editing = false; line = msg || ''; draw(); if (msg) toast(msg); if (thenTest && relay.on) test(); }
      catch (e) { line = e.message; draw(); }
    }
    async function test() {
      line = 'Asking the relay for passwords…'; draw();
      try {
        const r = await C().api('/calls/relay-test', { method: 'POST', body: {} });
        line = r.ok ? `It works. Calls can now connect through ${NAMES[r.provider]} from any network, including mobile data.` : `It didn't work: ${r.error}`;
        await load(); if (r.ok) toast('The call relay works');
      } catch (e) { line = e.message; draw(); }
    }
    load();
  }
  window.TribeRelaySettings = { mount };
})();
