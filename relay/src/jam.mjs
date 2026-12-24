// Open game jams between tribes (docs/OPEN-JAMS.md): a jam one tribe runs and any tribe can enter. The jam is kept in the
// Durable Object of the tribe that runs it, so its page works with every tribe asleep, and there is no list of all jams.
//
//   https://<tribe>.<ROOT_DOMAIN>/jam        the page: theme, rules, time, games, votes when it is over
//   https://<tribe>.<ROOT_DOMAIN>/jam.json   the same, for the tribes in it (server/jam.js)
//
// A tribe says everything about itself over its own signed-in host socket, as one frame that replaces the last:
//   { t: 'jam', s: { jam: the jam it runs or null, in: { at, id, entries: [slug], vote: "<tribe>/<slug>" } or null } }
// Its own object passes the second half on, under the tribe's name, with titles from the play links it really keeps. So a
// tribe can only enter its own published games, and only votes as itself. Nobody sees the count before the vote closes.

const NAME = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/, SLUG = /^[a-z0-9][a-z0-9-]{0,47}$/, ID = /^jam-[a-z0-9]{1,20}$/, KEY = /^[a-z0-9-]{1,40}\/[a-z0-9-]{1,48}$/;
const EACH = 5, MOST = 300, LONGEST = 8 * 86_400_000;
const LATE_MS = 3 * 60_000;   // a game sent in the last minute may still be on its way here from its tribe
export const FROM = '_jam:';  // the name one tribe's object uses to talk to another's; no request from outside can have it
const line = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, n);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function clean(j) {
  if (!j || !ID.test(j.id) || !line(j.theme, 80)) return null;
  const [start, end, voteEnd] = [j.start, j.end, j.voteEnd].map(t => Date.parse(t));
  if (!(start <= end && end <= voteEnd && voteEnd - start <= LONGEST)) return null;
  return { id: j.id, theme: line(j.theme, 80), rules: line(j.rules, 600), tribe: line(j.tribe, 48), start, end, voteEnd, closed: j.closed === true, out: (Array.isArray(j.out) ? j.out : []).filter(n => NAME.test(n)).slice(0, 300) };
}
const phaseOf = (j, t = Date.now()) => (j.closed || t >= j.voteEnd ? 'done' : t < j.end ? 'live' : 'voting');
const keyOf = e => `${e.tribe}/${e.slug}`;

export class Jams {
  constructor(state, env, plays) { this.state = state; this.env = env; this.plays = plays; }

  // ---------- from this tribe's host ----------
  async said(name, s) {
    s = s && typeof s === 'object' ? s : {};
    await this.run(s.jam);
    const old = await this.state.storage.get('jamin'), at = s.in && NAME.test(s.in.at) && ID.test(s.in.id) ? s.in : null;
    const now = at && { at: at.at, id: at.id, entries: (Array.isArray(at.entries) ? at.entries : []).filter(x => SLUG.test(x)).slice(0, EACH), vote: KEY.test(at.vote) ? at.vote : '' };
    if (now) await this.state.storage.put('jamin', now); else if (old) await this.state.storage.delete('jamin');
    if (old && (!now || old.at !== now.at || old.id !== now.id)) await this.tell(name, { ...old, entries: [], vote: '' });   // left it
    if (now) await this.tell(name, now);
  }
  // What this tribe publishes changed: the jam it is in hears about it (a game is there once its play link is kept).
  async again(name) { const now = await this.state.storage.get('jamin'); if (now) await this.tell(name, now); }
  async tell(name, now) {
    const kept = await this.plays.all(), off = await this.plays.blocked(name);
    const entries = off ? [] : now.entries.map(x => kept.get(x)).filter(Boolean).map(e => ({ slug: e.slug, title: line(e.title, 80), by: line(e.by, 80), card: e.files.some(f => f.p === '__tribe/card.png') }));
    const m = { id: now.id, entries, vote: now.vote };
    if (now.at === name) return this.take(name, m);
    const r = await this.env.TRIBE.get(this.env.TRIBE.idFromName(now.at)).fetch('https://jam/', { method: 'POST', headers: { 'x-relay-name': FROM + name }, body: JSON.stringify(m) });
    await r.text();
  }

