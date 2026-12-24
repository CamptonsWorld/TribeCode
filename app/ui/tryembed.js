// Test guests (app/ui/trytest.html opens TribeCode in its drawer as /?embed=try): only the tribe's Messages and its call.
// No rail, sidebar, Dashboard, tours or other sections: whatever tries to open another screen comes back to Messages.
// The call stays one tap away (the chat header's call key, and the Call key in the test page's own bar).
(function () {
  if (new URLSearchParams(location.search).get('embed') !== 'try') return;
  const root = document.documentElement; root.classList.add('try-embed');
  try { localStorage.setItem('tribecode.intro.v1', 'seen'); } catch {}
  const css = document.createElement('style');
  css.textContent = `
    html.try-embed .rail, html.try-embed .titlebar, html.try-embed .nest, html.try-embed #tabbar, html.try-embed #tour-room,
    html.try-embed .tst-strip, html.try-embed #tst-strip, html.try-embed .flint-full, html.try-embed .fr-card, html.try-embed .onb, html.try-embed #onboarding,
    html.try-embed .flint-tour, html.try-embed .nextstep, html.try-embed .signup-nudge { display: none !important; }
    html.try-embed .window { grid-template-columns: 1fr !important; grid-template-rows: 1fr !important; }
    html.try-embed .main { grid-column: 1 / -1 !important; grid-row: 1 / -1 !important; }`;
  (document.head || root).appendChild(css);
  const toChat = () => { const S = window.TribeShell, A = window.TribeApp; if (document.body && document.body.dataset.view !== 'chat') { if (S) S.go('chat'); else if (A && A.show) A.show('chat'); } };
  const boot = () => {
    if (!document.body) return setTimeout(boot, 50);
    new MutationObserver(() => { clearTimeout(boot.t); boot.t = setTimeout(toChat, 80); }).observe(document.body, { attributes: true, attributeFilter: ['data-view'] });
    const C = window.TribeClient; if (C && C.on) C.on('hello', () => setTimeout(toChat, 50));
    setTimeout(toChat, 300);
  };
  boot();
})();
