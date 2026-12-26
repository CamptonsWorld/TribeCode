// A copy on your own computer, for every member (wave 6 of docs/AI-HELPERS-AND-OVERSIGHT.md).
//
// The host's computer already has Export and Keep a copy (server/export.js). A member on another computer had no way to
// get the project onto it. When the project is backed up on GitHub (server/sync.js), this gives that member the three
// things they need, in plain words, and never touches their disk from here:
//   the project on GitHub      its address, a link that opens it in GitHub Desktop, and the one line for a terminal
//   their own line             people/<name> on the tribe's project on GitHub, made from the main version with the
//                              member's OWN GitHub sign-in (never the owner's): the same name their waiting changes use
//                              (server/living.js), so a request sent from TribeCode and work pushed from their computer
//                              land on one line
//   ask to bring it in         GitHub's own page that compares their line with the main version
// People only: an agent works through the tribe (it has no computer of its own here), a spectator only watches.
//
//   GET  /api/projects/:id/mycopy        -> { onGitHub, repo, base, url, desktop, clone, linked, canLine, line, owner }
//   POST /api/projects/:id/mycopy/line   -> the same, after making the line (needs the member's own GitHub link)
// Nothing here returns or logs a sign-in. GitHub is asked through sync.githubApi (the member's own link first).
'use strict';

const REPO_RE = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
const WEB = () => String(process.env.TRIBE_GITHUB_WEB || 'https://github.com').replace(/\/+$/, '');

module.exports = function myCopy({ P, sync, living, W, getMembers = () => [] }) {
  const fail = (status, msg) => Object.assign(new Error(msg), { status });
  const person = me => !!me && me.role !== 'agent' && me.role !== 'spectator' && !me.removed;
  const ownerName = () => (getMembers().find(m => m.role === 'host') || {}).name || 'the owner';
  const lineOf = me => `people/${living.keyOf(me)}`;

  async function view(pid, me, { fresh = false } = {}) {
    const st = sync.load(pid).settings || {};
    const repo = st.kind === 'github' && REPO_RE.test(String(st.repo || '')) ? st.repo : '';
    const linked = person(me) && !!(W.hasToken && W.hasToken(me.id));
    const out = { onGitHub: !!repo, repo, base: st.branch || 'main', linked, canLine: person(me), owner: ownerName(), line: null };
    if (!repo) return out;
    const url = `${WEB()}/${repo}`;
    Object.assign(out, { url, desktop: `x-github-client://openRepo/${url}`, clone: `git clone ${url}.git` });
    if (!person(me)) return out;
    const name = lineOf(me);
    let on = false;
    // Is their line on GitHub yet? Asked with their own link (or, to look only, the owner's).
    try { const r = await sync.githubApi(pid, me, 'GET', `/repos/${repo}/git/ref/heads/${name}`); on = !!r.ok; } catch { on = false; }
    out.line = { name, onGitHub: on, ...(on ? { url: `${url}/tree/${name}`, ask: `${url}/compare/${encodeURIComponent(out.base)}...${name}?expand=1`, checkout: `git fetch origin && git switch ${name}` } : {}), ...(fresh ? { made: true } : {}) };
    return out;
  }

  async function makeLine(pid, me) {
    if (!person(me)) throw fail(403, 'People make their own line. An agent works through the tribe.');
    const st = sync.load(pid).settings || {};
    if (!(st.kind === 'github' && REPO_RE.test(String(st.repo || '')))) throw fail(409, `This project is not on GitHub yet. ${ownerName()} can turn on Backup on GitHub.`);
    if (!(W.hasToken && W.hasToken(me.id))) throw fail(409, 'Connect your own GitHub first, so the line is yours.');
    const name = lineOf(me), base = st.branch || 'main';
    const have = await sync.githubApi(pid, me, 'GET', `/repos/${st.repo}/git/ref/heads/${name}`);
    if (have.ok) return view(pid, me);
    const main = await sync.githubApi(pid, me, 'GET', `/repos/${st.repo}/git/ref/heads/${base}`);
    if (!main.ok) throw fail(main.status === 404 ? 409 : 502, main.status === 404 ? 'The main version is not on GitHub yet. It gets there with the next backup.' : 'GitHub did not answer. Try again in a moment.');
    const made = await sync.githubApi(pid, me, 'POST', `/repos/${st.repo}/git/refs`, { ref: `refs/heads/${name}`, sha: main.data.object.sha });
    if (!made.ok && !/already exists/i.test(String(made.data.message || ''))) {
      if ([401, 403, 404].includes(made.status)) throw fail(403, `Your GitHub sign-in can't add to this project yet. Ask ${ownerName()} to add you (Settings › Projects and backup).`);
      throw fail(502, 'GitHub did not take it. Try again in a moment.');
    }
    return view(pid, me, { fresh: true });
  }

  async function route(req, res, { m, b, c, parts, me, send, fail: f }) {
    if (c !== 'mycopy') return null;
    if (!me) return f(res, 401, 'not a member of this tribe');
    const p = P.get(b); if (!p || !P.canSee(me, b)) return f(res, 404, 'project not found');
    try {
      if (!parts[3] && m === 'GET') return send(res, 200, await view(b, me));
      if (parts[3] === 'line' && m === 'POST') return send(res, 200, await makeLine(b, me));
      return f(res, 404, 'not found');
    } catch (e) { return f(res, e.status || 500, e.message); }
  }

  return { route, view, makeLine };
};