  // ---------- the jam this tribe runs ----------
  async run(raw) {
    const j = clean(raw), had = await this.state.storage.get('jam');
    if (!j) { if (had && !had.hidden) await this.state.storage.put('jam', { ...had, hidden: true }); return; }   // called off, or the tribe's link was turned off: with the same jam back, its games are too
    const same = had && had.id === j.id, out = new Set(j.out);
    const entries = same ? had.entries.filter(e => !out.has(e.tribe)) : [], votes = same ? Object.fromEntries(Object.entries(had.votes).filter(([t]) => !out.has(t))) : {};
    await this.state.storage.put('jam', { ...j, entries, votes });
  }
  // One tribe's games and its vote, passed on by that tribe's own object.
  async take(tribe, m) {
    const j = await this.state.storage.get('jam');
    if (!j || j.hidden || !m || m.id !== j.id || j.out.includes(tribe) || phaseOf(j) === 'done') return false;
    const mine = new Map(j.entries.filter(e => e.tribe === tribe).map(e => [e.slug, e])), others = j.entries.filter(e => e.tribe !== tribe);
    const open = !j.closed && Date.now() < j.end + LATE_MS, room = MOST - others.length;
    const list = m.entries.filter(e => open || mine.has(e.slug)).slice(0, Math.min(EACH, room)).map(e => ({ tribe, slug: e.slug, title: e.title, by: e.by, card: !!e.card, at: (mine.get(e.slug) || { at: Date.now() }).at }));
    const entries = [...others, ...list], votes = { ...j.votes };
    if (phaseOf(j) === 'voting') { if (list.length && m.vote && others.some(e => keyOf(e) === m.vote)) votes[tribe] = m.vote; else delete votes[tribe]; }
    await this.state.storage.put('jam', { ...j, entries, votes });
    return true;
  }

