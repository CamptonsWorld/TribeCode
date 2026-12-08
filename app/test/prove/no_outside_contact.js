// PROMISE: No tracking. By itself TribeCode contacts nothing but a check for a new version.
// A real server (no test switches) is started, a tribe is made, a message and a task are written, and the real app is
// opened in a real browser and clicked around. The server process and the browser are both watched. Any lookup of, or
// connection to, an address that is not this computer fails the proof and is named.
'use strict';
const assert = require('node:assert/strict');
const { startServer, LOCAL, sleep } = require('./lib.js');

(async () => {
  const s = await startServer();
  let browser;
  try {
    const boot = await s.api()('/bootstrap', 'POST', { name: 'Prover' });
    assert.equal(boot.status, 200, 'a tribe is made');
    const api = s.api(boot.token);
    await api('/chat/general', 'POST', { text: 'hello from the proof' });
    await api('/tasks', 'POST', { title: 'A task for the proof' });
    await api('/invites', 'POST', {});   // a link for a friend on the same network: still no outside contact

    const { chromium } = require('playwright');
    browser = await chromium.launch();
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const seen = new Set();
    await ctx.route('**/*', route => {
      const u = new URL(route.request().url());
      if ((u.protocol === 'http:' || u.protocol === 'https:' || u.protocol === 'ws:' || u.protocol === 'wss:') && !LOCAL.test(u.hostname)) { seen.add(u.host); return route.abort(); }
      return route.continue();
    });
    ctx.on('websocket', () => {});
    const page = await ctx.newPage();
    page.on('websocket', ws => { try { const u = new URL(ws.url()); if (!LOCAL.test(u.hostname)) seen.add(u.host); } catch {} });
    await page.addInitScript(([url, token]) => { try { localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'Prover', server: { url, token } })); } catch {} }, [s.base, boot.token]);
    await page.goto(s.base + '/?skipIntro=1', { waitUntil: 'load' });
    await sleep(4000);
    for (const key of ['Control+k', 'Escape']) { try { await page.keyboard.press(key); } catch {} await sleep(300); }
    await sleep(2500);
    assert.ok(await page.evaluate(() => !!window.TribeShell && !!document.querySelector('textarea, [contenteditable]')), 'the real app is open and signed in');

    // The two things TribeCode does contact by itself, both written on the Proof page ("What leaves this computer").
    // Anything else, even once, fails the proof.
    const KNOWN = {
      'api.github.com': 'a look at GitHub for a newer TribeCode version (the host only, at most every six hours)',
      'huggingface.co': 'a copy from source only: Flint\'s small word model, fetched once (the installed app ships it)',
    };
    // Hugging Face answers huggingface.co with a redirect to its own download servers (us.aws.cdn.hf.co,
    // cas-bridge.xethub.hf.co, cdn-lfs*.huggingface.co: the same hosts server/packs.js accepts). That is the same one
    // fetch of the same model file, so it counts as the huggingface.co line, not as a new contact.
    const known = h => KNOWN[h] ? h : (/(^|\.)hf\.co$|^cdn-lfs(-[a-z0-9-]+)?\.huggingface\.co$/.test(h) ? 'huggingface.co' : '');
    const all = [...new Set(s.outside())], server = all.filter(h => !known(h)), web = [...seen];
    assert.deepEqual(server, [], 'the server reached outside this computer: ' + server.join(', '));
    assert.deepEqual(web, [], 'the app in the browser reached outside this computer: ' + web.join(', '));
    console.log('ok: the app in the browser contacted nothing outside this computer, and the server only what is listed');
    for (const h of all) console.log('    listed: ' + h + ', ' + KNOWN[known(h)] + (known(h) !== h ? ' (Hugging Face\'s download server)' : ''));
  } finally { if (browser) await browser.close(); await s.stop(); }
})().catch(e => { console.error(e.message || e); process.exit(1); });
