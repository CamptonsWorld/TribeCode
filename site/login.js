// Log in on the website (docs/SIGN-IN-PLAIN.md): "Which tribe?" You log in to your tribe, not to TribeCode, so this
// page only finds the tribe and sends you to its own sign-in page (<name>.tribecode.org/signin.html). A cloud tribe's
// name is checked first (start.tribecode.org/api/check), so a wrong name says so here. Names used on this device are
// remembered here (localStorage, names only) and offered next time. Nothing is signed in on this page.
(function () {
  'use strict';
  var ROOT = 'tribecode.org', KEY = 'tribecode.login.tribes.v1', RESERVED = { www: 1, start: 1, auth: 1, app: 1, api: 1 };
  var $ = function (id) { return document.getElementById(id); };
  var form = $('lg-form'), inp = $('lg-name'), go = $('lg-go'), link = $('lg-link'), err = $('lg-err'), recent = $('lg-recent'), list = $('lg-list');
  if (!form || !inp) return;
  var t = function (s) { return window.TribeLang && window.TribeLang.t ? window.TribeLang.t(s) : s; };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var start = function () { var v = ''; try { v = localStorage.getItem('tribecode.cloud.start') || ''; } catch (e) {} return (v || 'https://start.' + ROOT).replace(/\/+$/, ''); };
  var slug = function (s) { return String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40); };
  var home = function (name) { return 'https://' + name + '.' + ROOT; };

  // What the person typed: a cloud tribe's name, its link (tribecode.org/t/<name>, <name>.tribecode.org), or the link
  // of a tribe somewhere else (someone's computer, their own address).
  function parse(raw) {
    var s = String(raw || '').trim(); if (!s) return null;
    if (/^https?:\/\//i.test(s) || (/^[^\s/]+\.[a-z]{2,}(?::\d+)?(\/|$)/i.test(s) && !/\s/.test(s)) || /^localhost(?::\d+)?(\/|$)/i.test(s)) {
      var u; try { u = new URL(/^https?:\/\//i.test(s) ? s : (/^localhost/i.test(s) ? 'http://' : 'https://') + s); } catch (e) { return null; }
      if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
      var h = u.hostname.toLowerCase(), m;
      if ((h === ROOT || h === 'www.' + ROOT) && (m = /^\/t\/([a-z0-9-]{1,40})\/?$/i.exec(u.pathname))) return { name: slug(m[1]) };
      if (h.slice(-ROOT.length - 1) === '.' + ROOT) { var sub = h.slice(0, -ROOT.length - 1); return sub.indexOf('.') < 0 && !RESERVED[sub] ? { name: sub } : null; }
      if (h === ROOT) return null;
      return { url: u.origin + '/signin.html', host: u.host };
    }
    var n = slug(s); return n && !RESERVED[n] ? { name: n } : null;
  }

  // ---------- names used on this device ----------
  function saved() { try { var a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter(function (x) { return x && /^[a-z0-9-]{1,40}$/.test(x.name); }).slice(0, 8) : []; } catch (e) { return []; } }
  function remember(name) { var a = saved().filter(function (x) { return x.name !== name; }); a.unshift({ name: name, at: Date.now() }); try { localStorage.setItem(KEY, JSON.stringify(a.slice(0, 8))); } catch (e) {} }
  function forget(name) { try { localStorage.setItem(KEY, JSON.stringify(saved().filter(function (x) { return x.name !== name; }))); } catch (e) {} draw(); }
  function draw() {
    var a = saved(); recent.hidden = !a.length;
    list.innerHTML = a.map(function (x) { return '<li class="lg-item"><a class="lg-tribe mono" href="' + home(x.name) + '/signin.html">' + esc(x.name) + '.' + ROOT + '</a><button type="button" class="lg-forget" data-forget="' + esc(x.name) + '" aria-label="' + esc(t('Forget this tribe')) + '" title="' + esc(t('Forget this tribe')) + '">×</button></li>'; }).join('');
  }
  list.addEventListener('click', function (e) { var b = e.target.closest ? e.target.closest('[data-forget]') : null; if (b) forget(b.getAttribute('data-forget')); });

  function fail(html) { err.innerHTML = html; err.hidden = false; go.disabled = false; inp.focus(); }
  function hint() { var p = parse(inp.value); link.textContent = !p ? '' : p.name ? p.name + '.' + ROOT : p.host; err.hidden = true; }
  inp.addEventListener('input', hint);

  form.addEventListener('submit', function (e) {
    e.preventDefault(); err.hidden = true;
    var p = parse(inp.value);
    if (!p) return fail(esc(t('Type the name of your tribe, or paste its link.')));
    if (p.url) { location.href = p.url; return; }
    go.disabled = true;
    var open = function () { remember(p.name); location.href = home(p.name) + '/signin.html'; };
    var ctl = window.AbortController ? new AbortController() : null, timer = setTimeout(function () { if (ctl) ctl.abort(); }, 6000);
    fetch(start() + '/api/check?name=' + encodeURIComponent(p.name), ctl ? { signal: ctl.signal } : {})
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        clearTimeout(timer);
        if (j && j.free === true) return fail(t('No tribe is called {0}. Check the spelling, or ask whoever invited you for its link.').replace('{0}', '<b translate="no">' + esc(p.name) + '</b>'));
        open();   // it exists, or the check could not say: the tribe's own page will
      })
      .catch(function () { clearTimeout(timer); open(); });
  });

  try { var q = new URLSearchParams(location.search).get('tribe'); if (q) { inp.value = q; } } catch (e) {}
  hint(); draw();
  window.TribeSiteLogin = { parse: parse, saved: saved, slug: slug };
})();
