// GitHub links in chat (docs/GITHUB-CARDS.md): turns a link to a pull request, an issue or a repository into what its
// card shows (title, state, who, size). Reads GitHub's public API without a sign-in, through embeds.js's checked fetch,
// so a private repository never shows more than its link. Returns null when it can't tell; the plain preview takes over.
'use strict';
const API = () => String(process.env.TRIBE_GITHUB_API || 'https://api.github.com').replace(/\/+$/, '');
const TTL = 5 * 60_000, REST = 10 * 60_000, CAP = 512 * 1024;
// Pages on github.com that look like "owner/repo" but are GitHub's own.
const NOT_OWNERS = new Set(['about', 'apps', 'collections', 'contact', 'customer-stories', 'enterprise', 'explore', 'features', 'login', 'marketplace', 'notifications', 'orgs', 'organizations', 'pricing', 'readme', 'search', 'security', 'sessions', 'settings', 'signup', 'site', 'solutions', 'sponsors', 'stars', 'team', 'topics', 'trending', 'users']);

// link -> { type: 'pull' | 'issue' | 'repo', repo: 'owner/name', number } or null
function parseLink(raw) {
  let u; try { u = new URL(String(raw)); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || !/^(www\.)?github\.com$/i.test(u.hostname) || u.port) return null;
  const p = u.pathname.split('/').filter(Boolean);
  if (p.length < 2 || !/^[a-z\d](?:[a-z\d-]{0,38})$/i.test(p[0]) || !/^[\w.-]{1,100}$/.test(p[1]) || /^\.+$/.test(p[1]) || NOT_OWNERS.has(p[0].toLowerCase())) return null;
  const repo = `${p[0]}/${p[1].replace(/\.git$/i, '')}`;
  if (p.length === 2) return { type: 'repo', repo };
  if ((p[2] === 'pull' || p[2] === 'issues') && /^\d{1,9}$/.test(p[3] || '')) return { type: p[2] === 'pull' ? 'pull' : 'issue', repo, number: Number(p[3]) };
  return null;   // a file, a commit, a release: the plain preview
}

const text = (s, n) => { s = String(s || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const count = n => (Number.isFinite(n) && n >= 0 ? Math.floor(n) : null);

// GitHub's answer -> the card. Only the fields the card draws.
function shape(l, d) {
  if (!d || typeof d !== 'object') return null;
  if (l.type === 'repo') {
    if (!d.full_name) return null;
    return { type: 'repo', repo: text(d.full_name, 140), title: text(d.full_name, 140), description: text(d.description, 280), language: text(d.language, 30), stars: count(d.stargazers_count), archived: !!d.archived };
  }
  if (!d.title) return null;
  const pull = l.type === 'pull' || !!d.pull_request;   // GitHub also opens a pull request at /issues/<n>
  const merged = !!(d.merged_at || (d.pull_request && d.pull_request.merged_at));
  const state = merged ? 'merged' : d.state === 'closed' ? 'closed' : pull && d.draft ? 'draft' : 'open';
  return { type: pull ? 'pull' : 'issue', repo: l.repo, number: l.number, title: text(d.title, 140), state, by: text(d.user && d.user.login, 40),
    files: count(d.changed_files), added: count(d.additions), removed: count(d.deletions), comments: count(d.comments) };
}

module.exports = function ghCards({ safeGet }) {
  const cache = new Map();   // api path -> { at, card }
  let restUntil = 0;         // GitHub said "too many": leave it alone for a while
  async function card(raw) {
    const l = parseLink(raw); if (!l) return null;
    const path = `/repos/${l.repo}${l.type === 'pull' ? `/pulls/${l.number}` : l.type === 'issue' ? `/issues/${l.number}` : ''}`, key = path.toLowerCase();
    const hit = cache.get(key), now = Date.now();
    if (hit && now - hit.at < TTL) return hit.card;
    if (now < restUntil) return hit ? hit.card : null;
    let c = null;
    try {
      const r = await safeGet(API() + path, CAP, 'application/vnd.github+json');
      c = shape(l, JSON.parse(r.body.toString('utf8')));
    } catch (e) {
      if (/answered (403|429)/.test(e.message)) { restUntil = now + REST; return hit ? hit.card : null; }
    }
    cache.delete(key); cache.set(key, { at: now, card: c });
    if (cache.size > 300) cache.delete(cache.keys().next().value);
    return c;
  }
  return { card };
};
module.exports.parseLink = parseLink;
module.exports.shape = shape;
