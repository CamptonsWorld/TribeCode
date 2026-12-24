// Named session links (docs/SESSION-LINKS.md): tribecode.org/<name> (a folder with a one-line index.html) reads
// /links.json and hands the friend to the join page (app/go.html) for that host and code. A hash overrides the host for a
// day when the address changed: tribecode.org/ucps#<quick tunnel name>. Works at tribecode.org and <owner>.github.io/<repo>/.
(function () {
  var parts = location.pathname.split('/').filter(Boolean), name = (parts[parts.length - 1] || '').toLowerCase();
  if (/\.html?$/.test(name)) name = (parts[parts.length - 2] || '').toLowerCase();
  var root = location.pathname.replace(/\/[^/]*\/?(index\.html)?$/, '/').replace(/[^/]*$/, '');
  var say = function (h, p) { document.getElementById('h').textContent = h; document.getElementById('p').textContent = p; };
  var go = function (e) {
    var hash = location.hash.replace(/^#/, '');
    if (/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/i.test(hash)) return location.replace(root + 'app/go.html#' + hash.toLowerCase() + '/' + (e.c || name));
    if (e.s && /^https:\/\/[^/\s?#]+$/.test(e.s)) return location.replace(root + 'app/go.html#s=' + encodeURIComponent(e.s) + '&c=' + encodeURIComponent(e.c || name));
    if (e.t && /^[a-z0-9-]{3,63}$/i.test(e.t)) return location.replace(root + 'app/go.html#' + e.t.toLowerCase() + '/' + (e.c || name));
    say((e.name || 'This session') + ' is not open right now', 'Ask the host for a fresh link, or try again later.');
  };
  fetch(root + 'links.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (all) {
    var e = all && all[name]; if (!e || name[0] === '_') return say('No session called "' + name + '"', 'Check the link with whoever sent it.');
    document.title = (e.name || name) + ' · TribeCode'; go(e);
  }).catch(function () { say('Could not open the link', 'Check your connection and try again.'); });
})();