  // ---------- to a visitor ----------
  async view(name) {
    const j = await this.state.storage.get('jam'); if (!j || j.hidden || (await this.plays.blocked(name))) return null;
    const phase = phaseOf(j), n = {}, tribes = new Set(j.entries.map(e => e.tribe)), games = new Set(j.entries.map(keyOf));
    const votes = Object.entries(j.votes).filter(([t, v]) => tribes.has(t) && games.has(v));   // gone with the game or the tribe
    for (const [, v] of votes) n[v] = (n[v] || 0) + 1;
    let entries = j.entries.map(e => ({ tribe: e.tribe, slug: e.slug, title: e.title, by: e.by, card: e.card, at: e.at, ...(phase === 'done' ? { votes: n[keyOf(e)] || 0 } : {}) }));
    entries.sort((a, b) => (phase === 'done' ? b.votes - a.votes : 0) || a.at - b.at);
    if (phase === 'voting') entries = entries.map(e => [Math.random(), e]).sort((a, b) => a[0] - b[0]).map(x => x[1]);   // nobody is first in line for votes
    const iso = t => new Date(t).toISOString();
    return { v: 1, host: name, tribe: j.tribe || name, id: j.id, theme: j.theme, rules: j.rules, start: iso(j.start), end: iso(j.end), voteEnd: iso(j.voteEnd), closed: j.closed, phase, voted: votes.length, entries };
  }
  async serve(req, url, name) {
    if (!/^\/jam(\/|\.json)?$/.test(url.pathname) || !['GET', 'HEAD'].includes(req.method)) return null;
    const v = await this.view(name);
    if (url.pathname === '/jam.json') return Response.json(v || { error: 'no open jam', host: name }, { status: v ? 200 : 404, headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' } });
    const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18)))), root = this.env.ROOT_DOMAIN || 'tribecode.org';
    return new Response(v ? page(v, root, nonce) : none(root), { status: v ? 200 : 404, headers: {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': `default-src 'none'; img-src https://*.${root}; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation` } });
  }
}

const CSS = `body{margin:0;background:#12151A;color:#F8FAFC;font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}main{max-width:880px;margin:0 auto;padding:40px 20px 64px;box-sizing:border-box}
h1{font-size:34px;line-height:1.15;margin:4px 0 10px;overflow-wrap:anywhere}h2{font-size:19px;margin:32px 0 12px}p{margin:0 0 12px;color:#94A3B8}.k{color:#F26B1D;font-weight:600}b{color:#F8FAFC}
.rules{border:1px solid #2A313C;background:#1B2028;border-radius:12px;padding:12px 14px;color:#CBD5E1;overflow-wrap:anywhere}
ul{list-style:none;margin:0;padding:0;display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(230px,1fr))}
li{border:1px solid #2A313C;background:#1B2028;border-radius:12px;overflow:hidden;display:flex;flex-direction:column}li.win{border-color:#F26B1D}
.pic{aspect-ratio:16/9;background:#232A34;display:block;width:100%;object-fit:cover}.t{padding:12px 14px 14px;display:grid;gap:2px;flex:1;align-content:start}.t b{overflow-wrap:anywhere}.t span{color:#94A3B8;font-size:14px;overflow-wrap:anywhere}
a{color:#F8FAFC}.go{display:inline-block;background:#F26B1D;color:#12151A;font-weight:600;text-decoration:none;border-radius:8px;padding:11px 18px}.play{margin:0 14px 14px;text-align:center;border:1px solid #2A313C;border-radius:8px;padding:9px;text-decoration:none}
a:focus-visible{outline:2px solid #F8FAFC;outline-offset:2px}.in{margin-top:32px;border-top:1px solid #2A313C;padding-top:24px}code{color:#F8FAFC;overflow-wrap:anywhere;user-select:all}`;
const shell = (title, head, body) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>${head}<style>${CSS}</style><main>${body}</main></html>`;
const none = root => shell('No open jam · TribeCode', '<meta name="robots" content="noindex">', `<h1>No open jam here right now</h1><p>It was called off, or it has not started yet.</p><p><a href="https://${esc(root)}/">What is TribeCode?</a></p>`);

function page(v, root, nonce) {
  const at = t => `<time datetime="${t}">${esc(new Date(t).toUTCString().replace(/:\d\d GMT$/, ' UTC'))}</time>`, link = `https://${v.host}.${root}/jam`, n = v.entries.length, top = v.phase === 'done' && n && v.entries[0].votes ? v.entries[0].votes : 0;
  const when = v.phase === 'live' ? `Open until ${at(v.end)}, then the tribes vote.` : v.phase === 'voting' ? `Time is up. The tribes vote until ${at(v.voteEnd)}. ${v.voted} voted so far.` : 'This jam is over.';
  const card = e => { const play = `https://${e.tribe}.${root}/play/${e.slug}/`;
    return `<li${top && e.votes === top ? ' class="win"' : ''}>${e.card ? `<img class="pic" loading="lazy" alt="" src="${play}__tribe/card.png">` : ''}<div class="t"><b>${esc(e.title)}</b><span>by ${esc(e.by)}, ${esc(e.tribe)}</span>${v.phase === 'done' ? `<span class="k">${e.votes} vote${e.votes === 1 ? '' : 's'}${top && e.votes === top ? ' · Winner' : ''}</span>` : ''}</div><a class="play" href="${play}" target="_blank" rel="noopener noreferrer">Play</a></li>`; };
  return shell(`${v.theme} · open game jam`, `<meta property="og:title" content="${esc(v.theme)}: an open game jam"><meta property="og:description" content="Run by ${esc(v.tribe)}. Any tribe can enter. Play every game here."><meta property="og:url" content="${esc(link)}"><meta property="og:type" content="website">`,
    `<p class="k">Open game jam by ${esc(v.tribe)}</p><h1>${esc(v.theme)}</h1><p>${when}</p>${v.rules ? `<p class="rules">${esc(v.rules)}</p>` : ''}
<h2>${n ? `${n} game${n === 1 ? '' : 's'}` : 'No games yet'}</h2>${n ? `<ul>${v.entries.map(card).join('')}</ul>` : `<p>${v.phase === 'live' ? 'Be the first one in.' : 'Nobody sent one in this time.'}</p>`}
<div class="in">${v.phase === 'live' ? `<h2>Enter with your friends</h2><p>Make a game together in TribeCode. Free, in your browser.</p><p><a class="go" href="https://start.${esc(root)}/?jam=${esc(v.host)}">Start a tribe and enter</a></p><p>Already have a tribe? Its host opens <b>Jam board</b> from Search and pastes this link: <code>${esc(link)}</code></p>` : `<p>${v.phase === 'voting' ? 'Each tribe with a game here has one vote, for a game that is not its own.' : ''}</p><p><a href="https://${esc(root)}/">Made with TribeCode</a></p>`}</div>
<script nonce="${nonce}">for(const t of document.querySelectorAll('time'))t.textContent=new Date(t.dateTime).toLocaleString([],{weekday:'long',month:'long',day:'numeric',hour:'numeric',minute:'2-digit'})</script>`);
}
